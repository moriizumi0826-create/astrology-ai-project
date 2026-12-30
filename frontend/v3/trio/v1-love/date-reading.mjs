import {waveReadings} from '../v1-solar/love-story.mjs'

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
  return sentences.join('')
}

export function dateReading(row,axis){
  const {days,direct}=row
  const events=days.flatMap(d=>d.pool).filter(e=>Math.abs(e.net)>=1e-10)
    .sort((a,b)=>Math.abs(b.net)-Math.abs(a.net)||a.day-b.day||a.num-b.num)
  return interpretation(events)||waveReadings(direct)[axis].text
}
