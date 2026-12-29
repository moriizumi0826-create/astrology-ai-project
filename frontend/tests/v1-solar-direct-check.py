"""Run from frontend with the approved ZIP path. No reference files are extracted."""
import csv
import hashlib
import io
import json
import subprocess
import sys
from pathlib import Path
from zipfile import ZipFile

source = Path(sys.argv[1])
print("ZIP SHA256", hashlib.sha256(source.read_bytes()).hexdigest())
archive = ZipFile(source)
def table(prefix):
    name, = [x for x in archive.namelist() if x.startswith(prefix+"_")]
    with archive.open(name) as f:
        records = filter(bool, csv.reader(io.TextIOWrapper(f,encoding="utf-8-sig")))
        next(records)
        yield from records

def expected(prefix, end):
    return {tuple(r[:end]):list(map(float,r[end:end+2])) for r in table(prefix)}

monthly = {(s,m):list(map(float,r[10:15])) for s,m,*r in table("01")}
daily = {tuple(r[:2]):list(map(float,r[2:27])) for r in table("03")}
boosts = expected("08",4)
penalties = {tuple(r[:5]):[float(r[i]) for i in (5,7,8)] for r in table("04")}
assert list(map(len,(monthly,daily,boosts,penalties))) == [2160,65748,52362,1776]
definitions = """
import {headwinds,pairs,bases,coefficients,carry,scale} from './src/v1-solar/love-rules.mjs'
import {placement} from './src/v1-solar/direct.mjs'
import {planets,names} from './src/v1-love/weights.mjs'
const rules=headwinds.map(r=>{
 const [i,j]=pairs[r.pair]
 return [names[r.k],r.id,placement({...r,i,j}),r.lasting]
})
const houses=planets.flatMap((p,i)=>Array.from({length:12},(_,n)=>{
 const b=bases[i]?.[n+1]??[0,0,0,0],c=coefficients[i],f=carry[i]??0
 return [p,n+1,c,f,...b,...b.map(v=>v*c*scale),...b.map(v=>v*c*scale*f)]
}))
console.log(JSON.stringify({rules,houses}))
"""
defs=json.loads(subprocess.check_output(["node","--input-type=module","-e",definitions],encoding="utf8"))
rules={(w,i,p,selected=="継続時") for w,i,p,_,selected,_ in table("05") if selected!="注意"}
assert len(rules)==17 and rules==set(map(tuple,defs["rules"]))
for r,v in zip(table("09"),defs["houses"],strict=True):
    assert r[0]==v[0]
    assert all(abs(float(a)-b)<=1e-7 for a,b in zip(r[1:4]+r[8:20],v[1:],strict=True))
print("17 rules and 120 planet/house rows OK")
script = """
import {readFileSync} from 'node:fs'
import {solarModel,years,signs,names} from './src/v1-solar/model.mjs'
import {placement} from './src/v1-solar/direct.mjs'
const raw=p=>Uint8Array.from(readFileSync('public/'+p)).buffer
const csv=raw('v1-shared/weights.csv'),bytes=raw('v1-love.bin')
const model=await solarModel(csv,bytes)

import {withTotal} from './src/v1-love/waves.mjs'
for(const year of years)for(const m of model.series('love',year))for(const [s,r] of m.rows.entries()){
  const month=year+'-'+String(m.month+1).padStart(2,'0')
  const rows=r.direct.map(d=>[
    [...d.groups,d.adjustment,d.scores].flatMap(withTotal),
    d.events.filter(e=>e.j!=null&&!e.id).map(e=>[names[e.k],placement(e),e.sep,e.points]),
    d.audit.map(e=>[names[e.k],e.id,placement(e),e.sep,e.rate,e.points])
  ])
  console.log(JSON.stringify([signs[s],month,withTotal(r.scores),rows]))
}
"""
errors = {}
mismatches = []
def check(kind,key,actual,reference):
    values = reference.pop(key,None)
    if values is None:
        mismatches.append((kind,key,"unexpected"))
        return
    diff = max(abs(x-y) for x,y in zip(actual, values,strict=True))
    errors[kind] = max(errors.get(kind,0),diff)
    if not diff<=1e-7:
        mismatches.append((kind,key,actual,values))

proc = subprocess.Popen(["node","--input-type=module","-e",script],stdout=subprocess.PIPE,encoding="utf-8")
for line in proc.stdout:
    sign,month,values,days = json.loads(line)
    check("month",(sign,month),values,monthly)
    for day,(scores,pos,neg) in enumerate(days,1):
        date = f"{month}-{day:02}"
        check("day",(sign,date),scores,daily)
        for wave,name,*v in pos:
            check("plus",(sign,date,wave,name),v,boosts)
        for wave,rule,name,*v in neg:
            check("minus",(sign,date,wave,rule,name),v,penalties)
assert proc.wait()==0
print("max errors",errors)
for t in [monthly,daily,boosts,penalties]:
    print("unmatched",len(t),next(iter(t),None))
print("mismatches",len(mismatches),mismatches[:2])
assert not any([monthly,daily,boosts,penalties,mismatches])
