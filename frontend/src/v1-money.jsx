import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ChevronLeft,ChevronRight,ChartNoAxesCombined,ChartColumn,SlidersHorizontal} from 'lucide-react';
import {birthPlace,birthPlaces,initialBirth,initialCoords,initialPrefecture,isInitial} from './v1-profile.mjs';
import {forces,loadData} from './v1-money-data.mjs';
import {ageReading} from './v1-money-reading.mjs';
import {DAY} from './v1-money-birth.mjs';
import {Graph,Marks,colors} from './v1-money-chart.jsx';
import {bounds,centered,current,move,pan} from './v1-money-view.mjs';
import './v1-money.css';

const samples=[
  {date:'1992-04-18',time:'08:00',place:'東京都',latitude:35.68,longitude:139.76},
  {date:'1985-09-03',time:'17:00',place:'北海道',latitude:43.06,longitude:141.35},
  {date:'1999-12-20',time:'22:00',place:'福岡県',latitude:33.59,longitude:130.4},
];
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
const fmt=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','/');
const num=v=>v.toFixed(1);
const meanings=['自分の力で収入につなげる','周囲からの支援や機会を受け取る',
  '持っている資源を生かして育てる','得たお金を管理して守る'];

function Result({data,birth}) {
  const {periods,solar,cusps}=data;
  const [view,setView]=useState(()=>current(periods,Date.parse(today())));
  const [anchor,setAnchor]=useState(view);
  const {index,start}=view;
  const [split,setSplit]=useState(false);
  const [focus,setFocus]=useState(0);
  const zoom=start!==null;
  const [first,after]=bounds(periods,start);
  const rows=periods.slice(first,after);
  const selected=periods[index];
  const v=selected.values[focus];
  const age=Math.floor(selected.age);
  const reading=ageReading(age,forces[focus]);
  const firstDay=new Date(selected.first), born=new Date(birth.date);
  const months=(firstDay.getUTCMonth()-born.getUTCMonth()+12-
    Number(firstDay.getUTCDate()<born.getUTCDate()))%12;
  const dates=fmt(selected.first)+' – '+fmt(selected.end-DAY);
  const show=next=>{
    setAnchor(next);
    setView(next);
  };
  const select=next=>show(move(periods,view,next));
  const toggleZoom=()=>show(zoom?{index,start:null}:centered(periods,index));
  const scroll=age=>setView(pan(periods,anchor,age));
  const peak=rows.reduce((best,r)=>r.values[focus] && (!best || r.values[focus].score>best.values[focus].score)?r:best,null);
  return <>
    <section className="panel">
      <div className="tools">
        <div className="seg" aria-label="表示方法" role="group">
          <button aria-pressed={!split} onClick={()=>setSplit(false)}><ChartNoAxesCombined size={16}/>スコア推移</button>
          <button aria-pressed={split} onClick={()=>setSplit(true)}><ChartColumn size={16}/>＋／−の内訳</button>
        </div>
        <div className="range">
          <button onClick={()=>show(current(periods,Date.parse(today())))}>現在に戻る</button>
          <button onClick={toggleZoom}>{zoom?'生涯全体':'選択期を拡大'}</button>
        </div>
      </div>
      <div className="datebar">
        <button disabled={!index} aria-label="前の期間" onClick={()=>select(index-1)}><ChevronLeft size={20}/></button>
        <div aria-live="polite"><strong>{age}歳<span> {months}か月</span></strong><time>{dates}</time></div>
        <button disabled={index===periods.length-1} aria-label="次の期間" onClick={()=>select(index+1)}><ChevronRight size={20}/></button>
      </div>
      <div className="legend">
        {forces.map((name,i)=>{
          const point=selected.values[i];
          return <button key={name} style={{'--tone':colors[i]}} aria-pressed={focus===i} onClick={()=>setFocus(i)}>
            <span><Marks i={i}/> {name}</span>
            <b>{point?num(point.score):'欠測'}</b>
            {point && <small>＋{num(point.plus)}　−{num(point.minus)}</small>}
          </button>;
        })}
      </div>
      <p className="hint">{split?'上の棒は追い風、下は逆風。棒の0が線の50点です。':'線は50点が中立。カードを選ぶと、その力が際立ちます。'}</p>
      <Graph periods={periods} view={view} anchor={anchor} select={select} scroll={scroll} split={split} focus={focus} caption={age+'歳 '+dates}/>
      <div className="axisnote"><span>実年齢（区間の初日）</span><span>{zoom?'左右にドラッグ・タップで選択':'0〜90歳・タップで選択'}</span></div>
      <div className="reading">
        <div>
          <h2><Marks i={focus}/> {meanings[focus]}</h2>
          <p><strong>{age}歳・{reading.stage}</strong>　{reading.text}</p>
        </div>
        {peak && <button className="peak" onClick={()=>select(periods.indexOf(peak))}>
          <small>表示内の{forces[focus]}の山へ</small>
          {Math.floor(peak.age)}歳 ・ {num(peak.values[focus].score)}点　→
        </button>}
      </div>
    </section>
    <details className="notes">
      <summary>この期間の計算と読み方</summary>
      <p>{dates} のうち {selected.days} 日を集計。{forces[focus]}の1日平均を、差し引く前の大きさで示します。</p>
      {v && <table><thead><tr><th>配置</th><th>追い風</th><th>逆風</th></tr></thead>
        <tbody>{Object.entries({base:'出生天体との角度',stay:'同じハウスへの滞在',pairs:'長周期天体の角度',extra:'関連度の上乗せ'}).map(([key,label])=>
          <tr key={key}><th>{label}</th>{[0,1].map(side=><td key={side}>
            {cusps==null && solar==null && ['stay','extra'].includes(key)?'対象外':(selected.sums[key][focus*2+side]/selected.days).toFixed(2)}
          </td>)}</tr>)}</tbody></table>}
      <p>{!birth.unknown && "ネイタルはプラシーダス、ソーラーは太陽星座基準。"}運行中の月を除く9天体を、日本時間の正午で計算。出生天体との角度は延べ{selected.contacts}件、うち出生時の月は{selected.moon}件。{birth.unknown && '時刻によって判定が変わり得る延べ'+selected.rejected+'件を除外。'}</p>
      <p>年4回、1・4・7・10月から3か月ごとに集計します。出生時と90歳の境界は対象日だけ。追い風と逆風を別々に平均し、差の半分を50に加えます。大きな力が拮抗しても50点になることがあります。</p>
      <p>幼少期は将来に生かせる経験や支援として読めます。年齢による一律の減点はありません。V1の仮配点で、将来の収入額や投資成果を予測するものではありません。</p>
    </details>
  </>;
}

