import {withTotal} from './waves.mjs'

// Month is zero-based, preferred day is one-based. Keep the preference when
// February (or a 30-day month) temporarily shortens the available range.
export function dailyView(year,month,preferred,row){
  const count=new Date(Date.UTC(year,month+1,0)).getUTCDate()
  const day=Math.max(1,Math.min(count,preferred))
  const values=Array.from({length:count},(_,i)=>withTotal(
    Array.isArray(row)?row.map(w=>w?.days[i]?.score):row.direct[i]?.scores??[]
  ))
  return {day,values,scores:values[day-1]}
}
