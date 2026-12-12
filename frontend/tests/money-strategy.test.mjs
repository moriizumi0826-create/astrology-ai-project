import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strategyFor, highlights } from "../v3/money-strategy.mjs";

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
