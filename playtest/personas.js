#!/usr/bin/env node
// 性格机器人（#194）：四种打法各跑若干真实小时，量体验目标表（docs/design/00b-goals.md）里机器人管的几条。
//   node playtest/personas.js [小时=20] [种子=7,17,27,37,47] [输出=docs/design/data/goals/personas.json]
// 局内秒 = 真实秒 × time_scale（1 倍速）。每次“回来”调一次 policy.js 的 act()，前后各看一眼局面。
const fs = require("fs"), path = require("path");
const R = path.resolve(__dirname, "..");
const DATA = JSON.parse(fs.readFileSync(R + "/content/tower.json", "utf8"));
const { createGame } = require("./core.js");
const makeBot = require("./policy.js");
const HOURS = +process.argv[2] || 20;
const SEEDS = (process.argv[3] || "7,17,27,37,47").split(",").map(Number);
const OUT = process.argv[4] || path.join(R, "docs/design/data/goals/personas.json");
const TS = DATA.balance.time_scale || 1;
const realMin = s => s / TS / 60;

// 四种性格：回来的间隔（真实分钟）和换装的看法
const PERSONAS = [
  { id: "busy", name: "勤快", every: 1, pick: "score" },
  { id: "idle", name: "挂机", every: 30, pick: "score" },
  // 回来以后不是只点一下：待 stay 分钟，每分钟操作一次（第二轮加的，见 37-goals-round2.md）
  { id: "idle3", name: "挂机，回来待 3 分钟", every: 30, stay: 3, pick: "score" },
  { id: "rarity", name: "只看稀有度", every: 5, pick: "rar" },
  { id: "chain", name: "研究连锁", every: 5, pick: "try" },
];
// 战斗里自己冒出来的效果；其余的都是玩家操作引出的
const COMBAT = new Set("party react hit pulse boss_atk mob_atk settle party_stop cast boss_skill v_atk mob_down revive lord_raise boss_down escape party_lost skip vskill door down drop souls pickup sac raid_snapshot pack_drop pack_up goal ladder heat_back raid_win region_open feat".split(" "));
const NEW_THING = new Set(["rune", "install", "dig", "slot", "levelup"]);

function run(P, seed) {
  const g = createGame(DATA, null, { seed });
  const act = makeBot(g, DATA, { pick: P.pick, seed });
  const stepsPer = Math.round(P.every * 60 * TS / 0.1), perMin = Math.round(60 * TS / 0.1), stay = (P.stay || 1) * perMin, N = Math.round(HOURS * 3600 * TS / 0.1);
  const visits = [], newT = [], clears = [];
  let firstReact = null, rx = 0, tier0 = 0, lastCleared = 0;
  const tryAt = n => { const r = g.heatTry(g.heatOf(g.state.region)); return { rate: r.rate, mpm: r.magicPerMin }; };
  let nextTry = 0;
  for (let t = 0; t < N; t++) {
    g.step(0.1);
    if (t % 10 === 9 || t % stepsPer === 0) for (const e of g.drainFx()) if (e.type === "react") { rx++; if (firstReact == null) firstReact = realMin(g.state.time); }
    if (t % stepsPer >= stay || t % stepsPer % perMin !== 0) continue;
    const s = g.state, mins = realMin(s.time);
    // 试跑看收益：勤快每 5 分钟才看一次，免得太慢
    const look = !s.raid && mins >= nextTry;
    const before = look ? tryAt() : null;
    act();
    if (!s.raid && (s.tierMax || 0) > (s.tier || 0) && (s.cleared || []).length >= DATA.regions.length) g.setTier((s.tier || 0) + 1);
    const types = {};
    for (const e of g.drainFx()) { if (e.type === "react") rx++; if (!COMBAT.has(e.type)) types[e.type] = (types[e.type] || 0) + 1; }
    const after = look && !g.state.raid ? tryAt() : null;
    if (look) nextTry = mins + 5;
    const ops = Object.keys(types);
    if (ops.some(k => NEW_THING.has(k))) newT.push(mins);
    visits.push({ m: +mins.toFixed(1), ops, before, after });
    const sc = (g.state.cleared || []).length;
    if ((g.state.tier || 0) > tier0) { clears.push({ tier: tier0, h: +(mins / 60).toFixed(2) }); tier0 = g.state.tier; }
    lastCleared = sc;
  }
  const s = g.state;
  return { persona: P.id, seed, hours: HOURS, gold: Number(s.totalMagic), tier: s.tier || 0, cleared: (s.cleared || []).length, region: DATA.regions.findIndex(r => r.id === s.region), star: g.heatOf(s.region), firstReact, rx, clears, newT, visits };
}

