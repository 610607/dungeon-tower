// 量后期局面的每帧脚本耗时（CPU 降速 4 倍，模拟慢手机）：
//   node web/scripts/perf-late.js [页面=dist/index.html] [存档]
// 没给存档就用机器人跑 10 小时攒一份（playtest/bot.js，种子 3）。
// 每帧耗时 = 页面所有 requestAnimationFrame 回调的用时之和；×10 速，站在本层页 8 秒。
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "../..");
(async () => {
const page = path.resolve(process.argv[2] || path.join(ROOT, "dist/index.html"));
let save = process.argv[3];
if (!save) {
  save = path.join(ROOT, "dist/perf-late.json");
  if (!fs.existsSync(save)) execFileSync("node", [path.join(ROOT, "playtest/bot.js"), "600", "3"], { env: { ...process.env, SAVE_OUT: save }, stdio: "ignore" });
}
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
p.on("pageerror", e => errs.push(e.message));
await p.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__frames = [];
  let cur = null;
  window.requestAnimationFrame = f => raf(t => {
    const s = performance.now();
    try { f(t); } finally {
      const d = performance.now() - s;
      if (cur && cur.t === t) cur.d += d; else { cur = { t, d }; window.__frames.push(cur); }
    }
  });
});
await p.goto("file://" + page);
await p.waitForTimeout(3000);
await p.evaluate(s => window.__import(s), fs.readFileSync(save, "utf8"));
await p.keyboard.press("Escape");
const sp = process.env.SPEED === "1" ? null : await p.$('button:has-text("×10")');
if (sp) await sp.click().catch(() => {});
const c = await p.context().newCDPSession(p);
await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await p.waitForTimeout(1000);
await p.evaluate(() => { window.__frames.length = 0; });
await p.waitForTimeout(8000);
const d = (await p.evaluate(() => window.__frames.map(f => f.d))).sort((x, y) => x - y);
const q = k => d[Math.min(d.length - 1, Math.floor(d.length * k))].toFixed(1);
console.log(JSON.stringify({ page: path.relative(ROOT, page), frames: d.length, median_ms: q(0.5), p95_ms: q(0.95), long_50ms: d.filter(x => x > 50).length, errors: errs.length }));
await b.close();
})();
