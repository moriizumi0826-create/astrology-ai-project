import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strategyFor, highlights } from "../v3/money-strategy.mjs";

import { levels, sequences, advanced } from "../v3/money-readings.mjs";

const catalog = JSON.parse(readFileSync(new URL("../v3/money-meanings.json",import.meta.url),"utf8"));
function chart(rows, aspects = []) {
  const score = rows.reduce((n,row) => n+row[1],0);
  return catalog.map(a=>({...a,score,items:a.items.map(i=>({...i,score,rows,aspects}))}));
}

test("Every item has distinct scenes, cautions and actions for both focal roles",()=>{
  const actions = new Set();
  for (const role of [0,1]) {
    const rows = [["基準",50],["木星・獅子座の品位（中立）",0],["天王星・山羊座の品位（中立）",0],
      ["主天体・木星が第5ハウス",role?0:6],["副天体・天王星が第8ハウス",role?4:0]];
    const axes = chart(rows);
    const snapshot = structuredClone(axes);
    for (const axis of axes) for (const {name} of axis.items) {
      const plan = strategyFor(axes,name);
      assert.equal(plan.focus.name,name);
      assert.equal(plan.plus.role,role);
      assert.match(plan.plus.cue,role?/天王星が第8室/:/木星が第5室/);
      assert.equal(plan.minus,undefined);
      assert(plan.scene && plan.caution && plan.action);
      assert.doesNotMatch([plan.scene,plan.caution,plan.action].join(""),/当たる|賭け|確実に|必ず|撮影|空き時間|弱点/);
      if (name==="棚ぼた運") {
        assert.match(plan.scene,/招待/);
        assert.match(plan.action,/申し出|思いがけず/);
      }
      const other = strategyFor(chart([rows[0],rows[1],rows[2],[rows[3][0],role?6:0],[rows[4][0],role?0:4]]),name);
      assert.notEqual(plan.scene,other.scene);
      assert.notEqual(plan.caution,other.caution);
      actions.add(plan.action);
    }
    assert.deepEqual(axes,snapshot);
    assert.deepEqual(strategyFor(axes),strategyFor(axes,"発想力"));
  }
  assert.equal(actions.size,52);
});

test("Use the scored aspect and the relevant negative role, omit zeroes and cap rows",()=>{
  const rows = [["基準",50],["水星・魚座の品位（障害）",-4],["天王星・山羊座の品位（中立）",0],
    ["水星・天王星 60°｜主・副天体",2],["水星・火星 90°",0],["天体間の合計を±18に制限",-10]];
  const aspects = [{row:3,kind:"主・副天体",planets:[2,7],angle:60,roles:["情報をつなぐ力","定番を疑う視点"],points:2}];
  const axes = chart(rows,aspects);
  const p = strategyFor(axes);
  assert.match(p.plus.cue,/水星と天王星の60°.*情報をつなぐ力.*定番を疑う視点/);
  assert.match(p.minus.cue,/水星・魚座/);
  assert.equal(p.minus.points,-4);
  assert.deepEqual(highlights(axes[0].items[0]),[rows[3],rows[1]]);
  const minus = strategyFor(chart([rows[0],rows[1]]));
  assert.equal(minus.plus,undefined);
  assert.equal(minus.minus.points,-4);
});

test("No invented aspect or positive reading with no scored placement",()=>{
  const p = strategyFor(chart([["基準",50],["主天体・木星が第2ハウス",0]]));
  assert.equal(p.plus,undefined);
  assert.equal(p.minus,undefined);
  assert.equal(strategyFor(catalog),null);
  assert.equal(strategyFor(chart([["基準",50]]),"不明"),null);
});

test("Ruler, sign, pattern, and angle-specific cues keep the scored context",()=>{
  const cases = [
    ["第8ハウス支配星・土星が第8ハウス",/第8室支配星の土星が第8室/],
    ["木星のサインと項目の相性",/木星・射手座/],
    ["小三角｜月・木星・天王星・最弱辺60%",/月・木星・天王星が小三角/],
    ["MC・水瓶座",/MC.*水瓶座/],
  ];
  for(const [label,expected] of cases) {
    const p = strategyFor(chart([["基準",50],["木星・射手座の品位（本来）",4],[label,5]]),"棚ぼた運");
    assert.match(p.plus.cue,expected);
    assert.doesNotMatch(p.plus.cue,/undefined|最弱辺/);
  }
});

