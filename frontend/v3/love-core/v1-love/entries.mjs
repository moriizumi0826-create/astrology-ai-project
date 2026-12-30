import {planets} from './weights.mjs'

// One ledger per wave and day. The direct score is already clipped.
// Natal contacts have their own effective (post-cap) net amounts.
export function entries(direct,row,k){
  const events=direct.events.filter(e=>e.k===k)
  const raw=events.reduce((s,e)=>s+e.points,0)
  const scale=50/Math.max(50,Math.abs(raw))
  const out=[]
  const put=(label,value,i,j,angle,transit,birthHouse,natal=false)=>{
    if(value)out.push({label,value,i,j,angle,transit,birthHouse,natal})
  }
  for(const e of events){
    if(e.angle!=null){
      put('運行'+planets[e.i]+e.u+'室 × '+planets[e.j]+e.v+'室 '+e.angle+'°'+
        (e.aligned?'（両室一致）':'（ソーラー）'),e.points*scale,e.i,e.j,e.angle)
    }else{
      const stay=(h,source,value)=>put(planets[e.i]+'の滞在（'+source+h+'室）',value*scale,e.i,null,null)
      if(e.mode==='both'){
        stay(e.s,'ソーラー',e.left.points)
        stay(e.n,'ネイタル',e.right.points)
      }else if(e.mode==='same')stay(e.s,'両方式',e.points)
      else if(e.mode==='natal'||e.mode==='once'&&e.right.points>e.left.points)stay(e.n,'ネイタル',e.points)
      else stay(e.s??e.u,'ソーラー',e.points)
    }
  }
  for(const e of row.events??row.pool){
    const label='運行'+planets[e.i]+' × '+(e.j===10?'DSC':'出生'+planets[e.j])+' '+e.a+'°'
    put(label,e.net,e.i,e.j,e.a,e.ph,e.nh,e.j!==10)
  }
  const rate=row.cost?Math.min(1,row.prior/row.cost):1
  for(const e of row.penalties??[]){
    const side={S:'ソーラー',N:'ネイタル',両方:'両方式'}[e.side]
    put('注意　'+e.name+(side?'（'+side+'）':''),-e.amount*rate)
  }
  return out
}
