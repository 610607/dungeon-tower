// 调试用的后期存档（设计者 12-16“调试时需要一个后期稳定存档”）：机器人照常玩 N 分钟（默认 40 小时），
// 存成 web/preview/late.save。存档时间记成 0、读的时候也按 0 读，不算离线收益，每次读进来都是同一个局面。
// 试玩页（--dev 打包）设置里“读后期存档”读它。存档版本变了（SAVE_VERSION 加一）就重出：
// node playtest/late-save.js [分钟=2400] [种子=7]
const fs = require("fs"), path = require("path");
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/tower.json"), "utf8"));
const { createGame } = require("./core.js");
const MIN = +(process.argv[2] || 2400), SEED = +(process.argv[3] || 7);
const g = createGame(DATA, null, { seed: SEED });
const act = require("./policy.js")(g, DATA, { btal: true });
// 机器人每 15 秒想一次；8 小时以后东西多了想一次很慢，改成每分钟一次
for (let t = 0; t < MIN * 600; t++) {
  g.step(0.1); g.drainFx();
  if (t % (t < 8 * 36000 ? 150 : 600) === 0) act();
  if (t % 36000 === 35999) console.log(`${(t + 1) / 36000} 小时`);
}
const out = path.join(__dirname, "../web/preview/late.save");
fs.writeFileSync(out, g.exportSave(0));
const s = g.state;
console.log(`${out}：${Math.round(s.time / 3600)} 小时，${s.floors.length} 层，地区 ${s.region}，金币 ${s.magic}`);
