import React,{useEffect,useMemo,useRef,useState} from "react"
import {createRoot} from "react-dom/client"
import {waveReadings} from "./love-story.mjs"
import {names,goals,loadSolar,signs,rangeFor} from "./model.mjs"
import {posts} from "./story.mjs"
import "./style.css"
import {dailyView} from "../v1-love/daily.mjs"
import {PeriodSwitch,DayPlot} from "../v1-love/daily.jsx"
import {WaveLegend} from "../v1-love/legend.jsx"
import {withTotal,waveSegments,visibleWaves,showAll,emptyHint} from "../v1-love/waves.mjs"

const colors=["#71e2d1","#ffa2be","#ffcf85","#b6afff","#fff"]
// The dialog unmounts on close. Only the anonymous love view is resumed.
let loveView

function Plot({series,values,index,select,love,focus,shown}){
  const ref=useRef(null)
  const [width,resize]=useState(300)
  useEffect(()=>{
    const observer=new ResizeObserver(([e])=>resize(e.contentRect.width))
    observer.observe(ref.current)
    return ()=>observer.disconnect()
  },[])
  const valid=values.flat().filter(Number.isFinite)
  const low=Math.min(40,Math.floor(Math.min(...valid)/10)*10)
  const high=Math.max(60,Math.ceil(Math.max(...valid)/10)*10)
  const bottom=width>520?250:220
  const step=(width-44)/(values.length-1)
  const x=i=>32+i*step,y=n=>12+(high-n)*(bottom-12)/(high-low)
  const lines=love?visibleWaves(shown,focus):[0]
  return <div className={love?"sun-plot wave-plot":"sun-plot"} role="slider" ref={ref} tabIndex={0} aria-label={love?"月を選択":"四半期を選択"}
    aria-valuemin={0} aria-valuemax={series.length-1} aria-valuenow={index} aria-valuetext={series[index].label}
    onClick={e=>select(Math.round((e.clientX-e.currentTarget.getBoundingClientRect().left-32)/step))}
    onKeyDown={e=>{
      const next={Home:0,End:values.length-1,ArrowRight:index+1,ArrowUp:index+1,ArrowLeft:index-1,ArrowDown:index-1}[e.key]
      if(next!=null){e.preventDefault();select(next)}
    }}>
    <svg aria-hidden="true" width="100%" height={bottom+30}>
      {Array.from({length:(high-low)/10+1},(_,i)=>low+i*10).map(v=><g key={v}>
        <text x={10} y={y(v)+4}>{v}</text>
        <path d={"M28 "+y(v)+"H"+(width-6)} stroke={v===50?"#9ab0cf":"#364562"} strokeWidth={v===50?1.5:1} strokeDasharray={v===50?"5 4":""}/>
      </g>)}
      {series.map((p,i)=>love||i%4===0?<g key={i}>
        {!love&&i>0&&<path d={"M"+x(i-.5)+" 10V"+bottom} stroke="#455577"/>}
        <text x={x(love?i:i+1.5)} y={bottom+20} className={(love?i===index:series[index].year===p.year)?"sun-current":""}>{love?i+1:p.year}</text>
      </g>:null)}
      {lines.length>0&&<path d={"M"+x(index)+" 4V"+(bottom+3)} stroke="white" strokeOpacity=".85"/>}
      {lines.map(i=><g key={i} data-wave={love?i:undefined} opacity={focus==null||focus===i?1:.47}>
        {waveSegments(values,i).map(run=>
          run.length===1&&run[0][0]!==index?
          <circle key={run[0][0]} cx={x(run[0][0])} cy={y(run[0][1])} r={3} fill={colors[i]}/>:
          <polyline key={run[0][0]} points={run.map(([k,v])=>x(k)+","+y(v)).join(" ")} fill="none"
            stroke={colors[i]} strokeWidth={i===4?(focus===4?5:4):focus===i||!love?3.4:2.6} strokeLinejoin="round"/>)}
        {Number.isFinite(values[index][i])&&
          <circle cx={x(index)} cy={y(values[index][i])} r={i===4?5:4.5} fill={colors[i]} stroke="#fff" strokeWidth="1.5"/>}
      </g>)}
    </svg>
    {!lines.length&&<div className="wave-empty" role="status"><span>{emptyHint}</span></div>}
  </div>
}

