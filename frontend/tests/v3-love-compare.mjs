// Offline, synthetic profiles only. Pass the read-only V1 checkout as argv[2].
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {projectLove,contributions,LOVE_VERSION,lovePeak,graphScores} from '../v3/love-outlook.mjs'
const root=resolve(process.argv[2],'frontend')
const load=f=>import(pathToFileURL(resolve(root,'src/v1-love/'+f+'.mjs')))
const {dateForecast}=await load('date-only'),{timedForecast}=await load('timed'),{birth}=await load('model')
const sky=new Float32Array(new Uint8Array(readFileSync(resolve(root,'public/v1-love.bin'))).buffer)
const input=JSON.parse(execFileSync('python',['-B','-c',`
from backend.v3 import love_outlook as l
from backend.app import main
from backend.app.schemas import ReadingRequest
from backend.tests.outlook_fixture import PROFILE
from datetime import date,timedelta
import json
b=[]
for unknown in (True,False):
    p=ReadingRequest.model_validate(dict(PROFILE,birth_time_unknown=unknown,birth_time=None if unknown else "11:41"))
    b.append(l.natal(main._yearly_birth_input(p),p.timezone_name))
print(json.dumps([b,[l.noon(date(2026,12,30)+timedelta(days=i)) for i in range(369)]]))
`],{cwd:'..',maxBuffer:2e6}))
const scores={general:10,work:13,money:2,love:null,total:null}
let worst=0,err=0,n=0
const compare=(a,b)=>{worst=Math.max(worst,Math.abs(a-b));n++;assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)}
for(const seed of input[0]){
 const timed=seed.mode==='time'
 const chart=birth(sky,'1990-06-15',timed?'11:41':null,{latitude:35.68944,longitude:139.69167})
 const ref=timed?timedForecast(sky,[chart],2027):dateForecast(sky,chart,2027)
 const date=i=>new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10)
 const data=projectLove({love_input:{birth:seed,start:'2026-12-30',sky:input[1]},love_revision:1,love_version:LOVE_VERSION,
  yearly_data:Array.from({length:365},(_,i)=>({date:date(i),scores})),
  money_months:ref.map((_,i)=>({date:'2027-'+String(i+1).padStart(2,'0'),scores}))},1,{latitude:35.68944,longitude:139.69167})
 for(const [m,waves] of ref.entries()){
  const month=data.money_months[m].love
  for(const [d,record] of [month,...month.daily].entries()){
   const values=waves.map(w=>d?w.days[d-1].score:w.score)
   values.push(values.reduce((a,b)=>a+b)/4)
   for(const [k,score] of values.entries()){
    compare(score,record.values[k])
    const factors=contributions(record,k)
    const gap=Math.abs(50+factors.reduce((s,e)=>s+e.value,0)-score)
    if(gap>1e-7)throw Error(JSON.stringify({d,m,k,score,gap}))
    err=Math.max(err,gap)
   }
  }
  for(let k=0;k<5;k++){
   const max=Math.max(...month.daily.map(r=>r.values[k]))
   assert.deepEqual(lovePeak(month.daily,k),month.daily.flatMap((r,i)=>r.values[k]===max?[i]:[]))
  }
  assert.deepEqual(data.money_months[m].scores,graphScores(scores,month.values[4]))
 }
 console.log(seed.mode, data.money_months[0].love.values)
}
console.log({n,worst,err})
