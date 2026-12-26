import React, {useState, useRef, useEffect, useLayoutEffect, useMemo} from "react"
import {createRoot} from "react-dom/client"
import {birthPlace,birthPlaces,initialBirth} from "./v1-profile.mjs"
import {normalizeBirthDate, normalizeBirthTime} from "./birth-input.mjs"
import {categories, goals, weights, birth, extraSize, hash} from "./v1-plan-core.mjs"
import {calculator,ageAt,driver,clamp,day,today,iso} from "./v1-plan-range.mjs"
import {viewFor,readingAt,selectionAt,dateSpan,contains} from "./v1-plan-view.mjs"
import {Graph,colors} from "./v1-plan-graph.jsx"
import {meaning} from "./v1-plan-meaning.mjs"
import {hasJobReading,jobText,workBoundary,workOutlook,workSource} from "./v1-plan-job.mjs"
import "./v1-plan.css"

const examples=[
  ["A 東京","1992-04-18","08:00",35.68,139.76],
  ["B 札幌","1985-09-03","17:00",43.06,141.35],
  ["C 福岡","1999-12-20","22:00",33.59,130.4]
]
const fmt=x=>x.toFixed(1)
const signs="牡羊 牡牛 双子 蟹 獅子 乙女 天秤 蠍 射手 山羊 水瓶 魚".split(" ")
async function read(path,name,signal){
  try{
    const res=await fetch(path,{cache:"no-store",credentials:"omit",redirect:"error",signal})
    if(!res.ok) throw Error()
    return await res.arrayBuffer()
  }catch{
    throw Error(name+"を取得できないため、年表は作成できません。")
  }
}
async function load(){
  if(!globalThis.crypto?.subtle) throw Error("配点表の検証には localhost または HTTPS が必要です。")
  const db=await weights(await read("./v1-shared/weights.csv","共通配点表"))
  const buf=await read("./v1-plan/sky.bin","天体位置")
  if(buf.byteLength%88) throw Error("天体位置の形式が不正です。")
  const sky=new Float32Array(buf)
  if(!sky.every(Number.isFinite)) throw Error("天体位置に欠測があります。")
  if(sky.length!==((Date.UTC(2037,0,1)-Date.UTC(1952,0,1))/day*2+1)*22)throw Error("天体位置の期間が不正です。")
  const more=await read("./v1-plan/noon.bin","追加の天体位置")
  if(more.byteLength!==extraSize*4)throw Error("追加の天体位置を確認できません。")
  const extra=new Float32Array(more)
  if(!extra.every(x=>x>=0&&x<=360))throw Error("追加の天体位置に欠測があります。")
  return {db,sky,extra}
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
          <select aria-label={"期限か開始 "+(i+1)} value={mode} onChange={e=>set({mode:e.target.value})}>
            <option value="until">までに</option><option value="from">ごろから</option>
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
    workData=read("./v1-plan/work.bin","仕事運",controller.signal)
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
  const score=plan.samples.find(s=>contains(s,mark))?.r.score
  return <div className="job-outlook">
    <small className="period">
      <span>{name}予定日からの2年間</span>
      <span>{dateSpan({from:mark,to:workBoundary(mark,8)})}</span>
      {profile.unknown&&<span>（仕事運は正午の参考値）</span>}
    </small>
    <p>{source===null?"仕事運を確認中です。":result===false?"仕事運のデータを確認できません。":
      !result?"2年分の暦がそろわないため、"+name+"後の傾向は判定できません。":jobText(score,result.trend,name)}</p>
  </div>
}

