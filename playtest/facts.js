// 事实记录的样本（docs/facts.md）：同一个种子挂一段，开着记录，把事实写成一份 JSON，带回放要的头。
//   node playtest/facts.js [秒=120] [种子=7] [输出=dist/facts-sample.json]
// 头里记：游戏提交号、引擎版本、种子、步长、时长；同样的头再跑一遍，事实逐条相同（脚本自己核一遍）。
const fs = require("fs"), path = require("path"), cp = require("child_process");
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/tower.json"), "utf8"));
const RS = require("./core.js");
const SEC = +(process.argv[2] || 120), SEED = +(process.argv[3] || 7);
const OUT = process.argv[4] || path.join(__dirname, "../dist/facts-sample.json");
const DT = 0.1;

function run() {
  const g = RS.createGame(DATA, null, { seed: SEED, now: 1e12 });
  g.setTrace(true);
  const facts = [];
  for (let i = 0; i < SEC / DT; i++) { g.step(DT); g.drainFx(); if (i % 50 === 49) facts.push(...g.drainTrace()); }
  facts.push(...g.drainTrace());
  const s = g.state;
  const end = { time: s.time, magic: s.magic, stopped: s.parties_stopped, lost: s.parties_lost };
  g.free && g.free();
  return { facts, end };
}

const a = run(), b = run();
if (JSON.stringify(a) !== JSON.stringify(b)) { console.error("同样的输入两遍事实不一样"); process.exit(1); }
const git = (() => { try { return cp.execSync("git rev-parse --short HEAD", { cwd: __dirname }).toString().trim(); } catch (e) { return null; } })();
const engine = (fs.readFileSync(path.join(__dirname, "../core/Cargo.toml"), "utf8").match(/engine = \{[^}]*rev = "([^"]+)"/) || [])[1] || "local";
const count = {};
for (const f of a.facts) count[f.type] = (count[f.type] || 0) + 1;
const out = { head: { game: git, engine, seed: SEED, dt: DT, seconds: SEC, now: 1e12, input: "不操作，开局配置挂机" }, end: a.end, count, facts: a.facts };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`事实 ${a.facts.length} 条 → ${OUT}`);
console.log(Object.entries(count).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join("，"));
