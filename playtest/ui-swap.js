// 换装三步：点战场上的牌 → 点候选（按战力从高到低）→ 看差别，点“换上”。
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
  const wait = n => p.waitForTimeout(n), shot = async id => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `swap-${width}-${id}.png`) }); };
  const tap = async sel => { const q = await f.evaluate(sel => { const n = document.querySelector(sel), r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * .3]; }, sel); if (phone) await p.touchscreen.tap(...q); else await p.mouse.click(...q); };
  // 机器忙时牌还在飞：等它连着几帧不动再点
  const still = sel => f.waitForFunction(sel => { const n = document.querySelector(sel); if (!n) return false; const r = n.getBoundingClientRect(), at = Math.round(r.x) + ',' + Math.round(r.y); n.calm = n.at === at ? (n.calm || 0) + 1 : 0; n.at = at; return n.calm > 8; }, sel);
  for (const kind of ['item', 'mob']) {
    const slot = `#formation [data-kind=${kind}][data-pos="1"]`, old = await f.evaluate(s => document.querySelector(s).dataset.key, slot);
    const spent = await f.evaluate(k => Math.min(...[0, 1, 2, 3, 4].map(() => { const t = performance.now(); candidates(k); return performance.now() - t; })), old);
    assert(spent < 60, '候选排序 ' + spent); if (process.env.SHOTS) console.log(kind, Math.round(spent) + 'ms');
    await tap(slot); await wait(700);
    const order = await f.evaluate(k => { const list = focusCards[0].keys; return { first: list[0] === k, down: list.slice(1).every((x, i, a) => !i || powerOf(a[i - 1]) >= powerOf(x)), placed: list.slice(1).some(isPlaced), n: list.length }; }, old);
    assert(order.first && order.down && !order.placed && order.n > 1, JSON.stringify(order));
    assert.equal(await f.locator('.swapIn').count(), 0);
    // 最强的候选紧挨着这一张，不用拨就看得到
    const best = await f.evaluate(() => { const k = focusCards[0].keys[1], n = [...document.querySelectorAll('.spreadRow>.tile')].find(n => n.dataset.key === k), r = n.getBoundingClientRect(); n.id = 'best'; return { k, seen: r.left >= -4 && r.right <= innerWidth + 4 }; });
    await shot(kind + '-pick'); assert(best.seen);
    await still('#best'); await tap('#best'); await f.waitForSelector('.swapIn'); await wait(500); await shot(kind + '-compare');
    assert.equal(await f.evaluate(() => desk.browse.state), 'pair');
    await tap('.swapIn'); await wait(900); await shot(kind + '-done');
    assert.deepEqual(await f.evaluate(([s, old]) => ({ now: document.querySelector(s).dataset.key, old: isPlaced(old), browse: desk.browse.state, pile: desk.pile.state, trade: desk.trade.state }), [slot, old]),
      { now: best.k, old: false, browse: 'idle', pile: 'closed', trade: 'idle' });
  }
  assert.deepEqual(errors, []); console.log(width + '×' + height, 'ok'); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[false, [1280, 800]], [false, [955, 624]], [true, [390, 844]]].map(a => exercise(b, ...a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})();
