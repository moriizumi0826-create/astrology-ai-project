import React,{useLayoutEffect,useMemo,useRef} from "react"
import {Graph,colors} from "./v1-plan-graph.jsx"
import {goals} from "./v1-plan-core.mjs"
import {iso,day,ageAt} from "./v1-plan-range.mjs"
import {contains} from "./v1-plan-view.mjs"
import {monthLabel} from "./v1-plan-marriage.mjs"
import {ageLabel,periodLabel,timelineFor} from "./v1-plan-timeline.mjs"
import "./plan-results.css"

function Icon({type,size=16}){
 const paths=[
  "M12 20S3 14.5 3 8.5A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.5C21 14.5 12 20 12 20Z",
  "M3 11 12 3l9 8m-16-1v10h5v-6h4v6h5V10",
  "M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2M9 7V4h6v3M3 12q9 4 18 0M12 13v3",
  "m9 5 7 7-7 7",
  "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"
 ]
 return <svg width={size} height={size} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[type]}/></svg>
}

function goalIcon(goal){
  if(goals[goal]==="結婚")return 0
  if(["移住","引っ越し"].includes(goals[goal]))return 1
  if(["学業に専念","資格取得","留学"].includes(goals[goal]))return 4
  return 2
}

function Timeline({rows,plans,born,jump}){
  const name=p=>(plans.some(other=>other!==p&&other.goal===p.goal)?(p.slot+1)+"　":"")+goals[p.goal]
  return <div className="flow" role="list" aria-label="望みの年表">
    {rows.map(row=>{
      const {target,entries}=row
      const stops=entries?.map(({plan},i)=>colors[plan.slot]+" "+100*i/entries.length+"% "+100*(i+1)/entries.length+"%")
      return <div role="listitem" key={row.key}>
        {target?<button className="mile" data-key={row.key} onClick={()=>jump(row)}>
          <i className="diamond"/><span>目標</span>
          <b>{target.label}　{name(target)}</b>
          {target.unit==="age"&&<small>{monthLabel(target.mark)}</small>}
          <Icon type={3} size={14}/>
        </button>:<button className="event" data-key={row.key} onClick={()=>jump(row)}>
          <i className="node" style={{"--hue":colors[entries[0].plan.slot],
            background:stops.length>1?"linear-gradient(90deg,"+stops.join(",")+")":undefined}}/>
          <span className="stamp">
            <b className="yearOld">{ageLabel(born,row).slice(0,-1)}<small>歳</small></b>
            <span>{periodLabel(row)}</span><Icon type={3}/>
          </span>
          <span className="tags">{entries.map(({plan,band})=>
            <b key={plan.id} style={{"--hue":colors[plan.slot]}} data-slot={plan.slot}
              data-start={iso(row.from)} data-end={iso(row.to-day)} data-wind={band.sign<0?"逆風":"追い風"}>
              <Icon type={goalIcon(plan.goal)}/>{name(plan)}
              {band.sign<0?<em>逆風</em>:entries.some(e=>e.band.sign<0)&&<em>追い風</em>}
            </b>)}</span>
          <strong className="eventTitle">{row.title}</strong>
          <span className="eventText">{row.copy}</span>
        </button>}
      </div>
    })}
  </div>
}

export function PlanResults({map,time,current,focus,select,remembered,detail,setDetail,reading}){
  const rows=useMemo(()=>timelineFor(map.plans),[map])
  const chosen=current&&rows.find(r=>r.entries?.some(e=>e.plan===current)&&contains(r,time))
  const others=map.plans.filter(p=>p!==current&&contains(p,time))
  const root=useRef(null), saved=useRef(null), movement=useRef(null)
  function choose(time,focus,key){
    if(!detail){
      const row=key&&root.current.querySelector('[data-key="'+key+'"]')
      saved.current={map,y:window.scrollY,key,top:row?.getBoundingClientRect().top}
    }
    if(key)movement.current="open"
    select({time,focus})
    setDetail(true)
  }
  function back(){
    if(!detail)return
    movement.current="return"
    setDetail(false)
  }
  useLayoutEffect(()=>{
    const action=movement.current
    movement.current=null
    if(!action)return
    const box=root.current,prior=saved.current
    if(action==="return"&&prior?.map===map){
      const previous=prior.key&&box.querySelector('[data-key="'+prior.key+'"]')
      const anchor=previous||box.querySelector(".switches button")
      anchor.focus({preventScroll:true})
      // The chart changes height when the monthly marriage bands open or close.
      window.scrollTo(0,previous?window.scrollY+previous.getBoundingClientRect().top-prior.top:prior.y)
    }else{
      box.querySelector(".switches [aria-pressed=true]").focus({preventScroll:true})
      const section=action==="open"?box.querySelector(".textside"):box
      section.scrollIntoView({block:"start"})
    }
  },[detail,map,focus,time])
  return <div className="planLayout" ref={root}>
    <div className="chartWrap">
      <Graph {...{map,time,focus,remembered}} waves={current?.waves} onSelect={choose}/>
      <div className="key">
        <span><i/>目標時期</span><span><i/>追い風</span>
        {map.plans.some(p=>p.bands.some(b=>b.sign<0))&&<span><i/>逆風</span>}
      </div>
    </div>
    <div className="textside">
      <div className="switches" role="group" aria-label="表示の切り替え">
        <button aria-pressed={!detail} onClick={back}>人生プラン全体</button>
        <button aria-pressed={detail} onClick={()=>{
          if(!detail){movement.current="open";choose(time,focus)}
        }}>この時期</button>
      </div>
      {!detail?<Timeline {...{rows,plans:map.plans,born:map.born}} jump={r=>choose(r.time,r.focus,r.key)}/>:
        <section className="detail reading" aria-live="polite" aria-label="この時期">
          <div className="detailAge">{Math.floor(ageAt(map.born,time))}歳　{monthLabel(time)}</div>
          {!current?<p>この時期は、選んだ望みの対象期間外です。</p>:<>
            {chosen&&<h3>{chosen.title}</h3>}
            {[current,...others].map(p=>reading(p,(t,id)=>{movement.current="open";choose(t,id)}))}
          </>}
          <button className="return" onClick={back}>← 年表に戻る</button>
        </section>}
    </div>
  </div>
}
