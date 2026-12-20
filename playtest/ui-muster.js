// 隔离存档中放两位同职业来客，验证选择、取消和布置都按本人编号处理。
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { open } = require("./ui-page.js");

async function exercise(browser, viewport) {
  const { p, ctx, errs, tab } = await open(browser, viewport, { dev:false });
  try {
    p.setDefaultTimeout(10000);
    const click = async selector => {
      const el = p.locator(selector).first();
      if (viewport === "phone") await el.tap();
      else await el.click();
      await p.waitForTimeout(250);
    };
    const first = await p.evaluate(() => {
      __T.edit(s => {
        s.runes.capture = s.runes.recruit = 0;
        s.runes.legion_hp_1 = 1;
        s.jail = [1, 2].map(i => ({
          id:900+i, visitorId:90000+i, kind:"bounty", rar:2, nm:7610+i, persona:"wary",
          region:"trade", ilvl:24, bounty:328, leader:false, lv:0
        }));
        s.magic = 15000000;
      });
      return __T.state.floors[0].mobs[0];
    });
    await tab("team");
    assert.equal(await p.locator("[data-jailtog]").count(),0);
    await click('[data-need="capture"]');
    await click('[data-rune="capture"]');
    await tab("team");
    await click("[data-jailtog]");
    assert.equal(await p.locator("[data-recruit]").count(),0);
    await click('[data-need="recruit"]');
    await click('[data-rune="recruit"]');
    await tab("team");
    if (!await p.locator("[data-inmate]").count()) await click("[data-jailtog]");
    await click('[data-inmate="90002"]');
    assert.ok(await p.locator('[data-recruit="902"]').isDisabled());
    await click("[data-release]");
    assert.equal(await p.evaluate(() => __T.state.jail.length), 2);
    await click("[data-release]");
    await p.evaluate(() => {
      __T.edit(s => { s.magic = 1e9; });
      __setFloor(0);
    });
    await click('[data-recruit="901"]');
    await click("[data-deploy]");
    if (viewport === "phone") {
      await click("[data-pickdetails]");
      await click("[data-pickdetails]");
    }
    await click('[data-exitperson="pick"]');
    assert.equal(await p.evaluate(() => __T.state.floors[0].mobs[0]), first);
    await click("[data-deploy]");
    await click('[data-position="0"]');
    await click("[data-inspect]");
    assert.deepEqual(await p.evaluate(() => {
      const s = __T.state, m = s.mobs.find(m => m.uid === s.floors[0].mobs[0]);
      return [m.visitorId, m.lock, s.jail.length, !!document.querySelector("#page-body .pc-page")];
    }), [90001, true, 0, false]);
    assert.deepEqual(errs, []);
    console.log(viewport, "收押名单、收编、取消与上阵通过");
  } finally { await ctx.close(); }
}

(async () => {
  const browser = await chromium.launch();
  try { for (const vp of ["phone", "desktop"]) await exercise(browser, vp); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
