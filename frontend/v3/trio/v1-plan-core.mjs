import {placidus,natalHouse,solarHouse} from "./v1-houses.mjs"
import {loveRelevance} from "./v1-love/relevance.mjs"
export const hash = "D94B6F40289B29936DAE4E3DD2E2EFD00D1AE385FA99978FC52DF93FF8BFD801"
export const axes = ["学び","挑戦","協力","定着"]
// Keep the CSV keys and the first seven calculation IDs stable.
export const legacyKeys = ["独立","学び直し","共同事業"]
const fields = [...axes,"関係の進展","絆の深まり"]
const pairs = {
  結婚:["関係の進展","絆の深まり"],仕事復帰:["挑戦","定着"],
  転職:["学び","挑戦"],事業拡大:["挑戦","協力"],
  資格取得:["学び","定着"],留学:["学び","挑戦"],
  引っ越し:["協力","定着"],移住:["挑戦","定着"]
}
export const goals = ["独立","学業に専念","共同事業",...Object.keys(pairs)]
export const categories = [
  {name:"学び",ids:[1,7,8]},
  {name:"暮らし",ids:[9,10]},
  {name:"恋愛・家族",ids:[3]},
  {name:"仕事",ids:[5,4,0]},
  {name:"事業",ids:[2,6]}
]
export const names = "太陽 月 水星 金星 火星 木星 土星 天王星 海王星 冥王星".split(" ")
const sides = ["追い風","逆風"]
const seq = n => Array.from({length:n},(_,i)=>i)
const mod = a => (a%360+360)%360
const delta = a => mod(a+180)-180
const dist = (a,b)=>Math.abs(delta(a-b))
const day = 86400000
const start = Date.UTC(1952,0,1)

function check(ok,msg="データが不足しています。計算を中止しました。"){
  if(!ok) throw Error(msg)
}

export async function weights(bytes){
  const digest = await globalThis.crypto.subtle.digest("SHA-256",bytes)
  check(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("").toUpperCase()===hash,
    "共通配点表が正本と一致しません。")
  const [header,...rows] = new TextDecoder("utf-8",{fatal:true}).decode(bytes).trim().split(/\r?\n/)
  const keys=header.split(",")
  const table=new Map()
  for(const row of rows){
    const cells=row.split(",")
    const id=cells[0]+cells[1]
    check(cells.length===keys.length && !table.has(id))
    table.set(id,Object.fromEntries(keys.map((k,i)=>[k,cells[i]])))
  }
  function num(r,k){
    check(r?.[k]?.trim() && Number.isFinite(+r[k]))
    return +r[k]
  }
  const values=r=>fields.map(a=>sides.map(s=>num(r,a+"_"+s)))
  const planets=names.map(n=>{
    const r=table.get("天体"+n)
    return {v:values(r),text:r["解釈・用途"],
      mult:["単独","2天体合","3天体以上合"].map(k=>num(r,"現行"+k+"倍率_pct")/100),
      lo:num(r,"現行合_最大補正以内_deg"),hi:num(r,"現行合_判定上限_deg")}
  })
  const houses=seq(12).map(i=>values(table.get("ハウス"+(i+1))))
  const angles=[0,60,90,120,180].map(a=>({a,c:sides.map(s=>num(table.get("アスペクト"+a),s+"係数"))}))
  const wishes=legacyKeys.map(g=>axes.map(a=>sides.map(s=>num(table.get("望み"+g),a+"_"+s))))
  const groups=wishes.map(()=>[0,1,2,3])
  for(const [name,pair] of Object.entries(pairs)){
    groups.push(pair.map(a=>fields.indexOf(a)))
    // Both signs use the same proportions. CSV points remain untouched.
    const first=name==="留学"?60:name==="移住"?40:50
    wishes.push([first,100-first].map(weight=>sides.map(()=>weight)))
  }
  for(const w of wishes) for(const s of [0,1]) check(w.reduce((sum,p)=>sum+p[s],0)===100)
  return {planets,houses,angles,wishes,groups,labels:groups.map(g=>g.map(i=>fields[i]))}
}

// 360度をまたぐ動きは始点からの連続した変位として扱う。
export function curve(x,u,y,v){
  const d=delta(y-x), a=u+v-2*d, b=3*d-2*u-v
  const at=t=>x+t*(u+t*(b+t*a))
  const disc=b*b-3*a*u
  const roots=a===0 ? (b===0?[]:[-u/(2*b)]) :
    disc<0?[]:[(-b+Math.sqrt(disc))/(3*a),(-b-Math.sqrt(disc))/(3*a)]
  return {at,values:[0,1,...roots.filter(t=>t>0&&t<1)].map(at)}
}

