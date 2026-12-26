import React, {useLayoutEffect, useMemo, useRef, useState} from 'react';
import {forces} from './v1-money-data.mjs';

import {bounds,lifetime,nearest,spanYears} from './v1-money-view.mjs';

export const colors=['#f2c66f','#6edcc8','#a9b5ff','#f79a99'];
const marks=['●','◆','▲','■'];

export function Marks({i}) {
  return <span aria-hidden="true" style={{color:colors[i]}}>{marks[i]}</span>;
}

function line(rows,i,x,y) {
  let path='', pen='M';
  rows.forEach((row,index)=>{
    const v=row.values[i];
    if (!v) {pen='M'; return;}
    path+=pen+x(index).toFixed(2)+' '+y(v.score-50).toFixed(2);
    pen='L';
  });
  return path;
}

export function Graph({periods,view,anchor,select,scroll,split,focus,caption}) {
  const box=useRef(null), gesture=useRef(null);
  const [width,setWidth]=useState(320);
  const zoom=view.start!==null;
  const min=view.start??0, years=zoom?spanYears:lifetime, max=min+years;
  const [first,after]=bounds(periods,view.start);
  const rows=periods.slice(first,after), index=view.index-first;
  const left=32, right=width-17, step=(right-left)/(years*4);
  const top=split?32:19, band=split?140:236, space=split?38:0;
  const height=top+(split?4:1)*(band+space)-space+30;
  const x=j=>left+(rows[j].age-min)*(right-left)/years;
  // A common vertical scale avoids re-scaling every time a peak enters the window.
  const span=useMemo(()=>{
    const values=periods.flatMap(r=>r.values).filter(Boolean);
    if (split) return Math.ceil(Math.max(50,...values.map(v=>Math.max(v.plus,v.minus)))/10)*10;
    return Math.min(50,Math.max(15,Math.ceil(Math.max(...values.map(v=>Math.abs(v.score-50)))/5)*5));
  },[periods,split]);
  const interval=zoom ? (width<580?2:1) : (width<580?15:10);
  const ticks=[];
  for(let n=Math.ceil(min/interval)*interval;n<=max;n+=interval) ticks.push(n);
  useLayoutEffect(()=>{
    const measure=()=>setWidth(box.current.clientWidth);
    measure();
    const monitor=new ResizeObserver(measure);
    monitor.observe(box.current);
    return ()=>monitor.disconnect();
  },[]);
  // Only write scrollLeft for deliberate jumps and resizes. During native
  // scrolling the browser owns the position, including touch momentum.
  const sync=useRef(0);
  useLayoutEffect(()=>{
    const el=box.current;
    const distance=el.scrollWidth-el.clientWidth;
    const target=min/(lifetime-spanYears)*distance;
    if (Math.abs(el.scrollLeft-target)>.51) el.scrollLeft=target;
    sync.current=el.scrollLeft;
  },[anchor,width]);
  function onScroll(e) {
    const el=e.currentTarget, range=el.scrollWidth-el.clientWidth;
    if (!zoom||!range||anchor.start===null||el.scrollLeft===sync.current) return;
    sync.current=el.scrollLeft;
    if (gesture.current) gesture.current.dragged=true;
    scroll(Math.max(0,Math.min(1,el.scrollLeft/range))*(lifetime-spanYears));
  }
  function choose(e) {
    const at=e.clientX-box.current.getBoundingClientRect().left;
    const age=min+(at-left)*years/(right-left);
    select(Math.min(after-1,Math.max(first,nearest(periods,age))));
  }
  function down(e) {
    if (!e.isPrimary||e.button!==0) return;
    const el=e.currentTarget;
    if (e.clientY-el.getBoundingClientRect().top>=el.clientHeight) return;
    gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,offset:el.scrollLeft,dragged:false};
    el.setPointerCapture(e.pointerId);
  }
  function drag(e) {
    const g=gesture.current;
    if (!g||g.id!==e.pointerId) return;
    const dx=e.clientX-g.x;
    if (Math.hypot(dx,e.clientY-g.y)>6) g.dragged=true;
    if (!g.dragged) return;
    if (!zoom) choose(e);
    else if (e.pointerType==='mouse') e.currentTarget.scrollLeft=g.offset-dx;
  }
  function up(e) {
    const g=gesture.current;
    gesture.current=null;
    if (g && g.id===e.pointerId && !g.dragged && Math.hypot(e.clientX-g.x,e.clientY-g.y)<=6) choose(e);
  }
  const last=periods.length-1, selected=view.index;
  const keys={ArrowLeft:selected-1,ArrowRight:selected+1,ArrowUp:selected+1,ArrowDown:selected-1,Home:0,End:last};
  return <div ref={box} className={'plot'+(zoom?' zoomed':'')} tabIndex={0} role="slider" aria-label="年齢で期間を選択"
    aria-valuemin={0} aria-valuemax={last} aria-valuenow={selected} aria-valuetext={caption}
    onKeyDown={e=>{if(Object.hasOwn(keys,e.key)){e.preventDefault();select(Math.max(0,Math.min(last,keys[e.key])));}}}
    onScroll={onScroll} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={()=>{gesture.current=null}}>
    <div style={{width:width+(right-left)*(lifetime-years)/years}}>
    <svg width={width} height={height} aria-hidden="true">
      {ticks.map(n=>{
        const px=left+(n-min)*(right-left)/years;
        return <text key={n} x={px} y={height-7} textAnchor="middle">{n}歳</text>;
      })}
      {(split?[0,1,2,3]:[focus]).map((axis,row)=>{
        const y=delta=>band/2-delta*band/(2*span);
        const series=split?[axis]:[0,1,2,3].filter(i=>i!==focus).concat(focus);
        return <g key={axis} transform={'translate(0 '+(top+row*(band+space))+')'}>
          {split && <text x={left} y="-12" style={{fill:colors[axis],fontSize:13}}>{marks[axis]} {forces[axis]}　{rows[index].values[axis]?.score.toFixed(1)??'欠測'}</text>}
          {ticks.map(n=>{
            const px=left+(n-min)*(right-left)/years;
            return <line key={n} x1={px} x2={px} y2={band} stroke="#ffffff0d"/>;
          })}
          {(split?[span,0,-span]:[span,span/2,0,-span/2,-span]).map(d=><g key={d}>
            <line x1={left} x2={right} y1={y(d)} y2={y(d)} stroke={d?'#ffffff17':'#d8dfee77'} strokeDasharray={d?'3 5':''}/>
            <text x={left-5} y={y(d)+4} textAnchor="end">{split?(d>0?'+':'')+d:50+d}</text>
          </g>)}
          {split && rows.map(({values},j)=>{
            const v=values[axis];
            if (!v) return null;
            const w=Math.max(.5,step*.72);
            return <g key={j} opacity={index===j?1:.48}>
              <rect x={x(j)-w/2} width={w} y={y(v.plus)} height={y(0)-y(v.plus)} fill="#4ac0ac"/>
              <rect x={x(j)-w/2} width={w} y={y(0)} height={y(-v.minus)-y(0)} fill="#da8195"/>
            </g>;
          })}
          <line x1={x(index)} x2={x(index)} y2={band} stroke="#fbefca" strokeDasharray="4 3"/>
          {series.map(i=>{
            const v=rows[index].values[i];
            return <g key={i}>
              <path d={line(rows,i,x,y)} fill="none" stroke={colors[i]} strokeWidth={i===axis?2:1.25} opacity={i===axis?1:.52} strokeLinejoin="round"/>
              {v && <circle cx={x(index)} cy={y(v.score-50)} r={i===axis?4.5:3} fill={colors[i]} stroke="#0d1c2e" strokeWidth="1.5"/>}
            </g>;
          })}
        </g>;
      })}
    </svg>
    </div>
  </div>;
}
