#!/usr/bin/env node
// 长局机器人：按 playtest/policy.js 的打法跑若干真实小时（局内秒 / 1800），打完五区自己升档。
// 每 20 分钟记一行（边跑边写），写到 docs/design/data/longrun/seed-<种子>.csv，给 curves.py 画时间表用。
//   node docs/design/tools/longrun.js <小时> <种子>
const fs = require("fs"), path = require("path");
const R = path.resolve(__dirname, "../../..");
const DATA = JSON.parse(fs.readFileSync(process.env.TOWER_JSON || R + "/content/tower.json", "utf8"));   // TOWER_JSON：拿另一份内容表对照
const { createGame } = require(R + "/playtest/core.js");
const HOURS = +process.argv[2] || 60, SEED = +process.argv[3] || 7;
const g = createGame(DATA, null, { seed: SEED });
const act = require(R + "/playtest/policy.js")(g, DATA, { pick: process.env.LONGRUN_PICK || "score", btal: process.env.LONGRUN_BTAL !== "0", tryEvery: 150, seed: SEED });   // 默认点层主专精（LONGRUN_BTAL=0 不点，12-17 以前的读数是不点的）；LONGRUN_PICK=try：会试装的打法
const head = ["hours", "tier", "region", "opened", "cleared", "star", "total_gold", "talent_lv", "floors", "packs", "stop_rate", "items", "mobs", "glyphs"];
const out = process.env.LONGRUN_OUT || path.resolve(__dirname, "../data/longrun");   // LONGRUN_OUT：试数时写到别处，不盖提交的读数
fs.mkdirSync(out, { recursive: true });
const file = `${out}/seed-${SEED}.csv`;
fs.writeFileSync(file, head.join(",") + "\n");
let n = 0;
const N = HOURS * 1800 * 10;
for (let t = 0; t < N; t++) {
  g.step(0.1); g.drainFx();
  if (t % 150 === 0) {
    act();
    const s = g.state;
    if (!s.raid && (s.tierMax || 0) > (s.tier || 0) && (s.cleared || []).length >= DATA.regions.length) g.setTier((s.tier || 0) + 1);
  }
  if (t % 6000 === 5999) {
    const s = g.state, m = g.metrics();
    n++;
    fs.appendFileSync(file, [+(s.time / 1800).toFixed(2), s.tier || 0, DATA.regions.findIndex(r => r.id === s.region), s.open.length, (s.cleared || []).length,
      g.heatOf(s.region), Math.round(s.totalMagic), Object.values(s.runes || {}).reduce((a, b) => a + b, 0), s.floors.length, s.packsGot,
      +(m.stopRate || 0).toFixed(3), s.items.length, s.mobs.length, (s.glyphs || []).length].join(",") + "\n");
  }
}
console.log(`种子 ${SEED}：${HOURS} 小时，${n} 行`);
