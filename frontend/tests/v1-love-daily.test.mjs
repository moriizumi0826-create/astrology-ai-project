import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dailyView} from '../src/v1-love/daily.mjs'
import {withTotal} from '../src/v1-love/waves.mjs'
import {initialBirth} from '../src/v1-profile.mjs'
import {timedForecast,timeCharts} from '../src/v1-love/timed.mjs'

test('daily view follows calendar and selected day across short months',()=>{
  const row={direct:[]}
  for(const [year,m,last] of [[2026,0,31],[2027,1,28],[2028,1,29],[2028,3,30],[2040,1,29],[2040,11,31]]){
    const view=dailyView(year,m,31,row)
    assert.equal(view.values.length,last)
    assert.equal(view.day,last)
    assert.deepEqual(view.scores,Array(5).fill(null))
  }
})
test('use the daily score, with no rescaling, zero substitution or premature rounding',()=>{
  const points=[49.995,76.25,0,100]
  const solar={direct:[{scores:points}]}
  const personal=points.map(score=>({score:10,days:[{score,prior:90}]}))
  for(const row of [solar,personal])
    assert.deepEqual(dailyView(2027,0,1,row).scores,withTotal(points))
  personal[0]=null
  assert.deepEqual(dailyView(2027,0,1,personal).scores,[null,76.25,0,100,null])
})
test('timed chart uses the actual daily totals for April, September and October',()=>{
  const data=new Float32Array(Uint8Array.from(readFileSync(new URL('../public/v1-love.bin',import.meta.url))).buffer)
  const months=timedForecast(data,timeCharts(data,initialBirth,true),2027)
  for(const [m,d,expected] of [[3,28,'74.04'],[8,28,'67.37'],[9,11,'73.82']])
    assert.equal(dailyView(2027,m,d,months[m]).scores[4].toFixed(2),expected)
})
