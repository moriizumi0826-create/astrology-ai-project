import React, {useState, useRef, useEffect, useMemo} from "react"
import {createRoot} from "react-dom/client"
import {birthPlace,birthPlaces,initialBirth} from "./v1-profile.mjs"
import {normalizeBirthDate, normalizeBirthTime} from "./birth-input.mjs"
import {goals, weights, birth, extraSize, hash} from "./v1-plan-core.mjs"
import {calculator,activeAt,clamp,day,today,iso} from "./v1-plan-range.mjs"
import {Graph,colors} from "./v1-plan-graph.jsx"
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
   "最初の提供日と、続けるか見直す日を全員で決める。"],
  ["一緒に暮らすなら大切にしたい習慣を一つ挙げる。","休日の過ごし方を二人で試してみる。","家事と生活費をどう分けるか話し合う。","住まいや時期について、お互いに無理のない条件を確かめる。"],
  ["働ける曜日と休みたい時間を分けて書く。","短い勤務を想定して朝の段取りを試す。","急な予定変更を誰に相談できるか確かめる。","勤務時間を広げる前に、疲れが残った曜日を振り返る。"],
  ["次の職場で変えたいことを一つ決める。","気になる求人を二つ選び、必要な技能を比べる。","面談で一日の業務の流れを聞く。","入社時期と引き継ぎに必要な日数を照らし合わせる。"],
  ["問い合わせが増えている仕事を一つ選ぶ。","一件多く受けるときの手間を試算する。","人に任せる工程と確認する担当を決める。","受注を増やす前に納期と品質を試しに点検する。"]
]
const fmt=x=>x.toFixed(1)
const signs="牡羊 牡牛 双子 蟹 獅子 乙女 天秤 蠍 射手 山羊 水瓶 魚".split(" ")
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

