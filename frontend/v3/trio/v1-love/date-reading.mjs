import {planets,names} from './weights.mjs'
import {waveReadings} from '../v1-solar/love-story.mjs'

const signed=value=>{
  if(Math.abs(value)<1e-10)return '±0'
  return (value>0?'＋':'−')+(Math.abs(value)<.005?'0.01未満':Math.abs(value).toFixed(2))
}
const together=text=>'<span style="white-space:nowrap">'+text+'</span>'
const placement=e=>'運行'+planets[e.i]+e.h+'室 × 出生'+planets[e.j]+(e.u?e.u+'室':'（室未確定）')+' '+e.a+'°'
const overlap=['完全重複','同じペア・角度・室で半分','角度違い','相手違い','滞在のみ','重複なし','相手の室が異なるか未確定']
function evidence(e,pool){
  const support=pool.find(p=>e.proof.includes(p.num))
  const reason=support?'裏付けは'+placement(support):e.tag
  const factors=[reason,'関連度'+e.rate+'%',e.factor>1?'1.25倍':'',e.rank>0?overlap[e.category]:'',
    e.rank>0?together(e.reason):'',Math.abs(e.net-e.add)>1e-10?'日別上限で調整':''].filter(Boolean)
  const error=Number(e.err.toFixed(3))===e.ref?e.ref+'°未満':e.err.toFixed(3)+'°'
  return '<p><strong>'+e.day+'日　'+placement(e)+'　'+together(signed(e.net))+'</strong><br>'+
    e.brief+'。誤差 '+error+together('（許容 '+e.ref+'°）')+'<br>'+factors.join('・')+'</p>'
}

const themes={
  人の輪:'人との接点が増え、交友の輪が広がりやすいときです',
  会話:'ひと言のやりとりから、新しい縁が生まれそうです',
  好み:'どんなところに心が動くのか、ふと気づく瞬間がありそうです',
  引力:'気になる人にもっと近づきたい気持ちが高まりそうです',
  調整:'二人でどう過ごしたいか、具体的に話しやすいときです',
  実行:'会いたい気持ちを、具体的な誘いや行動に移しやすいときです',
  対話:'思いを言葉にすることで、二人の理解が深まりそうです',
  分担:'お互いにどこまで任せ合えるか、見えてきそうです',
  安心:'気負わずに過ごせる時間が、二人の安心感につながりそうです'
}
function interpretation(events){
  const positive=events.find(e=>e.net>0),negative=events.find(e=>e.net<0)
  const sentences=[positive,negative].filter(Boolean).sort((a,b)=>a.day-b.day).map(e=>{
    if(e.net<0)return e.day+'日は、'+(e.h===4?'家庭':'仕事')+'の用事が二人で会う予定と重なりやすいときです。'
    return e.day+'日は、'+themes[e.group]+'。'
  })
  return sentences.join('')||'この月は出生天体による点数の変化はありません。'
}

export function dateReading(row,axis,month,peak){
  const {base,days,direct,score}=row
  const solar=waveReadings(direct)[axis]
  const events=days.flatMap(d=>d.pool).filter(e=>Math.abs(e.net)>=1e-10)
    .sort((a,b)=>Math.abs(b.net)-Math.abs(a.net)||a.day-b.day||a.num-b.num)
  const skipped=days.flatMap(d=>d.pool).filter(e=>!e.overlap||e.overlap===.5&&!e.rank)
  const details=events.map(e=>evidence(e,days[e.day-1].pool)).join('')
  const excluded=skipped.map(e=>'<p>'+e.day+'日　'+placement(e)+(e.overlap?
    ' は同じペア・角度・室で半分にした後、'+(e.reason==='裏付けが採用外'?'裏付けが残らず':'順位や働きの重複により')+'加点なし。':
    ' は太陽星座の加点と完全に重なるため除外。')+'</p>').join('')
  return '<p class="over">'+month+'月　 /　 '+names[axis]+'　・　年間の山 '+peak+'月</p>'+
    '<h2>'+score.toFixed(2)+'点</h2>'+
    '<strong>'+together('太陽星座 '+base.toFixed(2)+'点')+'　'+together('出生天体の影響 '+signed(score-base))+'</strong>'+
    '<p>'+interpretation(events)+(events.length?'':solar.text)+'</p>'+
    '<details><summary>計算の内訳（'+days.length+'日平均）</summary>'+
    '<strong>太陽星座の流れ</strong>'+(events.length?'<p>'+solar.text+'</p>':'')+
    (solar.proof.length?'<p>主な配置と太陽星座の月平均への影響<br>'+solar.proof.join('<br>')+'</p>':'')+
    '<strong>出生天体による変化</strong>'+
    (details?'<p>各日の点数への影響が大きい順です。室は太陽星座が基準です。</p>'+details:'<p>点数に影響した配置はありません。</p>')+
    excluded+'</details>'
}
