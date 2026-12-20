// 六人试玩页（dist/company.html）进游戏点一遍：来客、牢房收编、换装、上阵、演武、刷新后还在、恢复原装、
// 换人、第二个同职业俘虏、分开穿戴、追踪。手机 390 和桌面 1280 各一遍。原美术仓库的 aurora/battle/browser.cjs、slots.cjs。
//   node playtest/art-battle.js [截图目录]
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { build, browser, page, shots } = require('./art-page.js');

async function open(b, width, height, name) {
  const phone = width <= 760, errs = [];
  const p = await b.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
  p.on('pageerror', e => { errs.push(e.message); console.error(e); });
  p.on('console', e => { if (['error', 'warning'].includes(e.type())) errs.push(e.text()); });
  p.setDefaultTimeout(12000);
  const url = 'http://localhost:8243/' + name + '/';
  const html = fs.readFileSync(page('company.html'));
  await p.route(url, r => r.fulfill({ contentType: 'text/html', body: html }));
  await p.goto(url);
  const click = s => phone ? p.tap(s) : p.click(s);
  // 牢房默认收起：等有人关进来，再展开
  const jail = async () => {
    await p.waitForSelector('[data-jailtog].has', { timeout: 60000 });
    if (await p.getAttribute('[data-jailtog]', 'aria-expanded') !== 'true') await click('[data-jailtog]');
    await p.waitForSelector('[data-recruit]');
  };
  return { p, errs, click, phone, jail };
}

async function recruit(b, width, height, dir) {
  const { p, errs, click, jail: openJail } = await open(b, width, height, 'battle');
  const shot = async name => {
    await p.waitForTimeout(240);
    assert.deepEqual(errs, []);
    await p.screenshot({ path: path.join(dir, width + '-' + name + '.png') });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  };
  const look = () => p.evaluate(() => __T.state.mobs.find(x => x.visitorId === 1));
  const face = () => p.locator('.head-preview').evaluate(c => c.toDataURL());
  const select = async (cat, id) => { await click('[data-cat=' + cat + ']'); await click('[data-choice=' + id + ']'); };
  const dress = '.crew-owner [data-dress]';
  await p.evaluate(() => localStorage.setItem('dicheng-tower-idle-v5', 'protected'));
  await click('#mbox [data-close]');
  await p.waitForFunction(() => __T.state.visitors.some(v => v.id === 1));
  await shot('arrival');
  await click('[data-w=team]');
  // 节奏放慢以后（局内时间半速）第一个俘虏要十来秒
  await openJail();
  await shot('capture');
  const jail = await p.evaluate(() => __T.state.jail[0]);
  assert.equal(jail.visitorId, 1);
  assert.match(await p.locator('.pc-id strong').first().innerText(), /伊凡/);
  await click('[data-recruit]'); await click('[data-exitperson]');  // 收编后先落在本人的卡上（2026-12-19），退回同伴页
  await shot('recruit');
  assert.equal((await look()).id, jail.kind);
  await click(dress);
  const original = await face();
  await select('hair', 'lyra');
  await click('footer [data-dismiss]');
  await click(dress);
  assert.equal(await face(), original);
  await select('outfit', 'vio');
  await select('hat', 'pin');
  await select('cape', 'pine');
  await select('gear', 'hunter');
  await select('hair', 'lyra');
  await shot('fitting');
  const changed = await face();
  assert.notEqual(changed, original);
  await click('[data-wear]');
  await click('[data-field]');
  await shot('field');
  const worn = await look();
  assert.deepEqual(Object.values(worn.costumes)[0], { outfit: 'vio', hair: 'lyra', hat: 'pin', cape: 'pine', gear: 'hunter' });
  assert.equal(await p.evaluate(uid => __T.placeOf('mob', uid)?.si, worn.uid), 1);
  await click('[data-showcase]');
  await click('[data-pose=attack]');
  await shot('demo');
  await click('[data-return]');
  await p.reload();
  // 上阵以后停在布置页（2026-12-19），刷新回来也在布置页：切回同伴页，再选他
  await click('[data-w=team]');
  await click('[data-team="mob:' + jail.kind + '"]');
  await p.waitForSelector(dress);
  await click(dress);
  assert.equal(await face(), changed);
  assert.deepEqual((await look()).costumes, worn.costumes);
  await click('[data-restore]');
  assert.equal(await face(), original);
  await click('footer [data-dismiss]');
  assert.equal(await p.evaluate(() => localStorage.getItem('dicheng-tower-idle-v5')), 'protected');
  await shot('restored');
  console.log(width, '收编、换装、上阵、演武、刷新、恢复原装：通过');
  await p.close();
}

