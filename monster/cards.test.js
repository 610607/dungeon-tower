// 材料牌、兴奋、击破保护的专项测试（#374，完成条件见 #368 第 6 节）：node --test monster/cards.test.js
// 数值写死的是设计定下的数，不从规则里读：规则改了数，这里要跟着设计一起改
const test = require('node:test'), eq = require('node:assert').deepStrictEqual, ok = require('node:assert').ok, fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const L = require('./logic.js'), R = require('./run.js'), S = require('./scene.js'), B = require('./bot.js'), A = R.A;
const json = x => JSON.parse(JSON.stringify(x)), N = () => L.newCtx(false), sorted = a => a.slice().sort();
const O = (base, ...add) => ({ base, out: 'foe', add }), U = (name, organs, more) => ({ name, life: 60, innate: [], organs: organs.map(o => typeof o === 'string' ? O(o) : o), ...more });
// 固定局面：敌方不出牌，手牌和抽牌堆照写的来
const game = (mine, foe, hand = [], deck = []) => { const st = L.newGame(1, [{ units: mine, deck: [] }, { units: foe || [U('靶', ['node'])], deck: [], plays: 0 }]); Object.assign(st.sides[0], { hand: hand.slice(), deck: deck.slice() }); return st; };
const M = (st, s, u = 0) => st.sides[s].mons[u], org = (st, s, u, i) => M(st, s, u).organs[i], exc = (st, u = 0) => M(st, 0, u).body.exc, tags = b => Object.fromEntries(L.ALL.filter(t => b[t]).map(t => [t, b[t]])), at = (t, u, oi) => t ? [u, oi, 1] : [u, oi];
// 出一张牌，返回战斗记录；规则拒绝时返回 false
const play = (st, c, u, oi, t) => { const x = L.newCtx(true); return L.play(st, x, 0, st.sides[0].hand.indexOf(c), u, oi, undefined, t) && x.steps.map(y => y.t); };
const count = (lines, s) => lines.filter(t => t.includes(s)).length;
const refuse = (st, c, u, oi, t, why) => { const was = JSON.stringify(st); eq(play(st, c, u, oi, t), false, why); eq(S.act(st, { c, u, oi, s: t }), null, why); eq(JSON.stringify(st), was, why + '：局面不变'); };
const run = (seed, mon = 0) => R.newRun({ mon, seed });
const win = r => { const st = R.fight(r, r.offer.length - 1); ok(st); st.over = 'win'; R.won(r, st); ok(A.done(r)); if (r.phase === 'recruit') ok(A.recruit(r, L.MONS.findIndex((m, i) => R.canRecruit(r, i)))); };

const MAT = { fire: 2, frost: 2, water: 2, hit: 2, pos: 2, neg: 2, food: 2, oil: 3, spore: 3 }, COAT = { armor: 3, film: 2 };
const KIT = { burn: ['fire', 'fire', 'oil', 'oil', 'spore', 'hit'], frost: ['frost', 'frost', 'water', 'water', 'hit', 'armor'], volt: ['pos', 'pos', 'neg', 'neg', 'water', 'hit'], spore: ['spore', 'spore', 'food', 'food', 'water', 'fire'], shell: ['armor', 'armor', 'film', 'film', 'frost', 'hit'], phys: ['hit', 'hit', 'armor', 'armor', 'fire', 'frost'] };
const OPS = Object.keys(L.CARDS).filter(c => !MAT[c] && !COAT[c]);