test("All 26 skills have distinct steps at the four levels, including the 8.5 boundary",()=>{
  for(const {items} of catalog) for(const {name} of items) {
    const examples=[49,50,69,70,84,85,100].map(score=>strategyFor(chart([["基準",score]]),name));
    assert.deepEqual(examples.map(p=>p.band),["low","middle","middle","high","high","advanced","advanced"]);
    for(const key of ["scene","action"]) {
      assert.equal(new Set([0,1,3,5].map(i=>examples[i][key])).size,4,name+" "+key);
    }
    assert.notEqual(examples[0].caution,examples[5].caution,name);
    assert.equal(examples[3].caution,examples[5].caution,name);
    assert.equal(examples[5].caution,levels[name][1][1],name);
    assert.equal(examples[0].action,levels[name][0][2]);
    assert.equal(examples[5].action,advanced[name][1]);
    const varied=chart([["基準",86]]);
    varied.flatMap(a=>a.items).find(it=>it.name===name).score=43;
    assert.equal(strategyFor(varied,name).action,levels[name][0][2],name+" low step");
  }
});

test("A large gap in the related skill takes priority over high alternatives",()=>{
  for (const axis of catalog) for (const {name} of axis.items) {
    const axes=chart([["基準",77]]);
    const [next,,,step]=sequences[name];
    const follow=axes.flatMap(a=>a.items).find(it=>it.name===next);
    follow.score=43;
    const p=strategyFor(axes,name);
    assert.equal(p.relation,"gap");
    assert.equal(p.peer.name,next);
    assert.equal(p.action,step);
    follow.score=74;
    assert.equal(strategyFor(axes,name).relation,"near");
    follow.score=71;
    assert.equal(strategyFor(axes,name).relation,"both");
  }
});

test("Real nonzero pair strength, type of angle and house change the trial",()=>{
  function trial(angle,points) {
    const rows=[["基準",50],["水星・乙女座の品位（本来）",4],["天王星・山羊座の品位（中立）",0],["水星・火星 "+angle+"°",points]];
    const pair={row:3,kind:"主天体と相手",planets:[2,4],angle,points,roles:["情報をつなぐ力","試す勢い"]};
    return strategyFor(chart(rows,[pair]),"発想力");
  }
  const cases=[0,60,90,120].map(a=>trial(a,3));
  assert.equal(new Set(cases.map(p=>p.action)).size,4);
  assert.notEqual(trial(90,3).action,trial(90,1).action);
  assert.equal(trial(90,0).prominent,null);
  assert.match(trial(90,3).prominent.cue,/90°/);
  assert.equal(trial(180,-3).peer.name,"共感力");
});

const reading = {rulers:Object.fromEntries([2,4,6,7,8,10,11].map(h=>[h,{planet:"土星",house:3,sign:"乙女座"}]))};
function exampleChart(points,angle=0) {
  const rows = [["基準",50],["火星・乙女座の品位（中立）",0],["天王星・山羊座の品位（中立）",0],
    ["火星・海王星 "+angle+"°",points]];
  return chart(rows,[{row:3,kind:"主天体と相手",planets:[4,8],roles:["動き出す決断力","先行きへの期待"],points,angle}]);
}

test("A negative aspect can replace an otherwise strong companion without retaining its label",()=>{
  const axes=exampleChart(-4);
  const scores={タイミング力:54,実行力:48,良縁運:69};
  for(const i of axes.flatMap(a=>a.items)) i.score=scores[i.name]??55;
  const p=strategyFor(axes,"タイミング力",reading);
  assert.equal(p.peer,p.companion);
  assert.equal(p.peer.name,"実行力");
  assert.equal(p.peer.score,48);
  assert.equal(p.relation,"check");
  assert.doesNotMatch(p.context,/足がかり/);
  assert.match(p.action,/一工程/);
  const other=strategyFor(axes.map(a=>({...a,items:a.items.map(i=>({...i,aspects:[]}))})),"タイミング力",reading);
  assert.equal(other.companion.name,"良縁運");
  assert.equal(other.relation,"support");
  assert.notEqual(p.action,other.action);
});

