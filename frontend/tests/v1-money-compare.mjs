// Offline, synthetic charts only. Run from frontend. No source files are modified.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {forces, parseWeights} from '../src/v1-money-data.mjs';
import {DAY,start,chart,sign} from '../src/v1-money-birth.mjs';
import {timeline,daily,score} from '../src/v1-money-score.mjs';

const [vault,folder]=process.argv.slice(2);
const read=p=>readFileSync(p,'utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
const csv=readFileSync('public/v1-shared/weights.csv');
assert.deepEqual(csv,readFileSync(vault+'/3機能の共通仮配点表.csv'));
assert.deepEqual(csv,readFileSync('dist/v1-shared/weights.csv'));
const sky=new Float64Array(readFileSync('public/v1-money-sky.bin').buffer);
const weights=parseWeights(csv.toString());
const inputs=['調整','検証'].flatMap(s=>read(folder+'/'+s+'出生図.csv'));
const expected=read(vault+'/生涯金運・長周期天体の関連度補正36例.csv');
assert.equal(new Set(inputs.map(row=>row[0])).size,36);
const charts=JSON.parse(execFileSync('python',['-B','-c',`
import swisseph as s,sys,json
rows=[]
for _,date,h,lat,lon,_ in json.load(sys.stdin):
    jd=s.julday(*map(int,date.split('-')),int(h)-9)
    rows.append([s.houses_ex(jd,float(lat),float(lon),b'P')[0],
                 *[s.calc_ut(jd,i,s.FLG_MOSEPH)[0][0] for i in range(10)]])
print(json.dumps(rows))
`],{input:JSON.stringify(inputs),env:{...process.env,PYTHONUTF8:'1'}}));

function exactValues(natal,first,end){
  const total=new Float64Array(8),extra=new Float64Array(8);
  for(let d=first;d<end;d+=DAY){
    const i=12*(d-start)/DAY;
    const part=daily(sky.subarray(i,i+10),natal,weights);
    for(let k=0;k<8;k++){
      total[k]+=part.base[k]+part.stay[k]+part.pairs[k];
      extra[k]+=part.extra[k];
    }
  }
  const days=(end-first)/DAY;
  return forces.map((_,i)=>{
    const k=2*i, plus=total[k]/days,minus=total[k+1]/days;
    const addPlus=extra[k]/days,addMinus=extra[k+1]/days;
    return {before:score(plus,minus),score:score(plus+addPlus,minus+addMinus),addPlus,addMinus};
  });
}

const direct=[0,0,0,0], interpolated=[0,0,0,0], seen=new Set();
let displayDiff=0;
const begin=performance.now();
for(const [n,[id,date,h,lat,lon]] of inputs.entries()){
  const birth={date,time:h.padStart(2,'0')+':00',latitude:+lat,longitude:+lon};
  const [cusps,...planets]=charts[n];
  const exact={positions:planets.map(p=>[p,0]),solar:sign(planets[0]),cusps};
  const {periods,solar,cusps:rising}=timeline({sky,weights},birth,Date.UTC(2027,0),Date.UTC(2037,0));
  assert.ok(rising.every((x,i)=>Math.abs((x-cusps[i]+540)%360-180)<.0002));
  assert.equal(solar,exact.solar);
  const legacy={...exact,cusps:cusps.map((_,i)=>(sign(cusps[0])+i)%12*30)};
  const control=periods.map(p=>exactValues(legacy,p.first,p.end));
  const check=periods.map(p=>exactValues(exact,p.first,p.end));
  for(const row of expected.filter(r=>r[1]===id)){
    const [,year,month]=row[3].match(/(\d+)年(\d+)/);
    const quarter=periods.findIndex(p=>p.first===Date.UTC(+year,+month-1));
    const f=forces.indexOf(row[4]);
    seen.add([id,quarter,f].join('/'));
    const vals=periods[quarter].values[f];
    ['before','score','addPlus','addMinus'].forEach((key,i)=>{
      const target=Number(row[[5,6,8,9][i]]);
      direct[i]=Math.max(direct[i],Math.abs(control[quarter][f][key]-target));
      interpolated[i]=Math.max(interpolated[i],Math.abs(vals[key]-check[quarter][f][key]));
      if(i===1 && vals.score.toFixed(1)!==check[quarter][f][key].toFixed(1)) displayDiff++;
    });
  }
  if(n<3){
    const unknown={...birth,unknown:true};
    const other=timeline({sky,weights},unknown,Date.UTC(2027,0),Date.UTC(2037,0));
    assert.equal(other.cusps,null);
    assert.equal(other.solar,solar);
    const summaries=list=>forces.map((_,k)=>{
      const series=list.map(p=>p.values[k].score);
      return [Math.min(...series).toFixed(2),Math.max(...series).toFixed(2)].join('–');
    });
    const ranges=chart(sky,unknown).positions;
    planets.forEach((x,i)=>assert.ok(Math.abs((x-ranges[i][0]+540)%360-180)<=ranges[i][1]));
    console.log(id,summaries(periods),summaries(other.periods),'unknown Moon contacts',other.periods.reduce((s,p)=>s+p.moon,0));
  }
}
console.log({points:seen.size,direct,interpolated,displayDiff,ms:Math.round(performance.now()-begin)});
assert.equal(seen.size,5760);
assert.ok(Math.max(...direct)<6e-8);
assert.ok(Math.max(...interpolated)<1e-4);
assert.equal(displayDiff,0);
