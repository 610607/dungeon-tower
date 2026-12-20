// 总案（#235）规则侧内容的界面接入：留手选标签、离开期间的战斗分段推进和回报、封蜡瓶的卡面。
//   node playtest/ui-235.js [截图目录]
const assert = require("node:assert/strict");
const path = require("node:path"), fs = require("node:fs");
const { chromium } = require("playwright");
const { root, open, savePath, VIEWPORTS } = require("./ui-page.js");
const SHOTS = process.argv[2];
const shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name + ".png") }); } };

async function pick(browser, vp) {
  const { p, ctx, tab, errs } = await open(browser, vp);
  p.setDefaultTimeout(3500);
  // 存档里挑一位层主换成幻术师，点亮留手
  const uid = await p.evaluate(() => {
    const g = window.__T, uid = g.state.bosses[0].uid;
    g.edit(s => { const b = s.bosses.find(b => b.uid === uid); b.id = "doppel"; b.lv = 20; b.tal = { reserve: 1 }; b.pick = null; });
    return uid;
  });
  await tab("bag");
  await p.click("[data-bk=boss]");
  await p.click('#wk-grid [data-uid="' + uid + '"]');
  await p.click(".wk-detail [data-btree]");
  const editor = p.locator("#mbox .spec-editor");
  await editor.locator("[data-bnode=reserve]").click();
  const btn = id => editor.locator('[data-spec="pick:' + id + '"]');
  const now = () => p.evaluate(uid => __T.specDraft(__T.findBoss(uid)).nodes.find(n => n.id === "reserve").pick, uid);
  assert.equal(await editor.locator("[data-spec^=pick]").count(), 4, "四个可选标签");
  assert(await btn("oil").evaluate(el => el.classList.contains("on")), "没选过按第一个");
  await btn("burn").click();
  assert.equal(await now(), "burn");
  assert(await btn("burn").evaluate(el => el.classList.contains("on")));
  assert(!(await btn("oil").evaluate(el => el.classList.contains("on"))));
  assert(await editor.evaluate(el => el.scrollWidth <= el.clientWidth), "不横向溢出");
  await shot(p, "pick-" + vp);
  // 别的节点没有这排
  await editor.locator("[data-bnode=foreshadow]").click();
  assert.equal(await editor.locator("[data-spec^=pick]").count(), 0);
  assert.deepEqual(errs, []);
  await ctx.close();
}

async function offline(browser, vp) {
  const [width, height] = VIEWPORTS[vp];
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: vp === "phone", hasTouch: vp === "phone" });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", e => errs.push(e.message));
  const save = fs.readFileSync(savePath(), "utf8");
  const seen = JSON.parse(save).state?.lastSeen || 0;
  // 时钟拨到存档以后 8 小时
  await p.addInitScript(([k, s, seen]) => {
    const real = Date.now, d = real() - (seen + 8 * 3600e3); Date.now = () => real() - d;
    localStorage.setItem(k, s); localStorage.setItem(k + "-intro", "1");
  }, ["dicheng-tower-idle-v5", save, seen]);
  await p.goto("file://" + path.join(root, "dist/classic.html") + "?dev");
  await p.waitForFunction(() => window.__T && document.querySelector("#page-nav .tab"), null, { timeout: 30000 });
  // 页面先出来，弹窗里走进度
  await p.locator("#offline-bar").waitFor({ timeout: 5000 });
  const seenPct = [];
  for (let i = 0; i < 400; i++) {
    const t = await p.locator("#offline-pct").textContent({ timeout: 200 }).catch(() => null);
    if (t == null) break;
    seenPct.push(parseInt(t));
    if (seenPct.length === 3) await shot(p, "offline-run-" + vp);
    await p.waitForTimeout(100);
  }
  assert(seenPct.length >= 2 && seenPct.some(x => x > 0 && x < 100), "进度在走：" + seenPct.join(","));
  assert(seenPct.every((x, i) => i === 0 || x >= seenPct[i - 1]), "进度不倒退");
  // 推完换成回报
  const box = p.locator("#mbox");
  await box.locator("[data-close]").waitFor({ timeout: 60000 });
  const text = await box.innerText();
  assert.match(text, /离开 8 小时/);
  assert.match(text, /战斗推进/);
  assert.match(text, /拦下 \d+ 队，失守 \d+ 队/);
  assert.equal(await p.evaluate(() => __T.state.catchUp ?? null), null, "推完了");
  await shot(p, "offline-done-" + vp);
  await box.locator("[data-close]").click();
  assert.equal(await p.locator("#modal.on").count(), 0);
  assert.deepEqual(errs, []);
  await ctx.close();
}

