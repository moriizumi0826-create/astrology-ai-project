import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { strategyFor } from "../v3/money-strategy.mjs";
import { profileFor } from "../v3/money-profile.mjs";

const catalog = JSON.parse(readFileSync(new URL("../v3/money-meanings.json", import.meta.url),"utf8"));
const names = catalog.flatMap(a=>a.items.map(i=>i.name));
const chart = (scores,winners=[0,0,0,0]) => catalog.map((axis,i)=>({
  name:axis.name,score:scores[i],
  items:axis.items.map((item,j)=>({name:item.name,score:j===winners[i]?85-i:50})),
}));
function check(plan, axes) {
  const parts = [plan.focus,plan.partner,plan.support];
  assert.equal(new Set(parts.map(p=>p.name)).size,3);
  assert(new Set(parts.map(p=>p.axis)).size>=2);
  for (const p of parts) {
    const entry = axes[p.axis].items[p.index];
    assert.equal(p.score,entry.score);
    assert.equal(p.name,entry.name);
  }
  assert.match(plan.action,/ましょう。/);
  assert.doesNotMatch(plan.action,/undefined|NaN|使って使|講座|撮影|当選|賭け|金融商品|投資す|弱点|苦手|必ず/);
  assert(plan.action.length<=100,plan.action);
}

test("Same idea skill, different collaborator, criterion and order of preparation",()=>{
  const a=chart([80,70,60,50],[0,5,1,4]);
  const before=structuredClone(a);
  const joint=strategyFor(a);
  assert.deepEqual(a,before);
  assert.deepEqual(joint,strategyFor(a));
  assert.equal(joint.focus.name,"発想力");
  assert.equal(joint.partner.name,"良縁運");
  assert.equal(joint.support.name,"目利き力");
  assert.match(joint.action,/同じ分野.*二つ.*長く役立ちそう/);
  a[3].items[4].score=89;
  a[3].items[0].score=86;
  const careful=strategyFor(a);
  assert.equal(careful.focus.name,"発想力");
  assert.equal(careful.partner.name,"備蓄力");
  assert.equal(careful.support.name,"管理力");
  assert.match(careful.action,/^まず、急な出費.*案を二つ.*時間と費用/);
  assert.equal(profileFor(a).title,profileFor(before).title);
  // A member of a three-axis type may not be displaced by a second safeguard.
  a[1].score=78;
  a[3].score=79;
  assert.equal(strategyFor(a).support.name,"良縁運");
});

test("All 1,728 item groups across each three-axis combination produce an actual short task",()=>{
  const seen = new Set();
  for(let a=0;a<8;a++) for(let b=0;b<6;b++) for(let c=0;c<6;c++) for(let d=0;d<6;d++){
    for(let exclude=0;exclude<4;exclude++){
      const axes=chart(catalog.map((_,i)=>i===exclude?64:70),[a,b,c,d]);
      const plan=strategyFor(axes);
      check(plan,axes);
      assert([plan.focus,plan.partner,plan.support].every(p=>p.axis!==exclude));
      const variations=[plan.focus,plan.partner,plan.support].map(({name})=>{
        const chosen=strategyFor(axes,name);
        check(chosen,axes);
        return chosen.action;
      });
      assert.equal(new Set(variations).size,3);
      seen.add(plan.action);
    }
  }
  assert.equal(seen.size,3*8*6*6+6*6*6);
});

test("All 15 types and 26 optional choices keep the type, axis scores and original values",()=>{
  for (let mask=1;mask<16;mask++) {
    const axes=chart(catalog.map((_,i)=>mask&(1<<i)?70:66),[3,2,5,1]);
    const profile=profileFor(axes);
    const before=structuredClone(axes);
    const initial=strategyFor(axes);
    assert.equal(initial.chosen,false);
    assert.equal(initial.focus.name,profile.strengths[0].name);
    for (const name of names) {
      const plan=strategyFor(axes,name);
      check(plan,axes);
      assert.equal(plan.chosen,true);
      assert.equal(plan.focus.name,name);
      assert([plan.focus,plan.partner,plan.support].some(p=>profile.axes.includes(axes[p.axis].name)));
    }
    assert.deepEqual(strategyFor(axes,""),initial);
    assert.deepEqual(axes,before);
  }
});

test("Two safeguards stay distinct and all remaining axes can supply a task",()=>{
  for (let i=0;i<6;i++) for(let j=0;j<6;j++) if(i!==j) {
    for (let k=0;k<3;k++) {
      const axes=chart([60,60,60,77]);
      axes[3].items[i].score=96;
      axes[3].items[j].score=93;
      axes[k].score=78;
      const plan=strategyFor(axes);
      check(plan,axes);
      assert.equal(plan.focus.index,i);
      assert.equal(plan.partner.axis,k);
      assert.equal(plan.support.index,j);
      const steps=[plan.focus,plan.partner,plan.support].map(({name})=>strategyFor(axes,name).action);
      assert.equal(new Set(steps).size,3);
    }
  }
});

test("No personal suggestion on a missing score, general reading or invalid selection",()=>{
  assert.equal(strategyFor(catalog),null);
  assert.equal(strategyFor(undefined),null);
  const axes=chart([77,77,77,77]);
  assert.equal(strategyFor(axes,"invalid"),null);
  axes[2].items[1].score=null;
  assert.equal(strategyFor(axes,"発想力"),null);
});
