import test from 'node:test';
import assert from 'node:assert/strict';
import {bounds,current,centered,move,pan} from '../src/v1-money-view.mjs';
import {ageOn,anniversary,DAY} from '../src/v1-money-birth.mjs';

function quarters(date) {
  const born=Date.parse(date), end=anniversary(born,90), rows=[];
  for(let first=born;first<end;) {
    const d=new Date(first);
    const stop=Math.min(end,Date.UTC(d.getUTCFullYear(),Math.floor(d.getUTCMonth()/3)*3+3,1));
    rows.push({first,end:stop,age:ageOn(born,first)});
    first=stop;
  }
  return rows;
}

for (const date of ['1984-08-26','2000-02-29','1970-01-01','2000-03-31']) {
  test('全期間の境界と横移動 '+date,()=>{
    const rows=quarters(date);
    const last=rows.length-1;
    for (const [i,r] of rows.entries()) {
      const view=current(rows,r.first);
      assert.equal(view.index,i);
      assert.equal(current(rows,r.end-DAY).index,i);
      assert.equal(current(rows,r.end).index,Math.min(last,i+1));
      const [lo,hi]=bounds(rows,view.start);
      assert.ok(lo<=i&&i<hi&&hi-lo>=39&&hi-lo<=42);
      assert.ok(view.start>=0&&view.start<=80);
      assert.equal(move(rows,view,last).index,last);
      assert.equal(move(rows,view,0).index,0);
      assert.equal(pan(rows,view,view.start).index,i);
    }
    const anchor=centered(rows,Math.floor(last/2));
    const [first,after]=bounds(rows,anchor.start);
    const left=move(rows,anchor,first),right=move(rows,anchor,after-1);
    assert.ok(pan(rows,left,left.start-1).index<left.index);
    assert.ok(pan(rows,right,right.start+1).index>right.index);
    const indices=new Set();
    let prev=-1;
    for(let n=0;n<=8000;n++){
      const {start,index}=pan(rows,anchor,n/100);
      assert.ok(index>=prev);
      assert.ok(rows[index].age>=start && rows[index].age<=start+10);
      indices.add(index);
      prev=index;
    }
    assert.equal(indices.size,rows.length);
    assert.deepEqual(bounds(rows,null),[0,rows.length]);
    assert.equal(current(rows,rows[0].first-DAY).index,0);
    assert.equal(current(rows,rows.at(-1).end+DAY).index,last);
  });
}
