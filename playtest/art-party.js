// 常规试玩页（dist/classic.html，旧入口）里纸娃娃点一遍：来客头像不跳、血和士气实时变、俘虏头像、收编、换装、
// 上阵、层主、导出再导入；还有常规开局、来客身份、旧式衣装存档、恢复原装、两个页面存档分开。
// 手机 390 和桌面 1280 各一遍。原美术仓库的 party/test-web.cjs（进游戏那半）和 aurora/battle/live.cjs。
//   node playtest/art-party.js [截图目录]
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { build, browser, page, shots } = require('./art-page.js');

async function open(b, width, name, save) {
  const mobile = width === 390, errors = [];
  const p = await b.newPage({ viewport: { width, height: mobile ? 844 : 800 }, isMobile: mobile, hasTouch: mobile });
  // 给了存档就从它开局（只在第一次进页面时放）
  if (save) await p.addInitScript(raw => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('dicheng-tower-idle-v5', raw); sessionStorage.setItem('seeded', '1'); } }, save);
  p.on('pageerror', e => errors.push(e.message.slice(0, 140)));
  p.setDefaultTimeout(9000);
  const url = 'http://localhost:8243/' + width + '/' + name + '/';
  const body = fs.readFileSync(page('classic.html'), 'utf8');
  await p.route(url, r => r.fulfill({ contentType: 'text/html', body }));
  await p.goto(url);
  // 核心是异步编的 WebAssembly：等 __T 挂上再动（自动检查的机器慢，12-15 PR 158 在这里没等到）
  await p.waitForFunction(() => window.__T, null, { timeout: 30000 });
  const click = s => mobile ? p.tap(s) : p.click(s);
  // 「同伴」页按进度解锁、牢房默认收起：测试里直接打开
  const team = async () => {
    await p.evaluate(() => __T.edit(s => { s.feats = Object.assign(s.feats || {}, { tab_team: 1 }); }));
    await click('[data-w=team]');
    // 牢里有人时这页直接落在那人的卡上（2026-12-19），没有收起的牢房栏
    await p.waitForSelector('[data-jailtog], .pc-face');
    if (await p.locator('[data-jailtog]').count() && await p.getAttribute('[data-jailtog]', 'aria-expanded') !== 'true') await click('[data-jailtog]');
  };
  return { p, errors, click, mobile, team };
}

