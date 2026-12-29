import test from 'node:test'
import assert from 'node:assert/strict'
import {withTotal,visibleWaves,waveSegments} from '../src/v1-love/waves.mjs'
import {readFileSync} from "node:fs"
import {initialBirth} from "../src/v1-profile.mjs"
import {birth,forecast} from "../src/v1-love/model.mjs"
import {weights} from "../src/v1-love/weights.mjs"
import {solarModel} from "../src/v1-solar/model.mjs"
const raw=p=>Uint8Array.from(readFileSync("public/"+p)).buffer
const csv=raw("v1-shared/weights.csv"),bytes=raw("v1-love.bin")
const w=await weights(csv),sky=new Float32Array(bytes)
const solar=await solarModel(csv,bytes)
const personal=(year,time=initialBirth.time)=>forecast(sky,w,birth(sky,initialBirth.date,time,initialBirth),year)

test('総合運は非表示の波も含む未丸め平均。0は有効、欠測を補間しない',()=>{
  const raw=Object.freeze([0,0,0,0.19])
  assert.deepEqual(withTotal(raw),[...raw,.0475])
  assert.equal(withTotal([1,2,3])[4],null)
  for(let axis=0;axis<4;axis++)for(const missing of [null,undefined,NaN,Infinity]){
    const gap=raw.slice()
    gap[axis]=missing
    const values=[gap,raw,raw,gap,raw,gap].map(withTotal)
    for(const a of [axis,4]){
      assert.equal(values[0][a],null)
      assert.deepEqual(waveSegments(values,a).map(run=>run.map(([j])=>j)),[[1,2],[4]])
    }
    assert.equal(waveSegments(values,(axis+1)%4)[0].length,6)
  }
})
test('32通りで表示中の系列だけを描き、強調は順序だけ変える',()=>{
  for(let m=0;m<32;m++){
    const shown=Array.from({length:5},(_,i)=>!!(m&(1<<i)))
    const expected=[0,1,2,3,4].filter(i=>shown[i])
    for(const focus of [null,-1,0,1,2,3,4]){
      const actual=visibleWaves(shown,focus)
      if(shown[focus])assert.equal(actual.at(-1),focus)
      assert.deepEqual(actual.sort(),expected)
    }
  }
})
test('2026〜2040年の全月、個人2条件と太陽12星座で4波と平均が一致',()=>{
  function check(row){
    const [a,b,c,d]=row
    const expected=row.every(Number.isFinite)?(a+b+c+d)/4:null
    assert.deepEqual(withTotal(row),[...row,expected])
  }
  for(let year=2026;year<=2040;year++){
    for(const time of [initialBirth.time,''])
      for(const month of personal(year,time))check(month.map(x=>x?.score??null))
    for(const month of solar.series("love",year)){
      for(const row of month.rows)check(row.scores)
      for(const row of month.rows){
        const mean=row.direct.reduce((sum,d)=>sum+withTotal(d.scores)[4],0)/row.direct.length
        assert.ok(Math.abs(withTotal(row.scores)[4]-mean)<1e-10)
      }
    }
  }
  assert.equal(withTotal(personal(2028)[11].map(x=>x.score))[4],57.535057806584256)
  assert.equal(withTotal(solar.series('love',2027)[0].rows[0].scores)[4],63.0421222728731)
})
