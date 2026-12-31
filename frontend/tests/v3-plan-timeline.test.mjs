import test from "node:test"
import assert from "node:assert/strict"
import {goals,axes} from "../v3/trio/v1-plan-core.mjs"
import {day,windowFor} from "../v3/trio/v1-plan-range.mjs"
import {ageLabel,periodLabel,timelineFor} from "../v3/trio/v1-plan-timeline.mjs"
import {names} from "../v3/trio/v1-love/weights.mjs"

const start=Date.UTC(2028,0,1),end=Date.UTC(2028,3,1)
const labels=[axes,axes,axes,["関係の進展","絆の深まり"],["挑戦","定着"],["学び","挑戦"],
  ["挑戦","協力"],["学び","定着"],["学び","挑戦"],["協力","定着"],["挑戦","定着"]]

function plan(goal,id=1,sign=1,axis=labels[goal][0],from=start,to=end){
  const v=labels[goal].map(a=>a===axis?(sign>0?[1,0]:[0,1]):[0,0])
  const r={hit:true,days:(to-from)/day,v,score:50+10*sign}
  return {goal,id,slot:id-1,from,to,mark:to-day,labels:labels[goal],w:v.map(()=>[100,100]),
    samples:[{from,to,r,point:from+day}],bands:[{from,to,axis,sign}]}
}

test("timeline covers every wish, both directions and all ordinary drivers",()=>{
  assert.equal(labels.length,goals.length)
  for(const [i,name] of goals.entries())for(const axis of labels[i])for(const sign of [1,-1]){
    const p=plan(i,1,sign,axis)
    const [event,mark]=timelineFor([p])
    assert.equal(mark.target,p)
    assert.equal(event.entries[0].name,name)
    assert.equal(event.entries[0].band.sign,sign)
    assert.equal(event.time,p.samples[0].point)
    assert.ok(event.copy.length>8)
    assert.doesNotMatch(event.title,/に追い風が吹く|に負担を感じやすい|undefined/)
  }
})

test("exact intervals merge across directions, partial overlaps stay separate, duplicate targets survive",()=>{
  const a=plan(1), b=plan(0,2,-1), c=plan(1,3,1,"学び",start+day)
  const result=timelineFor([c,b,a])
  assert.equal(result.length,5)
  assert.match(result[0].title,/追い風と逆風/)
  assert.deepEqual(result[0].entries.map(e=>e.band.sign),[-1,1])
  assert.equal(result[1].from,start+day)
  assert.equal(result[1].focus,3)
  assert.equal(result.filter(x=>x.target).length,3)
  const repeated=timelineFor([a,{...a,id:4}])
  assert.equal(repeated[0].entries.length,2)
  assert.equal(repeated[0].copy,timelineFor([a])[0].copy)
  const all=timelineFor([a,b,{...a,id:3}])
  assert.equal(all[0].entries.length,3)
})

test("no band invents no forecast, target boundaries are inclusive and sorted",()=>{
  const born=Date.UTC(1992,1,29)
  const plans=["until","from","around"].map((mode,i)=>({
    ...windowFor(born,{id:i,unit:"month",month:"2028-02",goal:i,mode}),bands:[]
  }))
  const rows=timelineFor(plans)
  assert.equal(rows.length,3)
  assert.ok(rows.every(r=>r.target&&r.focus===r.target.id&&r.time===r.target.mark))
  assert.equal(rows.at(-1).time,Date.UTC(2028,1,29))
  assert.equal(ageLabel(born,rows[0]),"35歳")
  assert.equal(ageLabel(born,rows.at(-1)),"36歳")
  assert.equal(periodLabel({from:start,to:end}),"2028年1月〜3月")
  assert.equal(periodLabel({from:start,to:Date.UTC(2028,1,29)}),"2028/01/01〜02/28")
  assert.equal(periodLabel(rows.at(-1)),"2028/02/29")
  assert.equal(periodLabel({from:Date.UTC(2027,9),to:end}),"2027年10月〜2028年3月")
})

test("marriage opens the actual month with simultaneous waves, within clipped dates only",()=>{
  const p=plan(3)
  p.waves=names.map((name,i)=>({name,bands:[{from:i===0?Date.UTC(2028,1):start,to:i===2?end:end+day}]}))
  const [event]=timelineFor([p])
  assert.equal(event.time,Date.UTC(2028,1))
  assert.match(event.copy,/2028年2月〜3月/)
  assert.match(event.title,/出会い/)
  assert.doesNotMatch(timelineFor([{...p,waves:false}])[0].title,/出会い/)
})

test("two-year work and marriage indicators cannot fabricate extra timeline periods",()=>{
  const first=plan(4,1,1,"定着"), second=plan(10,2,1,"定着")
  const plans=[first,second].map(p=>{
    const another=plan(p.goal,p.id,1,"定着",Date.UTC(2028,6),Date.UTC(2028,9))
    return {...p,to:another.to,bands:[...p.bands,...another.bands],samples:[...p.samples,...another.samples]}
  })
  const events=timelineFor(plans).filter(q=>q.entries)
  assert.equal(events.length,2)
  assert.notEqual(events[0].title,events[1].title)
  assert.match(events[1].copy,/2028年1月〜3月に続き/)
  assert.equal(timelineFor([{...first,bands:[]}]).length,1)
})

test("a sustained headwind opens its lowest quarter and a corrected sign stays consistent",()=>{
  const p=plan(6,1,-1), next=plan(6,1,-1,"挑戦",end,Date.UTC(2028,6))
  next.samples[0].r.score=38
  p.samples.push(next.samples[0])
  p.bands[0].to=p.to=next.to
  const [event]=timelineFor([p])
  assert.equal(event.time,next.samples[0].point)
  assert.match(event.copy,/2028年4月〜6月に逆風/)
  const a=plan(10,1,-1,"天体ペア")
  Object.assign(a.samples[0].r,{base:51,pair:-4,house:1})
  const corrected=timelineFor([a])[0]
  assert.match(corrected.copy,/思うように進まない/)
})