// ---------- A 材料牌 ----------
test('六条路线的 8 张起手牌，首手 4 张', () => {
  eq(sorted(Object.keys(L.ROUTES)), sorted(Object.keys(KIT)));
  L.MONS.forEach((m, mon) => { const want = sorted(KIT[m.route].concat('go', 'stim')), G = S.start({ mon, seed: 7 }); eq(sorted(G.r.deck), want, m.n); eq(want.length, 8); ok(S.apply(G, ['fight', 0])); const s = G.st.sides[0]; eq([s.hand.length, s.deck.length, s.discard.length], [4, 4, 0]); eq(sorted(s.hand.concat(s.deck)), want); });
});
test('每张材料牌的层数，和牌面写的一致', () => {
  for (const [c, n] of Object.entries(MAT)) { ok(L.CARDS[c].txt.includes('+' + n + ' ' + L.T[c]), c); for (const t of [0, 1]) { const st = game([U('甲', ['node'])], null, [c]); ok(play(st, c, 0, 0, t)); eq(tags(org(st, t, 0, 0).bag), { [c]: n }, c); eq([M(st, 0).body.life, M(st, 1).body.life], [60, 60], '不扣生命'); } }
  for (const [c, n] of Object.entries(COAT)) { ok(L.CARDS[c].txt.includes('+' + n + ' ' + L.T[c]), c); for (const t of [0, 1]) { const st = game([U('甲', ['node'])], null, [c]); ok(play(st, c, 0, -1, t)); eq([M(st, t).wall[c], M(st, 1 - t).wall[c], tags(M(st, t).body)], [n, 0, {}], c); } }
});
test('材料牌的目标：双方前后排，排除空位、倒下、固有能力、停用、寄生', () => {
  const team = n => [U(n + '倒', ['node']), U(n + '前', ['node', null, 'spike', 'anode'], { innate: ['hardy'] }), U(n + '后', ['shell', 'spike'])], st = game(team('我'), team('敌'), ['fire']);
  for (const s of [0, 1]) { M(st, s, 0).alive = false; org(st, s, 1, 2).off = 1; M(st, s, 2).organs.push(L.newCyst(true), L.newCyst(false)); org(st, s, 2, 1).bag.ice = 2; }
  const want = t => [[1, 0], [1, 3], [1, -1], [2, 0], [2, 1], [2, 3], [2, -1]].map(([u, i]) => at(t, u, i));      // 没有容量的结节、正极、硬甲和冻结的骨刺都能收
  for (const c of Object.keys(MAT)) for (const f of [L.targets, L.aims]) eq(f(st, 0, c), want(0).concat(want(1)), c);
  for (const c of Object.keys(COAT)) { st.sides[0].hand = [c]; eq(L.targets(st, 0, c), [0, 1].flatMap(t => [at(t, 1, -1), at(t, 2, -1)]), c); }
  for (const t of [0, 1]) for (const [u, i, why] of [[0, -1, 'dead'], [0, 0, 'dead'], [1, 1, 'empty'], [1, 9, 'empty'], [1, 4, 'innate'], [1, 2, 'off'], [2, 2, 'para'], [7, 0, 'none']]) { eq(L.barred(st, t, u, i), why); st.sides[0].hand = ['fire']; refuse(st, 'fire', u, i, t, why); }
  // 列出来的都真的能打
  for (const c of [...Object.keys(MAT), ...Object.keys(COAT)]) { st.sides[0].hand = [c]; for (const [u, i, t] of L.targets(st, 0, c)) { const q = L.clone(st); ok(play(q, c, u, i, t), c); eq(q.sides[0].hand, []); } }
});
test('直接投敌方身体不过外壳，普通攻击照样被拦', () => {
  for (const w of ['armor', 'film', 'thorn', 'ice', 'grease']) for (const c of Object.keys(MAT)) {
    const go = n => { const st = game([U('甲', ['node'])], [U('靶', ['spike', 'node'])], [c]); M(st, 1).wall[w] = n; ok(play(st, c, 0, -1, 1)); return st; }, a = go(5), b = go(0);
    eq(M(a, 1).wall, Object.assign(json(M(b, 1).wall), { [w]: 5 }), w + ' ' + c + '：外壳不消耗'); eq([M(a, 1).body, M(a, 1).organs], [M(b, 1).body, M(b, 1).organs], w + ' ' + c + '：结果和没有外壳一样'); eq(M(a, 0), M(b, 0), w + ' ' + c + '：没有反击');
  }
  const st = game([U('甲', ['node'])], null, ['hit', 'fire']); M(st, 1).wall.armor = 9; play(st, 'hit', 0, -1, 1); play(st, 'fire', 0, -1, 1); eq([M(st, 1).body.life, M(st, 1).wall.armor], [56, 9]); L.enter(st, N(), 1, 0, { hit: 2 }); eq([M(st, 1).body.life, M(st, 1).wall.armor], [56, 7]);
});
test('投敌方装备只进选中的那件，满了照样释放', () => {
  const foe = () => [U('前', ['sword', 'flask', 'torch']), U('后', ['sword', 'flask'])];
  for (const c of Object.keys(MAT)) { const st = game([U('甲', ['node'])], [U('前', ['node', 'node']), U('后', ['node', 'node'])], [c]); ok(play(st, c, 1, 1, 1)); const bags = st.sides[1].mons.map(m => [tags(m.body), m.organs.map(o => tags(o.bag))]); eq(bags, [[{}, [{}, {}]], [{}, [{}, { [c]: MAT[c] }]]], c); }
  let st = game([U('甲', ['node'])], foe(), ['hit', 'hit']); play(st, 'hit', 1, 0, 1); eq([org(st, 1, 1, 0).bag.hit, M(st, 0).body.life], [2, 60]); const x = play(st, 'hit', 1, 0, 1); ok(count(x, '的剑释放 打击4')); eq([org(st, 1, 1, 0).bag.hit, M(st, 0).body.life], [0, 56]); eq(M(st, 1, 0), M(game([U('甲', ['node'])], foe()), 1, 0), '前排没动');
  st = game([U('甲', ['node'])], foe(), ['oil', 'fire']); ok(count(play(st, 'oil', 0, 1, 1), '的油壶释放 油脂3')); eq(M(st, 0).body.oil, 3);
  st = game([U('甲', ['node'])], foe(), ['fire']); org(st, 1, 0, 1).bag.oil = 1; play(st, 'fire', 0, 1, 1); eq([org(st, 1, 0, 1).off, org(st, 1, 0, 1).brk, org(st, 1, 1, 1).off], [1, 1, 0], '引爆油壶');
});
test('护甲、覆膜只加外壳，不超过上限', () => {
  for (const [c, cap] of [['armor', 12], ['film', 8]]) for (const t of [0, 1]) { const st = game([U('甲', ['node'])], null, [c, c]), was = json(st.sides.map(x => x.mons)); M(st, t).wall[c] = was[t][0].wall[c] = cap - 1; play(st, c, 0, -1, t); was[t][0].wall[c] = cap; eq(json(st.sides.map(x => x.mons)), was); ok(play(st, c, 0, -1, t), '满了也能打'); eq(json(st.sides.map(x => x.mons)), was); refuse(Object.assign(st, { over: null }), 'go', 0, 0, t, '手里没有的牌'); st.sides[0].hand = [c]; refuse(st, c, 0, 0, t, '外壳牌不能投器官'); }
});
test('催动、刺激等其余的牌没有敌方目标', () => {
  for (const c of OPS) {
    const st = game([U('甲', ['fire', 'spike', 'anode', 'spike'])], [U('靶', ['sword', 'flask', 'rodp'])], [c]); for (const s of [0, 1]) { const m = M(st, s); m.organs.forEach(o => { if (!o) return; o.bag.hit = 1; o.bag.fire = 1; }); org(st, s, 0, 2).bag.pos = 1; m.wall.armor = 2; m.wall.held.hit = 1; }
    org(st, 0, 0, 3).bag.ice = 1; org(st, 1, 0, 1).bag.ice = 1; M(st, 0).organs.push(L.newCyst(false)); M(st, 1).organs.push(L.newCyst(false)); const a = L.aims(st, 0, c); ok(a.length, c + ' 有我方目标'); ok(a.every(x => x.length === 2), c); for (let i = -1; i < 4; i++) refuse(st, c, 0, i, 1, c + ' 投敌方 ' + i);
  }
});
test('打出立即进弃牌堆，抽空洗回，同一步能抽回，一次性牌不回来', () => {
  let st = game([U('甲', ['node'])], null, ['fire', 'oil'], ['hit']); play(st, 'fire', 0, 0); eq([st.sides[0].hand, st.sides[0].deck, st.sides[0].discard], [['oil'], ['hit'], ['fire']]);
  st = game([U('甲', ['node'])], null, ['oil']); M(st, 0).body.exc = 4; play(st, 'oil', 0, -1, 1); eq([st.sides[0].hand, st.sides[0].deck, st.sides[0].discard, exc(st)], [['oil'], [], [], 0], '抽回刚打出的这张');
  st = game([U('甲', ['node'])], null, ['oil', 'fire', 'hit']); play(st, 'oil', 0, -1, 1); play(st, 'fire', 0, 0); L.endTurn(st, N(), 0); eq(sorted(st.sides[0].hand), ['fire', 'hit', 'oil']); eq([st.sides[0].deck, st.sides[0].discard], [[], []]);
  L.CARDS.oil.once = 1; try { st = game([U('甲', ['node'])], null, ['oil']); M(st, 0).body.exc = 4; play(st, 'oil', 0, 0); eq([st.sides[0].hand, st.sides[0].deck, st.sides[0].discard, exc(st)], [[], [], [], 4], '一次性牌用掉就没了'); } finally { delete L.CARDS.oil.once; }
});
test('没有神经，每条路线开局就能把材料投进起手器官触发释放', () => {
  const way = { burn: [['oil', 0]], frost: [['frost', 0]], volt: [['pos', 1], ['neg', 1]], spore: [['spore', 2]], shell: [['stim', 2], ['hit', 2]], phys: [['hit', 2]] };
  L.MONS.forEach((m, mon) => {
    const G = S.start({ mon, seed: 11 }); ok(S.apply(G, ['fight', 0])); ok(!G.r.units[0].organs.some(o => o && (o.base === 'nerve' || o.base === 'pain'))); const s = G.st.sides[0], all = s.hand.concat(s.deck), ops = way[m.route]; s.hand = ops.map(([c]) => all.splice(all.indexOf(c), 1)[0]); s.deck = all;
    let last; ops.forEach(([c, oi]) => { ok(!last || !count(last, '释放'), m.n + ' 最后一张才放'); last = S.apply(G, { c, u: 0, oi }, true).lines; }); const o = G.r.units[0].organs[ops[0][1]]; ok(count(last, '我方' + m.n + '的' + L.mk(o).n + '释放'), m.n + '：' + last.join('；')); eq(s.discard, ops.map(x => x[0]));
  });
  // 不摆手牌：真实抽牌，找得到能立刻触发释放的材料就打。前 4 回合内每条路线都要出现
  for (const [route, mon] of Object.keys(KIT).map(k => [k, L.MONS.findIndex(m => m.route === k)])) { let n = 0; for (let seed = 1; seed <= 20; seed++) { const G = S.start({ mon, seed }); S.apply(G, ['fight', 0]); let hit = false; for (let t = 0; t < 4 && G.st && !hit; t++) { for (const c of new Set(G.st.sides[0].hand.filter(c => MAT[c]))) for (const [u, oi, s] of L.targets(G.st, 0, c)) if (!s && oi >= 0) { const q = S.act(L.clone(G.st), { c, u, oi }, true); hit = hit || count(q.lines, '我方' + L.MONS[mon].n + '的' + org(G.st, 0, u, oi).n + '释放') > 0; } S.apply(G, { end: 1 }); } n += hit; } ok(n >= 15, route + ' 20 个种子里只有 ' + n + ' 个'); }
});
test('过期的目标不扣牌，局面逐字节不变', () => {
  const st = game([U('甲', ['node'])], [U('前', ['flask', 'sword'], { life: 4 }), U('后', ['sword'])], ['fire', 'fire', 'hit', 'armor']); org(st, 1, 0, 0).bag.oil = 1; const old = L.targets(st, 0, 'fire'); ok(old.some(t => t[0] === 0 && t[1] === 0 && t[2] === 1));
  play(st, 'fire', 0, 0, 1); ok(M(st, 1).alive); refuse(st, 'hit', 0, 0, 1, '刚击破的油壶'); ok(play(st, 'hit', 0, -1, 1)); ok(!M(st, 1).alive); for (const i of [-1, 0, 1]) refuse(st, 'fire', 0, i, 1, '倒下的前排'); refuse(st, 'armor', 0, -1, 1, '倒下的外壳');
  for (const [u, i, t] of [[0, -2, 0], [5, -1, 1], [0, undefined, 1], [undefined, 0, 1], [0, 0, 2], ['0', 0, 0]]) refuse(st, 'fire', u, i, t, '乱写的目标'); eq(L.play(st, N(), 0, 9, 0, 0), false); eq(L.play(st, N(), 0, -1, 0, 0), false); ok(play(st, 'fire', 1, 0, 1)); st.over = 'win'; refuse(st, 'armor', 0, -1, 0, '已经打完');
});

