// These optional, local CSV/JSON audits compare against historical scores.
// Load only the base implementation in memory. Never change the checkout.
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
const root=new URL('../src/',import.meta.url)
const hook=registerHooks({
  resolve(id,context,next){
    const r=next(id,context)
    return context.parentURL?.endsWith('?old')&&r.url.startsWith(root.href)&&!r.url.endsWith('?old')
      ?{...r,url:r.url+'?old'}:r
  },
  load(url,context,next){
    if(!url.endsWith('?old'))return next(url,context)
    const file=url.slice(root.href.length,-4)
    const source=execFileSync('git',['show','4b88c12:frontend/src/'+file],{encoding:'utf8',maxBuffer:8000000})
    return {format:'module',source,shortCircuit:true}
  }
})
export const old=await import('../src/v1-love/timed.mjs?old')
export const oldDate=await import('../src/v1-love/date-only.mjs?old')
export const oldSolar=await import('../src/v1-solar/direct.mjs?old')
hook.deregister()
