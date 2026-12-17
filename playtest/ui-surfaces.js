// 使用 ui-page 的同一份存档，验证悬浮查看不会改变选择、仓库跨布局同构。
// TOWER_NO_BUILD=1 node playtest/ui-surfaces.js
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { open } = require("./ui-page.js");

async function check(browser, vp) {
  const { p, tab, errs, ctx } = await open(browser, vp);
  const phone = vp === "phone";
  p.setDefaultTimeout(4500);
  const selected = () => p.locator(".cell.sel").evaluateAll(cells => cells.map(x => x.dataset.uid));
  const before = await selected();
  const chips = await p.evaluate(() => window.__chips());
  assert(chips.length, "测试存档需要有状态的单位");
  const { cx, cy } = chips[0];
  if (phone) await p.touchscreen.tap(cx, cy);
  else await p.mouse.move(cx, cy);
  const tip = p.locator(".bpanel.inspecting");
  await tip.locator(".stack-row").first().waitFor();
  assert.equal(await tip.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  }), true);
  const row = await tip.locator(".stack-row").first().elementHandle();
  await p.waitForTimeout(340);
  assert(await row.evaluate(el => el.isConnected), "刷新应复用原有状态行");
  await p.keyboard.press("Escape");
  await tip.waitFor({ state:"detached" });
  assert.deepEqual(await selected(), before);
  // 在点击的同一任务内检查读标记，模拟用户立刻关闭窗口。
  const seen = await p.evaluate(simulateExit => {
    const key = "dicheng-tower-idle-v5", st = window.__T.state;
    const fresh = state => [...state.items, ...state.mobs, ...state.bosses].some(o => o.isNew);
    const before = localStorage.getItem(key), hadNew = fresh(st);
    document.querySelector("#page-nav [data-w=bag]").click();
    const same = localStorage.getItem(key) === before;
    const marked = !fresh(window.__T.state);
    if (simulateExit) window.dispatchEvent(new Event("pagehide"));
    return { hadNew, same, marked, flushed:localStorage.getItem(key) !== before, before };
  }, phone);
  assert(seen.hadNew && seen.same && seen.marked, "应立即标记已读，首帧不写完整存档");
  if (phone) assert(seen.flushed, "离页应立即保存已读标记");
  else await p.waitForFunction(before => localStorage.getItem("dicheng-tower-idle-v5") !== before, seen.before);
  const grid = p.locator("#wk-grid");
  const store = p.locator(".wk-store");
  await store.waitFor();
  assert.equal(await grid.count(), 1);
  const tag = await p.locator(".tag-f [data-tagf]").first().getAttribute("data-tagf");
  const chip = p.locator(`.tag-f [data-tagf="${tag}"]`);
  await chip.click();
  await p.locator(".tag-f [aria-pressed=true]").waitFor();
  await p.locator("[data-bk=boss]").click();
  await p.locator("[data-bk=boss][aria-pressed=true]").waitFor();
  assert.equal(await chip.getAttribute("aria-pressed"), "true");
  await chip.click();
  await p.locator(".tag-f [aria-pressed=true]").waitFor({ state:"detached" });
  await p.locator("[data-bk=all]").click();
  await p.locator("[data-bk=all][aria-pressed=true]").waitFor();
  const firstUid = await grid.locator(".cell").first().getAttribute("data-uid");
  const total = Number((await p.locator("[data-bk=all]").innerText()).match(/\d+/)[0]);
  await grid.locator(".cell").first().focus();
  const visited = new Set();
  for (let i = 0; i < total; i++) {
    const id = await p.evaluate(() => document.activeElement.closest("#wk-grid .cell")?.dataset.uid);
    assert(id && !visited.has(id), "Tab 应按顺序经过每一张仓库卡片");
    visited.add(id);
    await p.keyboard.press("Tab");
  }
  await grid.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await p.waitForFunction(() => {
    const g = document.getElementById("wk-grid"), last = g.querySelector(".cell:last-child");
    return last && last.getBoundingClientRect().top < g.getBoundingClientRect().bottom;
  });
  const last = grid.locator(".cell").last();
  const lastUid = await last.getAttribute("data-uid");
  assert.notEqual(lastUid, firstUid);
  await last.click();
  await grid.locator(`.cell.sel[data-uid="${lastUid}"]`).waitFor();
  await p.locator("[data-bk=mob]").click();
  await p.locator("[data-bk=mob][aria-pressed=true]").waitFor();
  assert.equal(await grid.evaluate(el => el.scrollTop), 0);
  const card = grid.locator(".c-mob:not(.sel)").first();
  await card.waitFor();
  const uid = await card.getAttribute("data-uid");
  if (!phone) {
    await card.hover();
    await p.locator(".reserve-preview .bp-head").waitFor();
    assert(!(await selected()).includes(uid));
  }
  await card.click();
  await grid.locator('.sel[data-uid="' + uid + '"]').waitFor();
  await p.locator(".wk-detail:not(.none) .wk-card").waitFor();
  for (const w of ["cube", "scrap", "store"]) {
    await p.locator("[data-wtab=" + w + "]").click();
    await p.locator(".wk-" + w).waitFor();
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  assert.equal(await grid.count(), 1);
  await tab("rune");
  const tree = p.locator("#page-body .tree");
  await tree.locator("[data-tnode]:not(.sel)").first().click();
  assert.equal(await tree.locator(".tn.sel").count(), 1);
  assert(await tree.locator("svg path").count() > 0);
  await p.locator("#page-body [data-tz='1']").click();
  await p.locator("#page-body .tdet-d").waitFor();
  const selectedNode = await tree.locator(".tn.sel").elementHandle();
  await tab("bag");
  assert.equal(await tree.count(), 0);
  await tab("rune");
  assert(await selectedNode.evaluate(n => n.isConnected && n.classList.contains("sel")));
  await tab("bag");
  await p.locator("[data-bk=boss]").click();
  await p.locator("[data-bk=boss][aria-pressed=true]").waitFor();
  assert.equal(await grid.evaluate(el => el.scrollTop), 0);
  await grid.locator(".cell").first().click();
  await p.locator(".wk-detail [data-btree]").first().click();
  const modal = p.locator("#mbox .modal-t");
  const node = modal.locator("[data-bnode]:not(.sel)").first();
  const id = await node.getAttribute("data-bnode");
  await node.click();
  await modal.locator(".tn.sel[data-bnode='" + id + "']").waitFor();
  assert(!/undefined|btal_desc\./.test(await modal.locator(".tdet").innerText()));
  assert.equal(await modal.locator("[data-spec=add]").count(), 1);
  assert.equal(await modal.locator("[data-spec=sub]").count(), 1);
  // 在隔离的测试存档里购买一级，检查缓存树切回时的等级和选中状态。
  await p.locator("#mbox [data-close]").click();
  await p.evaluate(() => window.__T.edit(st => { st.magic = 1e12; }));
  await tab("rune");
  const available = tree.locator("[data-tnode].can").first();
  const rune = await available.getAttribute("data-tnode");
  const beforeLv = await p.evaluate(id => window.__T.nodeLv(id), rune);
  await available.click();
  await p.locator(`[data-rune="${rune}"]`).click();
  const learned = tree.locator(`[data-tnode="${rune}"].sel.learned i`);
  await learned.waitFor();
  assert.equal(await learned.innerText(), String(beforeLv + 1));
  await tab("bag");
  await tab("rune");
  assert.equal(await learned.innerText(), String(beforeLv + 1));
  assert.deepEqual(errs, []);
  console.log(vp, "筹码、关闭、已读存档、标签筛选、仓库分类、选卡、合成、分解、滚动、天赋购买与切回、层主专精通过");
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ args:["--no-sandbox"] });
  try { for (const vp of ["desktop","phone"]) await check(browser, vp); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
