import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from "react"
import {createRoot} from "react-dom/client"
import "./v1-plan.css"
import {BirthForm} from "./birth-form.jsx"
import {japanDate} from "./year.mjs"
import {DetailLink,useCalendarYear,YearHeading} from "./annual-nav.jsx"
import {Plot} from "./annual-plot.jsx"
import {WaveLegend} from "./v1-love/legend.jsx"
import {waveNames} from "./v1-love/waves.mjs"
import {dateReading} from "./v1-love/date-reading.mjs"
import {timedReading} from "./v1-love/timed-reading.mjs"
import {forces} from "./v1-money-data.mjs"
import {ageReading} from "./v1-money-reading.mjs"
import {annual,dataset} from "./annual-model.mjs"
import "./annual.css"

const moneyLabels=[...forces,"総合運"]
const meanings=[
  "自分の技術や働きが収入に結びつく流れ",
  "贈り物や周囲の助けに恵まれる流れ",
  "手持ちの資源を活かし、育てる流れ",
  "出費を抑え、手元にお金を残す流れ"
]
function Meaning({kind,periods,values,index,focus,profile,select}){
  if(focus==null)return null
  const current=periods[index]
  const score=values[index][focus]
  if(score==null)return <p>この月には集計できる日がありません。</p>
  const peak=values.reduce((best,row,i)=>row[focus]!=null&&row[focus]>values[best][focus]?i:best,index)
  const label=kind==="money"?moneyLabels[focus]:waveNames[focus]
  const title=<h2>{index+1}月の{label}　{score.toFixed(1)}点</h2>
  if(kind==="money"&&focus!==4){
    const v=current.values[focus]
    const age=Math.floor(current.age)
    const reading=current.age!=null&&age>=0&&age<90?ageReading(age,forces[focus]):null
    return <section>
      {title}
      <p>{meanings[focus]}に、{v.plus>v.minus?"追い風が優勢です。":v.plus<v.minus?"逆風が優勢です。":"追い風と逆風が同じだけ働きます。"}</p>
      {reading&&<p><strong>{age}歳・{reading.stage}</strong>　{reading.text}</p>}
      {peak!==index&&<button className="peak" onClick={()=>select(peak)}>{forces[focus]}が最も高い{peak+1}月へ　→</button>}
    </section>
  }
  const read=profile.unknown?dateReading:timedReading
  return <section>
    {title}
    {focus!==4&&<p>{read(current[focus],focus)}</p>}
    <p className="peak-month">年間のピークは{peak+1}月です。</p>
  </section>
}

function Results({kind,profile,year,index,setIndex,lines}){
  const labels=kind==="money"?moneyLabels:waveNames
  const [data,setData]=useState(null),[failure,fail]=useState("")
  const {focus,choose,shown,show}=lines
  useEffect(()=>{
    let active=true
    dataset(kind).then(d=>{if(active)setData(d)},e=>{if(active)fail(e.message)})
    return ()=>{active=false}
  },[kind])
  const beforeBirth=year<Number(profile.date.slice(0,4))
  const result=useMemo(()=>{
    if(!data||beforeBirth)return null
    try{return annual(kind,data,profile,year)}
    catch(e){return {error:e.message}}
  },[kind,data,profile,year,beforeBirth])
  if(beforeBirth)return <p role="status">{year}年は出生前のため、表示できる結果がありません。</p>
  if(failure||result?.error)return <p role="alert">{failure||result.error}</p>
  if(!result)return <p role="status">星の動きを読み込んでいます…</p>
  const {periods,values}=result
  const series=values.map((_,i)=>({label:year+"年"+(i+1)+"月"}))
  const select=i=>setIndex(Math.max(0,Math.min(11,i)))
  function toggle(i){
    const next=shown.map((on,k)=>k===i?!on:on)
    show(next)
    if(i===focus||focus==null)choose(next.includes(true)?next.indexOf(true):null)
  }
  return <>
    <div className={"annual-panel "+kind}>
      <div className="annual-navigation">
        <button aria-label="前の月" disabled={!index} onClick={()=>select(index-1)}>‹</button>
        <strong>{series[index].label}</strong>
        <button aria-label="次の月" disabled={index===11} onClick={()=>select(index+1)}>›</button>
      </div>
      <div className="wave-legend">
        <WaveLegend scores={values[index]} {...{labels,focus,shown,choose,toggle}}/>
      </div>
      <p className="wave-hint">チェックで線の表示、項目名で解説を切り替えます。</p>
      <Plot {...{series,values,index,select,focus,shown}}/>
      <div className="annual-periods months">{series.map((s,i)=>
        <button key={i} aria-pressed={i===index} onClick={()=>select(i)}>{i+1}月</button>)}</div>
    </div>
    <div className="meaning" aria-live="polite"><Meaning {...{periods,values,index,focus,kind,profile,select}}/></div>
    <DetailLink kind={kind} year={year} month={index} focus={focus}/>
  </>
}

