import React, { useEffect, useMemo, useRef, useState } from "react";
import { postJson } from "./api.mjs";
import { featurePolicy } from "./feature-policy.mjs";
import { profileRevision } from "./profile.mjs";
import { registrationOpen } from "./member-copy.mjs";
import { axes, measure, reloadMessage, profileContract, checkForecast, supported } from "./money-outlook.mjs";
import { isForecastGuest, japanDay, monthlyTabs, saveMonthly, rememberViewedMonth } from "./money-navigation.mjs";
import { alignMoney, exampleMonth, monthPeaks, strongestAxes, segments } from "./monthly-model.mjs";
import { range } from "./money-period.mjs";
import "./money-detail.css";

const colors = ["#73e1d3","#ffd178","#9fbfff","#f5abd3"];
const marks = ["●","◆","■","▲"];
const patterns = ["none","9 4","3 4","11 4 2 4"];
const labels = ["全分野","金運","対人","仕事","全般"];
const axisKeys = axes.map((label,i)=>({label,key:i,color:colors[i]}));
const isoLabel = date => Number(date.slice(5,7))+"月"+Number(date.slice(-2))+"日";
const signed = v => Number.isFinite(v) ? (v>0?"+":v===0?"±":"")+v : "—";

export function useMonth({session,origin,forecast,days,active,series,topic,reset,refresh,onYear,onMonth}) {
  const guest=isForecastGuest(session);
  const allowed=featurePolicy(session).stellarForecast;
  const revision=profileRevision();
  const [tab,setTab]=useState(()=>origin?.view==="monthly" ?
    origin.tab || (monthlyTabs.includes(origin.topic)?origin.topic:"all") : "all");
  const [desired,setDesired]=useState(()=>origin?.desired || Number(origin?.date?.slice(-2)) || new Date().getDate());
  const [manual,setManual]=useState(origin?.axis??null);
  const [zoom,setZoom]=useState(origin?.zoom??true);
  const [autoDate,setAutoDate]=useState(origin?.annual?"annual":origin?.implicit?"peak":null);
  const [result,setResult]=useState(null);
  const [retry,retryRequest]=useState(0);
  const [fallbackMonth,setFallbackMonth]=useState(origin?.outside ? origin.date.slice(0,7) : null);
  const month=days[0].date.slice(0,7);
  const warning=fallbackMonth===month ? "対象期間外のため、今月を表示しています。" : "";
  const year=Number(month.slice(0,4)), monthIndex=Number(month.slice(5))-1;
  const sample=useMemo(()=>guest?exampleMonth(year,monthIndex):null,[guest,year,monthIndex]);
  const basis=[session.user_id,revision,month,retry].join("/");
  const current=result?.basis===basis ? result : null;
  const data=current?.data;
  const cash=tab==="money", solo=!cash&&tab!=="all";
  const status=data?.money_status;
  const ready=supported(session) && allowed;
  const ask=active && cash && ready && !current;
  const index=Math.min(desired,days.length)-1;
  const date=days[index].date.slice(0,10);
  const rows=sample || current?.rows;
  const peaks=useMemo(()=>rows ? monthPeaks(rows) : [],[rows]);
  const tied=strongestAxes(rows?.[index]);
  const axis=manual??tied[0]??0;
  const conflict=!!(data && forecast && (data.money_master!==forecast.money_master ||
    data.money_status!==forecast.money_status || data.profile_revision!==forecast.profile_revision));
  useEffect(()=>{
    if (!ask) return;
    let live=true;
    postJson("/api/v3/money/forecast",{date,view:"monthly",...profileContract(revision)})
      .then(value=>{
        if (!live) return;
        if (value.money_status==="profile_mismatch" || value.money_status==="ok" && value.profile_revision!==revision) {
          reset(); return;
        }
        checkForecast(value,revision);
        setResult({basis,data:value,rows:value.money_status==="ok"?alignMoney(value,date):null});
      }).catch(error=>{
        if (!live) return;
        if (error.status===422 && error.message==="対象期間外です。" && month!==japanDay().slice(0,7)) {
          const now=japanDay();
          setFallbackMonth(now.slice(0,7));
          setAutoDate("peak"); setDesired(Number(now.slice(-2))); onMonth(Number(now.slice(5,7))-1); onYear(Number(now.slice(0,4)));
        } else if ([401,403,503].includes(error.status)) reset(error);
        else setResult({basis,error});
      });
    return ()=>{live=false};
    // Date, axis and zoom within one calendar month never start a second request.
  },[ask,basis]);
  useEffect(()=>{if(conflict)reset()},[conflict]);
  React.useLayoutEffect(()=>{
    if (!autoDate || !rows || !cash) return;
    const first=rows.find(r=>Number.isFinite(r.overall));
    const wanted=autoDate==="annual" ? peaks[origin?.representativeAxis??4]?.dates[0]
      : peaks[0]?.dates[0] || rows.find(r=>r.date===japanDay() && Number.isFinite(r.overall))?.date;
    setDesired(Number((wanted||first?.date||days[0].date).slice(-2)));
    setAutoDate(null);
  },[autoDate,rows,cash]);
  React.useLayoutEffect(()=>{
    if (active && (!autoDate || status && status!=="ok" || !allowed && !guest || current?.error))
      saveMonthly({date,desired,series,tab,topic,axis:manual,zoom},origin?.direct);
  },[active,date,desired,series,tab,topic,manual,zoom,autoDate,status,allowed,current?.error]);
  const selectDay=i=>{setAutoDate(null);setDesired(Math.min(days.length,Math.max(1,i+1)))};
  const switchTab=next=>{
    if (next===tab) return;
    setAutoDate(null);setManual(null);setTab(next);
  };
  const chooseMonth=i=>{setFallbackMonth(null);setAutoDate(null);onMonth(i)};
  const focusPeak=day=>{
    switchTab("money");selectDay(Number(day.slice(-2))-1);
    document.getElementById("monthly-graph")?.scrollIntoView({block:"start",behavior:"instant"});
  };
  const error=current?.error;
  const accountLink=<a href="/account.html#profile-editor" onClick={rememberViewedMonth}>
    {status==="profile_missing"?"出生情報を設定":status==="time_missing"?"出生時刻を設定":"出生情報を編集"}</a>;
  let notice=null;
  if (["checking","unavailable"].includes(session.state)) notice=<>利用状況を確認できませんでした。<button onClick={refresh}>再試行</button></>;
  else if (!guest && !allowed) notice=<>{session.forecast_expired?"予報の利用期間が終了しました。":"現在のアカウントでは予報を利用できません。"}<a href="/billing.html">利用状況を確認する</a></>;
  else if (!supported(session) || conflict || error?.status===409) notice=<>{reloadMessage}<button onClick={()=>location.reload()}>再読み込み</button></>;
  else if (!guest && !cash && year>2027) notice="他分野は2027年までです。表示年を変更してください。";
  else if (!guest && !cash && revision==null) notice=<>出生情報が未登録です。{accountLink}</>;
  else if (cash && error) notice=<>{error.message}<button onClick={()=>retryRequest(n=>n+1)}>再試行</button></>;
  else if (cash && status && status!=="ok") notice=<>{statuses[status]||reloadMessage}
    {status==="calculation_failed"?<button onClick={()=>retryRequest(n=>n+1)}>再試行</button>:accountLink}</>;
  else if (cash && !rows) notice="金運の推移を計算しています…";
  else if (!cash && !guest && !forecast) notice="月間の予報を読み込んでいます…";
  return {date,index,desired,tab,cash,solo,axis,manual,zoom,setZoom,setManual,selectDay,switchTab,
    rows,peaks,guest,allowed,notice,warning,tied,focusPeak,chooseMonth,accountLink,
    days:sample||days,yearLimit:data?.last_year, conflict};
}

