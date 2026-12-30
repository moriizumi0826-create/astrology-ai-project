import React,{useEffect,useState} from "react"
import {detailPath,japanDate} from "./year.mjs"

export function useCalendarYear(){
  const today=()=>Number(japanDate().slice(0,4))
  const [year,setYear]=useState(today)
  useEffect(()=>{
    const check=()=>setYear(today())
    const timer=setInterval(check,1000)
    window.addEventListener("pageshow",check)
    document.addEventListener("visibilitychange",check)
    return ()=>{
      clearInterval(timer)
      window.removeEventListener("pageshow",check)
      document.removeEventListener("visibilitychange",check)
    }
  },[])
  return year
}

export function DetailLink({kind,year,month}){
  return <a className="look-ahead" href={detailPath(kind,year,month)}>
    星の見通しで{month+1}月の{kind==="love"?"恋愛・対人":"金運"}を見る <span aria-hidden="true">→</span>
  </a>
}
