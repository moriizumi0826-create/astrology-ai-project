export const names=['出会い','ときめき','関係の進展','絆の深まり']
export const planets='太陽 月 水星 金星 火星 木星 土星 天王星 海王星 冥王星'.split(' ')
export async function weights(bytes){
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
 if(digest!=='d94b6f40289b29936dae4e3dd2e2efd00d1ae385fa99978fc52df93ff8bfd801')throw Error('共通配点表が一致しません')
 const [keys,...lines]=new TextDecoder().decode(bytes).trim().split(/\r?\n/).map(l=>l.split(','))
 const rows=lines.map(line=>Object.fromEntries(keys.map((k,i)=>[k,line[i]])))
 const get=t=>rows.filter(r=>r.種別===t)
 const sides=['追い風','逆風']
 const fields=r=>names.map(n=>sides.map(s=>+r[n+'_'+s]))
 return {bodies:planets.map(p=>{
 const r=get('天体').find(r=>r.対象===p)
 return {name:p,theme:r['解釈・用途'],points:fields(r),single:+r.現行単独倍率_pct,pair:+r.現行2天体合倍率_pct,triple:+r.現行3天体以上合倍率_pct,full:+r.現行合_最大補正以内_deg,end:+r.現行合_判定上限_deg}
 }),houses:get('ハウス').map(fields),angles:get('アスペクト').map(r=>({angle:+r.対象,k:sides.map(s=>+r[s+'係数'])}))}
}
