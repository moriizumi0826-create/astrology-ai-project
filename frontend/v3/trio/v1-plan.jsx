import React, {useState, useRef, useEffect, useLayoutEffect, useMemo} from "react"
import {createRoot} from "react-dom/client"
import {BirthForm} from "./birth-form.jsx"
import {categories, goals, weights, extraSize} from "./v1-plan-core.mjs"
import {singleHeadwind} from "./v1-plan-adjust.mjs"
import {calculator,ageAt,driver,clamp,day,timingLabels,bandAt} from "./v1-plan-range.mjs"
import {viewFor,readingAt,selectionAt,dateSpan,contains} from "./v1-plan-view.mjs"
import {colors} from "./v1-plan-graph.jsx"
import {isMarriage,loveSource,marriageReading,monthLabel} from "./v1-plan-marriage.mjs"
import {meaning} from "./v1-plan-meaning.mjs"
import {hasJobReading,jobText,workBoundary,workOutlook,workSource} from "./v1-plan-job.mjs"
import "./v1-plan.css"
import {PlanResults} from "./plan-results.jsx"

async function read(path,name,signal){
  try{
    const res=await fetch(path,{cache:"no-store",credentials:"omit",redirect:"error",signal})
    if(!res.ok) throw Error()
    return await res.arrayBuffer()
  }catch{
    throw Error(name+"を取得できないため、グラフを表示できません。")
  }
}
async function load(){
  if(!globalThis.crypto?.subtle) throw Error("安全な接続で開き直してください。")
  const csv=await read("./trio-data/weights.csv","共通配点表")
  const db=await weights(csv)
  const buf=await read("./trio-data/plan/sky.bin","天体位置")
  if(buf.byteLength%88) throw Error("天体位置の形式が不正です。")
  const sky=new Float32Array(buf)
  if(!sky.every(Number.isFinite)) throw Error("天体位置に欠測があります。")
  if(sky.length!==((Date.UTC(2037,0,1)-Date.UTC(1952,0,1))/day*2+1)*22)throw Error("天体位置の期間が不正です。")
  const more=await read("./trio-data/plan/noon.bin","追加の天体位置")
  if(more.byteLength!==extraSize*4)throw Error("追加の天体位置を確認できません。")
  const extra=new Float32Array(more)
  if(!extra.every(x=>x>=0&&x<=360))throw Error("追加の天体位置に欠測があります。")
  return {db,sky,extra,csv}
}

function useLoveSource(data,focus){
  const [source,setSource]=useState(null)
  useEffect(()=>{
    if(!data||source)return
    const controller=new AbortController()
    read("./trio-data/love.bin","恋愛の暦",controller.signal)
      .then(bytes=>loveSource(bytes,data.csv,data.extra))
      .then(value=>{if(!controller.signal.aborted)setSource(value)})
      .catch(()=>{if(!controller.signal.aborted)setSource(false)})
    return ()=>controller.abort()
  },[data,focus,!!source])
  return source
}

function GoalPicker({goal,choose,dismiss}){
  const dialog=useRef(null)
  const [category,setCategory]=useState(null)
  const last=useRef(null)
  useLayoutEffect(()=>{
    const el=dialog.current
    if(!el.open)el.showModal()
    const buttons=el.querySelectorAll(".choices button")
    const backIndex=category?0:categories.indexOf(last.current)
    buttons[Math.max(0,backIndex)].focus({preventScroll:true})
  },[category])
  function navigate(e){
    const buttons=Array.from(e.currentTarget.querySelectorAll("button"))
    const i=buttons.indexOf(e.target)
    const steps={ArrowDown:i+1,ArrowRight:i+1,ArrowUp:i-1,ArrowLeft:i-1,Home:0,End:buttons.length-1}
    if(!Object.hasOwn(steps,e.key))return
    e.preventDefault()
    buttons[(steps[e.key]+buttons.length)%buttons.length].focus()
  }
  return <dialog ref={dialog} className="goalPicker" aria-labelledby="goal-title" onClose={dismiss}
    onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <section>
      <h2 id="goal-title">{category?category.name+"の望み":"分野を選ぶ"}</h2>
      <div className="choices" onKeyDown={navigate}>
        {category?category.ids.map(id=>
          <button type="button" key={id} aria-label={goals[id]} aria-pressed={goal===id} onClick={()=>{
            dialog.current.close()
            choose(id)
          }}>{goals[id]}</button>
        ):categories.map(c=>
          <button type="button" key={c.name} onClick={()=>{last.current=c;setCategory(c)}}>
            {c.name}<span aria-hidden="true">›</span>
          </button>)}
      </div>
      <div className="row">
        {category&&<button type="button" onClick={()=>setCategory(null)}>分野に戻る</button>}
        <button type="button" onClick={()=>dialog.current.close()}>キャンセル</button>
      </div>
    </section>
  </dialog>
}

