import preview from "./money-preview.json" with { type: "json" };

export function publicPeriod(view, date) {
  const annual = view === "annual";
  const rows = (annual ? preview.months : preview.days)
    .filter(r => annual || (view === "monthly" ? r[0].slice(0,7) === date.slice(0,7) : r[0] === date))
    .map(([day,a,b,c,d,overall,representatives,count]) =>
      ({date:day,axes:[a,b,c,d],overall,representatives,count,valid:count}));
  const money_peaks = [0,1,2,3,4].map(i => {
    const values = rows.map(r => i === 4 ? r.overall : r.axes[i]);
    const value = Math.max(...values);
    const dates = value > 50 && Math.min(...values) < value ?
      rows.filter((_,j) => values[j] === value).map(r => r.date) : [];
    return {dates,value};
  });
  return {first_year:2027,last_year:2027,rows,money_peaks,money_status:"ok"};
}

export function range(rows, zoom) {
  // Boolean values are also used by saved history entries from the two-scale UI.
  if (zoom === false) return [0,100,25];
  const values = rows.flatMap(r => r.axes).filter(Number.isFinite);
  const standard = zoom === "standard";
  const low = Math.min(standard ? 30 : 45, ...values);
  const high = Math.max(standard ? 70 : 55, ...values);
  const step = standard || Math.ceil(high/5)*5-Math.floor(low/5)*5 > 40 ? 10 : 5;
  return [Math.floor(low/step)*step, Math.ceil(high/step)*step, step];
}

export const strongest = row => row?.overall == null ? [] :
  [0,1,2,3].filter(i => row.axes[i] === Math.max(...row.axes));

export function graphPath(rows, i, x, y) {
  return rows.map((row,j) => Number.isFinite(row.axes[i])
    ? (Number.isFinite(rows[j-1]?.axes[i]) ? "L" : "M") + x(j) + " " + y(row.axes[i]) : "").join(" ");
}
