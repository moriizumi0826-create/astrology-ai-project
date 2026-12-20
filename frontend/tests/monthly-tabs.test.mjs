import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { monthlyOrigin, moneyRoute, moneyReturn, rememberMoney } from "../v3/money-navigation.mjs";
import { alignMoney, calendarDays, exampleMonth, monthPeaks, segments, strongestAxes } from "../v3/monthly-model.mjs";
import { publicPeriod, range } from "../v3/money-period.mjs";

test("calendar slots, short months, leap years and strict monthly response boundaries",()=>{
  const days = calendarDays(2028,1,[{date:"2028-02-29",scores:{work:4}}]);
  assert.equal(days.length,29);
  assert.equal(days[28].scores.work,4);
  assert.deepEqual(days[27].axes,[null,null,null,null]);
  const date="2027-01-23";
  const response={view:"monthly",start:"2027-01-01",endExclusive:"2027-02-01",rows:[{date,axes:[1,2,null,3]}]};
  assert.equal(alignMoney(response,date)[22].axes[1],2);
  for (const changed of [{view:"daily"},{endExclusive:date},{rows:[...response.rows,...response.rows]},
    {rows:[{date:"2027-02-01",axes:[1,2,3,4]}]}]) assert.throws(()=>alignMoney({...response,...changed},date));
});

test("strongest ignores gaps, ties use legend order, flat and single observations have no peak",()=>{
  const rows=[[51,55,null,55],[53,55,null,48],[53,55,88,55]].map((axes,i)=>({axes,date:"d"+i}));
  assert.deepEqual(strongestAxes(rows[0]),[1,3]);
  assert.deepEqual(strongestAxes({axes:[null,null,null,null]}),[]);
  assert.deepEqual(monthPeaks(rows).map(p=>p.dates),[["d1","d2"],[],[],["d0","d2"],[]]);
  assert.equal(segments([44,45,null,47,48],i=>i,y=>y).length,2);
});

test("only public example A, no identity or profile data, all months match published scores",()=>{
  const data=JSON.parse(readFileSync(new URL("../v3/monthly-public.json",import.meta.url),"utf8"));
  assert.deepEqual(Object.keys(data).sort(),["days","reasons"]);
  assert.equal(data.days.length,365);
  for(const reason of data.reasons) assert.deepEqual(Object.keys(reason).sort(),["axis","label","positive","step"]);
  for(let i=0;i<12;i++){
    const rows=exampleMonth(2027,i);
    const expected=publicPeriod("monthly",rows[0].date);
    assert.deepEqual(rows.map(r=>r.axes),expected.rows.map(r=>r.axes));
    assert.deepEqual(monthPeaks(rows).map(p=>p.dates),expected.money_peaks.map(p=>p.dates));
    for (const row of rows) {
      assert.equal(row.scores.money,Math.round((2*row.overall-100)*10)/10);
      assert(row.reasons.flat().every(Boolean));
    }
  }
  assert.equal(exampleMonth(2028,1)[28].overall,null);
});

test("return only the most recent calendar day and safe tab, including comparison emphasis",t=>{
  let value;
  const saved=Object.getOwnPropertyDescriptor(globalThis,"sessionStorage");
  t.after(()=>saved?Object.defineProperty(globalThis,"sessionStorage",saved):delete globalThis.sessionStorage);
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{
    setItem:(_,item)=>{value=item},getItem:()=>value,removeItem:()=>{value=null}
  }});
  const date="2027-04-21";
  for(const tab of ["all","money","work","general","love"]){
    rememberMoney(date,{tab,series:"work",axis:2,identity:"secret"});
    assert(!/identity|secret|axis/.test(value));
    const route=moneyRoute(new URL(moneyReturn(true),"https://local.invalid").hash);
    assert.deepEqual(route,{date,tab,...(tab==="all"?{series:"work"}:{})});
    assert.equal(moneyReturn(),null);
  }
  assert.equal(moneyRoute("#monthly-forecast?date="+date+"&tab=love&series=work"),null);
  assert.equal(moneyRoute("#monthly-forecast?date="+date+"&tab=all&next=//example.org"),null);
  assert.equal(moneyRoute("#money-forecast?date="+date+"&tab=all").date,null);
});