function Wishes({items,change,remove,add}){
  const [picker,setPicker]=useState(null)
  const trigger=useRef(null)
  return <section className="wishes" aria-label="望みと目標">
    <div className="wish titles"><b>望み</b><b>目標時期</b></div>
    {items.map((item,i)=>{
      const {id,goal,unit,age,month,mode}=item
      const set=value=>change(id,value)
      return <div className="wish" key={id} style={{"--tone":colors[i]}}>
        <button type="button" className="goal" aria-haspopup="dialog" aria-expanded={picker?.id===id}
          aria-label={"望み "+(i+1)+" "+goals[goal]} onClick={e=>{
            trigger.current=e.currentTarget
            setPicker(item)
          }}>{goals[goal]}</button>
        <div className="when">
          <select aria-label={"年齢または年月 "+(i+1)} value={unit==="month"?"month":age}
            onChange={e=>set(e.target.value==="month"?{unit:"month"}:{unit:"age",age:+e.target.value})}>
            <option value="month">年月</option>
            {Array.from({length:91},(_,n)=><option key={n} value={n}>{n}歳</option>)}
          </select>
          <select aria-label={"目標時期の指定 "+(i+1)} value={mode} onChange={e=>set({mode:e.target.value})}>
            {Object.entries(timingLabels).map(([key,text])=><option key={key} value={key}>{text}</option>)}
          </select>
        </div>
        {items.length>1&&<button aria-label={"望み "+(i+1)+" を外す"} onClick={()=>remove(id)}>×</button>}
        {unit==="month"&&<input type="month" aria-label={"目標年月 "+(i+1)} min="1952-01" max="2121-12"
          value={month} onChange={e=>set({month:e.target.value})}/>}
      </div>
    })}
    <div className="row add">
      {items.length<3?<button onClick={add}>＋ 望みを追加</button>:<small>望みは3つまで</small>}
    </div>
    {picker&&<GoalPicker goal={picker.goal} choose={goal=>change(picker.id,{goal})}
      dismiss={()=>{setPicker(null);trigger.current?.focus({preventScroll:true})}}/>}
  </section>
}

function span(born,b){
  const age=t=>Math.floor(ageAt(born,t))
  const a=age(b.from),z=age(b.to-day)
  return (a===z?a:a+"〜"+z)+"歳　"+dateSpan(b)
}

// Share only the public ephemeris. A failed download can be retried on re-entry.
let workData
function loadWork(data){
  if(!workData){
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),15000)
    workData=read("./trio-data/plan/work.bin","仕事運",controller.signal)
      .then(bytes=>workSource(data,bytes))
      .catch(()=>{workData=null;return false})
      .finally(()=>clearTimeout(timer))
  }
  return workData
}