function Copy({entries,sign}){
  const [all,setAll]=useState(false)
  const [status,setStatus]=useState("")
  const preview=useRef(null),ticket=useRef(0)
  const one=entries[sign].text,twelve=entries.map(e=>e.text).join("\n\n")
  useEffect(()=>()=>{ticket.current++},[])
  async function copy(many){
    const id=++ticket.current
    preview.current.scrollTop=0
    setAll(many)
    setStatus("コピー中…")
    try{
      await navigator.clipboard.writeText(many?twelve:one)
      if(ticket.current===id)setStatus((many?"12星座":signs[sign])+"をコピーしました")
    }catch{
      if(ticket.current!==id)return
      setStatus("コピーできませんでした。下の文章を選択してコピーできます。")
      requestAnimationFrame(()=>{
        if(preview.current&&ticket.current===id){
          preview.current.focus()
          preview.current.select()
        }
      })
    }
  }
  return <div className="sun-copy">
    <div className="sun-actions">
      <button onClick={()=>copy(false)}>この星座をコピー</button>
      <button onClick={()=>copy(true)}>12星座をコピー</button>
    </div>
    <div role="status">{status}</div>
    <textarea ref={preview} readOnly aria-label="投稿用テキスト" rows={all?8:4} value={all?twelve:one} onFocus={e=>e.target.select()}/>
  </div>
}

