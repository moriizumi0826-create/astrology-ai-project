// Offline comparison only. Swiss Ephemeris is not shipped to the browser.
import {execFileSync} from "node:child_process"

export function swiss(profiles){
  return JSON.parse(execFileSync("python",["-B","-c",`
import json,sys,swisseph as s
def chart(p):
    h,m=map(int,p['time'].split(':'))
    jd=s.julday(*map(int,p['date'].split('-')),h+m/60-9)
    return s.houses(jd,p['latitude'],p['longitude'],b'P')[0]
print(json.dumps([chart(p) for p in json.load(sys.stdin)]))
`],{input:JSON.stringify(profiles)}))
}
