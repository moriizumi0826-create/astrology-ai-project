import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { trackVisit, trackFlow } from '../v3/visits.mjs';

const base = 'https://site.invalid';
const note = '?utm_source=note&utm_medium=referral&utm_campaign=money&utm_content=note_05';
const x = '?utm_source=x&utm_medium=social&utm_campaign=money&utm_content=x_05';

function fixture() {
  const data = new Map(), daily = [], flows = [];
  const storage = { getItem: k => data.get(k), setItem: (k,v) => data.set(k,v) };
  async function go(path, referrer='', now=0, extra={}) {
    const opts = { storage, production:true, crypto:{randomUUID}, ...extra };
    await trackVisit({ ...opts, now:new Date(now), send:async id => daily.push(id) });
    await trackFlow({ ...opts, href:base+path, referrer, now,
      send:async event => { flows.push(event); return !extra.fail; } });
  }
  return {go, flows, daily, data};
}

test('landing, redirect, money, reload, repeat after idle, fresh external entry', async () => {
  const {go, flows, daily} = fixture();
  await go('/'+note);
  await go('/entry.html',base);
  await go('/money.html',base+'/entry.html');
  await go('/money.html',base,1,{navigation:'reload'});
  assert.equal(flows.length,2);
  assert.deepEqual(flows[1],{...flows[0],reached:true});
  assert.equal(flows[1].article,'note_05');
  await go('/money.html','',1800001);
  await go('/money.html'+x,'',1800002);
  await go('/money.html'+x,'',1800003,{navigation:'reload'});
  assert.deepEqual(flows.map(f=>f.source),['note','note','unknown','sns']);
  assert.equal(new Set(flows.map(f=>f.session_id)).size,3);
  assert.equal(daily.length,1);
  assert.equal(flows.at(-1).article,'x_05');
});

test('fixed classifications, no raw fields, no invented article', async () => {
  for (const [ref,source] of [['www.google.co.jp/search?q=hidden','google'],['google.com','google'],
    ['mail.google.com','other'],['www.google.com/maps','other'],['note.com','note'],
    ['note.com.invalid','other'],['t.co','sns'],['','unknown']]) {
    const {go,flows,data}=fixture();
    await go('/money.html?private=hidden',ref?'https://'+ref:'');
    assert.deepEqual(Object.keys(flows[0]).sort(),['article','reached','session_id','source','visitor_id']);
    assert.deepEqual([flows[0].source,flows[0].article,flows[0].reached],[source,null,true]);
    assert.doesNotMatch(JSON.stringify([...data.values()]),/hidden|https|money.html/);
  }
  for(const tag of [note+'&utm_content=hidden',note.replace('05','06'),x.replace('social','test'),'?gclid=test']){
    const {go,flows}=fixture();
    await go('/money.html'+tag,'https://google.com/');
    assert.deepEqual([flows[0].source,flows[0].article],['other',null]);
  }
});

test('production only, DNT, retry preserves arrival, JST day rollover independent', async () => {
  const {go,flows,data,daily}=fixture();
  await go('/','',0,{production:false});
  await go('/','',0,{doNotTrack:true});
  assert.equal(data.size+flows.length+daily.length,0);
  const time=Date.parse('2026-12-18T14:59:59Z');
  await go('/money.html'+note,'',time,{fail:true});
  await go('/entry.html',base,time+1000);
  assert.equal(daily.length,2);
  assert.equal(flows.length,2);
  assert.deepEqual(flows[0],flows[1]);
  assert.equal(flows[1].reached,true);
});

test('all five notes; direct arrival and internal tagged links retain first attribution',async()=>{
  for(let i=1;i<=5;i++){
    const {go,flows}=fixture();
    await go('/money.html'+note.replace('05','0'+i));
    await go('/money.html'+x,base+'/entry.html');
    assert.equal(flows.length,1);
    assert.equal(flows[0].article,'note_0'+i);
    assert.equal(flows[0].reached,true);
  }
});

test('late landing acknowledgement cannot overwrite arrival',async()=>{
  const {go,flows,data}=fixture();
  await go('/entry.html');
  let release;
  const pending=trackFlow({production:true,storage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
    crypto:{randomUUID},href:base+'/'+note,now:1,send:()=>new Promise(resolve=>{ release=resolve; })});
  await go('/money.html',base,2);
  release(true);
  await pending;
  await go('/money.html',base,3);
  assert.equal(flows.length,2);
  assert.equal(flows[1].article,'note_05');
  assert.equal(flows[1].reached,true);
});