const gap = (ts, from, to) => { const l = ts.filter(x => x >= from && x < to); let m = 0, p = from; for (const x of l) { m = Math.max(m, x - p); p = x; } return Math.max(m, to - p); };
const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
const pct = (n, d) => d ? Math.round(n / d * 100) : null;

const runs = [];
const ONLY = process.env.PERSONAS ? process.env.PERSONAS.split(",") : null;   // 只跑其中几种（读数表不全，只看单局输出）
for (const P of PERSONAS.filter(p => !ONLY || ONLY.includes(p.id))) for (const seed of SEEDS) {
  const t0 = Date.now(); const r = run(P, seed); runs.push(r);
  console.error(`${P.name} 种子 ${seed}：${((Date.now() - t0) / 1000).toFixed(0)} 秒，档 ${r.tier} 区 ${r.region} 星 ${r.star}，累计金币 ${r.gold.toExponential(2)}`);
}
// 读数
const by = id => runs.filter(r => r.persona === id);
const sum = {};
for (const P of PERSONAS) {
  if (!by(P.id).length) continue;
  const rs = by(P.id), vs = rs.flatMap(r => r.visits);
  const withOps = vs.filter(v => v.ops.length), withUse = vs.filter(v => v.ops.some(k => k !== "pack_open"));
  const tried = vs.filter(v => v.before && v.after);
  const gain = tried.filter(v => v.after.rate > v.before.rate || v.after.mpm > v.before.mpm * 1.02);
  const swaps = tried.filter(v => v.ops.includes("install"));
  const felt = swaps.filter(v => Math.abs(v.after.rate - v.before.rate) >= 5 || Math.abs(v.after.mpm / Math.max(1, v.before.mpm) - 1) >= 0.05);
  sum[P.id] = {
    name: P.name, every: P.every, pick: P.pick,
    visits: vs.length,
    G1_any: pct(withOps.length, vs.length), G1_use: pct(withUse.length, vs.length), G1_gain: pct(gain.length, tried.length),
    G3_firstReactMin: med(rs.map(r => r.firstReact)),
    G4_felt: pct(felt.length, swaps.length), G4_swaps: swaps.length,
    G5_gap1h: med(rs.map(r => gap(r.newT, 0, 60))), G5_gapAfter: med(rs.map(r => gap(r.newT, 60, HOURS * 60))),
    gold: rs.map(r => r.gold), cleared: rs.map(r => r.tier * DATA.regions.length + r.cleared), star: rs.map(r => r.star),
    clearNormalH: rs.map(r => (r.clears.find(c => c.tier === 0) || {}).h ?? null),
  };
}
if (ONLY) { console.log(JSON.stringify(sum, null, 1)); process.exit(0); }
sum.G6 = SEEDS.map((seed, i) => +(sum.idle.gold[i] / sum.busy.gold[i]).toFixed(2));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ hours: HOURS, seeds: SEEDS, summary: sum }, null, 1) + "\n");
if (process.env.RAW_OUT) fs.writeFileSync(process.env.RAW_OUT, JSON.stringify(runs));
console.log(JSON.stringify(sum, null, 1));
