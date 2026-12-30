import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {solarModel,goals,signs,years} from '../src/v1-solar/model.mjs'
import {posts} from '../src/v1-solar/story.mjs'
const raw=p=>Uint8Array.from(readFileSync('public/'+p)).buffer
const csv=raw('v1-shared/weights.csv'),sky=raw('v1-love.bin')
const model=await solarModel(csv,sky)
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+" vs "+y)

test('太陽星座｜指定3例と月別・四半期別の実数',()=>{
  const [january]=model.series('love',2027)
  assert.deepEqual(january.rows.slice(0,2).map(row=>row.scores.map(x=>+x.toFixed(2))),
    [[62.52,82.19,52.47,54.99],[54.26,70.50,60.90,73.43]])
  const original=model.series('plan',2027,goals.indexOf('結婚'))[0]
  assert.deepEqual(original.rows.slice(0,2).map(row=>row.parts[0].slice(0,4).map(x=>+x.toFixed(2))),
    [[62.52,82.19,52.47,54.99],[54.26,70.50,60.90,73.43]])
  close(model.series('plan',2027,goals.indexOf('転職'))[0].rows[2].scores[0],63.86259357)
})

test('太陽星座｜全期間の恋愛の日平均・人生プラン12星座平均・全11種と投稿の対応',()=>{
  assert.equal(goals.length,11)
  assert.equal(signs.length,12)
  assert.equal(years.length,15)
  let count=0,repeats=0
  function check(period,kind,goal){
    const texts=posts(period,kind,goal)
    assert.equal(texts.length,12)
    const withoutTime=texts.map(x=>x.body.replace(/\d+月|[上中下]旬/g,""))
    assert.equal(new Set(withoutTime).size,12,period.label+" "+(goals[goal]??"恋愛"))
    repeats+=texts.length-new Set(texts.map(x=>x.body)).size
    assert.deepEqual(texts,posts(period,kind,goal))
    texts.forEach(({text,body},i)=>{
      assert.ok(signs.every(name=>!body.includes(name)))
      assert.equal(text,period.label+"｜"+(kind==='love'?'恋愛':goals[goal])+"｜"+signs[i]+"\n"+body)
      assert.doesNotMatch(text,/歳|出生|緯度|経度|鑑定|ハウス|アスペクト|選択(?!肢)|コピー|[？?]|ましょう|ください|\d+点|undefined|NaN/)
      assert.ok(body.length>=20&&body.length<=105)
      count++
    })
    const expected=kind==='love'?4:1
    assert.equal(period.rows.length,12)
    assert.equal(period.rows[0].scores.length,expected)
    if(kind==="love"){
      for(const r of period.rows)for(const [a,value] of r.scores.entries())
        close(value,r.direct.reduce((sum,d)=>sum+d.scores[a],0)/r.direct.length)
      return
    }
    if(goals[goal]==="結婚")return
    for(let i=0;i<expected;i++)
      close(period.rows.reduce((sum,row)=>sum+row.scores[i],0)/12,50)
  }
  for(const year of years){
    const months=model.series('love',year)
    assert.equal(months.length,12)
    months.forEach(p=>check(p,'love'))
    for(const [g,name] of goals.entries()){
      const periods=model.series('plan',Math.min(year,2036),g)
      assert.equal(periods.length,20)
      const quarters=periods.filter(p=>p.year===year)
      assert.equal(quarters.length,4)
      for(const q of quarters){
        check(q,'plan',g)
        if(name!=='結婚')continue
        q.rows.forEach(({scores,parts},i)=>{
          let sum=0,days=0
          for(let j=0;j<3;j++){
            const m=q.month+j
            const n=new Date(Date.UTC(year,m+1,0)).getUTCDate()
            assert.deepEqual(parts[j],months[m].rows[i].scores)
            sum+=n*(parts[j][2]+parts[j][3])/2
            days+=n
          }
          close(scores[0],sum/days)
        })
      }
    }
  }
  assert.equal(count,10080)
  console.log({count,repeats})
  assert.equal(repeats,0)
})

test('太陽星座｜期間外と破損データは採用しない',async()=>{
  assert.throws(()=>model.series('plan',2037,0),RangeError)
  assert.throws(()=>model.series('love',1951),RangeError)
  await assert.rejects(solarModel(csv.slice(1),sky))
  await assert.rejects(solarModel(csv,sky.slice(4)))
})

test('太陽星座｜実際の月内の副要素と、同程度の頂上を区別する',()=>{
  for(const goal of [7,9]){
    const p=model.series('plan',2026,goal)[1]
    assert.equal(p.label,'2026年4〜6月')
    const bodies=posts(p,'plan',goal).map(x=>x.body)
    assert.equal(new Set(bodies).size,12)
    if(goal===7){
      const crab=p.rows[3].swings[2]
      assert.ok(crab[4]<=-2&&crab[7]>=2)
      assert.match(bodies[3],/6月.*初見.*何度か解いた/)
      const fish=p.rows[11].swings.map(r=>r[4])
      assert.ok(fish[1]>fish[2]&&fish[1]-fish[2]<1&&fish[1]-fish[0]>=1)
      assert.match(bodies[11],/5月から6月/)
    }else{
      const lion=p.rows[4].swings[2]
      assert.ok(lion[6]<=-2&&lion[7]<=-2)
      assert.match(bodies[4],/6月.*準備.*日程/)
    }
  }
})
test('太陽星座｜実差のないデータで星座差を作らない',()=>{
  const p={label:'テスト',month:0,rows:signs.map(()=>({
    effects:Array(8).fill(0),swings:Array.from({length:3},()=>Array(8).fill(0))
  }))}
  assert.equal(new Set(posts(p,'plan',7).map(x=>x.body)).size,1)
})
