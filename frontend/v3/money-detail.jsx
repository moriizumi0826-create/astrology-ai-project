import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { postJson } from "./api.mjs";
import { featurePolicy } from "./feature-policy.mjs";
import { profileRevision } from "./profile.mjs";
import { registrationOpen } from "./member-copy.mjs";
import { axes, measure, reloadMessage, profileContract, checkForecast, supported } from "./money-outlook.mjs";
import { isForecastGuest, japanDay, monthlyTabs, saveMonthly, rememberViewedMonth } from "./money-navigation.mjs";
import { alignMoney, exampleMonth, monthPeaks, strongestAxes, segments } from "./monthly-model.mjs";
import { range } from "./money-period.mjs";
import {loveKeys} from "./love-outlook.mjs";
import {LoveChart} from "./love-detail.jsx";
import "./money-detail.css";

const colors = ["#73e1d3","#ffd178","#9fbfff","#f5abd3"];
const marks = ["●","◆","■","▲"];
const labels = ["全分野","金運","恋愛・対人","仕事","全般"];
export const axisKeys = axes.map((label,i)=>({label,key:i,color:colors[i]}));
const isoLabel = date => Number(date.slice(5,7))+"月"+Number(date.slice(-2))+"日";
const signed = v => Number.isFinite(v) ? (v>0?"+":v===0?"±":"")+v : "—";

export function useMonth({session,origin,forecast,days,active,series,topic,reset,refresh,onYear,onMonth}) {
  const guest=isForecastGuest(session);
  const allowed=featurePolicy(session).stellarForecast;
  const revision=profileRevision();
  const [tab,setTab]=useState(()=>origin?.view==="monthly" || origin?.annualLove ?
    origin.tab || (monthlyTabs.includes(origin.topic)?origin.topic:"all") : "all");
  const [desired,setDesired]=useState(()=>origin?.desired || Number(origin?.date?.slice(-2)) || new Date().getDate());
  const [manual,setManual]=useState(origin?.axis??null);
  const [zoom,setZoom]=useState(origin?.zoom??"standard");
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
    rows,peaks,guest,allowed,notice,warning,tied,chooseMonth,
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

function Plot({model,keys,selected,select,values,format,love}) {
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
  const [lo,hi,step]=love?[0,100,25]:cash?range(model.rows,zoom):[-100,100,50];
  const x0=w<560?33:45;
  const x=j=>x0+j*(w-x0-16)/end;
  const y=v=>48+(hi-v)*(h-80)/(hi-lo);
  const order=keys.map((_,i)=>i).filter(i=>i!==selected&&(!solo||love)).concat(selected)
    .filter(i=>!love || (model.waves.mask & (1<<i)));
  const selectedVisible=order.includes(selected);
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
    selectDay(j);if(near!=null && (!solo||love))select(near);
  }
  return <div className="mo-plot" tabIndex={0} role="slider" ref={ref} aria-label={keys[selected].label+"の選択日"}
    aria-valuemin={1} aria-valuemax={values.length} aria-valuenow={index+1} aria-valuetext={caption}
    onKeyDown={e=>{
      const next={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:end}[e.key];
      if(Number.isInteger(next)){e.preventDefault();selectDay(next)}
    }}>
    <svg viewBox={"0 0 "+w+" "+h} aria-hidden="true" onClick={hit}>
      <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={color} stopOpacity=".16"/><stop offset="1" stopColor={color} stopOpacity=".01"/></linearGradient></defs>
      {Array.from({length:Math.floor((hi-lo)/step)+1},(_,k)=>lo+k*step).map(t=>{
        const mid=t===(cash||love?50:0);
        return <g key={t}><text x={x0-5} y={y(t)+4} textAnchor="end" fill={mid?"#fada86":"#cecddd"}>{cash||love?t:signed(t)}</text>
          <path d={"M"+x0+" "+y(t)+"H"+x(end)} stroke={mid?"#f2cb7f99":"#ffffff26"} strokeDasharray={mid?"5 4":undefined}/></g>
      })}
      {values.map((_,j)=>j===0||(j+1)%5===0?<text key={j} x={x(j)} y={h-7} fill="#cecddd" textAnchor="middle">{j+1}</text>:null)}
      {selectedVisible&&paths.at(-1).map(r=><path key={r.start} d={r.path+" V"+y(lo)+" H"+r.start+" Z"} fill={"url(#"+id+")"}/>)}
      {order.map((i,k)=><g key={i}>
        <path data-line={keys[i].key} d={paths[k].map(r=>r.path).join(" ")} fill="none" stroke={keys[i].color}
          opacity={i===selected ? 1 : love ? .85 : .61} strokeLinecap="round" strokeWidth={i===selected?3:love&&i===4?2.6:1.45}/>
        {cash && i===selected && peaks[i].dates.map(day=><text key={day} x={x(Number(day.slice(-2))-1)} y={y(peaks[i].value)+4}
          textAnchor="middle" fill={keys[i].color} stroke="#101527" strokeWidth="2" paintOrder="stroke">{marks[i]}</text>)}
      </g>)}
      <path d={"M"+x(index)+" 42V"+y(lo)} stroke={color} strokeDasharray="4 5"/>
      {selectedVisible&&Number.isFinite(value)&&<circle cx={x(index)} cy={y(value)} r="5" fill={color} stroke="white" strokeWidth="1.5"/>}
    </svg>
    <output style={{borderColor:color,left:Math.max(0,Math.min(w-175,x(index)-87.5))}}>{order.length?keys[selected].label+" "+format(value):"見たい線を選択"}</output>
  </div>
}

