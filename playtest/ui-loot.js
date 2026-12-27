// 就地开箱照真实操作走一遍，逐帧核对：一张战利品要么在桌上、要么在仓库里，不会两边都有或都没有；
// 点背景只收下，不会顺手打开底下的牌堆。状态和画面对不上由 web/card-lab/views.js 报错，这里收 pageerror。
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
  assert(await p.evaluate(raw => window.__import(raw, 0), late)); // 后期存档：仓库里牌多
  const wait = n => p.waitForTimeout(n); await wait(700);
  const shot = async id => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `loot-${width}-${id}.png`) }); };
  const at = (sel, i = 0) => f.evaluate(([sel, i]) => { const r = document.querySelectorAll(sel)[i].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * .4]; }, [sel, i]);
  const tap = q => phone ? p.touchscreen.tap(...q) : p.mouse.click(...q);
  const give = n => f.evaluate(n => { game.unguarded.edit(s => { s.packs = Array.from({ length: n }, () => ({ region: s.region, tier: 2 })); }); skirmish.refresh(true); }, n);
  // 每帧记一次：这一批里的每张牌在桌上还是在仓库里
  await f.evaluate(() => { window.bad = []; window.frames = 0; const seen = () => {
    const out = new Set([...document.querySelectorAll('.lootTray .lootSlot>.tile')].map(n => n.dataset.key));
    const store = new Set([...grid.querySelectorAll(':scope>.tile')].flatMap(n => n.group ? n.group.keys : [n.dataset.key]));
    for (const k of book.drops || []) { if (catalog[k]?.location && catalog[k].location !== 'bag') continue; const a = loot.holds(k), b = store.has(k);
      if (a === b || out.has(k) && b) bad.push([k, a, b, desk.loot.state]); }
    frames++; requestAnimationFrame(seen); }; seen(); });
  const look = () => f.evaluate(() => ({ loot: desk.loot.state, tray: document.querySelectorAll('.lootTray').length, pile: desk.pile.state, browse: desk.browse.state,
    packs: game.state.packs.length, count: loot.count, bad: bad.length, drops: book.drops.filter(k => catalog[k]).length, held: book.drops.filter(k => loot.holds(k)).length }));
  const until = async s => {
    await f.waitForFunction(s => desk.loot.state === s, s, { timeout: 8000 });
    if (s === 'shown') {
      assert.equal(await f.locator('.lootTray :is(.facedown,.lootSpark,.rewardInk)').count(), 0, '落定后移除牌背和临时特效');
      assert.equal(await f.evaluate(() => CardKit.present.inspect().some(a => a.channel === 'reward')), false, '落定后没有未结束的奖励动效');
    }
  };
  const is = async (want, note) => { const s = await look(); for (const k in want) assert.equal(s[k], want[k], note + ' ' + k + ' ' + JSON.stringify(s)); assert.equal(s.bad, 0, note + ' ' + JSON.stringify(await f.evaluate(() => bad.slice(0, 3)))); return s; };
  const chest = '#formation [data-tool=pack]';
  // 开到有牌的一箱为止，每次都从桌上再开
  await give(20); await tap(await at(chest)); await until('shown');
  for (let i = 0; i < 10 && !(await look()).held; i++) { await tap(await at('.lootTray nav button')); await until('shown'); }
  let s = await is({ tray: 1, pile: 'closed', browse: 'idle' }, '开一箱');
  assert(s.held > 0 && s.held === s.drops); await shot('open');
  // 点一张压暗的仓库牌堆：只收下，指针停在原地也不会摊开它
  const dim = phone ? await f.evaluate(() => { const t = document.querySelector('.lootTray').getBoundingClientRect(); const n = [...grid.querySelectorAll('.pile')].find(n => n.getBoundingClientRect().top > t.bottom + 4); const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + 20]; })
    : await f.evaluate(() => { const t = document.querySelector('.lootTray').getBoundingClientRect(); const n = [...grid.querySelectorAll('.pile')].find(n => { const r = n.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + 40)?.closest('.tile') === n; }); const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + 40]; });
  await tap(dim); await wait(60); await shot('collect');
  await is({ tray: 0, pile: 'closed', browse: 'idle', count: 0 }, '点背景');
  await until('idle'); await wait(900); await is({ loot: 'idle', pile: 'closed', browse: 'idle' }, '收下以后'); await shot('after');
  assert.equal(await f.evaluate(() => document.querySelectorAll('.arriving,.flying').length), 0);
  // 全开，再用返回键收下
  await give(12); await tap(await at(chest)); await until('shown');
  await tap(await at('.lootTray nav button', 1)); await until('shown'); await shot('all');
  await is({ packs: 0, tray: 1 }, '全开');
  // 桌上点一张看详情，关掉还在桌上
  await tap(await at('.lootTray .lootSlot>.tile')); await wait(500); await is({ browse: 'single', tray: 1, pile: 'projected' }, '看详情'); await shot('detail');
  await f.evaluate(() => dismiss()); if (!phone) await p.mouse.move(4, height - 4); await wait(300); await is({ browse: 'idle', pile: 'closed', tray: 1, loot: 'shown' }, '关详情');
  if (phone) await tap(await at('.lootTray .take')); else await p.keyboard.press('Escape');
  await until('idle'); await wait(700); await is({ loot: 'idle', tray: 0, count: 0 }, '收下');
  // 没箱时点宝箱看上一批，再点收回
  await tap(await at(chest)); await until('shown'); await is({ tray: 1, packs: 0 }, '重看');
  await tap(await at(chest)); await until('idle'); await wait(700); await is({ loot: 'idle', tray: 0 }, '再点收回');
  // 宝箱拖进仓库也算开；翻到一半点一下直接落定
  if (!phone) {
    await give(1); const [x, y] = await at(chest); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 90, height * .8, { steps: 8 }); await wait(100); await p.mouse.up(); await wait(80);
    await is({ packs: 0, tray: 1 }, '拖宝箱'); await until('shown'); await p.keyboard.press('Escape'); await wait(600);
  }
  // 战场收着：顶栏有宝箱入口
  await give(3); await f.evaluate(() => toggleBattle()); await wait(700); await tap(await at('.chestCount')); await until('shown'); await shot('bar');
  await is({ packs: 2, tray: 1 }, '顶栏开箱');
  assert(await f.evaluate(() => frames) > 60); assert.deepEqual(errors, []);
  console.log(width + '×' + height, 'ok'); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[false, [1280, 800]], [false, [955, 624]], [true, [390, 844]]].map(a => exercise(b, ...a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})().catch(e => { console.error(e.stack.slice(0, 900)); process.exitCode = 1; });
