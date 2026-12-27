import {natalHouse,solarHouse} from './v1-houses.mjs';
import { start, DAY, ageOn, anniversary, chart } from './v1-money-birth.mjs';

const moving=[0,2,3,4,5,6,7,8,9]; // retain natal Moon only
const slow=[5,6,7,8,9];
const gap=(x,y)=>Math.abs(((x-y+540)%360)-180);
const fade=(distance,full,end)=>Math.max(0,Math.min(1,(end-distance)/(end-full)));
const zeros=()=>new Float64Array(8);
export const score=(plus,minus)=>Math.max(0,Math.min(100,50+(plus-minus)/2));

export function multipliers(x,planets) {
  const rates=planets.map(p=>p.rates[0]);
  rates[1]=0;
  const triples=[];
  function raise(group,span) {
    const outer=group[0]>=5;
    if (outer && group.length===3) triples.push([group,span]);
    for (const i of group) {
      const {rates:r,full,end}=planets[i];
      const maximum=outer && group.length===2 ? 1.2 : r[group.length-1];
      rates[i]=Math.max(rates[i],r[0]+(maximum-r[0])*fade(span,full,end));
    }
  }
  for (const i of moving) for (const j of moving) {
    if (j<=i) continue;
    const d=gap(x[i],x[j]);
    if (d>5) continue;
    raise([i,j],d);
    for (const k of moving) if (k>j) {
      const span=Math.max(d,gap(x[i],x[k]),gap(x[j],x[k]));
      if (span<=5) raise([i,j,k],span);
    }
  }
  const base=rates.slice();
  for (const [group,span] of triples) for (const i of group) {
    rates[i]=Math.max(rates[i],base[i]+(1.5-base[i])*fade(span,3,5));
  }
  return rates;
}

export function limitExtra(extra,cap) {
  for (let k=0;k<8;k+=2) {
    const total=extra[k]+extra[k+1];
    if (total>cap) {
      extra[k]*=cap/total;
      extra[k+1]*=cap/total;
    }
  }
  return extra;
}

// One budget per distinct set of planets. Each system supplies only its own relevance.
export function stays(systems) {
  const groups=new Map();
  for(const places of systems){
    const buckets=new Map();
    for(const i of slow){
      const h=places[i];
      if(h==null)continue;
      if(!buckets.has(h))buckets.set(h,[]);
      buckets.get(h).push(i);
    }
    for(const [house,group] of buckets){
      if(group.length<2)continue;
      const key=group.join(",");
      if(!groups.has(key))groups.set(key,{group,houses:[]});
      groups.get(key).houses.push(house);
    }
  }
  return [...groups.values()];
}

// Absolute separation has a cusp at 0 and 180. A continuous interval
// crossing either cusp is only eligible if even its farthest point qualifies.
export function worstError(distance,width,angle) {
  return Math.abs(distance-angle)+width;
}

export function daily(x,natal,w) {
  if (x.length!==10 || !x.every(Number.isFinite)) throw Error('天体暦に欠測があります。');
  const {planets}=w, rates=multipliers(x,planets);
  const systems=[];
  if(natal.solar!=null)systems.push(Array.from(x,v=>solarHouse(v,natal.solar)));
  if(natal.cusps)systems.push(Array.from(x,v=>natalHouse(v,natal.cusps)));
  const rel=Array.from(x,(_,i)=>systems.length?w.houses[0].map((_,k)=>
    systems.reduce((sum,places)=>sum+w.houses[places[i]-1][k],0)):null);
  const scale=(i,k)=>rel[i] ? 1+.125*rel[i][k>>1] : 1;
  const base=zeros(),stay=zeros(),pairs=zeros(),extra=zeros();
  let rejected=0, contacts=0, moon=0;
  for (const i of moving) {
    for (let j=0;j<10;j++) {
      const [center,width]=natal.positions[j];
      const d=gap(x[i],center);
      for (const {angle,factor} of w.angles) {
        if (Math.abs(d-angle)>=2+width) continue;
        const error=worstError(d,width,angle);
        if (error>=2) { rejected++; continue; }
        contacts++;
        if (j===1) moon++;
        const influence=5*rates[i]*(1-error/2);
        for (let k=0;k<8;k++) {
          const p=planets[j].points;
          const affinity=.6+.08*Math.max(p[k],p[k^1]);
          base[k]+=planets[i].points[k]*affinity*factor[k%2]*influence*scale(i,k);
        }
      }
    }
  }

  const single=(i,k)=>planets[i].points[k]*planets[i].rates[0];
  for (const {group:g,houses} of stays(systems)) {
    const budget=g.length===2 ? 8 : g.length===3 ? 14 : 18;
    for (let k=0;k<8;k+=2) {
      const plus=g.reduce((v,i)=>v+single(i,k),0);
      const minus=g.reduce((v,i)=>v+single(i,k+1),0);
      if (!plus && !minus) continue;
      const amount=budget*houses.reduce((sum,h)=>sum+w.houses[h-1][k/2],0)/4;
      stay[k]+=amount*plus/(plus+minus);
      stay[k+1]+=amount*minus/(plus+minus);
    }
  }
  for (const i of slow) for (const j of slow) {
    if (i>=j) continue;
    const distance=gap(x[i],x[j]);
    for (const a of w.slow) {
      const weight=(1-Math.abs(distance-a.angle)/a.orb)*a.scale;
      if (weight<=0) continue;
      for (let k=0;k<8;k++) {
        const value=(single(i,k)*scale(i,k)+single(j,k)*scale(j,k))/2*a.factor[k%2]*weight;
        pairs[k]+=value;
        if (rel[i]) extra[k]+=value*(rel[i][k>>1]+rel[j][k>>1])*a.relevance;
      }
    }
  }
  return {base,stay,pairs,extra:limitExtra(extra,w.cap),contacts,rejected,moon};
}

export function timeline({sky,weights},birth,from=Date.parse(birth.date),until=anniversary(Date.parse(birth.date),90)) {
  const natal=chart(sky,birth);
  const born=Date.parse(birth.date);
  const periods=[];
  for (let first=from;first<until;) {
    const date=new Date(first);
    const end=Math.min(until,Date.UTC(date.getUTCFullYear(),Math.floor(date.getUTCMonth()/3)*3+3,1));
    const sums={base:zeros(),stay:zeros(),pairs:zeros(),extra:zeros()};
    let contacts=0,rejected=0,moon=0,days=0;
    for (let day=first;day<end;day+=DAY) {
      const index=(day-start)/DAY*12;
      const part=daily(sky.subarray(index,index+10),natal,weights);
      rejected+=part.rejected;
      if (part.rejected && !part.contacts && !part.stay.some(Boolean) && !part.pairs.some(Boolean)) continue;
      contacts+=part.contacts;
      moon+=part.moon;
      days++;
      for (const key in sums) for (let k=0;k<8;k++) sums[key][k]+=part[key][k];
    }
    const values=Array.from({length:4},(_,f)=>{
      if (!days) return null;
      const side=k=>(sums.base[k]+sums.stay[k]+sums.pairs[k])/days;
      const k=f*2;
      const addPlus=sums.extra[k]/days,addMinus=sums.extra[k+1]/days;
      const plus=side(k)+addPlus,minus=side(k+1)+addMinus;
      return {plus,minus,score:score(plus,minus),before:score(side(k),side(k+1)),addPlus,addMinus};
    });
    periods.push({first,end,age:ageOn(born,first),values,days,contacts,rejected,moon,sums});
    first=end;
  }
  return {periods,solar:natal.solar,cusps:natal.cusps};
}
