import assert from "node:assert/strict";
import test from "node:test";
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
