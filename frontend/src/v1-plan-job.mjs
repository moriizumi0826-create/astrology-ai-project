import {birth,lastDay} from "./v1-plan-core.mjs"
import {day} from "./v1-plan-range.mjs"
import {versions} from "./v1-plan-job-version.mjs"

const start=Date.UTC(1952,0,1),cut=Date.UTC(2037,0,1)
const mod=x=>(x%360+360)%360
const rad=Math.PI/180

// Match Python round (including exact midpoint ties to even).
const even=x=>x-Math.floor(x)===.5?2*Math.round(x/2):Math.round(x)
const cents=x=>Number.isInteger(x*8)?even(x*100)/100:Number(x.toFixed(2))

export async function workSource({sky,extra},buffer){
  const hashes=await Promise.all([sky,extra,buffer].map(async data=>{
    const bytes=await crypto.subtle.digest("SHA-256",data)
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("")
  }))
  if(hashes.some((h,i)=>h!==versions[i]))throw Error("仕事運の暦が一致しません。")
  const length=new DataView(buffer).getUint32(0,true)
  const rules=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)))
  const motion=new Uint8Array(buffer,4+length)
  if(motion.length!==(lastDay-start)/day*27)throw Error("補足暦の期間が不足しています。")
  function positions(t){
    if(t<start||t>=lastDay||t%day!==0)throw Error("補足暦の範囲外です。")
    const n=(t-start)/day
    return rules.order.map((i,k)=>{
      const j=n*27+3*k
      const packed=motion[j]|motion[j+1]<<8|motion[j+2]<<24>>8
      const noon=t<cut?sky[n*44+24+2*i]:extra[(t-cut)/day*10+i]
      const x=(even(noon*1e6)+(packed>>1)+360000000)%360000000/1e6
      return {i,x,retro:packed&1}
    })
  }
  return {...rules,positions,sky}
}

// Placidus: trisect the semi-diurnal or semi-nocturnal arc, solving for
// declination at each cusp. V1 accepts Japanese latitudes only.
function cusps(sky,profile){
  const [h,m]=profile.time.split(":").map(Number)
  const j=(Date.parse(profile.date)-start)/day*44+(h>=12?22:0)
  const f=(h%12+m/60)/12
  const theta=(sky[j]+mod(sky[j+22]-sky[j])*f+Number(profile.lon))*rad
  const eps=(sky[j+1]*(1-f)+sky[j+23]*f)*rad
  const out=[]
  for(let i=0;i<6;i++){
    let ra=theta+i*30*rad,lon
    for(let n=0;n<24;n++){
      lon=Math.atan2(Math.sin(ra),Math.cos(ra)*Math.cos(eps))
      const dec=Math.asin(Math.sin(eps)*Math.sin(lon))
      const ad=Math.asin(Math.tan(profile.lat*rad)*Math.tan(dec))
      ra=theta+i*30*rad+Math.min(i,6-i)*ad/3
    }
    out[(i+9)%12]=mod(lon/rad)
    out[i+3]=mod(lon/rad+180)
  }
  if(!out.every(Number.isFinite))throw Error("出生図を計算できません。")
  return out
}
function house(x,edges){
  const index=edges.findIndex((a,i)=>{
    const b=edges[(i+1)%12]
    return a<=b?a<=x&&x<b:a<=x||x<b
  })
  return index<0?12:index+1
}
export function workChart(sky,profile){
  const {date,time,unknown,lat,lon}=profile
  const positions=birth(sky,date,unknown?"12:00":time,unknown?35:+lat,unknown?139:+lon).ranges
  const edges=unknown?null:cusps(sky,profile)
  const points=positions.map(([x],j)=>({j,x:cents(x),h:edges?house(x,edges):1}))
  if(edges)for(const h of [1,10])points.push({j:points.length,x:cents(edges[h-1]),h})
  return {points,edges:edges?.map(cents),sun:Math.floor(points[0].x/30)%12}
}

