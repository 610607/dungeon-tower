#!/usr/bin/env node
// 文字版（roguelike 流程）：node cli.js <存档.json> <命令...>。规则和网页版同一份 logic.js
const fs = require('fs'), L = require('./logic.js');
const { newGame, newCtx, startTurn, endTurn, aiTurn, play, targets, make, mk, spec, START, BASE, ADD, CARDS, MONS, genTeam, isElite, CAT, SEALS, KIND, RAR, rollCat, catSpec, sealOk, sealCost, PRIZE_CARD, COST, CARD_COST } = L;
const [file, cmd, ...a] = process.argv.slice(2);
if (!file || !cmd) { console.log(`用法：node cli.js <存档> <命令>
  new <魔物号> [路线]  选魔物开新一局（${MONS.map((m, i) => i + ' ' + m.n + '〔' + L.ROUTES[m.route].n + '〕').join(' ')}；2 炉魔要先打到第 5 波）。路线可写 burn 燃烧 / frost 冻结 / volt 传导 / spore 增殖 / shell 甲壳 / phys 物理，不写则用魔物自己的路线。起手器官和牌堆来自这条路线
  show / rules       看当前局面 / 看规则
培育室（魔物号 0 是最前面那只）：
  fight <队号>        选一队冒险者开打
  install <仓库号> <魔物号> <器官位> / remove <魔物号> <器官位> / up <魔物号> <器官位>
  seal <刻印号> <魔物号> <器官位> / unseal <魔物号> <器官位>
  life <魔物号> / slot <魔物号> / fwd <魔物号>（往前挪一位） / plays / fuse
  商店开着时：buy <货号> <魔物号> <器官位> / buyseal <魔物号> <器官位> / card <货号> / cut <牌名> / sell <仓库号> / reroll
战斗中：
  try <牌号> <目标> / play <牌号> <目标>   目标写 魔物号.器官位，例如 0.1；身体写 0.b；对方写 e（只有爆炸牌能用）
  end                结束回合
掉落：take <器官号> <牌号> [刻印号]（器官和牌各选一件，不要的写 -；精英战多一组刻印） / redrop（花魔素刷新）
招魔物：recruit <号>`); process.exit(0); }
let S = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : null;
if (S && S.run) { const ok = c => CARDS[c]; S.run.deck = S.run.deck.filter(ok); if (S.run.shop) S.run.shop.cards = S.run.shop.cards.filter(ok); }
const save = () => fs.writeFileSync(file, JSON.stringify(S));
const pick = x => x[Math.floor(Math.random() * x.length)];
const inn = add => add && add.length ? add.map(x => '「' + ADD[x].n + '」' + ADD[x].txt).join('；') : '无';
const NAME = L.T;
const bag = b => L.ALL.filter(t => b[t]).map(t => NAME[t] + b[t]).join(' ') || '空';
const wallTxt = w => ['armor', 'grease', 'film', 'thorn', 'ice'].filter(t => w[t] || t === 'armor').map(t => NAME[t] + ' ' + w[t]).join(' ') + (w.held && L.ALL.some(t => w.held[t]) ? '　拦下：' + bag(w.held) : '');
const pos = (n, u) => n < 2 ? '' : u === 0 ? '前' : u === n - 1 ? '后' : '中';
const newUnit = (i, organs) => { const mo = MONS[i]; return { mon: i, life: mo.life, organs: Array.from({ length: mo.slots }, (x, k) => organs[k] ? spec(mk(organs[k])) : null) }; };
const monOpen = i => i !== 2 || S.meta.best >= 5;
function monTxt(m, u, n, add) {
  if (!m.alive) return `[${u}] ${m.name}　已倒下\n`;
  let s = `[${u}]${pos(n, u)} ${m.name}　生命 ${m.body.life}　外壳：${wallTxt(m.wall)}　固有：${inn(add)}\n    身体里：${bag(m.body)}${m.body.mines.map(x => `　囊泡(${bag(x.load)}，${x.t} 回合后破裂)`).join('')}\n`;
  m.organs.forEach((o, i) => { if (o && o.innate) return; s += `    ${u}.${i} ` + (o ? `${o.n}${o.temp ? '（临时）' : ''}${o.cap ? ` ${bag(o.bag)} (${L.stock(o)}/${o.cap})` : (L.ALL.some(t => o.bag[t]) ? ' ' + bag(o.bag) : '')}${o.off ? ' 停用中' : ''}${L.frozen(o) ? ' 冻结' : ''}　${o.txt}` : '空位') + '\n'; });
  return s;
}
const teamTxt = f => f.units.map((x, k) => `    ${pos(f.units.length, k)} ${x.name} 生命 ${x.life}，装备：${x.organs.filter(Boolean).map(o => mk(o).n + '（' + mk(o).txt + '）').join(' ') || '无'}，固有：${inn(x.innate)}`).join('\n') + `\n    每回合出 ${f.plays} 张　掉落：${f.drop === 'seal' ? '器官' : KIND[f.drop]}、牌${f.elite ? '、刻印' : ''}　魔素 ${f.gold}`;
function offers() { const r = S.run, w = r.wave; if (isElite(w)) { r.offer = [r.elite]; return; } const x = genTeam(w, Math.random, 0); let y = genTeam(w, Math.random, 0); for (let i = 0; i < 6 && y.drop === x.drop; i++) y = genTeam(w, Math.random, 0); r.offer = [x, y]; }
const anyCard = skip => { for (;;) { const c = pick(PRIZE_CARD); if (!(skip || []).includes(c)) return c; } };
function rollDrop() {
  const r = S.run, w = r.wave, os = [], cs = [], ss = [];
  const mr = L.mainRoute(r), inR = c => L.routeOf(c) === mr;
  while (os.length < 3) os.push(rollCat(Math.random, os.length === 0 ? inR : os.length === 1 ? (r.foe.drop !== 'seal' ? r.foe.drop : inR) : null, w, S.meta.best, os.map(c => c.name)));
  cs.push(L.routeCard(Math.random, mr, cs, false, true) || anyCard(cs)); cs.push(L.routeCard(Math.random, mr, cs, true, true) || anyCard(cs)); cs.push(anyCard(cs));
  if (r.foe.elite) ss.push(...L.rollSeals(Math.random, mr));
  r.drop = { organ: os, card: cs, seal: ss };
}
function stockShop() {
  const r = S.run, os = [], mr = L.mainRoute(r); while (os.length < 4) { const c = rollCat(Math.random, os.length < 2 ? x => L.routeOf(x) === mr : null, r.wave, S.meta.best, os.map(x => x.c.name)); os.push({ c, cost: make(c.base, c.out).cost + c.rar }); }
  os[0].cost = Math.max(1, Math.ceil(os[0].cost / 2)); os[0].sale = true;
  const cs = new Set([L.routeCard(Math.random, mr, []), L.routeCard(Math.random, mr, [], true)].filter(Boolean)); while (cs.size < 3) cs.add(pick(PRIZE_CARD)); r.shop = { organs: os, cards: [...cs], seal: L.rollSeal(Math.random, r.units.length < 2) };
}
function fight() { const r = S.run; S.st = newGame((Math.random() * 1e9) | 0, [{ units: r.units.map(x => ({ name: MONS[x.mon].n, life: x.life, organs: x.organs, innate: MONS[x.mon].add })), deck: r.deck, plays: r.plays, fuse: r.fuse }, r.foe]); S.phase = 'fight'; startTurn(S.st, newCtx(false), 0); }
const lives = st => st.sides.map((s, i) => ['我方', '对方'][i] + ' ' + s.mons.map(m => m.name + (m.alive ? m.body.life : '倒下')).join(' / ')).join('　');
const dropTxt = d => d.t === 'organ' ? `器官 ${d.c.name}（${RAR[d.c.rar]}）　${mk(catSpec(d.c)).txt}` : d.t === 'seal' ? `刻印 ${ADD[d.id].n}　${ADD[d.id].txt}${ADD[d.id].cap ? '（要装在有容量的器官上）' : ''}` : d.t === 'card' ? `牌 ${CARDS[d.id].n}　${CARDS[d.id].txt}` : `魔素 +${d.n}`;
function show() {
  const r = S.run;
  if (S.phase === 'over') return console.log(`== 全队倒下，这一局结束 ==\n倒在第 ${r.wave} 波，击退 ${r.kills} 人${r.wave > 15 ? '，已通关' : ''}。最远纪录：第 ${S.meta.best} 波。\n用 new 再开一局。`);
  if (S.phase === 'recruit') return console.log('== 招一只魔物。它带一件本路线的器官，站在最后 ==\n' + MONS.map((mo, i) => r.units.some(x => x.mon === i) || !monOpen(i) ? '' : `  recruit ${i}　${mo.n}　路线：${L.ROUTES[mo.route].n}　生命 ${mo.life}，器官位 ${mo.slots}，固有：${inn(mo.add)}\n`).join(''));
  if (S.phase === 'drop') { const d = r.drop; return console.log(`== 击退了${r.foe.name}，魔素 +${r.foe.gold}（现有 ${r.gold}）。器官和牌各选一件${d.seal.length ? '，精英掉落刻印' : ''} ==\n器官：\n` + d.organ.map((c, i) => `  [${i}] ${dropTxt({ t: 'organ', c })}`).join('\n') + '\n牌：\n' + d.card.map((c, i) => `  [${i}] ${dropTxt({ t: 'card', id: c })}`).join('\n') + (d.seal.length ? '\n刻印：\n' + d.seal.map((c, i) => `  [${i}] ${dropTxt({ t: 'seal', id: c })}`).join('\n') : '') + `\n写法：take <器官号> <牌号>${d.seal.length ? ' <刻印号>' : ''}，不要的写 -。redrop 刷新，${COST.reroll + 1} 魔素`); }
  if (S.phase === 'fight') {
    const st = S.st, f = r.foe;
    console.log(`== 第 ${r.wave} 波　第 ${st.turn} 回合　还能出 ${st.sides[0].maxPlays - st.sides[0].plays} 张 ==\n对方（打向对方的东西默认落在最前面还活着的那只）：`);
    console.log(st.sides[1].mons.map((m, u) => monTxt(m, u, st.sides[1].mons.length, f.units[u].innate)).join('') + `  对方手牌（每回合出 ${f.plays} 张）：${st.sides[1].hand.map(c => ({ go: '挥砍', armor: '格挡' })[c] || CARDS[c].n).join('、') || '无'}\n\n我方：`);
    console.log(st.sides[0].mons.map((m, u) => monTxt(m, u, st.sides[0].mons.length, MONS[r.units[u].mon].add)).join(''));
    if (st.sides[0].flow) console.log('本回合生效：' + CARDS.flow.n);
    console.log('手牌：' + st.sides[0].hand.map((c, i) => `[${i}] ${CARDS[c].n}（${CARDS[c].txt}）`).join('　'));
    return;
  }
  console.log(`== 培育室　魔素 ${r.gold}　每回合出 ${r.plays} 张${r.fuse ? '　已学会手牌反应' : ''} ==`);
  r.units.forEach((x, u) => { console.log(`  [${u}]${pos(r.units.length, u)} ${MONS[x.mon].n}　生命 ${x.life}　固有：${inn(MONS[x.mon].add)}`); x.organs.forEach((o, i) => console.log(`    ${u}.${i} ` + (o ? mk(o).n + '　' + mk(o).txt : '空位'))); });
  console.log('仓库器官：' + (r.bag.map((o, i) => `[${i}] ${mk(o).n}`).join('　') || '空') + '\n仓库刻印：' + (r.seals.map((k, i) => `[${i}] ${ADD[k].n}（${ADD[k].txt}）`).join('　') || '空'));
  const c = {}; r.deck.forEach(x => c[CARDS[x].n] = (c[CARDS[x].n] || 0) + 1);
  console.log('牌堆：' + Object.keys(c).map(k => k + '×' + c[k]).join(' '));
  console.log(`花魔素：up 强化器官 ${COST.up}（最多 +${COST.maxLv}）　life 生命+${COST.lifeN} ${COST.life + (r.lifeBuys || 0)}（每次贵 1）　slot 器官位+1 ${COST.slot}（最多 ${COST.maxSlots}）　plays 每回合出牌+1 ${COST.plays}（最多 ${COST.maxPlays}）　fuse 手牌反应 ${COST.fuse}（回合结束时，手里没打出的火焰牌和油脂牌每对换成 1 张爆炸牌，留到下回合，可以打向对方）`);
  if (r.shop) {
    console.log('商店：'); r.shop.organs.forEach((o, i) => console.log(`  buy ${i}　${o.c.name}（${RAR[o.c.rar]}）${o.sale ? ' 半价' : ''}　${o.cost} 魔素　${mk(catSpec(o.c)).txt}`));
    if (r.shop.seal) console.log(`  buyseal　刻印 ${ADD[r.shop.seal].n}　${sealCost(r.shop.seal)} 魔素　${ADD[r.shop.seal].txt}`);
    console.log('  ' + r.shop.cards.map((k, i) => `card ${i}　${CARDS[k].n}（${CARDS[k].txt}）${CARD_COST[k]} 魔素`).join('　'));
    console.log(`  cut <牌名> 删牌 ${r.cutCost} 魔素（每删一次贵 1，最少 ${COST.minDeck} 张）　sell <仓库号> 卖器官（半价）　reroll 刷新货架 ${COST.reroll}`);
  } else console.log('商店没开（每三波开一次，精英战之前也会开）。');
  console.log(`第 ${r.wave} 波${r.offer.length > 1 ? '，两队选一队' : r.wave === 15 ? '，勇者小队' : '，精英队'}：`); r.offer.forEach((f, i) => console.log(`  fight ${i}\n` + teamTxt(f)));
  if (r.offer[0] !== r.elite && !(r.offer.length === 1)) console.log(`预告　第 ${r.elite.wave} 波精英：\n` + teamTxt(r.elite));
}
const tgt = x => { if (x === 'e') return [0, -2]; const p = String(x).split('.'); return p.length < 2 ? null : [+p[0], p[1] === 'b' ? -1 : +p[1]]; };
const tname = t => t[1] === -2 ? 'e' : t[0] + '.' + (t[1] < 0 ? 'b' : t[1]);
const pay = n => { if (S.run.gold < n) { console.log('魔素不够'); return false; } S.run.gold -= n; return true; };
function toTend() { S.phase = 'tend'; offers(); }
function afterDrop() {
  const r = S.run, w = r.wave; r.wave++; r.shop = null; if (w % 3 === 0 || isElite(r.wave)) stockShop();
  if (isElite(w)) { let n = r.wave; while (!isElite(n)) n++; r.elite = genTeam(n, Math.random, 0); }
  if (w === 15) console.log('>> 击退了勇者小队，通关。接下来是无尽。');
  if ((w === 5 || w === 10) && r.units.length < 3 && MONS.some((m, i) => monOpen(i) && !r.units.some(x => x.mon === i))) { S.phase = 'recruit'; return; }
  toTend();
}
function after() {
  const st = S.st, r = S.run; if (!st.over) return;
  S.log = (S.log || []).concat([{ wave: r.wave, over: st.over, turn: st.turn, foe: r.foe.name }]);
  if (st.over === 'win') {
    console.log('>> 赢了');
    L.restore(st, 0); r.units.forEach((x, u) => { const now = st.sides[0].mons[u].organs.filter(o => !o || !o.innate); x.organs = x.organs.map((old, i) => now[i] && !now[i].temp ? spec(now[i]) : old); }); r.gold += r.foe.gold; r.kills += r.foe.units.length;
    S.meta.best = Math.max(S.meta.best, r.wave); rollDrop(); S.phase = 'drop';
  } else { console.log('>> 全队倒下'); S.phase = 'over'; }
}
if (cmd === 'rules') {
  console.log(`一局：每波两队冒险者选一队打。打赢后器官三选一、牌三选一，各选一件（只增加标签的牌战后不掉落，在商店买）；精英另掉刻印三选一。第 5、10、15 波是精英队，带克制能力；打完第 5、10 波各招一只魔物。每三波和精英战之前开一次商店。第 15 波是勇者小队，击退算通关，之后无尽。全队倒下这一局结束。
小队：双方各有一队，从前到后站位。释放的目标默认是敌方前排。一只倒下后，身体内的标签移入后一名队友。全队共用一副牌，牌只能用在我方的器官、身体或外壳上。
共同规则：器官每回合生成标签，存满时释放，每回合自动释放 1 次。器官只释放自己生成的那种标签，别的标签留在器官内（储囊、菌囊释放全部）。
跨路线反应（同一个容器内相遇，双方都适用）：引燃＝余烬遇打击，每对转化为 2 火焰，余烬保留，每次结算只反应一轮。焚菌＝火焰遇孢子，每对转化为 2 余烬。滋长＝水分遇孢子，每对转化为 3 孢子。碎冰＝打击击中外壳的冰，每消耗 1 层冰，打击 +${L.SHATTER}。扩散＝身体内有孢子时受到打击，一名队友获得等量孢子，最多为孢子层数。余电＝每次放电对敌方前排施加 ${L.JOLT} 层余电，不留存：每层使 1 层油脂生成 1 层火焰，使 1 层孢子翻倍，对方有水分、寒气或冰时造成 2 层打击。
物理：打击进入身体，每层失去 1 生命。护甲在外壳上一对一抵消打击、火焰、爆炸。
燃烧：火焰进入身体，每层失去 1 生命。火焰遇油脂，每对转化为 2 爆炸。爆炸在身体内每层失去 1 生命，并击破层数最多的器官；在器官内击破该器官（器官内全部标签移入身体，下回合停用）。蔓延：一处发生爆炸后，相邻容器内有油脂的各获得 1 层火焰（器官与所在身体相邻，身体与前后队友的身体相邻）。余烬在身体内回合结束时每层失去 1 生命，随后减半；余烬遇油脂每对转化为 2 爆炸，余烬保留，每次结算只反应一轮。油甲是外壳上的油脂：抵消打击并向敌方前排施加等量油脂；遇火焰每对转化为 2 爆炸。油脂、余烬不受护甲阻挡。
冻结：寒气使所在器官每回合少生成 1 层（不按层数叠加）。器官内生成冰时，每层失去 1 生命。水分单独无效果。寒气遇水分，每对转化为 1 冰。冰在器官内＝冻结（不生成、不释放、器官内不反应）；冰在外壳上＝外壳无效，受到的标签直接进入身体；器官内的冰遇火焰每对转化为 1 水分。寒气、水分进入身体时移入层数最多且没有冰的器官；器官都为空时留在身体内，在身体内生成的冰移到外壳。回合结束寒气、水分各减 1 层，冰减少一半（向上取整），器官自己生成的不减少。
传导：正电回合结束时移入右侧器官（最右侧时移入前一名队友最左侧的器官），负电向左，最左侧时移入后一名队友。正电与负电在同一个器官相遇时放电：该器官立即释放一半存量（向上取整），存量不减少，相遇的正电和负电消耗。空器官内不放电，电荷继续移动。先移正电再移负电。放电不占每回合的自动释放。
增殖：孢子在身体内回合结束时每 2 层失去 1 生命，随后减少一半（向上取整）。菌床的孢子生成在自己身体内。养分在身体内回合结束时每层回复 1 生命。身体内每 1 层孢子和 1 层养分长出 1 个菌囊（临时器官，每回合 +1 孢子，存满 3 层时释放，最多 ${L.CYST_MAX} 个，战斗结束消失）。寄生：敌方释放来的养分长成的菌囊，或移植来的菌囊，每回合使宿主失去 2 生命，存满时释放给宿主的后一名队友，没有队友时移入宿主身体。
甲壳：黏膜在外壳上，每层拦下 1 层受到的任意标签，拦下的标签留在外壳上。棘刺在回合开始时每层把 1 层拦下的标签反弹给敌方前排；没有拦下的标签时，受到打击则反击等量打击，最多为棘刺层数，棘刺不消耗。
外壳上限：护甲 ${L.CAPS.armor}，油甲 ${L.CAPS.grease}，黏膜 ${L.CAPS.film}，棘刺 ${L.CAPS.thorn}。每回合抽 4 张。第 ${L.TIRED} 回合起双方前排每回合失去生命，我方先结算。
器官图鉴：` + CAT.map(c => c.name + '（' + RAR[c.rar] + '）=' + mk(catSpec(c)).txt + (c.lock ? '〔打到第 ' + c.lock + ' 波后解锁〕' : '')).join(' ') + `
刻印（每个器官一个，可取下；改变释放目标的在商店卖，路线刻印由精英掉落；魔物和精英的固有能力也是这些）：` + SEALS.map(k => ADD[k].n + '=' + ADD[k].txt + (ADD[k].cap ? '（要有容量）' : '')).join('；') + `\n牌：` + Object.values(CARDS).map(c => c.n + '=' + c.txt).join('；'));
} else if (cmd === 'new') {
  const meta = (S && S.meta) || { best: 0 }, i = +a[0] || 0; S = { meta, log: S && S.log };
  if (!monOpen(i)) { console.log('这只魔物还没解锁'); process.exit(0); }
  const rt = L.ROUTES[a[1]] ? a[1] : MONS[i].route, R = L.ROUTES[rt];
  S.run = { wave: 1, gold: 0, kills: 0, units: [newUnit(i, R.organs)], plays: START.plays, fuse: false, deck: R.deck.slice(), bag: [], seals: [], shop: null, cutCost: COST.cut };
  console.log('开局路线：' + R.n + '。起手器官和牌堆来自这条路线，掉落和商店偏向主路线（器官最多的那条）。');
  S.run.elite = genTeam(5, Math.random, 0); toTend(); save(); show();
} else if (!S) console.log('先 new');
else if (cmd === 'show') show();
else if (S.phase === 'recruit' && cmd === 'recruit') { const i = +a[0]; if (!MONS[i] || !monOpen(i) || S.run.units.some(x => x.mon === i)) console.log('不能选这只'); else { S.run.units.push(newUnit(i, L.ROUTES[MONS[i].route].organs.slice(0, 1))); toTend(); save(); show(); } }
else if (S.phase === 'drop' && cmd === 'take') { const r = S.run, d = r.drop, g = (x, arr) => x === undefined || x === '-' ? null : arr[+x];
  if (a.length < 2) console.log('写法：take <器官号> <牌号> [刻印号]，不要的写 -');
  else if ([[a[0], d.organ], [a[1], d.card], [a[2], d.seal]].some(([x, arr]) => x !== undefined && x !== '-' && !(/^\d+$/.test(x) && arr[+x]))) console.log('序号不对。写法：take <器官号> <牌号> [刻印号]，不要的写 -');
  else { const o = g(a[0], d.organ), c = g(a[1], d.card), k = g(a[2], d.seal); if (o) r.bag.push(catSpec(o)); if (c) r.deck.push(c); if (k) r.seals.push(k); console.log('获得：' + [o && o.name, c && CARDS[c].n, k && ADD[k].n].filter(Boolean).join('、')); afterDrop(); save(); show(); } }
