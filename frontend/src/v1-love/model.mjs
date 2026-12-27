import {placidus,natalHouse,solarHouse} from '../v1-houses.mjs'
import {loveRelevance} from './relevance.mjs'
import {names} from './weights.mjs'
const wrap=x=>(x%360+360)%360
const delta=(x,y)=>wrap(x-y+180)-180
const distance=(x,y)=>Math.abs(delta(x,y))
const knot=d=>4*(Date.parse(d)-Date.UTC(1952,0,1))/86400000+1
const sign=x=>Math.floor(wrap(x)/30)
export function position(data,t,j){
 const i=Math.floor(t),u=t-i,b=data[i*12+j]
 // Sidereal time advances slightly more than 180° over two knots.
 const at=n=>j===10?90*n+delta(data[(i+n)*12+j],b+90*n):delta(data[(i+n)*12+j],b)
 const a=at(-1),c=at(1),d=at(2)
 return wrap(b+u*((c-a)+u*((2*a+4*c-d)+u*(d-a-3*c)))/2)
}
// Enclose the full local day, including reversals between six-hour knots.
// Linear chord error <= max acceleration * step^2 / 8, plus float rounding.
export function birth(data,date,time,place){
 const start=knot(date)
 if(!Number.isInteger(start)||start<1||start+6>=data.length/12)throw Error('生年月日を確認してください')
 const t=start+(time?Number(time.slice(0,2))/6+Number(time.slice(3))/360:0)
 const ranges=Array.from({length:10},(_,j)=>{
 const x=position(data,t,j)
 if(time)return [x,x]
 const values=Array.from({length:5},(_,i)=>x+delta(data[(start+i)*12+j],x))
 const margin=2*.25**2/8+.0001
 return [Math.min(...values)-margin,Math.max(...values)+margin]
 })
 const [lo,hi]=ranges[0]
 const cusps=time?placidus(position(data,t,10)+place.longitude,position(data,t,11),place.latitude):null
 return {ranges,cusps,sun:sign(lo)===sign(hi)?sign(lo):null}
}

export function multiplier(row,i,sky){
 let best=row.single
 const boost=(width,max)=>row.single+(max-row.single)*Math.max(0,Math.min(1,(row.end-width)/(row.end-row.full)))
 for(let j=0;j<sky.length;j++){
 if(i===j)continue
 const w=distance(sky[i],sky[j])
 if(w>=row.end)continue
 best=Math.max(best,boost(w,row.pair))
 for(let k=j+1;k<sky.length;k++)if(k!==i)
 best=Math.max(best,boost(Math.max(w,distance(sky[i],sky[k]),distance(sky[j],sky[k])),row.triple))
 }
 return best/100
}
// Maximum error on an unwrapped interval, including cusps at 0 and 180.
export function error(x,[l,h],angle){
 const mid=(l+h)/2,half=(h-l)/2
 const low=distance(x,mid)<=half?0:Math.min(distance(x,l),distance(x,h))
 const high=distance(x+180,mid)<=half?180:Math.max(distance(x,l),distance(x,h))
 return Math.max(Math.abs(low-angle),Math.abs(high-angle))
}
export function contribution(row,natal,k,hs,factor){
 return row.points.map((pair,a)=>pair.map((base,s)=>
 base*(.6+.08*Math.max(...natal.points[a]))*k[s]*factor*
 (1+.125*hs.reduce((sum,h)=>sum+h[a][s],0))*5))
}
export function forecast(data,w,b,year,span=1){
 const relevance=loveRelevance(b)
 const out=[]
 for(let m=0;m<12;m+=span){
 const first=knot(new Date(Date.UTC(year,m,1)).toISOString())
 const stop=knot(new Date(Date.UTC(year,m+span,1)).toISOString())
 if(first<1||stop*12>data.length)throw Error('対象年が範囲外です')
 const sums=names.map(()=>({plus:0,minus:0,events:[]}))
 let days=0,excluded=0
 for(let day=first;day<stop;day+=4){
 const sky=Array.from(data.subarray((day+2)*12,(day+2)*12+10))
 let used=false
 sky.forEach((x,i)=>{
 const row=w.bodies[i],mult=multiplier(row,i,sky)
 const transitHouse=natalHouse(x,b.cusps)
 const homes=[solarHouse(x,b.sun),transitHouse].map(h=>h==null?null:h-1)
 const hs=homes.filter(h=>h!==null).map(h=>w.houses[h])
 b.ranges.forEach((range,j)=>{
 for(const {angle,k} of w.angles){
 const err=error(x,range,angle)
 if(err>=2)continue
 used=true
 const natal=w.bodies[j]
 contribution(row,natal,k,hs,mult*(1-err/2)).forEach(([plus,minus],a)=>{
 const weight=relevance(names[a],j,transitHouse)
 const p=plus*weight,n=minus*weight
 const sum=sums[a]
 sum.plus+=p;sum.minus+=n
 sum.events.push({day:1+(day-first)/4,row,natal,angle,err,mult,weight,homes,p,n})
 })
 }
 })
 })
 if(used)days++
 else excluded++
 }
 out.push(sums.map(({plus,minus,events})=>days?{
 days,excluded,plus:plus/days,minus:minus/days,score:Math.max(0,Math.min(100,50+(plus-minus)/days/2)),
 events:events.sort((a,b)=>Math.abs(b.p-b.n)-Math.abs(a.p-a.n))
 }:null))
 }
 return out
}
