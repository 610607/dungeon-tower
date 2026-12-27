// 未读亮边：新开的牌收进仓库后亮边、牌堆写“新 N”；点开看过、摊开过再合上、上了场，标记都灭，写回核心。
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
  const wait = n => p.waitForTimeout(n), shot = async id => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `unread-${width}-${id}.png`) }); };
  const tap = async sel => { const q = await f.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * .4]; }, sel); if (phone) await p.touchscreen.tap(...q); else await p.mouse.click(...q); };
  // 标记、状态机、核心三处要对得上
  const look = () => f.evaluate(() => {
    const s = game.state, core = new Set([['mob', s.mobs], ['item', s.items], ['boss', s.bosses]].flatMap(([k, l]) => l.filter(v => v.isNew).map(v => k + ':' + v.uid)));
    const marks = [...grid.querySelectorAll(':scope>.tile')].reduce((n, t) => n + (t.group ? t.group.keys : [t.dataset.key]).filter(unread.has).length, 0);
    const said = [...grid.querySelectorAll(':scope>.tile')].reduce((n, t) => n + (t.group ? +(t.querySelector('.freshCount')?.textContent.match(/\d+/)?.[0] || 0) : +t.classList.contains('unread')), 0);
    return { state: desk.unread.state, size: unread.size, core: core.size, marks, said };
  });
  const same = async note => { const s = await look(); assert.equal(s.state, s.size ? 'some' : 'none', note + JSON.stringify(s)); assert.equal(s.said, s.marks, note + JSON.stringify(s)); return s; };
  assert.equal((await same('读档')).size, 0, '旧存档攒下的不算新牌');
  // 开 24 箱收下，仓库里出现标记
  await f.evaluate(() => { game.unguarded.edit(s => { s.packs = Array.from({ length: 24 }, () => ({ region: s.region, tier: 2 })); }); skirmish.refresh(true); loot.tap(null, true); });
  await f.waitForFunction(() => desk.loot.state === 'shown', null, { timeout: 8000 });
  await f.evaluate(() => loot.collect()); await wait(700);
  let s = await same('收下'); assert(s.size > 1, JSON.stringify(s)); assert.equal(s.marks, s.size);
  await f.evaluate(() => { const n = grid.querySelector(':scope>.tile.unread'); n.scrollIntoView({ block: 'center' }); }); await wait(300); await shot('fresh');
  // 摊开一堆再合上：这一堆灭
  const pile = await f.evaluate(() => { const n = [...grid.querySelectorAll(':scope>.pile.unread')].find(n => !n.group.children?.length); if (!n) return null; n.scrollIntoView({ block: 'center' }); n.id = 'pileA'; return n.group.keys.filter(unread.has).length; });
  assert(pile); await wait(300); await tap('#pileA'); await wait(700); await shot('spread');
  assert.equal(await f.evaluate(() => desk.pile.state), 'open'); assert.equal((await same('摊开')).size, s.size);
  await f.evaluate(() => { const n = document.querySelector('#pileA'); n.classList.add('x'); }); await p.keyboard.press('Escape'); await wait(500);
  let t = await same('合上'); assert.equal(t.size, s.size - pile, '合上 ' + JSON.stringify([s, t, pile]));
  // 在牌堆里点一张看详情：只有这一张先灭
  const key = await f.evaluate(() => { const n = grid.querySelector(':scope>.tile.unread'); if (!n) return null; const k = (n.group?.keys || [n.dataset.key]).find(unread.has); focusCard(n.group ? tile(document.createElement('div'), k) : n); return k; });
  if (key) { await wait(300); assert(!await f.evaluate(k => unread.has(k), key)); assert.equal((await same('详情')).size, t.size - 1); await f.evaluate(() => dismiss()); }
  // 写回核心
  await f.waitForFunction(() => { const s = game.state; return [...s.mobs, ...s.items, ...s.bosses].filter(v => v.isNew).length === unread.size; }, null, { timeout: 5000 });
  assert.deepEqual(errors, []); console.log(width + '×' + height, 'ok', s.size, '→', (await look()).size); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[false, [1280, 800]], [false, [955, 624]], [true, [390, 844]]].map(a => exercise(b, ...a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})();