function GuestInvitation() {
  return <aside className="mo-login"><p><b>架空例を表示しています</b>　本人の予報では、登録した出生情報に合わせて日々の点や星の配置、金運のピークが変わります。表示中の日付と分野を引き継げます。対象の会員資格が必要です。</p>
    <a href="/login.html" onClick={rememberViewedMonth}>ログイン</a>
    {registrationOpen && <a href="/login.html#signup" onClick={rememberViewedMonth}>新規登録</a>}
  </aside>;
}

function MonthTabs({tab,switchTab}) {
  return <div className="mo-tabs" role="tablist" aria-label="月間グラフの表示">
    {monthlyTabs.map((key,i)=><button type="button" key={key} id={"month-"+key} role="tab" aria-controls="monthly-content"
      aria-selected={tab===key} tabIndex={tab===key?0:-1} onClick={()=>switchTab(key)}
      onKeyDown={e=>{
        const n={ArrowRight:(i+1)%5,ArrowLeft:(i+4)%5,Home:0,End:4}[e.key];
        if (n!=null) { e.preventDefault(); switchTab(monthlyTabs[n]); e.currentTarget.parentElement.children[n].focus({preventScroll:true}); }
      }}>{labels[i]}</button>)}
  </div>;
}

function Plot({model,keys,selected,select,values,format}) {
  const {index,cash,solo,zoom,peaks,selectDay,date}=model;
  const ref=useRef(null);
  const id=React.useId();
  const [[w,h],resize]=useState([320,250]);
  React.useLayoutEffect(()=>{
    const observer=new ResizeObserver(([{contentRect:r}])=>{if (r.width>0) resize([r.width,r.height])});
    observer.observe(ref.current);
    return ()=>observer.disconnect();
  },[]);
  if(model.notice) return <div ref={ref} className="mo-status" role="status">{model.notice}</div>;
  const end=values.length-1;
  const [lo,hi,step]=cash?range(model.rows,zoom):[-100,100,50];
  const x0=w<560?33:45;
  const x=j=>x0+j*(w-x0-16)/end;
  const y=v=>48+(hi-v)*(h-80)/(hi-lo);
  const order=keys.map((_,i)=>i).filter(i=>i!==selected&&!solo).concat(selected);
  const paths=order.map(i=>segments(values.map(row=>row[i]),x,y));
  const color=keys[selected].color;
  const value=values[index][selected];
  const caption=isoLabel(date)+"　"+keys[selected].label+" "+format(value);
  function hit(event){
    const r=event.currentTarget.getBoundingClientRect();
    const j=Math.max(0,Math.min(end,Math.round((event.clientX-r.left-x0)*end/(w-x0-16))));
    let distance=18, near;
    for(const i of order){
      if(!Number.isFinite(values[j][i]))continue;
      const dy=Math.abs(event.clientY-r.top-y(values[j][i]));
      if (dy<=distance) {distance=dy;near=i}
    }
    selectDay(j);if(near!=null && !solo)select(near);
  }
  return <div className="mo-plot" tabIndex={0} role="slider" ref={ref} aria-label={keys[selected].label+"の選択日"}
    aria-valuemin={1} aria-valuemax={values.length} aria-valuenow={index+1} aria-valuetext={caption}
    onKeyDown={e=>{
      const next={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:end}[e.key];
      if(Number.isInteger(next)){e.preventDefault();selectDay(next)}
    }}>
    <svg viewBox={"0 0 "+w+" "+h} aria-hidden="true" onClick={hit}>
      <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={color} stopOpacity=".22"/><stop offset="1" stopColor={color} stopOpacity=".01"/></linearGradient></defs>
      {Array.from({length:Math.floor((hi-lo)/step)+1},(_,k)=>lo+k*step).map(t=>{
        const mid=t===(cash?50:0);
        return <g key={t}><text x={x0-5} y={y(t)+4} textAnchor="end" fill={mid?"#fada86":"#cecddd"}>{cash?t:signed(t)}</text>
          <path d={"M"+x0+" "+y(t)+"H"+x(end)} stroke={mid?"#f2cb7f99":"#ffffff26"} strokeDasharray={mid?"5 4":undefined}/></g>
      })}
      {values.map((_,j)=>j===0||(j+1)%5===0?<text key={j} x={x(j)} y={h-7} fill="#cecddd" textAnchor="middle">{j+1}</text>:null)}
      {paths.at(-1).map(r=><path key={r.start} d={r.path+" V"+y(lo)+" H"+r.start+" Z"} fill={"url(#"+id+")"}/>)}
      {order.map((i,k)=><g key={i}>
        <path data-line={keys[i].key} d={paths[k].map(r=>r.path).join(" ")} fill="none" stroke={keys[i].color}
          opacity={i===selected?1:.77} strokeLinecap="round" strokeDasharray={patterns[i]} strokeWidth={i===selected?(w<560?3:4.5):1.9}/>
        {cash && peaks[i].dates.map(day=><text key={day} x={x(Number(day.slice(-2))-1)} y={y(peaks[i].value)+4}
          textAnchor="middle" fill={keys[i].color} stroke="#101527" strokeWidth="2" paintOrder="stroke">{marks[i]}</text>)}
      </g>)}
      <path d={"M"+x(index)+" 42V"+y(lo)} stroke={color} strokeDasharray="4 5"/>
      {Number.isFinite(value)&&<circle cx={x(index)} cy={y(value)} r="5" fill={color} stroke="white" strokeWidth="1.5"/>}
    </svg>
    <output style={{borderColor:color,left:Math.max(0,Math.min(w-216,x(index)-108))}}>{caption}</output>
  </div>
}

