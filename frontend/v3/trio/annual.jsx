import React,{useEffect,useMemo,useRef,useState} from "react"
import {createRoot} from "react-dom/client"
import "./v1-plan.css"
import {BirthForm} from "./birth-form.jsx"
import {japanDate} from "./year.mjs"
import {DetailLink,useCalendarYear} from "./annual-nav.jsx"
import {Plot,openSolar} from "./v1-solar/screen.jsx"
import {WaveLegend} from "./v1-love/legend.jsx"
import {waveNames} from "./v1-love/waves.mjs"
import {dateReading} from "./v1-love/date-reading.mjs"
import {timedReading} from "./v1-love/timed-reading.mjs"
import {forces} from "./v1-money-data.mjs"
import {ageReading} from "./v1-money-reading.mjs"
import {annual,dataset} from "./annual-model.mjs"
import "./annual.css"

const meanings=[
  "自分の技術や働きが収入に結びつく流れ",
  "贈り物や周囲の助けに恵まれる流れ",
  "手持ちの資源を活かし、育てる流れ",
  "出費を抑え、手元にお金を残す流れ"
]
function Meaning({kind,periods,index,focus,profile,noHouses,select}){
  const current=periods[index]
  if(focus==null)return null
  if(kind==="money"){
    const v=current.values[focus]
    if(!v)return <p>この月には集計できる日がありません。</p>
    const peak=periods.reduce((best,p,i)=>(p.values[focus]?.score??-1)>periods[best].values[focus].score?i:best,index)
    const age=Math.floor(current.age)
    const reading=current.age!=null&&age>=0&&age<90?ageReading(age,forces[focus]):null
    return <section>
      <h2>{index+1}月の{forces[focus]}　{v.score.toFixed(2)}点</h2>
      <p>{meanings[focus]}に、{v.plus>v.minus?"追い風が優勢です。":v.plus<v.minus?"逆風が優勢です。":"追い風と逆風が同じだけ働きます。"}</p>
      {reading&&<p><strong>{age}歳・{reading.stage}</strong>　{reading.text}</p>}
      {peak!==index&&<button className="peak" onClick={()=>select(peak)}>{forces[focus]}が最も高い{peak+1}月へ　→</button>}
      <details><summary>追い風と逆風の内訳</summary>
        <p>{current.days}日平均　追い風 ＋{v.plus.toFixed(2)} ／ 逆風 −{v.minus.toFixed(2)}</p>
        <table><thead><tr><th>配置</th><th>追い風</th><th>逆風</th></tr></thead>
          <tbody>{Object.entries({base:"出生天体との角度",stay:"同じ室への滞在",pairs:"長周期天体の角度",extra:"関連度の上乗せ"}).map(([key,label])=>
            <tr key={key}><th>{label}</th>{[0,1].map(side=><td key={side}>
              {noHouses&&["stay","extra"].includes(key)?"対象外":(current.sums[key][focus*2+side]/current.days).toFixed(2)}
            </td>)}</tr>)}</tbody></table>
        <p>運行中の月を除く9天体を日本時間の正午で計算し、追い風と逆風の日平均の差を半分にして50点に加えています。</p>
        {noHouses&&<p>出生当日に太陽星座が変わるため、室による補正も含めていません。</p>}
        <p>出生天体との角度は延べ{current.contacts}件。{profile.unknown?"時刻で変わる角度と出生図の室を除いています。":"出生図はプラシーダス、ソーラーは太陽星座基準です。"}</p>
      </details>
    </section>
  }
  if(focus===4)return <p>総合運は、表示していない線も含めた4つの波の平均です。</p>
  const peak=periods.reduce((best,m,i)=>m[focus].score>periods[best][focus].score?i:best,index)
  const render=profile.unknown?dateReading:timedReading
  // Original wave templates interpolate astronomical events and scores only.
  return <section dangerouslySetInnerHTML={{__html:render(current[focus],focus,index+1,peak+1)}}/>
}

function Results({kind,profile,year}){
  const labels=kind==="money"?forces:waveNames
  const [data,setData]=useState(null),[failure,fail]=useState("")
  const [index,setIndex]=useState(()=>+japanDate().slice(5,7)-1)
  const [focus,choose]=useState(0),[shown,show]=useState(()=>labels.map(()=>true))
  useEffect(()=>{
    let active=true
    dataset(kind).then(d=>{if(active)setData(d)},e=>{if(active)fail(e.message)})
    return ()=>{active=false}
  },[kind])
  const result=useMemo(()=>{
    if(!data)return null
    try{return annual(kind,data,profile,year)}
    catch(e){return {error:e.message}}
  },[kind,data,profile,year])
  if(failure||result?.error)return <p role="alert">{failure||result.error}</p>
  if(!result)return <p role="status">星の動きを読み込んでいます…</p>
  const {periods,values,noHouses}=result
  const series=values.map((_,i)=>({label:year+"年"+(i+1)+"月"}))
  const select=i=>setIndex(Math.max(0,Math.min(11,i)))
  function toggle(i){
    const next=shown.map((on,k)=>k===i?!on:on)
    show(next)
    if(i===focus||focus==null)choose(next.includes(true)?next.indexOf(true):null)
  }
  return <>
    <div className={"sun-panel "+kind}>
      <div className="sun-navigation">
        <button aria-label="前の月" disabled={!index} onClick={()=>select(index-1)}>‹</button>
        <strong>{series[index].label}</strong>
        <button aria-label="次の月" disabled={index===11} onClick={()=>select(index+1)}>›</button>
      </div>
      <div className="wave-legend">
        <WaveLegend scores={values[index]} {...{labels,focus,shown,choose,toggle}}/>
      </div>
      <p className="wave-hint">チェックで線の表示、項目名で解説を切り替えます。</p>
      <Plot {...{series,values,index,select,focus,shown}} love/>
      <div className="sun-periods months">{series.map((s,i)=>
        <button key={i} aria-pressed={i===index} onClick={()=>select(i)}>{i+1}月</button>)}</div>
    </div>
    <DetailLink {...{kind,year}} month={index}/>
    <div className="meaning" aria-live="polite"><Meaning key={[index,focus].join("-")} {...{periods,index,focus,kind,profile,noHouses,select}}/></div>
  </>
}

function App({kind}){
  const year=useCalendarYear()
  const love=kind==="love"
  const [profile,set]=useState(null)
  const editor=useRef(null)
  function apply(next){set(next);if(editor.current)editor.current.open=false}
  const form=<BirthForm initial={profile} onApply={apply} limit={love?"2040-12-31":"2027-12-31"}/>
  return <main className="annual">
    <header><a href="/entry.html">← トップ</a>
      {love&&<button className="sun-open" onClick={()=>openSolar("love")}>太陽星座のみで診断</button>}
    </header>
    <h1><small>{year}年</small>{love?"恋愛の4つの波":"金運の4つの力"}</h1>
    {profile?<><details className="birth-edit" ref={editor}>
      <summary>出生条件を変更　<small>{profile.sample} {profile.date} {profile.unknown?"時刻不明":profile.time}</small></summary>
      {form}
    </details>
    <Results {...{kind,profile,year}}/></>:form}
  </main>
}
const root=document.getElementById("plan")
createRoot(root).render(<App kind={root.dataset.page==="love-year"?"love":"money"}/>)