// ---------- B 兴奋 ----------
// 主：一件快刺加 n 件神经，再带一件别的。打一张蓄力放一次快刺
const nerves = (n, prick = O('prick'), ...more) => U('主', [prick].concat(Array(n).fill('nerve'), more));
test('0 到 3 件运动神经，感知另外 +1', () => {
  for (const [n, want] of [[0, 0], [1, 1], [2, 2], [3, 2]]) { let st = game([nerves(n)], null, ['hit']); const x = play(st, 'hit', 0, 0); eq([exc(st), count(x, '运动神经：身体 +1 兴奋')], [want, want], n + ' 件'); st = game([nerves(n, O('prick', 'sense'))], null, ['hit']); play(st, 'hit', 0, 0); eq(exc(st), want + 1, n + ' 件加感知'); }
  const st = game([nerves(3, O('prick', 'sense'))], null, ['hit', 'hit'], ['oil']), x = [0, 1].map(() => { play(st, 'hit', 0, 0); return exc(st); }); eq(x, [3, 2], '每次 3，第二次凑满 4 抽 1 余 2'); eq(st.sides[0].hand, ['oil']);
});
test('3+1 抽 1，9 抽 2 余 1，两只各 2 不抽', () => {
  let st = game([nerves(1)], null, ['hit'], ['oil', 'fire']); M(st, 0).body.exc = 3; play(st, 'hit', 0, 0); eq([exc(st), st.sides[0].hand], [0, ['fire']]);
  st = game([nerves(0)], null, ['oil'], ['a', 'b', 'c']); M(st, 0).body.exc = 9; play(st, 'oil', 0, -1, 1); eq([exc(st), st.sides[0].hand], [1, ['c', 'b']]);
  st = game([U('甲', ['node']), U('乙', ['node'])], null, ['oil'], ['a', 'b']); M(st, 0, 0).body.exc = M(st, 0, 1).body.exc = 2; play(st, 'oil', 0, -1, 1); eq([exc(st), exc(st, 1), st.sides[0].hand], [2, 2, []]);
  st = game([U('甲', ['node']), U('乙', ['node'])], null, ['oil'], ['a', 'b', 'c']); M(st, 0, 0).body.exc = 5; M(st, 0, 1).body.exc = 6; play(st, 'oil', 0, -1, 1); eq([exc(st), exc(st, 1), st.sides[0].hand], [1, 2, ['c', 'b']]);
});
test('抽空时保留兴奋，到下个结算点再抽；跨回合保留，下一场清零', () => {
  let st = game([nerves(0)], null, ['oil']); M(st, 0).body.exc = 9; play(st, 'oil', 0, -1, 1); eq([exc(st), st.sides[0].hand], [5, ['oil']], '只有 1 张可抽，余 5'); play(st, 'oil', 0, -1, 1); eq([exc(st), st.sides[0].hand], [1, ['oil']]);
  st = game([nerves(0)], null); M(st, 0).body.exc = 6; for (let i = 0; i < 2; i++) { S.act(st, { end: 1 }); eq(exc(st), 6, '没牌时一直留着'); } st.sides[0].discard = ['oil', 'fire']; L.startTurn(st, N(), 0); eq([exc(st), st.sides[0].hand.length], [2, 1], '回合开始也是结算点');
  st = game([nerves(0)], null, ['oil', 'oil', 'fire', 'fire', 'hit']); M(st, 0).body.exc = 3; S.act(st, { end: 1 }); eq([st.turn, st.sides[0].hand.length], [2, 4]); ok(exc(st) === 3);
  const r = run(5), a = R.fight(r, 0); a.sides[0].mons[0].body.exc = 3; a.over = 'win'; R.won(r, a); A.done(r); const b = R.fight(r, 0); eq(exc(b), 0); eq(json(r).units.some(u => 'exc' in u), false);
});
test('同一张牌引起多次释放，每次单独算两件', () => {
  let st = game([U('主', ['spike', 'spike', 'nerve', 'nerve', 'nerve'])], null, ['chain'], ['a', 'b']); org(st, 0, 0, 0).bag.hit = org(st, 0, 0, 1).bag.hit = 1; let x = play(st, 'chain', 0, 0); eq([count(x, '运动神经：身体 +1 兴奋'), exc(st), st.sides[0].hand], [4, 0, ['b']]);
  st = game([U('主', ['spike2', 'nerve', 'nerve', 'nerve'])], null, ['pos'], ['a', 'b']); org(st, 0, 0, 0).bag.hit = 2; org(st, 0, 0, 0).bag.neg = 2; x = play(st, 'pos', 0, 0); eq([count(x, '的重骨刺释放'), count(x, '运动神经：身体 +1 兴奋'), exc(st)], [2, 4, 0], '同一件器官放电两次');
  st = game([U('主', ['spike', 'spike', 'spike', 'nerve', 'nerve'])], null, ['ripen']); M(st, 0).organs.push(...[1, 2, 3].map(() => Object.assign(L.newCyst(false)))); M(st, 0).organs.slice(5).forEach(o => { o.bag.spore = 1; }); x = play(st, 'ripen', 0, -1); eq(count(x, '运动神经：身体 +1 兴奋'), 6, '三次释放');
});
test('前两件停用或冻结时，第三件补上', () => {
  for (const [f, n] of [[o => { o.off = 1; }, '停用'], [o => { o.bag.ice = 1; }, '冻结']]) for (const [bad, want] of [[[1], 2], [[1, 2], 1], [[2, 3], 1], [[1, 2, 3], 0]]) { const st = game([nerves(3)], null, ['hit']); bad.forEach(i => f(org(st, 0, 0, i))); play(st, 'hit', 0, 0); eq(exc(st), want, n + ' ' + bad); }
});
test('痛觉单独算，队友互不影响，敌方的神经不归我方', () => {
  let st = game([nerves(2, O('prick'), 'pain')], null, ['hit'], ['a']); M(st, 1).wall.thorn = 1; play(st, 'hit', 0, 0); eq([M(st, 0).body.life, exc(st)], [59, 3], '棘刺反击 1，痛觉 +1，神经 +2');
  st = game([nerves(1), nerves(2)], null, ['hit']); play(st, 'hit', 0, 0); eq([exc(st), exc(st, 1)], [1, 0]); st = game([nerves(2), nerves(2)], null, ['hit']); play(st, 'hit', 1, 0); eq([exc(st), exc(st, 1)], [0, 2]);
  st = game([nerves(2)], [U('靶', ['nerve', 'nerve', 'sword'])], ['hit']); play(st, 'hit', 0, 0); eq([exc(st), M(st, 1).body.exc], [2, 0]);
});
test('牌组 4、1、0 张带三件神经，连打几回合不异常', () => {
  for (const n of [4, 1, 0]) { const st = L.newGame(1, [{ units: [nerves(3, O('prick', 'sense'))], deck: Array(n).fill('hit') }, { units: [U('靶', ['node'], { life: 9999 })], deck: [], plays: 0 }]), s = st.sides[0]; L.startTurn(st, N(), 0); eq(s.hand.length, n); const per = [];
    for (let t = 0; t < 5; t++) { let k = 0; while (s.hand.length) { ok(play(st, 'hit', 0, 0)); ok(++k < 200, '停得下来'); eq(s.hand.length + s.deck.length + s.discard.length, n); } per.push(k); S.act(st, { end: 1 }); eq(s.hand.length, n); } ok(!st.over && !st.cut); ok(n ? per.every(k => k >= n) : per.every(k => k === 0), per.join()); if (!n) eq(exc(st), 18, '没有牌时兴奋一直留着：开局加 5 回合，每次 3'); }
});
// 第 15 波固定队伍，手牌蓄力、刺激、过载、火焰，只反复把蓄力打给感知快刺。返回打了几次、每次之后的兴奋
const lcg = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296, boss = L.genTeam(15, lcg(3), { hero: 0 });
const spin = (organs, foe, max) => { const mate = n => U(n, ['prick', 'prick', 'prick'], { life: 9999 }), st = L.newGame(1, [{ units: [U('主', organs, { life: 9999 }), mate('乙'), mate('丙')], deck: [] }, foe]), s = st.sides[0]; s.hand = ['hit', 'stim', 'over', 'fire']; L.startTurn(st, N(), 0); const oi = organs.findIndex(o => o.base === 'prick'), log = [exc(st)]; let n = 0;
  while (!st.over && n < max && s.hand.includes('hit')) { ok(play(st, 'hit', 0, oi)); n++; log.push(exc(st)); } ok(!st.cut, '没有触到程序保护'); return { n, over: st.over, log }; };