async function exercise(b, width, dir) {
  // 种子 5 的新局面当存档
  const { createGame } = require('./core.js');
  const fresh = createGame(require('../content/tower.json'), null, { seed: 5 });
  const { p, errors, click, mobile, team } = await open(b, width, 'party', fresh.exportSave());
  fresh.free();
  if (await p.locator('#mbox [data-close]').count()) await click('#mbox [data-close]');
  // 把一个真来客停在走廊空处，点它：看提示里的头像，再分别改血和士气，看提示实时变、头像不跳。
  // 放好位置、等几帧画出来、点下去在同一次 evaluate 里做完。
  await p.evaluate(() => document.getElementById('pause').click());
  await p.evaluate(() => {
    const g = __T, now = () => (g.edit(() => {}), g.state);
    for (let i = 0; i < 400 && !now().visitors.length; i++) g.step(.1);
    g.drainFx();
  });
  await p.waitForFunction(() => !document.querySelector('#toast.on'), null, { timeout: 15000 });
  await p.evaluate(() => __T.edit(s => {
    const v = s.visitors[0];
    for (const other of s.visitors.slice(1)) other.progress = -1;
    Object.assign(v, { progress: .41, state: 'walk', hp: v.hpMax, sp: v.spMax });
  }));
  // 来客在画布上的点击框（stage.js 的 __people），点它的中间
  const id = await p.evaluate(() => __T.state.visitors[0].id);
  await p.waitForFunction(id => (window.__people() || []).some(h => h.id === id), id);
  // 点来客现在开人物卡（2026-12-19，开着的时候战斗停表，卡是当时的局面）：看头像，关掉改血、改士气再开，头像不跳、数跟着变
  const sheet = '#modal.on .visitor-sheet';
  const look = async () => {
    for (let i = 0; i < 5; i++) {
      const hit = await p.evaluate(id => window.__people().find(h => h.id === id), id);
      if (hit) await p.mouse.click(hit.cx, hit.cy);
      if (await p.locator(sheet + ' .pc-face .art-icon').waitFor({ timeout: 2000 }).then(() => true, () => false)) break;
    }
    return [await p.getAttribute(sheet + ' .pc-face .art-icon', 'style'), await p.locator(sheet + ' .pc-vitals').innerText()];
  };
  const shut = async () => { await click(sheet + ' [data-close]'); await p.waitForFunction(() => !document.querySelector('#modal.on')); };
  const [art, full] = await look();
  assert(art.includes('--party-'));
  assert.match(full, /生命 \d+ \/ \d+/);
  await shut();
  await p.evaluate(() => __T.edit(s => { s.visitors[0].hp = 1; }));
  const [art1, hurt] = await look();
  assert.match(hurt, /生命 1 \//);
  assert.equal(art1, art);
  await shut();
  await p.evaluate(() => __T.edit(s => { s.visitors[0].sp = 1; }));
  const [art2, shaken] = await look();
  assert.match(shaken, /士气 1 \//);
  assert.equal(art2, art);
  await shut();
  await p.evaluate(() => document.getElementById('pause').click());
  // 加快第一次交手，逼出同时打空，像 ten-minute.test 那样
  const first = await p.evaluate(() => {
    // 页面里局面最多 50 毫秒并一次，一口气推进时用 now() 拿最新的
    const g = __T, now = () => (g.edit(() => {}), g.state);
    // 降服、收编是天赋（2026-12-19）：点上才抓得到人
    g.edit(s => { s.open.push('border', 'trade', 'outpost'); s.magic = 1e8; s.jail = []; s.runes = Object.assign(s.runes || {}, { capture: 1, recruit: 1 }); });
    for (let i = 0; i < 1200; i++) {
      g.step(.1);
      const v = now().visitors.find(x => !x.done && !x.leader && x.state === 'fight' && g.KINDS[x.kind] && !g.KINDS[x.kind].ransom_x);
      if (!v) continue;
      g.edit(s => { s.jail = []; });
      g.watchVisitor(v.id);  // 降服要先标记（悬赏令，2026-12-19）
      g.edit(s => { const w = s.visitors.find(o => o.id === v.id); w.hp = w.sp = 0; });
      const mine = () => (now().jail || []).find(j => j.visitorId === v.id);
      for (let a = 0; a < 200 && !mine(); a++) g.step(.1);
      const j = mine();
      if (j) return [v.id, v.kind, j.id, j.visitorId];
    }
  });
  assert.equal(first[0], first[3]);
  await team();
  const style = async selector => {
    await p.waitForFunction(s => document.querySelector(s)?.getAttribute('style')?.includes('--party-'), selector);
    return p.getAttribute(selector, 'style');
  };
  const captive = await style('.pc-face .art-icon');
  assert(captive.includes('-head'));
  const face = captive.match(/--party-([a-z0-9-]+)-captive/)[1];
  assert(face.startsWith('crew-'));
  const suit = face.includes('-vio-') ? 'ivan' : 'vio';
  await click('[data-recruit="' + first[2] + '"]');
  await click('[data-exitperson]');  // 收编后先落在本人的卡上（2026-12-19），退回同伴页
  assert((await style('.team-pic .art-icon')).includes('--party-' + face + '-guard'));
  await click('.team-pic [data-dress]');
  await click('[data-choice=' + suit + ']');
  await click('[data-cat=gear]');
  await click('[data-choice=mage]');
  await click('[data-wear]');
  await style('.team-pic .art-icon[style*="-guard-court-' + suit + '-mage"]');
  const mob = await p.evaluate(id => {
    const g = __T;
    const m = g.state.mobs.find(o => o.visitorId === id);
    if (!g.install('mob', m.uid, 0, 0).ok) throw Error('deployment');
    let jid;
    g.edit(s => { jid = s.uidSeq++; s.jail = [{ id: jid, visitorId: 32, kind: 'knight', leader: true, rar: 3, bounty: 10, region: 'outpost', lv: 6 }]; });
    return [m.uid, jid];
  }, first[0]);
  // 头目有两条路（2026-12-19）：收编成部下，或转成层主（点两下：先问价再确认）
  await click('[data-w=here]'); await team();
  await click('[data-convert="' + mob[1] + '"]'); await click('[data-convert="' + mob[1] + '"]');
  const lord = await style('.team-pic .art-icon[style*="-lord-"]');
  await p.evaluate(() => {
    const g = __T, uid = g.state.bosses.find(o => o.visitorId === 32).uid;
    g.edit(s => { s.bosses.find(o => o.uid === uid).aw = 1; });
    const hp = g.bossMax(g.findBoss(uid)).hp;
    g.edit(s => { s.bosses.find(o => o.uid === uid).hp = hp; });
  });
  await style('.team-head .art-icon[style*="-lord-court-"]');
  const restored = await p.evaluate(uid => {
    const g = __T, b = g.state.bosses.find(o => o.visitorId === 32);
    if (!g.install('boss', b.uid, 0, 0).ok) throw Error('lord deployment');
    const ok = window.__import(window.__export());
    return [ok, g.findMob(uid).visitorId, g.findBoss(b.uid).visitorId];
  }, mob[0]);
  assert.deepEqual(restored, [true, first[0], 32]);
  await click('[data-w=here]');
  await p.waitForTimeout(350);
  assert((await style('.lm-pic .art-icon')).includes(lord.match(/--party-[a-z0-9-]+-lord/)[0]));
  // 部下头像只画在战斗区的卡上（12-16）：开它的详情面板，看面板头像用的是收编时的纸娃娃
  const mh = (await p.evaluate(() => window.__hits())).find(h => h.kind === 'mob');
  if (mobile) { const cdp = await p.context().newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mh.cx, y: mh.cy }] }); await p.waitForTimeout(600); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  else await p.mouse.move(mh.cx, mh.cy);
  await p.waitForSelector('.bpanel');
  assert(await p.locator('.bpanel .art-icon[style*="--party-' + face + '-guard-court-' + suit + '-mage"]').count());
  if (!mobile) await p.mouse.move(0, 0); else await p.mouse.click(5, 5);
  await p.screenshot({ path: path.join(dir, 'formation-' + width + '.png') });
  await click('[data-w=team]');
  await p.screenshot({ path: path.join(dir, 'team-' + width + '.png') });
  assert.deepEqual(errors, []);
  console.log(width, '头像不跳、血和士气实时、俘虏、收编、换装、上阵、层主、导出导入：通过');
  await p.close();
}

