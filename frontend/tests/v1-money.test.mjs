import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {forces,masterHash,parseWeights} from '../src/v1-money-data.mjs';
import {ageReading} from '../src/v1-money-reading.mjs';
import {chart,dayRange,ageOn,anniversary,DAY} from '../src/v1-money-birth.mjs';
import {daily,limitExtra,score,multipliers,timeline,worstError} from '../src/v1-money-score.mjs';

const asset=name=>readFileSync(new URL('../public/'+name,import.meta.url));
const csv=asset('v1-shared/weights.csv');
const weights=parseWeights(csv.toString());
const sky=new Float64Array(asset('v1-money-sky.bin').buffer);
const birth={date:'1992-04-18',time:'08:00',latitude:35.68,longitude:139.76};

test('age readings cover all completed ages and distinguish all four forces',()=>{
  const starts=[[0,'月期'],[8,'水星期'],[16,'金星期'],[26,'太陽期'],[36,'火星期'],
    [46,'木星期'],[56,'土星期'],[71,'天王星期'],[85,'海王星期']];
  const texts=new Set();
  for (const [i,[first,stage]] of starts.entries()) {
    for (const force of forces) {
      const reading=ageReading(first,force);
      assert.equal(reading.stage,stage);
      assert.ok(reading.text?.trim());
      texts.add(reading.text);
      for(let age=first;age<(starts[i+1]?.[0]??90);age++)
        assert.deepEqual(ageReading(age,force),reading);
    }
  }
  assert.equal(texts.size,36);
  assert.match(ageReading(12,'稼ぎ力').text,/練習.*技術/);
  assert.match(ageReading(30,'稼ぎ力').text,/技術を仕事/);
});

test('approved master bytes, no missing-value fallback',()=>{
  assert.equal(createHash('sha256').update(csv).digest('hex'),masterHash);
  assert.equal(weights.slow.length,3);
  assert.throws(()=>parseWeights(csv.toString().replace(/天体,月,.+/,'')));
  assert.throws(()=>daily([],{},weights));
});

test('only the combined daily increment is capped, independently per force',()=>{
  const cap=weights.cap;
  assert.deepEqual(limitExtra([cap*3,cap,1,2,0,0,cap,cap],cap),[cap*.75,cap*.25,1,2,0,0,cap/2,cap/2]);
  assert.equal(score(10,10),score(80,80));
  assert.equal(score(160,0),100);
  assert.equal(score(0,160),0);
});

test('transiting Moon excluded even from conjunctions, natal Moon retained',()=>{
  const natal=chart(sky,birth);
  const x=[natal.positions[1][0],30,60,90,120,150,180,210,240,270];
  const first=daily(x,natal,weights);
  assert.ok(first.moon>0);
  x[1]=270;
  assert.deepEqual(daily(x,natal,weights),first);
  assert.equal(multipliers(x,weights.planets)[1],0);
  x[5]=359; x[6]=0; x[7]=2;
  assert.equal(multipliers(x,weights.planets)[5],1.5);
});

test('unknown time: interior reversal, edge of orb and change of solar sign',()=>{
  const [center,width]=dayRange(t=>90+3*Math.cos(Math.PI*t));
  assert.ok(worstError(center,width,90)>2);
  assert.equal(worstError(180,2,180),2);
  const unknown=chart(sky,{...birth,date:'1992-04-20',unknown:true});
  assert.equal(unknown.cusps,null);
  assert.equal(unknown.solar,null);
  const noHouses=daily([20,2,60,90,120,0,120,30,34,150],unknown,weights);
  assert.ok(!noHouses.extra.some(Boolean) && !noHouses.stay.some(Boolean));
  assert.ok(noHouses.pairs.some(Boolean));
});

test('solar only uses one house per planet, without doubling or changing the daily cap',()=>{
  const half=chart(sky,{...birth,unknown:true});
  assert.equal(half.cusps,null);
  assert.equal(half.solar,0);
  const both={...half,cusps:Array.from({length:12},(_,i)=>(i+half.solar)%12*30)};
  const x=[0,20,40,80,130,0,120,31,44,75];
  const a=daily(x,half,weights), b=daily(x,both,weights);
  assert.ok(a.stay.some(Boolean));
  a.stay.forEach((v,k)=>assert.equal(v*2,b.stay[k]));
  assert.ok(a.extra.some(Boolean));
  for(let k=0;k<8;k+=2) assert.ok(a.extra[k]+a.extra[k+1]<=weights.cap+1e-10);
});

test('birth, leap days, quarter boundaries and separated daily averages',()=>{
  const born=Date.parse('2000-02-29');
  assert.equal(ageOn(born,anniversary(born,1)),1);
  const {periods}=timeline({sky,weights},birth,Date.parse(birth.date),Date.UTC(1993,0,1));
  assert.deepEqual(periods.map(p=>p.days),[74,92,92]);
  for(const p of periods){
    assert.equal((p.end-p.first)/DAY,p.days);
    p.values.forEach((v,i)=>{
      const sum=k=>Object.values(p.sums).reduce((total,s)=>total+s[k],0);
      assert.ok(Math.abs(sum(i*2)/p.days-v.plus)<1e-8);
      assert.ok(Math.abs(sum(i*2+1)/p.days-v.minus)<1e-8);
      assert.equal(score(v.plus,v.minus),v.score);
    });
  }
});
