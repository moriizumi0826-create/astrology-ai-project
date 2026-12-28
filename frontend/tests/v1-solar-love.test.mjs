import test from "node:test"
import assert from "node:assert/strict"
import {createHash} from "node:crypto"
import {readFileSync} from "node:fs"
import {weights} from "../src/v1-love/weights.mjs"
import {withTotal} from "../src/v1-love/waves.mjs"
import {solarModel,years,goals} from "../src/v1-solar/model.mjs"
import {correctDay,bondSignals,stays,thirds} from "../src/v1-solar/direct.mjs"
import {waveReadings} from "../src/v1-solar/love-story.mjs"
import {posts} from "../src/v1-solar/story.mjs"

const raw=p=>Uint8Array.from(readFileSync("public/"+p)).buffer
const csv=raw("v1-shared/weights.csv"),bytes=raw("v1-love.bin"),sky=new Float32Array(bytes)
const db=await weights(csv),model=await solarModel(csv,bytes)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+" vs "+b)

test("乙女座の実例、直接作用と同室の相殺",()=>{
  const months=model.series("love",2027)
  const at=m=>months[m-1].rows[5]
  assert.deepEqual([7,8,9,10].map(m=>at(m).scores[0].toFixed(2)),["64.06","42.38","48.04","63.43"])
  assert.equal(at(8).parts[2][0].toFixed(2),"43.90")
  assert.equal(at(9).scores[1].toFixed(2),"56.71")
  assert.equal(at(9).scores[2].toFixed(2),"52.57")
  assert.equal(at(12).scores[2].toFixed(2),"60.40")
  const read=m=>waveReadings(at(m).direct)
  assert.match(read(8)[1].proof.join(""),/金星・第12室/)
  assert.match(read(9)[1].proof.join(""),/金星・第1室.*\+4/)
  assert.doesNotMatch(read(9)[1].proof.join(""),/土星/)
  assert.match(read(9)[2].text,/自分から/)
  assert.match(read(12)[2].text,/二人/)
  assert.match(read(10)[3].text,/16日ごろから.*摩擦/)
  assert.match(read(11)[3].proof[0],/中旬.*金星・第4室 \+6 .*火星・第4室 −6/)
  assert.match(posts(months[9],"love")[5].body,/16日.*摩擦/)
  assert.match(posts(months[10],"love")[5].text,/中旬.*摩擦/)
})

test("日内の相殺後に共通分母で正負対称、対象外の室・波は不変",()=>{
  for(const sign of [-1,1]){
    const day=[1,1,3,5].map((house,i)=>({house,v:Array(4).fill(sign*[9,-3,-2,4][i])}))
    correctDay(day)
    assert.deepEqual(day.map(e=>e.v[0]),[4.5,-1.5,-2,4].map(x=>sign*x))
    assert.deepEqual(day.map(e=>e.v[2]),[4.5,-1.5,-1,4].map(x=>sign*x))
    for(const a of [1,3])assert.deepEqual(day.map(e=>e.v[a]),[9,-3,-2,4].map(x=>sign*x))
  }
})

const event=(date,i,house,v,long=false,from=0)=>({date,i,house,v,stay:{long,from}})
test("ゼロ、終了、逆風発生、同点の室移動、同日以外の交代",()=>{
  const days=Array.from({length:30},(_,i)=>[event(i+1,0,1,[i<5?1:0,0,0,0])])
  const [meeting,heart]=waveReadings(days)
  assert.match(meeting.text,/自分らしさ.*6日以降は目立った追い風がありません/)
  assert.doesNotMatch(meeting.text,/出会い|逆風/)
  assert.deepEqual(heart.proof,[])
  days[21].push(event(22,6,3,[-3,0,0,0],false,22))
  const swapped=waveReadings(days)[0]
  assert.match(swapped.text,/5日.*22日.*会話/)
  assert.doesNotMatch(swapped.proof.join(""),/重なり|打ち消し/)
  const together=days.map((_,i)=>[event(i+1,0,1,[2,0,0,0]),event(i+1,6,1,[-2,0,0,0])])
  assert.match(waveReadings(together)[0].proof.join(""),/1〜30日は追い風と逆風が重なります/)
  const moves=days.map((_,i)=>[event(i+1,3,i<10?7:8,[0,0,0,3],false,i<10?1:11)])
  assert.match(waveReadings(moves)[3].text,/向き合って.*本音/)
  moves[29]=[event(30,3,7,[0,0,0,3],false,30)]
  assert.match(waveReadings(moves)[3].proof.join(""),/再入室 30日/)

})

test("牡羊座の出会い｜強さの違う重なりは、共通の日だけに限定",()=>{
  const jan=model.series("love",2026)[0]
  const proof=waveReadings(jan.rows[0].direct)[0].proof
  assert.match(proof[0],/冥王星・第11室.*−1\.78/)
  assert.match(proof[1],/金星・第11室.*\+6/)
  assert.deepEqual(proof.filter(s=>s.includes("重なり")),["18〜31日は追い風と逆風が重なります。"])
  assert.doesNotMatch(proof.join(""),/打ち消/)
})