const SP = O('prick', 'sense'), DUMMY = { units: [U('靶', [null], { life: 1e6 })], deck: [], plays: 0 };
test('低投入循环会停：三件神经、感知快刺、快刺，4 张牌', () => { const low = ['nerve', 'nerve', 'nerve', SP, 'prick']; for (const foe of [boss, DUMMY]) { const q = spin(low, foe, 1000); eq([q.n, q.over, q.log], [6, null, [5, 4, 3, 2, 1, 0, 3]], '第 15 波种子 3 的对照数字'); } });
test('高投入循环能持续：两件神经、感知快刺、两件连枷骨，队友带快刺', () => {
  eq([spin(['nerve', 'nerve', SP, 'flail', 'flail'], boss, 1000).n], [12], '连枷骨没有感知时 12 次停');
  const q = spin(['nerve', 'nerve', SP, 'flail', O('flail', 'sense')], boss, 1000); eq([q.n, q.over], [96, 'win'], '给一件连枷骨加感知，96 次击杀第 15 波（对照数字）'); eq(q.log.slice(0, 13), [3, 2, 1, 5, 4, 3, 2, 1, 5, 4, 3, 2, 1]);
  eq(spin(['nerve', 'nerve', SP, 'flail', O('flail', 'sense')], DUMMY, 2000).n, 2000, '打不死的靶子，2000 次没停');
});

