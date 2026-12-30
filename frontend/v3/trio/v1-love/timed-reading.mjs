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

// The score uses one record per body and wave. For the prose, only
// independent full effects are split back into their respective houses.
function readingDay(day){
  const events=day.events.flatMap(e=>e.mode==='both'?[e.left,e.right]:[e])
  return {...day,events}
}

export function timedReading(row,axis){
  const {days,direct}=row
  const events=days.flatMap(d=>d.events).filter(e=>Math.abs(e.net)>1e-10)
    .sort((a,b)=>Math.abs(b.net)-Math.abs(a.net)||a.day-b.day||a.num-b.num)
  const highlights=[events.find(e=>e.net>0),events.find(e=>e.net<0)].filter(Boolean)
    .sort((a,b)=>a.day-b.day).map(e=>e.day+'日は、'+(e.net>0?effect[e.group]:
      (e.h===4?'家庭':'仕事')+'の用事と、二人で会う予定が重なりやすい日です。'))
  if(highlights.length)return highlights.join('')
  const flow=waveReadings(direct.map(readingDay))[axis]
  if(!flow.main&&!flow.risk&&days.some(day=>day.penalties?.length)){
    return 'この月は、追い風よりも気がかりな点が目立ちます。'
  }
  return flow.text
}
