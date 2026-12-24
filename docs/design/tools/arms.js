#!/usr/bin/env node
// 调数对照（#334）：几套数用同一批种子跑长局机器人，逐个种子相减。只出读数，不改数值表。读数和用法见 docs/design/74-knob-extremes.md。
//   node docs/design/tools/arms.js compare balance.glyph_p=0.08 [更多 旋钮=值…]   一套改动对现在的数
//   node docs/design/tools/arms.js extremes [旋钮…]                              plan/knobs.csv 里每个旋钮取最小、最大各跑一套
// 选项：--hours=4 真实小时；--seeds=8 种子数（extremes 默认 4）；--pick=score|try 打法（try 会试装，慢约 4 倍）；--jobs=核数；--out=目录
// 旋钮写 tower.json 里的路径，数组用下标（balance.tier_curve.1），* 是每一项（regions.*.pack_cd）。
// 输出：runs.jsonl 一局一行；extremes 另写 extremes.csv。
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { Worker, isMainThread, parentPort } = require("worker_threads");
const R = path.resolve(__dirname, "../../..");
const CONTENT = R + "/content/tower.json", POLICY = R + "/playtest/policy.js";
const FAIL = 10;   // 金币差到几倍算“崩”
const hash = s => crypto.createHash("sha1").update(s).digest("hex").slice(0, 8);

// 路径指到的每个数：[所在对象, 键]
function spots(data, p) {
  let at = [[{ root: data }, "root"]];
  for (const k of p.split(".")) at = at.flatMap(([o, x]) => { const v = o[x]; if (v == null || typeof v !== "object") return []; return k === "*" ? Object.keys(v).map(i => [v, i]) : [[v, k]]; });
  if (!at.length || at.some(([o, k]) => typeof o[k] !== "number")) throw new Error(`旋钮 ${p} 在 tower.json 里不是数`);
  return at;
}
const setKnob = (data, p, v) => { for (const [o, k] of spots(data, p)) o[k] = v; };
const knobs = () => fs.readFileSync(R + "/docs/design/plan/knobs.csv", "utf8").trim().split("\n").slice(1).map(l => { const [p, min, max, say] = l.split(","); return { p, min: +min, max: +max, say }; });

function play({ set, seed, hours, pick }) {
  const D = JSON.parse(fs.readFileSync(CONTENT, "utf8"));
  for (const [p, v] of Object.entries(set)) setKnob(D, p, v);
  const { createGame } = require(R + "/playtest/core.js");
  const perHour = Math.round(3600 * D.balance.time_scale * 10);
  const g = createGame(D, null, { seed }), act = require(POLICY)(g, D, { btal: true, pick, tryEvery: 150, seed });
  const gold = [], clears = [];
  for (let t = 0, N = Math.round(hours * perHour); t < N; t++) {
    g.step(0.1); g.drainFx();
    if (t % 150) continue;
    act();
    const s = g.state;
    if (!s.raid && (s.tierMax || 0) > (s.tier || 0) && (s.cleared || []).length >= D.regions.length) g.setTier((s.tier || 0) + 1);
    const n = (s.tier || 0) * D.regions.length + (s.cleared || []).length;
    while (clears.length < n) clears.push(+(t / perHour).toFixed(2));
    if (t % perHour === 0 && t) gold.push(Number(s.totalMagic));
  }
  const s = g.state, total = Number(s.totalMagic);
  if (!Number.isFinite(total) || total < 0 || !Number.isFinite(Number(s.dust))) throw new Error(`金币或魔石不是正常的数：${total}、${s.dust}`);
  return { total, gold, clears, dust: Number(s.dust), souls: Number(s.souls || 0), glyphs: (s.glyphs || []).length, items: s.items.length, state: hash(JSON.stringify(s)) };
}

