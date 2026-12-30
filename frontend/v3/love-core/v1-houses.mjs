const rad=Math.PI/180
const wrap=x=>x>=0&&x<360?x:(x%360+360)%360

// Local sidereal time, true obliquity and latitude, all in degrees.
// Placidus semi-arcs for the Japanese latitude range supported by V1.
export function placidus(sidereal,obliquity,latitude){
  if(![sidereal,obliquity,latitude].every(Number.isFinite))throw Error("出生条件を確認してください。")
  const theta=sidereal*rad,eps=obliquity*rad
  const out=[]
  for(let i=0;i<6;i++){
    let ra=theta+i*30*rad,lon
    for(let n=0;n<24;n++){
      lon=Math.atan2(Math.sin(ra),Math.cos(ra)*Math.cos(eps))
      const dec=Math.asin(Math.sin(eps)*Math.sin(lon))
      const ad=Math.asin(Math.tan(latitude*rad)*Math.tan(dec))
      ra=theta+i*30*rad+Math.min(i,6-i)*ad/3
    }
    out[(i+9)%12]=wrap(lon/rad)
    out[i+3]=wrap(lon/rad+180)
  }
  if(!out.every(Number.isFinite))throw Error("出生図を計算できません。")
  return out
}

// Both systems return 1..12 or null. Preserve exact equality at each cusp.
export function natalHouse(x,cusps){
  if(!Number.isFinite(x)||cusps?.length!==12)return null
  const longitude=wrap(x)
  for(let i=0;i<12;i++){
    const a=cusps[i],b=cusps[(i+1)%12]
    if(a<b ? a<=longitude&&longitude<b : a>b&&(longitude>=a||longitude<b))return i+1
  }
  return null
}

export function solarHouse(x,sun){
  return sun==null||!Number.isFinite(x)?null:1+(Math.floor(wrap(x)/30)-sun+12)%12
}