function Reading({map,time,focus,data,profile}){
  const p=selectionAt(map.plans,time,focus)
  const reading=readingAt(p,time)
  if(!reading)return null
  const {sample,band,rows,peak}=reading
  const {r}=sample,d=driver(p,r)
  return <section className="reading" aria-live="polite">
    <h2>この時期</h2>
    <div className="insight" key={p.id} style={{"--tone":colors[p.slot]}} data-selected="true">
      <div className="row"><strong>{p.slot+1}　{goals[p.goal]}</strong>
        {d&&Math.abs(r.score-50)>=2&&<span>{d.axis}・{d.sign>0?"追い風":"逆風"}</span>}
      </div>
      <small className="period">{band?span(map.born,band):sample.label}</small>
      <p>{meaning(p,r)}{rows.length>1&&
        (band.sign>0?"追い風":"逆風")+"が特に優勢なのは"+peak.label+"です。"}</p>
      {hasJobReading(goals[p.goal])&&<JobReading plan={p} data={data} profile={profile}/>}
      {r.score!=null&&<details>
        <summary>点数と星の配置</summary>
        {band&&<p>{rows.map(q=>q.label+" "+fmt(q.r.score)+"点").join(" ／ ")}</p>}
        {(sample.partial||rows.some(q=>q.partial))&&<p>端の期間の点数は暦の四半期の値です。</p>}
        <Evidence plan={p} r={r} partial={sample.partial}/>
      </details>}
    </div>
  </section>
}

function Evidence({plan,r,summary=true,partial=false}){
  const d=driver(plan,r)
  const showHit=!summary||contains(plan,r.hit.date)
  return <>
    {summary&&<p className="numbers">目安 {fmt(r.score)} / 100　追い風 {fmt(r.plus)}　逆風 {fmt(r.minus)}</p>}
    {!partial&&<p>{r.label}のうち判定できた{r.days}日。</p>}
    {showHit&&<p>配置の一例　{r.why.split("。")[0]}。</p>}
    {d&&<p>最も影響した項目　{d.axis}（配分後の差 {d.value>0?"+":""}{fmt(d.value)}）</p>}
    <table>
      <caption>配分は追い風／逆風の順。各点は配分前の平均</caption>
      <thead><tr><th>項目</th><th>配分％</th><th>追い風</th><th>逆風</th></tr></thead>
      <tbody>{r.v.map((v,i)=><tr key={i}><th scope="row">{plan.labels[i]}</th>
        <td>{plan.w[i].join(" / ")}</td><td>{fmt(v[0])}</td><td>{fmt(v[1])}</td></tr>)}</tbody>
    </table>
    {showHit&&<p>採用したハウス番号　{r.hit.houses.map(x=>x+1).join("・")||"使用なし"}。太陽、上昇星座の順で判定できた基準のみ。</p>}
  </>
}

function Step({plan,index,chosen,move}){
  const {rows,base}=plan
  const q=chosen[index]
  const r=rows[q]
  const changed=q!==base[index].q
  const lower=chosen[index-1]??-1
  const upper=chosen[index+1]??rows.length
  return <li>
    <article>
      <div className="row">
        <h3>節目 {index+1}</h3>
        <span className="tag">{changed?"自分で変更":r.ret||"前後と比べた山"}</span>
      </div>
      <label>予定の時期
        <select value={q} onChange={e=>move(index,Number(e.target.value))}>
          {rows.filter(x=>x.q>lower&&x.q<upper).map(x=>
            <option key={x.q} value={x.q} disabled={x.score===null}>
              {x.label}{x.score===null?" 判定不可":x.q===base[index].q?"（当初案）":""}
            </option>)}
        </select>
      </label>
      <div aria-live="polite">
        <p>{meaning(plan,r)}</p>
        <p className="numbers">目安 {fmt(r.score)} / 100　追い風 {fmt(r.plus)}　逆風 {fmt(r.minus)}</p>
      </div>
      <details><summary>配分と判定の内訳</summary><Evidence plan={plan} r={r} summary={false}/></details>
    </article>
  </li>
}

