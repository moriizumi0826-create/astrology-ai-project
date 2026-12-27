import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {birth,forecast,error,contribution,multiplier} from '../src/v1-love/model.mjs'
import {weights} from '../src/v1-love/weights.mjs'
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url))
const csv=read('v1-shared/weights.csv'),w=await weights(csv)
const raw=read('v1-love.bin'),data=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
test('共通CSVの検証と手計算例',async()=>{
 await assert.rejects(weights(csv.subarray(1)))
 const scores=contribution(w.bodies[6],w.bodies[3],[1,1],[w.houses[6],w.houses[6]],1)
 assert.deepEqual(scores[1],[0,20])
 assert.ok(Math.abs(scores[3][0]-34.5)<1e-6&&Math.abs(scores[3][1]-13.8)<1e-6)
})
test('短弧、合の境界、日内で許容角を外れる場合',()=>{
 const p=w.bodies[9]
 assert.equal(multiplier(p,0,[359,1]),.45)
 assert.equal(multiplier(p,0,[359,2]),.3)
 assert.equal(multiplier(p,0,[359,0,359.5]),1)
 assert.equal(error(0,[358,362],0),2)
 assert.equal(error(0,[55,305],60),120)
})
test('時刻不明と欠測・うるう年',()=>{
 const b=birth(data,'2000-03-20','')
 assert.equal(b.sun,null);assert.equal(b.cusps,null)
 assert.ok(b.ranges[1][1]-b.ranges[1][0]>4)
 const year=forecast(data,w,b,2028)
 assert.equal(year[1][0].days+year[1][0].excluded,29)
 assert.ok(year.flat().every(a=>a.events.every(e=>e.natal.name!=='月'&&e.homes.every(h=>h===null))))
 assert.ok(forecast(data,w,{...b,ranges:Array(10).fill([0,360])},2028).flat().every(a=>a===null))
})
test('架空3例の差と同時上昇、月別と四半期',()=>{
 const peaks=[]
 for(const [date,time,latitude,longitude] of [['1992-04-18','08:00',35.68,139.76],['1985-09-03','17:00',43.06,141.35],['1999-12-20','22:00',33.59,130.4]]){
 const b=birth(data,date,time,{latitude,longitude})
 if(date==='1992-04-18')assert.ok(Math.abs(b.cusps[0]-79.76)<.02) // Swiss Ephemeris ASC 79.76°
 const t=performance.now(),y=forecast(data,w,b,2027),ms=performance.now()-t
 const q=forecast(data,w,b,2027,3)
 const top=y[0].map((_,i)=>1+y.findIndex(m=>m[i].score===Math.max(...y.map(z=>z[i].score))))
 console.log(date,b.cusps,ms.toFixed(1),top,q[0].map(o=>o.score.toFixed(2)))
 peaks.push(top.join())
 assert.equal(y.length,12);assert.equal(q.length,4)
 assert.ok(y.flat().every(o=>o.score>=0&&o.score<=100&&o.plus>=0&&o.minus>=0))
 assert.ok(y.slice(1).some((m,i)=>m.filter((a,j)=>a.score>y[i][j].score).length>=2))
 }
 assert.equal(new Set(peaks).size,3)
})
