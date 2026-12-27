// 提升符文稀有度以后选目标：弹出原目标和新目标 → 保留、换上、取消各走一遍；选完状态机回到空闲。
// 先 python3 web/build.py，再起本地服务；SHOTS=<目录> 时存图。
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const late = fs.readFileSync(path.join(__dirname, '../web/preview/late.save'), 'utf8');
const url = process.env.TABLE_URL || 'http://127.0.0.1:8713/';

async function exercise(browser, phone, [width, height]) {
  const p = await browser.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(url);
  const f = await (await p.waitForSelector('#card-table')).contentFrame();
  await f.waitForSelector('#grid .tile, #grid .emptyShelf');
  assert(await p.evaluate(raw => window.__import(raw, 0), late)); await p.waitForTimeout(800);
  const rune = uid => p.evaluate(uid => { const g = cardHost.game.state.glyphs.find(x => x.uid === uid); return { t: g.t, aim: g.aim, offer: g.offer ?? null, when: g.when, id: g.id }; }, uid);
  // 三枚各走一种选法：同一枚补四份材料，在提升页里选满再确认
  const uids = await p.evaluate(() => cardHost.game.state.glyphs.filter(g => g.t < 3).slice(0, 3).map(g => g.uid));
  assert.equal(uids.length, 3);
  for (const [i, pick] of ['keep', 'take', 'cancel'].entries()) {
    const uid = uids[i], before = await rune(uid);
    await p.evaluate(([uid, base]) => cardHost.game.edit(s => { s.dust = 1e6; const g = s.glyphs.find(x => x.uid === uid); for (let k = 0; k < 4; k++) s.glyphs.push({ ...g, uid: base + k }); }), [uid, 900000 + i * 10]);
    await p.evaluate(uid => cardHost.open('refine', { key: uid + ':0:0' }), uid);
    for (let k = 0; k < 4; k++) { const m = await p.$('dialog.refinery [data-mat]:not([disabled]):not(.sel)'); if (m) await m.click(); }
    await p.click('dialog.refinery [data-confirm]');
    await f.waitForFunction(() => desk.offer.state === 'waiting');
    const mid = await rune(uid);
    assert.equal(mid.t, before.t + 1); assert.equal(mid.aim, before.aim); assert.equal(mid.when, before.when); assert.equal(mid.id, before.id); assert(mid.offer);
    const text = await f.evaluate(() => document.querySelector('#review').textContent), names = await f.evaluate(() => L.aim);
    assert(text.includes(names.keep) && text.includes(names.take), text);
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `aim-${width}-${pick}.png`) });
    await f.evaluate(([pick, names]) => { const all = [...document.querySelectorAll('#review button')]; (all.find(b => b.textContent === names[pick]) ?? all[0]).click(); }, [pick, names]);
    // 取消：目标留着没选，状态仍是 waiting，再点提升稀有度会接着问
    await f.waitForFunction(want => desk.offer.state === want && desk.trade.state === 'idle', pick === 'cancel' ? 'waiting' : 'none', { timeout: 8000 });
    const after = await rune(uid);
    assert.equal(after.aim, pick === 'take' ? mid.offer : before.aim, pick); assert.equal(after.offer, pick === 'cancel' ? mid.offer : null, pick);
  }
  assert.equal((await p.evaluate(() => cardHost.game.unguarded ?? 0)), 0);
  assert.deepEqual(errors, []); console.log(width + '×' + height, 'ok'); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[false, [1280, 800]], [true, [390, 844]]].map(a => exercise(b, ...a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})();