function Wishes({items,change,remove,add}){
  return <section className="wishes" aria-label="望みと目標">
    <div className="wish titles"><b>望み</b><b>目標時期</b></div>
    {items.map((item,i)=>{
      const {id,goal,unit,age,month,mode}=item
      const set=value=>change(id,value)
      return <div className="wish" key={id} style={{"--tone":colors[i]}}>
        <select aria-label={"望み "+(i+1)} value={goal} onChange={e=>set({goal:+e.target.value})}>
          {goals.map((g,j)=><option key={g} value={j}>{g}</option>)}
        </select>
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
      <small>年齢欄から年月も選べます</small>
    </div>
  </section>
}

const themes={
  学び:["知識を試す","情報を絞る"],挑戦:["一歩踏み出す","試す規模を絞る"],
  協力:["人に相談する","役割を確かめる"],定着:["習慣にする","負担を減らす"],
  関係の進展:["次の約束を話し合う","互いのペースを確かめる"],絆の深まり:["暮らしの希望を共有する","一人の時間も確保する"]
}
const questions=[
  ["どんな相談を仕事にしたかった？","小さく受けた仕事にどれだけ時間を使った？","見積もりと実際の手間は合っていた？","続けたい依頼はどんなものだった？"],
  ["何を作れるようになりたかった？","試した勉強法で続けやすかったものは？","人に見せて気づいた課題は？","学んだことをどこで使えた？"],
  ["誰と何を解決したかった？","一緒に試す中で得意な役割は見えた？","費用や役割をどう話し合えた？","続けるためにどんな約束が必要だった？"],
  ["どんな暮らしを思い描いていた？","休日の過ごし方で譲れなかったことは？","家事やお金の分担をどう考えていた？","一緒に暮らすうえで大切だった条件は？"],
  ["働く時間と休む時間をどう分けたかった？","短い仕事を試せる余裕はあった？","忙しい日に誰の協力が必要だった？","続けられる勤務時間はどのくらいだった？"],
  ["職場を変えて実現したかったことは？","気になった求人に共通する条件は？","面談で確かめたかった仕事の中身は？","働き方を選ぶ決め手は何だった？"],
  ["どんな依頼をもっと受けたかった？","受注が増えたら最初に手が足りなくなる工程は？","人に任せられる仕事はあった？","規模を広げても守りたかった品質は？"]
]
function Reading({map,time,focus}){
  const index=map.series.findIndex(g=>g[0].from<=time&&time<g[0].to)
  const group=map.series[index]
  const active=activeAt(map.plans,time)
  const past=time<today()
  return <section className="reading" aria-live="polite">
    <h2>この時期</h2>
    {!active.length&&<p>この時期に指定した望みはありません。グラフ上の望みを選ぶと目標時期に移ります。</p>}
    {map.plans.map(p=>{
      const i=p.slot
      if(!active.includes(p))return null
      const r=group[p.goal]
      const previous=map.series[index-1]?.[p.goal]
      const stage=Math.min(3,Math.floor(4*(time-p.from)/(p.to-p.from)))
      return <div className="insight" key={p.id} style={{"--tone":colors[i]}} data-selected={p.id===focus}>
        <div className="row"><strong>{i+1}　{goals[p.goal]}・{p.label}</strong><b>{r.score==null?"判定不可":fmt(r.score)+"点"}</b></div>
        {r.score!=null&&<>
          <h3>{describe(p,r)}</h3>
          <small>{waveNote(p,r,previous)}</small>
          <p>{past?questions[p.goal][stage]:moves[p.goal][stage]}</p>
          <details><summary>点数と星の配置</summary><Evidence plan={p} r={r}/></details>
        </>}
      </div>
    })}
  </section>
}

function describe(plan,r){
  const side=r.plus>=r.minus?0:1
  const parts=r.v.map((v,i)=>v[side]*plan.w[i][side])
  const axis=plan.labels[parts.indexOf(Math.max(...parts))]
  return themes[axis][side]+"時期"
}

function waveNote(plan,r,previous){
  const side=r.plus>=r.minus?0:1
  const wind=side===0?"追い風":"逆風"
  const parts=r.v.map((v,i)=>v[side]*plan.w[i][side]/100)
  const strongest=parts.indexOf(Math.max(...parts))
  const name="「"+plan.labels[strongest]+"」"
  if(previous?.score!=null){
    const old=previous.v[strongest][side]*plan.w[strongest][side]/100
    const diff=Number(fmt(parts[strongest]-old))
    if(diff)return name+"の"+wind+"が前の期間より"+Math.abs(diff)+"点"+(diff>0?"強まりました。":"弱まりました。")
  }
  return wind+"の中で最も大きいのは"+name+"の"+fmt(parts[strongest])+"点です。"
}

function Evidence({plan,r,summary=true}){
  return <>
    {summary&&<p className="numbers">目安 {fmt(r.score)} / 100　追い風 {fmt(r.plus)}　逆風 {fmt(r.minus)}</p>}
    <p>{r.label}のうち判定できた{r.days}日。{summary&&r.why}</p>
    <table>
      <caption>配分は追い風／逆風の順。各点は配分前の平均</caption>
      <thead><tr><th>項目</th><th>配分％</th><th>追い風</th><th>逆風</th></tr></thead>
      <tbody>{r.v.map((v,i)=><tr key={i}><th scope="row">{plan.labels[i]}</th>
        <td>{plan.w[i].join(" / ")}</td><td>{fmt(v[0])}</td><td>{fmt(v[1])}</td></tr>)}</tbody>
    </table>
    <p>採用したハウス番号　{r.hit.houses.map(x=>x+1).join("・")||"使用なし"}。太陽、上昇星座の順で判定できた基準のみ。</p>
  </>
}

function Step({plan,index,chosen,move}){
  const {rows,base,goal}=plan
  const stage=base[index].stage
  const q=chosen[index]
  const r=rows[q]
  const changed=q!==base[index].q
  const lower=chosen[index-1]??-1
  const upper=chosen[index+1]??rows.length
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
        <p>{r.to<=today()?"振り返り　"+questions[goal][stage]:moves[goal][stage]}</p>
        <p>{describe(plan,r)}。{changed&&r.ret?r.ret+"。":""}{r.why}</p>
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
    <p>{plan.base.length?`候補は${plan.base.length}か所です。前後の予定の間で時期を動かせます。`:
      "この期間は、節目を絞れるだけの山や回帰が見つかりませんでした。目標時期を見直すか、まず小さく試してみましょう。"}</p>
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
      <p>時刻不明時は半日ごとの補間による推定範囲を両側に0.01度広げ、最も弱い寄与で集計しています。配点・選定はV1の仮設定です。</p>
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
      return {map:result?.plans.length?result:null,error:result?.issues.join(" ")}
    }
    catch(e){return {error:e.message}}
  },[calc,items])
  const target=map?.plans.find(p=>p.id===selection.focus)||map?.plans[0]
  const time=map?clamp(selection.time??target.mark,map.from,map.to-day):null
  function change(id,value){
    setItems(items.map(p=>p.id===id?{...p,...value}:p))
    select({focus:id,time:value.goal!=null&&map&&activeAt(map.plans,time).some(p=>p.id===id)?time:undefined})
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
      <Reading map={map} time={time} focus={selection.focus}/>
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
    <footer>目標の前または後の5年間を強調します。点数は暦の3か月ごとの目安で、成功の確率ではありません。節目の端は対象日だけで計算します。</footer>
  </main>
}

createRoot(document.getElementById("plan")).render(<App/>)