// ---------- C 击破保护 ----------
// 第 1 回合一张火焰打破油壶（下标 1）。后排一件圣水，前排有固有能力
const broke = (hand = ['fire', 'frost', 'water', 'hit'], more = {}) => { const st = game([U('甲', more.mine || ['node'], { life: 999 })], [U('法师', ['rodp', 'flask', 'shield'], { life: 999, innate: ['hardy'] }), U('后', ['shield'], { life: 99 })], ['fire']); org(st, 1, 0, 1).bag.oil = 1; ok(play(st, 'fire', 0, 1, 1)); st.sides[0].hand = hand.slice(); return st; };
const can = (st, c, u, oi) => L.targets(st, 0, c).some(t => t[0] === u && t[1] === oi && t[2] === 1), brk = (st, i = 1) => org(st, 1, 0, i).brk;
test('第 1 回合击破，第 4 回合才能再投，别的位置照选', () => {
  const st = broke([], {}); st.sides[0].discard = []; eq([st.turn, brk(st)], [1, 1]);
  for (let t = 1; t <= 4; t++) {
    eq(st.turn, t); for (const c of Object.keys(MAT)) { st.sides[0].hand = [c]; eq(can(st, c, 0, 1), t === 4, `第 ${t} 回合 ${c}`); if (t < 4) { eq(L.barred(st, 1, 0, 1), 'guard'); refuse(st, c, 0, 1, 1, `第 ${t} 回合 ${c}`); } for (const [u, i] of [[0, -1], [0, 0], [0, 2], [1, 0], [1, -1]]) { ok(can(st, c, u, i), c); ok(play(L.clone(st), c, u, i, 1)); } }
    for (const c of Object.keys(COAT)) { st.sides[0].hand = [c]; ok(can(st, c, 0, -1)); ok(play(L.clone(st), c, 0, -1, 1)); }
    if (t < 4) { st.sides[0].hand = []; st.sides[0].discard = []; S.act(st, { end: 1 }); }
  }
  for (const c of ['fire', 'frost']) { const q = L.clone(st); q.sides[0].hand = [c]; org(q, 1, 0, 1).bag.oil = 0; ok(play(q, c, 0, 1, 1)); eq(org(q, 1, 0, 1).bag[c], 2); }
});
test('保护只挡材料牌：注入、身体迁移、传导、攻击、爆炸照样进', () => {
  let st = broke(); ok(S.act(st, { inject: [1, 0, 1], load: { frost: 1 } })); eq(org(st, 1, 0, 1).bag.frost, 1, '注入'); ok(play(st, 'water', 0, -1, 1)); eq([org(st, 1, 0, 1).bag.ice, M(st, 1).body.water], [1, 0], '水分从身体移入，遇寒气结冰'); eq(brk(st), 1);
  st = broke(); org(st, 1, 0, 0).bag.pos = 2; L.endTurn(st, N(), 1); eq(org(st, 1, 0, 1).bag.pos, 2, '传导'); eq(brk(st), 1);
  st = broke(['quake']); st.turn = 2; L.put(st, N(), 1, 0, 1, { frost: 2 }); play(st, 'quake', 0, -1); eq([brk(st), tags(org(st, 1, 0, 1).bag)], [2, {}], '震击再次击破，刷新');
  st = broke(['hit'], { mine: ['hammer', 'node'] }); st.turn = 3; org(st, 1, 0, 2).bag.hit = 1; org(st, 0, 0, 0).bag.hit = 2; play(st, 'hit', 0, 0); eq([brk(st, 2), brk(st)], [3, 1], '战锤击破最右一件，只记那一件');
  st = broke(['fire']); st.turn = 2; M(st, 1).body.oil = 1; org(st, 1, 0, 1).bag.frost = 3; play(st, 'fire', 0, -1, 1); eq(brk(st), 2, '身体爆炸震破它，刷新');
  st = broke([]); st.turn = 2; M(st, 0).wall.grease = 2; const q = org(st, 1, 0, 1); q.off = 0; q.bag.oil = 1; L.enter(st, N(), 0, 0, { hit: 2 }); eq(M(st, 1).body.oil, 2, '油甲溅射'); L.enter(st, N(), 1, 0, { fire: 1 }); eq(brk(st), 2, '溅射的油脂被点燃，蔓延进油壶，刷新');
});
test('再次击破从那一回合重新算', () => { const st = broke(['quake']); st.turn = 3; L.put(st, N(), 1, 0, 1, { frost: 1 }); play(st, 'quake', 0, -1); org(st, 1, 0, 1).off = 0; for (const [t, want] of [[3, 'guard'], [4, 'guard'], [5, 'guard'], [6, null], [7, null]]) { st.turn = t; eq(L.barred(st, 1, 0, 1), want, '第 ' + t + ' 回合'); } });
test('普通命中、冻结、停用、解除停用、单纯注入不算击破', () => {
  const st = broke(); st.turn = 2; L.enter(st, N(), 1, 0, { hit: 3 }); L.put(st, N(), 1, 0, 1, { hit: 1 }); for (const i of [1, 2]) { L.put(st, N(), 1, 0, i, { frost: 2 }); L.put(st, N(), 1, 0, i, { water: 2 }); ok(L.frozen(org(st, 1, 0, i))); org(st, 1, 0, i).off = 2; org(st, 1, 0, i).off = 0; }
  L.startTurn(st, N(), 1); L.endTurn(st, N(), 1); eq([0, 1, 2].map(i => brk(st, i)), [undefined, 1, undefined]); eq(L.barred(st, 1, 0, 2), null);
});
test('寄生囊、固有能力、我方器官不记击破；被夺走后清掉', () => {
  let st = broke([]); M(st, 1).organs.push(L.newCyst(true), L.newCyst(false)); for (const i of [3, 4, 5]) { L.spill(st, N(), 1, 0, i); ok(!('brk' in org(st, 1, 0, i)), i); } eq(L.barred(st, 1, 0, 3), 'innate'); eq(L.barred(st, 1, 0, 4), 'para'); L.spill(st, N(), 0, 0, 0); ok(!('brk' in org(st, 0, 0, 0)));
  for (const mine of [[O('node', 'maw'), null], [O('node', 'maw')]]) { st = broke(['hit'], { mine }); const i = mine.length - 1, o = org(st, 0, 0, i); eq([o.base, org(st, 1, 0, 1), 'brk' in o, o.off], ['flask', null, false, 0]); ok(play(st, 'hit', 0, i), '夺来的当回合就能投'); eq(L.barred(st, 1, 0, 1), 'empty'); }
});
test('到期时还停用，给出停用；保护期内先说保护', () => { const st = broke(); for (const [t, want] of [[3, 'guard'], [4, 'off']]) { st.turn = t; org(st, 1, 0, 1).off = 1; eq(L.barred(st, 1, 0, 1), want); refuse(st, 'fire', 0, 1, 1, '第 ' + t + ' 回合'); } org(st, 1, 0, 1).off = 0; eq(L.barred(st, 1, 0, 1), null); });
test('快照、旧快照、新战斗', () => {
  const st = broke(), q = S.load(json(S.dump(st))); eq(q, json(st)); eq(brk(q), 1); refuse(q, 'frost', 0, 1, 1, '读档后还在保护'); const acts = [{ end: 1 }, { c: q.sides[0].hand[0], u: 0, oi: -1, s: 1 }, { end: 1 }]; acts.forEach((a, i) => { if (a.c) a.c = st.sides[0].hand[0]; ok(S.act(st, a), '第 ' + i); }); const p = S.play(json(S.dump(q, acts))); eq([p.error, json(p.st)], [null, json(st)], '从快照接着打，结果一样');
  const old = S.dump(broke()); delete old.st.sides[1].mons[0].organs[1].brk; old.st.sides[1].mons[0].organs[1].off = 0; eq(L.barred(S.load(json(old)), 1, 0, 1), null, '旧快照没有这个字段，视为没有保护');
  // 同一队打到一半重开、打赢进下一场，都没有保护
  const r = run(4), f = JSON.stringify(r.offer[0]), a = R.fight(r, 0), n = a.sides[1].mons[0].organs.findIndex(Boolean); L.spill(a, N(), 1, 0, n); eq(a.sides[1].mons[0].organs[n].brk, 1); eq(JSON.stringify(r.offer[0]), f); const fresh = s => !JSON.stringify(s).includes('"brk"'); ok(!fresh(a) && fresh(R.fight(r, 0))); a.over = 'win'; R.won(r, a); A.done(r); ok(fresh(R.fight(r, 0)) && fresh(r));
});
// 第 w 波的整局：直接判胜走到那一波，再真打
const jump = (seed, mon, w) => { const G = S.start({ seed, mon }); while (G.r.wave < w) win(G.r); return G; };
test('真实整局：记录里有敌方操作和击破，重放、中途存档一致', () => {
  const G = S.start({ mon: 0, seed: 3 }); B.makeBot(0).run(G, S.apply); const rec = json(S.record(G)); ok(rec.ops.some(o => o.s === 1 && o.oi >= 0), '有投敌方装备'); ok(S.replay(rec).same); let Q = S.start(rec.opt), seen = 0; rec.ops.forEach(op => { ok(S.apply(Q, op)); if (Q.st && JSON.stringify(Q.st).includes('"brk"')) { seen++; Q = json(Q); } }); ok(seen > 3, '保护中存过档 ' + seen); eq(json(Q.r), rec.final);
});

