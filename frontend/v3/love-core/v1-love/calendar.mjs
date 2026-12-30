// JST noon rows supplied by the authenticated forecast, with two context days.
export const day = 86400000
export function checkMonth(y,m) {
  if (!Number.isInteger(y)||y<1900||y>2027||!Number.isInteger(m)||m<0||m>11)
    throw RangeError('予報の対象年月を確認してください。')
}
export const contextEnd = data => data.start + data.sky.length * day
export function positionsAt(data,t) {
  const row = data.sky[(t-data.start)/day]
  if (row?.length!==10 || !row.every(Number.isFinite)) throw RangeError('正午の暦が不足しています。')
  return row
}
