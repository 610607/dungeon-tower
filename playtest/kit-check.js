// 部件库检查（#139 第 3 步）：部件画出来的 DOM 和老的拼字符串函数一致；预览页 ?kit 打得开、不报错。
// 用法：node playtest/kit-check.js [--shots 目录]
const { chromium } = require('playwright');
const path = require('node:path');
const P = require('./ui-page.js');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  let fail = 0;
  for (const vp of ['desktop', 'phone']) {
    const { p, errs, ctx } = await P.open(b, vp, { pause: true });
    const r = await p.evaluate(() => window.__kitCheck());
    console.log(`${vp} 对照 ${r.n} 个，不一致 ${r.bad.length} 个`);
    for (const x of r.bad.slice(0, 10)) console.log('  ' + x);
    // 预览页：同一页加 ?kit 重开
    await p.goto(p.url().replace(/\?.*$/, '') + '?dev&kit');
    await p.waitForSelector('#kit .kit-page', { timeout: 30000 });
    const secs = await p.locator('#kit section').count();
    console.log(`${vp} 预览页 ${secs} 块`);
    if (shots) await p.screenshot({ path: path.join(shots, `kit-${vp}.png`), fullPage: true });
    if (errs.length) console.log('  报错：' + errs.join(' | '));
    if (r.bad.length || errs.length || secs < 8) fail = 1;
    await ctx.close();
  }
  await b.close();
  if (fail) { console.log('部件库检查没通过'); process.exit(1); }
  console.log('部件库检查通过');
})();
