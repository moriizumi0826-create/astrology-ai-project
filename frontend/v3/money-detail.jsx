import { publicPeriod, range, strongest, graphPath } from "./money-period.mjs";
import { changeMoneyYear, openTopic, rememberMoney, validDay, moneyLink } from "./money-navigation.mjs";

import React, { useEffect, useState } from "react";
import { postJson } from "./api.mjs";
import { featurePolicy } from "./feature-policy.mjs";
import { memberCopy, registrationOpen } from "./member-copy.mjs";
import { profileRevision } from "./profile.mjs";
import { reloadMessage, axes, measure, initial, profileContract, checkForecast, supported } from "./money-outlook.mjs";
import "./money-detail.css";

const palette = ["#73e1d3","#ffd178","#9fbfff","#f5abd3"];
const dash = ["none","5 2","2 2","8 2 2 2"];
const views = { daily:"日別", monthly:"月間", annual:"年間" };
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone:"Asia/Tokyo" }).format(new Date());
const statuses = {
  profile_missing: "出生情報が未登録です。アカウントで設定してください。",
  time_missing: "出生時刻が未登録です。",
  time_temporary: "仮入力の時刻では金運予報を表示できません。",
  time_unknown: "出生時刻は「不明」で登録されています。",
  time_invalid: "出生情報に誤りがあるか、現地時刻を特定できません。",
  profile_mismatch: "登録内容が変わりました。最新の情報を読み込んでください。",
  calculation_failed: "予報の計算ができませんでした。",
};

async function loadMoney(view, date, revision) {
  const data = await postJson("/api/v3/money/forecast", {date, view, ...profileContract(revision)});
  checkForecast(data, revision);
  if (data.money_status === "ok" &&
      (data.view !== view || date < data.start || date >= data.endExclusive || !data.rows?.length))
    throw new Error(reloadMessage);
  return data;
}

