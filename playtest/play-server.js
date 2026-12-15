#!/usr/bin/env node
// 模型玩家的试玩驱动（#195）：开一个浏览器页面挂着，模型玩家用 curl 发操作。局面照常按真实时间走。
//   node playtest/play-server.js <端口> <输出目录> [phone|desktop]      先 python3 web/build.py
// 接口（GET）：
//   /look            截图存到 <输出目录>/shot-<n>.png，回图片路径、页面上的文字、是否该答题
//   /click?x=&y=     点屏幕坐标；/tap?text=  点写着这几个字的按钮或格子；/scroll?dy=
//   /wait?s=         等几秒（最多 120）
//   /quiz            回该答的题（每 5 分钟一轮）；/answer?q=<题号>&a=<答案>  交答案
//   /quit?why=       记下想关掉的原因，结束
// 标准答案在答题那一刻从局面取，写进 <输出目录>/truth.jsonl，模型玩家不读这个文件；答案写进 answers.jsonl。
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const PORT = +process.argv[2] || 8765, OUT = path.resolve(process.argv[3] || "/tmp/play"), VP = process.argv[4] || "desktop";
fs.mkdirSync(OUT, { recursive: true });
const QUIZ_EVERY = +(process.env.QUIZ_MIN || 5) * 60 * 1000;
const QS = [
  { id: "G1", q: "从上一轮答题到现在，你做了哪些操作？为什么做？" },
  { id: "G2", q: "最近一队没拦住的冒险者，是在第几层漏过去的？你觉得为什么没拦住？不知道就写不知道。" },
  { id: "G3", q: "你现在的第一层主要靠哪个反应打人？说名字，不知道就写不知道。" },
  { id: "G4", q: "你最近换上的那件道具或部下，让哪里变好了或变差了？没换过就写没换过。" },
  { id: "G5", q: "现在有没有想做但做不了的事？是什么？" },
  { id: "G6", q: "现在想不想关掉游戏？为什么？" },
];
(async () => {
  const b = await chromium.launch();
  const phone = VP === "phone";
  const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", e => errs.push(e.message));
  await p.goto("file://" + path.resolve(__dirname, "../dist/index.html"));
  await p.waitForTimeout(1500);
  // 记下战斗里的漏人和拦下，答 G2 用（不改界面，只包一层取效果的函数）
  await p.evaluate(() => {
    const G = window.__T, d = G.drainFx; window.__ev = [];
    G.drainFx = () => { const l = d(); for (const e of l) if (e.type === "escape" || e.type === "party_lost" || e.type === "party_stop") { window.__ev.push({ t: G.state.time, type: e.type, fi: e.fi }); if (window.__ev.length > 200) window.__ev.shift(); } return l; };
  });
  const t0 = Date.now();
  let shotN = 0, lastQuiz = Date.now(), round = 0, lastLogLen = 0;
  const truthNow = async () => p.evaluate(lastLen => {
    const G = window.__T, s = G.state, log = G.logGet(), m = G.metrics();
    const lost = window.__ev.filter(e => e.type === "escape").slice(-1)[0] || null;   // 逃走的那一下带层号，party_lost 不带
    const rx = {}; for (const k in s.stat || {}) { const mm = /^rxf:0:(.+)$/.exec(k); if (mm) rx[mm[1]] = s.stat[k]; }
    const topRx = Object.entries(rx).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ id, name: id, n }));
    const installs = log.filter(e => e.k === "install");
    return {
      gameT: s.time, ops: log.slice(lastLen).filter(e => !["page", "open", "away", "back"].includes(e.k)).map(e => e.k),
      pages: log.slice(lastLen).filter(e => e.k === "page").map(e => e.tab),
      lastLost: lost && { fi: lost.fi, ago: +(s.time - lost.t).toFixed(1), status: G.floorStatus(lost.fi) },
      floors: s.floors.map((f, fi) => G.floorStatus(fi)), stopRate: m.stopRate, mpm: m.magicPerMin,
      topRx, lastInstall: installs.slice(-1)[0] || null, runesAffordable: G.runesAffordable(), gold: s.magic, region: s.region, star: G.heatOf(s.region),
      logLen: log.length,
    };
  }, lastLogLen);
  const due = () => Date.now() - lastQuiz >= QUIZ_EVERY;
  const text = async () => (await p.evaluate(() => document.body.innerText)).replace(/\n{2,}/g, "\n").slice(0, 4000);
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://x"), q = Object.fromEntries(u.searchParams), send = o => { res.setHeader("content-type", "application/json; charset=utf-8"); res.end(JSON.stringify(o, null, 1)); };
    try {
      const min = +((Date.now() - t0) / 60000).toFixed(1);
      fs.appendFileSync(path.join(OUT, "actions.jsonl"), JSON.stringify({ min, path: u.pathname, q }) + "\n");
      if (u.pathname === "/look") { const f = path.join(OUT, `shot-${String(++shotN).padStart(3, "0")}.png`); await p.screenshot({ path: f }); return send({ min, shot: f, text: await text(), quizDue: due(), errors: errs.slice(-3) }); }
      if (u.pathname === "/click") { await p.mouse.click(+q.x, +q.y); await p.waitForTimeout(400); return send({ ok: true, min, quizDue: due() }); }
      if (u.pathname === "/tap") { const loc = p.getByText(q.text, { exact: false }).first(); await loc.click({ timeout: 3000 }); await p.waitForTimeout(400); return send({ ok: true, min, quizDue: due() }); }
      if (u.pathname === "/scroll") { await p.mouse.wheel(0, +q.dy || 300); await p.waitForTimeout(300); return send({ ok: true }); }
      if (u.pathname === "/wait") { await p.waitForTimeout(Math.min(120, +q.s || 5) * 1000); return send({ ok: true, min, quizDue: due() }); }
      if (u.pathname === "/quiz") {
        round++; lastQuiz = Date.now();
        const tr = await truthNow(); lastLogLen = tr.logLen;
        fs.appendFileSync(path.join(OUT, "truth.jsonl"), JSON.stringify({ round, min, ...tr }) + "\n");
        return send({ round, min, questions: QS.map((x, i) => ({ n: i + 1, q: x.q })), note: "每题调一次 /answer?q=题号&a=答案" });
      }
      if (u.pathname === "/answer") { fs.appendFileSync(path.join(OUT, "answers.jsonl"), JSON.stringify({ round, min, id: QS[+q.q - 1]?.id, a: q.a }) + "\n"); return send({ ok: true }); }
      if (u.pathname === "/quit") { fs.appendFileSync(path.join(OUT, "answers.jsonl"), JSON.stringify({ round, min, id: "quit", a: q.why || "" }) + "\n"); send({ ok: true, min }); fs.writeFileSync(path.join(OUT, "log.json"), JSON.stringify(await p.evaluate(() => window.__T.logGet()))); await b.close(); process.exit(0); }
      res.statusCode = 404; send({ err: "没有这个接口" });
    } catch (e) { send({ err: String(e.message || e).slice(0, 300) }); }
  });
  srv.listen(PORT, () => console.log("ready", PORT));
})();