function JobReading({plan,data,profile}){
  const {mark}=plan
  const name=goals[plan.goal]
  const [source,setSource]=useState(null)
  useEffect(()=>{
    let active=true
    setSource(previous=>previous===false?null:previous)
    loadWork(data).then(value=>{if(active)setSource(value)})
    return ()=>{active=false}
  },[data,name,mark,profile])
  const result=useMemo(()=>{
    if(!source)return source
    try{return workOutlook(source,profile,mark)}
    catch{return false}
  },[source,profile,mark])
  const target=plan.samples.find(s=>contains(s,mark))?.r
  const negative=bandAt(plan,mark)?.sign===-1||singleHeadwind(target)||(target?.base>50&&target.score<50)
  return <div className="job-outlook">
    <small className="period">
      <span>{name}予定日からの2年間</span>
      <span>{dateSpan({from:mark,to:workBoundary(mark,8)})}</span>
      {profile.unknown&&<span>（仕事運は正午の参考値）</span>}
    </small>
    <p>{source===null?"仕事運を確認中です。":result===false?"仕事運のデータを確認できません。":
      !result?"2年分の暦がそろわないため、"+name+"後の傾向は判定できません。":jobText(target?.score,result.trend,name,negative)}</p>
  </div>
}

function Reading({map,time,plan:p,data,profile,selected,choose}){
  const waves=p.waves
  const reading=readingAt(p,time)
  if(!reading)return null
  const {sample,band,rows,peak}=reading
  const {r}=sample,d=driver(p,r)
  const love=waves&&marriageReading(waves,time)
  const showWind=d&&(!!band||d.adjusted||singleHeadwind(r)||Math.abs(r.score-50)>=2)
  const summary=<p>{meaning(p,r,band)}{rows.length>1&&
    (band.sign>0?"追い風":"逆風")+"が特に優勢なのは"+peak.label+"です。"}</p>
  return <article className="insight" style={{"--tone":colors[p.slot]}} data-selected={selected}>
      <div className="row"><strong>{p.slot+1}　{goals[p.goal]}</strong>
        {showWind&&<span>{d.axis}・{d.sign>0?"追い風":"逆風"}</span>}
      </div>
      <small className="period">{band?span(map.born,band):sample.label}</small>
      {(!love||d?.sign<0)&&summary}
      {love&&<p className="loveReading">{monthLabel(time)}の恋愛　{love}</p>}
      {hasJobReading(goals[p.goal])&&<JobReading plan={p} data={data} profile={profile}/>}
      {!selected&&<button className="showgraph" onClick={()=>choose(time,p.id)}>{goals[p.goal]}の線を手前に表示</button>}
    </article>
}