function Timeline({plan,number}){
  const initial=plan.base.map(x=>x.q)
  const [chosen,setChosen]=useState(initial)
  const [previous,setPrevious]=useState(null)
  function move(index,q){
    setPrevious(chosen)
    setChosen(chosen.map((x,i)=>i===index?q:x))
  }
  const n=plan.natal
  return <details className="schedule">
    <summary>{number}　{goals[plan.goal]}　{plan.label}の節目（{plan.base.length}）</summary>
    <p className="sub">{iso(plan.candidateStart)} 〜 {iso(plan.to-day)}　{plan.to<=today()?"振り返り":""}</p>
    <p>{plan.base.length?`候補は${plan.base.length}か所です。`:
      "この期間は、節目を絞れるだけの山や回帰が見つかりませんでした。"}</p>
    <p className="sub">{n.asc===null?
      `出生時刻は不明。日本時間の誕生日全体で確定しない配置を延べ${plan.rows.reduce((s,r)=>s+r.skipped,0)}組除外し、上昇星座は使っていません。`:
      `上昇星座は${signs[n.asc]}座。`}
      {n.solar===null?"太陽星座が日内で変わるため、太陽基準のハウスも使っていません。":
        `太陽は${signs[n.solar]}座。`}
      {plan.rows.some(r=>r.score===null)?" 判定できない期間は候補から外しました。":""}</p>
    <ol>{plan.base.map((s,i)=><Step key={s.stage} plan={plan} index={i} chosen={chosen} move={move}/>)}</ol>
    <div className="buttons">
      <button type="button" disabled={!previous} onClick={()=>{setChosen(previous);setPrevious(null)}}>直前に戻す</button>
      <button type="button" disabled={chosen.every((x,i)=>x===initial[i])}
        onClick={()=>{setPrevious(chosen);setChosen(initial)}}>当初案に戻す</button>
    </div>
    <details>
      <summary>節目の選び方と共通配点表</summary>
      <p>上記の期間を原則3か月単位で比較。期限側から各段階で木星・土星が出生時の位置に戻る時期や、隣の期間より点数が高い山を探します。端の期間は片側と比較します。</p>
      <p>表示した配置は、その期間に追い風と逆風の合計への寄与が最も大きかった一例です。回帰の日と一致するとは限りません。</p>
      <p>時刻不明時は半日ごとの補間による推定範囲を両側に0.01度広げ、最も弱い寄与で集計しています。</p>
      <p className="sub">共通CSV照合済み　SHA-256 {hash}</p>
    </details>
  </details>
}

const defaults={date:initialBirth.date,time:initialBirth.time,place:initialBirth.place,
  lat:String(initialBirth.latitude),lon:String(initialBirth.longitude),unknown:false,sample:""}