function Forecast({model,kind}){
  const love=kind==="love"
  const saved=love?loveView:null
  const [sign,setSign]=useState(saved?.sign??0),[goal,setGoal]=useState(goals.indexOf("転職"))
  const [start,setStart]=useState(saved?.start??2027),[index,setIndex]=useState(saved?.index??0)
  const [daily,setDaily]=useState(saved?.daily??false),[preferred,setPreferred]=useState(saved?.preferred??1)
  const [focus,setFocus]=useState(saved?.focus??null),[shown,setShown]=useState(saved?.shown??showAll)
  useEffect(()=>{
    if(love)loveView={sign,start,index,focus,shown,daily,preferred}
  },[love,sign,start,index,focus,shown,daily,preferred])
  function toggle(i){
    setShown(prev=>prev.map((on,k)=>i===k?!on:on))
    if(focus===i)setFocus(null)
  }
  const series=useMemo(()=>model.series(kind,start,goal),[model,kind,start,goal])
  const values=series.map(p=>love?withTotal(p.rows[sign].scores):p.rows[sign].scores)
  const period=series[index]
  const view=love&&daily?dailyView(start,index,preferred,period.rows[sign]):null
  const scores=view?.scores??values[index]
  const entries=useMemo(()=>posts(period,kind,goal),[period,kind,goal])
  const readings=useMemo(()=>love?waveReadings(period.rows[sign].direct):[],[love,period,sign])
  const select=i=>setIndex(Math.max(0,Math.min(series.length-1,i)))
  const years=rangeFor(kind,goal)
  function changeYear(y,next=goal){
    const range=rangeFor(kind,next)
    y=Math.min(range.at(-1),Math.max(range[0],y))
    const first=love?y:Math.min(y,range.at(-1)-4)
    setStart(first)
    if(!love)setIndex((y-first)*4+index%4)
  }
  return <>
    <div className="sun-filters">
      <label>太陽星座<select value={sign} onChange={e=>setSign(+e.target.value)}>
        {signs.map((s,i)=><option key={s} value={i}>{s}</option>)}
      </select></label>
      {!love&&<label>望み<select value={goal} onChange={e=>{
        const next=+e.target.value
        if(!rangeFor(kind,next).includes(start)||start+4>rangeFor(kind,next).at(-1))changeYear(period.year,next)
        setGoal(next)
      }}>
        {goals.map((g,i)=><option key={g} value={i}>{g}</option>)}
      </select></label>}
      <label>表示年<select value={period.year} onChange={e=>changeYear(+e.target.value)}>
        {years.map(y=><option key={y} value={y}>{y}年</option>)}
      </select></label>
    </div>
    <div className="sun-panel">
      <div className="sun-navigation">
        <button aria-label={love?"前の月":"前の四半期"} disabled={index===0} onClick={()=>select(index-1)}>‹</button>
        <div><strong>{view?period.month+1+"月":period.label}</strong>{!love&&<span>{start}〜{start+4}年</span>}</div>
        <button aria-label={love?"次の月":"次の四半期"} disabled={index===series.length-1} onClick={()=>select(index+1)}>›</button>
      </div>
      {love?<><PeriodSwitch view={view} year={start} month={index} change={setDaily}/>
      <div className="sun-legend wave-legend">
        <WaveLegend {...{scores,shown,focus,toggle}} solar choose={i=>setFocus(focus===i?null:i)}/>
      </div><div className="wave-hint">チェックで線の表示、項目名で強調を切り替えます。</div></>:
        <div className="sun-score">{goals[goal]} <b>{scores[0].toFixed(2)}</b></div>}
      {view?<DayPlot view={view} select={setPreferred} focus={focus} shown={shown}/>:
        <Plot {...{series,values,index,select,love,focus,shown}}/>}
      <div className={"sun-periods "+(love?"months":"quarters")}>
        {Array.from({length:love?12:4},(_,i)=>{
          const n=love?i:index-index%4+i
          return <button key={i} aria-pressed={index===n} onClick={()=>select(n)}>{love?i+1:(i*3+1)+"〜"+(i*3+3)}月</button>
        })}
      </div>
    </div>
    <section className="sun-story" aria-live="polite">
      <h2>{signs[sign]}<span>{period.label}の{love?"恋愛":goals[goal]}{view&&"（月間）"}</span></h2>
      <p>{entries[sign].body}</p>
    </section>
    {love&&<details className="sun-evidence">
      <summary>4つの波と星の配置</summary>
      <p className="sun-note">毎日50点を基準に、星の配置に応じて加減します。{view?"日別グラフはその日の点、":"グラフはその月の平均点、"}括弧内は主な配置が月の平均点に与えた影響です。</p>
      {readings.map(({text,proof},i)=><section key={i}>
        <h3 style={{color:colors[i]}}>{names[i]}</h3>
        <div>{period.rows[sign].parts.map((part,j)=>["上旬","中旬","下旬"][j]+" "+part[i].toFixed(2)).join("　")}</div>
        <p>{text}</p>
        {proof.map(line=><div key={line}>{line}</div>)}
      </section>)}
    </details>}
    {view&&<p className="wave-hint">{period.label}の月間投稿文</p>}
    <Copy key={[sign,period.label,goal].join(":")} entries={entries} sign={sign}/>
  </>
}

function Mode({kind,close}){
  const [model,setModel]=useState(null)
  useEffect(()=>{
    let active=true
    loadSolar().then(m=>{if(active)setModel(m)},()=>{if(active)setModel(false)})
    return ()=>{active=false}
  },[])
  return <div className="sun-wrap">
    <div className="sun-top"><button onClick={close}>← 個人画面に戻る</button><span>太陽星座のみで診断</span></div>
    <h1 id="sun-title">{kind==="love"?"恋愛の4つの波":"人生プラン"}</h1>
    {model?<Forecast model={model} kind={kind}/>:model===false?
      <p role="alert">配点表または天体位置を確認できません。画面を戻って再度お試しください。</p>:
      <p role="status">星の動きを読み込んでいます…</p>}
  </div>
}

export function openSolar(kind){
  const dialog=document.createElement("dialog")
  dialog.className="sun-mode"
  dialog.setAttribute("aria-labelledby","sun-title")
  document.body.append(dialog)
  const root=createRoot(dialog)
  const trigger=document.activeElement,top=window.scrollY
  dialog.addEventListener("close",()=>{
    root.unmount()
    dialog.remove()
    trigger?.focus({preventScroll:true})
    window.scrollTo(0,top)
  },{once:true})
  root.render(<Mode kind={kind} close={()=>dialog.close()}/>)
  dialog.showModal()
}
