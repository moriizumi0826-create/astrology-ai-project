import {openSolar} from '../v1-solar/screen.jsx'
import {birthPlace,birthPlaces,initialBirth,initialCoords,initialPrefecture,isInitial} from '../v1-profile.mjs'
import React from 'react'
import {createRoot} from 'react-dom/client'
import {WaveLegend} from './legend.jsx'
import {waveColors as colors,withTotal,waveSegments,visibleWaves,showAll,emptyHint} from './waves.mjs'
import {weights,names} from './weights.mjs'
import {dateForecast} from './date-only.mjs'
import {dateReading} from './date-reading.mjs'
import {birth,forecast} from './model.mjs'
const el=id=>document.getElementById(id)
el('open-sun').onclick=()=>openSolar('love')
const legend=createRoot(el('legend'))
const shown=showAll()
const meaning=['新しい人と知り合いたい','誰かに心をひかれる','気になる人を誘ってみたい','信頼をじっくり育てたい']
const now=new Date(),initial=Math.min(2040,Math.max(2027,now.getFullYear()))
let data,w,b,months,dateOnly,month=0,axis=0
for(const p of birthPlaces)el('place').add(new Option(p.name,p.name))
el('coords').textContent=initialCoords
const sample={date:'1992-04-18',time:'08:00',place:'東京都'}
function fill(profile){
 for(const key of ['date','time','place'])el(key).value=profile[key]
 el('unknown').checked=el('time').disabled=false
}
fill(initialBirth)
for(let y=2026;y<=2040;y++)el('year').add(new Option(y+'年',y,false,y===initial))
el('date').max=now.toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'})
el('unknown').onchange=()=>el('time').disabled=el('unknown').checked
function calculate({date,time,place:name}){
 const place=birthPlace(name)
 b=birth(data,date,time,place)
 const initialInput=isInitial({date,time,place:name})
 const example=date===sample.date&&time===sample.time&&name===sample.place
 const label=initialInput?'初期値':example?'架空例':'入力した条件'
 el('who').textContent=label+' ｜ '+date+' '+(time||'時刻不明')+' '+(initialInput?initialPrefecture:name)
 dateOnly=!time
 el('timed-method').hidden=dateOnly
 el('date-method').hidden=!dateOnly
 el('scope').textContent=time?'ネイタルはプラシーダス、ソーラーは太陽星座基準。':
   b.sun===null?'出生当日に太陽星座が切り替わる可能性があるため、計算できません。出生時刻が分かる場合は入力してください。':
   '出生当日を通して確定する角度と、太陽星座を基準にした室を使います。出生図の月は除きます。'
 el('edit').open=false
 el('result').hidden=false
 update()
}
function update(){
 months=dateOnly?dateForecast(data,b,+el('year').value):forecast(data,w,b,+el('year').value)
 draw()
}
const fmt=n=>n.toFixed(1)
function toggle(i){
 shown[i]=!shown[i]
 const previous=axis
 if(!shown[axis])axis=shown.indexOf(true)
 draw(previous===axis)
}
function draw(keepDetails=false){
 const current=months[month]
 const values=months.map(row=>withTotal(row.map(o=>o?.score)))
 legend.render(React.createElement(WaveLegend,{
   scores:values[month],shown,focus:axis,toggle,choose:i=>{axis=i;draw()}
 }))
 const scores=values.flat().filter(Number.isFinite)
 const min=Math.floor(Math.min(40,...scores)/10)*10,max=Math.ceil(Math.max(60,...scores)/10)*10
 const x=i=>36+48*i,y=s=>18+222*(max-s)/(max-min)
 let chart=''
 for(let s=min;s<=max;s+=10)chart+=`<path d="M30 ${y(s)}H580" stroke="#ffffff20"/><text x="0" y="${y(s)+5}" fill="#b2bdd4">${s}</text>`
 const lines=visibleWaves(shown,axis)
 if(lines.length)chart+=`<path d="M${x(month)} 8V247" stroke="white" stroke-dasharray="4 5"/>`
 for(const i of lines){
   const width=(i===4?5:2)+(i===axis?2:0)
   chart+=`<g data-wave="${i}">`
   for(const run of waveSegments(values,i)){
     const path=run.map(([j,v])=>x(j)+' '+y(v)).join('L')
     chart+=`<path d="M${path}" stroke="${colors[i]}" stroke-width="${width}" fill="none" stroke-linejoin="round"/>`
     for(const [j,v] of run)chart+=`<circle cx="${x(j)}" cy="${y(v)}" r="${j===month?6:3}" fill="${colors[i]}"/>`
   }
   chart+='</g>'
 }
 el('plot').innerHTML=`<svg viewBox="0 0 600 255" role="img" aria-label="1月から12月の恋愛運">${chart}</svg>`+
   (lines.length?'':`<div class="wave-empty" role="status"><span>${emptyHint}</span></div>`)
 el('months').innerHTML=months.map((_,i)=>`<button aria-pressed="${month===i}" aria-label="${i+1}月">${i+1}</button>`).join('')
 if(keepDetails)return
 const why=el('why')
 why.hidden=axis<0
 if(axis<0){why.replaceChildren();return}
 if(dateOnly&&b.sun===null){why.textContent='太陽星座が確定しないため、点数は表示できません。';return}
 if(axis===4){
   const total=values[month][4]
   why.innerHTML=`<p class="over">${month+1}月　 /　 総合運</p>
    <h2>${total===null?'—':fmt(total)+'点'}</h2>
    <p>${total===null?'4つの波に欠測があるため、総合運は表示できません。':'出会い・ときめき・関係の進展・絆の深まりの平均です。非表示の波も含みます。'}</p>`
   return
 }
 const a=current[axis]
 if(!a){el('why').textContent=(month+1)+'月は確定できる角がなく欠測です。';return}
 const peak=months.reduce((best,m,i)=>(m[axis]?.score??-1)>(months[best][axis]?.score??-1)?i:best,month)
 if(dateOnly){why.innerHTML=dateReading(a,axis,month+1,peak+1);return}
 const e=a.events[0]
 el('why').innerHTML=`<p class="over">${month+1}月　 /　 ${names[axis]}　・　年間の山 ${peak+1}月</p>
 <h2>${meaning[axis]}</h2>
 <strong>追い風 ＋${fmt(a.plus)}　 逆風 −${fmt(a.minus)}</strong>
 <p>この月に最も差が出たのは、${month+1}月${e.day}日の${e.row.name}と出生時の${e.natal.name}の${e.angle}°。${e.row.theme}傾向に注目します。</p>
 <details><summary>計算の内訳（${a.days}日採用・${a.excluded}日除外）</summary>
 <p>日別の寄与が大きい順。運行天体のハウスはソーラー／ネイタルの順、— は対象外。</p>
 ${a.events.map(t=>`<p>${t.day}日　${t.row.name} × 出生${t.natal.name} ${t.angle}°　＋${fmt(t.p)} ／ −${fmt(t.n)}<br>誤差 ${t.err.toFixed(2)}°　合の倍率 ${Math.round(t.mult*100)}%　テーマ倍率 ${t.weight}倍　ハウス ${t.homes.map(h=>h===null?'—':h+1).join('／')}</p>`).join('')}</details>`
}
el('months').onclick=e=>{
 const i=[...el('months').children].indexOf(e.target.closest('button'))
 if(i<0)return
 month=i
 draw()
 el('months').children[i].focus({preventScroll:true})
}
el('plot').onclick=e=>{
 const r=el('plot').getBoundingClientRect()
 month=Math.min(11,Math.max(0,Math.round(((e.clientX-r.left)*600/r.width-36)/48)))
 draw()
}
el('year').onchange=update
el('reset').onclick=()=>{axis=shown.indexOf(true);month=0;el('year').value=initial;fill(sample);calculate(sample);el('result').scrollIntoView()}
document.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 calculate({date:el('date').value,time:el('unknown').checked?'':el('time').value,place:el('place').value})
}
async function asset(path){
 const r=await fetch(path)
 if(!r.ok)throw Error(path)
 return r.arrayBuffer()
}
async function init(){
 try{
 w=await weights(await asset('./v1-shared/weights.csv'))
 data=new Float32Array(await asset('./v1-love.bin'))
 if(data.length!==1560432||!data.every(Number.isFinite))throw Error('天体位置')
 calculate(initialBirth)
 el('go').disabled=false
 el('status').hidden=true
 }catch{el('status').textContent='共通配点表または天体位置を取得・確認できません。再読み込みしてください。'}
}
init()
