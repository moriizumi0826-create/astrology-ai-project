import {openSolar} from '../v1-solar/screen.jsx'
import {birthPlace,birthPlaces,initialBirth,initialCoords,initialPrefecture,isInitial} from '../v1-profile.mjs'
import {weights,names} from './weights.mjs'
import {birth,forecast} from './model.mjs'
const el=id=>document.getElementById(id)
el('open-sun').onclick=()=>openSolar('love')
const colors=['#78e3cf','#ffa3ba','#f6cb76','#b4acff']
const meaning=['新しい人と知り合いたい','誰かに心をひかれる','気になる人を誘ってみたい','信頼をじっくり育てたい']
const now=new Date(),initial=Math.min(2040,Math.max(2027,now.getFullYear()))
let data,w,b,months,month=0,axis=0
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
 el('scope').textContent=time?'ネイタルはプラシーダス、ソーラーは太陽星座基準。':'出生当日を通して確定する角のみ。ネイタルハウスと不確かな角は除外。'+(b.sun===null?'太陽星座も切り替わるためハウス補正なし。':'太陽基準のハウスのみ使用。')
 el('edit').open=false
 el('result').hidden=false
 update()
}
function update(){
 months=forecast(data,w,b,+el('year').value)
 draw()
}
const fmt=n=>n.toFixed(1)
function draw(){
 const current=months[month]
 el('legend').innerHTML=names.map((n,i)=>`<button style="--c:${colors[i]}" aria-pressed="${axis===i}">${n} <b>${current[i]?fmt(current[i].score):'—'}</b></button>`).join('')
 const scores=months.flat().filter(Boolean).map(o=>o.score)
 const min=Math.floor(Math.min(40,...scores)/10)*10,max=Math.ceil(Math.max(60,...scores)/10)*10
 const x=i=>36+48*i,y=s=>18+222*(max-s)/(max-min)
 let chart=''
 for(let s=min;s<=max;s+=10)chart+=`<path d="M30 ${y(s)}H580" stroke="#ffffff20"/><text x="0" y="${y(s)+5}" fill="#b2bdd4">${s}</text>`
 chart+=`<path d="M${x(month)} 8V247" stroke="white" stroke-dasharray="4 5"/>`
 for(const i of [0,1,2,3].filter(i=>i!==axis).concat(axis)){
 let path='',move=true
 months.forEach((m,j)=>{
 if(!m[i]){move=true;return}
 path+=(move?'M':'L')+x(j)+' '+y(m[i].score)
 move=false
 chart+=`<circle cx="${x(j)}" cy="${y(m[i].score)}" r="${j===month?6:3}" fill="${colors[i]}"/>`
 })
 chart+=`<path d="${path}" stroke="${colors[i]}" stroke-width="${axis===i?4:2}" fill="none"/>`
 }
 el('plot').innerHTML=`<svg viewBox="0 0 600 255" role="img" aria-label="1月から12月までの4つの波">${chart}</svg>`
 el('months').innerHTML=months.map((_,i)=>`<button aria-pressed="${month===i}" aria-label="${i+1}月">${i+1}</button>`).join('')
 const a=current[axis]
 if(!a){el('why').textContent=(month+1)+'月は確定できる角がなく欠測です。';return}
 const peak=months.reduce((best,m,i)=>(m[axis]?.score??-1)>(months[best][axis]?.score??-1)?i:best,month)
 const e=a.events[0]
 el('why').innerHTML=`<p class="over">${month+1}月　 /　 ${names[axis]}　・　年間の山 ${peak+1}月</p>
 <h2>${meaning[axis]}</h2>
 <strong>追い風 ＋${fmt(a.plus)}　 逆風 −${fmt(a.minus)}</strong>
 <p>この月に最も差が出たのは、${month+1}月${e.day}日の${e.row.name}と出生時の${e.natal.name}の${e.angle}°。${e.row.theme}傾向に注目します。</p>
 <details><summary>計算の内訳（${a.days}日採用・${a.excluded}日除外）</summary>
 <p>日別の寄与が大きい順。運行天体のハウスはソーラー／ネイタルの順、— は対象外。</p>
 ${a.events.map(t=>`<p>${t.day}日　${t.row.name} × 出生${t.natal.name} ${t.angle}°　＋${fmt(t.p)} ／ −${fmt(t.n)}<br>誤差 ${t.err.toFixed(2)}°　合の倍率 ${Math.round(t.mult*100)}%　テーマ倍率 ${t.weight}倍　ハウス ${t.homes.map(h=>h===null?'—':h+1).join('／')}</p>`).join('')}</details>`
}
for(const id of ['months','legend'])el(id).onclick=e=>{
 const i=[...el(id).children].indexOf(e.target.closest('button'))
 if(i<0)return
 if(id==='months')month=i
 else axis=i
 draw()
 el(id).children[i].focus({preventScroll:true})
}
el('plot').onclick=e=>{
 const r=el('plot').getBoundingClientRect()
 month=Math.min(11,Math.max(0,Math.round(((e.clientX-r.left)*600/r.width-36)/48)))
 draw()
}
el('year').onchange=update
el('reset').onclick=()=>{axis=month=0;el('year').value=initial;fill(sample);calculate(sample);el('result').scrollIntoView()}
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
