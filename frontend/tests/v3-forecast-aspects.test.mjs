import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {categoryAspectPeriods,motionReadings} from "../v3/forecast-aspects.mjs";
import {VERSION} from "../v3/money-outlook.mjs";

// Exercise the actual reducers used by the annual and month-first routes.
const source=readFileSync(new URL("../v3/paid-forecast.jsx",import.meta.url),"utf8");
const names=["mergeYearlyForecastDetail","mergeUniqueForecastItems","completeForecast","matchingForecast"];
const {mergeYearlyForecastDetail:merge,completeForecast}=runInNewContext(
  names.map(name=>{
    const start=source.indexOf("function "+name+"(");
    assert.notEqual(start,-1);
    return source.slice(start,source.indexOf("\n}",start)+2);
  }).join("\n")+"\n;({mergeYearlyForecastDetail,completeForecast})",
  {VERSION,categoryAspectPeriods}
);

const period=(start_date,end_date)=>({key:"JUPITER-PLUTO-60-7",t_planet:"JUPITER",
  n_planet:"PLUTO",aspect_angle:60,natal_house:7,start_date,end_date});
const whole=period("2026-11-17","2026-12-31");
const nov=period("2026-11-17","2026-11-30");
const dec=period("2026-12-01","2026-12-31");

test("use direct genre copy and the transit's own retrograde reading in either order",()=>{
  const runs=[
    {...dec,end_date:"2026-12-12",retrograde:false,description:"順行本文"},
    {...dec,start_date:"2026-12-13",retrograde:true,description:"逆行本文"},
  ];
  for (const genre of ["恋愛","仕事","金運"]) {
    assert.deepEqual(motionReadings(runs,genre).map(p=>p.text),[genre,"逆行本文"]);
    assert.deepEqual(motionReadings([...runs].reverse(),genre).map(p=>p.text),["逆行本文",genre]);
    assert.deepEqual(motionReadings(runs,genre,false).map(p=>p.text),["",""]);
  }
  assert.deepEqual(motionReadings(runs,"-").map(p=>p.text),["順行本文","逆行本文"]);
  assert.deepEqual(motionReadings(runs).map(p=>p.text),["順行本文","逆行本文"]);
  assert.deepEqual(motionReadings(undefined),[]);
});
const base={money_version:VERSION,money_status:"ok",money_months:[{date:"2026-01"}],yearly_data:[]};
const annual={...base,detail_scope:"annual",annual_category_aspects:[whole]};
const month=(m,rows)=>({...base,month_only:true,detail_scope:"month",detail_month:m,
  money_months:[{date:"2026-"+m}],annual_category_aspects:rows});

test("annual and monthly scopes retain just their own periods in either loading order",()=>{
  for(const details of [[annual,month(12,[dec])],[month(12,[dec]),annual]]){
    const f=details.reduce(merge,base);
    assert.deepEqual(categoryAspectPeriods(f),[whole]);
    assert.deepEqual(categoryAspectPeriods(f,12),[dec]);
    const other=merge(f,month(11,[nov]));
    assert.deepEqual(categoryAspectPeriods(other,11),[nov]);
    assert.deepEqual(categoryAspectPeriods(other,12),[dec]);
    assert.deepEqual(categoryAspectPeriods(other),[whole]);
  }
});

test("partial to full year upgrade retains the previously opened month and its evidence",()=>{
  const partial=merge({...base,month_only:true},month(12,[dec]));
  assert.equal(categoryAspectPeriods(partial),undefined);
  const upgraded=completeForecast(partial,{...annual,detail_loaded:{annual:true}});
  assert.deepEqual(categoryAspectPeriods(upgraded),[whole]);
  assert.deepEqual(categoryAspectPeriods(upgraded,12),[dec]);
  assert.ok(upgraded.detail_loaded.annual);
  assert.ok(upgraded.detail_loaded.months.includes(12));
});

test("refresh replaces stale ranges, keeps a real gap and respects an empty month",()=>{
  const old=merge(annual,month(12,[dec]));
  const split=[period("2026-12-01","2026-12-08"),period("2026-12-17","2026-12-31")];
  const fresh=merge(merge(old,month(12,split)),month(12,split));
  assert.deepEqual(categoryAspectPeriods(fresh,12),split);
  assert.deepEqual(categoryAspectPeriods(merge(fresh,month(12,[])),12),[]);
  assert.deepEqual(categoryAspectPeriods(old,12),[dec]);
  assert.deepEqual(categoryAspectPeriods(fresh),[whole]);
});

test("a late month from another year cannot replace a loaded selection",()=>{
  const f=merge(annual,month(12,[dec]));
  assert.equal(merge(f,{...month(12,[]),money_months:[{date:"2027-12"}]}),f);
  assert.deepEqual(categoryAspectPeriods({annualCategoryAspects:[whole]}),[whole]);
});
