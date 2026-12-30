export function japanDate(now = Date.now()) {
  return new Date(now + 9*3600000).toISOString().slice(0,10)
}
export function detailPath(kind,year,month) {
  return "/index.html#monthly-forecast?date="+year+"-"+String(month+1).padStart(2,"0")+"-01&tab="+kind
}