function useLines(labels,initialFocus){
  const [focus,choose]=useState(initialFocus)
  const [shown,show]=useState(()=>labels.map(()=>true))
  return {focus,choose,shown,show}
}

const paths={love:"/love-year.html",money:"/money-year.html"}
const intros={
  love:{
    lead:"出生図をもとに、1年間の恋愛運の波を月ごとのグラフで読み解きます。",
    points:[
      "出会い・ときめき・関係進展・絆の4つの波を1年分まとめて比較",
      "各月の詳しい解説と、運気が高まりやすいピーク月を確認",
      "前年と今年を切り替えて、流れの変化もたどれる"
    ]
  },
  money:{
    lead:"出生図をもとに、1年間のお金の巡りを月ごとのグラフで読み解きます。",
    points:[
      "稼ぎ力・恵まれ度・運用力・キープ力と総合運を月別に比較",
      "各月の追い風・逆風や、最も高まりやすい時期の目安を確認",
      "前年と今年を切り替えて、お金の流れの変化もたどれる"
    ]
  }
}

function App({initialKind,initialProfile}){
  const [kind,setKind]=useState(initialKind)
  const [index,setIndex]=useState(()=>+japanDate().slice(5,7)-1)
  const loveLines=useLines(waveNames,0)
  const moneyLines=useLines(moneyLabels,initialProfile?4:0)
  const current=useCalendarYear()
  const [previous,setPrevious]=useState(false)
  const year=previous?current-1:current
  const love=kind==="love"
  const topic=love?"恋愛運":"金運"
  const title=year+"年の"+topic
  useLayoutEffect(()=>{
    if(!main.current.closest("[hidden]"))document.title=title
  },[title])
  const [profile,set]=useState(initialProfile)
  const editor=useRef(null)
  const main=useRef(null)
  const other=love?"money":"love"
  useEffect(()=>{
    const back=()=>{
      const next=Object.keys(paths).find(k=>paths[k]===location.pathname)
      if(next)setKind(next)
    }
    window.addEventListener("popstate",back)
    return ()=>window.removeEventListener("popstate",back)
  },[])
  function switchTopic(event){
    if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    // The page address is shareable. Birth data stays in React memory only.
    history.pushState(null,"",paths[other])
    setKind(other)
    editor.current.open=false
    main.current.focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  function apply(next){set(next);if(editor.current)editor.current.open=false}
  const form=<BirthForm initial={profile} onApply={apply} limit={love?"2040-12-31":"2027-12-31"}/>
  return <main className="annual" ref={main} tabIndex={-1}>
    <header><a href="/entry.html">← トップ</a></header>
    {profile?<YearHeading {...{current,previous,setPrevious,topic}}/>:<h1>{title}</h1>}
    {profile?<><details className="birth-edit" ref={editor}>
      <summary>出生条件を変更　<small>{profile.date} {profile.unknown?"時刻不明":profile.time}</small></summary>
      {form}
    </details>
    <Results key={kind} {...{kind,profile,year,index,setIndex}} lines={love?loveLines:moneyLines}/>
    <a className="other-year" href={paths[other]} onClick={switchTopic}>
      {year===current?"今年":year+"年"}の{love?"金運":"恋愛運"}を見る <span aria-hidden="true">→</span>
    </a></>:<>
    <section className="page-intro" aria-label={topic+"の説明"}>
      <p className="intro-lead">{intros[kind].lead}</p>
      <ul className="intro-points">{intros[kind].points.map(text=><li key={text}>{text}</li>)}</ul>
      <div className="intro-tags">
        <span className="intro-tag">登録不要</span>
        <span className="intro-tag">時刻不明でもOK</span>
        <span className="intro-tag">入力内容は保存されません</span>
      </div>
    </section>
    {form}</>}
  </main>
}
export function mountAnnual(element,initialKind,initialProfile=null){
  const app=createRoot(element)
  app.render(<App {...{initialKind,initialProfile}}/>)
  return ()=>app.unmount()
}
const root=document.getElementById("plan")
if(root)mountAnnual(root,root.dataset.page==="love-year"?"love":"money")
