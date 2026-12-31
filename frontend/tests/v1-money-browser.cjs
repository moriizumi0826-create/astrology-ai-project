// Run from frontend after npm run build. Serve only the local build, never a live API.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {createServer}=require('node:http');
const address='http://127.0.0.1:5211/';
const types={html:'text/html',css:'text/css',js:'text/javascript',csv:'text/csv',bin:'application/octet-stream'};
const server=createServer((req,res)=>{
  const path=req.url==='/'?'index.html':req.url.slice(1);
  if(!/^[\w./-]+$/.test(path)||path.includes('..')) return res.writeHead(400).end();
  try {
    const body=readFileSync('dist/'+path);
    res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]||'application/octet-stream'});
    res.end(body);
  } catch {res.writeHead(404).end();}
});
async function run(){
  const {timeline}=await import('../src/v1-money-score.mjs');
  const {parseWeights,forces}=await import('../src/v1-money-data.mjs');
  const {initialBirth}=await import('../src/v1-profile.mjs');
  const {ageReading}=await import('../src/v1-money-reading.mjs');
  const resources={
    sky:new Float64Array(Uint8Array.from(readFileSync('public/v1-money-sky.bin')).buffer),
    weights:parseWeights(readFileSync('public/v1-shared/weights.csv','utf8'))
  };
  const {periods}=timeline(resources,initialBirth);
  await new Promise(resolve=>server.listen(5211,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  try{
    for(const width of [1280,390,320]){
      const mobile=width<600;
      const p=await browser.newPage({viewport:{width,height:850},isMobile:mobile,hasTouch:mobile,timezoneId:'Asia/Tokyo'});
      p.setDefaultTimeout(15000);
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',r=>r.request().url().startsWith(address)?r.continue():r.abort());
      const click=l=>mobile?l.tap():l.click();
      const by=name=>p.getByRole('button',{name,exact:true});
      const plot=p.locator('.plot');
      const label=()=>plot.getAttribute('aria-valuetext');
      async function fit(){
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll('.legend button, .datebar, .tools, .settings, .peak, .reading, .reading p')].every(n=>n.scrollWidth<=n.clientWidth+1)),true);
      }
      await p.goto(address);
      const response=p.waitForResponse(address+'v1-shared/weights.csv');
      const start=Date.now();
      await click(p.getByRole('link',{name:/生涯金運を試す/}));
      await plot.waitFor();
      const ms=Date.now()-start;
      // Chromium's text response inspector strips the UTF-8 BOM.
      assert.equal((await response).status(),200);
      const hash=await p.evaluate(async()=>{
        const raw=await (await fetch('./v1-shared/weights.csv')).arrayBuffer();
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),n=>n.toString(16).padStart(2,'0')).join('');
      });
      assert.equal(hash,createHash('sha256').update(readFileSync('public/v1-shared/weights.csv')).digest('hex'));
      await fit();
      assert.equal(await plot.locator('path').count(),4);
      assert.match(await p.innerText('.settings summary'),/^初期値/);
      const state=()=>plot.evaluate(el=>({
        left:el.scrollLeft, limit:el.scrollWidth-el.clientWidth,
        index:Number(el.getAttribute('aria-valuenow')),
        count:el.querySelector('path').getAttribute('d').split(/[ML]/).length-1,
        cursor:+el.querySelector('circle').getAttribute('cx'),
        width:el.clientWidth,
        svgLeft:el.querySelector('svg').getBoundingClientRect().left-el.getBoundingClientRect().left
      }));
      const waitStill=async()=>{
        await p.waitForTimeout(90);
        let before=await state();
        for(let n=0;n<25;n++){
          await p.waitForTimeout(65);
          const next=await state();
          if(next.left===before.left&&next.index===before.index)return next;
          before=next;
        }
        assert.fail('scroll did not settle');
      };
      const date=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','/');
      const initial=await state();
      const day=86400000;
      const today=Date.parse(new Date(Date.now()+9*3600000).toISOString().slice(0,10));
      assert.equal(initial.index,periods.findIndex(r=>r.end>today));
      assert.ok(initial.count>=39&&initial.count<=41);
      assert.ok(Math.abs(initial.cursor-(32+(initial.width-49)/2))<1);
      assert.ok(initial.limit>initial.width*5);
      async function exact(){
        const s=await state(),r=periods[s.index];
        assert.ok(Math.abs(s.svgLeft)<=1);
        assert.equal(await label(),Math.floor(r.age)+'歳 '+date(r.first)+' – '+date(r.end-day));
        assert.deepEqual(await p.locator('.legend button b').allTextContents(),r.values.map(v=>v.score.toFixed(1)));
        assert.deepEqual(await p.locator('.legend small').allTextContents(),r.values.map(v=>'＋'+v.plus.toFixed(1)+'　−'+v.minus.toFixed(1)));
        const focus=await p.locator('.legend button').evaluateAll(list=>list.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
        const {stage,text}=ageReading(Math.floor(r.age),forces[focus]);
        assert.equal(await p.locator('.reading p').textContent(),Math.floor(r.age)+'歳・'+stage+'　'+text);
        await fit();
        return s;
      }
      const shot=name=>p.screenshot({path:'dist/money-scroll-'+width+'-'+name+'.png',fullPage:true});
      await exact();
      await shot('initial');
      await click(p.locator('.legend button').nth(2));
      const session=await p.context().newCDPSession(p);
      const drag=async(direction,vertical=false)=>{
        await plot.evaluate(n=>n.scrollIntoView({block:'center'}));
        const box=await plot.boundingBox();
        const x=box.x+box.width*(vertical?.5:direction===1?.79:.21),y=box.y+145;
        const touch=(type,px,py)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:px,y:py}]});
        if(mobile) await touch('touchStart',x,y);
        else {await p.mouse.move(x,y);await p.mouse.down();}
        for(let n=1;n<=12;n++){
          const px=vertical?x:x-direction*box.width*.56*n/12;
          const py=vertical?y-9*n:y;
          if(mobile){await touch('touchMove',px,py);await p.waitForTimeout(18);}
          else await p.mouse.move(px,py);
        }
        if(mobile){await p.waitForTimeout(140);await touch('touchEnd');}
        else await p.mouse.up();
        return waitStill();
      };
      const forward=await drag(1);
      assert.ok(forward.index>initial.index+5&&forward.left>initial.left);
      assert.ok(Math.abs(forward.cursor-initial.cursor)<(initial.width-49)/40);
      await exact();
      await shot('future');
      await click(by('＋／−の内訳'));
      const split=await exact();
      assert.equal(split.left,forward.left);
      assert.equal(split.index,forward.index);
      assert.equal(await plot.locator('rect').count(),split.count*8);
      await shot('split');
      const back=await drag(-1);
      assert.ok(back.left<split.left&&back.index<split.index);
      await exact();
      await click(by('スコア推移'));
      assert.equal((await exact()).left,back.left);
      assert.equal(await p.locator('.legend button').nth(2).getAttribute('aria-pressed'),'true');
      if(mobile){
        await plot.evaluate(n=>n.scrollIntoView({block:'center'}));
        const pageTop=await p.evaluate(()=>scrollY);
        const vertical=await drag(1,true);
        assert.ok(await p.evaluate(()=>scrollY)>pageTop);
        assert.equal(vertical.index,back.index);
        assert.equal(vertical.left,back.left);
      }else{
        const box=await plot.boundingBox();
        await p.mouse.move(box.x+100,box.y+100);
        await p.mouse.wheel(200,0);
        await p.waitForFunction(x=>document.querySelector('.plot').scrollLeft>x,back.left);
        assert.ok((await waitStill()).index>back.index);
      }
      await click(by('現在に戻る'));
      assert.deepEqual(await exact(),initial);
      const position={x:32+(initial.width-49)*.72,y:100};
      if(mobile)await plot.tap({position});else await plot.click({position});
      const tapped=await exact();
      assert.ok(tapped.index>initial.index+6&&tapped.index<initial.index+12);
      assert.equal(tapped.left,initial.left);
      await click(p.locator('.peak'));
      const peakChoice=await exact();
      const begin=periods[initial.index].age-5;
      const visible=periods.filter(r=>r.age>=begin&&r.age<=begin+10);
      assert.equal(periods[peakChoice.index].values[2].score,Math.max(...visible.map(r=>r.values[2].score)));
      await plot.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
      assert.equal((await waitStill()).index,periods.length-1);
      await exact();
      await plot.evaluate(el=>{el.scrollLeft=0;});
      assert.equal((await waitStill()).index,0);
      await exact();
      await click(by('現在に戻る'));
      await plot.press('Home');
      const first=await exact();
      assert.equal(first.left,0);
      assert.equal(first.index,0);
      assert.ok(await by('前の期間').isDisabled());
      await plot.press('End');
      const last=await exact();
      assert.equal(last.index,periods.length-1);
      assert.equal(last.left,last.limit);
      assert.ok(await by('次の期間').isDisabled());
      await click(by('生涯全体'));
      const life=await exact();
      assert.equal(life.count,periods.length);
      assert.equal(life.limit,0);
      assert.match(await plot.textContent(),/90歳/);
      const ticks=await plot.locator('svg > text').evaluateAll(nodes=>nodes.map(n=>{
        const {left,right}=n.getBoundingClientRect();
        return {left,right,text:n.textContent};
      }));
      assert.equal(ticks[0].text,'0歳');
      assert.equal(ticks.at(-1).text,'90歳');
      const gap=Math.min(...ticks.slice(1).map((t,i)=>t.left-ticks[i].right));
      assert.ok(gap>=8,'tick gap '+gap);
      console.log(width,'minimum age label gap',gap);
      await shot('all');
      await click(by('現在に戻る'));
      assert.deepEqual(await exact(),initial);
      console.log({width,initial,forward,back,first:first.index,last:last.index,life:life.count});
      await click(p.locator('.settings summary'));
      const enterBirth=async(date,time,place)=>{
        assert.equal(await p.locator('.samples').count(),0);
        await p.fill('[name=date]',date);
        await p.fill('[name=time]',time);
        await p.selectOption('[name=place]',place);
        await click(by('この条件で見る'));
      };
      await enterBirth('1992-04-18','08:00','東京都');
      await plot.waitFor();
      assert.match(await p.innerText('.settings summary'),/^入力した条件.*東京都/);
      await click(by('生涯全体'));
      const reading=p.locator('.reading p');
      const description=()=>reading.innerText();
      const cards=p.locator('.legend button');
      const examples=[];
      for (const [age,stage,keyword] of [[20,'金星期','好き'],[40,'火星期','責任'],[70,'土星期','仕事量']]) {
        // Pick the middle of a year on the plotted axis, not via a state override.
        const widthPx=await plot.evaluate(n=>n.clientWidth);
        const position={x:32+(widthPx-49)*(age+.5)/90,y:100};
        if(mobile) await plot.tap({position});
        else await plot.click({position});
        assert.ok((await label()).startsWith(age+'歳 '));
        const period=await label();
        const numbers=await cards.allInnerTexts();
        const texts=new Set();
        for(const i of [1,2,3,0]){
          await click(cards.nth(i));
          const text=await description();
          assert.ok(text.startsWith(age+'歳・'+stage));
          texts.add(text);
          assert.equal(await label(),period);
          assert.deepEqual(await cards.allInnerTexts(),numbers);
          await fit();
        }
        assert.equal(texts.size,4);
        const prose=await description();
        assert.ok(prose.includes(keyword));
        examples.push({period,prose,score:numbers[0]});
        await p.locator('.reading').screenshot({path:'dist/v1-money-age-'+age+'-'+width+'.png'});
      }
      console.log(width,examples);
      const original=await label();
      await click(plot);
      assert.notEqual(await label(),original);
      await click(p.locator('.legend button').nth(2));
      await click(by('選択期を拡大'));
      const chosen=await label();
      const selectedReading=await description(), scores=await cards.allInnerTexts();
      await click(by('＋／−の内訳'));
      assert.equal(await label(),chosen);
      assert.equal(await description(),selectedReading);
      assert.deepEqual(await cards.allInnerTexts(),scores);
      const expanded=await state();
      assert.ok(expanded.count>=39&&expanded.count<=41);
      assert.equal(await plot.locator('rect').count(),expanded.count*8);
      await fit();
      await click(by('次の期間'));
      assert.notEqual(await label(),chosen);
      await plot.press('ArrowLeft');
      assert.equal(await label(),chosen);
      await click(by('スコア推移'));
      await click(by('生涯全体'));
      assert.equal(await label(),chosen);
      assert.equal(await description(),selectedReading);
      assert.deepEqual(await cards.allInnerTexts(),scores);
      assert.equal(await p.locator('.legend button').nth(2).getAttribute('aria-pressed'),'true');
      await click(p.locator('.peak'));
      await click(p.locator('.notes summary'));
      await p.locator('table').waitFor();
      assert.match(await p.locator('.notes').innerText(),/ネイタルはプラシーダス、ソーラーは太陽星座基準/);
      await fit();
      await p.screenshot({path:'dist/v1-money-'+width+'.png',fullPage:true});
      await click(p.locator('.settings summary'));
      await fit();
      await enterBirth('1985-09-03','17:00','北海道');
      await plot.waitFor();
      assert.match(await p.locator('.settings summary').innerText(),/^入力した条件.*北海道/);
      await click(p.locator('.settings summary'));
      await click(p.getByLabel('時刻不明'));
      await click(by('この条件で見る'));
      await plot.waitFor();
      assert.match(await p.locator('.notice').innerText(),/太陽星座のハウスだけ/);
      const unknown=await state();
      assert.ok(unknown.count>=39&&unknown.count<=41);
      await plot.press('End');
      await click(by('現在に戻る'));
      assert.deepEqual(await state(),unknown);
      await fit();
      await p.goBack();
      assert.equal(p.url(),address);
      await p.route('**/weights.csv',r=>r.abort());
      await click(p.getByRole('link',{name:/生涯金運を試す/}));
      await p.getByRole('alert').waitFor();
      assert.equal(await plot.count(),0);
      assert.deepEqual(errors,[]);
      console.log({width,ms,hash,chosen});
      await p.close();
    }
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
