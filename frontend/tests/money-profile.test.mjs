import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { profileFor } from "../v3/money-profile.mjs";

const catalog = JSON.parse(readFileSync(new URL("../v3/money-meanings.json", import.meta.url), "utf8"));
function sample(scores, picks = [0,0,0,0]) {
  return catalog.map((a,i) => ({
    name:a.name, score:scores[i],
    items:a.items.map((item,j) => ({...item, score:j===picks[i] ? 80-i : 55})),
  }));
}

test("All 15 axis groups, each possible lead and tied maxima", () => {
  const titles = new Set();
  for (let mask=1; mask<16; mask++) {
    const grouped = catalog.filter((_,i)=>mask & (1<<i)).map(a=>a.name);
    const base = catalog.map((_,i)=>mask & (1<<i) ? 70 : 66);
    const tied = profileFor(sample(base));
    titles.add(tied.title);
    assert.match(tied.title,/型$/);
    assert.deepEqual(tied.axes,grouped);
    if (grouped.length>1) assert.match(tied.basis,/同点/);
    for (let i=0; i<4; i++) {
      if (!(mask & (1<<i))) continue;
      const axes = sample(base.map((n,j)=>j===i ? 70 : Math.min(n,67)));
      const copy = structuredClone(axes);
      const p = profileFor(axes);
      assert.deepEqual(axes,copy);
      assert.deepEqual(profileFor(axes),p);
      assert.deepEqual(p.axes,grouped);
      assert.equal(p.title,tied.title);
      assert.equal(profileFor([...axes].reverse()).title,p.title);
      assert.equal(p.strengths.length,Math.min(2,grouped.length));
      if (grouped.length>1) assert.match(p.basis,/0\.3点/);
      assert.doesNotMatch(p.basis,/同点|一番|首位|最下位|弱点/);
      const examples = [...p.strengths,p.support];
      assert.equal(new Set(examples.map(e=>e.axis)).size,examples.length);
      assert(p.strengths.every(e=>grouped.includes(axes[e.axis].name)));
      for (const e of examples) {
        const a = axes[e.axis];
        assert.equal(e.name,a.items[e.index].name);
        assert.equal(e.score,Math.max(...a.items.map(item=>item.score)));
      }
    }
  }
  assert.equal(titles.size,15);
});

test("No chaining of near differences, including at both ends of the scale", () => {
  assert.deepEqual(profileFor(sample([70,67,64,61])).axes,["稼ぎ力","恵まれ度"]);
  assert.deepEqual(profileFor(sample([96,97,97,100])).axes,["恵まれ度","運用力","キープ力"]);
  assert.match(profileFor(sample([0,0,0,0])).basis,/4軸すべてが0\.0点で同点/);
  assert.deepEqual(profileFor(sample([4,3,2,0])).axes,["稼ぎ力","恵まれ度","運用力"]);
});

test("The selected examples reflect item scores for all 1,728 combinations", () => {
  const seen = new Set();
  for (let a=0;a<8;a++) for (let b=0;b<6;b++) for (let c=0;c<6;c++) for (let d=0;d<6;d++) {
    const picks=[a,b,c,d];
    const axes=sample([58,55,60,60],picks);
    const p=profileFor(axes);
    assert.equal(p.title,"稼いで育て、守る型");
    const other=profileFor(sample([60,59,52,53],picks));
    assert.equal(other.title,"縁を仕事につなげる型");
    for (const item of [...p.strengths,p.support,...other.strengths,other.support]) {
      assert.equal(item.index,picks[item.axis]);
      assert(item.phrase);
      seen.add(item.name);
    }
  }
  assert.equal(seen.size,26);
});

test("Same type can have different examples, tied items are left untouched", () => {
  const axes = sample([50,50,50,70]);
  const a = profileFor(axes);
  assert.equal(a.title,"暮らしの土台を固める型");
  axes[3].items[2].score=77;
  axes[1].items[4].score=91;
  const b = profileFor(axes);
  assert.equal(a.title,b.title);
  assert.equal(b.strengths[0].name,"管理力");
  assert.equal(b.support.name,"棚ぼた運");
  assert.notEqual(a.support.phrase,b.support.phrase);
  axes[3].items[2].score=78;
  assert.equal(profileFor(axes).strengths[0].name,"貯蓄力");
  assert.equal(axes[3].score,70);
});

test("No profile for the offline catalog, incomplete axes or missing scores", () => {
  assert.equal(profileFor(catalog),null);
  assert.equal(profileFor([]),null);
  for(const bad of [null,undefined,NaN,-1,101]){
    const axes=sample([63,62,61,60]);
    axes[3].items[4].score=bad;
    assert.equal(profileFor(axes),null);
    assert.equal(profileFor(sample([63,bad,61,60])),null);
  }
});

test("Flow uses a related skill or one of the 12 directed axis bridges, never an arbitrary runner-up",()=>{
  const keep = profileFor(sample([59,60,61,65]));
  assert.deepEqual(keep.axes,["キープ力"]);
  assert.equal(keep.flow.a.name,"管理力");
  assert.equal(keep.flow.b.name,"節制力");
  const bridges=new Set();
  for(let i=0;i<4;i++) for(let j=0;j<4;j++){
    if (i===j) continue;
    const scores=[60,60,60,60];
    scores[i]=73;
    scores[j]=48;
    const {a,b,text}=profileFor(sample(scores)).flow;
    assert.equal(a.name,catalog[i].name);
    assert.equal(b.name,catalog[j].name);
    bridges.add(text);
  }
  assert.equal(bridges.size,12);
  for(let mask=1;mask<=15;mask++){
    const p=profileFor(sample(catalog.map((_,i)=>mask&(1<<i)?70:66)));
    assert.equal(p.axes.length===4,mask===15);
    assert.match(p.flow.text,/。$/);
    assert.doesNotMatch(p.flow.text,/弱点|首位|一番|最下位|undefined/);
  }
});