function App(){
  const [birth,setBirth]=useState(initialBirth);
  const initialInput=isInitial(birth);
  const label=initialInput?'初期値':birth.example?'架空例 '+birth.example:'入力した条件';
  const [result,setResult]=useState(null);
  const [error,setError]=useState('');
  const [unknown,setUnknown]=useState(false);
  const settings=useRef(null);
  const resources=useRef(null);
  useEffect(()=>{
    let live=true;
    const worker=new Worker(new URL('./v1-money-worker.mjs',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
      if (live) data.error?setError(data.error):setResult(data);
    };
    worker.onerror=()=>{if(live)setError('計算を開始できませんでした。再読み込みしてください。');};
    resources.current??=loadData();
    resources.current.then(data=>{
      if (live) worker.postMessage({resources:data,birth});
    }).catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;worker.terminate();};
  },[birth]);
  function calculate(next) {
    settings.current.open=false;
    setUnknown(!!next.unknown);
    setResult(null);
    setError('');
    setBirth(next);
  }
  function submit(e) {
    e.preventDefault();
    const {date,time,place}=Object.fromEntries(new FormData(e.currentTarget));
    const {latitude,longitude}=birthPlace(place);
    calculate({date,time,place,latitude,longitude,unknown});
  }
  return <main>
    <header><a href="./index.html">‹　The Celestial Atelier</a><span>V1　/　試作</span></header>
    <div className="hero">
      <svg className="stars" viewBox="0 0 300 120" aria-hidden="true">
        <g fill="none" stroke="#d9bd7655"><ellipse cx="168" cy="67" rx="123" ry="32" transform="rotate(-19 168 67)"/><circle cx="170" cy="60" r="54"/>
        <path d="M37 63 114 37 165 77 216 48 264 50"/></g>
        {[[37,63],[114,37],[165,77],[216,48],[264,50]].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.6" fill="#ffe9af"/>)}
        <path d="M170 31Q172 57 191 60Q172 63 170 89Q168 63 149 60Q168 57 170 31" fill="#ecd69a"/>
      </svg>
      <h1>生涯金運</h1>
      <p>お金にまつわる4つの力を、3か月ごとに。</p>
    </div>
    <details className="settings" ref={settings}>
      <summary><span>{label}　{initialInput?initialPrefecture:birth.place}　{birth.date.replaceAll('-','/')}　{birth.unknown?'時刻不明':birth.time}</span><b><SlidersHorizontal size={15}/> 出生条件を変える</b></summary>
      <form key={birth.date+birth.place+birth.time+birth.example} onSubmit={submit}>
        <label>生年月日<input required type="date" name="date" min="1952-01-01" max={today()<'2027-12-31'?today():'2027-12-31'} defaultValue={birth.date}/></label>
        <label>出生地<select name="place" defaultValue={birth.place}>{birthPlaces.map(p=><option key={p.name}>{p.name}</option>)}</select></label>
        <label>出生時刻<input required disabled={unknown} type="time" name="time" defaultValue={birth.time}/></label>
        <label className="check"><input type="checkbox" checked={unknown} onChange={e=>setUnknown(e.target.checked)}/>時刻不明</label>
        <button type="submit">この条件で見る</button>
      </form>
      <p>日本時間・1952年以降。初期座標は{initialCoords}です。その他の都道府県選択には県庁所在地等の代表座標を使います。入力内容は端末内で計算し、保存しません。</p>
      <div className="samples">{samples.map((s,i)=>{
        const example='ABC'[i];
        return <button key={example} onClick={()=>calculate({...s,example})}>例{example} {s.place}</button>;
      })}</div>
    </details>
    {error?<p role="alert">{error} <button onClick={()=>location.reload()}>再読み込み</button></p>:result?<>
      {birth.unknown && <p className="notice">時刻不明のため、出生地の一日を通して確定した角度だけを採用。ネイタルハウスは除外し、{result.solar==null?'太陽星座も変わるためハウス補正は使いません。':'太陽星座のハウスだけを使います。'}</p>}
      <Result data={result} birth={birth}/>
    </>:<p role="status">天体暦と共通配点表を照合し、波を計算しています…</p>}
    <footer>V1の仮配点による試作です。将来の収入額を示すものではありません。</footer>
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