function MoneyDay({model}) {
  const {rows,index,axis,date,peaks,tied,selectDay,setManual,guest,accountLink}=model;
  const row=rows[index];
  return <>
    <div className="mo-chips">{axes.map((name,i)=>{
      const peak=peaks[i], first=peak.dates[0];
      return <div key={name} style={{"--tone":colors[i]}} data-active={i===axis}>
        <div><span>{marks[i]} {name}</span><b>{measure(row.axes[i])}</b></div>
        <button disabled={!first} aria-label={name+"のピーク "+(first?isoLabel(first):"なし")}
          onClick={()=>{setManual(i);selectDay(Number(first.slice(-2))-1)}}>ピーク　{first?Number(first.slice(-2))+"日"+(peak.dates.length>1?"ほか":"")+"　"+measure(peak.value)+" ›":"なし"}</button>
      </div>
    })}</div>
    <div className="mo-focus" aria-live="polite">
      <h3>{isoLabel(date)}の{axes[axis]}　{measure(row.axes[axis])}{peaks[axis].dates.includes(date)?" 〈ピーク〉":""}</h3>
      <p>総合金運 {measure(row.overall)}　｜　4つの力の平均</p>
      {tied.length>1 && <p>同率で高い力　{tied.map(i=>axes[i]).join("・")}</p>}
      {!rows.some(r=>r.axes.some(Number.isFinite))?<p>この月は有効なデータがありません。</p>:
        !Number.isFinite(row.axes[axis])?<p>この日の値は欠測です。</p>:
        row.reasons?.[axis]?.length?<div className="mo-why"><MoneyReasons reasons={row.reasons[axis]}/></div>:<p>この力に目立つ星の配置はありません。</p>}
      <small>日本時間の目安です。収入や運用成績を予測するものではありません。</small>
      {!guest&&<p className="mo-aux">登録した出生情報を使用　{accountLink}</p>}
    </div>
  </>;
}

