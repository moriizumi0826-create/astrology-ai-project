import React, {useState, useRef} from "react"
import {createRoot} from "react-dom/client"
import {birthPlace,birthPlaces,initialBirth} from "./v1-profile.mjs"
import {normalizeBirthDate, normalizeBirthTime} from "./birth-input.mjs"
import {axes, goals, weights, birth, periods, pick, hash} from "./v1-plan-core.mjs"
import "./v1-plan.css"

const examples=[
  ["A 東京","1992-04-18","08:00",35.68,139.76],
  ["B 札幌","1985-09-03","17:00",43.06,141.35],
  ["C 福岡","1999-12-20","22:00",33.59,130.4]
]
const stages=["準備","試行","実行準備","仕上げ"]
const moves=[
  ["人から頼まれた仕事を三つ書き出し、得意な工程を一つに絞る。",
   "小さな依頼を一件受け、作業時間と受け取った金額を記録する。",
   "試した仕事の見積書を作り、納期と修正回数を相手と確認する。",
   "最初の受注枠を決め、今の仕事と両立できる日程にする。"],
  ["学び直した先で作りたいものを決め、必要な技能を書き出す。",
   "短い講座を一つ試し、ひとりで課題を最後まで仕上げてみる。",
   "仕上げた課題を経験者に見せ、次に補う技能を一つ決める。",
   "学んだことを作品や実演にまとめ、見てもらう日を決める。"],
  ["一緒に解決したい相手の困りごとを、各自の言葉で書いて比べる。",
   "一つの試作品を分担して作り、連絡が滞る工程を記録する。",
   "担当範囲と費用負担、意見が割れたときの決め方を文書にする。",
   "最初の提供日と、続けるか見直す日を全員で決める。"]
]
const tips=[
  "先に見本を一つ集め、足りない知識を確かめましょう。",
  "小さく試せる範囲を切り出しましょう。",
  "一人で決める前に、相談相手との時間を取りましょう。",
  "翌月も続けられる頻度を決めておきましょう。"
]
const cautions=[
  "教材を増やす前に、今の課題を終えられるか確認しましょう。",
  "一度で決めず、やり直せる規模に抑えましょう。",
  "相手の都合や役割を決めつけず、引き受けられる範囲を聞きましょう。",
  "予定が詰まる週を想定し、予備日を残しましょう。"
]
const fmt=x=>x.toFixed(1)
const signs="牡羊 牡牛 双子 蟹 獅子 乙女 天秤 蠍 射手 山羊 水瓶 魚".split(" ")
let data
async function read(path,name){
  try{
    const res=await fetch(path,{cache:"no-store",credentials:"omit",redirect:"error"})
    if(!res.ok) throw Error()
    return await res.arrayBuffer()
  }catch{
    throw Error(name+"を取得できないため、年表は作成できません。")
  }
}
async function load(){
  if(data) return data
  if(!globalThis.crypto?.subtle) throw Error("配点表の検証には localhost または HTTPS が必要です。")
  const db=await weights(await read("./v1-shared/weights.csv","共通配点表"))
  const buf=await read("./v1-plan/sky.bin","天体位置")
  if(buf.byteLength%88) throw Error("天体位置の形式が不正です。")
  const sky=new Float32Array(buf)
  if(!sky.every(Number.isFinite)) throw Error("天体位置に欠測があります。")
  data={db,sky}
  return data
}

function Step({plan,index,chosen,move}){
  const {rows,base,goal,w}=plan
  const stage=base[index].stage
  const q=chosen[index]
  const r=rows[q]
  const changed=q!==base[index].q
  const lower=chosen[index-1]??-1
  const upper=chosen[index+1]??rows.length
  const side=r.plus>=r.minus?0:1
  const responsibilities=r.v.map((p,i)=>p[side]*w[i][side])
  const key=responsibilities.indexOf(Math.max(...responsibilities))
  return <li>
    <article>
      <div className="row">
        <h3>{stages[stage]}</h3>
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
        <p className="action">{moves[goal][stage]}</p>
        <p>{changed&&r.ret?r.ret+"。":""}
          {side===0?"追い風":"逆風"}のうち、最も大きいのは「{axes[key]}」です。
          {side===0?tips[key]:cautions[key]}</p>
        <p className="numbers">目安 {fmt(r.score)} / 100　追い風 {fmt(r.plus)}　逆風 {fmt(r.minus)}</p>
        <p className="sub">配置の一例　{r.why}</p>
      </div>
      <details>
        <summary>配分と判定の内訳</summary>
        <p>判定できた{r.days}日を集計。配分を掛ける前の平均です。</p>
        <table>
          <caption>配分は追い風／逆風の順</caption>
          <thead><tr><th>項目</th><th>配分％</th><th>追い風</th><th>逆風</th></tr></thead>
          <tbody>{r.v.map((p,i)=><tr key={i}><th scope="row">{axes[i]}</th>
            <td>{w[i].join(" / ")}</td><td>{fmt(p[0])}</td><td>{fmt(p[1])}</td></tr>)}</tbody>
        </table>
        <p>上の配置で採用したハウス番号　{r.hit.houses.map(x=>x+1).join("・")||"使用なし"}。
          太陽、上昇星座の順で、判定できた基準だけを表示しています。</p>
      </details>
    </article>
  </li>
}