export function MoneyReasons({ reasons }) {
  return reasons?.length ? <ul>{reasons.map(r => <li key={String(r.positive)} data-positive={r.positive}>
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

const marks = ["●","◆","■","▲"];
const monthOf = d => Number(d.slice(5,7));
function label(date, annual, compact = false) {
  if (!date) return "—";
  return annual ? monthOf(date)+"月" : monthOf(date)+(compact?"/":"月")+Number(date.slice(-2))+(compact?"":"日");
}

function Plot({ rows, peaks, visible, day, axis, select, annual }) {
  const [zoom,setZoom] = useState(true);
  const [width,setWidth] = useState(320);
  const ref = React.useRef(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(230,entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  },[]);
  const [low,high,step] = range(rows,zoom);
  const small = width < 490, height = small ? 185 : 242, end = rows.length-1;
  const x = j => 30 + (width-45)*j/end, y = v => height-26-(height-58)*(v-low)/(high-low);
  const j = rows.indexOf(day), color = palette[axis];
  const lines = [...visible.filter(i=>i!==axis),axis];
  const ticks = Array.from({length:Math.floor((high-low)/step)+1},(_,k)=>low+k*step);
  const stride = annual ? (small?2:1) : (small?5:3);
  const tag = Math.max(62,Math.min(width-46,x(j)));
  return <>
    <div className="mo-scale">活性度 0〜100　｜　50が中立
      <button onClick={()=>setZoom(!zoom)}>{zoom?"⤢ 拡大中・全範囲へ":"変化を拡大"}</button>
    </div>
    <div ref={ref} className="mo-plot" role="slider" tabIndex={0} aria-label={axes[axis]+"の時期を選ぶ"}
      aria-valuemin={1} aria-valuemax={rows.length} aria-valuenow={j+1}
      aria-valuetext={label(day.date,annual)+" "+measure(day.axes[axis])}
      onKeyDown={e=>{
        const k = {ArrowLeft:j-1,ArrowDown:j-1,ArrowRight:j+1,ArrowUp:j+1,Home:0,End:end}[e.key];
        if (Number.isInteger(k)) { e.preventDefault(); select(rows[Math.max(0,Math.min(k,end))],axis); }
      }}>
      <svg viewBox={"0 0 "+width+" "+height} aria-hidden="true" onClick={event=>{
        const box = event.currentTarget.getBoundingClientRect();
        const k = Math.max(0,Math.min(end,Math.round(((event.clientX-box.left)*width/box.width-30)*end/(width-45))));
        const distance = i => Math.abs(y(rows[k].axes[i])-(event.clientY-box.top)*height/box.height);
        const near = lines.reduce((a,b)=>distance(a)<=distance(b)?a:b,axis);
        select(rows[k],distance(near)<15?near:axis);
      }}>
        {ticks.map(v=><g key={v}><text x="23" y={y(v)+4} textAnchor="end" fill={v===50?"#ffe199":"#c2cde0"}>{v}</text>
          <path d={"M30 "+y(v)+"H"+(width-15)} stroke={v===50?"#dfc486":"#ffffff2e"} strokeDasharray={v===50?"5 5":undefined}/></g>)}
        {rows.map((r,k)=> k===end || (k%stride===0 && (end-k>1 || stride===1)) ?
          <text key={k} x={x(k)} y={height-5} textAnchor="middle" fill="#c2cde0">{k+1}{k===0&&(annual?"月":"日")}</text>:null)}
        {lines.map(i=><g key={i}>
          <path d={graphPath(rows,i,x,y)} fill="none" stroke={palette[i]} strokeWidth={i===axis?3:1.7}
            strokeDasharray={i===axis?undefined:dash[i]} strokeLinejoin="round"/>
          {rows.map((r,k)=>peaks[i].dates.includes(r.date) && <text key={k} fill={palette[i]} x={x(k)} y={y(r.axes[i])+4}
            stroke="#0d182c" strokeWidth="2" paintOrder="stroke" textAnchor="middle">{marks[i]}</text>)}
        </g>)}
        <path d={"M"+x(j)+" 24V"+(height-26)} stroke={color} strokeDasharray="3 3"/>
        <rect x={tag-42} y={1} width="84" height="21" rx="6" fill={color}/>
        <text x={tag} y="16" textAnchor="middle" fontWeight="bold" fill="#071329">{label(day.date,annual,true)}　{measure(day.axes[axis])}</text>
        {day.overall!=null && <circle cx={x(j)} cy={y(day.axes[axis])} r="5" fill={color} stroke="white"/>}
      </svg>
    </div>
  </>;
}

export function MoneyResults({data, view, date, wanted, guest, go, selected, choose}) {
  const {rows,money_peaks:peaks} = data;
  const annual = view==="annual", daily = view==="daily";
  const requested = rows.find(r=>annual?r.date.slice(0,7)===date.slice(0,7):r.date===date);
  const day = requested || initial(rows,selected??0,peaks,today());
  const top = strongest(day);
  const axis = selected ?? top[0] ?? 0;
  const [shown,setShown] = useState([0,1,2,3]);
  const visible = shown.includes(axis) ? shown : [...shown,axis];
  const select = (r,i) => {
    if (!visible.includes(i)) setShown([...visible,i]);
    choose(r.date,i);
  };
  function toggle(i) {
    const next = visible.includes(i) ? visible.filter(v=>v!==i) : [...visible,i];
    if (!next.length) return;
    setShown(next);
    if (!next.includes(axis)) choose(day.date,next[0]);
  }
  const peak = i => rows.find(r=>r.date===peaks[i]?.dates[0]);
  const focus = label(day.date,annual);
  const best = !daily && peaks[axis].dates.includes(day.date);
  const reasons = day.reasons?.[axis] || [];
  const representative = annual ? day.representatives[axis] : day.date;
  const overallPeak = !daily && peak(4);
  const guestTips = ["引き受けたい作業を一つ選び、見本を添えて提案してみましょう。","周りの人に、手を借りたいことを具体的に伝えてみましょう。","今ある道具で作業時間を短くできるか試してみましょう。","毎月の支出で見直せるものを一つ探してみましょう。"];
  return <section className="mo-sheet" style={{"--accent":palette[axis]}}>
    <div className="mo-layout">
      <div className="mo-title"><div><small>MONEY FORECAST</small><h2>4つの力の{daily?"活性度":"推移"}</h2></div>
        <strong>{guest?"プレビュー・架空例":"✓ あなたの予報"}</strong></div>
      <div className="mo-chart">
        {daily ? <><p className="mo-scale">活性度 0〜100　｜　50が中立</p>
          {axes.map((a,i)=><button key={a} className="mo-bar" aria-pressed={axis===i} style={{color:palette[i]}} onClick={()=>select(day,i)}>
            {marks[i]} {a}<span><i style={{width:(day.axes[i]??0)+"%",background:palette[i]}}/></span>{measure(day.axes[i])}
          </button>)}</> : <>
          <Plot {...{rows,peaks,visible,day,axis,select,annual}}/>
          <div className="mo-chips">{axes.map((a,i)=><div key={a} style={{"--ink":palette[i]}} data-active={i===axis}>
            <button onClick={()=>select(peak(i)||day,i)} aria-pressed={axis===i}>
              <span>{marks[i]} {a}</span><b>{label(peak(i)?.date,annual,true)}{peaks[i].dates.length>1?"ほか":""}
                <small>{measure(peaks[i].value)}</small></b></button>
            <button aria-label={a+"の線を表示"} aria-pressed={visible.includes(i)} disabled={visible.length===1&&visible.includes(i)}
              onClick={()=>toggle(i)}>{visible.includes(i)?"✓":"＋"}</button>
          </div>)}</div>
          <p className="mo-hint">名前を押すとピーク{annual?"月":"日"}へ。✓ で線を切り替えます。</p>
        </>}
      </div>
      <aside>
        <div className="mo-focus" aria-live="polite">
          <h3>{focus}{best?"は":"の"}<b>{axes[axis]}</b>{best?"がピーク":""}</h3>
          <p>{axes[axis]} <b>{measure(day.axes[axis])}</b>　総合金運 <strong>{measure(day.overall)}</strong></p>
          {top.length>1 && <small>同率　{top.map(i=>axes[i]).join("・")}</small>}
        </div>
        <div className="mo-body">
          <p>{day.overall==null?"この期間の有効なデータがありません。":guest?guestTips[axis]:
            reasons.length ? (reasons[0].positive?"試すなら、":"見直すなら、")+reasons[0].step+"ところから。":"目立つ配置はありません。"}</p>
          {guest ? <div className="mo-login">
            <h3>あなたの力が高まる日は？</h3>
            <p>ログイン後は「お金」に戻ります。対象の会員には登録した出生情報から力が高まる日とその理由を表示します。</p>
            <div><a className="mo-primary" href="/login.html" onClick={()=>rememberMoney(wanted)}>ログインして見る →</a>
              {registrationOpen && <a href="/login.html#signup" onClick={()=>rememberMoney(wanted)}>無料で新規登録</a>}</div>
            {registrationOpen && <small>{memberCopy("campaignBody")} {memberCopy("campaignConditions")}</small>}
          </div> : <>
            {reasons.length>0 && <div className="mo-why"><h4>{label(representative,false)}{annual?"（代表日）":""}の星の配置</h4>
              <MoneyReasons reasons={reasons}/></div>}
            <button className="mo-primary" onClick={()=>go(view==="monthly"?"daily":"monthly",representative||day.date,axis)}>
              {daily?"月間の推移":focus+"の"+(annual?"月間":"日別")}を見る →</button>
            <div className="mo-aux">登録した出生情報を使用<a href="/account.html#profile-editor" onClick={()=>{choose(day.date,axis);rememberMoney(day.date);}}>出生情報を編集</a></div>
          </>}
        </div>
      </aside>
    </div>
    <div className="mo-lower">
      <details><summary>{daily?"この日":annual?"月別":"日別"}の数値{!daily&&"とピーク一覧"}</summary>
        {!daily && peaks.map((p,i)=><p key={i}>{axes[i]||"総合金運"}　{p.dates.length ?
          p.dates.map(d=>label(d,annual)).join("、")+"　"+measure(p.value):"突出したピークなし"}</p>)}
        <div className="mo-table"><table><thead><tr><th>{annual?"月":"日"}</th><th>総合</th>
          {axes.map(a=><th key={a}>{a}</th>)}{annual&&<th>有効日</th>}</tr></thead>
          <tbody>{rows.map(r=><tr key={r.date} aria-current={r===day}><th>{label(r.date,annual,true)}</th><td>{measure(r.overall)}</td>
            {r.axes.map((v,i)=><td key={i}><button onClick={()=>select(r,i)} aria-pressed={r===day&&i===axis}
              aria-label={label(r.date,annual)+axes[i]+measure(v)}>{measure(v)}</button></td>)}
            {annual&&<td>{r.valid}/{r.count}</td>}</tr>)}</tbody></table></div>
      </details>
      <details><summary>総合金運の{overallPeak?"ピーク　"+label(overallPeak.date,annual,true)+(peaks[4].dates.length>1?"ほか":"")+"　"+measure(overallPeak.overall):"読み方"}</summary>
        <p>総合金運は4つの力の平均です。力ごとに山が来る時期は異なります。</p>
        {overallPeak && <button onClick={()=>select(overallPeak,axis)}>{label(overallPeak.date,annual)}の値を見る</button>}
        {!guest && <><p>{label(annual?(overallPeak||day).representatives[4]:(overallPeak||day).date,false)}{annual?"（代表日）":""}の星の配置</p>
          <MoneyReasons reasons={(overallPeak||day).reasons?.[4]}/></>}
      </details>
    </div>
  </section>;
}

export function MoneyPanel({ session, route, refresh }) {
  const guest = session.state === "anonymous" && !session.user_id;
  const eligible = featurePolicy(session).stellarForecast;
  const compatible = supported(session);
  const pending = ["checking","unavailable"].includes(session.state);
  const [origin] = useState(()=>history.state?.origin);
  const [start] = useState(()=>{
    const selection = history.state?.moneySelection;
    return !guest && validDay(selection?.date) && Object.hasOwn(views,selection.view) ? selection : null;
  });
  const [view,setView] = useState(start?.view || "monthly");
  const [date,setDate] = useState(start?.date || (guest?"2027-01-23":route.date||today()));
  const [selected,setSelected] = useState(axes[start?.axis] ? start.axis : null);
  const [picked,pick] = useState(start?.date || (guest?"2027-01-23":route.date));
  const [result,setResult] = useState(null);
  const [failure,fail] = useState(null);
  const [warning,warn] = useState("");
  const [retry,again] = useState(0);
  const revision = profileRevision();
  const annual = view==="annual", daily = view==="daily";
  const period = date.slice(0,annual?4:daily?10:7);
  const year = Number(date.slice(0,4));
  const basis = [view,period,revision,session.user_id,session.state].join(":");
  const mismatch = React.useRef(false);
  const data = result?.basis===basis ? result.data : null;
  const ok = data?.money_status==="ok";
  const remember = (view,date,axis) => {
    if (!guest) history.replaceState({...history.state,moneySelection:{view,date,axis}}, "",
      location.pathname + location.search + moneyLink(date).slice("/index.html".length));
  };
  function go(next,day,axis=selected,exact=true) {
    if (warning.startsWith("他分野")) warn("");
    setView(next); setDate(day); pick(exact?day:null); setSelected(axis);
    remember(next,day,axis);
  }
  useEffect(()=>{
    if (!compatible || pending || (!guest && !eligible)) return;
    let active = true;
    fail(null); setResult(null);
    async function request() {
      const value = guest ? publicPeriod(view,date) : await loadMoney(view,date,revision);
      if (!active) return;
      if (value.money_status==="profile_mismatch" && !mismatch.current) {
        mismatch.current=true;
        await refresh();
        if (active) again(n=>n+1);
        return;
      }
      if (value.money_status==="ok") {
        mismatch.current=false;
        if (!guest && !picked) {
          const first = initial(value.rows, selected??0, value.money_peaks, annual ? today().slice(0,7)+"-01" : today());
          pick(first.date);
          setSelected(selected??0);
          remember(view,first.date,selected??0);
        }
      }
      setResult({basis,data:value});
    }
    request().catch(error=>{
      if (!active) return;
      if (error.status===422 && error.message==="対象期間外です。" && date!==today()) {
        warn("対象期間外のため、今月を表示しています。");
        go("monthly",today(),null,false);
        return;
      }
      fail(error);
      if ([401,403,503].includes(error.status)) refresh();
    });
    return ()=>{active=false;};
  },[basis,revision,retry,eligible,guest,compatible,pending]);
  const day = ok ? data.rows.find(r=>r.date===picked || (annual && picked?.slice(0,7)===r.date.slice(0,7))) ||
    initial(data.rows,selected??0,data.money_peaks,today()) : null;
  const focus = selected ?? strongest(day)[0] ?? 0;
  const chosen = annual ? day?.representatives?.[focus] || day?.date : day?.date;
  function step(amount) {
    const target = shifted(date,view,amount);
    const y = Number(target.slice(0,4));
    return <button aria-label={amount<0?"前の期間":"次の期間"} disabled={!ok || y<data.first_year || y>data.last_year}
      onClick={()=>go(view,target,focus,daily)}>{amount<0?"‹":"›"}</button>;
  }
  function content() {
    if (session.state==="checking") return <>利用状況を確認しています… <button onClick={refresh}>再試行</button></>;
    if (pending) return <>利用状況を確認できませんでした。<button onClick={refresh}>再試行</button></>;
    if (!compatible || failure?.status===409 || failure?.message===reloadMessage)
      return <>{reloadMessage} <button onClick={()=>location.reload()}>再読み込み</button></>;
    if (!guest && !eligible) return <>{session.forecast_expired?"予報の利用期間が終了しました。":"現在のアカウントでは、4つの力の予報は利用できません。"}
      <a href="/billing.html">利用状況を確認する</a><a href="/money.html">無料診断を開く</a></>;
    if (failure?.status===403) return <>利用資格を確認してください。<a href="/billing.html">利用状況を確認する</a>
      <a href="/money.html">無料診断を開く</a></>;
    if (failure) return <>{failure.message} {failure.status===401?<a href="/login.html" onClick={()=>rememberMoney(date)}>ログイン</a>:
      <button onClick={()=>again(n=>n+1)}>再試行</button>}</>;
    if (!data) return "金運の推移を計算しています…";
    const code = data.money_status;
    if (code==="calculation_failed" || code==="profile_mismatch") return <>{statuses[code]}
      <button onClick={async()=>{await refresh();again(n=>n+1);}}>再読み込み</button>
      {code==="profile_mismatch" && <a href="/account.html#profile-editor" onClick={()=>rememberMoney(date)}>出生情報を編集</a>}</>;
    return <>{statuses[code] || reloadMessage}
      <a href="/account.html#profile-editor" onClick={()=>rememberMoney(date)}>{code==="profile_missing"?"出生情報を設定":code==="time_missing"?"出生時刻を設定":"出生情報を編集"}</a>
      {["time_unknown","time_temporary"].includes(code) && <details><summary>4つの力の意味を読む</summary>
        稼ぎ力は仕事を対価につなげる力。恵まれ度は周囲の助けを受け取る力。運用力は今あるものを生かす力。キープ力は手元に残す力です。</details>}
    </>;
  }
  function switchTopic(topic) {
    if (!eligible) { location.hash="forecast"; return; }
    if (year>2027) { warn("他分野は2027年までです。表示年を変更してください。"); return; }
    const message = openTopic(view,chosen||date,topic);
    if (message) warn(message);
  }
  const topics = [["general","全般"],["love","恋愛・対人"],["work","仕事"]];
  if (view==="monthly") topics.unshift(["overview","総評"],["theme","テーマ"],["lesson","アクション"]);
  const back = origin ? <button onClick={()=>history.back()}>← 全分野に戻る</button> : <a href="/money.html">← 金運診断に戻る</a>;
  return <div className="mo-panel">
    <div className="mo-head">
      <h1>☾ 星の見通し</h1>
      <div className="mo-tabs">{Object.entries(views).map(([v,t])=><button key={v} disabled={!ok}
        aria-pressed={v===view} onClick={()=>v!==view && go(v,chosen||date,focus)}>{t}</button>)}</div>
      <div className="mo-period">{step(-1)}
        {ok && !guest ? <select aria-label="表示年" value={year} onChange={e=>go(view,changeMoneyYear(picked||date,e.target.value),focus)}>
          {Array.from({length:data.last_year-data.first_year+1},(_,i)=>data.first_year+i).map(y=><option key={y} value={y}>{y}年</option>)}
        </select>:year+"年"}{!annual&&(daily?label(date,false):monthOf(date)+"月")}{step(1)}</div>
    </div>
    <nav aria-label="星の見通しの分野">
      {view==="monthly" && <details className="mo-extras"><summary>総評ほか</summary>
        <div>{topics.slice(0,3).map(([key,title])=><button key={key} onClick={()=>switchTopic(key)}>{title}</button>)}</div>
      </details>}
      {topics.map(([topic,title])=><button key={topic} className={["overview","theme","lesson"].includes(topic)?"mo-wide":""}
        onClick={()=>switchTopic(topic)}>{title}</button>)}
      <button aria-current="page">お金</button><span>{back}</span>
    </nav>
    {warning && <p role="status">{warning}</p>}
    {ok && compatible && (eligible || guest) ? <MoneyResults {...{data,view,guest,go,selected}} date={day.date} wanted={route.date}
      choose={(day,i)=>go(view,day,i)}/> : <section className="mo-sheet mo-status" role="status">{content()}</section>}
    <footer>日本時間の目安です。活性度は収入や運用成績を予測するものではありません。<span>{back}</span></footer>
  </div>;
}
