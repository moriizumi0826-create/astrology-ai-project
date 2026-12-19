import React, { useEffect, useState } from "react";
import { postJson } from "./api.mjs";
import { featurePolicy } from "./feature-policy.mjs";
import { memberCopy } from "./member-copy.mjs";
import { getStoredReadingForm } from "./reading-storage.js";
import { profileRevision } from "./profile.mjs";
import { VERSION, reloadMessage, axes, link, line, x, y, measure, initial } from "./money-outlook.mjs";
import "./money-detail.css";

const palette = ["#73e1d3","#ffd178","#9fbfff","#f5abd3"];
const dash = ["none","5 2","2 2","8 2 2 2"];
const views = { daily:"日別", monthly:"月間", annual:"年間" };
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone:"Asia/Tokyo" }).format(new Date());
const statuses = {
  profile_missing:"出生情報を登録してください。", time_unknown:"実際の出生時刻をご確認ください。",
  profile_mismatch:"登録情報が変わりました。ページを再読み込みしてください。",
  confirmation_required:"登録時刻をご確認ください。",
};

export function TimeGate({ answer, choose, normal = false }) {
  const form = getStoredReadingForm();
  const time = form?.birth_time_unknown || !profileRevision() ? "" : form?.birth_time?.slice(0,5);
  return <section className="mo-gate" aria-label="出生時刻の確認">
    <p>無料診断の入力は引き継ぎません。登録情報が異なると結果も変わることがあります。 <a href="/account.html">登録情報を確認・編集</a></p>
    {time ? <div className="mo-actions">
      <strong><span>登録した{time.replace(":", "時")}分は</span><span>実際の出生時刻ですか？</span></strong>
      <button aria-pressed={answer === true} onClick={() => choose(true)}>はい</button>
      <button aria-pressed={answer === false} onClick={() => choose(false)}>不明・仮入力</button>
    </div> : <p>個人の金運予報には実際の出生時刻の登録が必要です。</p>}
    {normal && <p>{!answer && "未確認の間は金運と総合運が空欄になります。 "}<a href={link}>お金の詳細・4つの力へ →</a></p>}
  </section>;
}

function Sample({ session, eligible }) {
  return <section className="mo-card">
    <h2>架空の見本 · ある日の総合金運 56.5</h2>
    <div className="mo-sample">{axes.map((a,i) => <div key={a}>{a} <b style={{color:palette[i]}}>{[61,58,49,58][i]}.0</b></div>)}</div>
    <p>4つの力の平均が総合金運です。50が中立で、低い日は準備や見直しに向きます。</p>
    {!eligible && <>
      <h2>{memberCopy("campaignHeading")}</h2><p>{memberCopy("campaignBody")}</p><p>{memberCopy("campaignConditions")}</p>
      <div className="mo-actions">{session.user_id ? <a href="/billing.html">{memberCopy("previewAction")}</a> :
        <><a href="/login.html#signup">無料で新規登録</a><a href="/login.html">ログイン</a></>}</div>
      <p>メール確認・ログインと初期設定のあと、星の見通しの「お金」から開けます。</p>
    </>}
  </section>;
}

export function MoneyReasons({ reasons }) {
  return reasons?.length ? <ul>{reasons.map(r => <li key={String(r.positive)}>
    <b>{r.positive ? "＋ 後押し" : "− 見直し"} · {axes[r.axis]}</b>　{r.label}。{(!r.positive && reasons.some(other=>other.positive && other.step===r.step)) ? null : r.step+"。"}
  </li>)}</ul> : null;
}

function shifted(iso, view, amount) {
  const d = new Date(iso + "T00:00:00Z");
  if (view === "daily") d.setUTCDate(d.getUTCDate() + amount);
  if (view === "monthly") d.setUTCMonth(d.getUTCMonth() + amount, 1);
  if (view === "annual") d.setUTCFullYear(d.getUTCFullYear() + amount, 0, 1);
  return d.toISOString().slice(0,10);
}