export function MonthlyChart({model,fields,series,setSeries}) {
  const {cash,solo,index,tab,notice,guest,zoom,setZoom,date,days,rows}=model;
  const keys=cash?axisKeys:fields;
  const selected=cash?model.axis:Math.max(0,keys.findIndex(k=>k.key===(solo?tab:series)));
  const select=i=>cash?model.setManual(i):setSeries(fields[i].key);
  const format=cash?measure:signed;
  const values=cash?rows?.map(r=>r.axes):days.map(r=>fields.map(k=>r.scores?.[k.key]));
  return <section id="monthly-graph" className="mo-panel">
    <div className="mo-heading"><h2>月間運勢グラフ <span>{date.slice(0,4)}年{Number(date.slice(5,7))}月</span></h2>
      <b>{guest?"プレビュー・架空例（2027年の同月日）":model.allowed&&!notice?"あなたの予報":""}</b>
    </div>
    <MonthTabs {...model}/>
    <div id="monthly-content" role="tabpanel" aria-labelledby={"month-"+tab}>
      <div className="mo-legend" role="group" aria-label="強調する線">
        {notice?"表示のご案内":solo?<b style={{color:keys[selected].color}}>{marks[selected]} {keys[selected].label}　日々の推移</b>:
          keys.map(({label,color},i)=><button key={label} style={{"--tone":color}} aria-pressed={selected===i}
            onClick={()=>select(i)}><span aria-hidden="true">{marks[i]}</span>{label}</button>)}
      </div>
      <div className="mo-meta"><div><strong>{cash?"お金の4つの力":solo?"分野別スコア":"4分野の比較"}</strong>
        <span>{cash?"活性度 0〜100 ｜ 中立 50":"−100〜＋100 ｜ 基準 0"}</span></div>
        <div><button disabled={!index} aria-label="前日" onClick={()=>model.selectDay(index-1)}>‹</button>
          <b>{isoLabel(date)}</b><button disabled={index===days.length-1} aria-label="翌日" onClick={()=>model.selectDay(index+1)}>›</button></div>
      </div>
      {model.warning&&<p role="status">{model.warning}</p>}
      <Plot {...{model,keys,selected,select,values,format}}/>
      {!notice&&<>
        <div className="mo-help">線を選択・左右キーで日付移動
          {cash&&<button onClick={()=>setZoom(!zoom)}>{zoom?"拡大中・全範囲へ":"変化を拡大"}</button>}
        </div>
        {cash?<MoneyDay model={model}/>:<>
          <h3>{isoLabel(date)}の{solo?keys[selected].label+"　"+format(values[index][selected]):"4分野"}</h3>
          {!solo&&<><div className="mo-scores">{keys.map((k,i)=><span key={k.key} style={{color:k.color}}>{marks[i]} {k.label}　{format(values[index][i])}</span>)}</div>
            <p>凡例で強調する線を選べます。「お金」は総合金運を分野比較用に換算した点です。</p></>}
          {!values.some(v=>v.some(Number.isFinite))&&<p>この月は有効なデータがありません。</p>}
        </>}
      </>}
      {guest&&<GuestInvitation/>}
    </div>
  </section>;
}

