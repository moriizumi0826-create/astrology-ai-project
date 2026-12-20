import publicData from "./monthly-public.json" with { type:"json" };
import { publicPeriod } from "./money-period.mjs";
import { validDay } from "./money-navigation.mjs";
import { reloadMessage } from "./money-outlook.mjs";

export function calendarDays(year, index, rows = []) {
  const prefix = year+"-"+String(index+1).padStart(2,"0")+"-";
  const lookup = new Map(rows.map(r => [r.date?.slice(0,10),r]));
  return Array.from({length:new Date(Date.UTC(year,index+1,0)).getUTCDate()}, (_,j) => {
    const date = prefix+String(j+1).padStart(2,"0");
    return lookup.get(date) ?? {date,scores:{},axes:[null,null,null,null],overall:null,reasons:[]};
  });
}

export function alignMoney(data, date) {
  const year = Number(date.slice(0,4)), month = Number(date.slice(5,7));
  const prefix = date.slice(0,7);
  const end = new Date(Date.UTC(year,month,1)).toISOString().slice(0,10);
  const days = data?.rows;
  if (data.view !== "monthly" || data.start !== prefix+"-01" || data.endExclusive !== end ||
      !Array.isArray(days) || new Set(days.map(r=>r.date)).size !== days.length ||
      days.some(r=>!validDay(r.date) || !r.date.startsWith(prefix+"-") || r.axes?.length !== 4)) {
    throw new Error(reloadMessage);
  }
  return calendarDays(year,month-1,days);
}

export function monthPeaks(rows) {
  return Array.from({length:5},(_,i)=>{
    const at = r => i===4 ? r.overall : r.axes[i];
    const values = rows.map(at).filter(Number.isFinite);
    const value = Math.max(...values);
    const dates = values.length>=2 && value>50 && value>Math.min(...values)
      ? rows.filter(r=>at(r)===value).map(r=>r.date) : [];
    return {dates,value:dates.length ? value : null};
  });
}

// Fixed, anonymous example A. Use the requested calendar only for navigation.
// Never shift the requested date, including a leap day absent from the example.
export function exampleMonth(year,index) {
  const source = publicPeriod("monthly","2027-"+String(index+1).padStart(2,"0")+"-01");
  const rows = source.rows.map(r=>{
    const dayIndex = (Date.parse(r.date)-Date.UTC(2027,0,1))/86400000;
    const [general,work,love,money,total,keys] = publicData.days[dayIndex];
    return {...r,date:year+r.date.slice(4),scores:{general,work,love,money,total},
      reasons:keys.map(list=>list.map(id=>publicData.reasons[id]))};
  });
  return calendarDays(year,index,rows);
}

export function strongestAxes(row) {
  const values = row?.axes || [];
  const maximum = Math.max(...values.filter(Number.isFinite));
  return values.flatMap((value,i)=>Number.isFinite(value) && value===maximum ? [i] : []);
}

// Each gap ends both the spline and its area fill.
export function segments(values,x,y) {
  const paths=[];
  let part;
  values.forEach((v,j)=>{
    if (!Number.isFinite(v)) { part=null; return; }
    if (!part) {
      part={start:x(j),end:x(j),path:"M"+x(j)+" "+y(v)};
      paths.push(part);
    } else {
      const mid = (x(j-1)+x(j))/2;
      part.path+=" C"+mid+" "+y(values[j-1])+" "+mid+" "+y(v)+" "+x(j)+" "+y(v);
      part.end=x(j);
    }
  });
  return paths;
}
