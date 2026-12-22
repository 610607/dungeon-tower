// 牌堆的悬停和落点（鼠标）：悬停不自己摊开；拖着牌停住才摊开，松在一张上和它成堆，松在手牌的堆里插进那个位置；
// 从摊开的堆里抽走一张，那一堆重新摊开；整堆符文拖到孔上拒收并提示。
// 先 python3 web/build.py，再起本地服务；SHOTS=<目录> 时存图。
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const late = fs.readFileSync(path.join(__dirname, '../web/preview/late.save'), 'utf8');
const url = process.env.TABLE_URL || 'http://127.0.0.1:8713/';

async function exercise(browser, [width, height]) {
  const p = await browser.newPage({ viewport: { width, height } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(url);
  const f = await (await p.waitForSelector('#card-table')).contentFrame();
  await f.waitForSelector('#grid .tile.pile');
  assert(await p.evaluate(raw => window.__import(raw, 0), late)); await p.waitForTimeout(800);
  const wait = n => p.waitForTimeout(n), shot = async id => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `drop-${width}-${id}.png`) }); };
  const at = (sel, i = 0, u = .5, v = .45) => f.evaluate(([sel, i, u, v]) => { const r = document.querySelectorAll(sel)[i].getBoundingClientRect(); return [r.x + r.width * u, r.y + r.height * v]; }, [sel, i, u, v]);
  const state = () => f.evaluate(() => ({ pile: desk.pile.state, carry: desk.carry.state, hand: JSON.parse(JSON.stringify(hand.entries)) }));
  await f.evaluate(() => { formation.hidden || closeFormation(); hand.entries = []; handTree = null; showDock();
    const piles = [...grid.querySelectorAll(':scope>.pile')].filter(n => !n.group.children?.length && n.group.keys.length > 3 && ['item', 'mob'].includes(catalog[n.group.keys[0]].kind)); piles[0].id = 'pa'; piles[1].id = 'pb';
    [...grid.querySelectorAll(':scope>.pile')].find(n => catalog[n.group.keys[0]].kind === 'glyph').id = 'pg'; }); await wait(300);
  // 悬停
  await p.mouse.move(...await at('#pa')); await wait(800);
  assert.equal((await state()).pile, 'warm', '悬停只预热');
  // 点开，抽一张进手牌，那一堆重新摊开
  const n0 = await f.evaluate(() => document.querySelector('#pa').group.keys.length);
  await p.mouse.down(); await p.mouse.up(); await wait(500); assert.equal((await state()).pile, 'open');
  const dock = async () => f.evaluate(() => { const r = document.querySelector('#bench').getBoundingClientRect(); return [r.x + r.width / 2, Math.min(innerHeight - 12, r.y + r.height / 2)]; });
  const drag = async (from, to, stay = 0) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(from[0], from[1] - 24, { steps: 4 }); await wait(120); await p.mouse.move(...to, { steps: 8 }); await wait(stay || 150); };
  await drag(await at('.spreadRow>.tile', 1), await dock()); await p.mouse.up(); await wait(900);
  let s = await state(); assert.equal(s.hand.length, 1, JSON.stringify(s)); assert.equal(s.pile, 'open', '抽完重新摊开'); assert(n0); await shot('reopen');
  await p.keyboard.press('Escape'); await wait(500); assert.equal((await state()).pile, 'closed');
  // 拖手牌那一张停在另一堆上：摊开，松在一张上成堆
  const start = await at('#dock>.tile', 0, .5, .2);
  await drag(start, await at('#pb'), 200); assert.notEqual((await state()).pile, 'open', '没停够不摊开');
  await wait(600); assert.equal((await state()).pile, 'open', '停住摊开'); await shot('dwell');
  await p.mouse.up(); await wait(600);
  // 从仓库拖单张停到另一堆，松在成员上
  await f.evaluate(() => { spread.close(true); hand.entries = [[...document.querySelector('#pa').group.keys][0]].concat([{ name: 'x', entries: document.querySelector('#pb').group.keys.slice(0, 3) }]); handTree = null; showDock(); }); await wait(500);
  // 手牌里的堆：停住摊开，插进第二张的左半边 → 排在它后面
  await f.evaluate(() => { mode = 'grid'; refreshStore(); }); await wait(500);
  const one = await f.evaluate(() => { const n = [...grid.querySelectorAll(':scope>.tile[data-key]')].find(n => !n.dataset.tool && !n.group && !hand.entries.flatMap(e => e.entries || e).includes(n.dataset.key) && catalog[n.dataset.key]?.kind !== 'glyph'); n.id = 'one'; return n.dataset.key; });
  await drag(await at('#one'), await dock(), 400); await p.mouse.move(...await at('#dock>.pile'), { steps: 6 }); await wait(900);
  assert.equal((await state()).pile, 'open', '手牌的堆停住摊开');
  await p.mouse.move(...await at('#dock .spreadRow>.tile', 1, .25, .4), { steps: 6 }); await wait(300); await shot('insert');
  await p.mouse.up(); await wait(700);
  s = await state(); const box = s.hand.find(e => e.entries); assert.equal(box.entries.length, 4, JSON.stringify(s.hand)); assert.equal(box.entries.indexOf(one), 2, JSON.stringify([one, box.entries]));
  // 整堆符文拖到孔上
  await f.evaluate(() => { mode = 'stacks'; refreshStore(); openFormation(0); }); await wait(700);
  await f.evaluate(() => { document.querySelector('#pg')?.removeAttribute('id'); const low = formation.getBoundingClientRect().bottom + 10;
    [...grid.querySelectorAll(':scope>.pile')].find(n => catalog[n.group.keys[0]].kind === 'glyph' && n.getBoundingClientRect().top > low).id = 'pg'; });
  const hole = await f.evaluate(() => { for (const n of document.querySelectorAll('#formation [data-kind=item].tile')) { const r = n.getBoundingClientRect(); for (let y = r.bottom - 1; y > r.bottom - 14; y -= 2) for (let x = r.left + 4; x < r.right; x += 3) if (socketHit(n, x, y, false)) return [x, y]; } });
  assert(hole); await f.evaluate(() => { window.said = []; new MutationObserver(() => said.push(document.querySelector('#notice').textContent)).observe(document.querySelector('#notice'), { childList: true }); }); await drag(await at('#pg'), hole, 300); await shot('runes');
  assert.equal(await f.evaluate(() => drag.target?.type), 'blocked'); assert(await f.evaluate(() => said.includes(L.pileSocket)), '提示');
  await p.mouse.up(); await wait(500);
  assert.deepEqual(await f.evaluate(() => [desk.carry.state, desk.input.state, desk.trade.state]), ['idle', 'idle', 'idle']);
  assert.deepEqual(errors, []); console.log(width + '×' + height, 'ok'); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[1280, 800], [955, 624]].map(a => exercise(b, a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})();
