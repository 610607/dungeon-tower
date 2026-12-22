// 手牌的高低照真实操作走一遍：空着不占高 → 拖进来露半截、牌名贴底边 → 碰到弹出排成弧形 → 离开压低 → 拖回仓库又收起。
// 先 python3 web/build.py，再起本地服务；SHOTS=<目录> 时存图。
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = process.env.TABLE_URL || 'http://127.0.0.1:8713/';

async function exercise(browser, phone, size) {
  const [width, height] = size;
  const p = await browser.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(url);
  const f = await (await p.waitForSelector('#card-table')).contentFrame();
  await f.waitForSelector('#grid .tile.pile');
  const wait = n => p.waitForTimeout(n); await wait(700);
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] });
  const shot = async id => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `hand-${width}-${id}.png`) }); };
  const at = (sel, i = 0, v = .3) => f.evaluate(([sel, i, v]) => { const r = document.querySelectorAll(sel)[i].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * v]; }, [sel, i, v]);
  const drag = async ([x, y], [u, v]) => {
    if (phone) { await touch('touchStart', x, y); await wait(260); } else { await p.mouse.move(x, y); await p.mouse.down(); }
    for (let i = 1; i <= 12; i++) { const a = x + (u - x) * i / 12, b = y + (v - y) * i / 12; if (phone) await touch('touchMove', a, b); else await p.mouse.move(a, b); await wait(16); }
    await wait(180);
    if (phone) await touch('touchEnd'); else { await p.mouse.up(); await p.mouse.move(width / 2, height * .6, { steps: 2 }); }
    await wait(800);
  };
  const look = () => f.evaluate(() => ({ state: desk.dock.state, count: hand.entries.length, bench: document.querySelector('#bench').offsetHeight,
    pile: desk.pile.state, focus: focusCards.length, top: document.querySelector('.treasury').getBoundingClientRect().top,
    cards: [...document.querySelectorAll('#dock>.tile')].map(n => { const r = n.getBoundingClientRect(), s = n.querySelector('span'), q = s && s.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, angle: parseFloat(getComputedStyle(n).rotate) || 0, name: q && q.bottom, plate: getComputedStyle(n, '::after').opacity }; }) }));
  let s = await look();
  assert.deepEqual([s.state, s.count, s.bench], ['away', 0, 0]);
  await drag(await at('#grid .tile.pile', 1), [width / 2, height - 25]);
  s = await look(); assert.deepEqual([s.state, s.count], ['low', 1]);
  // 再放两张单牌，凑三张看平排和弧形
  await f.evaluate(() => { add(references.key('city:rune')); add(Object.keys(catalog).find(k => catalog[k].kind === 'boss')); });
  await wait(700);
  s = await look(); await shot('low');
  assert.equal(s.state, 'low'); assert.equal(s.top, 0, '整页没有跟着滚');
  assert(s.cards.every(c => c.angle === 0 && c.bottom > height && c.top < height - 40), JSON.stringify(s.cards));
  assert(s.cards[0].name <= height && s.cards[0].name > height - 12, '牌名贴着露出部分的底边 ' + s.cards[0].name);
  // 碰到（手机是点一下）整张弹出，排成弧形；手机这一下不打开
  if (phone) { await p.touchscreen.tap(...await at('#dock>.tile', 2)); } else await p.mouse.move(...await at('#dock>.tile', 1), { steps: 3 });
  await wait(700); s = await look(); await shot('raised');
  assert.equal(s.state, 'raised'); assert.equal(s.focus, 0);
  assert(s.cards.every(c => c.bottom <= height + 8), JSON.stringify(s.cards));
  assert(s.cards[0].angle < 0 && s.cards[2].angle > 0);
  if (phone) await p.touchscreen.tap(width / 2, height * .72); else await p.mouse.move(width / 2, height * .6, { steps: 3 });
  await wait(700); s = await look(); assert.equal(s.state, 'low');
  // 从半截直接拖回仓库
  for (let n = 3; n > 0; n--) { await drag(await at('#dock>.tile', 0), [width * .8, height * .72]); s = await look(); assert.equal(s.count, n - 1); }
  assert.deepEqual([s.state, s.bench], ['away', 0]);
  assert.deepEqual(errors, []);
  console.log(width + '×' + height, 'ok');
  await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { await Promise.all([[false, [1280, 800]], [false, [955, 624]], [true, [390, 844]]].map(a => exercise(b, ...a))); } finally { await b.close(); }
})().catch(e => { console.error(e.stack.slice(0, 900)); process.exitCode = 1; });
