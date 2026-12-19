import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { VERSION, initial, line, measure } from "../v3/money-outlook.mjs";
import { apiPath } from "../v3/api.mjs";

// Exercise the actual non-JSX chart helpers with no browser, network or production configuration.
const source = readFileSync(new URL("../v3/paid-forecast.jsx",import.meta.url),"utf8");
const functions = ["scoreFor","formatScore","clamp","monthIndex","yearlyMonthlyPercentile",
  "monthlyScoreSummary","monthlyData","aggregateStats","segments","smoothPath","matchingForecast",
  "mergeYearlyForecastDetail"];
const helpers = runInNewContext(functions.map(name=>{
  const start=source.indexOf("function "+name+"(");
  assert.notEqual(start,-1);
  return source.slice(start,source.indexOf("\n}",start)+2);
}).join("\n")+"\n;({"+functions.join(",")+"})",{
  VERSION, YEARLY_MONTHLY_SCORE_SCALE:1, SCORE_KEYS:["general","work","love","money"].map(key=>({key})),
});

test("existing paths keep their query, detail is not double prefixed",()=>{
  for(const path of ["/api/yearly-forecast?year=2027","/api/yearly-forecast/detail?year=2026&scope=month&month=2"]){
    assert.equal(apiPath(path),path.replace("/api/","/api/v3/"));
  }
  assert.equal(apiPath("/api/v3/money/forecast"),"/api/v3/money/forecast");
});

test("null is a gap, including when it separates two zeroes",()=>{
  assert.equal(measure(null),"—");
  assert.equal(helpers.formatScore(helpers.scoreFor({scores:{money:null}},"money")),"—");
  assert.equal(helpers.formatScore(0),"±0");
  assert.equal(helpers.formatScore(-2.2),"-2.2");
  assert.equal(helpers.formatScore(2.2),"+2.2");
  assert.equal(line([50,null,50]).match(/M/g).length,2);
  assert.equal(helpers.smoothPath([0,null,0].map((y,x)=>({x,y}))).match(/M/g).length,2);
  assert.equal(helpers.aggregateStats([{scores:{total:0}},{scores:{total:null}}]).peak,null);
});

test("monthly graph uses server M and total with valid interpolated bounds",()=>{
  const data={yearly_data:[-1.2,null,3.4].map((money,i)=>({
    date:"2026-01-0"+(i+1),scores:{general:i,work:1,love:-1,money,total:money==null?null:1}
  })),money_months:[{scores:{total:2,money:5.6}}]};
  const jan=helpers.monthlyData(data)[0];
  assert.equal(jan.scores.money,5.6);
  assert.equal(jan.scores.total,2);
  assert.equal(jan.scores.general,1);
  assert.equal(jan.scoreRanges.money.low,-0.7);
  assert.equal(jan.scoreRanges.money.high,5.6);
});

test("choose first tied best, then today, then first valid",()=>{
  const rows=[null,50,54,54].map((overall,i)=>({overall,date:String(i)}));
  assert.equal(initial(rows,0,[{dates:["2","3"]}],"1").date,"2");
  assert.equal(initial(rows,0,[],"3").date,"3");
  assert.equal(initial(rows,0,[],"0").date,"1");
});

test("reject late or incompatible details even with a matching scope",()=>{
  const a={money_version:VERSION,money_master:"a",master_version:"v",money_status:"ok",
    money_months:[{date:"2026-01"}]};
  for(const diff of [{money_version:null},{money_master:"b"},{master_version:"v3"},
    {money_status:"profile_mismatch"},{money_months:[{date:"2027-01"}]}]){
    const detail={...a,...diff,detail_scope:"annual"};
    assert.equal(helpers.matchingForecast(a,detail),false);
    assert.equal(helpers.mergeYearlyForecastDetail(a,detail),a);
  }
});
