import {planets,names} from './weights.mjs'
import {waveReadings} from '../v1-solar/love-story.mjs'

const effect={
  人の輪:'友人や仲間を通じて、新しい人と知り合う機会が広がりそうです。',
  会話:'何気ないやりとりが、知り合うきっかけになりそうです。',
  親しみ:'初対面でも、自然に打ち解けやすい日です。',
  好み:'ふとした仕草や言葉に、自分の好きなものを見つけやすい日です。',
  引力:'気になる人に、もう少し近づきたい思いが強まりそうです。',
  調整:'いつ会うか、どう過ごすかを具体的に話しやすい日です。',
  実行:'会いたい気持ちを、誘いや約束に移しやすい日です。',
  分担:'二人で分け合えることが見えてきそうです。',
  安心:'気負わずに過ごす時間が、安心感につながりそうです。',
  対話:'普段は言いにくいことも、言葉にしやすい日です。'
}
const sign=n=>Math.abs(n)<1e-10?'±0':(n>0?'＋':'−')+(Math.abs(n)<.005?'0.01未満':Math.abs(n).toFixed(2))
const place=e=>'運行'+planets[e.i]+' × '+(e.j===10?'DSC':'出生'+planets[e.j])+' '+e.a+'°'
const together=text=>'<span style="white-space:nowrap">'+text+'</span>'
const house=h=>h?together(h+'室'):'時刻で変動'

function evidence(e,day){
  const anchor=day.events.find(t=>t.num===e.anchor)
  const origin=e.kind==='axis'?'対人関係の軸':e.extra?(e.solar?'ソーラー':'ネイタル')+e.room+'室の働き':
    e.room?'ネイタル'+e.room+'室':e.j===1?'出生の月との角度':e.tag==='関連室で決定'?'ソーラー'+e.h+'室の働き':'出生天体との角度'
  const body=e.j===10?'':'、出生天体 '+house(e.u)+'／'+house(e.nh)
  const a=e.aspect
  const note=[e.topic||e.group,origin,anchor?'裏付けは'+place(anchor):'',
    e.factor>1?'1.25倍':'',e.overlap===.5?'太陽星座と重なり半分':'',
    e.rank===2?'元点は2位で半分':'',
    a?'元点 '+sign(a.original)+' × 基本 '+a.basic.toFixed(2)+' × 滞在 '+a.stay.toFixed(2)+
      ' × 角度 '+a.exact.toFixed(2)+'（上限前 '+sign(e.add)+'）':''].filter(Boolean)
  return '<p><strong>'+e.day+'日　'+place(e)+'　'+together(sign(e.net))+'</strong><br>'+
    '運行天体 '+house(e.h)+'／'+house(e.ph)+body+'<br>'+note.join('・')+'</p>'
}

// The score uses one record per body and wave. For the prose, only
// independent full effects are split back into their respective houses.
function readingDay(day){
  const events=day.events.flatMap(e=>e.mode==='both'?[e.left,e.right]:[e])
  return {...day,events}
}
const amount=v=>together((v<0?'−':'＋')+(Math.abs(v)<.000005?'0.00001未満':
  Math.abs(v).toFixed(5).replace(/(\.\d{2}\d*?)0+$/,'$1')))
function stayLabel(e){
  const label=(h,item)=>h?together(h+'室'+(item?item.entry?'入室':'継続':'（対象外）')):'保留'
  const mode={solar:'ソーラーのみ',natal:'ネイタルのみ',same:'同室で1.5倍',once:'高い方を1回',both:'両方を合算'}
  return planets[e.i]+'　'+label(e.s,e.left)+'／'+label(e.n,e.right)+'　'+together(mode[e.mode]+' '+amount(e.points))
}
function aspectLabel(e){
  return planets[e.i]+house(e.u)+' × '+planets[e.j]+house(e.v)+' '+e.angle+'°'+
    (e.aligned?'　'+together('両室一致で1.5倍 '+amount(e.points)):' '+amount(e.points))
}
function placements(direct,k){
  const runs=[],last=new Map()
  for(const day of direct)for(const e of day.events){
    if(e.k!==k)continue
    const text=e.mode?stayLabel(e):aspectLabel(e)
    const prev=last.get(text)
    if(prev?.end===day.date-1)prev.end=day.date
    else{
      const run={text,start:day.date,end:day.date}
      last.set(text,run)
      runs.push(run)
    }
  }
  return runs.map(({text,start,end})=>'<p>'+start+(start===end?'':'〜'+end)+'日　'+text+'</p>').join('')
}

