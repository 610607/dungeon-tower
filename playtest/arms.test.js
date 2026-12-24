// 调数对照工具（docs/design/tools/arms.js，#334）：数没变时逐个种子一模一样，旋钮表对得上内容表。
// node --test playtest/arms.test.js
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
require("./core.js");
const { spots, setKnob, knobs, runAll, pair } = require("../docs/design/tools/arms.js");
const DATA = () => JSON.parse(fs.readFileSync(path.join(__dirname, "../content/tower.json"), "utf8"));

test("旋钮表里每一行都指得到数，现在的数在上下限里", () => {
  const D = DATA(), ks = knobs();
  assert.ok(ks.length);
  for (const k of ks) for (const [o, x] of spots(D, k.p)) assert.ok(k.min <= o[x] && o[x] <= k.max && k.min < k.max, `${k.p} 现在 ${o[x]}，上下限 ${k.min}–${k.max}`);
});

test("路径写错要报出来，* 改到每一项", () => {
  const D = DATA();
  assert.throws(() => spots(D, "balance.nope"));
  assert.throws(() => spots(D, "nope.x"));
  assert.throws(() => spots(D, "balance.tier_curve"));
  setKnob(D, "regions.*.pack_cd", 77);
  assert.ok(D.regions.every(r => r.pack_cd === 77));
});

test("同种子同一套数一模一样，换了数能看出来，跑不了的记成报错", async () => {
  const job = (seed, set) => ({ seed, set, hours: 0.1, pick: "score" }), seeds = [7, 17];
  const rs = await runAll([...seeds.map(s => job(s, {})), ...seeds.map(s => job(s, { "balance.glyph_p": DATA().balance.glyph_p })), ...seeds.map(s => job(s, { "balance.item_dmg_k": 1.2 })), ...seeds.map(s => job(s, { "balance.nope": 1 }))], 2);
  const [base, same, slow, bad] = [0, 2, 4, 6].map(i => rs.slice(i, i + 2));
  assert.equal(pair(base, same).verdict, "没反应");
  assert.equal(pair(base, slow).same, 0);
  assert.equal(pair(base, bad).verdict, "报错");
});

test("判定：十倍算崩，差得一致算有影响，忽高忽低算看不出", () => {
  const run = (...t) => t.map((total, i) => ({ total, state: `${i}:${total}`, clears: [] })), base = run(100, 200, 300, 400);
  assert.equal(pair(base, run(2000, 4000, 6000, 8000)).verdict, "崩");
  assert.equal(pair(base, run(150, 310, 440, 610)).verdict, "有影响");
  assert.equal(pair(base, run(200, 100, 600, 200)).verdict, "看不出");
});
