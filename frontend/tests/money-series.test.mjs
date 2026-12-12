import assert from "node:assert/strict";
import test from "node:test";
import { highlights } from "../v3/money-strategy.mjs";
import { provisional } from "../v3/money-series.mjs";

test("Part 2 chart: transposed independent column check, 12 signs x 8 skills", () => {
  const names = "牡羊座 牡牛座 双子座 蟹座 獅子座 乙女座 天秤座 蠍座 射手座 山羊座 水瓶座 魚座".split(" ");
  assert.deepEqual(provisional.map(row => row[0]), names);
  const columns = [
    "738484659498", "684677485954", "555549585785", "254944684339",
    "567657957676", "349468738575", "756593778675", "744694756864",
  ];
  for (const [index, row] of provisional.entries()) {
    assert.deepEqual(row.slice(1), columns.map(col => Number(col[index])), row[0]);
  }
});

test("Only actual factors appear, including the focal pair and both signs", () => {
  const rows = [["基準",50],["水星・魚座の品位（障害）",-4],["水星・天王星 60°｜主・副天体",2],
    ["天体間の合計を±18に制限",-12],["水星・太陽 0°｜主天体と相手",3],["水星・月 60°｜主天体と相手",0]];
  const aspects = [2,4,5].map(row => ({row,points:rows[row][1],kind:row===2?"主・副天体":"主天体と相手"}));
  assert.deepEqual(highlights({score:39,rows,aspects}),[rows[4],rows[1],rows[2]]);
  assert.deepEqual(highlights({score:null,rows,aspects}),[]);
  assert.deepEqual(highlights({score:50,rows:[rows[0],rows[5]],aspects:[]}),[]);
});
