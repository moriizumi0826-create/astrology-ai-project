import test from "node:test";
import assert from "node:assert/strict";
import { fortuneNote } from "../v3/money-fortune.mjs";

const signs = "牡羊座 牡牛座 双子座 蟹座 獅子座 乙女座 天秤座 蠍座 射手座 山羊座 水瓶座 魚座".split(" ");
const rulers = "火星 金星 水星 月 太陽 水星 金星 火星 木星 土星 土星 木星".split(" ");

test("Every house and route gives a short example followed by a check, with optional evidence",()=>{
  const examples = new Set();
  for (let house=1; house<=12; house++) for (let via=1; via<=12; via++) {
    const pof = Object.freeze({daytime:via%2===0,house,ruler_house:via,sign:signs[house-1],ruler:rulers[house-1]});
    const view = fortuneNote(pof);
    const example = view.match(/<p>(.+)<\/p>/)[1];
    assert(example.length<=90 && example.split("。")[1].length>0);
    assert.doesNotMatch(example,/必ず|当選|賭け|POF|支配星|第\d+室|undefined/);
    assert(view.includes("採点外") && view.includes("<details><summary>"));
    assert(view.includes("（POF）は第"+house+"室"));
    assert(view.includes(pof.sign+"の支配星・"+pof.ruler+"は第"+via+"室"));
    assert(view.includes(pof.daytime?"ASC＋月−太陽":"ASC＋太陽−月"));
    examples.add(example);
  }
  assert.equal(examples.size,144);
});

test("Missing, incomplete and invalid POF data produce no note",()=>{
  const value={daytime:false,house:11,ruler_house:3,sign:"牡牛座",ruler:"金星"};
  for (const data of [undefined,null,{},...Object.keys(value).map(key=>({...value,[key]:undefined})),
    {...value,house:13},{...value,ruler_house:0},{...value,ruler_house:1.2},
    {...value,daytime:"false"},{...value,ruler:"<b>"},{...value,sign:"<b>"}])
    assert.equal(fortuneNote(data),"");
});
