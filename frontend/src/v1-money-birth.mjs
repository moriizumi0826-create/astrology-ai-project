import { normalizeBirthDate, normalizeBirthTime } from './birth-input.mjs';

export const DAY = 86400000;
export const start = Date.UTC(1951,11,20);
export const wrap = x => ((x%360)+360)%360;
export const sign = x => Math.floor(wrap(x)/30);
const rad = Math.PI/180;

// Twelve surrounding JST noons. Unwrap longitude before interpolation.
// Column 10 is sidereal time: remove one complete turn per day first.
function trajectory(sky,index,planet) {
  const center = sky[index*12+planet];
  const values = [];
  for (let i=-5;i<=6;i++) {
    const delta = sky[(index+i)*12+planet]-center;
    if (!Number.isFinite(delta)) throw Error('出生時の天体暦が不足しています。');
    values.push(wrap(delta+180)-180);
  }
  // Forward differences in Newton form.
  for (let k=1;k<12;k++) {
    for (let j=11;j>=k;j--) values[j]=(values[j]-values[j-1])/k;
  }
  return t => {
    let v=values[11];
    for (let j=10;j>=0;j--) v=values[j]+(t+5-j)*v;
    return center+v+(planet===10 ? t*360 : 0);
  };
}

// Include interior reversals, the midnight limit and a conservative allowance
// for movement between minute samples (20°/day) and interpolation error.
export function dayRange(position) {
  let low=Infinity, high=-Infinity;
  for (let i=0;i<=1440;i++) {
    const x=position(i/1440-.5);
    low=Math.min(low,x);
    high=Math.max(high,x);
  }
  return [(high+low)/2,(high-low)/2+20/2880+0.0001];
}

export function chart(sky,{date,time,latitude,longitude,unknown}) {
  if (!normalizeBirthDate(date) || date<'1952-01-01' || date>'2027-12-31' ||
      date>new Date(Date.now()+9*3600000).toISOString().slice(0,10))
    throw Error('1952年から今日までの対応する生年月日を入力してください。');
  if (!unknown && !normalizeBirthTime(time)) throw Error('時刻を入力するか「時刻不明」を選んでください。');
  const index=(Date.parse(date)-start)/DAY;
  const [hours,minutes]=unknown ? [] : time.split(':').map(Number);
  const t=unknown ? null : (hours*60+minutes)/1440-.5;
  const positions=Array.from({length:10},(_,i)=>{
    const at=trajectory(sky,index,i);
    return unknown ? dayRange(at) : [at(t),0];
  });
  const [sun,width]=positions[0];
  const solar=sign(sun-width)===sign(sun+width) ? sign(sun) : null;
  let asc=null;
  if (!unknown) {
    const theta=(trajectory(sky,index,10)(t)+longitude)*rad;
    const eps=trajectory(sky,index,11)(t)*rad;
    asc=sign(Math.atan2(Math.cos(theta),-Math.sin(theta)*Math.cos(eps)-Math.tan(latitude*rad)*Math.sin(eps))/rad);
    if (!Number.isFinite(asc)) throw Error('出生地を確認してください。');
  }
  return {positions,solar,asc};
}

export function anniversary(birth,age) {
  const d=new Date(birth);
  const y=d.getUTCFullYear()+age, m=d.getUTCMonth();
  return Math.min(Date.UTC(y,m,d.getUTCDate()),Date.UTC(y,m+1,0));
}

export function ageOn(birth,day) {
  let years=new Date(day).getUTCFullYear()-new Date(birth).getUTCFullYear();
  if (day<anniversary(birth,years)) years--;
  const from=anniversary(birth,years);
  return years+(day-from)/(anniversary(birth,years+1)-from);
}
