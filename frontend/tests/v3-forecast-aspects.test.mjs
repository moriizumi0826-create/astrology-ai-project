import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {aspectRetrogrades,categoryAspectPeriods} from "../v3/forecast-aspects.mjs";
import {compileRetrogradeRanges} from "../v3/retrograde-calendar-data.mjs";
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

test("an aspect stays in one row, with only the transit planet's retrograde dates in view",()=>{
  const flags=compileRetrogradeRanges([readFileSync(new URL("../../database/M_Transit_Calendar_2026.csv",import.meta.url),"utf8")]);
  const dates=(row,transitPlanet=row.t_planet)=>aspectRetrogrades({
    transitPlanet,natalPlanet:"JUPITER",startDate:row.start_date,endDate:row.end_date
  },flags);
  assert.deepEqual(dates(whole),[["2026-12-13","2026-12-31"]]);
  assert.deepEqual(dates(nov),[]);
  assert.deepEqual(dates(dec),dates(whole));
  assert.deepEqual(dates(dec,"SATURN"),[["2026-12-01","2026-12-10"]]);
  assert.deepEqual(dates(dec,"SUN"),[]);
  assert.deepEqual(dates(dec,"UNKNOWN"),[]);
  assert.deepEqual(dates(period("2026-12-13","2026-12-13")),[["2026-12-13","2026-12-13"]]);
  assert.deepEqual(dates(period("2026-12-14","2026-12-17")),[["2026-12-14","2026-12-17"]]);
});

test("year boundaries, direct days and missing days preserve separate retrograde runs",()=>{
  const header="Date,Planet,Retrograde_Flag\n";
  const flags=compileRetrogradeRanges([
    header+"2027-12-31,MERCURY,1",
    header+"2028-01-01,MERCURY,1\n2028-01-02,MERCURY,0\n2028-01-03,MERCURY,1\n2028-01-05,MERCURY,1"
  ]);
  assert.deepEqual(aspectRetrogrades({transitPlanet:"MERCURY",startDate:"2027-12-30",endDate:"2028-01-06"},flags),
    [["2027-12-31","2028-01-01"],["2028-01-03","2028-01-03"],["2028-01-05","2028-01-05"]]);
  assert.throws(()=>compileRetrogradeRanges([header+"2028-01-05,MERCURY,"]));
  assert.throws(()=>compileRetrogradeRanges([]));
});