// 一批局分给几个线程，按给的顺序交回
function runAll(jobs, n, onDone) {
  process.env.TOWER_NO_BUILD = "1";
  const out = Array(jobs.length); let next = 0;
  return Promise.all(Array.from({ length: Math.min(n, jobs.length) }, () => new Promise((ok, bad) => {
    const w = new Worker(__filename), give = () => next < jobs.length ? w.postMessage([next, jobs[next++]]) : w.terminate().then(() => ok());
    w.on("message", ([i, r]) => { out[i] = r; onDone && onDone(r); give(); });
    w.on("error", bad); give();
  }))).then(() => out);
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
const T95 = [0, 12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.1, 2.09, 2.09];
// 一组差的平均和 95% 范围
function range(d) { const m = mean(d), e = d.length > 1 ? (T95[d.length - 1] || 2) * sd(d) / Math.sqrt(d.length) : Infinity; return { m, lo: m - e, hi: m + e, sd: d.length > 1 ? sd(d) : NaN }; }

// 同种子的两批局逐个比：金币比取对数再平均
function pair(base, arm) {
  const err = arm.filter(r => r.error);
  if (err.length) return { verdict: "报错", note: err[0].error, same: 0 };
  const lg = arm.map((r, i) => Math.log(Math.max(1, r.total) / Math.max(1, base[i].total)));
  const same = arm.filter((r, i) => r.state === base[i].state).length;
  const g = range(lg), k = Math.exp(g.m);
  const loose = Math.sqrt(sd(base.map(r => Math.log(Math.max(1, r.total)))) ** 2 + sd(arm.map(r => Math.log(Math.max(1, r.total)))) ** 2);
  const verdict = same === arm.length ? "没反应" : k >= FAIL || k <= 1 / FAIL ? "崩" : g.lo > 0 || g.hi < 0 ? "有影响" : "看不出";
  return { verdict, k, lo: Math.exp(g.lo), hi: Math.exp(g.hi), sd: g.sd, loose, same, clears: mean(arm.map((r, i) => r.clears.length - base[i].clears.length)) };
}
module.exports = { spots, setKnob, knobs, runAll, pair, range };

async function main() {
  const args = process.argv.slice(2), opt = {}, rest = [];
  for (const a of args) { const m = a.match(/^--(\w+)=(.*)$/); if (m) opt[m[1]] = m[2]; else rest.push(a); }
  const mode = rest.shift(), D = JSON.parse(fs.readFileSync(CONTENT, "utf8"));
  if (mode !== "compare" && mode !== "extremes" || mode === "compare" && !rest.length) { console.error(fs.readFileSync(__filename, "utf8").split("\n").slice(1, 8).join("\n")); process.exit(2); }
  const hours = +(opt.hours || 4), ns = +(opt.seeds || (mode === "extremes" ? 4 : 8)), pick = opt.pick || "score", n = +(opt.jobs || os.cpus().length);
  if (!(ns >= 2) || !(hours > 0)) throw new Error("--seeds 至少 2，--hours 要大于 0");
  const seeds = Array.from({ length: ns }, (_, i) => 7 + 10 * i);
  const arms = [{ id: "现在的数", set: {} }];
  if (mode === "compare") {
    const set = {};
    for (const a of rest) { const [p, v] = a.split("="); spots(D, p); if (v === undefined || v === "" || !Number.isFinite(+v)) throw new Error(`${a}：要写成 旋钮=数`); set[p] = +v; }
    arms.push({ id: rest.join(" "), set });
  } else {
    const all = knobs(), list = rest.length ? rest.map(p => all.find(k => k.p === p) || (() => { throw new Error(`plan/knobs.csv 里没有 ${p}`); })()) : all;
    for (const k of list) for (const end of ["min", "max"]) if (spots(D, k.p).some(([o, x]) => o[x] !== k[end])) arms.push({ id: `${k.p}=${k[end]}`, set: { [k.p]: k[end] }, k, end });
  }
  require(R + "/playtest/core.js");   // 先编好核心，线程里不再编
  const ver = { content: hash(fs.readFileSync(CONTENT)), policy: hash(fs.readFileSync(POLICY)), core: hash(fs.readFileSync(R + "/core/target/wasm32-unknown-unknown/release/tower.wasm")) };
  const out = path.resolve(opt.out || path.join(os.tmpdir(), "tower-arms")); fs.mkdirSync(out, { recursive: true });
  const jobs = arms.flatMap(a => seeds.map(seed => ({ arm: a.id, set: a.set, seed, hours, pick })));
  let done = 0; const t0 = Date.now();
  const rs = await runAll(jobs, n, () => { if (++done % 20 === 0) console.error(`${done} / ${jobs.length} 局，${((Date.now() - t0) / 1000).toFixed(0)} 秒`); });
  fs.writeFileSync(out + "/runs.jsonl", rs.map(r => JSON.stringify({ ...ver, ...r })).join("\n") + "\n");
  const of = i => rs.slice(i * ns, (i + 1) * ns), base = of(0);
  if (base.some(r => r.error)) throw new Error("现在的数就跑不完：" + base.find(r => r.error).error);
  const f = x => x >= 100 ? x.toFixed(0) : x.toPrecision(2);
  console.log(`${hours} 小时 × ${ns} 个种子，打法 ${pick}，内容 ${ver.content}，机器人 ${ver.policy}，核心 ${ver.core}`);
  if (mode === "compare") {
    const arm = of(1), p = pair(base, arm);
    if (p.verdict === "报错") return console.log("报错：" + p.note);
    console.log("种子  金币 现在 → 改后（倍数）  打完的区 现在 → 改后");
    arm.forEach((r, i) => console.log(`${String(r.seed).padStart(4)}  ${base[i].total.toExponential(2)} → ${r.total.toExponential(2)}（×${f(r.total / base[i].total)}）  ${base[i].clears.length} → ${r.clears.length}`));
    console.log(`金币 ×${f(p.k)}，95% 范围 ×${f(p.lo)} 到 ×${f(p.hi)}：${p.verdict}。对数差的标准差 ${p.sd.toFixed(2)}，不按种子配对是 ${p.loose.toFixed(2)}`);
    const T = Math.max(...base.concat(arm).map(r => r.clears.length));
    for (let k = 0; k < T; k++) {
      const both = arm.map((r, i) => [base[i].clears[k], r.clears[k]]).filter(([a, b]) => a != null && b != null), c = range(both.map(([a, b]) => b - a));
      const cnt = a => a.filter(r => r.clears[k] != null).length;
      console.log(`打完第 ${k + 1} 区：${cnt(base)} → ${cnt(arm)} 局` + (both.length > 1 ? `；两边都到的 ${both.length} 局，晚 ${c.m.toFixed(2)} 小时（${c.lo.toFixed(2)} 到 ${c.hi.toFixed(2)}）` : ""));
    }
  } else {
    const rows = arms.slice(1).map((a, i) => ({ a, p: pair(base, of(i + 1)) }));
    const now = k => [...new Set(spots(D, k.p).map(([o, x]) => o[x]))].join("/");
    const cols = ({ a, p }) => [a.k.p, now(a.k), a.end === "min" ? "最小" : "最大", a.k[a.end], p.verdict, ...(p.verdict === "报错" ? ["", "", "", "", p.same] : [f(p.k), f(p.lo), f(p.hi), p.clears.toFixed(2), p.same]), a.k.say];
    const head = ["旋钮", "现在", "取", "值", "判定", "金币倍数", "下限", "上限", "打完的区差", "一模一样的局", "说明"];
    fs.writeFileSync(out + "/extremes.csv", [head, ...rows.map(cols)].map(r => r.join(",")).join("\n") + "\n");
    for (const v of ["报错", "崩", "没反应", "有影响", "看不出"]) {
      const l = rows.filter(r => r.p.verdict === v); if (!l.length) continue;
      console.log(`\n${v}（${l.length}）`);
      for (const { a, p } of l) console.log(`  ${a.id}（现在 ${now(a.k)}，${a.k.say}）` + (v === "报错" ? p.note : v === "没反应" ? "" : ` 金币 ×${f(p.k)}（${f(p.lo)} 到 ${f(p.hi)}）`));
    }
  }
  console.log(`读数在 ${out}`);
}

if (!isMainThread) parentPort.on("message", ([i, job]) => {
  let r; try { r = { ...job, ...play(job) }; } catch (e) { r = { ...job, error: String(e && e.message || e) }; }
  parentPort.postMessage([i, r]);
});
else if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