test("All 26 practice paths keep the actual helper, step and outcome together",()=>{
  for (const s of [42,54,69,74,88]) for (const points of [-4,0,4]) {
    const axes=exampleChart(points,60);
    const all=axes.flatMap(a=>a.items);
    all.forEach(i=>i.score=s);
    for(const it of all) {
      const p=strategyFor(axes,it.name,reading);
      assert(p.resource.place.includes("第3室"));
      assert.equal(p.companion,p.peer);
      assert(p.action && p.scene && p.measure.endsWith("。"));
      assert.doesNotMatch(p.action+p.measure,/undefined|前に推薦してくれた人|自分が担った部分を相手が説明|今も使い続けられる事情/);
      if(!points) assert.equal(p.resource.aspect,undefined);
      if(p.companion){
        assert.equal(p.peer.score,s);
        assert.equal(p.relation,"near");
        assert.doesNotMatch(p.context,/足がかり/);
      } else {
        assert.equal(p.context,"");
        assert.equal(p.relation,"solo");
      }
    }
  }
  assert.equal(strategyFor(catalog,"発想力",reading),null);
});

test("Every gap takes priority over an advanced action and measures its own result",()=>{
  for (const name of Object.keys(sequences)) {
    const axes=chart([["基準",86]]);
    const next=sequences[name][0];
    axes.flatMap(a=>a.items).find(it=>it.name===next).score=47;
    const p=strategyFor(axes,name,reading);
    assert.equal(p.relation,"gap");
    assert.equal(p.companion.name,next);
    assert.notEqual(p.action,advanced[name][1]);
    assert(p.measure);
    if(name==="目利き力") assert.match(p.action+p.measure,/解約条件.*負担/);
    if(name==="引き立て") assert.match(p.action+p.measure,/範囲.*納期/);
  }
});

test("A hypothetical handover asks about maintenance and a future decision",()=>{
  const axes=exampleChart(4,60);
  axes.flatMap(a=>a.items).find(i=>i.name==="目利き力").score=78;
  const p=strategyFor(axes,"財産の引き継ぎ",reading);
  assert.equal(p.companion.name,"目利き力");
  assert.match(p.action,/手入れと頻度/);
  assert.match(p.measure,/一年.*続けられ/);
});

test("Each natal trial supplies a decision, including conditional offers and help with borrowed equipment",()=>{
  const sets=new Map(catalog.flatMap(a=>a.items.map(it=>[it.name,new Set()])));
  for (const score of [44,61,74,89]) for (const points of [-4,0,4]) {
    const axes=exampleChart(points,60);
    const all=axes.flatMap(a=>a.items);
    for (const it of all) it.score=score;
    for (const house of [3,5,8]) {
      const context={rulers:Object.fromEntries(Object.keys(reading.rulers).map(k=>[k,{planet:"火星",sign:"牡羊座",house}]))};
      for (const it of all) {
        const result=strategyFor(axes,it.name,context);
        const {action,measure}=result;
        assert(action.length<=65 && measure.length<=65,it.name);
        assert.doesNotMatch(measure,/たか。$|できるか。$|ましょう。ましょう。$/,it.name+" "+measure);
        assert.doesNotMatch(action+measure,/必ず|当たる|投機|賭け|推薦者に|遺産をもら/);
        sets.get(it.name).add(measure);
        if (it.name==="援助" && score>=70 && house===8 && points===-4) {
          assert.match(action,/貸し手.*組み立て/);
          assert.match(measure,/組み直して.*教わ.*時間を減らせ/);
        }
      }
    }
  }
  for (const [name,decisions] of sets) assert(decisions.size>=3,name);
});

