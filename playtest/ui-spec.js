// 在隔离存档中验证草稿、连带退点、存档恢复和方案互换。
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { open } = require("./ui-page.js");

async function check(browser, vp) {
  const { p, ctx, tab, errs } = await open(browser, vp);
  p.setDefaultTimeout(3500);
  const uid = await p.evaluate(() => {
    const g = window.__T, b = g.state.bosses.find(b => b.id === "shade");
    if (!b) throw Error("测试存档需要有死神");
    const uid = b.uid;
    g.specClear(uid);
    g.specApply(uid);
    return uid;
  });
  async function selectBoss() {
    await tab("bag");
    await p.click("[data-bk=boss]");
    await p.click('#wk-grid [data-uid="' + uid + '"]');
  }
  await selectBoss();
  const show = () => p.click(".wk-detail [data-btree]");
  const editor = p.locator("#mbox .spec-editor");
  const button = action => editor.locator("[data-spec=" + action + "]");
  const act = action => button(action).click();
  const node = id => editor.locator("[data-bnode=" + id + "]");
  const read = () => p.evaluate(uid => __T.specDraft(__T.findBoss(uid)), uid);
  await show();
  assert(await button("apply").isDisabled());
  await node("reave").click();
  assert(await button("add").isDisabled());
  assert.match(await editor.locator(".tdet").innerText(), /追击/);
  await node("chase").click();
  await act("add");
  await node("reave").click();
  await act("add");
  await node("chase").click();
  assert.match(await editor.locator(".spec-refund").innerText(), /夺魄.*3 点/);
  assert(await node("reave").evaluate(el => el.classList.contains("dropping")));
  assert.equal(await editor.locator(".changed").count(), 2);
  await act("sub");
  assert.equal((await read()).dirty, false);
  await act("undo");
  await editor.locator("[data-close]").click();
  await p.reload();
  await p.waitForFunction(() => window.__T && document.querySelector("#page-nav .tab"));
  await p.keyboard.press("Escape");
  await p.evaluate(() => document.getElementById("pause").click());
  await selectBoss();
  await show();
  const draft = await read();
  for (const id of ["chase", "reave"]) {
    const n = draft.nodes.find(n => n.id === id);
    assert.deepEqual([n.cur, n.lv], [0, 1]);
  }
  await act("apply");
  assert.equal((await read()).nodes.find(n => n.id === "reave").cur, 1);
  assert(await button("apply").isDisabled());
  await act("clear");
  await act("swap");
  await act("keep");
  assert((await read()).dirty);
  await act("cancel");
  assert(!(await read()).dirty);
  await act("clear");
  await act("swap");
  await act("swap");
  assert.equal((await read()).nodes.find(n => n.id === "reave").cur, 0);
  await act("swap");
  assert.equal((await read()).nodes.find(n => n.id === "reave").cur, 1);
  assert(await editor.evaluate(el => el.scrollWidth <= el.clientWidth));
  await p.evaluate(() => document.getElementById("pause").click());
  await p.evaluate(() => __T.edit(s => { s.bossPtBonus = (s.bossPtBonus || 0) + 1; }));
  const { left, total } = await read();
  await editor.locator(".mhead strong").filter({ hasText:left + " / " + total }).waitFor();
  assert.deepEqual(errs, []);
  console.log(vp, "专精重配通过");
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch({ args:["--no-sandbox"] });
  try { for (const vp of ["desktop", "phone"]) await check(browser, vp); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
