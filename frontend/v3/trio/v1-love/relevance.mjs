import {natalHouse} from "../v1-houses.mjs"
import {planets} from "./weights.mjs"

const rulers = "火星 金星 水星 月 太陽 水星 金星 火星 木星 土星 土星 木星".split(" ")
const themes = {
  出会い: {central:["金星"], houses:[5,7,11]},
  ときめき: {central:["金星","火星"], houses:[5]},
  関係の進展: {central:["金星"], houses:[5,7]},
  絆の深まり: {central:["月","金星"], houses:[4,7,8]}
}

// Both engines store the exact natal longitude in range[0] for a known
// time. Without cusps neither endpoint of an uncertain range is a house.
export function loveRelevance({cusps,ranges}){
  const known=cusps?.length===12 && cusps.every(Number.isFinite)
  const byTheme=new Map()
  for(const [name,{central,houses}] of Object.entries(themes)){
    const main=new Set(central)
    if(known)for(const h of houses)main.add(rulers[Math.floor(cusps[h-1]/30)])
    const byBirth=planets.map((body,j)=>{
      if(main.has(body))return 1.5
      if(!known)return 1
      const house=natalHouse(ranges[j][0],cusps)
      if(house==null)return 1
      return houses.includes(house)?1.25:null
    })
    byTheme.set(name,{byBirth,houses})
  }
  return (name,j,transitHouse)=>{
    const {byBirth,houses}=byTheme.get(name)
    return byBirth[j]??(transitHouse==null||houses.includes(transitHouse)?1:0.4)
  }
}