// 第二个部下位放满时换人，再收一个同职业的，各穿各的
async function slots(b, width, height, dir) {
  const { p, errs, click, jail } = await open(b, width, height, 'slots');
  const snap = name => p.screenshot({ path: path.join(dir, width + '-' + name + '.png') });
  await click('[data-close]');
  await p.evaluate(() => __T.deployAll()); // 一键上阵按钮 12-13 去掉了，测试直接补位
  await click('[data-w=team]');
  await jail();
  await click('[data-recruit]'); await click('[data-exitperson]');  // 收编后先落在本人的卡上（2026-12-19），退回同伴页
  await p.waitForSelector('[data-replace]');
  await snap('full');
  const unit = await p.evaluate(() => __T.state.mobs.find(m => m.visitorId === 1));
  const placed = () => p.evaluate(() => __T.state.floors[0].mobs);
  assert.deepEqual(await placed(), [3, 4]);
  await click('[data-replace]');
  await p.waitForSelector('.dk[data-ready=mob]');
  assert.deepEqual(await placed(), [3, 4]);
  // 布置栏收成一行按钮以后（12-16），槽只在战斗区的卡上：点画布上那张卡
  const hit = (await p.evaluate(() => window.__hits())).find(h => h.kind === 'mob' && h.fi === 0 && h.si === 1);
  await p.mouse.click(hit.cx, hit.cy);
  assert.deepEqual(await placed(), [3, unit.uid]);
  // 再塞一个同职业的俘虏，之后走真界面
  await p.evaluate(() => __T.edit(s => {
    s.jail = [{ id: s.uidSeq++, visitorId: 2, kind: 'novice', rar: 0, ilvl: 1, bounty: 12, region: 'village' }];
    s.magic = 1000;
  }));
  await click('[data-w=team]');
  await jail();
  await click('[data-recruit]'); await click('[data-exitperson]');  // 收编后先落在本人的卡上（2026-12-19），退回同伴页
  await p.waitForSelector('[data-buy="mob:0"]');
  await click('[data-buy="mob:0"]');
  await click('[data-field]');
  assert.equal((await placed()).length, 3);
  await click('.crew-owner [data-dress]');
  await click('[data-cat=hair]');
  await click('[data-choice=suri]');
  await click('[data-wear]');
  const members = await p.evaluate(() => __T.state.mobs.filter(m => m.visitorId));
  assert(!members[0].costumes);
  assert.equal(Object.values(members[1].costumes)[0].hair, 'suri');
  assert.equal((await placed())[2], members[1].uid);
  await click('[data-w=here]');
  await click('[data-dk=hunt]');
  await p.waitForTimeout(450);
  await snap('tracking');
  const size = await p.locator('#hunt-grid').evaluate(el => [el.clientHeight, el.scrollHeight]);
  assert.deepEqual(errs, []);
  assert(size[1] <= size[0] + 1);
  console.log(width, '换人、加位、第二个俘虏、分开穿戴、追踪：通过');
  await p.close();
}

(async () => {
  build();
  const dir = shots(), b = await browser();
  try {
    for (const [w, h] of [[390, 844], [1280, 800]]) { await recruit(b, w, h, dir); await slots(b, w, h, dir); }
  } finally { await b.close(); }
  console.log('截图在 ' + dir);
})().catch(e => { console.error(e); process.exitCode = 1; });