test("水瓶座7〜9月｜主因の向きを保持し、月内に動く配置の読みを1文だけ加える",()=>{
  const months=model.series("love",2026).slice(6,9)
  const scenes=[/10日ごろから.*信頼/,/7日ごろから.*ときめき/,/22日ごろまで.*信頼/]
  for(const [i,m] of months.entries()){
    const {body}=posts(m,"love")[10]
    assert.match(body,/初対面の会話に間.*次の約束が形/)
    const line=body.split("。")[2]
    assert.match(line,scenes[i])
    assert.ok(waveReadings(m.rows[10].direct).some(w=>w.text.includes(line)))
  }
})

test("90日境界、前年からの滞在、再入室と暦末打ち切り",()=>{
  const data=new Float32Array(240*48)
  for(let d=89;d<179;d++)data[48*d+36]=31
  const lookup=stays(data,Date.UTC(2025,9,1))
  assert.equal(lookup(88,0,0).long,false)
  assert.equal(lookup(93,0,1).long,true)
  assert.equal(lookup(93,0,1).start,"2025-12-29")
  assert.equal(lookup(179,0,0).from,179)
  assert.equal(lookup(179,0,0).long,false)
  const last=model.series("love",2040)[11].rows[0].direct.at(-1)
  for(const e of last)assert.equal(e.stay.end,"2040-12-31")
})

test("絆の同日数・強さ・比率の境界、背景同士を除外",()=>{
  function check(p,n,count=3,bg=false,both=false){
    return bondSignals(Array.from({length:9},(_,i)=>i<count?
      [event(i+1,3,4,[0,0,0,p],bg),event(i+1,4,4,[0,0,0,-n],both)]:[]))
  }
  assert.ok(check(7,3).ordinary)
  assert.ok(!check(7.01,3).ordinary)
  assert.ok(!check(5,2.99).ordinary)
  assert.ok(!check(9,9,2).ordinary)
  assert.ok(!check(9,9,2).same.length)
  assert.equal(check(4.5,3,3,true).same.length,1)
  assert.ok(!check(4.51,3,3,true).same.length)
  assert.ok(!check(4.5,3,3,true,true).same.length)
  assert.ok(!check(4.5,3,3,true).ordinary)
})

// [number of days with both signs, daily magnitude, same room]
function selectedThird(length,first,last){
  const days=Array.from({length},(_,index)=>{
    const date=index+1
    const [active,value,same]=date<=10?first:last
    if((date<=20?date:date-20)>active)return []
    return [event(date,3,4,[0,0,0,value]),event(date,4,same?4:7,[0,0,0,-value])]
  })
  return waveReadings(days)[3].joint
}

test("絆の旬選択｜31日月は40/10が42/11より大きい（同日7日で割らない）",()=>{
  for(const same of [false,true]){
    const best=selectedThird(31,[10,4,same],[7,6,same])
    assert.match(best.text,/^上旬/)
    assert.match(best.proof,/^上旬/)
  }
})

test("絆の旬選択｜2月は上旬の40/10より下旬の36/8・38/9を優先",()=>{
  for(const same of [false,true]){
    for(const [length,active,value] of [[28,6,6],[29,8,4.75]]){
      const best=selectedThird(length,[10,4,same],[active,value,same])
      assert.match(best.text,/^下旬/)
      assert.match(best.proof,/^下旬/)
    }
  }
})

test("絆の旬選択｜同室優先、日平均が同じなら同日数、さらに同じなら先の旬",()=>{
  assert.match(selectedThird(31,[10,6,false],[11,3,true]).text,/^下旬/)
  assert.match(selectedThird(28,[5,8,false],[8,4,false]).text,/^下旬/)
  assert.match(selectedThird(30,[10,4,true],[10,4,true]).text,/^上旬/)
})

test("全15年の絆の代表旬を暦日数の交差積で検算し、旧合計順位との差を確認",()=>{
  let checked=0,changed=0
  for(const year of years)for(const m of model.series("love",year)){
    const texts=posts(m,"love")
    for(const [sign,r] of m.rows.entries()){
      const candidates=thirds(r.direct).flatMap((slice,index)=>{
        const signal=bondSignals(slice)
        const list=signal.ordinary?[...signal.same,signal]:signal.same
        return list.map(c=>({index,days:slice.length,room:!!c.house,
          amount:Math.min(c.p,c.n),overlap:c.dates.length}))
      })
      if(!candidates.length)continue
      const pool=candidates.some(c=>c.room)?candidates.filter(c=>c.room):candidates
      const best=average=>pool.reduce((a,b)=>{
        const difference=average?a.amount*b.days-b.amount*a.days:a.amount-b.amount
        return (difference||a.overlap-b.overlap)>=0?a:b
      }).index
      const selected=best(true)
      const label=["上旬","中旬","下旬"][selected]
      const bond=waveReadings(r.direct)[3]
      assert.ok(bond.text.startsWith(label))
      assert.ok(bond.proof[0].startsWith(label))
      assert.ok(texts[sign].body.includes(bond.text))
      checked++
      if(selected!==best(false))changed++
    }
  }
  assert.deepEqual({checked,changed},{checked:758,changed:12})
})