const source={S:'ソーラー',N:'ネイタル',両方:'両室一致 1.5倍',共通:''}
function cautionDetails(days){
  const entries=days.map((d,i)=>{
    if(!d.penalties?.length)return ''
    const items=d.penalties.map(e=>
      '<li>'+e.name+' '+together(source[e.side])+' '+amount(-e.amount)+'</li>').join('')
    const change=amount(-d.cost)+(d.cost>d.prior?'（下限0点）':'')
    return '<section class="caution-day"><strong>'+(i+1)+'日　'+
      together(d.prior.toFixed(2)+' → '+d.score.toFixed(2)+'点')+'</strong><br>'+
      together('加点 '+Number(d.positive.toFixed(3)))+'　'+together('適用率 '+Number((d.rate*100).toFixed(2))+'%')+
      '　'+together(d.penalties.length+'件 '+change)+'<ul style="padding-left:1.3em">'+items+'</ul></section>'
  }).join('')
  if(!entries)return ''
  return '<strong>注意配置による減点</strong><p>日ごとの減点前と減点後です。並んだ配置はすべて合計します。</p>'+entries
}

export function timedReading(row,axis,month,peak){
  const {days,score,base,direct}=row
  const prior=row.prior??score
  const notes=cautionDetails(days)
  const caution=notes?'　'+together('注意配置 '+sign(score-prior)):''
  const flow=waveReadings(direct.map(readingDay))[axis]
  const details=placements(direct,axis)
  const events=days.flatMap(d=>d.events).filter(e=>Math.abs(e.net)>1e-10)
    .sort((a,b)=>Math.abs(b.net)-Math.abs(a.net)||a.day-b.day||a.num-b.num)
  const highlights=[events.find(e=>e.net>0),events.find(e=>e.net<0)].filter(Boolean)
    .sort((a,b)=>a.day-b.day).map(e=>e.day+'日は、'+(e.net>0?effect[e.group]:
      (e.h===4?'家庭':'仕事')+'の用事と、二人で会う予定が重なりやすい日です。'))
  const overview=highlights.join('')||flow.text
  const summary=notes&&!highlights.length&&!flow.main&&!flow.risk
    ?'この月は注意配置の影響が中心です。':overview
  const held=days.flatMap((d,i)=>d.held?[i+1+'日']:[])
  return '<p class="over">'+month+'月　 /　 '+names[axis]+'　・　年間の山 '+peak+'月</p>'+
    '<h2>'+score.toFixed(2)+'点</h2><strong>'+together('滞在と運行天体の角度 '+base.toFixed(2)+'点')+
    '　'+together('出生天体・DSCの影響 '+sign(prior-base))+caution+'</strong>'+
    '<p>'+summary+'</p>'+
    '<details><summary>計算の内訳（'+days.length+'日平均）</summary>'+
    notes+'<strong>出生天体・DSCの影響</strong>'+
    (events.length?'<p>日ごとの影響が大きい順です。室はソーラー／ネイタルの順です。</p>'+
      events.map(e=>evidence(e,days[e.day-1])).join(''):'<p>注意配置を除く出生天体・DSCの影響はありません。</p>')+
    (held.length?'<p>'+held.join('・')+'は、時刻によって判定が変わる働きの追加を見送りました。</p>':'')+
    '<strong>滞在と運行天体の角度</strong>'+(events.length&&details?'<p>'+flow.text+'</p>':'')+
    (details?'<p>滞在はソーラー／ネイタルの順。角度はソーラーの室を示します。各日の上限・下限を適用する前の点です。</p>'+details:'')+'</details>'
}
