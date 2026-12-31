import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chartFor, contributions, graphScores, lovePeak, projectLove, LOVE_VERSION } from '../v3/love-outlook.mjs'

test('love: verified revision, old contract and context mismatch fail closed',()=>{
  assert.throws(()=>projectLove({love_version:'old',love_revision:1},1))
  assert.throws(()=>projectLove({love_version:LOVE_VERSION,love_revision:1},2))
  assert.throws(()=>projectLove({love_version:LOVE_VERSION,love_revision:null},null))
  assert.throws(()=>projectLove({love_version:LOVE_VERSION,love_revision:1,
    yearly_data:[{date:'2027-01-01'}],love_input:{sky:Array(5),start:'2026-12-31'}},1))
})

test('love: no time, sign ingress, 0 degrees and missing money do not invent a reading',()=>{
  const chart=chartFor({mode:'date',samples:[359.8,0,.2,.4,.6].map(n=>Array(10).fill(n))})
  assert.equal(chart.sun,null)
  assert.equal(chart.cusps,null)
  const fields={work:7,general:3,money:null,love:80,total:50}
  assert.deepEqual(graphScores(fields,60.2845),{...fields,love:20.6,total:null})
  assert.equal(graphScores({...fields,money:20},null).total,null)
})

test('love: signed conversion from all four waves and total half-even including negatives',()=>{
  const vals={general:7,work:0,money:1.4,total:-77,love:88}
  assert.deepEqual(graphScores(vals,65.23859375),{...vals,love:30.4,total:10})
  assert.equal(graphScores({...vals,money:3},50).total,2)
  assert.equal(graphScores({...vals,money:-21},50).total,-4)
  assert.equal(graphScores(vals,0).love,-100)
  assert.equal(graphScores(vals,100).love,100)
})

test('love: peaks use raw values, include exact ties, skip missing and retain zero',()=>{
  const rows=[null,...[70.01,70.02,70.02].map(v=>({values:[v]}))]
  assert.deepEqual(lovePeak(rows,0),[2,3])
  assert.deepEqual(lovePeak([null],0),[])
  assert.deepEqual(lovePeak([{values:[0]}],0),[0])
})

test('love: prose requires the actual natal house, direction, angle and overlapping date',()=>{
  const event={label:'運行金星 × 出生太陽 60°',value:4,natal:true,i:3,j:0,angle:60,birthHouse:7}
  const row=e=>({date:'2027-01-23',ledger:[[e],[],[],[]]})
  const a={t_planet:'VENUS',n_planet:'SUN',aspect_angle:60,natal_house:7,
    start_date:'2027-01-20',end_date:'2027-01-23',genre_descriptions:{love:'一致'}}
  for(const diff of [{t_planet:'SUN',n_planet:'VENUS'},{natal_house:1},{aspect_angle:0},
    {end_date:'2027-01-22'},{genre_descriptions:{love:'',general:'別分野'}}]){
    assert.equal(contributions(row(event),0,[{...a,...diff}])[0].text,'')
  }
  for(const diff of [{birthHouse:null},{natal:false}]){
    assert.equal(contributions(row({...event,...diff}),0,[a])[0].text,'')
  }
  const [total]=contributions({daily:[row(event),row({...event,value:2})]},4,[a])
  assert.equal(total.text,'一致')
  assert.equal(total.value,.75)
  const turn={...a,motion_periods:[
    {start_date:'2027-01-20',end_date:'2027-01-22',retrograde:false,description:'通常'},
    {start_date:'2027-01-23',end_date:'2027-01-23',retrograde:true,description:'逆行文'}
  ]}
  const [mixed]=contributions({daily:[{...row(event),date:'2027-01-22'},row(event)]},0,[turn])
  assert.deepEqual(mixed.readings.map(r=>[r.text,r.dates]),[['一致',['2027-01-22']],['逆行文',['2027-01-23']]])
  assert.equal(mixed.value,4)
  const [retro]=contributions(row(event),0,[turn])
  assert.equal(retro.readings[0].text,'逆行文')
  assert.equal(retro.text,'')
})