test("old links and stored display preferences normalize to the same monthly frame",()=>{
  const date="2027-02-28";
  for(const view of ["daily","monthly","annual"]){
    const result=monthlyOrigin({date},{moneySelection:{view,date,axis:2}});
    assert.equal(result.tab,"money");
    assert.equal(result.view,"monthly");
    assert.equal(result.date,date);
    assert.equal(result.annual,view==="annual");
    assert.equal(result.axis,null);
  }
  const saved=monthlyOrigin({date},{monthly:{date,desired:31,tab:"money",axis:0,zoom:false}});
  assert.equal(saved.desired,31);assert.equal(saved.axis,0);assert.equal(saved.zoom,false);
  assert.equal(monthlyOrigin({date:null},{},"2027-03-21").implicit,true);
});

test("guest year limits match the inclusive API years and exclusive three-month cutoff",()=>{
  const preview=(date,today="2027-01-01")=>monthlyOrigin({date},{},today,true);
  for (const date of ["1899-12-31","2099-08-31"]) {
    const choice=preview(date);
    assert.equal(choice.outside,true);
    assert.equal(choice.date,"2027-01-01");
    assert.equal(choice.implicit,true);
    assert.equal(monthlyOrigin({date},{},"2027-01-01",false).date,date);
  }
  for (const date of ["1900-01-01","2024-02-29","2027-12-31"])
    assert.equal(preview(date).date,date);
  assert.equal(preview("2028-12-31","2027-10-01").outside,true);
  assert.equal(preview("2028-12-31","2027-10-02").date,"2028-12-31");
  assert.equal(preview("2029-01-01","2027-11-30").outside,true);
});

test("out-of-range guest history retains the tab but drops stale day and peak preferences",()=>{
  const date="2099-08-31", today="2027-01-01";
  const old=monthlyOrigin({date},{moneySelection:{view:"annual",date,axis:3}},today,true);
  assert.equal(old.implicit,true);
  assert(!old.annual);
  const choice=monthlyOrigin(null,{monthly:{date,desired:31,tab:"all",series:"love"}},today,true);
  assert.equal(choice.date,today);
  assert.equal(choice.desired,1);
  assert.equal(choice.tab,"all");
  assert.equal(choice.series,"love");
  assert.equal(choice.implicit,false);
});

test("monthly scale includes the full observed span without clipping or losing neutral",()=>{
  const rows=[{axes:[44.8,61.8,null,51]}];
  assert.deepEqual(range(rows,"standard"),[30,70,10]);
  assert.deepEqual(range(rows,true),[40,65,5]);
  assert.deepEqual(range(rows,false),[0,100,25]);
  for(const axes of [[null,null,null,null],[0,100,null,50],[11,68,80,90],[31,62,72.1,33],[15,65,30,55]]){
    for(const zoom of ["standard",true,false]){
      const [low,high,step]=range([{axes}],zoom);
      assert.ok(axes.every(v=>v==null||low<=v&&v<=high));
      assert.equal((50-low)%step,0);
      assert.equal((high-low)%step,0);
    }
  }
  const route={date:"2026-12-23"};
  assert.equal(monthlyOrigin(route,{}).zoom,"standard");
  for (const zoom of [true,false,"standard"])
    assert.equal(monthlyOrigin(route,{monthly:{...route,tab:"money",zoom}}).zoom,zoom);
});

test("monthly curves preserve samples and interval bounds even across turns, flats and gaps",()=>{
  const values=[null,0,80,81,0,0,10,100,95,null,15,null,55,30,10];
  const paths=segments(values,i=>3*i,v=>100-v);
  assert.deepEqual(paths.map(p=>[p.start,p.end]),[[3,24],[30,30],[36,42]]);
  for (const part of paths){
    const [move,...curves]=part.path.split(" C");
    let i=part.start/3;
    assert.equal(move,"M"+part.start+" "+(100-values[i]));
    for(const curve of curves){
      const [x1,b,x2,c,x3,d]=curve.split(" ").map(Number);
      const a=100-values[i];
      assert.deepEqual([x1,x2,x3,d],[3*i+1,3*i+2,3*i+3,100-values[i+1]]);
      for(let j=0;j<=100;j++){
        const t=j/100,s=1-t,y=s**3*a+3*t*s*s*b+3*t*t*s*c+t**3*d;
        assert.ok(y>=Math.min(a,d)-1e-9&&y<=Math.max(a,d)+1e-9);
      }
      i++;
    }
  }
});