// ---------- D 冒险者预告 ----------
test('预告不受玩家出牌影响，冒险者没有牌', () => {
  let n = 0; for (let w = 1; w <= 15; w++) { const G = jump(30 + w, 0, w), f = G.r.offer[0], was = json([L.omen(f, 8), S.danger(f), f]); G.r.units.forEach(u => { u.life = 9999; }); ok(S.apply(G, ['fight', 0]));
    for (let t = 0; t < 4 && G.st; t++) { for (const c of G.st.sides[0].hand.slice()) { if (!G.st) break; const ts = L.targets(G.st, 0, c).filter(x => x[2] === 1); if (ts.length && S.apply(G, { c, u: ts[n % ts.length][0], oi: ts[n % ts.length][1], s: 1 })) n++; } if (G.st) { S.apply(G, { end: 1 }); } if (G.st) { const e = G.st.sides[1]; eq([e.hand, e.deck, e.discard, e.plays, e.maxPlays, e.free], [[], [], [], 0, 0, false]); } }
    eq(json([L.omen(f, 8), S.danger(f), f]), was, '第 ' + w + ' 波'); } ok(n > 60, n);
  // 只给自己加外壳：敌方每回合放什么和预告逐条一致。黏膜会改变落点，不改变释放
  for (let seed = 1; seed < 9; seed++) for (const f of run(seed).offer.concat(run(seed).boss)) { const real = [], st = L.newGame(1, [{ units: [U('靶', [null], { life: 99999 })], deck: ['armor', 'film', 'armor', 'film'] }, f]); for (let t = 1; t <= 8; t++) { while (st.sides[0].hand.length) ok(play(st, st.sides[0].hand[0], 0, -1)); L.endTurn(st, N(), 0); const c = N(); c.onEmit = (s, u, i, load) => { if (s === 1) real.push({ turn: t, u, i, load }); }; L.aiTurn(st, c, 1, f.ai); st.turn++; L.startTurn(st, N(), 0); } eq(real, L.omen(f, 8)); }
});

