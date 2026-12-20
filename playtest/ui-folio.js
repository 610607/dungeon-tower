// 用鼠标和触屏从仓库挑一件未上阵的道具，在战场换上，再回到原牌。
const { chromium } = require("playwright");
const { open } = require("./ui-page.js");
const assert = require("node:assert/strict");
async function exercise(browser, vp) {
  const phone = vp === "phone";
  const { p, ctx, errs, tab } = await open(browser, vp, {dev:false});
  try {
    p.setDefaultTimeout(7500);
    const step = () => p.waitForTimeout(280);
    const click = async s => { await p.locator(s).first()[phone?"tap":"click"](); await step(); };
    const item = () => p.evaluate(() => __T.state.floors[0].items[0]);
    const before = await item();
    await tab("here");
    assert.equal(await p.locator(".battle-strip").count(), 0);
    await click("#stage [data-floorlog]");
    assert.ok(await p.locator("#modal.on .fr").count());
    await click("#modal.on [data-close]");
    await tab("bag");
    await click("[data-bk=item]");
    await click("#wk-grid .c-item:not(:has(.c-bl)):not(.sel)");
    const uid = Number(await p.locator("#wk-grid .sel").getAttribute("data-uid"));
    if (phone) {
      await click("[data-expandcard]");
      assert.ok(await p.locator(".wk-detail.expanded").count());
      await click("[data-expandcard]");
    }
    await click("[data-arrange]");
    assert.equal(await item(), before);
    const slot = await p.evaluate(() => __hits().find(h => h.fi===0 && h.kind==="item" && h.si===0));
    await (phone ? p.touchscreen.tap(slot.cx, slot.cy) : p.mouse.click(slot.cx,slot.cy));
    await step();
    assert.equal(await item(), uid);
    await click("[data-wkback]");
    assert.equal(await p.locator("#wk-grid .sel").getAttribute("data-uid"), String(uid));
    await click(".wk-detail [data-desel]");
    assert.equal(await p.locator("#wk-grid .sel").count(), 0);
    assert.deepEqual(errs, []);
    console.log(vp,"战报、仓库选牌、上阵、返回与关闭通过");
  } finally { await ctx.close(); }
}
(async () => {
  const browser = await chromium.launch();
  try { for (const vp of ["phone","desktop"]) await exercise(browser,vp); }
  finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
