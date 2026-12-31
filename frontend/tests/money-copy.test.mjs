import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { profileFor } from "../v3/money-profile.mjs";
import { skillCopies, skillCopy } from "../v3/money-copy.mjs";

const catalog = JSON.parse(readFileSync(new URL("../v3/money-meanings.json", import.meta.url), "utf8"));

function sample(scores) {
  return catalog.map((a, i) => ({
    name: a.name,
    score: scores[i],
    items: a.items.map(item => ({ ...item, score: scores[i] })),
  }));
}

test("All 15 money types provide a natural 2-sentence summary without scoring jargon", () => {
  const seen = new Set();
  for (let mask = 1; mask < 16; mask++) {
    const scores = catalog.map((_, i) => (mask & (1 << i) ? 75 : 55));
    const p = profileFor(sample(scores));
    assert(p?.summary, `missing summary for mask ${mask}`);
    assert.match(p.summary, /。$/);
    assert.doesNotMatch(p.summary, /点差|同点|弱点|undefined|一つ決め/);
    seen.add(p.summary);
  }
  assert.equal(seen.size, 15);
});

test("All 26 skills have distinct, natural strength, watch, and hint copy without homework tone", () => {
  const allNames = catalog.flatMap(a => a.items.map(i => i.name));
  assert.equal(allNames.length, 26);
  for (const name of allNames) {
    assert(Object.hasOwn(skillCopies, name), `missing skillCopy for ${name}`);
    const copy = skillCopy(name);
    for (const key of ["strength", "watch", "hint"]) {
      assert(copy[key]?.length >= 25, `${name}.${key} too short`);
      assert.match(copy[key], /。$/, `${name}.${key} should end with 。`);
      assert.doesNotMatch(
        copy[key],
        /一つ書き出|確かめること|ないように。|主な加点|主な減点|第\d+室|undefined/,
        `${name}.${key} contains disallowed phrasing`,
      );
    }
    assert.notEqual(copy.strength, copy.watch, name);
    assert.notEqual(copy.strength, copy.hint, name);
    assert.notEqual(copy.watch, copy.hint, name);
  }
});

test("V3 money-result omits evidence ledger and scoring method accordions", () => {
  const resultSrc = readFileSync(new URL("../v3/money-result.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(resultSrc, /星の根拠・計算の内訳を見る|星の根拠・採点方法を見る|class="ledger"|class="method"/);
});