// ---------- E 新局和旧局 ----------
const OLDDECK = ['go', 'go', 'stim', 'stim', 'shift', 'move', 'kindle', 'bleed'];
test('招募不动牌组，材料牌不进掉落和商店', () => {
  for (const c of [...Object.keys(MAT), ...Object.keys(COAT)]) ok(!L.PRIZE_CARD.includes(c), c);
  L.MONS.forEach((m, mon) => { let r = run(20 + mon, mon); const d = r.deck.slice(); while (r.wave < 7) { win(r); r = R.migrate(json(r)); } eq(r.units.length, 3); eq(r.deck, d, m.n); });
});
test('旧局读档、招募、开战后牌组不变', () => {
  let r = run(8); r.deck = OLDDECK.slice(); const disk = json(r); eq(disk.v, 2); eq(R.migrate(json(disk)), disk); r = R.migrate(json(disk)); while (r.wave < 7) { win(r); r = R.migrate(json(r)); eq(r.deck, OLDDECK, '第 ' + r.wave + ' 波'); } eq(r.units.length, 3);
  const st = R.fight(r, 0), s = st.sides[0]; eq(sorted(s.hand.concat(s.deck)), sorted(OLDDECK)); L.startTurn(st, N(), 0); eq(S.load(json(S.dump(st))), json(st)); const G = { opt: {}, r, st: null, ops: [], hist: [] }; r.phase = 'tend'; ok(S.apply(G, ['fight', 0])); for (let i = 0; i < 60 && G.st; i++) ok(S.apply(G, { end: 1 })); ok(!G.st, '能打完'); eq(r.deck, OLDDECK);
  // 更早的存档（没有 v）也留着牌组
  const q = R.migrate({ wave: 4, gold: 0, units: disk.units, bag: [], seals: [], deck: OLDDECK }, { seed: 3 }); eq([q.deck, q.phase], [OLDDECK, 'recruit']); ok(A.recruit(q, 5)); eq(q.deck, OLDDECK);
});

