// 界面巡检（#139 第 1 步）：四种宽度 × 七页（加几个选中状态），查出界、文字被截、整页横向滚动、页面报错，
// 旧页面开旧入口 dist/classic.html，牌桌开 dist/embedded.html（三个分页）。两页都要先打：python3 web/build.py --classic && python3 web/build.py
// 手机上再查点按目标小于 36 像素。和 playtest/ui-audit.json 的基线比，哪一项比基线多就失败。
//   node playtest/ui-audit.js            检查（先 python3 web/build.py --dev）
//   node playtest/ui-audit.js --bless    有意改了界面后重记基线，和改动一起提交，合并请求里写为什么变
//   node playtest/ui-audit.js --shots 目录   顺便存截图（不进仓库）
//   node playtest/ui-audit.js --dump 文件    把每屏查出的全部条目存下来（对照用）
const fs = require('node:fs'), path = require('node:path');
const { root, open, TABS, VIEWPORTS } = require('./ui-page.js');
const BASE = path.join(__dirname, 'ui-audit.json');
const bless = process.argv.includes('--bless');
const si = process.argv.indexOf('--shots'), shotDir = si > 0 ? process.argv[si + 1] : null;

// 在页面里跑：数出界、截断、小目标。只看看得见的元素
function audit(arg) {
  const phone = arg === true || !!(arg && arg.phone), rootSel = (arg && arg.roots) || '#hud, #stage, #pagewrap, #page-nav, #floorpane, #stash, #modal.on, #offer.on, #sheet.on, dialog[open]';
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const desc = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
  const roots = [...document.querySelectorAll(rootSel)];
  const all = roots.flatMap(r => [r, ...r.querySelectorAll('*')]).filter(vis);
  const scrollsX = el => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
  const out = { offscreen: [], clipped: [], small: [] };
  for (const el of all) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if ((r.right > innerWidth + 1 || r.left < -1) && !scrollsX(el)) out.offscreen.push(desc(el));
    const leaf = el.children.length === 0 && el.textContent.trim();
    if (leaf && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis') out.clipped.push(desc(el));
    if (phone && el.matches('button:not(:disabled), .tab, [data-goto]') && (r.width < 36 || r.height < 36)) out.small.push(desc(el));
  }
  // 父容器把子元素裁掉一截（右沿超出不滚动的父容器）
  for (const el of all) {
    const p = el.parentElement; if (!p || !/hidden|clip/.test(getComputedStyle(p).overflowX)) continue;
    const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
    if (r.right > pr.right + 2 && r.left < pr.right) out.offscreen.push(desc(el) + '<' + desc(p));
  }
  return { docOverflowX: Math.max(0, document.documentElement.scrollWidth - innerWidth), ...out };
}

// 风格闸门（#159，#59 的风格规格）：颜色只用令牌、不描 1px 细线、字号只用 12/24/48、手机按钮至少 40 高、图都画出来。
// 颜色和字号按“这一屏有几种”记，细线、矮按钮、空图按元素记。
function styleAudit({ phone, tokens }) {
  // 动画、过渡停在中途时颜色是插值出来的，每次跑不一样：量之前全部停掉，量的是静止时的样子
  const freeze = document.createElement('style');
  freeze.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}';
  document.head.appendChild(freeze); document.body.offsetHeight;
  try { return scan(); } finally { freeze.remove(); }
  function scan() {
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const desc = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
  const roots = [...document.querySelectorAll('#hud, #stage, #pagewrap, #page-nav, #floorpane, #stash, #modal.on, #offer.on, #sheet.on, dialog[open]')];
  const all = roots.flatMap(r => [r, ...r.querySelectorAll('*')]).filter(vis);
  const ok = new Set(tokens.map(h => h.toLowerCase()));
  const hex = c => { const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); if (!m) return null; const a = m[4] == null ? 1 : +m[4]; if (a === 0) return null; return '#' + [m[1], m[2], m[3]].map(v => (+v).toString(16).padStart(2, '0')).join('') + (a < 1 ? '/' + a : ''); };
  const colors = new Set(), sizes = new Set(), out = { offColor: [], fontSize: [], thinLine: [], shortBtn: [], emptyArt: [] };
  for (const el of all) {
    const cs = getComputedStyle(el), hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    const props = [cs.backgroundColor];
    if (hasText) props.push(cs.color);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== 'none') props.push(cs[`border${side}Color`]);
    for (const c of props) { const h = hex(c); if (h && !ok.has(h)) colors.add(h); }
    if (hasText) { const f = parseFloat(cs.fontSize); if (![12, 24, 48].includes(f)) sizes.add(f + 'px'); }
    if (['Top', 'Right', 'Bottom', 'Left'].some(side => cs[`border${side}Width`] === '1px' && cs[`border${side}Style`] !== 'none' && hex(cs[`border${side}Color`]))) out.thinLine.push(desc(el));
    if (phone && el.matches('button, .tab') && el.getBoundingClientRect().height < 40) out.shortBtn.push(desc(el));
    if (el.matches('.art-icon') && cs.backgroundImage === 'none') out.emptyArt.push(desc(el) + '[' + el.dataset.k + ']');
    if (el.matches('img') && el.complete && !el.naturalWidth) out.emptyArt.push(desc(el));
    if (el.matches('canvas') && el.width && el.height) {
      try { const g = el.getContext('2d'), d = g && g.getImageData(0, 0, el.width, el.height).data; if (d && !d.some((v, i) => i % 4 === 3 && v)) out.emptyArt.push(desc(el)); } catch (e) {}
    }
  }
  out.offColor = [...colors].sort(); out.fontSize = [...sizes].sort();
  return out;
  }
}

