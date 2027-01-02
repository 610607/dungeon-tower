#!/usr/bin/env node
// 文字版和批量试玩。规则在 logic.js，流程在 run.js，逐步执行和记录在 scene.js，机器人在 bot.js；这里只管命令和显示
const fs = require('fs'), { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), L = require('./logic.js'), R = require('./run.js'), S = require('./scene.js'), B = require('./bot.js');
const { T, ADD, CARDS, MONS, ROUTES, RAR, mk } = L;
const FREE = MONS.map((m, i) => i).filter(i => R.monOpen({ best: 0 }, i)), monOf = seed => FREE[(seed - 1 + FREE.length * 1e6) % FREE.length];      // 不写 --mon 时按种子轮流
const LV = ['随手', '普通', '熟练'];
// ---------- 显示 ----------
const inn = add => add && add.length ? add.map(x => '「' + ADD[x].n + '」' + ADD[x].txt).join('；') : '无';
const bag = b => L.ALL.filter(t => b[t]).map(t => T[t] + b[t]).join(' ') || '空';
const wall = w => ['armor', 'grease', 'film', 'thorn', 'ice'].filter(t => w[t] || t === 'armor').map(t => T[t] + ' ' + w[t]).join(' ') + (L.ALL.some(t => w.held[t]) ? '　拦下：' + bag(w.held) : '');
const pos = (n, u) => n < 2 ? '' : u === 0 ? '前排' : u === n - 1 ? '后排' : '中间';
function monTxt(m, u, n, more, e = '') {
  if (!m.alive) return `[${e}${u}] ${m.name}　已倒下`; const own = m.organs.find(o => o && o.innate);
  return [`[${e}${u}]${pos(n, u)} ${m.name}　生命 ${m.body.life}/${m.maxLife}　外壳：${wall(m.wall)}　固有能力：${inn(own && own.add)}`, '    身体：' + bag(m.body) + (m.body.exc ? `（兴奋 ${m.body.exc}/${L.EXC}）` : '') + m.body.mines.map(x => `　囊泡（${bag(x.load)}，${x.t} 回合后破裂）`).join('')].concat(m.organs.map((o, i) => o && o.innate ? null :
    `    ${e}${u}.${i} ` + (o ? o.n + (o.temp ? '（临时）' : '') + (o.cap ? ` ${bag(o.bag)}（${L.stock(o)}/${o.cap}）` : L.ALL.some(t => o.bag[t]) ? ' ' + bag(o.bag) : '') + (o.off ? '　停用' : '') + (L.frozen(o) ? '　冻结' : '') + (o.pin ? '　压住' : '') + (more ? more(o) : '') + '　' + o.txt : '空位')).filter(Boolean)).join('\n');
}
const keep = (st, s, o) => L.guarded(st, s, o) ? `　修复保护（第 ${o.brk + L.GUARD} 回合可投料，仍会受击）` : '';
const sideTxt = (st, s) => st.sides[s].mons.map((m, u) => monTxt(m, u, st.sides[s].mons.length, o => keep(st, s, o), s ? 'e' : '')).join('\n');
// 目标的写法：我方 0.1、0.b，敌方前面加 e：e0.1、e0.b。身体写 b，外壳写 b 或 w
const aimTxt = t => (t[2] ? 'e' : '') + t[0] + '.' + (t[1] < 0 ? 'b' : t[1]);
const WHY = { none: '没有这个目标', dead: '目标已倒下', empty: '这里是空位', innate: '固有能力不能选', para: '寄生菌囊不能选', off: '停用中，不能投料' };
const whyNot = (st, c, t, u, oi) => { const k = CARDS[c].tg === 'mat' ? L.barred(st, t, u, oi) : null, o = k && (st.sides[t].mons[u] || { organs: [] }).organs[oi]; return !k ? '' : k === 'guard' ? `修复保护，第 ${o.brk + L.GUARD} 回合可投料。` : WHY[k] + '。'; };
const names = a => { const c = {}; a.forEach(x => c[CARDS[x].n] = (c[CARDS[x].n] || 0) + 1); return Object.keys(c).map(k => k + '×' + c[k]).join(' ') || '空'; };
const fightTxt = (st, f) => `第 ${st.turn} 回合\n敌方：\n${sideTxt(st, 1)}\n我方：\n${sideTxt(st, 0)}\n${st.sides[0].flow ? '本回合生效：' + CARDS.flow.n + '\n' : ''}手牌：${st.sides[0].hand.map((c, i) => `[${i}] ${CARDS[c].n}（${CARDS[c].txt}）`).join('　') || '空'}\n抽牌堆 ${st.sides[0].deck.length} 张，弃牌堆：${names(st.sides[0].discard)}`;
const RANK = { normal: '普通', vet: '精锐', elite: '精英', hero: '勇者小队' };
function teamTxt(r, f) {
  const d = S.danger(f), early = L.omen(f, 2).map(x => `第 ${x.turn} 回合${f.units[x.u].name}的${mk(f.units[x.u].organs[x.i]).n}释放${bag(Object.assign(L.bag0(), x.load))}`);
  return `${RANK[f.rank]}　打法：${f.title}　魔素 ${r.low ? '按低收入计' : f.gold}　战利品：器官 ${f.elite ? '5 选 2' : f.rank === 'vet' ? '4 选 2' : '3 选 1'}，牌 3 选 1${f.elite ? '，刻印 3 选 1' : ''}${f.gift ? '，另得刻印「' + ADD[f.gift].n + '」' : ''}\n` +
    f.units.map((x, k) => `    ${pos(f.units.length, k)} ${x.name}　生命 ${x.life}　装备：${x.organs.filter(Boolean).map(o => mk(o).n + '（' + mk(o).txt + '）').join(' ') || '无'}　固有能力：${inn(x.innate)}`).join('\n') +
    `\n    首次危险释放：${d ? `第 ${d.turn} 回合，${d.who}的${d.what}，共 ${d.n} 层` : '8 回合内没有'}\n    前两回合：${early.join('；') || '没有释放'}`;
}
const unitsTxt = r => r.units.map((x, u) => `  [${u}]${pos(r.units.length, u)} ${MONS[x.mon].n}　生命 ${x.life}　固有能力：${inn(MONS[x.mon].add)}\n` + x.organs.map((o, i) => `    ${u}.${i} ` + (o ? mk(o).n + '　' + mk(o).txt : '空位')).join('\n')).join('\n');
const lockTxt = x => x.lock ? ' 〔已锁定〕' : '', ordTxt = (o, rar) => `${mk(o).n}（${RAR[rar]}）　${mk(o).txt}`, sealTxt = k => `${ADD[k].n}　${ADD[k].txt}${ADD[k].cap ? '（需要有容量的器官）' : ''}`;
function show(G) {
  const r = G.r, f = r.foe;
  if (G.st) return console.log(`== 第 ${r.wave} 波　${f.name} ==\n` + fightTxt(G.st, f));
  if (r.phase === 'over') return console.log(`== 全队倒下 ==\n倒在第 ${r.wave} 波，击败 ${r.kills} 人${r.clear ? '，已通关' : ''}。`);
  if (r.phase === 'recruit') return console.log('== 招募一只魔物 ==\n' + MONS.map((m, i) => R.canRecruit(r, i) ? `  recruit ${i}　${m.n}　路线：${ROUTES[m.route].n}　生命 ${m.life}，器官位 ${m.slots}，固有能力：${inn(m.add)}，自带${ROUTES[m.route].join.map(b => L.BASE[b].n).join('、')}` : '').filter(Boolean).join('\n'));
  if (r.phase === 'drop') { const d = r.drop, line = (g, fn) => d[g].map((x, i) => `  ${d.pick[g].includes(i) ? '✓' : ' '}[${i}] ${fn(x)}`).join('\n');
    return console.log(`== 击败${f.name}，魔素 ${r.gold} ==\n器官（选 ${d.max.organ}，不选魔素 +${L.COST.skipOrgan}）：\n${line('organ', o => ordTxt(o, o.rar))}\n牌（选 1，不选魔素 +${L.COST.skipCard}）：\n${line('card', c => CARDS[c].n + '　' + CARDS[c].txt)}${d.seal.length ? '\n刻印（选 1）：\n' + line('seal', sealTxt) : ''}\ntake <器官号,器官号> <牌号> [刻印号]　不要的写 -；done 领取；redrop 重抽，${L.COST.redrop} 魔素`); }
  const p = r.shop; if (r.notice) console.log('旧存档已转换，返还魔素 ' + r.notice.back);
  console.log(`== 培育室　第 ${r.wave} 波${r.wave > 15 ? '（无尽）' : ''}　魔素 ${r.gold} ==\n${unitsTxt(r)}\n仓库器官：${r.bag.map((o, i) => `[${i}] ${mk(o).n}`).join('　') || '空'}\n仓库刻印：${r.seals.map((k, i) => `[${i}] ${ADD[k].n}（${ADD[k].txt}）`).join('　') || '空'}\n牌堆 ${r.deck.length} 张：${names(r.deck)}\n花魔素：life 生命 +${L.COST.lifeN} ${R.lifeCost(r)}　slot 器官位 +1 ${L.PRICE.slot.join('／')}（最多 ${L.COST.maxSlots} 个）　cut 删牌 ${R.cutCost(r)}　reroll 刷新商店 ${R.rollCost(r)}\n商店：`);
  p.organs.forEach((x, i) => console.log(`  buy ${i}　${ordTxt(x.o, x.rar)}　${x.cost} 魔素${lockTxt(x)}`)); p.seals.forEach((x, i) => console.log(`  buyseal ${i}　刻印 ${sealTxt(x.k)}　${x.cost} 魔素${lockTxt(x)}`)); p.cards.forEach((x, i) => console.log(`  card ${i}　牌 ${CARDS[x.k].n}　${CARDS[x.k].txt}　${x.cost} 魔素${lockTxt(x)}`));
  const nx = R.STOCK.find(w => w > r.wave); if (r.wave < 15) console.log(`下次换货：第 ${nx} 波战前`);
  console.log('对手：'); r.offer.forEach((x, i) => console.log(`  fight ${i}　` + teamTxt(r, x)));
  if (r.elite.wave !== r.wave) console.log(`第 ${r.elite.wave} 波预告：` + teamTxt(r, r.elite)); if (r.wave < 15 && r.elite.wave !== 15) console.log('第 15 波预告：' + teamTxt(r, r.boss));
}
const RULES = () => `一局：15 波，击败第 15 波的勇者小队通关，全队倒下结束。多数波次两队选一队，第 ${[4, 7, 9, 12, 14].join('、')} 波的第二队是精锐。第 3、6 波后各招募 1 只魔物。第 5、10 波是精英。
战利品：器官和牌各自选取，精英另有刻印。商店常开，第 ${R.STOCK.join('、')} 波战前换货，可锁定 1 项。换装、站位、装卸刻印不花魔素。
战斗：每回合抽 ${L.HAND} 张，不限出牌张数。材料牌能选双方身体、我方器官和敌方装备，直接加标签，不经过外壳。敌方装备被击破后，本回合和之后 ${L.GUARD - 1} 个回合不能用材料牌选，仍会受击。抽牌堆空时，弃牌堆立即洗回。器官每回合生成标签，存满时释放，默认目标是敌方前排。魔物倒下后，身体内的标签移入后一名队友。
标签：打击、火焰、爆炸使身体失去等量生命，护甲逐层抵消。火焰遇油脂生成 2 倍爆炸，爆炸击破器官。余烬在回合结束时使身体失去等量生命，随后减半。寒气使器官每回合少生成 1 层，遇水分生成冰，冰使器官冻结。火焰与油脂反应后会蔓延到相邻的油脂。正电和负电在同一个器官相遇时放电，器官释放一半存量，存量不减。孢子在回合结束时每 2 层使身体失去 1 生命，随后减半。1 孢子和 1 养分长出 1 个菌囊。黏膜拦下任意标签，棘刺反弹。每只魔物身体内每满 ${L.EXC} 层兴奋抽 1 张牌，余下的留到以后。同一次释放最多 ${L.NERVES} 件运动神经生效。
跨路线反应：引燃，余烬遇打击生成 2 倍火焰。焚菌，火焰遇孢子生成 2 倍余烬。滋长，水分遇孢子生成 3 倍孢子。碎冰，外壳的冰每层使打击 +${L.SHATTER}。扩散，带孢子的身体受到打击，队友获得等量孢子。余电，每次放电使敌方前排的油脂、孢子，以及身体、装备、外壳里的水分、寒气和冰各反应 ${L.JOLT} 层。
外壳上限：护甲 ${L.CAPS.armor}，油甲 ${L.CAPS.grease}，黏膜 ${L.CAPS.film}，棘刺 ${L.CAPS.thorn}。第 ${L.TIRED} 回合起，双方前排每回合失去生命。
器官：\n${L.CAT.map(c => '  ' + c.name + '（' + RAR[c.rar] + '）' + mk(L.catSpec(c)).txt).join('\n')}\n刻印：\n${L.SEALS.map(k => '  ' + sealTxt(k)).join('\n')}\n牌：\n${Object.keys(CARDS).map(c => '  ' + CARDS[c].n + '　' + CARDS[c].txt).join('\n')}`;
const HELP = `用法：node monster/cli.js <命令>
整局试玩（<存档> 是 .json 文件）：node monster/cli.js <存档> <命令>
  new <魔物号> [种子] [low]   开新一局：${MONS.map((m, i) => i + ' ' + m.n + '〔' + ROUTES[m.route].n + '〕').join(' ')}。2 炉魔在打到第 5 波后解锁
  show / rules
  培育室：fight <队号>　install <仓库号> <魔物号> <器官位>　swap <魔物号> <器官位> <魔物号> <器官位>　remove <魔物号> <器官位>　fwd <魔物号>（往前一位）
          seal <刻印号> <魔物号> <器官位>　unseal <魔物号> <器官位>　life <魔物号>　slot <魔物号>　cut <牌名>　sell <仓库号>
          buy <货号> [魔物号 器官位]　buyseal <货号> [魔物号 器官位]　card <货号>　reroll　lock <o|s|c> <货号>（器官、刻印、牌，再写一次取消）
  战斗：try <牌号> <目标> [标签]　play <牌号> <目标> [标签]　end　dump <文件>　目标写 魔物号.器官位，身体写 0.b，外壳写 0.w，敌方在前面加 e，如 e0.1、e0.b。标签只用于转移
  战利品：take <器官号,器官号> <牌号> [刻印号]　done　redrop　招募：recruit <号>
批量和复现：
  auto --seed N [--mon i] [--low] [--level 0|1|2] [--log 文件] [--set 键=值 …]
  batch N [--seed 起点] [--mon i] [--low] [--idle 不出牌] [--level 0|1|2] [--jobs 进程数] [--set 键=值 …]
  scene 文件.json [--steps]     执行局面快照里的操作
  replay 文件                   重放 --log 或存档里的整局，核对最终状态
  --set：spike.cap=4　spike.gen=2　wave.5.life=40　wave.*.life=*1.2　wave.5.gear=3　wave.3.size=1,2　price.slot.0=6　price.slot=6　cost.life=4　mon.3.life=30　deck.burn=go,go,stim　organs.burn=oil,fire`;