export function workDay(source,chart,t,current=source.positions(t),prev=t===start?current:source.positions(t-day)){
  const {terms,angles,cap}=source
  let activation=0,caution=0
  function count(key,orb=0){
    const list=terms[key]
    if(!list)return
    for(const row of list){
      const [limit,a,b,c,d,e]=row
      if(limit&&orb>limit)continue
      const exact=limit?1-orb/limit:1
      if(row.length===6){
        const score=exact*a*b*c
        activation+=Math.max(0,score)*d
        caution+=Math.max(0,-score)*e
      }else{
        activation+=exact*a*c
        caution+=exact*b*d
      }
    }
  }
  function aspect(p,x,j,h){
    const diff=Math.abs(p.x-x)%360
    const separation=Math.min(diff,360-diff)
    for(const [angle,max] of angles){
      const orb=Math.abs(separation-angle)
      if(orb<=max){
        const key=h?`n/${p.i}/${j}/${angle}/${p.retro}/${h}`:`t/${p.i}/${j}/${angle}/${p.retro}`
        count(key,cents(orb))
        break
      }
    }
  }
  const jan1=new Date(t).getUTCMonth()===0&&new Date(t).getUTCDate()===1
  current.forEach((p,k)=>{
    const {i,x,retro}=p,old=prev[k]
    if(chart.edges){
      const h=house(x,chart.edges)
      count(`natal/${i}/${h}/${Number(h!==house(old.x,chart.edges))}`)
    }
    const sign=Math.floor(x/30)
    count(`solar/${i}/${(sign-chart.sun+12)%12+1}/${Number(sign!==Math.floor(old.x/30))}`)
    if(retro)count("retrograde/"+i)
    if(!jan1&&retro!==old.retro)count((retro?"station/":"direct/")+i)
    for(const point of chart.points)aspect(p,point.x,point.j,point.h)
  })
  for(const p of current)for(const q of current)if(p!==q)aspect(p,q.x,q.i)
  activation=cents(activation)
  caution=cents(caution)
  const score=even(Math.max(-cap,Math.min(cap,activation-caution))/cap*100)
  return {score,activation,caution}
}

export function workBoundary(mark,n){
  const dt=new Date(mark),y=dt.getUTCFullYear(),m=dt.getUTCMonth()+3*n
  return Math.min(Date.UTC(y,m,dt.getUTCDate()),Date.UTC(y,m+1,0))
}

function median(values){
  const sorted=[...values].sort((a,b)=>a-b)
  const i=Math.floor(sorted.length/2)
  return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2
}

export function workTrend(values){
  if(values.length!==8||!values.every(Number.isFinite))throw Error("仕事運の欠測")
  const early=values.slice(0,4),late=values.slice(4)
  const change=median(late)-median(early)
  const diffs=late.map((x,i)=>x-early[i])
  if(change>=3&&diffs.filter(x=>x>=3).length>=3)return "up"
  if(change<=-3&&diffs.filter(x=>x<=-3).length>=3)return "down"
  return diffs.filter(x=>Math.abs(x)<3).length>=3?"flat":"mixed"
}

export function workOutlook(source,profile,mark){
  const end=workBoundary(mark,8)
  if(end>lastDay||mark<start)return null
  const chart=workChart(source.sky,profile)
  const quarters=[]
  let prev=source.positions(Math.max(start,mark-day))
  for(let n=0;n<8;n++){
    const daily=[],until=workBoundary(mark,n+1)
    for(let t=workBoundary(mark,n);t<until;t+=day){
      const current=source.positions(t)
      daily.push(workDay(source,chart,t,current,prev).score)
      prev=current
    }
    quarters.push(median(daily))
  }
  return {quarters,trend:workTrend(quarters)}
}