// 风格令牌和豁免：判错的写进 ui-style.json 的 waivers（screen 可以写 * 或前缀，match 是值或元素描述的开头），带理由
const STYLE = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui-style.json'), 'utf8'));
STYLE.tokens = [...Object.values(require('../web/ui/palette.json')), ...Object.values(STYLE.colors).flatMap(g => Object.values(g))];
const waive = (screen, out) => {
  for (const [kind, list] of Object.entries(out)) out[kind] = list.filter(v => !STYLE.waivers.some(w => w.kind === kind
    && (w.screen === '*' || screen.startsWith(w.screen)) && v.startsWith(w.match)));
  return out;
};

const STATES = {
  // 槽只在战斗区的卡上（12-16 布置栏收成一行按钮）：点画布上第一张部下卡
  'here-slot': async p => { const h = (await p.evaluate(() => window.__hits())).find(x => x.kind === 'mob'); await p.mouse.click(h.cx, h.cy); },
  // 仓库页选一件：桌面仓库页对调以后（#260）格子在右栏（#stash），整卡在左下（#page-body）；手机照旧点合成页仓库
  'bag-sel': async p => { await p.locator('#page-nav [data-w=bag]').click(); await p.waitForTimeout(300); await p.locator('#stash .wk-grid .cell[data-uid], #page-body .wk-grid .cell[data-uid]').nth(1).click({ timeout: 1500 }); }
};