// ---------- 机器人整局 ----------
function runOne(o) {
  const G = S.start({ mon: o.mon === undefined ? monOf(o.seed) : o.mon, seed: o.seed, low: !!o.low }); if (o.set && o.set.length) G.set = o.set; let err = null, q = { hits: 0 };
  try { q = B.makeBot(o.level, o.idle ? 0 : undefined).run(G, S.apply); } catch (e) { err = e.stack.split('\n').slice(0, 3).join(' | '); } return { G, hits: q.hits, err };
}
const pct = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '无', avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, med = a => { const b = a.slice().sort((x, y) => x - y), n = b.length; return n ? (b[(n - 1) >> 1] + b[n >> 1]) / 2 : 0; }, f1 = x => x.toFixed(1), span = a => a.length ? `${f1(avg(a))}（${Math.min(...a)} 到 ${Math.max(...a)}）` : '无';
const moneyTxt = on => Object.keys(on).sort((a, b) => on[b] - on[a]).map(k => k + ' ' + (Number.isInteger(on[k]) ? on[k] : f1(on[k]))).join('，') || '无';
function auto(o) {
  const { G, hits, err } = runOne(o), r = G.r; console.log(`种子 ${o.seed}　开局 ${MONS[G.opt.mon].n}　${LV[o.level]}${o.low ? '　低收入' : ''}　勇者小队：${r.boss.name}`);
  G.hist.forEach(h => console.log(`第 ${h.wave} 波 ${RANK[h.rank]} ${h.foe}：${h.win ? '胜' : '负'}，${h.turns} 回合，出牌 ${h.plays}，抽牌 ${h.drawn}，剩余生命 ${h.left}%`));
  console.log(`${r.clear ? '通关' : '倒在第 ' + r.wave + ' 波'}\n${unitsTxt(r)}\n仓库：${r.bag.map(x => mk(x).n).join('、') || '空'}\n牌堆 ${r.deck.length} 张：${names(r.deck)}\n魔素：获得 ${r.stat.gold}，剩余 ${r.gold}，花费 ${moneyTxt(r.stat.on || {})}\n器官 ${r.stat.organ}，刻印 ${r.stat.seal || 0}，触到出牌上限 ${hits} 次，连锁中止 ${G.hist.filter(h => h.cut).length} 场`);
  if (err) { console.log('报错：' + err); process.exitCode = 1; } if (o.log) fs.writeFileSync(o.log, JSON.stringify(S.record(G)));
}
const slim = ({ G, hits, err }, seed) => ({ seed, mon: G.opt.mon, hits, err, hist: G.hist, at15: G.at15, clear: !!G.r.clear, wave: G.r.wave, gold: G.r.gold, stat: G.r.stat, deck: G.r.deck.length, slots: G.r.units.reduce((a, u) => a + u.organs.length, 0), on: G.r.units.flatMap(u => u.organs.filter(Boolean).map(x => x.base)), add: G.r.units.flatMap(u => u.organs.filter(Boolean).flatMap(x => x.add || [])) });
function batch(o) {
  return new Promise((ok, no) => { const all = []; let k = 0, live = 0; const t0 = Date.now(), jobs = Math.min(o.n, o.jobs || require('os').cpus().length);
    for (let j = 0; j < jobs; j++) { const w = new Worker(__filename, { workerData: o }), next = () => { if (k < o.n) w.postMessage(o.seed + k++); else { w.postMessage(null); } }; live++; w.on('message', x => { all.push(x); next(); }); w.on('error', no); w.on('exit', () => { if (!--live) ok({ all: all.sort((a, b) => a.seed - b.seed), ms: Date.now() - t0 }); }); next(); } });
}
function report(o, all) {
  const n = all.length, H = all.flatMap(x => x.hist), say = s => console.log(s), turns = H.reduce((a, h) => a + h.turns, 0), sum = f => H.reduce((a, h) => a + f(h), 0), clear = all.filter(x => x.clear);
  say(`${n} 局，种子 ${o.seed} 到 ${o.seed + n - 1}，${LV[o.level]}${o.low ? '，低收入' : ''}${o.idle ? '，不出牌' : ''}${o.set.length ? '，' + o.set.join(' ') : ''}\n通关 ${clear.length}/${n}（${pct(clear.length, n)}）`);
  say('\n波次　场数　胜率　平均回合　中位　剩余生命　最低'); for (let w = 1; w <= 15; w++) { const a = H.filter(h => h.wave === w), t = a.map(h => h.turns); if (a.length) say([w, a.length, pct(a.filter(h => h.win).length, a.length), f1(avg(t)), med(t), avg(a.map(h => h.left)).toFixed(0) + '%', Math.min(...a.map(h => h.left)) + '%'].join('　')); }
  say('\n回合数'); [['初期（1 到 3 波）', h => h.wave < 4, '2 到 4'], ['普通', h => h.wave > 3 && h.rank === 'normal', '3 到 5'], ['精锐', h => h.rank === 'vet', '3 到 5'], ['精英', h => h.rank === 'elite', '6 到 9'], ['勇者', h => h.rank === 'hero', '8 到 12']].forEach(([k, f, want]) => { const t = H.filter(f).map(h => h.turns); say(`${k}：${t.length} 场，平均 ${f1(avg(t))}，中位 ${med(t)}，最长 ${Math.max(0, ...t)}，目标 ${want}`); });
  const at = all.filter(x => x.at15); say(`\n第 15 波开战前累计：器官 ${span(at.map(x => x.at15.organ))}，刻印 ${span(at.map(x => x.at15.seal))}`);
  const on = {}; all.forEach(x => Object.entries(x.stat.on || {}).forEach(([k, v]) => on[k] = (on[k] || 0) + v / n)); say(`魔素每局：获得 ${f1(avg(all.map(x => x.stat.gold || 0)))}，剩余 ${f1(avg(all.map(x => x.gold)))}，花费 ${moneyTxt(on)}`);
  say(`结束时：牌堆 ${span(all.map(x => x.deck))} 张，器官位 ${span(all.map(x => x.slots))}`); say(`每回合：出牌 ${f1(sum(h => h.plays) / turns)}，抽牌 ${f1(sum(h => h.drawn) / turns)}。最长连锁 ${Math.max(0, ...H.map(h => h.chain))} 句，触到出牌上限 ${all.reduce((a, x) => a + x.hits, 0)} 次，连锁中止 ${H.filter(h => h.cut).length} 场`);
  const top = (k, nm) => { const c = {}; all.forEach(x => new Set(x[k]).forEach(b => c[b] = (c[b] || 0) + 1)); return Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 12).map(b => nm(b) + ' ' + pct(c[b], n)).join('，') || '无'; }; say('结束时装着的器官（占局数）：' + top('on', b => L.BASE[b].n)); say('结束时装着的刻印（占局数）：' + top('add', b => ADD[b].n));
  say('\n各路线开局：' + Object.keys(ROUTES).map(k => { const a = all.filter(x => MONS[x.mon].route === k); return a.length ? `${ROUTES[k].n} ${a.filter(x => x.clear).length}/${a.length}` : ''; }).filter(Boolean).join('，'));
  const dead = all.filter(x => !x.clear), by = {}; dead.forEach(x => { const h = x.hist[x.hist.length - 1]; const k = h ? `第 ${h.wave} 波 ${h.foe}` : '未开战'; (by[k] = by[k] || []).push(x.seed); }); say('失败：' + (dead.length ? '' : '无')); Object.keys(by).sort((a, b) => by[b].length - by[a].length).forEach(k => say(`  ${k} ×${by[k].length}（种子 ${by[k].join('、')}）`)); if (dead.length) say('失败种子：' + dead.map(x => x.seed + '（' + MONS[x.mon].n + '）').join('、'));
  const err = all.filter(x => x.err); if (err.length) { err.forEach(x => say(`报错：种子 ${x.seed} ${x.err}`)); process.exitCode = 1; }
}
function flags(a) {
  const o = { seed: 1, level: 1, set: [], rest: [] }; for (let i = 0; i < a.length; i++) { const k = a[i]; if (!k.startsWith('--')) { o.rest.push(k); continue; }
    if (k === '--low') o.low = true; else if (k === '--idle') o.idle = true; else if (k === '--steps') o.steps = true; else if (k === '--set') while (a[i + 1] && a[i + 1].includes('=')) o.set.push(a[++i]); else if (['--seed', '--mon', '--level', '--jobs'].includes(k)) { const n = +a[++i]; if (!Number.isInteger(n)) throw new Error(k + ' 后面要写整数'); o[k.slice(2)] = n; } else if (k === '--log') o.log = a[++i]; else throw new Error('不认识的选项 ' + k); }
  if (o.mon !== undefined && !MONS[o.mon]) throw new Error('没有这只魔物'); if (![0, 1, 2].includes(o.level)) throw new Error('--level 只有 0、1、2'); return o;
}
const KEYS = /释放|击破|倒下|放电|结冰|失去|抽 |反应|夺取|蜕壳/;
function scene(o) {
  const x = JSON.parse(fs.readFileSync(o.rest[0], 'utf8')); if (o.steps) console.log(fightTxt(S.load(x)) + '\n');
  const q = S.play(x, (a, r, st) => { console.log(a.end ? '> 结束回合' : a.phase ? '> ' + a.phase : a.inject ? `> 注入 ${a.inject.join('.')} ${bag(Object.assign(L.bag0(), a.load))}` : `> ${CARDS[a.c].n} ${aimTxt([a.u, a.oi, a.s])}${a.tag ? ' ' + T[a.tag] : ''}`); r.lines.filter(t => o.steps || KEYS.test(t)).forEach(t => console.log('  ' + t)); if (o.steps) console.log(fightTxt(st) + '\n'); });
  console.log(`== 执行 ${q.done} 步${q.st.over ? '，' + (q.st.over === 'win' ? '胜' : '负') : ''} ==\n` + fightTxt(q.st)); if (q.error) { console.log(q.error); process.exitCode = 1; }
}
function replay(o) { const x = JSON.parse(fs.readFileSync(o.rest[0], 'utf8')); (x.set || []).forEach(S.tweak); const q = S.replay(x), r = q.G.r; console.log(`重放 ${q.G.ops.length} 步，第 ${r.wave} 波${r.clear ? '，通关' : r.phase === 'over' ? '，全队倒下' : ''}。${q.error || (q.same ? '最终状态一致' : '最终状态不一致')}`); if (!q.same) process.exitCode = 1; }
// ---------- 交互 ----------
function hand(file, cmd, a) {
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null, n = a.map(Number); let G = null, best = old && old.best || 0;
  const save = () => fs.writeFileSync(file, JSON.stringify(Object.assign(S.record(G), { best: Math.max(best, G.r.best), hist: G.hist, cur: G.cur, at15: G.at15 })));
  if (cmd === 'rules') return console.log(RULES());
  if (cmd === 'new') { const i = n[0] || 0; if (!MONS[i] || !R.monOpen({ best }, i)) return console.log('不能选这只魔物'); G = S.start({ mon: i, seed: Number.isInteger(n[1]) ? n[1] : Math.floor(Math.random() * 1e9), low: a.includes('low'), best }); save(); console.log('种子 ' + G.opt.seed); return show(G); }
  if (!old) return console.log('没有存档，先用 new'); if (old.v !== S.FORMAT || old.rule !== R.VER) return console.log('存档版本不对，用 new 重开');
  G = { opt: old.opt, rev: old.rev, set: old.set, r: old.final, st: old.st || null, ops: old.ops, hist: old.hist || [], cur: old.cur, at15: old.at15 }; const r = G.r;
  if (cmd === 'show') return show(G);
  const go = (op, why) => { const q = S.apply(G, op, true); if (!q) { console.log(why || '现在不能这样做'); return null; } q.lines.forEach(t => console.log(t)); save(); return q; }, ints = k => a.length >= k && n.slice(0, k).every(Number.isInteger), use = k => console.log('写法：' + k);
  if (G.st) {
    const st = G.st; if (cmd === 'dump') { if (!a[0]) return use('dump <文件>'); fs.writeFileSync(a[0], JSON.stringify(S.dump(st))); return console.log('已写入 ' + a[0]); }
    if (cmd === 'end') { if (go({ end: 1 })) { if (!G.st) console.log(G.hist[G.hist.length - 1].win ? '>> 胜利' : '>> 全队倒下'); show(G); } return; }
    if (cmd !== 'try' && cmd !== 'play') return console.log('战斗中可用：try、play、end、dump、show');
    const c = st.sides[0].hand[n[0]], m = /^(e?)(\d+)\.(\d+|b|w)$/.exec(a[1] || ''); if (!c) return console.log('没有这张牌');
    const ok = L.targets(st, 0, c), sd = m && m[1] ? 1 : 0, u = m && +m[2], oi = m && (isNaN(m[3]) ? -1 : +m[3]), bad = !m || (m[3] === 'w' && CARDS[c].tg !== 'shell'); if (bad || !ok.some(t => t[0] === u && t[1] === oi && (t[2] || 0) === sd)) return console.log('不能用在这里。' + (bad ? '' : whyNot(st, c, sd, u, oi)) + '可用目标：' + (ok.map(aimTxt).join(' ') || '无'));
    const op = { c, u, oi }; if (sd) op.s = 1; if (a[2]) { op.tag = L.ALL.find(t => t === a[2] || T[t] === a[2]); if (!op.tag || c !== 'move' || !st.sides[0].mons[u].organs[oi].bag[op.tag]) return console.log('不能指定这种标签'); }
    if (cmd === 'try') { const q = L.clone(st), e = S.act(q, op, true); console.log('[预览]\n' + e.lines.join('\n') + '\n' + fightTxt(q)); return; }
    if (go(op)) { if (!G.st) console.log('>> ' + (G.hist[G.hist.length - 1].win ? '胜利' : '全队倒下')); show(G); } return;
  }
  let op = null, why;
  if (r.phase === 'drop') {
    if (cmd === 'take') { const want = [['organ', a[0]], ['card', a[1]], ['seal', a[2]]].map(([g, x]) => [g, x === undefined || x === '-' ? [] : x.split(',').map(Number)]); if (!a.length || want.some(([g, x]) => x.length > r.drop.max[g] || new Set(x).size !== x.length || x.some(i => r.drop[g][i] === undefined))) return use('take <器官号,器官号> <牌号> [刻印号]，不要的写 -');
      want.forEach(([g, x]) => { r.drop.pick[g].filter(i => !x.includes(i)).forEach(i => S.apply(G, ['take', g, i])); x.filter(i => !r.drop.pick[g].includes(i)).forEach(i => S.apply(G, ['take', g, i])); }); save(); return show(G); }
    if (cmd === 'done' || cmd === 'redrop') { op = [cmd]; why = '魔素不足'; }
  } else if (r.phase === 'recruit') { if (cmd === 'recruit') { op = ['recruit', n[0]]; why = '不能招募这只魔物'; } }
  else if (r.phase === 'tend') {
    const bad = '位置不对、不能安装或魔素不足';
    if (cmd === 'fight') { if (!ints(1)) return use('fight <队号>'); op = ['fight', n[0]]; why = '没有这一队，或有魔物没有器官'; }
    else if (cmd === 'install' || cmd === 'seal') { if (!ints(3)) return use(cmd + ' <号> <魔物号> <器官位>'); op = ['put', { kind: cmd === 'seal' ? 'seal' : 'bag', i: n[0] }, n[1], n[2]]; why = bad; }
    else if (cmd === 'buy' || cmd === 'buyseal') { if (!ints(1)) return use(cmd + ' <货号> [魔物号 器官位]'); op = ints(3) ? ['put', { kind: cmd, i: n[0] }, n[1], n[2]] : [cmd, n[0]]; why = bad; }
    else if (cmd === 'swap') { if (!ints(4)) return use('swap <魔物号> <器官位> <魔物号> <器官位>'); op = ['mv', ...n.slice(0, 4)]; why = '位置不对'; }
    else if (cmd === 'remove' || cmd === 'unseal') { if (!ints(2)) return use(cmd + ' <魔物号> <器官位>'); op = [cmd === 'remove' ? 'rm' : 'unseal', n[0], n[1]]; why = '这里没有可取下的'; }
    else if (['life', 'slot', 'fwd', 'sell', 'card'].includes(cmd)) { if (!ints(1)) return use(cmd + ' <号>'); op = [cmd, n[0]]; why = cmd === 'fwd' || cmd === 'sell' ? '没有这一项' : '没有这一项，或魔素不足'; }
    else if (cmd === 'cut') { op = ['cut', Object.keys(CARDS).find(c => CARDS[c].n === a[0] && r.deck.includes(c))]; why = '牌堆里没有这张牌，或魔素不足'; }
    else if (cmd === 'reroll') { op = ['reroll']; why = '魔素不足'; } else if (cmd === 'lock') { op = ['lock', { o: 'organs', s: 'seals', c: 'cards' }[a[0]], n[1]]; why = '写法：lock <o|s|c> <货号>'; }
  }
  if (!op) return console.log('现在不能用这个命令'); if (go(op, why)) show(G);
}
if (!isMainThread) { workerData.set.forEach(S.tweak); parentPort.on('message', seed => { if (seed === null) return parentPort.close(); parentPort.postMessage(slim(runOne(Object.assign({}, workerData, { seed })), seed)); }); }
else (async () => {
  const [cmd, ...a] = process.argv.slice(2);
  if (cmd === 'auto') { const o = flags(a); o.set.forEach(S.tweak); auto(o); }
  else if (cmd === 'batch') { const o = flags(a); o.n = +o.rest[0] || 30; o.set.forEach(S.tweak); const q = await batch(o); report(o, q.all); console.error(`用时 ${(q.ms / 1000).toFixed(0)} 秒`); }
  else if ((cmd === 'scene' || cmd === 'replay') && a[0]) (cmd === 'scene' ? scene : replay)(flags(a)); else if (cmd && a[0]) hand(cmd, a[0], a.slice(1)); else console.log(HELP);
})().catch(e => { console.error(e.message); process.exitCode = 1; });
