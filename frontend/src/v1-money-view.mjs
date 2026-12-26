// Ages are actual ages at the beginning of each calendar period.
export const lifetime=90;
export const spanYears=10;
const limit=lifetime-spanYears;

export function nearest(rows,age) {
  const i=rows.findIndex(r=>r.age>=age);
  if (i<0) return rows.length-1;
  return i && age-rows[i-1].age < rows[i].age-age ? i-1 : i;
}

export function centered(rows,index) {
  return {index,start:Math.max(0,Math.min(limit,rows[index].age-spanYears/2))};
}

export function current(rows,day) {
  const index=rows.findIndex(r=>r.end>day);
  return centered(rows,index<0?rows.length-1:index);
}

export function bounds(rows,start) {
  if (start===null) return [0,rows.length];
  const first=rows.findIndex(r=>r.age>=start);
  const after=rows.findIndex(r=>r.age>start+spanYears);
  return [first,after<0?rows.length:after];
}

export function move(rows,view,index) {
  if (index<0 || index>=rows.length) return view;
  const {start}=view;
  if (start===null || (rows[index].age>=start && rows[index].age<=start+spanYears))
    return {...view,index};
  return centered(rows,index);
}

// Follow the last explicit selection without jumping on the first drag.
// Ease the cursor to either end within the last five years of travel.
export function pan(rows,anchor,start) {
  const half=spanYears/2;
  const offset=rows[anchor.index].age-anchor.start;
  const shift=start-anchor.start;
  const travel=Math.min(1,Math.abs(shift)/spanYears);
  // Return to the middle gradually after tapping a point near an edge.
  const cursor=offset+(half-offset)*travel;
  const target=shift<0 ? start+cursor*Math.min(1,start/Math.min(half,anchor.start))
    : shift>0 ? start+spanYears-(spanYears-cursor)*Math.min(1,(limit-start)/Math.min(half,limit-anchor.start))
    : start+offset;
  const index=nearest(rows,target);
  // A first quarter can be just one day. Keep its successor visible even
  // when one physical pixel of scrolling crosses its start date.
  const age=rows[index].age;
  return {index,start:Math.min(age,Math.max(start,age-spanYears))};
}
