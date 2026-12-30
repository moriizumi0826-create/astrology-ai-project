import {loveSky,loveYears,lastYear} from './calendar.mjs'
import {openSolar} from '../v1-solar/screen.jsx'
import {birthPlace,birthPlaces,initialBirth,initialCoords,initialPrefecture,isInitial} from '../v1-profile.mjs'
import React from 'react'
import {dailyView} from './daily.mjs'
import {PeriodSwitch,DayPlot} from './daily.jsx'
import {createPortal} from 'react-dom'
import {createRoot} from 'react-dom/client'
import {WaveLegend} from './legend.jsx'
import {waveColors as colors,withTotal,waveSegments,visibleWaves,showAll,emptyHint} from './waves.mjs'
import {weights} from './weights.mjs'
import {dateForecast} from './date-only.mjs'
import {dateReading} from './date-reading.mjs'
import {timedForecast,timeCharts} from './timed.mjs'
import {timedReading} from './timed-reading.mjs'
import {birth} from './model.mjs'
const el=id=>document.getElementById(id)
el('open-sun').onclick=()=>openSolar('love')
const legend=createRoot(el('legend'))
const shown=showAll()
let daily=false,preferred=1
const now=new Date(),initial=Math.min(lastYear,Math.max(2027,now.getFullYear()))
let data,charts,b,months,dateOnly,month=0,axis=0
for(const p of birthPlaces)el('place').add(new Option(p.name,p.name))
el('coords').textContent=initialCoords
const sample={date:'1992-04-18',time:'08:00',place:'東京都'}
function fill(profile){
 for(const key of ['date','time','place'])el(key).value=profile[key]
 el('unknown').checked=el('time').disabled=false
}
fill(initialBirth)
for(const y of loveYears)el('year').add(new Option(y+'年',y,false,y===initial))
el('date').max=now.toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'})
el('unknown').onchange=()=>el('time').disabled=el('unknown').checked
function calculate({date,time,place:name}){
 const place=birthPlace(name)
 const initialInput=isInitial({date,time,place:name})
 charts=time?timeCharts(data,{date,time,...place},initialInput):null
 b=charts?charts[0]:birth(data,date,time,place)
 const example=date===sample.date&&time===sample.time&&name===sample.place
 const label=initialInput?'初期値':example?'架空例':'入力した条件'
 el('who').textContent=label+' ｜ '+date+' '+(time||'時刻不明')+' '+(initialInput?initialPrefecture:name)
 dateOnly=!time
 el('timed-method').hidden=dateOnly
 el('date-method').hidden=!dateOnly
 const end=initialInput?new Date(Date.parse(date+'T'+time+'Z')+(charts.length-1)*1000).toISOString().slice(11,16):''
 el('scope').textContent=time?(initialInput?'初期設定の時刻幅 '+time+'〜'+end+'。':'')+'ネイタルはプラシーダス、ソーラーは太陽星座基準。':
   b.sun===null?'出生当日に太陽星座が切り替わる可能性があるため、計算できません。出生時刻が分かる場合は入力してください。':
   '出生当日を通して確定する角度と、太陽星座を基準にした室を使います。出生図の月は除きます。'
 el('edit').open=false
 el('result').hidden=false
 update()
}
function update(){
 months=dateOnly?dateForecast(data,b,+el('year').value):timedForecast(data,charts,+el('year').value)
 draw()
}
const fmt=n=>n.toFixed(1)
function toggle(i){
 shown[i]=!shown[i]
 const previous=axis
 if(!shown[axis])axis=shown.indexOf(true)
 draw(previous===axis)
}
function annualPlot(values){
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
}
function setDaily(on){
 daily=on
 draw(true)
}
function selectDay(day){
 preferred=day
 draw(true)
}
function draw(keepDetails=false){
 const current=months[month]
 const values=months.map(row=>withTotal(row.map(o=>o?.score)))
 const year=+el('year').value
 const view=daily?dailyView(year,month,preferred,current):null
 legend.render(React.createElement(React.Fragment,null,
   createPortal(React.createElement(PeriodSwitch,{view,year,month,change:setDaily}),el('period')),
   React.createElement(WaveLegend,{
     scores:view?.scores??values[month],daily,shown,focus:axis,toggle,choose:i=>{axis=i;draw()}
   }),
   view&&createPortal(React.createElement(DayPlot,{view,select:selectDay,focus:axis,shown}),el('daily'))
 ))
 el('hint').textContent=daily?'チェックで線の表示、項目名で月間の解説を切り替えます。':'チェックで線の表示、項目名で解説を切り替えます。'
 el('plot').hidden=daily
 if(view)el('plot').replaceChildren()
 else annualPlot(values)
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
 why.innerHTML=timedReading(a,axis,month+1,peak+1)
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
 await weights(await asset('./v1-shared/weights.csv'))
 data=await loveSky(...await Promise.all([asset('./v1-love.bin'),asset('./v1-plan/noon.bin')]))
 calculate(initialBirth)
 el('go').disabled=false
 el('status').hidden=true
 }catch{el('status').textContent='共通配点表または天体位置を取得・確認できません。再読み込みしてください。'}
}
init()
