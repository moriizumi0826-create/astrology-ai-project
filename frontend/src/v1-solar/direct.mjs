// A sign's solar houses are fixed, so a zodiac crossing ends a stay.
// Look on both sides of the selected year, stopping at the actual noon samples.
export function stays(sky,origin){
  // A trailing sample for interpolation is not a forecast day.
  const last=Math.min(Math.floor(sky.length/48)-1,(Date.UTC(2040,11,31)-origin)/86400000)
  const cache=[]
  const iso=d=>new Date(origin+d*86400000).toISOString().slice(0,10)
  return (d,i,sign)=>{
    const prior=cache[i]
    if(prior&&prior.from<=d&&d<=prior.to)return prior
    const at=n=>Math.floor(sky[n*48+36+i]/30)%12
    let from=d,to=d
    while(from>0&&at(from-1)===sign)from--
    while(to<last&&at(to+1)===sign)to++
    return cache[i]={from,to,start:iso(from),end:iso(to),open:to===last,long:to-from+1>=90}
  }
}

// Keep each planet's share, including opposing contributions to a net of zero.
export function correctDay(events){
  for(const [axis,houses,k] of [[0,[1],6],[2,[1,3],4]]){
    const group=events.filter(e=>houses.includes(e.house))
    const divisor=1+Math.abs(group.reduce((n,e)=>n+e.v[axis],0))/k
    for(const e of group)e.v[axis]/=divisor
  }
}

export function thirds(days){
  return [days.slice(0,10),days.slice(10,20),days.slice(20)]
}

function balance(p,n,together,days,percent){
  const small=Math.min(p,n)
  return small>=days&&100*small>=percent*(p+n)&&3*together>=days
}

// The ordinary test counts each planet once even on days with many pairs.
// Supplemental pairs count only the intersection of their dates in one house.
export function bondSignals(days){
  let p=0,n=0
  const dates=[],pairs=new Map()
  for(const day of days){
    const plus=day.filter(e=>e.v[3]>0),minus=day.filter(e=>e.v[3]<0)
    const pos=plus.filter(e=>!e.stay.long),neg=minus.filter(e=>!e.stay.long)
    for(const e of pos)p+=e.v[3]
    for(const e of neg)n-=e.v[3]
    if(pos.length&&neg.length)dates.push(day[0].date)
    for(const a of plus)for(const b of minus){
      if(a.house!==b.house||(a.stay.long&&b.stay.long))continue
      const key=[a.house,a.i,b.i].join("/")
      if(!pairs.has(key))pairs.set(key,{house:a.house,a,b,p:0,n:0,dates:[]})
      const pair=pairs.get(key)
      pair.p+=a.v[3]
      pair.n-=b.v[3]
      pair.dates.push(a.date)
    }
  }
  const same=[...pairs.values()].filter(t=>balance(t.p,t.n,t.dates.length,days.length,40))
  return {ordinary:balance(p,n,dates.length,days.length,30),dates,p,n,same}
}
