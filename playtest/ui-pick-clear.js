// 多选：选几张，点“全部取消”一次清空，牌回到各自位置，选牌机回到 idle；Esc 也一样。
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
  const look = () => f.evaluate(() => ({ state: desk.selection.state, bar: !document.querySelector('#multi').hidden, marked: document.querySelectorAll('[data-pick=all],[data-pick=some]').length }));
  const pick = async () => { for (let i = 0; i < 3; i++) await f.evaluate(i => multi.toggle([...grid.querySelectorAll('.tile.pile')][i]), i); await p.waitForTimeout(500); };
  await pick(); let s = await look(); assert.equal(s.state, 'picking'); assert(s.bar && s.marked);
  if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `pick-${width}.png`) });
  const r = await f.evaluate(() => { const b = document.querySelector('.pickCancel'), r = b.getBoundingClientRect(), n = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { x: r.x + r.width / 2, y: r.y + r.height / 2, on: n === b, left: Math.min(...[...b.parentNode.children].map(n => n.getBoundingClientRect().left)), right: r.right }; });
  assert(r.on && r.left >= 0 && r.right <= width, JSON.stringify(r));
  if (phone) await p.touchscreen.tap(r.x, r.y); else await p.mouse.click(r.x, r.y);
  await p.waitForTimeout(500); assert.deepEqual(await look(), { state: 'idle', bar: false, marked: 0 });
  await pick(); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  assert.deepEqual(await look(), { state: 'idle', bar: false, marked: 0 }, 'Esc');
  assert.deepEqual(errors, []); console.log(width + '×' + height, 'ok'); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[false, [1280, 800]], [false, [955, 624]], [true, [390, 844]]].map(a => exercise(b, ...a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})();
