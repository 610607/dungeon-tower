// 手牌的高低照真实操作走一遍：空着不占高 → 拖进来压低成名签 → 碰到弹出排成弧形 → 离开压低 → 拖回仓库又收起。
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
  await f.waitForSelector('#grid .tile, #grid .emptyShelf');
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
  // 画布上最低的一行不透明像素落在窗口的什么高度
  await f.evaluate(() => { window.ink = (c, pad) => { const r = c.getBoundingClientRect(), d = c.getContext('2d').getImageData(c.width >> 1, 0, 1, c.height).data;
    let y = c.height; while (y > 0 && d[y * 4 - 1] < 200) y--; return r.top + y / c.height * r.height; }; });
  // 机器慢时帧少，等牌面换完、手牌停稳再量
  const still = () => f.waitForFunction(() => { const now = JSON.stringify([...document.querySelectorAll('#dock>.tile')].map(n => { const r = n.getBoundingClientRect(); return [r.top, r.left, n.motion?.layers[0].blend.tab, n.motion?.layers[0].blend.tab === +(cardForm(n, false) === 'tab')]; }));
    const same = window.lastHand === now && !now.includes('false'); window.lastHand = now; return same; }, null, { polling: 150, timeout: 8000 });
  const look = async () => { await still(); return f.evaluate(() => ({ state: desk.dock.state, count: hand.entries.length, bench: document.querySelector('#bench').offsetHeight,
    pile: desk.pile.state, focus: focusCards.length, top: document.querySelector('.treasury').getBoundingClientRect().top,
    cards: [...document.querySelectorAll('#dock>.tile')].map(n => { const r = n.getBoundingClientRect(), c = n.motion.layers[0].canvas, q = c.getBoundingClientRect(), pad = c.style.width ? 10 : 0;
      return { top: r.top, bottom: r.bottom, angle: parseFloat(getComputedStyle(n).rotate) || 0, form: cardForm(n, false), tab: n.motion.layers[0].blend.tab, foot: q.top + pad + r.width * 74 / 144, end: ink(c, pad) }; }) })); };
  let s = await look();
  assert.deepEqual([s.state, s.count, s.bench], ['away', 0, 0]);
  // 新档全部在场，收起战场后才能从仓库拿到对应实例。
  if (await f.evaluate(() => host.rail)) {
    assert.equal(await f.locator('#grid .tile:not([data-tool])').count(), 0);
    await f.locator('#battleToggle')[phone ? 'tap' : 'click']();
    await f.waitForSelector('#grid .tile.pile'); await wait(500);
  }
  await drag(await at('#grid .tile.pile', 1), [width / 2, height - 25]);
  s = await look(); assert.deepEqual([s.state, s.count], ['low', 1]);
  // 再放两张单牌，凑三张看平排和弧形
  await f.evaluate(() => { add(references.key('city:rune')); add(Object.keys(catalog).find(k => catalog[k].kind === 'boss')); });
  await wait(700);
  s = await look(); await shot('low');
  assert.equal(s.state, 'low'); assert.equal(s.top, 0, '整页没有跟着滚');
  const rail = await f.evaluate(() => host.rail);
  assert(s.cards.every(c => c.bottom > height && c.top < height - 22), JSON.stringify(s.cards));
  // 名签：边框收口在窗口里
  const tabs = () => rail
    ? assert(s.cards.every(c => c.form === 'full' && c.tab === 0) && s.cards[0].angle < 0 && s.cards[2].angle > 0, JSON.stringify(s.cards))
    : assert(s.cards.every(c => c.angle === 0 && c.form === 'tab' && c.tab === 1 && c.foot <= height && c.foot > height - 12 && Math.abs(c.end - c.foot) < 3), JSON.stringify(s.cards));
  tabs();
  // 碰到（手机是点一下）整张弹出，排成弧形；手机这一下不打开
  if (phone) { await p.touchscreen.tap(...await at('#dock>.tile', 2)); } else await p.mouse.move(...await at('#dock>.tile', 1), { steps: 3 });
  await wait(700); s = await look(); await shot('raised');
  assert.equal(s.state, 'raised'); assert.equal(s.focus, 0);
  assert(s.cards.every(c => c.bottom <= height + 8), JSON.stringify(s.cards));
  assert(s.cards.every(c => c.form === 'full' && c.tab === 0), JSON.stringify(s.cards));
  assert(s.cards[0].angle < 0 && s.cards[2].angle > 0);
  if (phone) await p.touchscreen.tap(width / 2, height * .72); else await p.mouse.move(width / 2, height * .6, { steps: 3 });
  await wait(900); s = await look(); assert.equal(s.state, 'low'); tabs();
  // 从名签直接拖回仓库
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
