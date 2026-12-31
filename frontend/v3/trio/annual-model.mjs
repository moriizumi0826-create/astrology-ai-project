import {loveSky} from "./v1-love/calendar.mjs"
import {birth} from "./v1-love/model.mjs"
import {weights} from "./v1-love/weights.mjs"
import {dateForecast} from "./v1-love/date-only.mjs"
import {timedForecast,timeCharts} from "./v1-love/timed.mjs"
import {withTotal} from "./v1-love/waves.mjs"
import {loadData} from "./v1-money-data.mjs"
import {monthlyMoney} from "./v1-money-score.mjs"

async function read(file){
  const res=await fetch("./trio-data/"+file,{credentials:"omit",redirect:"error"})
  if(!res.ok)throw Error("天体位置と配点を読み込めません。")
  return res.arrayBuffer()
}
// A single tab can now visit both charts. Only cache public data, never profiles.
const pending = new Map()
export function dataset(kind){
  if(!pending.has(kind))pending.set(kind,(kind==="love"
    ? Promise.all([read("weights.csv").then(weights),Promise.all([read("love.bin"),read("plan/noon.bin")]).then(args=>loveSky(...args))]).then(([,sky])=>sky)
    : loadData()).catch(e=>{pending.delete(kind);throw e}))
  return pending.get(kind)
}

export function annual(kind,data,profile,year){
  if(kind==="money"){
    const {periods,cusps,solar:sign}=monthlyMoney(data,profile,year)
    return {periods,noHouses:!cusps&&sign==null,values:periods.map(p=>withTotal(p.values.map(v=>v?.score)))}
  }
  const periods=profile.unknown?dateForecast(data,birth(data,profile.date,""),year)
    :timedForecast(data,timeCharts(data,profile),year)
  if(!periods[0][0])throw Error("出生当日に太陽星座が切り替わるため、出生時刻が必要です。")
  return {periods,values:periods.map(row=>withTotal(row.map(v=>v?.score)))}
}
