// 用同一份中期存档检查桌面与触屏的选择、返回和装卸。只在隔离的浏览器上下文里改牌。
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { open } = require("./ui-page.js");

async function exercise(browser, viewport) {
  const { p, ctx, errs, tab } = await open(browser, viewport, { dev:false });
  try {
    p.setDefaultTimeout(10000);
    const tick = () => p.waitForTimeout(300);
    const click = async selector => { await p.locator(selector).first().click(); await tick(); };
    const equipped = () => p.evaluate(() => window.__T.state.floors[0].mobs[0]);
    await tab("here");
    // 中期存档的第一只部下带满四孔。第一个加成孔降到二阶，检查同行的两个操作互不触发。
    const owner = await equipped();
    const socketed = await p.evaluate(uid => {
      __T.edit(s => {
        const g = s.mobs.find(m => m.uid === uid).lines[0].cond.rune;
        g.t = g.v = 2;
      });
      return __T.state.mobs.find(m => m.uid === uid).lines[0].cond.rune.uid;
    }, owner);
    await tab("goal");
    await tab("here");
    await tick();
    if (viewport === "phone") {
      await click("#dk-grid .cell.sel");
      const first = (await p.evaluate(() => __hits())).find(h => h.kind === "mob" && h.fi === 0 && h.si === 0);
      await p.mouse.click(first.cx, first.cy);
      await tick();
      await click(".bar-acts [data-do=detail]");
    }
    const row = `.dc-sock .socket-row:has([data-pull="${owner}:1"])`;
    assert.equal(await p.locator(".dc-sock .socket-row [data-pull]").count(), 4);
    assert.equal(await p.locator(".dc-sock .af").count(), 0);
    assert.equal(await p.locator(row + " .tb").innerText(), "精良");
    assert(await p.locator(row).evaluate(el => el.querySelector(".socket-text").clientWidth >= el.clientWidth - 16), "操作不能挤占效果说明");
    await click(row + " [data-refine]");
    await click("dialog footer [data-back]");
    await click(row + " [data-pull]");
    assert(await p.evaluate(id => __T.state.glyphs.some(g => g.uid === id), socketed));
    await click(`[data-lsock="${owner}:${socketed}:1"]`);
    assert.equal(await p.evaluate(uid => __T.state.mobs.find(m => m.uid === uid).lines[0].cond.rune.uid, owner), socketed);
    if (viewport === "phone") await click(".dk-sheet [data-do=detail]");
    await click('[data-dk="hunt"]');
    const target = ".target-list .target";
    await click(target);
    await click('[data-dk="hunt"]');
    assert.equal(await p.locator(target).first().getAttribute("aria-pressed"), "true");
    await click(target);
    assert.equal(await p.locator(target).first().getAttribute("aria-pressed"), "false");
    const slot = (await p.evaluate(() => window.__hits())).find(h => h.kind === "mob" && h.fi === 0);
    const before = await equipped();
    await p.mouse.click(slot.cx, slot.cy);
    await tick();
    const card = '#dk-grid .cell.c-mob[data-uid]';
    const uid = Number(await p.locator(card).first().getAttribute("data-uid"));
    await click(card);
    assert.equal(await equipped(), before, "看候选时不能换装");
    await click('[data-dk="mob"]');
    assert.equal(await p.locator(card + ".sel").count(), 1);
    await p.mouse.click(slot.cx, slot.cy);
    await tick();
    assert.equal(await equipped(), uid, "手选候选后点格放下");
    // 老存档里排第一枚可能已经满阶，单独准备能升阶的主符。
    const rune = await p.evaluate(() => {
      __T.edit(s => { s.presets = []; s.glyphs[0].lock = false; s.glyphs[0].t = s.glyphs[0].v = 2; });
      return __T.state.glyphs[0].uid;
    });
    await tab("bag");
    await click('[data-bk="glyph"]');
    await click(`#wk-grid .cell.gl[data-uid="${rune}"]`);
    const chosen = "#wk-grid .cell.gl.sel";
    const main = await p.locator(chosen).getAttribute("data-uid");
    await click('.wk-detail [data-refine]');
    const dust = await p.evaluate(() => __T.state.dust);
    await p.keyboard.press("Escape");
    await tick();
    assert.equal(await p.locator("dialog[open]").count(), 0);
    assert.equal(await p.locator(chosen).getAttribute("data-uid"), main);
    assert.equal(await p.evaluate(() => __T.state.dust), dust);
    await click(".wk-detail [data-gscrap]");
    assert.equal(await p.locator(".wk-detail [data-gscrap].arm").count(), 1);
    await p.mouse.move(0, 0);
    await p.keyboard.press("Escape");
    await tick();
    assert.equal(await p.locator(".wk-detail [data-gscrap].arm").count(), 0);
    assert.equal(await p.locator(chosen).getAttribute("data-uid"), main);
    assert.equal(await p.evaluate(() => __T.state.dust), dust);
    await p.keyboard.press("Escape");
    await tick();
    assert.equal(await p.locator(chosen).count(), 0);
    assert.deepEqual(errs, []);
    console.log(viewport, "选择、放置、追踪、提升稀有度后返回通过");
  } finally { await ctx.close(); }
}
(async () => {
  const browser = await chromium.launch();
  try { for (const vp of ["phone","desktop"]) await exercise(browser, vp); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
