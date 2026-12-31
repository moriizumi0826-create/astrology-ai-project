import test from "node:test"
import assert from "node:assert/strict"
import {featurePeriods,day} from "../v3/trio/v1-plan-range.mjs"
import {viewFor,readingAt} from "../v3/trio/v1-plan-view.mjs"

const at=i=>Date.UTC(2030,3*i,1)
function draw(scores,from=at(0),to=at(scores.length)){
  const p={from,to,goal:0,w:[[100,100],[100,100]],labels:["学び","挑戦"]}
  const rows=scores.map((score,i)=>({
    score,from:at(i),to:at(i+1),hit:{},days:90,
    v:i%2?[[0,0],[score-50,0]]:[[score-50,0],[0,0]]
  }))
  p.bands=featurePeriods(p,rows,at(0),at(scores.length))
  return viewFor({plans:[p],series:rows.map(r=>[r])}).plans[0]
}
const spans=p=>p.bands.map(b=>[b.from,b.to,b.sign])

test("65点以上は主因に関係なく連続期間で数え、最高点の主因を使う",()=>{
  const p=draw([65,72,65,60,70,null,66,54,64])
  assert.deepEqual(spans(p),[[at(0),at(3),1],[at(4),at(5),1],[at(6),at(7),1]])
  assert.equal(p.bands[0].axis,"挑戦")
  assert.equal(readingAt(p,at(0)).peak.r.score,72)
  assert.deepEqual(spans(draw([65,65,65])),[[at(0),at(3),1]])
})
test("70点以上も3枠に含め、65点以上の期間を最高点順に選び時系列に戻す",()=>{
  const p=draw([67.08,65.66,55,65.62,55,69.06,66.82,55,73.23,55,65.03])
  assert.deepEqual(spans(p),[[at(0),at(2),1],[at(5),at(7),1],[at(8),at(9),1]])
  assert.deepEqual(spans(draw([65,50,66,50,69,50,67])),
    [[at(2),at(3),1],[at(4),at(5),1],[at(6),at(7),1]])
})
test("70点ちょうどを含む4本は全て残し、丸め前に70点未満の5本目は除く",()=>{
  const p=draw([70,51,69.9999,51,78,51,65,75,65,51,80])
  assert.deepEqual(spans(p),[[at(0),at(1),1],[at(4),at(5),1],[at(6),at(9),1],[at(10),at(11),1]])
})
test("同点なら長い区間を優先。表示期間の外の高得点を数えない",()=>{
  const p=draw([90,67,50,68,50,69,50,67,65,50,43],at(1))
  assert.deepEqual(spans(p),[[at(3),at(4),1],[at(5),at(6),1],[at(7),at(9),1],[at(10),at(11),-1]])
})
test("1区間内の複数ピークは1枠。50点と中央値を超える山だけを不足分まで補う",()=>{
  assert.deepEqual(spans(draw([51,80,65,75,51,63,51,64.9999,51])),
    [[at(1),at(4),1],[at(7),at(8),1]])
  assert.deepEqual(spans(draw([51,61,51,60,60,51,60,51])),
    [[at(1),at(2),1],[at(3),at(5),1]])
  assert.deepEqual(spans(draw([58,58,58,58])),[])
  assert.deepEqual(spans(draw([51,52,51,51])),[[at(1),at(2),1]])
})
test("逆風は期間内最小のみ。同点なら長い帯を選び、期間外の最低点は使わない",()=>{
  assert.deepEqual(spans(draw([46,50,43,50,45])),[[at(2),at(3),-1]])
  const p=draw([40,50,45,50,45,50],at(1),at(4)+day)
  assert.deepEqual(spans(p),[[at(2),at(3),-1]])
  assert.deepEqual(spans(draw([50,45,50,45,50],at(2)-day)),[[at(3),at(4),-1]])
  assert.deepEqual(spans(draw([49.9,50,49.8])),[])
})