// 常规开局、来客身份、旧式衣装存档、恢复原装、和六人试玩页的存档分开
async function release(b, width) {
  const { p, errors, click, team } = await open(b, width, 'release');
  await click('#mbox [data-close]');
  assert(await p.evaluate(() => !__T.captureOpen() && __T.state.floors[0].mobs.every(Boolean)));
  await p.evaluate(() => __T.edit(s => {
    s.open.push('border', 'trade');
    s.magic = 500;
    // 降服、收编现在是天赋（2026-12-19）：点上才有牢房和收编按钮
    s.runes = Object.assign(s.runes || {}, { capture: 1, recruit: 1 });
    s.jail = [{ id: s.uidSeq++, visitorId: 1, kind: 'novice', rar: 0, ilvl: 1, bounty: 12, region: 'village' }];
  }));
  await team();
  await p.waitForSelector('.pc-face [style*="party-crew-0-ivan-none-captive"]');
  await click('[data-recruit]'); await click('[data-exitperson]');  // 收编后先落在本人的卡上（2026-12-19），退回同伴页
  await p.waitForSelector('.team-pic [style*="party-crew-0-ivan-none-guard"]');
  const oldSave = await p.evaluate(() => {
    // 存档带校验（#180），不能手改存档文字：改局面后导出再导入
    window.__T.edit(s => { s.mobs.find(m => m.visitorId === 1).costumes = { base: { outfit: 'noble', cape: 'dusk', gear: 'mage' } }; });
    return window.__import(window.__export());
  });
  assert(oldSave);
  await click('[data-team="mob:novice"]');
  await p.waitForSelector('.team-pic [style*="guard-dusk-noble-mage"]');
  await click('.team-pic [data-dress]');
  await click('[data-restore]');
  await click('[data-wear]');
  await p.waitForSelector('.team-pic [style*="party-crew-0-ivan-none-guard"]');
  assert(await p.evaluate(() => localStorage.getItem('dicheng-tower-idle-v5') && !localStorage.getItem('dicheng-company48-preview-v1')));
  assert.deepEqual(errors, []);
  console.log(width, '常规开局、来客身份、旧式衣装、恢复原装、存档分开：通过');
  await p.close();
}

(async () => {
  build();
  const dir = shots(), b = await browser();
  try { for (const w of [390, 1280]) { await release(b, w); await exercise(b, w, dir); } }
  finally { await b.close(); }
  console.log('截图在 ' + dir);
})().catch(e => { console.error(e.stack ? e.stack.slice(0, 1100) : e); process.exitCode = 1; });
