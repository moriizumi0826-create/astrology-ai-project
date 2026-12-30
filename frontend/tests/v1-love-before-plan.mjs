// These optional, local CSV/JSON audits compare against historical scores.
// Load only the base implementation in memory. Never change the checkout.
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
const root=new URL('../src/',import.meta.url)
const hook=registerHooks({
  resolve(id,context,next){
    const r=next(id,context)
    return context.parentURL?.endsWith('?prior')&&r.url.startsWith(root.href)&&!r.url.endsWith('?prior')
      ?{...r,url:r.url+'?prior'}:r
  },
  load(url,context,next){
    if(!url.endsWith('?prior'))return next(url,context)
    const file=url.slice(root.href.length,-6)
    const source=execFileSync('git',['show','8c1181c:frontend/src/'+file],{encoding:'utf8',maxBuffer:8000000})
    return {format:'module',source,shortCircuit:true}
  }
})
export const old=await import('../src/v1-love/timed.mjs?prior')
export const oldDate=await import('../src/v1-love/date-only.mjs?prior')
export const oldSolar=await import('../src/v1-solar/direct.mjs?prior')
export const priorPlan=await import('../src/v1-plan-range.mjs?prior')
export const priorBands=await import('../src/v1-plan-marriage.mjs?prior')
export const priorModel=await import('../src/v1-solar/model.mjs?prior')
hook.deregister()