else if (S.phase === 'drop' && cmd === 'redrop') { if (pay(COST.reroll + 1)) rollDrop(); save(); show(); }
else if (S.phase === 'fight' && (cmd === 'try' || cmd === 'play')) {
  const st = cmd === 'try' ? JSON.parse(JSON.stringify(S.st)) : S.st, hi = +a[0], t = tgt(a[1]), card = st.sides[0].hand[hi];
  const ok = card ? targets(st, 0, card) : [];
  if (st.over) console.log('这一场已结束');
  else if (!card) console.log('没有这张牌');
  else if (st.sides[0].plays >= st.sides[0].maxPlays) console.log('这回合出牌数用完了，请 end');
  else if (!t || !ok.some(x => t[1] === -2 ? x[1] === -2 : x[0] === t[0] && x[1] === t[1])) console.log('这张牌不能用在这里。可用目标：' + (ok.map(tname).join(' ') || '无（这张牌现在打出不会改变局面）'));
  else {
    const l0 = lives(st), ctx = newCtx(true); play(st, ctx, 0, hi, t[0], t[1]);
    console.log((cmd === 'try' ? '[预览] ' : '') + ctx.steps.map(x => x.t).join('\n') + `\n之前：${l0}\n之后：${lives(st)}`);
    { const o = t[1] >= 0 && st.sides[0].mons[t[0]] && st.sides[0].mons[t[0]].organs[t[1]]; if (o) { const own = o.own || [], dead = L.ALL.filter(x => o.bag[x] > 0 && !own.includes(x) && x !== 'ice' && x !== 'pos' && x !== 'neg' && x !== 'frost'); if (dead.length && !o.temp && o.base !== 'sac') console.log('提示：' + o.n + '不生成' + dead.map(x => L.T[x]).join('、') + '，这些标签会留在器官内，不会被释放。'); } }
    if (cmd === 'try') console.log('打出后我方：\n' + st.sides[0].mons.map((m, u) => monTxt(m, u, st.sides[0].mons.length, MONS[S.run.units[u].mon].add)).join(''));
    if (cmd === 'play') { after(); save(); if (S.phase !== 'fight') show(); }
  }
} else if (S.phase === 'fight' && cmd === 'end') {
  const st = S.st, ctx = newCtx(true), fresh = () => { ctx.fired = new Set(); ctx.spilt = new Set(); ctx.n = 0; };
  if (!st.over) { endTurn(st, ctx, 0); fresh(); aiTurn(st, ctx, 1, S.run.foe.ai); if (!st.over) { st.turn++; fresh(); startTurn(st, ctx, 0); } }
  console.log(ctx.steps.map(x => x.t).join('\n')); after(); save(); show();
} else if (S.phase === 'tend') {
  const r = S.run, n = a.map(Number), slotOk = (u, x) => u && x >= 0 && x < u.organs.length;
  const need = () => { if (!r.shop) console.log('商店没开'); return !!r.shop; };
  if (cmd === 'fight') { const f = /^\d+$/.test(a[0] || '') ? r.offer[n[0]] : null; if (!f) console.log('没有这一队'); else if (r.units.some(x => !x.organs.some(Boolean))) console.log('每只魔物至少安装一个器官'); else { r.foe = f; fight(); } }
  else if (cmd === 'buy') { const o = need() && r.shop.organs[n[0]], U = r.units[n[1]]; if (!r.shop) ; else if (!(o && slotOk(U, n[2]))) console.log('写法：buy <货号> <魔物号> <器官位>'); else if (pay(o.cost)) { if (U.organs[n[2]]) r.bag.push(U.organs[n[2]]); U.organs[n[2]] = catSpec(o.c); r.shop.organs.splice(n[0], 1); } }
  else if (cmd === 'buyseal') { const U = r.units[n[0]], o = slotOk(U, n[1]) && U.organs[n[1]]; if (!need()) ; else if (!r.shop.seal) console.log('刻印卖完了'); else if (!o) console.log('写法：buyseal <魔物号> <器官位>，要选一个已有的器官'); else if (!sealOk(o, r.shop.seal)) console.log('这个刻印要装在有容量的器官上'); else if (pay(sealCost(r.shop.seal))) { if (o.add && o.add.length) r.seals.push(o.add[0]); o.add = [r.shop.seal]; r.shop.seal = null; } }
  else if (cmd === 'seal') { const k = r.seals[n[0]], U = r.units[n[1]], o = slotOk(U, n[2]) && U.organs[n[2]]; if (!k || !o) console.log('写法：seal <刻印号> <魔物号> <器官位>'); else if (!sealOk(o, k)) console.log('这个刻印要装在有容量的器官上'); else { r.seals.splice(n[0], 1); if (o.add && o.add.length) r.seals.push(o.add[0]); o.add = [k]; } }
  else if (cmd === 'unseal') { const U = r.units[n[0]], o = slotOk(U, n[1]) && U.organs[n[1]]; if (o && o.add && o.add.length) { r.seals.push(o.add[0]); o.add = []; } else console.log('写法：unseal <魔物号> <器官位>'); }
  else if (cmd === 'install') { const U = r.units[n[1]]; if (r.bag[n[0]] && slotOk(U, n[2])) { const old = U.organs[n[2]]; U.organs[n[2]] = r.bag.splice(n[0], 1)[0]; if (old) r.bag.push(old); } else console.log('写法：install <仓库号> <魔物号> <器官位>'); }
  else if (cmd === 'remove') { const U = r.units[n[0]]; if (slotOk(U, n[1]) && U.organs[n[1]]) { r.bag.push(U.organs[n[1]]); U.organs[n[1]] = null; } else console.log('写法：remove <魔物号> <器官位>'); }
  else if (cmd === 'up') { const U = r.units[n[0]], o = slotOk(U, n[1]) && U.organs[n[1]]; if (!o) console.log('写法：up <魔物号> <器官位>'); else if ((o.lv || 0) >= COST.maxLv) console.log('已强化到最高'); else if (!L.canUp(o.base).gen && !L.canUp(o.base).cap) console.log('这个器官不能强化'); else if (pay(COST.up)) o.lv = (o.lv || 0) + 1; }
  else if (cmd === 'sell') { if (need()) { const o = r.bag[n[0]]; if (!o) console.log('写法：sell <仓库号>'); else { r.bag.splice(n[0], 1); r.gold += Math.max(1, Math.floor(mk(o).cost / 2)); if (o.add && o.add.length) r.seals.push(o.add[0]); } } }
  else if (cmd === 'card') { if (need()) { const c = r.shop.cards[n[0]]; if (c && pay(CARD_COST[c])) { r.deck.push(c); r.shop.cards.splice(n[0], 1); } } }
  else if (cmd === 'cut') { if (need()) { const x = r.deck.findIndex(c => CARDS[c].n === a[0]); if (x < 0) console.log('牌堆里没有这张牌'); else if (r.deck.length <= COST.minDeck) console.log('牌堆不能再少了'); else if (pay(r.cutCost)) { r.deck.splice(x, 1); r.cutCost++; } } }
  else if (cmd === 'reroll') { if (need() && pay(COST.reroll)) stockShop(); }
  else if (cmd === 'life') { const U = r.units[n[0]]; if (!U) console.log('写法：life <魔物号>'); else if (pay(COST.life + (r.lifeBuys || 0))) { U.life += COST.lifeN; r.lifeBuys = (r.lifeBuys || 0) + 1; } }
  else if (cmd === 'slot') { const U = r.units[n[0]]; if (!U) console.log('写法：slot <魔物号>'); else if (U.organs.length >= COST.maxSlots) console.log('器官位已满'); else if (pay(COST.slot)) U.organs.push(null); }
  else if (cmd === 'fwd') { const u = n[0]; if (u > 0 && r.units[u]) [r.units[u - 1], r.units[u]] = [r.units[u], r.units[u - 1]]; else console.log('写法：fwd <魔物号>，最前面那只不能再往前'); }
  else if (cmd === 'plays') { if (r.plays >= COST.maxPlays) console.log('已到上限'); else if (pay(COST.plays)) r.plays++; }
  else if (cmd === 'fuse') { if (r.fuse) console.log('已学会'); else if (pay(COST.fuse)) r.fuse = true; }
  else console.log('培育室里没有这个命令');
  save(); show();
} else console.log('现在不能用这个命令');