async function bottle(browser, vp) {
  const { p, ctx, tab, errs } = await open(browser, vp);
  p.setDefaultTimeout(3500);
  // 仓库里一件没上阵的道具换成封蜡瓶
  const uid = await p.evaluate(() => {
    const g = window.__T; let a;
    g.edit(s => { const it = s.items.find(it => !s.floors.some(f => f.items.includes(it.uid))); a = it.uid; it.id = "wax_bottle"; });
    return a;
  });
  await tab("bag");
  await p.click("[data-bk=item]");
  const cell = p.locator('#wk-grid [data-uid="' + uid + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const detail = p.locator(".wk-detail");
  await detail.filter({ hasText: "封蜡瓶" }).waitFor();
  const text = await detail.innerText();
  assert.match(text, /第一次获得沾油时先封存，到下一层才生效/);
  assert.doesNotMatch(text, /最底层无效/);
  await shot(p, "bottle-" + vp);
  assert.deepEqual(errs, []);
  await ctx.close();
}

async function presets(browser, vp) {
  const { p, ctx, tab, errs } = await open(browser, vp, { pause: false });
  p.setDefaultTimeout(3500);
  // 现在的布置存第一份；卸一件道具存第二份
  const it = await p.evaluate(() => { const g = window.__T; g.presetSave(0); const it = g.state.floors[0].items.find(Boolean); g.uninstall("item", it); g.presetSave(1); return it; });
  await tab("here");
  await p.click("#ltabs [data-presets]");
  const box = p.locator("#mbox");
  assert.equal(await box.locator("[data-preset^=plan]").count(), 3, "三份");
  assert(await box.locator('[data-preset="plan:2"]').isDisabled(), "没存过的不能切");
  await box.locator('[data-preset="plan:0"]').click();
  assert.match(await box.innerText(), /1 处变动/);
  await shot(p, "preset-plan-" + vp);
  // 对照只看不改；返回回到列表
  assert.equal(await p.evaluate(it => __T.state.floors[0].items.includes(it), it), false);
  await box.locator('[data-preset="back"]').click();
  assert.equal(await box.locator("[data-preset^=plan]").count(), 3);
  // 等有人在场再切：进入等待，改布置被拦，撤销回到列表
  await p.waitForFunction(() => __T.presets().here > 0);
  await p.evaluate(() => document.getElementById("pause").click());
  await box.locator('[data-preset="plan:0"]').click();
  await box.locator('[data-preset^="go"]').click();
  await box.locator('[data-preset="cancel"]').waitFor();
  assert.equal(await p.evaluate(() => __T.presets().wait), 0);
  assert.equal(await p.evaluate(it => __T.install("item", it, 0).err, it), "preset_wait");
  await shot(p, "preset-wait-" + vp);
  await box.locator('[data-preset="cancel"]').click();
  await box.locator('[data-preset="plan:0"]').waitFor();
  assert.equal(await p.evaluate(() => __T.presets().wait), null);
  // 再切一次，放开时间：来客走完整套换上，弹窗自己关
  await box.locator('[data-preset="plan:0"]').click();
  await box.locator('[data-preset^="go"]').click();
  await p.evaluate(() => { for (let i = 0; i < 6000 && __T.presets().wait != null; i++) __T.step(0.1); document.getElementById("pause").click(); });
  assert.equal(await p.evaluate(it => __T.presets().wait == null && __T.state.floors[0].items.includes(it), it), true);
  await p.waitForFunction(() => !document.querySelector("#modal.on"));
  assert.deepEqual(errs, []);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  for (const vp of ["desktop", "phone"]) {
    await pick(browser, vp);
    await bottle(browser, vp);
    await offline(browser, vp);
    await presets(browser, vp);
    console.log(vp, "留手选标签、封蜡瓶卡面、离线推进、整塔预设通过");
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
