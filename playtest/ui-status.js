// 战场状态：卡面上是图标，不写字也不写数；鼠标指着图标抽出详情，移开收回，点下去照旧看牌；手指点图标看状态。
// 状态和画面对不上由 web/card-lab/views.js 报错，这里收 pageerror。先 python3 web/build.py，再起本地服务；SHOTS=<目录> 时存图。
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
  assert(await p.evaluate(raw => window.__import(raw, 0), late));
  const wait = n => p.waitForTimeout(n), shot = async id => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `status-${width}-${id}.png`) }); };
  // 等到有来客带着两种以上状态，停下来看
  await f.waitForFunction(() => { const v = game.state.visitors.find(v => !v.done && v.fi === floorIndex && v.progress > .6 && statusLeaf.of(v).length > 1);
    if (!v || !formation.querySelector(`[data-person="${v.id}"]`)) return false; window.who = v.id; if (skirmish.running()) skirmish.activate('watch'); return true; }, null, { polling: 100, timeout: 40000 });
  await f.evaluate(() => formation.querySelector(`[data-person="${who}"]`).scrollIntoView({ inline: 'nearest', block: 'nearest' })); await wait(900);
  const spot = i => f.evaluate(i => { const n = formation.querySelector(`[data-person="${who}"]`), r = n.getBoundingClientRect(), k = r.width / 144;
    const list = statusLeaf.of(game.state.visitors.find(v => v.id === who)), c = statusCell(list.length, i, true); return [r.x + (c.x + c.size / 2) * k, r.y + (c.y + c.size / 2) * k]; }, i);
  const look = () => f.evaluate(() => ({ leaf: desk.leaf.state, on: !!document.querySelector('.statusLeaf.on'), browse: desk.browse.state, sheet: document.querySelector('#choice, dialog[open]') && !!document.querySelector('dialog[open]') }));
  const is = async (want, note) => { const s = await look(); for (const k in want) assert.equal(s[k], want[k], note + ' ' + JSON.stringify(s)); };
  const face = await f.evaluate(() => campaign.meter(game.state.visitors.find(v => v.id === who), 1));
  assert(face.st.length > 1 && !('label' in face)); await shot('face');
  if (phone) await p.touchscreen.tap(...await spot(0)); else await p.mouse.move(...await spot(0), { steps: 3 });
  await wait(300); await is({ leaf: 'shown', on: true, sheet: false }, '指着图标'); await shot('leaf');
  if (phone) await p.touchscreen.tap(width / 2, height * .8); else await p.mouse.move(width / 2, height * .8, { steps: 3 });
  await wait(300); await is({ leaf: 'hidden', on: false }, '移开');
  if (phone) { await p.touchscreen.tap(...await spot(0)); await wait(300); await p.touchscreen.tap(...await spot(0)); await wait(300); await is({ leaf: 'hidden', sheet: false }, '再点一下收回'); }
  else { await p.mouse.click(...await spot(0)); await wait(400); await is({ sheet: true }, '鼠标点下去打开来客'); }
  assert.deepEqual(errors, []); console.log(width + '×' + height, 'ok'); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[false, [1280, 800]], [false, [955, 624]], [true, [390, 844]]].map(a => exercise(b, ...a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})();
