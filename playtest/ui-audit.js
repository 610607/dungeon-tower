// 界面巡检（#139 第 1 步）：四种宽度 × 七页（加几个选中状态），查出界、文字被截、整页横向滚动、页面报错，
// 手机上再查点按目标小于 36 像素。和 playtest/ui-audit.json 的基线比，哪一项比基线多就失败。
//   node playtest/ui-audit.js            检查（先 python3 web/build.py --dev）
//   node playtest/ui-audit.js --bless    有意改了界面后重记基线，和改动一起提交，合并请求里写为什么变
//   node playtest/ui-audit.js --shots 目录   顺便存截图（不进仓库）
const fs = require('node:fs'), path = require('node:path');
const { root, open, TABS } = require('./ui-page.js');
const BASE = path.join(__dirname, 'ui-audit.json');
const bless = process.argv.includes('--bless');
const si = process.argv.indexOf('--shots'), shotDir = si > 0 ? process.argv[si + 1] : null;

// 在页面里跑：数出界、截断、小目标。只看看得见的元素
function audit(phone) {
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const desc = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
  const roots = [...document.querySelectorAll('#hud, #stage, #pagewrap, #page-nav, #floorpane, #modal.on, #offer.on, #sheet.on, dialog[open]')];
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

const STATES = {
  'here-slot': async p => p.locator('#floorpane [data-slot^="mob:"], #page-body [data-slot^="mob:"]').first().click({ timeout: 1500 }),
  'bag-sel': async p => { await p.locator('#page-nav [data-w=bag]').click(); await p.waitForTimeout(300); await p.locator('#page-body .wk-grid .cell[data-uid]').nth(1).click({ timeout: 1500 }); }
};

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const res = {};
  try {
    for (const vp of ['desktop', 'phone', 'tablet', 'wide']) {
      const { p, ctx, errs, tab } = await open(b, vp);
      const check = async name => {
        await p.waitForTimeout(300);
        if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, `${vp}-${name}.png`) }); }
        res[`${vp}/${name}`] = await p.evaluate(audit, vp === 'phone');
      };
      for (const w of TABS) { await tab(w); await check(w); }
      for (const [name, go] of Object.entries(STATES)) { await tab('here'); await go(p); await check(name); }
      // 桌面合成页选中一件：详情栏要看得见（12-14 两栏改动后它宽 0）
      if (vp !== 'phone') {
        const w = await p.evaluate(() => { const d = document.querySelector('#page-body .wk-detail'); return d ? Math.round(d.getBoundingClientRect().width) : 0; });
        res[`${vp}/bag-sel`].detailNarrow = w < 260 ? [`详情栏宽 ${w}`] : [];
      }
      res[`${vp}/errors`] = { errors: errs };
      await ctx.close();
    }
  } finally { await b.close(); }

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
