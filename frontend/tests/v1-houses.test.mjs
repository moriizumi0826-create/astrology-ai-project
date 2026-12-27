import {test} from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {natalHouse,solarHouse} from "../src/v1-houses.mjs"
import {birth} from "../src/v1-plan-core.mjs"
import {initialBirth} from "../src/v1-profile.mjs"
import {stays} from "../src/v1-money-score.mjs"

test("出生木星と0度跨ぎ、同星座別室・隣星座同室、各室の開始点は丸めない",()=>{
  const p=initialBirth
  const sky=new Float32Array(readFileSync(new URL("../public/v1-plan/sky.bin",import.meta.url)).buffer)
  const {cusps,solar,ranges}=birth(sky,p.date,p.time,p.latitude,p.longitude)
  const j=ranges[5][0]
  assert.ok(Math.abs(j-273.146)<.001)
  assert.equal(natalHouse(j,cusps),10)
  assert.equal(solarHouse(j,solar),5)
  for(const [i,x] of [[0,359.32371],[9,269.6088],[10,292.2569]])assert.ok(Math.abs(cusps[i]-x)<.0001)
  for(const [i,x] of cusps.entries()){
    assert.equal(natalHouse(x,cusps),i+1)
    assert.equal(natalHouse(x-1e-8,cusps),i||12)
    assert.equal(natalHouse(x+1e-8,cusps),i+1)
  }
  assert.deepEqual([359,359.9,0,360,269.8,273,295].map(x=>natalHouse(x,cusps)),[12,1,1,1,10,10,11])
  // 2030-08-03 noon Saturn is just before the third cusp even at Float32 precision.
  const saturn=sky[(Date.UTC(2030,7,3)-Date.UTC(1952,0,1))/86400000*44+24+2*6]
  assert.equal(natalHouse(saturn,cusps),2)
  assert.equal(natalHouse(0,null),null)
  assert.equal(solarHouse(0,null),null)
})

test("滞在は方式を混ぜず、同じ天体集合だけ合流。片方が成立しない組はその関連度を使わない",()=>{
  const one=[,,,,,2,2,3,3,4],two=[,,,,,1,1,5,6,6]
  assert.deepEqual(stays([one,two]),[
    {group:[5,6],houses:[2,1]},{group:[7,8],houses:[3]},{group:[8,9],houses:[6]}])
  assert.deepEqual(stays([]),[])
})