function DayPicker({index, days, selectDay}) {
  return <div className="mo-calendar">
    <button aria-label="前日" disabled={!index} onClick={()=>selectDay(index-1)}><ChevronLeft size={17}/></button>
    <select aria-label="選択日" value={index} onChange={e=>selectDay(Number(e.target.value))}>
      {days.map((day,i)=><option key={day.date} value={i}>{i+1}日</option>)}
    </select>
    <button aria-label="翌日" disabled={index===days.length-1} onClick={()=>selectDay(index+1)}><ChevronRight size={17}/></button>
  </div>;
}

function ScalePicker({rows, zoom, setZoom}) {
  return <select className="mo-scale" aria-label="縦軸の範囲" value={String(zoom)}
    onChange={e=>setZoom(e.target.value==="standard" ? "standard" : e.target.value==="true")}>
    {[["standard","標準"],[true,"拡大"],[false,"全体"]].map(([key,label])=>{
      const [lo,hi]=range(rows||[],key);
      return <option key={String(key)} value={String(key)}>{label} {lo}〜{hi}</option>;
    })}
  </select>;
}

const definitions = [
  "自分の能力や行動で収入を生み出す力",
  "周囲からの支援や恩恵を受け取る力",
  "手持ちの資産や資源を活用して増やす力",
  "得たお金を管理し、守る力",
];