// Independent of the production multiplier, group distribution and normalization.
function scalar(pos,i){
  const b=db.bodies[i]
  const distance=(a,c)=>Math.min(Math.abs(pos[a]-pos[c]),360-Math.abs(pos[a]-pos[c]))
  function candidate(d,pct){
    const fraction=d<=b.full?1:d>=b.end?0:(b.end-d)/(b.end-b.full)
    return (b.single+(pct-b.single)*fraction)/100
  }
  let best=b.single/100
  for(let j=0;j<10;j++)if(i!==j){
    const d=distance(i,j)
    best=Math.max(best,candidate(d,b.pair))
    if(d<b.end)for(let k=0;k<j;k++)if(i!==k)
      best=Math.max(best,candidate(Math.max(d,distance(i,k),distance(j,k)),b.triple))
  }
  return best
}

test("15年・日別の全寄与と月旬の4波、絆候補数、人生プラン全得点と投稿文の旧版照合",()=>{
  const ph=createHash("sha256"),lh=createHash("sha256")
  let normal=0,extra=0,count=0
  const previous=[]
  const withoutDates=s=>s.replace(/(上旬|中旬|下旬)(の)?|今月|[\d〜]+日(ごろ)?(から|まで|は)?|[は]?、/g,"")
  let repeated=0,similar=0,compared=0
  for(const year of years){
    for(const m of model.series("love",year)){
      lh.update(JSON.stringify(m.rows.map(r=>[r.scores[1],r.scores[3],r.parts.map(v=>[v[1],v[3]])])))
      const refs=m.rows.map(()=>[])
      for(let d=1;d<=new Date(Date.UTC(year,m.month+1,0)).getUTCDate();d++){
        const off=(Date.UTC(year,m.month,d)-Date.UTC(1952,0,1))/86400000*48+36
        const pos=sky.slice(off,off+10),scale=Array.from(pos,(_,i)=>scalar(pos,i))
        for(const [s,r] of m.rows.entries()){
          const totals=[]
          for(let a=0;a<4;a++){
            let group=0,rest=0
            const basis=db.bodies.map((b,i)=>{
              const h=(Math.floor(pos[i]/30)+12-s)%12
              const [p,n]=b.points[a],[u,v]=db.houses[h][a]
              const point=(p*u-n*v)*scale[i]
              const inGroup=(a===0&&h===0)||(a===2&&(h===0||h===2))
              if(inGroup)group+=point
              else rest+=point
              return {h,inGroup,point}
            })
            const k=a===0?6:4
            totals.push(rest+group*k/(k+Math.abs(group)))
            for(const [i,{h,inGroup,point}] of basis.entries()){
              const e=r.direct[d-1][i]
              assert.equal(h+1,e.house)
              assert.equal(e.date,d)
              near(e.v[a],inGroup?point*k/(k+Math.abs(group)):point)
            }
          }
          refs[s].push(totals)
        }
      }
      for(let j=-1;j<3;j++)for(let a=0;a<4;a++){
        const means=refs.map(days=>{
          const part=j<0?days:days.slice(j*10,j===2?undefined:j*10+10)
          return part.reduce((n,v)=>n+v[a],0)/part.length
        })
        const average=means.reduce((n,x)=>n+x)/12
        for(const [s,r] of m.rows.entries()){
          near((j<0?r.scores:r.parts[j])[a],50+(means[s]-average)*2.5)
          count++
        }
      }
      for(const [s,{body}] of posts(m,"love").entries()){
        assert.doesNotMatch(body,/12星座の平均|日平均|打ち消し/)
        if(previous[s]){
          compared++
          if(body===previous[s])repeated++
          if(withoutDates(body)===withoutDates(previous[s]))similar++
        }
        previous[s]=body
      }
      for(const r of m.rows){
        near(withTotal(r.scores)[4],r.scores.reduce((a,b)=>a+b)/4)
        for(const slice of thirds(r.direct)){
          const b=bondSignals(slice)
          if(b.ordinary)normal++
          else if(b.same.length)extra++
        }
      }
    }
    for(const g of goals.keys())for(const p of model.series("plan",Math.min(year,2036),g).filter(p=>p.year===year))
      ph.update(JSON.stringify([p,posts(p,"plan",g)]))
  }
  console.log({normal,extra,count,compared,adjacentRepeats:repeated,similar})
  assert.equal(compared,2148)
  assert.ok(repeated<=3&&similar<=178)
  assert.deepEqual({normal,extra,count},{normal:1270,extra:124,count:34560})
  assert.equal(ph.digest("hex"),"8b3844b5d1c873f2f4298f764d07ff42054d79a5cd863f002ac68b4a724f4709")
  assert.equal(lh.digest("hex"),"71d21b8c874e285d93f7e96d8a12a2a7382d63e1ea0d3c2e4300e874e26213a9")
})
