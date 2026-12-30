import React from 'react'
import {waveColors,waveNames} from './waves.mjs'
import './legend.css'

export function WaveLegend({scores,shown,focus,toggle,choose,solar=false,daily=false,labels=waveNames}){
  return <>{labels.map((name,i)=>{
    const text=scores[i]===null?'—':scores[i].toFixed(solar||daily?2:1)
    const label=i===4?'総合運（4波の平均）':name
    return <div key={name} className="wave-item" style={{'--tone':waveColors[i]}}>
      <label>
        <input type="checkbox" aria-label={name+'の線を表示'} checked={shown[i]} onChange={()=>toggle(i)}/>
      </label>
      <button type="button" aria-pressed={focus===i} disabled={!shown[i]} onClick={()=>choose(i)}
        aria-label={label+' '+text+(solar?' 強調':daily?' 月間の解説':' 解説')}>
        <span>{name}{i===4&&<small>4波の平均</small>}</span><b>{text}</b>
      </button>
    </div>
  })}</>
}
