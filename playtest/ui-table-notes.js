// 零散的几处：详情开着时战场挂件收起；点详情底边是展开；Esc 不收战场；牢满只提示；一行装不下写还有几人；标记的人没抓到说一声。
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
  const wait = n => p.waitForTimeout(n), shot = async id => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `notes-${width}-${id}.png`) }); };
  const press = q => phone ? p.touchscreen.tap(...q) : p.mouse.click(...q);
  const at = (sel, v = .3) => f.evaluate(([sel, v]) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * v]; }, [sel, v]);
  await f.evaluate(() => { window.said = []; new MutationObserver(() => said.push(document.querySelector('#notice').textContent)).observe(document.querySelector('#notice'), { childList: true }); });
  // Esc 什么都没开时不动战场
  await p.keyboard.press('Escape'); await wait(300); assert(await f.evaluate(() => !formation.hidden), 'Esc 不收战场');
  // 换页：战场不跳
  const top = () => f.evaluate(() => [desk.page.state, Math.round(formation.getBoundingClientRect().top)]), first = await top(); assert.equal(first[0], 'store');
  for (const [next, town, id] of [[true, true, 'city'], [true, false, 'plans'], [false, false, 'store']]) { await f.evaluate(([n, t]) => switchPage(n, t), [next, town]); await wait(200); assert.deepEqual(await top(), [id, first[1]]); }
  // 详情：挂件收起，点底边展开，关掉以后挂件恢复
  const live = await f.evaluate(() => desk.gauges.state); assert.notEqual(live, 'hidden');
  await press(await at('#formation [data-kind=item][data-pos="1"]')); await wait(700);
  assert.deepEqual(await f.evaluate(() => [desk.browse.state, desk.gauges.state]), ['single', 'hidden']);
  await f.waitForFunction(() => { const r = document.querySelector('#read .fullCard').getBoundingClientRect(), k = [r.x, r.y, r.width, r.height].map(Math.round).join(), same = window.box === k; window.box = k; return same; }, null, { polling: 150 });
  await press(await at('#read .fullCard', .945));
  await f.waitForFunction(() => desk.browse.state === 'single' && focusCards[0].node.progress > .5, null, { timeout: 5000 }); await shot('open');
  await f.evaluate(() => dismiss()); await wait(400); assert.equal(await f.evaluate(() => desk.gauges.state), live);
  // 牢满：只提示，不弹框
  const guest = await f.evaluate(() => { game.unguarded.edit(s => { Object.assign(s.runes, { capture: 1, recruit: 1 }); }); const c = game.jailCap(); game.unguarded.edit(s => { while ((s.jail ||= []).length < c) s.jail.push({ ...JSON.parse(JSON.stringify(s.jail[0])), id: 9e6 + s.jail.length, visitorId: 9e6 + s.jail.length }); }); encounters.sync(); return { full: game.state.jail.length >= c, id: game.state.visitors.find(v => !v.done && v.fi === floorIndex && v.progress >= 0)?.id }; });
  assert(guest.full);
  await f.waitForSelector('#formation [data-role=visitor]', { timeout: 20000, state: 'attached' });
  const open = await f.evaluate(async () => { const n = document.querySelector('#formation [data-role=visitor]'); n.click(); await 0; return { id: n.dataset.person, watch: game.state.watch, cap: game.captureOpen(), jail: game.state.jail.length + '/' + game.jailCap(), text: document.querySelector('#review').innerText, open: document.querySelector('#review').open, said: said.at(-1) }; });
  assert(!open.open && open.said.includes('牢房已满'), JSON.stringify(open));
  // 一行装不下
  const chip = await f.evaluate(() => { const rail = document.querySelector('.encounters'), box = rail.getBoundingClientRect(), hidden = [...rail.children].filter(c => { const r = c.getBoundingClientRect(); return r.left + r.width / 2 > box.right; }).length; const c = document.querySelector('.railMore'); return { hidden, text: c?.textContent, title: c?.title }; });
  if (chip.hidden) assert(chip.text === '+' + chip.hidden && chip.title.includes(String(chip.hidden)), JSON.stringify(chip)); else assert(!chip.text, JSON.stringify(chip));
  await shot('rail');
  // 标记的人离场
  await f.waitForFunction(() => game.state.visitors.some(v => !v.done), null, { timeout: 30000 });
  await f.evaluate(() => { game.unguarded.edit(s => { s.jail.length = 0; s.watch = s.visitors.find(v => !v.done)?.id || 0; }); encounters.sync(); game.unguarded.edit(s => { const v = s.visitors.find(v => v.id === s.watch); v.done = true; s.watch = 0; }); encounters.sync(); });
  assert(await f.evaluate(() => said.includes(L.encounter.lost)), '没抓到');
  assert.deepEqual(errors, []); console.log(width + '×' + height, 'ok', JSON.stringify(chip)); await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { for (const r of await Promise.allSettled([[false, [1280, 800]], [false, [955, 624]], [true, [390, 844]]].map(a => exercise(b, ...a)))) if (r.status === 'rejected') { console.error(r.reason.stack.slice(0, 900)); process.exitCode = 1; } } finally { await b.close(); }
})();