const item=(id,goal,age,mode)=>({id,goal,age,mode,unit:"age",month:"2036-12"})
function App(){
  const [items,setItems]=useState([item(1,3,30,"until"),item(2,4,35,"from")])
  const [profile,setProfile]=useState(null)
  const [data,setData]=useState(null)
  const [failure,setFailure]=useState("")
  const [selection,select]=useState({focus:1})
  const [detail,setDetail]=useState(false)
  const serial=useRef(2)
  const editor=useRef(null)
  useEffect(()=>{if(profile&&!data)load().then(setData).catch(e=>setFailure(e.message))},[!!profile])
  const love=useLoveSource(data,selection.focus)
  const calc=useMemo(()=>data&&love!==null?calculator({...data,love},profile):null,[data,profile,love])
  // Yield between uncached months so input changes can cancel stale work.
  // Cached ranges, selection changes and non-marriage edits stay synchronous.
  const jobs=useMemo(()=>calc?.pending(items)??[],[calc,items])
  const [finished,finish]=useState(null)
  const pending=jobs.length>0&&finished?.jobs!==jobs
  useEffect(()=>{
    if(!jobs.length)return
    let cancelled=false
    async function prepare(){
      try{
        let start=performance.now()
        for(const job of jobs){
          if(cancelled)return
          job()
          if(performance.now()-start>=35){
            if(globalThis.scheduler?.yield)await globalThis.scheduler.yield()
            else await new Promise(r=>setTimeout(r,0))
            start=performance.now()
          }
        }
        if(!cancelled)finish({jobs})
      }catch(e){if(!cancelled)finish({jobs,error:e.message})}
    }
    prepare()
    return ()=>{cancelled=true}
  },[jobs])
  const {map,error}=useMemo(()=>{
    if(pending)return {}
    if(finished?.jobs===jobs&&finished.error)return {error:finished.error}
    try{
      const result=calc?.(items)
      return {map:result?.plans.length?viewFor(result):null,error:result?.issues.join(" ")}
    }
    catch(e){return {error:e.message}}
  },[calc,items,pending,finished,jobs])
  const target=map?.plans.find(p=>p.id===selection.focus)||map?.plans[0]
  const time=map?clamp(selection.time??target.mark,map.from,map.to-day):null
  const current=map&&selectionAt(map.plans,time,selection.focus)
  const remembered=useRef(new Map())
  useLayoutEffect(()=>{
    if(isMarriage(current))remembered.current.set(current.id,time)
  },[current,time])
  function change(id,value){
    setDetail(false)
    setItems(items.map(p=>p.id===id?{...p,...value}:p))
    const plan=map?.plans.find(p=>p.id===id)
    if(value.goal==null)remembered.current.delete(id)
    const prior=isMarriage(value)?remembered.current.get(id):undefined
    select({focus:id,time:plan&&contains(plan,prior)?prior:
      value.goal!=null&&plan&&contains(plan,time)?time:undefined})
  }
  function remove(id){
    setDetail(false)
    remembered.current.delete(id)
    setItems(items.filter(p=>p.id!==id))
    if(selection.focus===id)select({time})
  }
  function add(){
    setDetail(false)
    const id=++serial.current
    setItems([...items,item(id,0,Math.min(90,items.at(-1).age+5),"until")])
    select({focus:id})
  }
  function applyBirth(next){
    remembered.current.clear()
    setProfile(next)
    select({focus:selection.focus})
    if(editor.current)editor.current.open=false
  }
  return <main className={profile?"withPlan":undefined}>
    <header><a href="/entry.html">← トップ</a></header>
    <div className="planHeading">
      <h1 className="title">人生プラン<span className="title-note">（簡易版）</span></h1>
      {profile&&<details className="editor" ref={editor}>
        <summary><span>出生条件を変更</span><small>{profile.date} {profile.unknown?"時刻不明":profile.time}</small></summary>
        <BirthForm initial={profile} onApply={applyBirth} limit="2026-12-31"/>
      </details>}
    </div>
    {!profile?<>
    <section className="page-intro" aria-label="人生プラン（簡易版）の説明">
      <p className="intro-lead">叶えたい目標と時期を選ぶと、星の流れから「準備期」と「動きやすい時期」を逆算した年表を作れます。</p>
      <ul className="intro-points">
        <li>独立・転職・学び直し・結婚など11種類の目標に対応（最大3つ比較）</li>
        <li>目標年齢や年月に合わせて、追い風・注意期を縦型年表で確認</li>
        <li>選んだ時期ごとに、具体的な進め方の目安を読み解ける</li>
      </ul>
      <div className="intro-tags">
        <span className="intro-tag">登録不要</span>
        <span className="intro-tag">時刻不明でもOK</span>
        <span className="intro-tag">入力内容は保存されません</span>
      </div>
    </section>
    <BirthForm onApply={applyBirth} limit="2026-12-31"/></>:<>
    <Wishes {...{items,change,remove,add}}/>
    {(failure||error)&&<p role="alert">{failure||error}</p>}
    {(!data||love===null||pending)&&!failure&&<p role="status">グラフを作成しています…</p>}
    {map&&<PlanResults {...{map,time,current,detail,setDetail,select,remembered}} focus={selection.focus}
      reading={(plan,choose)=><Reading key={plan.id} {...{map,time,plan,data,profile,choose}} selected={plan===current}/>}/>}
    </>}
  </main>
}

createRoot(document.getElementById("plan")).render(<App/>)
