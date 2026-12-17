// 界面流畅度（#139 第 1 步）：CPU 降速 4 倍（当慢手机、旧笔记本），量
//   1. 停在层主页 ×1 八秒：帧率、主线程每秒忙多少、其中布局和样式重算、长任务（>50 毫秒）；
//   2. 换页：局面暂停，点底栏每一页，从点下到画完的毫秒数（各点三次取中间的）。
// 超出下面的预算就失败。预算按 12-14 急修后的实测（8 小时存档）放宽，只拦大的退步（比如图集又挂回 CSS 变量，换页回到一两秒）。
// 第 4–6 步做完后收紧。
//   node playtest/ui-perf.js          （先 python3 web/build.py --dev）
//   node playtest/ui-perf.js --json 输出.json
const fs = require('node:fs');
const { open, TABS } = require('./ui-page.js');
const BUDGET = {
  fps: 35,            // 层主页帧率不低于
  mainMs: 1200,        // 主线程每秒忙不超过（毫秒）
  layoutMs: 80,       // 其中布局
  styleMs: 160,       // 其中样式重算
  longTasks: 40,      // 八秒内长任务不超过
  tabMs: 400          // 换任何一页不超过
};
const THROTTLE = 4, SECS = 8;

async function idle(b, vp) {
  const { p, ctx, errs } = await open(b, vp, { pause: false });
  await p.evaluate(() => {
    window.__fr = []; window.__long = [];
    const raf = requestAnimationFrame.bind(window);
    const loop = t => { window.__fr.push(t); raf(loop); }; raf(loop);
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push(e.duration); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
  });
  const c = await ctx.newCDPSession(p);
  await c.send('Performance.enable');
  await c.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await p.waitForTimeout(1500);
  const m = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  await p.evaluate(() => { window.__fr.length = 0; window.__long.length = 0; });
  const a = await m();
  await p.waitForTimeout(SECS * 1000);
  const z = await m();
  const r = await p.evaluate(() => ({ frames: window.__fr.length, long: window.__long.length }));
  const per = k => Math.round((z[k] - a[k]) * 1000 / SECS);
  await ctx.close();
  return { fps: +(r.frames / SECS).toFixed(1), mainMs: per('TaskDuration'), layoutMs: per('LayoutDuration'), styleMs: per('RecalcStyleDuration'), longTasks: r.long, errs };
}

async function tabs(b, vp) {
  // 换页只量界面自己：暂停局面，免得碰上某一拍推进（战斗结算）算到换页头上
  const { p, ctx, errs } = await open(b, vp, { pause: true });
  const c = await ctx.newCDPSession(p);
  await c.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await p.waitForTimeout(800);
  const out = {};
  const all = {};
  for (const round of [0, 1, 2]) for (const w of [...TABS.slice(1), 'here']) {
    // 点下到下一帧画完：click 事件里记时刻，两个 rAF 后再记
    const ms = await p.evaluate(w => new Promise(res => {
      const t0 = performance.now();
      document.querySelector(`#page-nav [data-w=${w}]`).click();
      requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t0)));
    }), w);
    (all[w] = all[w] || []).push(Math.round(ms));
    await p.waitForTimeout(500);
  }
  // 三次取中间那次（头一次进页有缓存要建，偶尔还会碰上垃圾回收）
  for (const [w, xs] of Object.entries(all)) out[w] = [...xs].sort((x, y) => x - y)[1];
  await ctx.close();
  return { tabs: out, samples: all, errs };
}

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const res = {}, bad = [];
  try {
    for (const vp of ['desktop', 'phone']) {
      const i = await idle(b, vp), t = await tabs(b, vp);
      res[vp] = { ...i, tabs: t.tabs, samples: t.samples, errs: [...i.errs, ...t.errs] };
      const s = res[vp];
      console.log(`${vp} 层主页：${s.fps} 帧，主线程 ${s.mainMs} 毫秒/秒（布局 ${s.layoutMs}，样式 ${s.styleMs}），长任务 ${s.longTasks}；换页 ${Object.entries(s.tabs).map(([k, v]) => k + ' ' + v).join('、')} 毫秒`);
      console.log(`${vp} 首次进入仓库 ${s.samples.bag[0]} 毫秒，天赋 ${s.samples.rune[0]} 毫秒`);
      if (s.fps < BUDGET.fps) bad.push(`${vp} 帧率 ${s.fps} < ${BUDGET.fps}`);
      for (const k of ['mainMs', 'layoutMs', 'styleMs', 'longTasks']) if (s[k] > BUDGET[k]) bad.push(`${vp} ${k} ${s[k]} > ${BUDGET[k]}`);
      for (const [w, ms] of Object.entries(s.tabs)) if (ms > BUDGET.tabMs) bad.push(`${vp} 换到 ${w} ${ms} 毫秒 > ${BUDGET.tabMs}`);
      if (s.errs.length) bad.push(`${vp} 页面报错：${s.errs[0]}`);
    }
  } finally { await b.close(); }
  const ji = process.argv.indexOf('--json'); if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(res, null, 1));
  if (bad.length) { console.log('超出预算：\n  ' + bad.join('\n  ')); process.exitCode = 1; }
  else console.log(`流畅度在预算内（CPU 降速 ${THROTTLE} 倍）`);
})().catch(e => { console.error(e); process.exitCode = 1; });
