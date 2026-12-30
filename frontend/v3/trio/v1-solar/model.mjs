import {weights as planWeights, multiplier, goals, axes} from "../v1-plan-core.mjs"
import {weights as loveWeights, names} from "../v1-love/weights.mjs"

import {loveSky,loveYears,lastYear} from "../v1-love/calendar.mjs"
import {loveMonth} from "./direct.mjs"

export const signs="牡羊座 牡牛座 双子座 蟹座 獅子座 乙女座 天秤座 蠍座 射手座 山羊座 水瓶座 魚座".split(" ")
export const years=Array.from({length:15},(_,i)=>2026+i)
export {goals,names}
const fields=[...names,...axes]
const day=86400000
const origin=Date.UTC(1952,0,1)
export const rangeFor=(kind,goal)=>kind==="love"||goals[goal]==="結婚"?loveYears:years

// The only inputs are the two public assets. No natal chart or profile.
export async function solarModel(csv,bytes,extra){
  const [plan,love,sky]=await Promise.all([planWeights(csv),loveWeights(csv),loveSky(bytes,extra)])
  const mix=plan.labels.map((labels,g)=>labels.map((label,k)=>{
    const [plus,minus]=plan.wishes[g][k]
    if(plus!==minus||!fields.includes(label))throw Error("望みの配分を確認できません。")
    return {axis:fields.indexOf(label),share:plus/100}
  }))
  // Keep just the four action axes from plan. Its two relationship
  // axes are shared with the corresponding love fields in the same CSV.
  const bodies=plan.planets.map((p,i)=>[...love.bodies[i].points,...p.v.slice(0,axes.length)])
  const houses=plan.houses.map((h,i)=>[...love.houses[i],...h.slice(0,axes.length)])
  const net=bodies.map(body=>houses.map(house=>body.map(([p,n],a)=>p*house[a][0]-n*house[a][1])))
  const cache=new Map(),months=new Map()
  // Month and quarter boundaries are JST calendar dates indexed by UTC day number.
  function period(year,month,span){
    if(!(span===1?loveYears:years).includes(year)||!Number.isInteger(month)||month<0||month+span>12||
       ![1,3].includes(span)||month%span)throw RangeError("期間外です。")
    const start=Date.UTC(year,month,1),end=Date.UTC(year,month+span,1)
    const key=start+":"+span
    const store=span===1?months:cache
    if(store.has(key))return store.get(key)
    // Daily evidence is needed only for the visible year.
    if(span===1){
      if(months.size>=12)months.clear()
      const rows=loveMonth(sky,year,month)
      store.set(key,rows)
      return rows
    }
    const matrix=()=>signs.map(()=>fields.map(()=>0))
    const sums=matrix(),parts=[matrix(),matrix(),matrix()],counts=[0,0,0]
    for(let t=start;t<end;t+=day){
      const part=new Date(t).getUTCMonth()-month
      counts[part]++
      const offset=(t-origin)/day*48+36
      const pos=sky.subarray(offset,offset+10)
      if(pos.length!==10||!pos.every(x=>x>=0&&x<=360))throw Error("正午の位置が不足しています。")
      for(const [i,x] of pos.entries()){
        const scale=multiplier(plan.planets[i],pos,i)
        const zodiac=Math.floor(x/30)%12
        for(let s=0;s<12;s++){
          const row=net[i][(zodiac-s+12)%12]
          for(let a=0;a<fields.length;a++){
            const value=scale*row[a]
            sums[s][a]+=value
            parts[part][s][a]+=value
          }
        }
      }
    }
    function normalize(table,n){
      const means=fields.map((_,a)=>table.reduce((v,r)=>v+r[a],0)/12)
      return table.map(row=>row.map((v,a)=>50+2.5*(v-means[a])/n))
    }
    const slices=parts.map((part,i)=>normalize(part,counts[i]))
    const result=normalize(sums,(end-start)/day).map((values,s)=>({values,parts:slices.map(part=>part[s])}))
    store.set(key,result)
    return result
  }
  const marriages=new Map()
  function marriage(year,m){
    const key=year*12+m
    if(!marriages.has(key)){
      const months=[0,1,2].map(i=>period(year,m+i,1))
      const rows=signs.map((_,s)=>{
        const parts=months.map(rows=>rows[s].scores)
        const days=months.flatMap(rows=>rows[s].direct)
        const mean=k=>days.reduce((v,d)=>v+d.scores[k],0)/days.length
        const effects=row=>[0,0,(row[2]-50)/2,(row[3]-50)/2]
        const progress=mean(2),bond=mean(3)
        return {parts,swings:parts.map(effects),effects:effects([0,0,progress,bond]),scores:[(progress+bond)/2]}
      })
      marriages.set(key,rows)
    }
    return marriages.get(key)
  }
  function series(kind,year,goal){
    if(kind!=="love"&&kind!=="plan")throw RangeError("対象外です。")
    const loveMode=kind==="love"
    const wedding=!loveMode&&goals[goal]==="結婚"
    if(wedding&&year>lastYear-4)throw RangeError("期間外です。")
    return Array.from({length:loveMode?12:20},(_,i)=>{
      const y=year+(loveMode?0:Math.floor(i/4)),m=loveMode?i:i%4*3
      const label=y+"年"+(m+1)+(loveMode?"":"〜"+(m+3))+"月"
      const rows=loveMode?period(y,m,1):wedding?marriage(y,m):period(y,m,3).map(({values,parts})=>{
        function weighted(row){
          const effects=fields.map(()=>0)
          for(const {axis,share} of mix[goal])effects[axis]=(row[axis]-50)*share
          return effects
        }
        const effects=weighted(values)
        return {parts,swings:parts.map(weighted),scores:[50+effects.reduce((a,b)=>a+b,0)],effects}
      })
      return {year:y,month:m,label,rows}
    })
  }
  return {series}
}

async function asset(file){
  const res=await fetch("./"+file,{credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"})
  if(!res.ok)throw Error("データを読み込めません。")
  return res.arrayBuffer()
}
let pending
export function loadSolar(){
  if(!pending)pending=Promise.all([asset("trio-data/weights.csv"),asset("trio-data/love.bin"),asset("trio-data/plan/noon.bin")])
    .then(args=>solarModel(...args)).catch(error=>{pending=null;throw error})
  return pending
}
