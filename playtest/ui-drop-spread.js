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
  await f.waitForSelector('#grid .tile, #grid .emptyShelf');
  assert(await p.evaluate(raw => window.__import(raw, 0), late)); await p.waitForTimeout(800);
  const wait = n => p.waitForTimeout(n), shot = async id => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `drop-${width}-${id}.png`) }); };
  const at = (sel, i = 0, u = .5, v = .45) => f.evaluate(([sel, i, u, v]) => { const r = document.querySelectorAll(sel)[i].getBoundingClientRect(); return [r.x + r.width * u, r.y + r.height * v]; }, [sel, i, u, v]);
  const state = () => f.evaluate(() => ({ pile: desk.pile.state, carry: desk.carry.state, hand: JSON.parse(JSON.stringify(hand.entries)) }));
  await f.evaluate(() => { formation.hidden || closeFormation(); hand.entries = []; handTree = null; showDock();
    const piles = [...grid.querySelectorAll(':scope>.pile')].filter(n => !n.group.children?.length && n.group.keys.length > 3 && ['item', 'mob'].includes(catalog[n.group.keys[0]].kind)); piles[0].id = 'pa'; piles[1].id = 'pb';
    [...grid.querySelectorAll(':scope>.pile')].find(n => catalog[n.group.keys[0]].kind === 'glyph').id = 'pg'; }); await wait(300);
  // 等战场收起、仓库移到终点再取坐标。
  await f.evaluate(() => Promise.all(document.querySelector('#surface').getAnimations().map(a => a.finished)));
  // 悬停
  await p.mouse.move(...await at('#pa')); await wait(800);
  assert.equal((await state()).pile, 'warm', '悬停只预热');
  // 点开，抽一张进手牌，那一堆重新摊开
  const [source, other] = await f.evaluate(() => ['#pa', '#pb'].map(id => document.querySelector(id).group.keys));
  await p.mouse.down(); await p.mouse.up(); await wait(500); assert.equal((await state()).pile, 'open');
  const dock = async () => f.evaluate(() => { const r = document.querySelector('#bench').getBoundingClientRect(); return [r.x + r.width / 2, Math.min(innerHeight - 12, r.y + r.height / 2)]; });
  const drag = async (from, to, stay = 0) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(from[0], from[1] - 24, { steps: 4 }); await wait(120); await p.mouse.move(...to, { steps: 8 }); await wait(stay || 150); };
  // 宽屏经过第二堆并停到摊开，最后仍放在手牌空位。窄屏直接放入。
  if (width === 1280) {
    await drag(await at('.spreadRow>.tile', 1), await at('#pb'));
    await f.waitForFunction(() => drag?.revealed, null, { timeout: 5000 });
    await p.mouse.move(...await dock(), { steps: 5 }); await wait(170);
  } else await drag(await at('.spreadRow>.tile', 1), await dock());
  await p.mouse.up();
  await f.waitForFunction(() => desk.pile.state === 'open' && !drag, null, { timeout: 5000 });
  await wait(400);
  let s = await state(); assert.equal(s.hand.length, 1, JSON.stringify(s)); assert.equal(s.pile, 'open', '抽完重新摊开'); assert(source.includes(s.hand[0]));
  // 入手后仓库的堆会重建。用实例编号检查归属，不沿用旧节点。
  assert(await f.evaluate(k => ![...grid.querySelectorAll(':scope>.tile')].some(n => n.group?.keys.includes(k) || n.dataset.key === k), s.hand[0])); await shot('reopen');
  await p.keyboard.press('Escape'); await wait(500); assert.equal((await state()).pile, 'closed');
  // 拖手牌那一张停在另一堆上：摊开，松在一张上成堆
  const start = await at('#dock>.tile', 0, .5, .2);
  await drag(start, await at('#pb'), 200); assert.notEqual((await state()).pile, 'open', '没停够不摊开');
  await wait(600); assert.equal((await state()).pile, 'open', '停住摊开'); await shot('dwell');
  await p.mouse.up(); await wait(600);
  // 从仓库拖单张停到另一堆，松在成员上
  await f.evaluate(([a, b]) => { spread.close(true); // 测试准备只取未上阵实例，不能直接把已上阵的实例塞进存档。
    const keys=[...a,...b].filter(k=>!isPlaced(k));
    hand = { entries: [keys[0], { name: 'x', entries: keys.slice(1, 4) }] }; handTree = null; showDock(); }, [source, other]); await wait(500);
  assert.equal((await state()).hand[1].entries.length, 3);
  // 手牌里的堆：停住摊开，按牌堆顺序从第二张的后沿插入
  await f.evaluate(() => { mode = 'grid'; refreshStore(); }); await wait(500);
  const one = await f.evaluate(() => { const n = [...grid.querySelectorAll(':scope>.tile[data-key]')].find(n => !n.dataset.tool && !n.group && !hand.entries.flatMap(e => e.entries || e).includes(n.dataset.key) && catalog[n.dataset.key]?.kind !== 'glyph'); n.id = 'one'; return n.dataset.key; });
  await drag(await at('#one'), await dock(), 400);
  await f.waitForFunction(() => desk.dock.state === 'raised', null, { timeout: 5000 });
  await p.mouse.move(...await at('#dock>.pile'), { steps: 6 });
  // 展开层挂在桌面，基准牌留在手牌里。先核对来源，避免误命中仓库刚收回的牌堆。
  await f.waitForFunction(() => {
    const view=spread.snapshot();
    return desk.pile.state==='open' && view && dock.contains(view.base) &&
      view.row.isConnected && !view.row.classList.contains("folding") && view.row.children.length===3;
  }, null, { timeout: 5000 });
  await wait(450);
  assert.equal((await state()).pile, 'open', '手牌的堆停住摊开');
  await p.mouse.move(...await f.evaluate(()=>{
    const r=spread.snapshot().row.children[1].getBoundingClientRect();
    return [r.left+r.width*(host?.rail ? .75 : .25),r.top+r.height*.4];
  }), { steps: 6 }); await wait(300); await shot('insert');
  await p.mouse.up(); await wait(700);
  s = await state(); const box = s.hand.find(e => e.entries); assert.equal(box.entries.length, 4, JSON.stringify(s.hand)); assert.equal(box.entries.indexOf(one), 2, JSON.stringify([one, box.entries]));
  // 整堆符文拖到孔上
  await f.evaluate(() => { mode = 'stacks'; refreshStore(); openFormation(0); }); await wait(700);
  await f.evaluate(() => { document.querySelector('#pg')?.removeAttribute('id'); const low = formation.getBoundingClientRect().bottom + 10;
    [...grid.querySelectorAll(':scope>.pile')].find(n => catalog[n.group.keys[0]].kind === 'glyph' && n.getBoundingClientRect().top > low).id = 'pg'; });
  await f.locator('#pg').evaluate(n => n.scrollIntoView({block:'center'}));
  await wait(450);
  const hole = await f.evaluate(() => { for (const n of document.querySelectorAll('#formation [data-kind=item].tile')) { const r = n.getBoundingClientRect(); for (let y = r.bottom - 1; y > r.bottom - 14; y -= 2) for (let x = r.left + 4; x < r.right; x += 3) if (socketHit(n, x, y, false)) return [x, y]; } });
  assert(hole); await f.evaluate(() => { window.said = []; new MutationObserver(() => said.push(document.querySelector('#notice').textContent)).observe(document.querySelector('#notice'), { childList: true }); }); await drag(await at('#pg'), hole, 300); await shot('runes');
  assert.equal(await f.evaluate(() => drag.target?.type), 'blocked'); assert(await f.evaluate(() => host.rail ? !said.includes(L.pileSocket) : said.includes(L.pileSocket)), '新牌桌拒收只用动效');
  await p.mouse.up(); await wait(500);
  assert.deepEqual(await f.evaluate(() => [desk.carry.state, desk.input.state, desk.trade.state]), ['idle', 'idle', 'idle']);
  assert.deepEqual(errors, []); console.log(width + '×' + height, 'ok'); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[1280, 800], [955, 624]].map(a => exercise(b, a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})();
