import React, {useMemo, useState} from 'react'
import {contributions, loveKeys, lovePeak} from './love-outlook.mjs'
import {categoryAspectPeriods} from './forecast-aspects.mjs'
import './love-detail.css'

export function useWaves(saved){
  const [axis,select]=useState([0,1,2,3,4].includes(saved?.wave)?saved.wave:4)
  const [mask,setMask]=useState(Number.isInteger(saved?.mask)&&saved.mask>=0&&saved.mask<=31?saved.mask:31)
  return {axis,select,mask,toggle:k=>setMask(m=>m^(1<<k))}
}

const number=v=>Number.isFinite(v)?v.toFixed(1):'—'
const signed=v=>(v<0?'−':'+')+(Math.abs(v)<.005?'0.01未満':Math.abs(v).toFixed(2))
const title=date=>date.replace('-','年').replace('-','月')+(date.length>7?'日':'月')
const unit=annual=>annual?'月':'日'

function LovePlot({records,index,choose,view,annual}){
  const count=records.length
  const x=i=>100*i/(count-1)
  const y=v=>100-v
  const at=i=>choose(Math.max(0,Math.min(count-1,i)))
  function point(event){
    const rect=event.currentTarget.getBoundingClientRect()
    at(Math.round((event.clientX-rect.left)*(count-1)/rect.width))
  }
  return <div className="lo-axis">
    {[100,75,50,25,0].map(v=><span key={v} style={{top:y(v)+'%'}}>{v}</span>)}
    <div className="lo-line" role="slider" aria-label={annual?'恋愛の選択月':'恋愛の選択日'} tabIndex={0}
      aria-valuemin={1} aria-valuemax={count} aria-valuenow={index+1} aria-valuetext={index+1+unit(annual)}
      onClick={point} onKeyDown={e=>{
        const dest={ArrowRight:index+1,ArrowLeft:index-1,ArrowUp:index+1,ArrowDown:index-1,Home:0,End:count-1}[e.key]
        if(dest!=null){e.preventDefault();at(dest)}
      }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {[0,25,50,75,100].map(v=><path key={v} d={'M0 '+v+'H100'} stroke={v===50?'#ffffff55':'#ffffff1c'} strokeDasharray={v===50?'4 4':undefined}/>)}
        <path d={'M'+x(index)+' 0V100'} stroke="#fff" strokeOpacity=".8"/>
        {loveKeys.filter(({key})=>view.mask&(1<<key)).sort((a,b)=>(a.key===view.axis)-(b.key===view.axis)).map(({key,color})=>
          <path key={key} data-wave={key} fill="none" stroke={color} strokeLinejoin="round"
            strokeWidth={key===view.axis?3.3:key===4?2.7:1.7}
            d={records.map((r,i)=>r?((records[i-1]?'L':'M')+x(i)+' '+y(r.values[key])):'').join(' ')}/>)}
      </svg>
      {loveKeys.map(({key,color})=>view.mask&(1<<key)&&records[index]?
        <i key={key} style={{left:x(index)+'%',top:y(records[index].values[key])+'%',background:color}}/>:null)}
      {records.map((_,i)=>i===0||i===count-1||((i+1)%(annual?2:5)===0&&count-i>2)?
        <small key={i} style={{left:x(i)+'%'}}>{i+1}{unit(annual)}</small>:null)}
      {!view.mask&&<b>見たい線にチェックを入れてください</b>}
    </div>
  </div>
}

function dateRanges(dates){
  const groups=[]
  for(const date of dates){
    const n=Number(date.slice(-2))
    if(groups.at(-1)?.end===n-1)groups.at(-1).end=n
    else groups.push({start:n,end:n})
  }
  return groups.map(({start,end})=>start===end?start:start+'〜'+end).join('・')
}

function Reasons({items,annual}){
  return <div className="lo-reasons">
    {items.map(({label,value,dates,text,readings})=><div key={label}>
      <div><span>{label}</span><strong>{signed(value)}</strong></div>
      {annual&&!readings&&<small>{dateRanges(dates)}日</small>}
      {text&&<p>{text}</p>}
      {readings?.map(part=><section key={part.startDate}>
        <small>{part.retrograde?'逆行':'順行'}{annual&&'　'+dateRanges(part.dates)+'日'}</small>
        <p>{part.text}</p>
      </section>)}
    </div>)}
  </div>
}

export function LoveChart({records,index,choose,view,forecast,annual=false}){
  const {axis,select,mask,toggle}=view
  const record=records[index]
  const aspects=categoryAspectPeriods(forecast,annual?null:Number(record?.date?.slice(5,7)))
  const items=useMemo(()=>contributions(record,axis,aspects),[record,axis,aspects])
  if(!record)return <p className="mo-note">恋愛・対人の計算に必要な出生条件を確定できません。</p>
  return <div className="lo" data-period={record.date}>
    {annual&&<><div className="lo-step">
      <button disabled={!index} onClick={()=>choose(index-1)}>前{unit(annual)}</button>
      <strong>{title(record.date)}</strong>
      <button disabled={index>=records.length-1} onClick={()=>choose(index+1)}>翌{unit(annual)}</button>
    </div>
    <LovePlot {...{records,index,choose,view,annual}}/></>}
    <div className="lo-grid">{loveKeys.map(({key,label,color})=>
      <div key={key} style={{'--wave':color}} data-focus={axis===key}>
        <label><input type="checkbox" aria-label={label+'の線を表示'} checked={!!(mask&(1<<key))} onChange={()=>toggle(key)}/></label>
        <button aria-pressed={axis===key} onClick={()=>select(key)}>{label}<strong>{number(record.values[key])}</strong></button>
      </div>)}</div>
    <p className="lo-note">恋愛総合は4つの波の平均です。{forecast.love_mode==='date'?'出生時刻を使わず、日内で確定する配置で算出。':''}</p>
    <h3>ピーク一覧</h3><div className="lo-peaks" data-peak-category={annual?undefined:"love"}>
      {loveKeys.map(({key,label,color})=>{
        const peaks=lovePeak(records,key)
        return <div key={key}><span style={{color}}>{label}</span>
          <span>{peaks.map(i=><button key={i} onClick={()=>{select(key);choose(i)}}>{i+1}{unit(annual)}</button>)}</span>
          <b>{number(records[peaks[0]]?.values[key])}</b></div>
      })}
    </div>
    <div className="lo-evidence">
      <h3>{index+1}{unit(annual)}の{loveKeys[axis].label}　{number(record.values[axis])}点</h3>
      <p className="lo-note">基準50点からの寄与と星の配置{annual?'（月内の日平均）':''}</p>
      {!items.length?<p>この期間に加減点のある配置はありません。</p>:<>
        <Reasons items={items.slice(0,3)} annual={annual}/>
        {items.length>3&&<details key={record.date+':'+axis}><summary>ほかの配置 {items.length-3}件</summary>
          <Reasons items={items.slice(3)} annual={annual}/></details>}
      </>}
    </div>
  </div>
}

export function LovePeakRow({model,aspects}){
  const records=model.days.map(d=>d.love)
  const peaks=lovePeak(records,4)
  const top=records[peaks[0]]
  const main=contributions(top,4,aspects)[0]
  return <article data-peak-category="love" className="lo-summary">
    <h3>恋愛・対人</h3>
    {top?<div>恋愛総合　{number(top.values[4])}点
      {peaks.map(i=><button key={i} onClick={()=>{model.selectDay(i);model.waves.select(4);model.switchTab('love')}}>{i+1}日</button>)}
      {main&&<p>{main.label}　{signed(main.value)}</p>}
    </div>:<p>—</p>}
  </article>
}
