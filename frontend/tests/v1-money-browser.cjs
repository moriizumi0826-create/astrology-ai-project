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
      await click(p.locator('.settings summary'));
      await click(by('例A 東京都'));
      await plot.waitFor();
      assert.match(await p.innerText('.settings summary'),/^架空例 A/);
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
      await click(by('選択期の前後を拡大'));
      const chosen=await label();
      const selectedReading=await description(), scores=await cards.allInnerTexts();
      await click(by('＋／−の内訳'));
      assert.equal(await label(),chosen);
      assert.equal(await description(),selectedReading);
      assert.deepEqual(await cards.allInnerTexts(),scores);
      assert.equal(await plot.getAttribute('aria-valuemax'),'39');
      assert.equal(await plot.locator('rect').count(),320);
      await fit();
      await click(by('次の期間'));
      assert.notEqual(await label(),chosen);
      await plot.press('ArrowLeft');
      assert.equal(await label(),chosen);
      await click(by('スコア推移'));
      await click(by('生涯全体に戻す'));
      assert.equal(await label(),chosen);
      assert.equal(await description(),selectedReading);
      assert.deepEqual(await cards.allInnerTexts(),scores);
      assert.equal(await p.locator('.legend button').nth(2).getAttribute('aria-pressed'),'true');
      await click(p.locator('.peak'));
      await click(p.locator('.notes summary'));
      await p.locator('table').waitFor();
      await fit();
      await p.screenshot({path:'dist/v1-money-'+width+'.png',fullPage:true});
      await click(p.locator('.settings summary'));
      await fit();
      await click(by('例B 北海道'));
      await plot.waitFor();
      assert.match(await p.locator('.settings summary').innerText(),/架空例 B/);
      await click(p.locator('.settings summary'));
      await click(p.getByLabel('時刻不明'));
      await click(by('この条件で見る'));
      await plot.waitFor();
      assert.match(await p.locator('.notice').innerText(),/太陽星座のハウスだけ/);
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