export function MoneyPeaks({model}) {
  return <section className="mo-panel"><h3>ピーク一覧と総合金運の読み方</h3>
    {model.peaks.map(({dates,value},i)=><p key={i}>{axes[i]||"総合金運"}　{dates.length?
      <button onClick={()=>{if(i<4)model.setManual(i);model.selectDay(Number(dates[0].slice(-2))-1)}}>{dates.map(isoLabel).join("・")}　{measure(value)}</button>:"突出したピークなし"}</p>)}
    <p>総合金運は4軸の平均です。分野比較の「お金」は総合金運を2倍して100を引いた点で、総合運とは別です。</p>
    {model.peaks.map(({dates},i)=>{
      const row=model.rows.find(r=>r.date===dates[0]);
      return row && <details key={i}><summary>{axes[i]||"総合金運"}　{isoLabel(row.date)}の根拠</summary>
        {row.reasons?.[i]?.length?<MoneyReasons reasons={row.reasons[i]}/>:<p>この日の根拠はありません。</p>}
      </details>;
    })}
  </section>;
}

const statuses = {
  profile_missing: "出生情報が未登録です。アカウントで設定してください。",
  time_missing: "出生時刻が未登録です。",
  time_temporary: "仮入力の時刻では金運予報を表示できません。",
  time_unknown: "出生時刻は「不明」で登録されています。",
  time_invalid: "出生情報に誤りがあるか、現地時刻を特定できません。",
  profile_mismatch: "登録内容が変わりました。最新の情報を読み込んでください。",
  calculation_failed: "予報の計算ができませんでした。",
};

export function MoneyReasons({ reasons }) {
  return reasons?.length ? <ul>{reasons.map(r => <li key={String(r.positive)} data-positive={r.positive}>
    <b>{r.positive ? "＋ 後押し" : "− 見直し"} · {axes[r.axis]}</b>　{r.label}。{(!r.positive && reasons.some(other=>other.positive && other.step===r.step)) ? null : r.step+"。"}
  </li>)}</ul> : null;
}
