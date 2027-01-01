// 界面检查共用（#139）：一份固定的中期存档、开页面、注入存档、关掉开场弹窗、暂停。
// 存档用机器人跑出来（种子 7，8 小时），存在 dist/ui-save.json，不进仓库；规则或内容变了就删掉它重出。
const path = require('node:path'), fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const SAVE_KEY = 'dicheng-tower-idle-v5';
const VIEWPORTS = { desktop: [1280, 800], phone: [390, 844], tablet: [900, 700], wide: [1920, 1080] };
const TABS = ['here', 'goal', 'chain', 'team', 'bag', 'rune', 'region'];

function savePath() {
  const p = process.env.UI_SAVE || path.join(root, 'dist/ui-save.json');
  const tag = path.join(root, 'dist/ui-save.src');
  // 内容或规则变了，旧存档可能读不进：按 tower.json 和 tower.wasm 的大小、修改时间认
  const src = ['content/tower.json', 'core/target/wasm32-unknown-unknown/release/tower.wasm'].map(f => { const s = fs.statSync(path.join(root, f)); return f + ':' + s.size + ':' + s.mtimeMs; }).join('|');
  if (!process.env.UI_SAVE && (!fs.existsSync(p) || !fs.existsSync(tag) || fs.readFileSync(tag, 'utf8') !== src)) {
    const r = spawnSync('node', [path.join(root, 'playtest/bot.js'), '480', '7'], { env: { ...process.env, SAVE_OUT: p, TOWER_NO_BUILD: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
    if (r.status !== 0) throw new Error('机器人出存档失败');
    fs.writeFileSync(tag, src);
  }
  return p;
}

// 开一页：注入存档，等 wasm 起来，关开场弹窗；pause 为真时马上暂停（截图和巡检要局面不动）
async function open(browser, vp, { pause = true, dev = true, mobile } = {}) {
  const [width, height] = VIEWPORTS[vp];
  const phone = mobile ?? vp === 'phone';
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const save = fs.readFileSync(savePath(), 'utf8');
  // 时钟拨回到存档时刻：否则开页时按“离开了多久”算离线收益（宝箱、金币），出存档到开页隔多久就差多少，巡检结果跟着变
  const seen = JSON.parse(save).state?.lastSeen || 0;
  await p.addInitScript(([k, s, seen]) => {
    if (seen) { const real = Date.now, d = real() - seen; Date.now = () => real() - d; }
    if (sessionStorage.getItem('ui-check')) return;
    sessionStorage.setItem('ui-check', '1');
    localStorage.setItem(k, s); localStorage.setItem(k + '-intro', '1');
  }, [SAVE_KEY, save, seen]);
  const file=process.env.UI_PAGE || 'classic.html';
  const url=process.env.UI_BASE_URL?new URL(file,process.env.UI_BASE_URL).href:'file://' + path.join(root, 'dist', file);
  await p.goto(url + (dev ? '?dev' : ''));
  await p.waitForFunction(() => window.__T && document.querySelector('#page-nav .tab'), null, { timeout: 30000 });
  await p.waitForTimeout(800);
  // 开场的离线收益等弹窗：关掉再暂停（暂停走 DOM 点击，不被弹层挡）
  for (let i = 0; i < 3 && await p.locator('#modal.on').count(); i++) {
    await p.locator('#modal.on [data-close]').first().click({ timeout: 800 }).catch(() => {});
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  }
  if (pause) await p.evaluate(() => document.getElementById('pause').click());
  const tab = async w => { await p.locator(`#page-nav [data-w=${w}]`).click({ timeout: 3000 }); await p.waitForTimeout(400); };
  return { p, ctx, errs, tab };
}

module.exports = { root, open, savePath, VIEWPORTS, TABS };