// A half-day step rotates the sidereal angle by just over 180°. Adjacent
// Float32 knots can have very different precision. Interpolate on the daily
// grid of the more precise endpoint, unwrapping one turn per day.
function birthCusps(sky,j,t,lat,lon){
  const right=sky[j+22]<sky[j]
  const center=right?j+22:j
  const u=right?(t+1)/2:t/2
  const first=right?center-44:center
  if(first<44||first+88>=sky.length){
    return placidus(sky[j]+mod(sky[j+22]-sky[j])*t+lon,sky[j+1]*(1-t)+sky[j+23]*t,lat)
  }
  function interpolate(k){
    const x=sky[first+k]
    const at=i=>delta(sky[first+k+i*44]-x)
    const a=at(-1),c=at(1),d=at(2)
    return x+u*((c-a)+u*(2*a+4*c-d+u*(d-a-3*c)))/2
  }
  return placidus(interpolate(0)+360*u+lon,interpolate(1),lat)
}

export function birth(sky,date,time,lat,lon){
  check(sky.length===((Date.UTC(2037,0,1)-start)/day*2+1)*22)
  const stamp=Date.parse(date+"T00:00:00Z")
  check(stamp>=start && stamp<Date.UTC(2027,0,1) && new Date(stamp).toISOString().slice(0,10)===date)
  const known=time!==""
  check(!known || (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&lat>=20&&lat<=46&&lon>=122&&lon<=154))
  const h=known?Number(time.slice(0,2))+Number(time.slice(3))/60:0
  const k=(stamp-start)/day*44, j=k+(h>=12?22:0), t=h%12/12
  const ranges=seq(10).map(i=>{
    const part=z=>curve(sky[z],sky[z+1],sky[z+22],sky[z+23])
    const z=j+2+2*i
    const first=part(z)
    if(known) return [mod(first.at(t)),0]
    const list=[...first.values,...part(z+22).values].map(x=>delta(x-sky[z]))
    const l=Math.min(...list),r=Math.max(...list)
    return [mod(sky[z]+(l+r)/2),(r-l)/2+0.01]
  })
  check(ranges.flat().every(Number.isFinite))
  const [sun,width]=ranges[0]
  const solar=Math.floor((sun-width)/30)===Math.floor((sun+width)/30)?Math.floor(sun/30):null
  const cusps=known?birthCusps(sky,j,t,lat,lon):null
  return {ranges,solar,cusps}
}

export function multiplier(p,pos,i){
  const [base,two,three]=p.mult
  let best=base
  const apply=(d,m)=>{
    best=Math.max(best,base+(m-base)*Math.max(0,Math.min(1,(p.hi-d)/(p.hi-p.lo))))
  }
  for(let j=0;j<10;j++) if(j!==i){
    const d=dist(pos[i],pos[j])
    if(d>=p.hi) continue
    apply(d,two)
    for(let k=j+1;k<10;k++) if(k!==i)
      apply(Math.max(d,dist(pos[i],pos[k]),dist(pos[j],pos[k])),three)
  }
  return best
}

export function combine(v,w){
  check(v.length===w.length && v.length>0 && v.every(p=>p.length===2 && p.every(Number.isFinite)))
  const [plus,minus]=[0,1].map(s=>v.reduce((sum,p,i)=>sum+p[s]*w[i][s]/100,0))
  check(Number.isFinite(plus+minus))
  return {plus,minus,score:Math.min(100,Math.max(0,50+(plus-minus)/2))}
}

export function periods(sky,db,natal,goal,end){
  check(Number.isInteger(end)&&end>=1&&end<=120)
  const rows=[]
  for(let m=0;m<end;m+=3){
    const from=Date.UTC(2027,m,1), to=Date.UTC(2027,Math.min(m+3,end),1)
    rows.push({...interval(sky,db,natal,from,to,[goal])[0],q:m/3})
  }
  return rows
}

export const lastDay = Date.UTC(2122,0,1)
const extraStart = Date.UTC(2037,0,1)
export const extraSize = (lastDay-extraStart)/day*10