// ---------- F 命令行 ----------
test('命令行：敌方目标的写法、拒绝原因、预览、快照和重放', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-')), f = n => path.join(dir, n), cli = (...a) => spawnSync(process.execPath, [path.join(__dirname, 'cli.js'), ...a], { encoding: 'utf8' }), g = f('g.json'), get = () => JSON.parse(fs.readFileSync(g, 'utf8')), put = x => fs.writeFileSync(g, JSON.stringify(x));
  try {
    cli(g, 'new', '0', '5'); const s0 = cli(g, 'fight', '0').stdout, st = get().st; ok(/\[e0\]/.test(s0) && s0.includes('e0.0 '), s0); const h = st.sides[0].hand, hi = h.findIndex(c => MAT[c]), c = h[hi], e = (...a) => cli(g, 'play', ...a).stdout;
    for (const [t, op] of [['e0.b', { c, u: 0, oi: -1, s: 1 }], ['e0.0', { c, u: 0, oi: 0, s: 1 }], ['0.b', { c, u: 0, oi: -1 }], ['0.0', { c, u: 0, oi: 0 }]]) { const was = fs.readFileSync(g, 'utf8'), p = cli(g, 'try', String(hi), t).stdout; ok(p.startsWith('[预览]') && p.includes('目标为' + (op.s ? '敌方' : st.sides[0].mons[0].name)), p); eq(fs.readFileSync(g, 'utf8'), was, '预览不改存档');
      // 真打，和规则直接执行的一样；换成 scene 执行也一样
      const q = L.clone(st), out = e(String(hi), t); S.act(q, op); eq(get().st, json(q), t); eq(get().ops.at(-1), op); eq(out.replace(/>> .*\n/, ''), p.replace('[预览]\n', '').replace('第 1 回合', `== 第 1 波　${get().final.foe.name} ==\n第 1 回合`), '预览和实打显示一致'); fs.writeFileSync(f('s'), JSON.stringify(S.dump(st, [op]))); const sc = cli('scene', f('s')); eq(sc.status, 0); ok(sc.stdout.includes(`> ${L.CARDS[c].n} ${t}`), sc.stdout); ok(sc.stdout.trim().endsWith(out.slice(out.indexOf('第 1 回合')).trim()), 'scene 的结果和实打一致'); cli(g, 'dump', f('d')); eq(S.load(JSON.parse(fs.readFileSync(f('d'), 'utf8'))), json(q)); fs.writeFileSync(g, was); }
    for (const t of ['e0', 'e0.w', '0.w', 'e0.x', 'f0.1', 'e.1', '']) { const was = fs.readFileSync(g, 'utf8'), p = e(String(hi), t); ok(p.startsWith('不能用在这里。可用目标：') && p.includes('e0.b'), t + p); eq(fs.readFileSync(g, 'utf8'), was); }
    // 外壳牌写 w；操作牌不能投敌方
    const x = get(), foe = x.st.sides[1].mons[0]; x.st.sides[0].hand = ['armor', 'fire', 'go']; x.st.sides[0].mons[0].organs[0].bag.oil = 1; x.st.turn = 2; foe.organs = [Object.assign(L.mkOrgan('flask'), { brk: 1 }), null, Object.assign(L.mkOrgan('sword'), { off: 1 }), L.newCyst(true), Object.assign(L.mkOrgan({ base: 'node', add: ['hardy'], name: '固有能力' }), { innate: true })]; x.st.sides[1].mons.push(Object.assign(json(foe), { alive: false })); put(x); const was = fs.readFileSync(g, 'utf8');
    for (const [card, t, want] of [['1', 'e0.0', '修复保护，第 4 回合可投料。'], ['1', 'e0.1', '这里是空位。'], ['1', 'e0.2', '停用中，不能投料。'], ['1', 'e0.3', '寄生菌囊不能选。'], ['1', 'e0.4', '固有能力不能选。'], ['1', 'e1.b', '目标已倒下。'], ['1', 'e1.0', '目标已倒下。'], ['2', 'e0.0', ''], ['2', 'e0.b', ''], ['0', 'e0.0', '']]) for (const cmd of ['play', 'try']) { const p = cli(g, cmd, card, t).stdout; ok(p.startsWith('不能用在这里。' + want + '可用目标：'), t + ' ' + p); eq(fs.readFileSync(g, 'utf8'), was); }
    ok(cli(g, 'show').stdout.includes('修复保护（第 4 回合可投料，仍会受击）')); for (const t of ['e0.w', 'e0.b']) { put(x); e('0', t); eq([get().st.sides[1].mons[0].wall.armor, get().st.sides[0].mons[0].wall.armor], [3, 0], t); } put(x); e('0', '0.w'); eq(get().st.sides[0].mons[0].wall.armor, 3);
    // 第一场全程投敌方，最后核对重放
    cli(g, 'new', '0', '5'); cli(g, 'fight', '0'); for (let i = 0; i < 4 && get().st; i++) { const k = get().st.sides[0].hand.findIndex(c => MAT[c]); if (k >= 0) cli(g, 'play', String(k), i % 2 ? 'e0.0' : 'e0.b'); if (get().st) cli(g, 'end'); } ok(get().ops.some(o => o.s === 1)); const re = cli('replay', g); eq(re.status, 0, re.stdout); ok(re.stdout.includes('最终状态一致'));
  } finally { fs.rmSync(dir, { recursive: true }); }
});