function AxisInfo({index}) {
  const trigger=useRef(null), popup=useRef(null);
  const [open,setOpen]=useState(false);
  const id=React.useId();
  React.useLayoutEffect(()=>{
    if(!open) return;
    const button=trigger.current, tip=popup.current;
    function position(){
      const box=button.getBoundingClientRect();
      const center=box.left+box.width/2;
      const left=Math.max(10,Math.min(innerWidth-tip.offsetWidth-10,center-tip.offsetWidth/2));
      const space=tip.offsetHeight+18;
      // Prefer the outer edge of each row so the other cards remain usable.
      const below=index>=2 && innerWidth<=1050 && innerHeight-box.bottom>=space;
      const above=!below && box.top>=space;
      tip.style.left=left+"px";
      tip.style.top=(above?box.top-tip.offsetHeight-8:box.bottom+8)+"px";
      tip.dataset.above=String(above);
      tip.style.setProperty("--tip",Math.max(14,Math.min(tip.offsetWidth-14,center-left))+"px");
    }
    function dismiss(event){
      if(button.contains(event.target)||tip.contains(event.target)) return;
      if(event.type==="focusin"||event.target.closest(".mo-info")){
        setOpen(false);
        return;
      }
      // An outside tap dismisses the explanation without selecting a graph day.
      event.preventDefault();
      event.stopPropagation();
      if(event.type==="click") setOpen(false);
    }
    function escape(event){
      if(event.key==="Escape"){
        event.preventDefault();
        setOpen(false);
        button.focus({preventScroll:true});
      }
    }
    position();
    const events=["pointerdown","click","focusin"];
    events.forEach(name=>document.addEventListener(name,dismiss,true));
    document.addEventListener("keydown",escape);
    window.addEventListener("resize",position);
    window.addEventListener("scroll",position,true);
    return ()=>{
      events.forEach(name=>document.removeEventListener(name,dismiss,true));
      document.removeEventListener("keydown",escape);
      window.removeEventListener("resize",position);
      window.removeEventListener("scroll",position,true);
    };
  },[open,index]);
  return <>
    <button type="button" className="mo-info" ref={trigger} aria-label={axes[index]+"の説明"}
      aria-expanded={open} aria-controls={open?id:undefined} aria-describedby={open?id:undefined}
      onClick={()=>setOpen(v=>!v)}><span aria-hidden="true">ⓘ</span></button>
    {open&&createPortal(<div id={id} ref={popup} className="mo-definition" role="status"
      style={{"--tone":colors[index]}}>
      <b>{marks[index]} {axes[index]}</b><p>{definitions[index]}</p>
    </div>,document.body)}
  </>;
}

function ScoreCards({model,keys,values,selected,select,format}) {
  const {cash,solo,index,selectDay}=model;
  return <div className={"mo-cards"+(solo?" mo-single":"")}>
    {keys.map((key,i)=>{
      if (solo && i!==selected) return null;
      const score=<button className="mo-val" disabled={solo} aria-pressed={selected===i} onClick={()=>select(i)}>
        <span>{marks[i]} {key.label}</span><b>{format(values[index][i])}</b>
      </button>;
      if(cash) return <div key={key.key} data-chosen={i===selected} style={{"--tone":key.color}}>
        <div className="mo-scoreline">{score}<AxisInfo index={i}/></div>
      </div>;
      const samples=values.map(row=>row[i]).filter(Number.isFinite);
      const maximum=Math.max(...samples);
      const hasPeak=samples.length>1 && maximum>Math.min(...samples);
      const indices=hasPeak ? values.flatMap((row,j)=>row[i]===maximum?[j]:[]) : [];
      return <div key={key.key} data-chosen={i===selected} style={{"--tone":key.color}}>
        {score}
        <div className="mo-high">{indices.length ? <><span>ピーク</span>
          <div>{indices.map(day=><button key={day} aria-label={key.label+"のピーク "+(day+1)+"日 "+format(maximum)}
            onClick={()=>{select(i);selectDay(day)}}>{day+1}日</button>)}</div></>
          : samples.length ? "突出したピークなし" : "データなし"}</div>
      </div>;
    })}
  </div>;
}

function MoneyDay({model}) {
  const {rows,index,axis,tied,guest}=model;
  const row=rows[index];
  const missing=!rows.some(r=>r.axes.some(Number.isFinite))?"この月は有効なデータがありません。":
    !Number.isFinite(row.axes[axis])?"この日の値は欠測です。":"";
  return <div className="mo-focus" aria-live="polite" data-member={!guest}>
    {!guest&&<span className="sr-only">あなたの予報</span>}
    <div className="mo-readtitle">
      <span>総合金運 <b>{measure(row.overall)}</b></span>
      {tied.length>1 && <p>同率で高い力　{tied.map(i=>axes[i]).join("・")}</p>}
      {missing&&<p>{missing}</p>}
    </div>
    <small>日本時間の目安です。収入や運用成績を予測するものではありません。</small>
  </div>;
}

