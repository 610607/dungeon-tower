#!/usr/bin/env node
// 魔物培育的试玩驱动：开一个页面挂着，模型玩家用 curl 操作，按真实时间走，坐标是截图上的像素。
//   node monster/play-server.js <端口> <输出目录> [phone|desktop] [网页=monster/demo/index.html]
//   /look 截图；/tap?x=&y= 点；/drag?x=&y=&x2=&y2= 拖；/hold?x=&y= 长按或悬停；/wait?s= 等
//   /answer?q=&a= 记下答案；/quit?why= 记下原因并结束
// 题目在 playtest skill。操作和答案写进输出目录的 log.jsonl，报错写在每次返回的 errors 里。
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const PORT = +process.argv[2] || 8766, OUT = path.resolve(process.argv[3] || "/tmp/play-monster"), phone = process.argv[4] === "phone";
const PAGE = path.resolve(process.argv[5] || path.join(__dirname, "demo/index.html"));
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const ctx = await b.newContext({ viewport: phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }, isMobile: phone, hasTouch: phone });
  const p = await ctx.newPage(), cdp = phone && await ctx.newCDPSession(p), errs = [], t0 = Date.now();
  p.on("pageerror", e => errs.push(e.message));
  await p.goto("file://" + PAGE);
  await p.waitForTimeout(3000);
  // 手机用真实触摸事件，桌面用鼠标
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const down = async (x, y) => { if (phone) return touch("touchStart", x, y); await p.mouse.move(x, y); await p.mouse.down(); };
  const move = (x, y) => phone ? touch("touchMove", x, y) : p.mouse.move(x, y);
  const up = () => phone ? touch("touchEnd") : p.mouse.up();
  let n = 0, busy = Promise.resolve();
  const run = async (c, q) => {
    const min = +((Date.now() - t0) / 60000).toFixed(1), o = { min };
    fs.appendFileSync(path.join(OUT, "log.jsonl"), JSON.stringify({ min, c, ...q }) + "\n");
    const shot = async () => { o.shot = path.join(OUT, `shot-${String(++n).padStart(3, "0")}.png`); await p.screenshot({ path: o.shot }); };
    for (const k of c === "drag" ? ["x", "y", "x2", "y2"] : c === "tap" || c === "hold" ? ["x", "y"] : []) if (!Number.isFinite(+q[k]) || q[k] === "") throw new Error(`缺坐标 ${k}`);
    if (c === "tap") { await down(+q.x, +q.y); await p.waitForTimeout(60); await up(); await p.waitForTimeout(1200); await shot(); }
    else if (c === "drag") {
      await down(+q.x, +q.y);
      for (let i = 1; i <= 8; i++) { await move(+q.x + (q.x2 - q.x) * i / 8, +q.y + (q.y2 - q.y) * i / 8); await p.waitForTimeout(40); }
      await up(); await p.waitForTimeout(1200); await shot();
    }
    else if (c === "hold") { if (phone) await down(+q.x, +q.y); else await move(+q.x, +q.y); await p.waitForTimeout(900); await shot(); if (phone) await up(); }
    else if (c === "wait") { await p.waitForTimeout(Math.min(60, +q.s || 2) * 1000); await shot(); }
    else if (c === "look") await shot();
    else if (c !== "answer" && c !== "quit") o.err = "没有这个接口";
    if (errs.length) o.errors = errs.slice(-3);
    return o;
  };
  http.createServer((req, res) => {
    const u = new URL(req.url, "http://x"), c = u.pathname.slice(1);
    busy = busy.then(() => run(c, Object.fromEntries(u.searchParams))).catch(e => ({ err: String(e.message || e).slice(0, 300) })).then(async o => {
      res.setHeader("content-type", "application/json; charset=utf-8"); res.end(JSON.stringify(o) + "\n");
      if (c === "quit") { await b.close(); process.exit(0); }
    });
  }).listen(PORT, "127.0.0.1", () => console.log("ready", PORT));
})();