// The opening follows the goal's own calendar quarter. Only the second
// sentence follows the shared two-year outlook from the target date.
const readings={
  共同事業:{
    positive:"予定日ごろは、役割を分けて仕事を始めるのに追い風が吹きそうです。",
    neutral:"予定日ごろは、共同での仕事が穏やかに動き出しそうです。",
    negative:"予定日ごろは、分担した仕事がかみ合うまでに時間がかかりそうです。",
    up:"1年目よりも2年目に、一緒に取り組める仕事の幅が広がりやすい傾向です。",
    down:"2年目は、1年目に比べて分担した仕事の進みが鈍りやすい時期です。",
    flat:"1年目と2年目で、共同で進められる仕事の範囲に大きな差はなさそうです。",
    mixed:"分担した仕事の進み具合は、1年目と2年目のどちらが順調か、時期によって異なりそうです。"
  },
  事業拡大:{
    positive:"予定日ごろは、新しい分野に事業を広げるのに追い風が吹きそうです。",
    neutral:"予定日ごろは、事業を広げる動きが穏やかな時期です。",
    negative:"予定日ごろは、新たな事業展開に逆風を感じやすい時期です。",
    up:"1年目に比べ、2年目は新たな取り組みが次の展開につながりやすくなりそうです。",
    down:"2年目は、1年目よりも事業を広げる勢いが弱まりやすい傾向です。",
    flat:"新しい分野に事業を広げるペースは、1年目と2年目で同程度になりそうです。",
    mixed:"2年目は、前年と比べて事業の広がり方に時期ごとのばらつきがありそうです。"
  },
  転職:{
    positive:"予定日ごろは転職に追い風が吹きそうです。",
    neutral:"予定日ごろの転職をめぐる流れは穏やかです。",
    negative:"予定日ごろは転職に逆風を感じやすい時期です。",
    up:"1年目に比べ、2年目は仕事運が上向く傾向です。",
    down:"1年目に比べ、2年目は仕事運が下がる傾向です。",
    flat:"1年目から2年目にかけて、仕事運はおおむね横ばいです。",
    mixed:"2年目の仕事運は、前年の同じ時期との差にばらつきがあります。"
  },
  独立:{
    positive:"予定日ごろは、自分の看板で仕事を始めるのに追い風が吹きそうです。",
    neutral:"予定日ごろは、自分で仕事を始めるまでの流れが穏やかです。",
    negative:"予定日ごろは、自分の名前で仕事を始める際に逆風を感じやすい時期です。",
    up:"1年目よりも2年目に、自分の仕事の幅が広がりやすくなりそうです。",
    down:"2年目は、1年目に比べて仕事の広がりが鈍りやすい時期です。",
    flat:"1年目から2年目にかけて、仕事が広がるペースに大きな差はなさそうです。",
    mixed:"2年目は、仕事の広がり方に前年と比べて時期ごとの違いが出そうです。"
  },
  仕事復帰:{
    positive:"予定日ごろは、仕事の勘を取り戻すのに追い風が吹きそうです。",
    neutral:"予定日ごろは、働く日々に戻る流れが穏やかです。",
    negative:"予定日ごろは、仕事のリズムを取り戻すまでに時間がかかりそうです。",
    up:"1年目よりも2年目に、自分のペースで仕事を進めやすくなりそうです。",
    down:"2年目は、1年目よりも自分のペースで仕事を進めにくい傾向です。",
    flat:"1年目と2年目では、自分のペースでの働きやすさに大きな差はなさそうです。",
    mixed:"2年目は、前年と比べて自分のペースで働きやすいかどうかが時期によって変わりそうです。"
  }
}
export const hasJobReading=name=>Object.hasOwn(readings,name)

export function jobText(score,trend,name="転職",headwind=false){
  if(!hasJobReading(name))return ""
  if(!Number.isFinite(score)||!["up","down","flat","mixed"].includes(trend))return name+"後の傾向を判定できません。"
  const wind=score>=52?"positive":score<=48||headwind?"negative":"neutral"
  return readings[name][wind]+readings[name][trend]
}