export function MonthlyChart({model,fields,series,setSeries}) {
  const {cash,solo,index,tab,notice,guest,date,days,rows}=model;
  const love=tab==="love" && !guest && !notice && !!model.forecast?.love_version;
  const keys=love?loveKeys:cash?axisKeys:fields;
  const selected=love?model.waves.axis:cash?model.axis:Math.max(0,keys.findIndex(k=>k.key===(solo?tab:series)));
  const select=i=>love?model.waves.select(i):cash?model.setManual(i):setSeries(fields[i].key);
  const format=cash||love?measure:signed;
  const values=love?days.map(d=>d.love?.values??Array(5).fill(null)):cash?rows?.map(r=>r.axes):days.map(r=>fields.map(k=>r.scores?.[k.key]));
  return <section id="monthly-graph" className="mo-panel" aria-label="月間運勢グラフ">
    <div className="mo-heading">
      <h2><span>{date.slice(0,4)}年{Number(date.slice(5,7))}月</span></h2>
      <DayPicker {...model}/>
    </div>
    {guest&&<b className="mo-preview">プレビュー・架空例（2027年の同月日）</b>}
    <MonthTabs {...model}/>
    <div id="monthly-content" role="tabpanel" aria-labelledby={"month-"+tab}>
      <div className="mo-bar">
        <div className="mo-legend" role="group" aria-label="強調する線">
          {notice?"表示のご案内":solo?<strong style={{color:keys[selected].color}}>{keys[selected].label}</strong>:
            keys.map(({label,color},i)=><button key={label} style={{"--tone":color}} aria-pressed={selected===i}
              onClick={()=>select(i)}><span aria-hidden="true">{marks[i]}</span>{label}</button>)}
        </div>
        <div className="mo-units">{love?<span>恋愛・対人　0〜100　基準 50</span>:cash?<><span>活性度 0〜100　中立 50</span><ScalePicker {...model}/></>:
          <span>分野別スコア −100〜＋100　基準 0</span>}</div>
      </div>
      {model.warning&&<p role="status">{model.warning}</p>}
      <Plot {...{model,keys,selected,select,values,format,love}}/>
      {love?<LoveChart records={days.map(d=>d.love)} index={index} choose={model.selectDay} view={model.waves} forecast={model.forecast}/>:!notice&&<>
        <ScoreCards {...{model,keys,values,selected,select,format}}/>
        {cash?<MoneyDay model={model}/>:<p className="mo-note">
          {!values.some(v=>v.some(Number.isFinite))?"この月は有効なデータがありません。":
            solo?"選択日のスコアと月内のピークを表示しています。" :model.forecast?.love_version?"恋愛総合と総合金運は、50点を0とする分野比較用の点に換算しています。":"「お金」は総合金運を分野比較用に換算した点です。"}
          {!guest&&<span className="sr-only">あなたの予報</span>}
        </p>}
      </>}
      {guest&&<GuestInvitation/>}
    </div>
  </section>;
}

export function MoneyPeaks({model}) {
  return <div className="mo-peaks">{model.peaks.map(({dates,value},i)=>{
    const label=axes[i]||"総合金運";
    const available=model.rows.some(row=>Number.isFinite(i<4?row.axes[i]:row.overall));
    return <div key={label}>
      <span style={{color:colors[i]||"#f6da93"}}>{i<4?marks[i]+" "+label:label}</span>
      <div>{dates.length ? dates.map(date=>
        <button key={date} aria-label={label+"のピーク "+isoLabel(date)+" "+measure(value)}
          onClick={()=>{if(i<4)model.setManual(i);model.selectDay(Number(date.slice(-2))-1)}}>
          {isoLabel(date)}
        </button>) : available?"突出したピークなし":"データなし"}</div>
      <b>{measure(value)}</b>
    </div>;
  })}</div>;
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
