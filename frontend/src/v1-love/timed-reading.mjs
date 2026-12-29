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
  const note=[e.topic||e.group,origin,anchor?'裏付けは'+place(anchor):'',
    e.factor>1?'1.25倍':'',e.overlap===.5?'太陽星座と重なり半分':'',
    e.rank===2?'2位で半分':''].filter(Boolean)
  return '<p><strong>'+e.day+'日　'+place(e)+'　'+together(sign(e.net))+'</strong><br>'+
    '運行天体 '+house(e.h)+'／'+house(e.ph)+body+'<br>'+note.join('・')+'</p>'
}

export function timedReading(row,axis,month,peak){
  const {days,score,base,direct}=row
  const solar=waveReadings(direct)[axis]
  const events=days.flatMap(d=>d.events).filter(e=>Math.abs(e.net)>1e-10)
    .sort((a,b)=>Math.abs(b.net)-Math.abs(a.net)||a.day-b.day||a.num-b.num)
  const highlights=[events.find(e=>e.net>0),events.find(e=>e.net<0)].filter(Boolean)
    .sort((a,b)=>a.day-b.day).map(e=>e.day+'日は、'+(e.net>0?effect[e.group]:
      (e.h===4?'家庭':'仕事')+'の用事と、二人で会う予定が重なりやすい日です。'))
  const held=days.flatMap((d,i)=>d.held?[i+1+'日']:[])
  return '<p class="over">'+month+'月　 /　 '+names[axis]+'　・　年間の山 '+peak+'月</p>'+
    '<h2>'+score.toFixed(2)+'点</h2><strong>'+together('太陽星座 '+base.toFixed(2)+'点')+
    '　'+together('出生条件による変化 '+sign(score-base))+'</strong>'+
    '<p>'+(highlights.join('')||solar.text)+'</p>'+
    '<details><summary>計算の内訳（'+days.length+'日平均）</summary>'+
    '<strong>出生条件による変化</strong>'+
    (events.length?'<p>日ごとの影響が大きい順です。室はソーラー／ネイタルの順です。</p>'+
      events.map(e=>evidence(e,days[e.day-1])).join(''):'<p>点数に影響した個人の配置はありません。</p>')+
    (held.length?'<p>'+held.join('・')+'は、時刻によって判定が変わる働きの追加を見送りました。</p>':'')+
    '<strong>太陽星座の流れ</strong>'+(events.length?'<p>'+solar.text+'</p>':'')+
    (solar.proof.length?'<p>主な配置と月平均への影響<br>'+solar.proof.join('<br>')+'</p>':'')+'</details>'
}