function Timeline({plan}){
  const initial=plan.base.map(x=>x.q)
  const [chosen,setChosen]=useState(initial)
  const [previous,setPrevious]=useState(null)
  function move(index,q){
    setPrevious(chosen)
    setChosen(chosen.map((x,i)=>i===index?q:x))
  }
  const n=plan.natal
  return <>
    <p className="kicker">YOUR TIMELINE</p>
    <h2>{plan.target}までに{goals[plan.goal]}</h2>
    <p>{plan.base.length?`候補は${plan.base.length}か所です。前後の予定の間で時期を動かせます。`:
      "この期間は、節目を絞れるだけの山や回帰が見つかりませんでした。目標時期を見直すか、まず小さく試してみましょう。"}</p>
    <p className="sub">{n.asc===null?
      `出生時刻は不明。日本時間の誕生日全体で確定しない配置を延べ${plan.rows.reduce((s,r)=>s+r.skipped,0)}組除外し、上昇星座は使っていません。`:
      `上昇星座は${signs[n.asc]}座。`}
      {n.solar===null?"太陽星座が日内で変わるため、太陽基準のハウスも使っていません。":
        `太陽は${signs[n.solar]}座。`}
      {plan.rows.some(r=>r.score===null)?" 判定できない期間は候補から外しました。":""}</p>
    <ol>{plan.base.map((s,i)=><Step key={s.stage} plan={plan} index={i} chosen={chosen} move={move}/>)}</ol>
    <p className="finish">目標　{plan.target}　{goals[plan.goal]}</p>
    <div className="buttons">
      <button type="button" disabled={!previous} onClick={()=>{setChosen(previous);setPrevious(null)}}>直前に戻す</button>
      <button type="button" disabled={chosen.every((x,i)=>x===initial[i])}
        onClick={()=>{setPrevious(chosen);setChosen(initial)}}>当初案に戻す</button>
    </div>
    <details>
      <summary>節目の選び方と共通配点表</summary>
      <p>2027年1月から目標月までを原則3か月単位で比較。期限側から各段階で木星・土星が出生時の位置に戻る時期や、隣の期間より点数が高い山を探します。端の期間は片側と比較します。</p>
      <p>表示した配置は、その期間に追い風と逆風の合計への寄与が最も大きかった一例です。回帰の日と一致するとは限りません。</p>
      <p>時刻不明時は半日ごとの補間による推定範囲を両側に0.01度広げ、最も弱い寄与で集計しています。配点・選定はV1の仮設定です。</p>
      <p className="sub">共通CSV照合済み　SHA-256 {hash}</p>
    </details>
  </>
}

function App(){
  const [form,setForm]=useState({
    date:initialBirth.date,time:initialBirth.time,unknown:false,place:initialBirth.place,
    lat:String(initialBirth.latitude),lon:String(initialBirth.longitude),goal:"0",target:"2036-12",sample:""
  })
  const [plan,setPlan]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  const result=useRef(null)
  const serial=useRef(0)
  function update(change){
    setError("")
    setPlan(null)
    setForm(f=>({...f,...change}))
  }
  function field(k){
    return {value:form[k],onChange:e=>update({[k]:e.target.value})}
  }
  function personal(k){
    return {value:form[k],onChange:e=>update({[k]:e.target.value,sample:"",...(["lat","lon"].includes(k)?{place:""}:{})})}
  }
  async function submit(e){
    e.preventDefault()
    if(busy) return
    setBusy(true)
    setError("")
    setPlan(null)
    try{
      const date=normalizeBirthDate(form.date)
      const time=form.unknown?"":normalizeBirthTime(form.time)
      const [year,month]=form.target.split("-").map(Number)
      if(!date||(!form.unknown&&!time)||!month||month>12) throw Error("生年月日、時刻、目標月を確認してください。")
      const {db,sky}=await load()
      const natal=birth(sky,date,time,Number(form.lat),Number(form.lon))
      const goal=Number(form.goal)
      const rows=periods(sky,db,natal,goal,(year-2027)*12+month)
      setPlan({id:++serial.current,natal,rows,goal,w:db.wishes[goal],base:pick(rows),target:`${year}年${month}月`})
      requestAnimationFrame(()=>result.current?.focus())
    }catch(err){
      setError(err.message||"計算できません。入力とデータを確認してください。")
    }finally{setBusy(false)}
  }
  return <main>
    <header><a href="./index.html">← 試作一覧</a><span>THE CELESTIAL ATELIER</span></header>
    <p className="kicker">LIFE PLAN　/　V1</p>
    <h1>人生プラン</h1>
    <p>いつか叶えたいことを、いつ頃、何から始めるか。<br/>星の動きを手がかりに、予定を組み替えられる年表を作ります。</p>
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>望みと目標</legend>
        <div className="grid">
          <label>やってみたいこと<select {...field("goal")}>
            {goals.map((g,i)=><option value={i} key={g}>{g}</option>)}
          </select></label>
          <label>目標年月<input type="month" required min="2027-01" max="2036-12" {...field("target")}/></label>
        </div>
        <p className="sub">試算期間は2027年1月〜2036年12月です。</p>
        <h2>出生条件</h2>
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
        <p className="sub">入力はこの画面でだけ使用します。ページの再読込で年表は消えます。</p>
        <button className="primary" type="submit">{busy?"年表を作成中…":"年表を作る"}</button>
      </fieldset>
    </form>
    <p role="alert">{error}</p>
    {plan&&<section ref={result} tabIndex={-1} aria-label="人生プランの年表">
      <Timeline key={plan.id} plan={plan}/>
    </section>}
    <footer>配点と時期の選び方は試作段階です。点数は成功の確率を表しません。生活や準備の状況を優先してください。</footer>
  </main>
}

createRoot(document.getElementById("plan")).render(<App/>)
