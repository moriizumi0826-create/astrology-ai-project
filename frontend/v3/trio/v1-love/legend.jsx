import React from 'react'
import {waveColors,waveNames} from './waves.mjs'
import './legend.css'

export function WaveLegend({scores,shown,focus,toggle,choose,labels=waveNames}){
  return <>{labels.map((name,i)=>{
    const text=scores[i]===null?'—':scores[i].toFixed(1)
    return <div key={name} className="wave-item" style={{'--tone':waveColors[i]}}>
      <label>
        <input type="checkbox" aria-label={name+'の線を表示'} checked={shown[i]} onChange={()=>toggle(i)}/>
      </label>
      <button type="button" aria-pressed={focus===i} disabled={!shown[i]} onClick={()=>choose(i)}
        aria-label={name+' '+text+' 解説'}>
        <span>{name}</span><b>{text}</b>
      </button>
    </div>
  })}</>
}
