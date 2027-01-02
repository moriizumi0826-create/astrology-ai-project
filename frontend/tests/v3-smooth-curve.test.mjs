import test from "node:test"
import assert from "node:assert/strict"
import {evalSmoothY,smoothPath} from "../v3/trio/smooth-curve.mjs"

test("smoothPath creates cubic curves passing through all points without overshoot",()=>{
  const pts=[[0,100],[50,40],[100,40],[150,90],[200,20]]
  const d=smoothPath(pts)
  assert.match(d,/^M 0\.0 100\.0 C /)
  assert.ok(d.includes("200.0 20.0"))

  // Exact interpolation at every knot
  for(const [x,y] of pts){
    assert.ok(Math.abs(evalSmoothY(pts,x)-y)<1e-6)
  }

  // Monotonicity / no overshoot on flat segment [50..100]
  for(let x=50;x<=100;x+=5){
    assert.ok(Math.abs(evalSmoothY(pts,x)-40)<1e-6)
  }

  // No overshoot beyond global min/max
  for(let x=0;x<=200;x+=2){
    const y=evalSmoothY(pts,x)
    assert.ok(y>=20-1e-6&&y<=100+1e-6,`overshoot at x=${x}: y=${y}`)
  }
})