test("A first try, application, stronger extension and an explicit gap yield different decisions",()=>{
  for (const name of ["説明力","発掘力","貯蓄力","統率力","援助","再投資力"]) {
    const run=(score,shortfall=false)=>{
      const axes=exampleChart(0);
      for(const i of axes.flatMap(a=>a.items)) i.score=i.name===name?score:
        shortfall && i.name===sequences[name][0]?42:65;
      return strategyFor(axes,name,reading);
    };
    const levels=[run(44),run(54),run(75),run(89)];
    assert.equal(new Set(levels.map(t=>t.action)).size,4,name);
    assert.equal(new Set(levels.map(t=>t.measure)).size,4,name);
    const gap=run(75,true);
    assert.equal(gap.relation,"gap");
    assert.notEqual(gap.action,levels[2].action);
    if (name==="再投資力") for (const t of levels) assert.doesNotMatch(t.action,/試用品/);
  }
});

function natalTrial(name,house,score,sign="乙女座",other={}) {
  const axes=chart([["基準",60]]);
  for(const it of axes.flatMap(a=>a.items)) it.score=it.name===name?score:other[it.name]??60;
  const rulers={...reading.rulers,2:{planet:"水星",house,sign}};
  return strategyFor(axes,name,{rulers});
}

test("Each idea setting has its own action and observable decision at the same score",()=>{
  const subjects=[/実演|動き/,/小物|持ち手|端材/,/案内|窓口/,/部屋|家具|机|配置/,/遊び/,/作業|道具|仕分け/,
    /相談|予算|納期/,/道具|貸出|返却/,/講座|用語|例題/,/進捗|同僚|報告/,/交流会/,/原稿|資料/];
  for(const [score,sign] of [[43,"乙女座"],[61,"乙女座"],[61,"牡羊座"],[70,"牡羊座"]]){
    const actions=new Set(),decisions=new Set();
    for(let house=1;house<=12;house++){
      const {scene,action,measure}=natalTrial("発想力",house,score,sign);
      assert.match(scene+action,subjects[house-1]);
      assert.doesNotMatch(action,/手順を一つ省いた見本|見本づくりの手順|発想力の/);
      actions.add(action);
      decisions.add(measure);
    }
    assert.equal(actions.size,12);
    assert.equal(decisions.size,12);
  }
  const room=natalTrial("発想力",4,61,"牡羊座");
  assert.match(room.action+room.measure,/机.*動線.*配置案.*歩い/);
  const report=natalTrial("発想力",10,61,"牡羊座");
  assert.match(report.action+report.measure,/進捗資料.*図.*次の担当者.*引き継ぎ/);
});

test("Budget includes recurring charges, order precedes delivery, and material gets a trial",()=>{
  const budget=natalTrial("配分力",9,62);
  assert.match(budget.action,/初回費用.*継続費用.*利用料.*回数.*合計/);
  assert.match(budget.measure,/予算.*利用回数.*単価.*総額/);
  const order=natalTrial("タイミング力",9,75);
  assert.match(order.action,/希望日.*前日.*配送日数.*逆算.*注文日/);
  assert.match(order.measure,/到着予定日.*希望日より前.*注文を早め/);
  const venue=natalTrial("タイミング力",11,75);
  assert.match(venue.action,/会場.*予約/);
  assert.doesNotMatch(venue.action+venue.measure,/配送|注文|届く/);
  const reuse=natalTrial("発掘力",9,58,"乙女座",{良縁運:80});
  assert.equal(reuse.peer.name,"良縁運");
  assert.match(reuse.action+reuse.measure,/知人.*手元の学習教材.*研修で試し.*回数が減れば/);
});

test("A handover is a lasting commitment and invitations can have indirect costs",()=>{
  const transfer=natalTrial("財産の引き継ぎ",8,70);
  assert.match(transfer.action+transfer.measure,/手入れ.*修理代.*一年分.*引き受け.*負担/);
  assert.doesNotMatch(transfer.measure,/使いたい日/);
  for(const score of [68,86]){
    const invite=natalTrial("棚ぼた運",11,score,"乙女座",{防衛力:43});
    assert.match(invite.action+invite.measure,/無料.*交通費.*同伴.*予算.*見送/);
    assert.doesNotMatch(invite.measure,/参加できるなら参加/);
  }
});