function Plot({ rows, visible, day, axis, select, daily }) {
  if (daily) return <div>{visible.map(i => <button key={i} className="mo-bar" aria-pressed={axis === i} onClick={() => select(day,i)}>
    {axes[i]}<span><i style={{width:(day.axes[i] ?? 0)+"%",background:palette[i]}}/></span>{measure(day.axes[i])}
  </button>)}</div>;
  return <div className="mo-plot"><span>100<br/>50<br/>0</span>
    <svg viewBox="0 0 300 130" aria-hidden="true" preserveAspectRatio="none" onClick={event => {
      const box = event.currentTarget.getBoundingClientRect();
      const j = Math.min(rows.length-1, Math.max(0, Math.round(((event.clientX-box.left)/box.width*300-6)*(rows.length-1)/288)));
      const pos = (event.clientY-box.top)/box.height*130;
      const distance = i => Math.abs(y(rows[j].axes[i])-pos);
      select(rows[j], visible.reduce((a,b) => distance(a) <= distance(b) ? a : b, axis));
    }}>
      <path d="M6 65H294" stroke="#92a7bb" strokeDasharray="2 3"/>
      <path d={`M${x(rows.indexOf(day),rows.length)} 5v120`} stroke="#c1cde1"/>
      {[...visible.filter(i=>i!==axis),axis].map(i => <g key={i} stroke={palette[i]} opacity={axis===i?1:.76}>
        <path d={line(rows.map(r => r.axes[i]))} strokeWidth={axis===i?3:2} vectorEffect="non-scaling-stroke" strokeDasharray={dash[i]} fill="none"/>
        {rows.map((r,j) => r.axes[i]!=null && <circle key={j} fill={palette[i]} cx={x(j, rows.length)} cy={y(r.axes[i])} r={day===r?2.8:1}/>)}
      </g>)}
    </svg>
  </div>;
}

