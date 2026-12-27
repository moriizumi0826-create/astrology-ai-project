// Run from frontend with Playwright, Chrome and the backend's Python environment.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { chromium } = require("playwright");
const { buildSync } = require("esbuild");

const source = process.argv.includes("--legacy") ? "src/forecast-detail.jsx" : "v3/horoscope-map.jsx";
const input = JSON.parse(execFileSync("python", ["-B", "-c", `
from backend.app.services import yearly_forecast_service as y
import json
out = []
for unknown in [False, True]:
    birth = y.BirthInput("test","1992-02-29","" if unknown else "04:21",unknown,"JP",34.69,135.5,9)
    points, cusps, _ = y._build_natal_points(birth)
    out.append(dict(natal_points=points,natal_house_cusps=cusps,reading_date="2026-12-22"))
print(json.dumps(out))
`], { cwd: "..", encoding: "utf8" }));
const bundle = buildSync({
  stdin: {
    contents: fs.readFileSync(source, "utf8").split("createRoot(document.getElementById(")[0] + `
      import { createRoot as mountMap } from "react-dom/client";
      window.cuspChecks = [
        collectNatalHouseCusps({}).length,
        collectNatalHouseCusps({natal_house_cusps:Array(12).fill(null)}).length,
        collectTransitHouseCusps({}, []).length,
        collectTransitHouseCusps({}, [{planet:"SUN", estimated:true, longitude:0}]).length,
        collectTransitHouseCusps({}, [{planet:"SUN", longitude:34}])[0],
      ];
      function Fixture() {
        const [key, choose] = React.useState(0);
        const data = window.fixture[key];
        const cusps = collectNatalHouseCusps(data);
        return <>
          <button id="switch" onClick={()=>choose(1-key)}>時刻切替</button>
          <div id="positions" data-key={key}>
          {[...collectNatalPoints(data), ...nodeTableItems(data.natal_points).map(item => ({ ...item, natalHouse: item.house }))].map(item => <div key={item.planet} data-planet={item.planet}>
            {planetLabel(item.planet)}
            <ChartPositionCompact item={item} houseCusps={cusps}/>
          </div>)}
          </div>
          <div id="real"><Horoscope3DMap data={data}/></div>
        </>;
      }
      mountMap(document.getElementById("app")).render(<Fixture/>);
    `,
    loader: "jsx", resolveDir: path.resolve(path.dirname(source)),
  },
  define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' },
  loader: { ".webp": "dataurl", ".jpg": "dataurl" }, bundle: true, write: false, minify: true,
}).outputFiles[0].text;

(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
  try {
    for (const width of [1280,390,320]) {
      const page = await browser.newPage({ viewport:{width,height:900}, hasTouch:width<600 });
      const errors = [];
      page.on("pageerror", e=>errors.push(String(e)));
      await page.route("**/*", route=>route.request().url()==="http://127.0.0.1/"
        ? route.fulfill({contentType:"text/html",body:'<!doctype html><meta charset="utf-8"><div id="app"></div>'})
        : route.abort());
      await page.goto("http://127.0.0.1/");
      await page.evaluate(data=>window.fixture=data,input);
      if (!source.includes("forecast-detail")) {
        const assets = "dist/v3/assets/";
        await page.addStyleTag({path:assets+fs.readdirSync(assets).find(f=>/^tailwind-.*css$/.test(f))});
      }
      await page.addStyleTag({content:"body{margin:0;background:#101a30;color:white;font:14px sans-serif}#positions>div{display:flex;align-items:center;justify-content:space-between;max-width:380px;padding:3px 12px}#positions>div>span{width:65%;font-size:10px}#positions span{margin-left:2px}#switch{padding:8px}"});
      await page.addScriptTag({content:bundle});
      if (!source.includes("forecast-detail")) {
        assert.deepEqual(await page.evaluate(()=>window.cuspChecks), [0,0,0,0,30]);
      }
      for (const [index,key] of [0,1,0].entries()) {
        await page.locator('#positions[data-key="'+key+'"]').waitFor({timeout:25000}).catch(e=>{throw Error(errors.join() || String(e))});
        const rows = await page.locator("#positions [data-planet]").evaluateAll(nodes=>nodes.map(n=>[n.dataset.planet,n.textContent,n.scrollWidth-n.clientWidth]));
        assert.equal(rows.some(([name])=>name==="ASC"||name==="MC"),key===0);
        assert.ok(rows.length>=10);
        await page.locator("#real canvas").first().waitFor({ state:"attached",timeout:25000 });
        for (const [name,text,overflow] of rows) {
          const point = input[key].natal_points.find(p=>p.planet===name ||
            (name==="NORTH_NODE" && ["NODE","TRUE_NODE","DRAGON_HEAD"].includes(p.planet)) ||
            (name==="SOUTH_NODE" && ["DRAGON_TAIL","ドラゴンテール"].includes(p.planet)));
          assert.equal(text.match(/(\d+|-)ハウス/)[1],String(point?.house??"-"),text);
          assert.ok(overflow<=1);
        }
        await page.screenshot({path:"../.pytest_cache/placidus-"+(source.includes("forecast-detail")?"legacy-":"")+width+"-"+key+".png"});
        assert.deepEqual(errors,[]);
        console.log(width,key,rows.length,"OK");
        if (index===2) break;
        const button=page.locator("#switch");
        await (width<600?button.tap():button.click());
      }
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1});