// 牌桌入口（dist/embedded.html，嵌入版 DOM 对照）：新开局停表，仓库、城务、预设三个分页各查一遍出界、截断、小目标。
// 牌桌在 #card-table 这个内嵌文档里，颜色和字号有自己的一套，风格闸门先不查它。
async function tableScreens(b, res) {
  for (const vp of ['desktop', 'phone', 'tablet', 'wide']) {
    const [width, height] = VIEWPORTS[vp], phone = vp === 'phone';
    const ctx = await b.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(process.env.UI_BASE_URL?new URL('embedded.html',process.env.UI_BASE_URL).href:'file://' + path.join(root, 'dist/embedded.html'));
    const f = await (await p.waitForSelector('#card-table', { timeout: 30000 })).contentFrame();
    await f.waitForSelector('#grid .tile, #grid .emptyShelf', { timeout: 30000 });
    const tap = async sel => { await f.locator(sel).first()[phone ? 'tap' : 'click']({ timeout: 5000 }); await p.waitForTimeout(400); };
    await tap('#formation [data-tool=watch]');
    const check = async name => {
      if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, `${vp}-table-${name}.png`) }); }
      res[`${vp}/table-${name}`] = await f.evaluate(audit, { phone, roots: 'body' });
    };
    await check('stock');
    for (const [name, label] of [['city', '城务'], ['plans', '预设']]) { await tap(name==="plans" ? "[data-rail=plans]" : `#trail button:text("${label}")`); await check(name); }
    res[`${vp}/table-errors`] = { errors: errs };
    await ctx.close();
  }
}

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const res = {};
  try {
    for (const vp of ['desktop', 'phone', 'tablet', 'wide']) {
      const { p, ctx, errs, tab } = await open(b, vp);
      const check = async name => {
        await p.waitForTimeout(300);
        if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, `${vp}-${name}.png`) }); }
        res[`${vp}/${name}`] = await p.evaluate(audit, vp === 'phone');
        Object.assign(res[`${vp}/${name}`], waive(`${vp}/${name}`, await p.evaluate(styleAudit, { phone: vp === 'phone', tokens: STYLE.tokens })));
      };
      for (const w of TABS) { await tab(w); await check(w); }
      for (const [name, go] of Object.entries(STATES)) { await tab('here'); await go(p); await check(name); }
      // 桌面选中一件：整卡要看得见（12-14 两栏改动后它宽 0；方案甲以后在布置页右边）
      if (vp !== 'phone') {
        const w = await p.evaluate(() => { const d = document.querySelector('#page-body .wk-detail, #page-body .dk-side .wk-card'); return d ? Math.round(d.getBoundingClientRect().width) : 0; });
        res[`${vp}/bag-sel`].detailNarrow = w < 260 ? [`详情栏宽 ${w}`] : [];
      }
      res[`${vp}/errors`] = { errors: errs };
      await ctx.close();
    }
    await tableScreens(b, res);
  } finally { await b.close(); }

  // 颜色和字号随局面变（钱够不够决定按钮灰不灰），按屏计数不稳：改成和“已有的”比，全部画面里出现了已有清单外的才算。
  // 已有清单在 ui-style.json 的 known，--bless 时重记；清掉一种颜色后它会从清单里消失。
  const seen = { offColor: new Set(), fontSize: new Set() };
  for (const v of Object.values(res)) for (const kind of Object.keys(seen)) for (const x of v[kind] || []) seen[kind].add(x);
  if (bless) {
    STYLE.known = Object.fromEntries(Object.entries(seen).map(([k, set]) => [k, [...set].sort()]));
    const { tokens, ...keep } = STYLE;
    fs.writeFileSync(path.join(__dirname, 'ui-style.json'), JSON.stringify(keep, null, 1) + '\n');
    console.log(`已有的令牌外颜色 ${STYLE.known.offColor.length} 种、别的字号 ${STYLE.known.fontSize.length} 种 → playtest/ui-style.json`);
  }
  const known = STYLE.known || { offColor: [], fontSize: [] };
  for (const v of Object.values(res)) for (const kind of Object.keys(seen)) if (v[kind]) v[kind] = v[kind].filter(x => !known[kind].includes(x));
  const gone = Object.keys(seen).flatMap(kind => known[kind].filter(x => !seen[kind].has(x)).map(x => `${kind} ${x}`));
  if (gone.length && !bless) console.log(`已有清单里 ${gone.length} 项这次没出现（清掉了的话 --bless 记下来）：${gone.slice(0, 12).join('、')}`);
  const di = process.argv.indexOf('--dump'); if (di > 0) fs.writeFileSync(process.argv[di + 1], JSON.stringify(res, null, 1));
  // 每页每项只记个数和前几条，基线比个数
  const sum = {};
  for (const [k, v] of Object.entries(res)) for (const [kind, list] of Object.entries(v)) {
    const n = Array.isArray(list) ? list.length : list;
    if (n) sum[`${k} ${kind}`] = { n, eg: Array.isArray(list) ? [...new Set(list)].slice(0, 4) : undefined };
  }
  if (bless) {
    fs.writeFileSync(BASE, JSON.stringify(Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v.n])), null, 1) + '\n');
    console.log(`记下新基线：${Object.keys(sum).length} 项 → ${path.relative(root, BASE)}`);
    return;
  }
  const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : {};
  const worse = Object.entries(sum).filter(([k, v]) => v.n > (base[k] || 0));
  const better = Object.entries(base).filter(([k, n]) => (sum[k]?.n || 0) < n);
  for (const [k, v] of worse) console.log(`变多 ${k}: ${base[k] || 0} → ${v.n}  例：${(v.eg || []).join('、')}`);
  if (better.length) console.log(`比基线少 ${better.length} 项（修好了的话 --bless 记下来）`);
  if (worse.length) { console.log(`界面巡检：${worse.length} 项比基线多`); process.exitCode = 1; }
  else console.log(`界面巡检通过：${Object.keys(res).length} 个画面，没有比基线多的`);
})().catch(e => { console.error(e); process.exitCode = 1; });
