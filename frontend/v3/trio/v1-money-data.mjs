export const forces = ['稼ぎ力','恵まれ度','運用力','キープ力'];
export const names = ['太陽','月','水星','金星','火星','木星','土星','天王星','海王星','冥王星'];
export const masterHash = 'd94b6f40289b29936dae4e3dd2e2efd00d1ae385fa99978fc52df93ff8bfd801';
const skyHash = '002ee9252b0b105e2628c79353071c6f744aedf96d25381f30e0cca765e5b2bb';

// The approved table contains no quoted fields. Reject a changed format or blank value.
export function parseWeights(text) {
  const [header,...lines] = text.trim().split(/\r?\n/).map(line => line.split(','));
  const rows = new Map();
  for (const cells of lines) {
    const key = cells[0] + cells[1];
    if (cells.length !== header.length || rows.has(key)) throw Error('共通配点表の形式が違います。');
    rows.set(key, Object.fromEntries(header.map((name,i) => [name,cells[i]])));
  }
  function num(row,key) {
    if (!row?.[key]?.trim() || !Number.isFinite(+row[key])) throw Error('共通配点表に不足があります。');
    return +row[key];
  }
  const planets = names.map(name => {
    const r = rows.get('天体'+name);
    return {
      points:forces.flatMap(f => [num(r,f+'_追い風'),num(r,f+'_逆風')]),
      rates:['単独','2天体合','3天体以上合'].map(s => num(r,'現行'+s+'倍率_pct')/100),
      full:num(r,'現行合_最大補正以内_deg'), end:num(r,'現行合_判定上限_deg'),
    };
  });
  const houses = Array.from({length:12},(_,i)=>forces.map(f=>num(rows.get('ハウス'+(i+1)),f+'_追い風')));
  const angles = [0,60,90,120,180].map(angle => {
    const r = rows.get('アスペクト'+angle);
    const aspect = {angle, factor:[num(r,'追い風係数'),num(r,'逆風係数')]};
    if (angle >= 90) Object.assign(aspect,{
      orb:num(r,'長周期天体間_上限_deg'), scale:num(r,'長周期天体間_表示倍率'),
      relevance:num(r,'生涯金運_長周期天体間_関連度係数'),
      cap:num(r,'生涯金運_長周期天体間_日別各力の追加量上限'),
    });
    return aspect;
  });
  const slow = angles.filter(a => a.cap != null);
  if (new Set(slow.map(a=>a.cap)).size !== 1) throw Error('日別の追加量上限が一致しません。');
  return {planets,houses,angles,slow,cap:slow[0].cap};
}

async function checked(path,expected,label) {
  try {
    const response = await fetch(path,{cache:'no-cache',credentials:'omit',redirect:'error'});
    if (!response.ok) throw Error();
    const bytes = await response.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if (Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('') !== expected) throw Error();
    return bytes;
  } catch {
    throw Error(label+'を取得・照合できません。計算を停止しました。');
  }
}

export async function loadData() {
  const [csv,sky] = await Promise.all([
    checked('./trio-data/weights.csv',masterHash,'共通配点表'),
    checked('./trio-data/money-sky.bin',skyHash,'天体暦'),
  ]);
  return { weights:parseWeights(new TextDecoder().decode(csv)), sky:new Float64Array(sky) };
}