function Personal({ refresh }) {
  const [view,setView] = useState("monthly");
  const [date,setDate] = useState(today);
  const [axis,setAxis] = useState(0);
  const [visible,setVisible] = useState([0,1,2,3]);
  const [chosen,pick] = useState(null);
  const [data,setData] = useState(null);
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);
  const annual = view === "annual", daily = view === "daily";
  const label = d => d.slice(0,annual?4:daily?10:7);
  const seriesDate = d => d.slice(0,annual?7:10);
  const revision = profileRevision();
  useEffect(() => {
    let current = true;
    setError("");
    postJson("/api/v3/money/forecast", {date, view, profile_revision:revision, time_confirmed:true, money_version:VERSION})
      .then(d => {
        if (!current) return;
        if (d.money_version !== VERSION || !d.money_master) throw new Error(reloadMessage);
        if (d.money_status !== "ok") throw new Error(statuses[d.money_status] || reloadMessage);
        if (d.view !== view || date < d.start || date >= d.endExclusive) throw new Error(reloadMessage);
        setData(d);
      }).catch(e => {
        if (!current) return;
        setError(e.status === 409 ? reloadMessage : e.message);
        if ([401,403,503].includes(e.status)) refresh();
      });
    return () => { current=false; };
  },[date,view,retry,revision]);
  function go(v,d) {
    if (v===view && d===date) return;
    setData(null); pick(null); setView(v); setDate(d);
  }
  if (error) return <p role="alert">{error} {error!==reloadMessage && <button onClick={()=>setRetry(n=>n+1)}>再試行</button>}</p>;
  if (!data) return <p role="status">金運の推移を計算しています…</p>;
  const { rows,money_peaks:peaks }=data;
  const now = annual ? today().slice(0,7)+"-01" : today();
  const day = rows.find(r=>r.date===chosen) || initial(rows,axis,peaks,now);
  const select = (r,i) => { setAxis(i); pick(r.date); };
  const toggle = i => {
    const next = axes.map((_,j)=>j).filter(j=>j===i?!visible.includes(j):visible.includes(j));
    if (!next.length) return;
    setVisible(next);
    if (!next.includes(axis)) { setAxis(next[0]); pick(null); }
  };
  function step(amount) {
    const target = shifted(date,view,amount);
    const year = Number(target.slice(0,4));
    return <button disabled={year<data.first_year || year>data.last_year} onClick={()=>go(view,target)}>{amount<0?"← 前へ":"次へ →"}</button>;
  }
  return <section className="mo-card">
    <div className="mo-actions">{Object.entries(views).map(([v,s]) => <button key={v} aria-pressed={v===view}
      onClick={()=>v!==view && go(v,annual && v==="daily" ? day.representatives[axis] || day.date : day.date)}>{s}</button>)}</div>
    <div className="mo-nav">{step(-1)}<strong>{label(date)}</strong>{step(1)}</div>
    <div className="mo-legend">{axes.map((a,i)=><button key={a} aria-pressed={visible.includes(i)}
      disabled={visible.length===1 && visible.includes(i)} onClick={()=>toggle(i)}>
      <svg width="26" height="8" aria-hidden="true"><path d="M0 4H26" strokeWidth="3" stroke={palette[i]} strokeDasharray={dash[i]}/></svg>{a}
    </button>)}</div>
    <Plot rows={rows} visible={visible} day={day} axis={axis} select={select} daily={daily}/>
    {!daily && <div className="mo-nav"><span>{seriesDate(rows[0].date)}</span><span>{seriesDate(rows.at(-1).date)}</span></div>}
    <h2 aria-live="polite">{seriesDate(day.date)} · 総合金運 {measure(day.overall)}</h2>
    <p className="mo-focus">注目　<b style={{color:palette[axis]}}>{axes[axis]} {measure(day.axes[axis])}</b></p>
    <p>4つの力の平均です。50が中立、低い日は準備や見直しに。日本時間での目安で、収入の予測ではありません。</p>
    <div className="mo-table"><table><caption>数値を選ぶと、その力に注目します</caption>
      <thead><tr><th>{annual?"月":"日"}</th><th>総合</th>{visible.map(i=><th key={i}>{axes[i]}</th>)}{annual && <th>有効日</th>}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.date} aria-current={day===r}>
        <th scope="row">{Number(r.date.slice(annual?5:8,annual?7:10))}</th><td>{measure(r.overall)}</td>
        {visible.map(i=><td key={i}><button aria-pressed={day===r && axis===i} aria-label={seriesDate(r.date)+" "+axes[i]+" "+measure(r.axes[i])}
          onClick={()=>select(r,i)}>{measure(r.axes[i])}</button></td>)}
        {annual && <td>{r.valid}/{r.count}</td>}
      </tr>)}</tbody>
    </table></div>
    {!daily && <p>有効{annual?"月":"日"} {rows.filter(r=>r.overall!=null).length}/{rows.length}</p>}
    {!daily && [4,axis].map(i => <div key={i} className="mo-peak">
      <b>{axes[i]||"総合金運"}のピーク</b>　{!rows.some(r=>r.overall!=null) ? "—" : peaks[i].dates.length ? <>
        {measure(peaks[i].value)}　{peaks[i].dates.map(d=><button key={d} onClick={()=>pick(d)}>{seriesDate(d)}</button>)}
      </> : "突出したピークなし"}
    </div>)}
    {[axis,4].map(i=><React.Fragment key={i}>{day.reasons[i].length>0 && <>
      <h2>{axes[i]||"総合金運"}の根拠 <small>{annual?"代表日 ":""}{annual?day.representatives[i]:day.date}</small></h2>
      <MoneyReasons reasons={day.reasons[i]}/>
    </>}</React.Fragment>)}
    {!daily && <button onClick={()=>go(annual?"monthly":"daily",day.date)}>{seriesDate(day.date)}の{annual?"月間":"日別"}を見る →</button>}
  </section>;
}

export default function MoneyDetail({ session, refresh }) {
  const [answer, choose] = useState(null);
  const eligible = featurePolicy(session).stellarForecast;
  const pending = ["checking","unavailable"].includes(session.state);
  return <main className="mo-page"><div>
    <a href="/money.html">← 金運ポテンシャル診断</a>
    <h1>星の見通し <span>お金</span></h1>
    {pending ? <p role="status">利用資格を確認しています。<button onClick={refresh}>再試行</button></p>
      : session.money_version !== VERSION ? <p>{reloadMessage}</p> : <>
        {eligible && <TimeGate answer={answer} choose={choose}/>}
        {eligible && answer ? <Personal refresh={refresh}/> : <Sample eligible={eligible} session={session}/>}
      </>}
    {eligible && getStoredReadingForm() && <a href="#forecast">星の見通しの全分野へ →</a>}
  </div></main>;
}
