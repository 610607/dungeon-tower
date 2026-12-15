// locales/zh.json 的 AI 腔检查（#160，借 taste-skill copy-lint 的分级办法）：规则在 zh-lint.json，判错的在 zh-lint-waivers.json。
//   node playtest/zh-lint.js          有问题就失败，按条列出
//   node playtest/zh-lint.js --all    连没算问题的命中（限次以内、没同句问题的看上下文）也列出来
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const { rules } = JSON.parse(fs.readFileSync(path.join(__dirname, 'zh-lint.json'), 'utf8'));
const { waivers } = JSON.parse(fs.readFileSync(path.join(__dirname, 'zh-lint-waivers.json'), 'utf8'));
const zh = JSON.parse(fs.readFileSync(path.join(root, 'locales/zh.json'), 'utf8'));
const all = process.argv.includes('--all');

const strings = [];
(function walk(o, p) {
  if (typeof o === 'string') strings.push([p, o]);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, Array.isArray(o) ? `${p}[${k}]` : p ? `${p}.${k}` : k);
})(zh, '');

const waived = (key, id) => waivers.some(w => w.rule === id && (w.key === key || (w.key.endsWith('*') && key.startsWith(w.key.slice(0, -1)))));
const used = new Set();
const hits = []; // {key, text, rule, m}
for (const r of rules) {
  const re = new RegExp(r.re, 'u');
  for (const [key, text] of strings) {
    const m = text.match(re);
    if (!m) continue;
    if (waived(key, r.id)) { used.add(key + '|' + r.id); continue; }
    hits.push({ key, text, rule: r, m: m[0] });
  }
}
const byKey = new Map();
for (const h of hits) byKey.set(h.key, (byKey.get(h.key) || 0) + 1);
const problems = [], notes = [];
for (const r of rules) {
  const mine = hits.filter(h => h.rule === r);
  if (!mine.length) continue;
  let bad = mine;
  if (r.sev === 'limit') bad = mine.length > r.max ? mine : [];
  if (r.sev === 'context') bad = mine.filter(h => byKey.get(h.key) > 1);
  (bad.length ? problems : notes).push([r, bad.length ? bad : mine]);
}
const sevName = { ban: '禁', limit: '限', context: '看上下文' };
const show = list => { for (const [r, hs] of list) {
  console.log(`[${sevName[r.sev]}] ${r.id}${r.sev === 'limit' ? `（全文件最多 ${r.max} 次）` : ''}：${hs.length} 处${r.fix ? `，写成 ${r.fix}` : ''}`);
  for (const h of hs) console.log(`    ${h.key}  「${h.m}」 ${h.text}`);
} };
const stale = waivers.filter(w => ![...used].some(u => u.endsWith('|' + w.rule) && (u.startsWith(w.key + '|') || (w.key.endsWith('*') && u.startsWith(w.key.slice(0, -1))))));
if (all && notes.length) { console.log('— 命中但不算问题 —'); show(notes); }
if (stale.length) console.log(`豁免里有 ${stale.length} 条已经用不上了，删掉：${stale.map(w => w.key + ' ' + w.rule).join('；')}`);
if (problems.length) {
  show(problems);
  console.log(`文字检查没过：${problems.reduce((n, [, hs]) => n + hs.length, 0)} 处。照 docs/writing.md 改；确实判错的写进 playtest/zh-lint-waivers.json，带理由。`);
  process.exitCode = 1;
} else if (stale.length) process.exitCode = 1;
else console.log(`文字检查通过：${strings.length} 句，${rules.length} 条规则，豁免 ${waivers.length} 条`);
