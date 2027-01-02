// 冒烟（要 Playwright）：打包后在手机和桌面宽度各玩一遍，每只开局魔物选一次，第一只打一场：出牌、结束回合，直到分出胜负。页面报错、横向出界或按钮没反应就失败。
//   node monster/smoke.js
const path = require('node:path'), { execFileSync } = require('node:child_process'), { chromium } = require('playwright');
const html = path.join(__dirname, '../dist/monster.html');
const need = (ok, what) => { if (!ok) throw new Error(what); };
(async () => {
  execFileSync('node', [path.join(__dirname, 'build.js'), html]);
  const b = await chromium.launch();
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width, height } }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    const open = async () => { await p.goto('file://' + html); await p.evaluate(() => localStorage.clear()); await p.reload(); };
    const wide = async at => need(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), at + ' 横向出界 ' + width);
    const ready = () => p.waitForFunction(() => !__lab.busy, null, { timeout: 20000 });
    await open(); await wide('选魔物');
    const mons = p.locator('[data-a=mon]:not([disabled])'), n = await mons.count(); need(n > 0, '没有能选的魔物');
    for (let i = n - 1; i >= 0; i--) { await open(); await mons.nth(i).click(); await p.locator('[data-a=start]').first().waitFor({ timeout: 5000 }); await wide('培育室'); }
    await p.evaluate(() => { window.__fast = true; }); // 不等逐步播放
    await p.locator('[data-a=start]').first().click(); await p.locator('[data-a=end]').waitFor({ timeout: 5000 }); await wide('战斗');
    let played = 0;
    for (let t = 0; t < 30; t++) {
      await ready(); if (await p.evaluate(() => __lab.st.over)) break;
      // 第一张能打的牌，打在第一个能选的我方器官或身体上
      const at = await p.evaluate(() => { const st = __lab.st; for (let h = 0; h < st.sides[0].hand.length; h++) { const g = targets(st, 0, st.sides[0].hand[h]).find(x => x[1] > -2); if (g) return [h, g[0], g[1]]; } return null; });
      if (at) { await p.locator(`[data-h="${at[0]}"]`).click(); await p.locator(`[data-s="0"][data-u="${at[1]}"][data-oi="${at[2]}"]`).first().click(); await p.locator('[data-a=ok]').click(); played++; await ready(); }
      if (await p.evaluate(() => __lab.st.over)) break;
      await p.locator('[data-a=end]').click();
    }
    await ready();
    need(played > 0, '没能打出一张牌'); need(await p.locator('[data-a=next], [data-a=lost]').count(), '30 回合没分出胜负'); need(!errs.length, '页面报错：' + errs.join('；'));
    console.log(`${width}×${height}：${n} 只魔物能开局，打完一场，出牌 ${played} 次，没有报错`);
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('冒烟没过：' + e.message); process.exit(1); });
