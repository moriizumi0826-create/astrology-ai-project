import React,{useState} from "react"
import {PREFECTURES,prefectureLocation} from "../alignment-prefectures.mjs"
import {normalizeBirthDate,normalizeBirthTime} from "../birth-data.mjs"
import {japanDate} from "./year.mjs"
import "./birth-form.css"

const examples=[
  ["東京","1992-04-18","08:00",35.68,139.76],
  ["札幌","1985-09-03","17:00",43.06,141.35],
  ["福岡","1999-12-20","22:00",33.59,130.4]
]
export function BirthForm({initial,onApply,limit="2040-12-31"}){
  const [form,set]=useState(initial??{date:"",time:"",unknown:false,place:"",lat:"",lon:""})
  const [error,warn]=useState("")
  const max=japanDate()<limit?japanDate():limit
  function change(patch){
    warn("")
    set(old=>({...old,sample:"",...patch}))
  }
  const field=k=>({value:form[k],onChange:e=>change({[k]:e.target.value})})
  function submit(event){
    event.preventDefault()
    const date=normalizeBirthDate(form.date)
    const time=form.unknown?"":normalizeBirthTime(form.time)
    if(!date||date<"1952-01-01"||date>max||(!form.unknown&&!time))return warn("生年月日と出生時刻を確認してください。")
    const latitude=+form.lat,longitude=+form.lon
    if(!form.unknown&&!(latitude>=20&&latitude<=46&&longitude>=122&&longitude<=154))return warn("出生地を確認してください。")
    onApply({...form,date,time,latitude,longitude})
  }
  return <form className="birth-form" autoComplete="off" onSubmit={submit}>
    <fieldset>
      <div className="grid">
        <label>生年月日<input type="date" min="1952-01-01" max={max} required {...field("date")}/></label>
        <label>出生時刻（日本時間）<input type="time" required={!form.unknown} disabled={form.unknown} {...field("time")}/></label>
      </div>
      <label className="check"><input type="checkbox" checked={form.unknown}
        onChange={e=>change({unknown:e.target.checked,time:""})}/>出生時刻が不明</label>
      {!form.unknown&&<>
        <label>出生地（日本国内）<select required value={form.place} onChange={e=>{
          const place=e.target.value,p=prefectureLocation(place)
          change({place,lat:p?.latitude??"",lon:p?.longitude??""})
        }}>
          <option value="">都道府県を選択</option>
          {PREFECTURES.map(p=><option key={p.name} value={p.name}>{p.name}（{p.capital}）</option>)}
          <option value="coords">緯度・経度を入力</option>
        </select></label>
        {form.place==="coords"&&<div className="grid">
          <label>北緯<input type="number" min="20" max="46" required step="any" {...field("lat")}/></label>
          <label>東経<input type="number" min="122" max="154" required step="any" {...field("lon")}/></label>
        </div>}
      </>}
      {error&&<p role="alert">{error}</p>}
      <button type="submit" className="primary">{initial?"この条件で再計算":"結果を見る"}</button>
      <p className="sub">入力した内容はこの画面でのみ使用し、保存しません。</p>
      <div className="buttons">架空例{examples.map(([city,date,time,lat,lon])=>
        <button type="button" key={city} onClick={()=>change({sample:"架空例 "+city,date,time,unknown:false,place:"coords",lat,lon})}>{city}</button>)}</div>
    </fieldset>
  </form>
}
