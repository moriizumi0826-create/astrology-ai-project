export const firstYear=1952,lastYear=2121,day=86400000
export const loveYears=Array.from({length:lastYear-firstYear+1},(_,i)=>i+firstYear)
const origin=Date.UTC(firstYear,0,1),end=Date.UTC(lastYear+1,0,1)
const extraStart=Date.UTC(2037,0,1),cut=Date.UTC(2041,0,1)
const supplements=new WeakMap()

// Two context days on each side for the three-day rules. Same as prepare.py:
// swe.calc_ut(swe.julday(y,m,d,3),p,swe.FLG_MOSEPH), p=0..9, float32.
const edge=new Map([
  [origin-2*day,new Float32Array([277.6022710786,300.8859232189,256.6168050951,235.6579287839,199.6913294836,5.757877449,194.395683523,102.137892825,201.5409940092,141.2436362932])],
  [origin-day,new Float32Array([278.6218987559,315.8705003863,257.0754692076,236.8436927777,200.2082410858,5.8574516195,194.4397762654,102.0947586215,201.5545890454,141.2273322355])],
  [end,new Float32Array([280.386113367,192.9539362144,284.6018013448,286.2562030927,293.0091411037,151.0861518149,104.9738685347,113.9004843495,214.9703545509,53.5325431531])],
  [end+day,new Float32Array([281.4051826394,204.8627404047,283.2889671152,287.5137146761,293.786379485,151.0371230478,104.8916066809,113.8585298757,214.989576671,53.5206179667])]
])

export function checkMonth(year,m){
  if(!Number.isInteger(year)||year<firstYear||year>lastYear||!Number.isInteger(m)||m<0||m>11)
    throw RangeError('対象年月が範囲外です')
}

async function verify(data,hash){
  const digest=await crypto.subtle.digest('SHA-256',data)
  if(Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')!==hash)
    throw Error('天体位置を確認できません。')
}

export async function loveSky(bytes,extra){
  await verify(bytes,'5c85a91f78820b37e7421fa93ead88a857b7742a6b7fd9ec60ee393ee7b36ca1')
  const sky=new Float32Array(bytes)
  if(extra){
    await verify(extra,'8d9589359f20357434e141ec94cd47f6b8bbf8d2ca79f56ab2dc9ac4978e0968')
    supplements.set(sky,new Float32Array(extra.buffer??extra,extra.byteOffset??0,extra.byteLength/4))
  }
  return sky
}

// Standalone old-calendar audits may only have the original 1952–2040 file.
export const contextEnd=sky=>supplements.has(sky)?end+2*day:cut
export function positionsAt(sky,t){
  if(edge.has(t))return edge.get(t)
  const future=t>=cut
  const source=future?supplements.get(sky):sky
  const i=future?(t-extraStart)/day*10:(t-origin)/day*48+36
  const pos=i>=0&&source?.subarray(i,i+10)
  if(pos?.length!==10||!pos.every(x=>x>=0&&x<=360))throw Error('正午の位置が不足しています。')
  return pos
}
