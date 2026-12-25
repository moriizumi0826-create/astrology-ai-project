import React, {useLayoutEffect, useRef, useState} from 'react';
import {forces} from './v1-money-data.mjs';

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

export function Graph({rows,index,select,split,focus,caption}) {
  const box=useRef(null);
  const [width,setWidth]=useState(800);
  useLayoutEffect(()=>{
    const monitor=new ResizeObserver(([entry])=>setWidth(entry.contentRect.width));
    monitor.observe(box.current);
    return ()=>monitor.disconnect();
  },[]);
  const left=32, right=width-17, step=(right-left)/(rows.length-1);
  const top=split?32:19, band=split?140:236, space=split?38:0;
  const height=top+(split?4:1)*(band+space)-space+30;
  const min=rows[0].age, max=rows.at(-1).age;
  const x=j=>left+(rows[j].age-min)*(right-left)/(max-min);
  const span=split ? Math.ceil(Math.max(50,...rows.flatMap(r=>r.values.map(v=>v?Math.max(v.plus,v.minus):0)))/10)*10
    : Math.min(50,Math.max(15,Math.ceil(Math.max(...rows.flatMap(r=>r.values.map(v=>v?Math.abs(v.score-50):0)))/5)*5));
  const interval=(max-min)>20 ? (width<580?20:10) : (width<580?2:1);
  const ticks=[];
  for(let n=Math.ceil(min/interval)*interval;n<=max;n+=interval) ticks.push(n);
  function choose(event) {
    const at=event.clientX-box.current.getBoundingClientRect().left;
    const age=min+(at-left)*(max-min)/(right-left);
    const j=rows.findIndex(r=>r.age>=age);
    select(j<0?rows.length-1:j>0 && (age-rows[j-1].age)<(rows[j].age-age)?j-1:j);
  }
  const keys={ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index+1,ArrowDown:index-1,Home:0,End:rows.length-1};
  return <div ref={box} className="plot" tabIndex={0} role="slider" aria-label="年齢で期間を選択"
    aria-valuemin={0} aria-valuemax={rows.length-1} aria-valuenow={index} aria-valuetext={caption}
    onKeyDown={e=>{if(Object.hasOwn(keys,e.key)){e.preventDefault();select(Math.max(0,Math.min(rows.length-1,keys[e.key])));}}}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);choose(e);}}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)) choose(e);}}>
    <svg width="100%" height={height} aria-hidden="true">
      {ticks.map(n=>{
        const px=left+(n-min)*(right-left)/(max-min);
        return <text key={n} x={px} y={height-7} textAnchor="middle">{n}歳</text>;
      })}
      {(split?[0,1,2,3]:[focus]).map((axis,row)=>{
        const y=delta=>band/2-delta*band/(2*span);
        const series=split?[axis]:[0,1,2,3].filter(i=>i!==focus).concat(focus);
        return <g key={axis} transform={'translate(0 '+(top+row*(band+space))+')'}>
          {split && <text x={left} y="-12" style={{fill:colors[axis],fontSize:13}}>{marks[axis]} {forces[axis]}　{rows[index].values[axis]?.score.toFixed(1)??'欠測'}</text>}
          {ticks.map(n=>{
            const px=left+(n-min)*(right-left)/(max-min);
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
  </div>;
}