const item=(id,goal,age,mode)=>({id,goal,age,mode,unit:"age",month:"2036-12"})
function App(){
  const [items,setItems]=useState([item(1,3,30,"until"),item(2,4,35,"from")])
  const [profile,setProfile]=useState(defaults)
  const [form,setForm]=useState(defaults)
  const [data,setData]=useState(null)
  const [failure,setFailure]=useState("")
  const [selection,select]=useState({focus:1})
  const serial=useRef(2)
  const editor=useRef(null)
  useEffect(()=>{load().then(setData).catch(e=>setFailure(e.message))},[])
  const calc=useMemo(()=>data&&calculator(data,profile),[data,profile])
  const {map,error}=useMemo(()=>{
    try{
      const result=calc?.(items)
      return {map:result?.plans.length?viewFor(result):null,error:result?.issues.join(" ")}
    }
    catch(e){return {error:e.message}}
  },[calc,items])
  const target=map?.plans.find(p=>p.id===selection.focus)||map?.plans[0]
  const time=map?clamp(selection.time??target.mark,map.from,map.to-day):null
  function change(id,value){
    setItems(items.map(p=>p.id===id?{...p,...value}:p))
    const plan=map?.plans.find(p=>p.id===id)
    select({focus:id,time:value.goal!=null&&plan&&contains(plan,time)?time:undefined})
  }
  function remove(id){
    setItems(items.filter(p=>p.id!==id))
    if(selection.focus===id)select({time})
  }
  function add(){
    const id=++serial.current
    setItems([...items,item(id,0,Math.min(90,items.at(-1).age+5),"until")])
    select({focus:id})
  }
  function update(change){setForm(f=>({...f,...change}))}
  function personal(k){
    return {value:form[k],onChange:e=>update({[k]:e.target.value,sample:"",...(["lat","lon"].includes(k)?{place:""}:{})})}
  }
  const [invalid,setInvalid]=useState("")
  function submit(e){
    e.preventDefault()
    const date=normalizeBirthDate(form.date)
    const time=form.unknown?"":normalizeBirthTime(form.time)
    if(!date||(!form.unknown&&!time))return setInvalid("生年月日と時刻を確認してください。")
    const next={...form,date,time}
    try{birth(data.sky,date,time,+form.lat,+form.lon)}
    catch{return setInvalid("生年月日・時刻・座標を確認してください。")}
    setInvalid("")
    if(JSON.stringify(profile)!==JSON.stringify(next)){
      setProfile(next)
      select({focus:selection.focus})
    }
    editor.current.open=false
  }
  return <main>
    <header><a href="./index.html">← 試作一覧</a><span>THE CELESTIAL ATELIER</span></header>
    <div className="row"><h1>人生プラン</h1><span className="kicker">LIFE PLAN　/　V1</span></div>
    <Wishes {...{items,change,remove,add}}/>
    {(failure||error)&&<p role="alert">{failure||error}</p>}
    {!data&&!failure&&<p role="status">天体位置と配点を確認しています…</p>}
    {map&&<>
      <Graph map={map} time={time} focus={selection.focus} onSelect={(time,focus)=>select({time,focus})}/>
      <Reading map={map} time={time} focus={selection.focus} data={data} profile={profile}/>
    </>}
    <details className="editor" ref={editor}>
      <summary>出生条件を変更　<small>{profile.sample?"架空例 "+profile.sample:profile===defaults?"初期値":""} {profile.date} {profile.unknown?"時刻不明":profile.time}</small></summary>
      <form onSubmit={submit}><fieldset disabled={!data}>
        <div className="buttons">{examples.map(([label,date,time,lat,lon])=>
          <button type="button" key={label} aria-pressed={form.sample===label}
            onClick={()=>update({date,time,lat:String(lat),lon:String(lon),place:"",unknown:false,sample:label})}>
            架空例 {label}</button>)}</div>
        <div className="grid">
          <label>生年月日<input type="date" required min="1952-01-01" max="2026-12-31" {...personal("date")}/></label>
          <label>出生時刻（日本時間）<input type="time" disabled={form.unknown} required={!form.unknown} {...personal("time")}/></label>
        </div>
        <label className="check"><input type="checkbox" checked={form.unknown}
          onChange={e=>update({unknown:e.target.checked,time:"",sample:""})}/>出生時刻がわからない</label>
        {!form.unknown&&<>
          <label>出生地（日本国内）
            <select value={form.place} onChange={e=>{
              const place=e.target.value
              const p=birthPlace(place)
              update({place,lat:String(p?.latitude??""),lon:String(p?.longitude??""),sample:""})
            }}>
              <option value="">座標を直接入力</option>
              {birthPlaces.map(p=><option key={p.name} value={p.name}>{p.name}{p.capital && '・'+p.capital+'付近'}</option>)}
            </select>
          </label>
          <p className="sub">初期座標のほか、代表地点や座標の直接入力を選べます。</p>
          <div className="grid">
            <label>北緯<input type="number" min="20" max="46" step="any" required {...personal("lat")}/></label>
            <label>東経<input type="number" min="122" max="154" step="any" required {...personal("lon")}/></label>
          </div>
        </>}
        <p className="sub">この画面だけで計算し、入力は保存しません。</p>
        {invalid&&<p role="alert">{invalid}</p>}
        <button className="primary" type="submit">この条件で再計算</button>
      </fieldset></form>
    </details>
    {map&&<section aria-label="人生プランの年表">
      <h2>節目の候補と予定の変更</h2>
      {map.plans.map(p=><Timeline key={[p.id,p.goal,p.mode,p.unit,p.mark,profile.date,profile.time,profile.lat,profile.lon].join(":")} plan={p} number={p.slot+1}/>)}
    </section>}
  </main>
}

createRoot(document.getElementById("plan")).render(<App/>)
