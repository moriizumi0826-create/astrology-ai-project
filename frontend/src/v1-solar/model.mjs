import {weights as planWeights, multiplier, goals, axes} from "../v1-plan-core.mjs"
import {weights as loveWeights, names} from "../v1-love/weights.mjs"

import {stays,correctDay} from "./direct.mjs"

export const signs="牡羊座 牡牛座 双子座 蟹座 獅子座 乙女座 天秤座 蠍座 射手座 山羊座 水瓶座 魚座".split(" ")
export const years=Array.from({length:15},(_,i)=>2026+i)
export {goals,names}
const fields=[...names,...axes]
const day=86400000
const origin=Date.UTC(1952,0,1)
const skyHash="5c85a91f78820b37e7421fa93ead88a857b7742a6b7fd9ec60ee393ee7b36ca1"

// The only inputs are the two public assets. No natal chart or profile.
export async function solarModel(csv,bytes){
  const [plan,love,digest]=await Promise.all([
    planWeights(csv),loveWeights(csv),crypto.subtle.digest("SHA-256",bytes)
  ])
  if(Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("")!==skyHash)
    throw Error("天体位置を確認できません。")
  const sky=new Float32Array(bytes)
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
  const stay=stays(sky,origin)
  const cache=new Map(),months=new Map()
  // Month and quarter boundaries are JST calendar dates indexed by UTC day number.
  function period(year,month,span){
    if(!years.includes(year)||!Number.isInteger(month)||month<0||month+span>12||
       ![1,3].includes(span)||month%span)throw RangeError("期間外です。")
    const start=Date.UTC(year,month,1),end=Date.UTC(year,month+span,1)
    const key=start+":"+span
    const store=span===1?months:cache
    if(store.has(key))return store.get(key)
    // Daily evidence is needed only for the visible year.
    if(span===1&&months.size>=12)months.clear()
    const matrix=()=>signs.map(()=>fields.map(()=>0))
    const sums=matrix(),parts=[matrix(),matrix(),matrix()],counts=[0,0,0]
    const direct=span===1?signs.map(()=>[]):null
    for(let t=start;t<end;t+=day){
      const part=span===1?Math.min(2,Math.floor((t-start)/day/10)):new Date(t).getUTCMonth()-month
      counts[part]++
      const offset=(t-origin)/day*48+36
      const pos=sky.subarray(offset,offset+10)
      if(pos.length!==10||!pos.every(x=>x>=0&&x<=360))throw Error("正午の位置が不足しています。")
      const daily=direct?.map(()=>[])
      for(const [i,x] of pos.entries()){
        const scale=multiplier(plan.planets[i],pos,i)
        const zodiac=Math.floor(x/30)%12
        const run=direct&&stay((t-origin)/day,i,zodiac)
        for(let s=0;s<12;s++){
          const row=net[i][(zodiac-s+12)%12]
          if(daily){
            daily[s].push({i,house:(zodiac-s+12)%12+1,date:(t-start)/day+1,stay:run,v:row.slice(0,4).map(v=>v*scale)})
          }
          for(let a=daily?4:0;a<fields.length;a++){
            const value=scale*row[a]
            sums[s][a]+=value
            parts[part][s][a]+=value
          }
        }
      }
      daily?.forEach((events,s)=>{
        correctDay(events)
        direct[s].push(events)
        for(const {v} of events)for(let a=0;a<4;a++){
          sums[s][a]+=v[a]
          parts[part][s][a]+=v[a]
        }
      })
    }
    function normalize(table,n){
      const means=fields.map((_,a)=>table.reduce((v,r)=>v+r[a],0)/12)
      return table.map(row=>row.map((v,a)=>50+2.5*(v-means[a])/n))
    }
    const slices=parts.map((part,i)=>normalize(part,counts[i]))
    const result=normalize(sums,(end-start)/day).map((values,s)=>({values,direct:direct?.[s],parts:slices.map(part=>part[s])}))
    store.set(key,result)
    return result
  }
  function series(kind,year,goal){
    if(kind!=="love"&&kind!=="plan")throw RangeError("対象外です。")
    const loveMode=kind==="love"
    return Array.from({length:loveMode?12:20},(_,i)=>{
      const y=year+(loveMode?0:Math.floor(i/4)),m=loveMode?i:i%4*3
      const label=y+"年"+(m+1)+(loveMode?"":"〜"+(m+3))+"月"
      const rows=period(y,m,loveMode?1:3).map(({values,parts,direct})=>{
        if(loveMode)return {direct,parts,swings:parts.map(p=>p.slice(0,4).map(x=>x-50)),scores:values.slice(0,4),effects:values.slice(0,4).map(v=>v-50)}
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
  if(!pending)pending=Promise.all([asset("v1-shared/weights.csv"),asset("v1-love.bin")])
    .then(([csv,sky])=>solarModel(csv,sky)).catch(error=>{pending=null;throw error})
  return pending
}