// Half-open JST calendar dates, represented as UTC day numbers. Share each
// transit scan across wishes, keeping independent leading events and weights.
export function interval(sky,db,natal,from,to,ids,extra,observe,onAspect){
  check(from>=start && from<to && to<=lastDay)
  const relevance=loveRelevance(natal)
  const P=db.planets
  const totals=fields.map(()=>[0,0])
  const tracks=ids.map(id=>({group:db.groups[id],w:db.wishes[id],hit:null,ret:null}))
  let days=0,skipped=0
  const values=new Float64Array(fields.length*2)
  for(let date=from;date<to;date+=day){
    const future=date>=extraStart
    const off=future?(date-extraStart)/day*10:(date-start)/day*44+24
    const pos=seq(10).map(i=>future?extra?.[off+i]:sky[off+i*2])
    check(pos.every(z=>Number.isFinite(z)&&z>=0&&z<=360))
    observe?.(pos)
    let count=0
    for(let i=0;i<10;i++){
      const m=multiplier(P[i],pos,i)
      const transitHouse=natalHouse(pos[i],natal.cusps)
      const houses=[solarHouse(pos[i],natal.solar),transitHouse]
        .filter(h=>h!=null).map(h=>h-1)
      for(let j=0;j<10;j++){
        const [x,width]=natal.ranges[j]
        const d=dist(pos[i],x)
        const angle=db.angles.find(o=>Math.abs(d-o.a)<2+width)
        if(!angle) continue
        const err=Math.abs(d-angle.a)+width
        if(err>=2){skipped++;continue}
        count++
        for(let a=0;a<fields.length;a++){
          const weight=a<axes.length?1:relevance(fields[a],j,transitHouse)
          for(let s=0;s<2;s++){
            const rel=houses.reduce((sum,b)=>sum+db.houses[b][a][s],0)
            const val=P[i].v[a][s]*(0.6+0.08*Math.max(...P[j].v[a]))*
              angle.c[s]*(1-err/2)*(1+0.125*rel)*5*m*weight
            totals[a][s]+=val
            values[a*2+s]=val
          }
        }
        onAspect?.(i,j,angle.a,values,pos[i])
        for(const track of tracks){
          const {group,w,hit,ret}=track
          let power=0
          for(let a=0;a<group.length;a++) for(let s=0;s<2;s++)
            power+=values[group[a]*2+s]*w[a][s]/100
          if(power>0 && (!hit||power>hit.power)) track.hit={power,date,i,j,angle:angle.a,houses}
          if(i===j&&(i===5||i===6)&&angle.a===0&&power>0&&(!ret||err<ret.err)) track.ret={err,date,i}
        }
      }
    }
    if(count) days++
  }
  const l=new Date(from),r=new Date(to-day)
  const full=l.getUTCDate()===1 && new Date(to).getUTCDate()===1
  const label=full?l.getUTCFullYear()+"年"+(l.getUTCMonth()+1)+"〜"+(r.getUTCMonth()+1)+"月":
    l.getUTCFullYear()+"年"+(l.getUTCMonth()+1)+"/"+l.getUTCDate()+"〜"+(r.getUTCMonth()+1)+"/"+r.getUTCDate()
  return tracks.map(({group,w,hit,ret})=>{
    const common={from,to,label,days,skipped}
    if(!days||!hit) return {...common,score:null}
    const v=group.map(i=>totals[i].map(x=>x/days))
    const why=new Date(hit.date).toISOString().slice(5,10)+" の"+names[hit.i]+
      "と出生時の"+names[hit.j]+"が"+hit.angle+"°付近。"+P[hit.i].text+"。"
    return {...common,v,hit,why,ret:ret?names[ret.i]+"の回帰候補":"",...combine(v,w)}
  })
}

export function pick(rows){
  const chosen=[]
  for(let stage=3;stage>=0;stage--){
    const options=rows.filter((r,i)=>{
      if(r.score===null||Math.floor(i*4/rows.length)!==stage) return false
      const near=[rows[i-1],rows[i+1]].filter(x=>x?.score!=null)
      const peak=near.length&&near.every(x=>x.score<=r.score)&&near.some(x=>x.score<r.score)
      return (peak||r.ret)&&chosen.every(c=>c.q-i>=Math.max(2,Math.floor(rows.length/8))&&
        !(c.hit.i===r.hit.i&&c.hit.j===r.hit.j&&c.hit.angle===r.hit.angle&&c.q-i<=6))
    })
    options.sort((a,b)=>Number(!!b.ret)-Number(!!a.ret)||b.score-a.score||a.q-b.q)
    if(options.length) chosen.unshift({...options[0],stage})
  }
  return chosen
}
