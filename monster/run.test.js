// 整局流程测试：node --test monster/run.test.js
const test = require('node:test'), eq = require('node:assert').deepStrictEqual, ok = require('node:assert').ok, fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const L = require('./logic.js'), R = require('./run.js'), S = require('./scene.js'), B = require('./bot.js'), A = R.A;
const json = x => JSON.parse(JSON.stringify(x)), run = (seed, more) => R.newRun(Object.assign({ mon: 0, seed }, more));
// 直接判胜，走完整的结算
const win = (r, i) => { const st = R.fight(r, i === undefined ? r.offer.length - 1 : i); ok(st, '能开战'); st.over = 'win'; R.won(r, st); };
const settle = r => { if (r.phase === 'drop') ok(A.done(r)); if (r.phase === 'recruit') ok(A.recruit(r, L.MONS.findIndex((m, i) => R.canRecruit(r, i)))); };
const until = (r, w, each) => { while (r.wave < w) { if (each) each(r); win(r); settle(r); } return r; };
// 会调的数都从规则里读，调数时测试不用改
const { VET, GIFT, STOCK } = R, JOIN = Object.keys(R.RECRUIT).map(Number), P = L.PRICE, C = L.COST, sum = a => a.reduce((x, y) => x + y, 0), steps = (a, n) => Array.from({ length: n }, (x, i) => a + i), elite1 = R.nextElite(1);

test('每波对手的人数、等级和精锐奖励', () => {
  for (let seed = 1; seed <= 30; seed++) { const r = run(seed); for (let w = 1; w <= 15; w++) {
    const o = r.offer, at = `种子 ${seed} 第 ${w} 波`; o.forEach(f => { ok(L.WAVES[w].size.includes(f.units.length), at + ' 人数 ' + f.units.length); eq(f.wave, w); });
    if (L.isElite(w)) eq(o.map(f => f.rank), [w === 15 ? 'hero' : 'elite'], at); else { eq(o.map(f => f.rank), ['normal', VET.includes(w) ? 'vet' : 'normal'], at); ok(o[0].theme !== o[1].theme, at + ' 两队打法相同'); }
    eq(o.map(f => !!f.gift), o.map((f, i) => i === 1 && GIFT.includes(w)), at + ' 刻印奖励'); o.forEach(f => { if (f.gift) ok(L.SEALS.includes(f.gift)); });
    if (w < 15) { win(r); settle(r); } } eq(r.units.length, 3); }
});
test('战利品的数量和多选', () => {
  const r = run(3), want = (o, c, s, m) => { eq([r.drop.organ.length, r.drop.card.length, r.drop.seal.length, r.drop.max.organ], [o, c, s, m]); eq(new Set(r.drop.organ.map(x => x.name)).size, o); };
  win(r, 0); want(3, 3, 0, 1); ok(A.take(r, 'organ', 0)); ok(A.take(r, 'organ', 2)); eq(r.drop.pick.organ, [2], '点满了换掉最早选的'); ok(A.take(r, 'organ', 2)); eq(r.drop.pick.organ, []); ok(!A.take(r, 'organ', 3)); ok(!A.take(r, 'seal', 0)); settle(r);
  until(r, VET[0]); win(r, 1); want(4, 3, 0, 2); settle(r); until(r, R.nextElite(r.wave)); const n = r.bag.length, d = r.deck.length, s = r.seals.length; win(r); want(5, 3, 3, 2);
  for (const i of [0, 1]) A.take(r, 'organ', i); A.take(r, 'card', 1); A.take(r, 'seal', 2); const k = r.drop.seal[2], c = r.drop.card[1]; settle(r); eq([r.bag.length, r.deck.length, r.seals.length], [n + 2, d + 1, s + 1]); eq([r.seals.at(-1), r.deck.at(-1)], [k, c]);
});
test('写明的刻印打赢就得到，只在选那队时', () => { for (const i of [0, 1]) { const r = until(run(5), GIFT[0]), g = r.offer[1].gift, n = r.seals.length; win(r, i); eq(r.seals.slice(n), i ? [g] : []); } });
test('招募的波次，不加牌，不能重复', () => {
  const r = run(4), at = []; while (r.wave < 15) { const w = r.wave, deck = r.deck.slice(); win(r); A.done(r); if (r.phase === 'recruit') { at.push(w); ok(!A.recruit(r, 0), '不能重复'); ok(!R.fight(r, 0), '招募完才能开战'); settle(r); } eq(r.deck, deck); eq(r.phase, 'tend'); } eq(at, JOIN); eq(r.units.length, 3);
  const q = run(4); ok(!R.monOpen(q, 2)); q.best = 5; ok(R.monOpen(q, 2));
});
test('商店换货的波次、货架和锁定', () => {
  const r = run(6), at = [1], full = s => { eq([s.organs.filter(x => x.rar === 0).length, s.organs.filter(x => x.rar > 0).length, s.seals.length, s.cards.length], [3, 2, 2, 3]); eq(s.seals.filter(x => L.SEAL_ROUTE[x.k]).length, 1); }; full(r.shop);
  while (r.wave < 15) { const old = JSON.stringify(r.shop); win(r); settle(r); if (JSON.stringify(r.shop) !== old) at.push(r.wave); full(r.shop); } eq(at, STOCK);
  const q = run(7); ok(A.lock(q, 'organs', 4)); ok(A.lock(q, 'seals', 1)); eq(['organs', 'seals', 'cards'].flatMap(k => q.shop[k]).filter(x => x.lock).length, 1, '只能锁 1 项'); const k = q.shop.seals[1].k; q.gold = 9; ok(A.reroll(q)); ok(q.shop.seals.some(x => x.k === k && x.lock)); full(q.shop);
  until(q, STOCK[1]); ok(q.shop.seals.some(x => x.k === k && x.lock), '换货时保留'); ok(A.lock(q, 'seals', q.shop.seals.findIndex(x => x.lock))); ok(!JSON.stringify(q.shop).includes('lock'), '再点一次取消'); ok(!A.lock(q, 'cards', 9));
});
test('刷新价递增，换货时重置', () => { const r = run(8), c = C.reroll; r.gold = sum(steps(c, 3)); eq(R.rollCost(r), c); for (const n of [1, 2, 3]) { ok(A.reroll(r)); eq(R.rollCost(r), c + n); } eq(r.gold, 0); ok(!A.reroll(r)); until(r, STOCK[1] - 1); eq(R.rollCost(r), c + 3, '没换货时不重置'); until(r, STOCK[1]); eq(R.rollCost(r), c); });
test('收入和跳过得到的魔素', () => {
  const r = run(9), g = f => { const n = r.gold; f(); return r.gold - n; }, pay = () => { const f = r.offer[0]; eq(g(() => win(r, 0)), f.gold); }; pay(); eq(g(() => settle(r)), C.skipCard + C.skipOrgan); pay(); A.take(r, 'card', 0); eq(g(() => settle(r)), C.skipOrgan); pay(); A.take(r, 'organ', 0); eq(g(() => settle(r)), C.skipCard); until(r, elite1); pay();
  const all = low => { const q = run(9, { low }); let n = 0; while (q.wave < 15) { const g = q.gold; win(q); ok(q.gold > g); n += q.gold - g; settle(q); } return n; }; ok(all(true) < all(false));
});
test('免费的操作不花魔素', () => {
  const r = until(run(10), JOIN[1] + 1), free = (n, f) => { const g = r.gold; ok(f(), n); eq(r.gold, g, n); }; r.bag = [{ base: 'spike', out: 'foe', add: [], name: '骨刺' }]; r.seals = ['mine', 'pierce']; const organ = r.units[0].organs[0].base;
  free('安装', () => A.put(r, { kind: 'bag', i: 0 }, 0, 0)); eq([r.units[0].organs[0].base, r.bag[0].base], ['spike', organ]); free('刻印', () => A.put(r, { kind: 'seal', i: 1 }, 0, 0)); free('换刻印', () => A.put(r, { kind: 'seal', i: 0 }, 0, 0)); eq([r.units[0].organs[0].add, r.seals], [['mine'], ['pierce']]);
  free('移刻印', () => A.mvSeal(r, 0, 0, 0, 1)); free('取下刻印', () => A.unseal(r, 0, 1)); eq(r.seals, ['pierce', 'mine']); free('换位', () => A.mv(r, 0, 0, 1, 0)); eq(r.units[1].organs[0].base, 'spike'); free('卸下', () => A.rm(r, 1, 0)); free('前移', () => A.fwd(r, 1)); free('排位', () => A.order(r, r.units.map(u => u.id).reverse())); free('锁定', () => A.lock(r, 'cards', 0));
  const s = JSON.stringify(r); ok(!A.rm(r, 1, 9) && !A.mv(r, 0, 0, 9, 0) && !A.fwd(r, 0) && !A.order(r, ['m1']) && !A.put(r, { kind: 'bag', i: 99 }, 0, 0) && !A.sell(r, 99)); eq(JSON.stringify(r), s, '做不成时局面不变');
});
test('价格表，最多 5 格', () => {
  const r = run(11), cost = f => { const g = r.gold; ok(f()); return g - r.gold; }; r.gold = 500; r.shop.organs.forEach(x => eq(x.cost, P.organ[x.rar])); r.shop.seals.forEach(x => eq(x.cost, P.seal[L.SEAL_ROUTE[x.k] ? 1 : 0])); r.shop.cards.forEach(x => eq(x.cost, P.card[L.CARD_RANK[x.k] - 1]));
  eq([0, 0, 0].map(() => cost(() => A.life(r, 0))), steps(C.life, 3)); eq(r.units[0].life, L.MONS[0].life + 3 * C.lifeN); eq([0, 0].map(() => cost(() => A.slot(r, 0))), P.slot); ok(!A.slot(r, 0)); eq([r.units[0].organs.length, C.maxSlots], [5, 5]);
  eq([0, 0, 0].map(() => cost(() => A.cut(r, r.deck[0]))), steps(C.cut, 3)); let x = r.shop.organs[4].cost; eq(cost(() => A.buy(r, 4)), x); x = r.shop.seals[0].cost; eq(cost(() => A.buyseal(r, 0)), x); x = r.shop.cards[0].cost; eq(cost(() => A.card(r, 0)), x); x = r.shop.organs[0].cost; eq(cost(() => A.put(r, { kind: 'buy', i: 0 }, 0, 4)), x);
  win(r); eq(cost(() => A.redrop(r)), C.redrop); eq(cost(() => A.redrop(r)), C.redrop); r.gold = C.redrop - 1; const s = JSON.stringify(r); ok(!A.redrop(r)); eq(JSON.stringify(r), s);
  const q = run(11); ok(!A.life(q, 0) && !A.slot(q, 0) && !A.cut(q, 'go') && !A.buy(q, 0), '魔素不足'); q.bag.push({ base: 'spike', out: 'foe', add: ['mine'], name: '骨刺' }); ok(A.sell(q, 0)); eq([q.gold, q.seals], [Math.max(1, Math.floor(L.organCost('spike') / 2)), ['mine']]);
});
test('牌组删到 0 张，能开战和结束回合', () => {
  const r = run(12), n = r.deck.length; r.gold = 999; while (r.deck.length) ok(A.cut(r, r.deck[0])); eq(r.cut, n); eq(r.gold, 999 - sum(steps(C.cut, n))); const G = { opt: {}, r, st: null, ops: [], hist: [] }; ok(S.apply(G, ['fight', 0])); eq(G.st.sides[0].hand, []); for (let i = 0; i < 40 && G.st; i++) ok(S.apply(G, { end: 1 })); ok(!G.st, '能打完');
});
test('没有器官的魔物不能开战', () => { const r = run(13); while (r.units[0].organs.some(Boolean)) A.rm(r, 0, r.units[0].organs.findIndex(Boolean)); eq(R.fight(r, 0), null); });
test('精英和勇者的预告与实际一致', () => { for (let seed = 1; seed < 9; seed++) { const r = run(seed), boss = json(r.boss); let pre = json(r.elite); until(r, 15, r => { if (L.isElite(r.wave)) eq(json(r.offer[0]), pre, '精英'); pre = json(r.elite); eq(r.elite.wave, R.nextElite(r.wave)); }); eq(json(r.offer), [boss]); eq(json(r.boss), boss); eq(pre.wave, 15); } });
test('战前预告的释放和实战一致', () => { let n = 0; for (let seed = 1; seed < 9; seed++) until(run(seed), 15, r => r.offer.concat(r.boss).forEach(f => {
  const real = [], st = L.newGame(1, [{ units: [{ name: '靶', life: 9999, organs: [null], innate: [] }], deck: [] }, f]); for (let t = 1; t <= 8; t++) { const c = L.newCtx(false); c.onEmit = (s, u, i, load) => { if (s === 1) real.push({ turn: t, u, i, load }); }; L.aiTurn(st, c, 1, 1); st.turn++; st.sides[0].mons[0].wall.armor = 0; }
  eq(L.omen(f, 8), real); const d = S.danger(f), by = {}; real.forEach(x => by[x.turn] = (by[x.turn] || 0) + (x.load.hit || 0) + (x.load.fire || 0) + (x.load.boom || 0)); eq(d ? d.turn : null, +Object.keys(by).find(t => by[t] >= 3) || null); n++; })); ok(n > 100); });
test('旧存档', () => {
  const old = { wave: 8, gold: 10, kills: 5, best0: 7, lifeBuys: 2, cutCost: 3, plays: 4, fuse: true, units: [{ mon: 0, life: 42, organs: [{ base: 'fire', out: 'foe', add: ['pierce'], name: '火腺', lv: 2 }, null, { base: 'oil', out: 'foe', add: [], name: '油腺', lv: 1 }] }], bag: [{ base: 'spike', out: 'foe', add: ['engine'], name: '骨刺', lv: 1 }, { base: 'nosuch' }], seals: ['engine', 'pierce', 'nosuch'], deck: ['go', 'fire', 'nosuch'] };
  const r = R.migrate(json(old), { seed: 5, best: 3 }); eq(r.notice, { back: 4 * 4 + 2 * 9 + 5, lv: 4, plays: 2, fuse: true, gone: 1 }); eq(r.gold, 49); eq([r.v, r.wave, r.best, r.cut, r.lifeBuys], [R.VER, 8, 7, 2, 2]); eq(r.deck, ['go', 'fire']); eq(r.seals, ['engine', 'pierce']); eq(r.units[0].organs[0], { base: 'fire', out: 'foe', add: ['pierce'], name: '火腺' }); eq(r.bag, [{ base: 'spike', out: 'foe', add: ['engine'], name: '骨刺' }]);
  eq(r.phase, 'recruit'); settle(r); eq(r.phase, 'recruit'); settle(r); eq([r.phase, r.units.length, r.wave], ['tend', 3, 8]); ok(r.shop.organs.length === 5 && r.offer.length === 2); ok(R.fight(r, 0)); eq(R.migrate(json(old), { seed: 5, best: 3 }).offer, R.migrate(json(old), { seed: 5, best: 3 }).offer);
  eq(R.migrate(Object.assign(json(old), { wave: 2 }), { seed: 5 }).phase, 'tend', '第 3 波前不补招'); const now = run(1); eq(R.migrate(now), now); for (const x of [null, {}, { units: [] }, Object.assign(json(old), { v: R.VER + 1 })]) eq(R.migrate(x, { seed: 1 }), null);
});
const whole = (seed, mon) => { const G = S.start({ mon, seed }); B.makeBot(1).run(G, S.apply); return G; };
test('机器人整局可复现，存档往返后继续，局面快照一致', () => {
  const G = whole(21, 5), H = whole(21, 5); eq(JSON.stringify(S.record(H)), JSON.stringify(S.record(G))); ok(G.hist.length >= 1 && G.ops.length > 20);
  // 每 10 步把整局存成 JSON 再读回来，结果不变
  let Q = S.start(G.opt); G.ops.forEach((op, i) => { ok(S.apply(Q, op), JSON.stringify(op)); if (i % 10 === 0) Q = json(Q); }); eq(JSON.stringify(Q.r), JSON.stringify(G.r));
  // 第一场打到第 2 回合导出，执行剩下的操作，和原来的一样
  const P = S.start(G.opt), last = []; let snap = null; for (const op of G.ops) { const was = P.st; S.apply(P, op); if (snap) last.push(op); if (!P.st && snap) { eq(JSON.stringify(S.play(json(Object.assign(snap, { actions: last }))).st), JSON.stringify(was)); break; } if (!snap && P.st && P.st.turn === 2) snap = S.dump(P.st); } ok(last.length);
});
test('命令行：同种子输出逐字节相同，replay、scene 一致', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-')), f = n => path.join(dir, n), cli = (...a) => { const q = spawnSync(process.execPath, [path.join(__dirname, 'cli.js'), ...a], { encoding: 'utf8' }); return q; };
  try {
    const [a, b] = ['a', 'b'].map(n => cli('auto', '--seed', '22', '--low', '--log', f(n))); eq(a.status, 0, a.stderr); eq(b.stdout, a.stdout); eq(fs.readFileSync(f('b'), 'utf8'), fs.readFileSync(f('a'), 'utf8')); const re = cli('replay', f('a')); ok(re.stdout.includes('最终状态一致')); eq(re.status, 0);
    const x = JSON.parse(fs.readFileSync(f('a'), 'utf8')); x.final.gold++; fs.writeFileSync(f('c'), JSON.stringify(x)); eq(cli('replay', f('c')).status, 1, '改过的记录要查出来');
    const sc = { v: S.FORMAT, rule: R.VER, seed: 3, sides: [{ units: [{ name: '雪怪', life: 30, innate: ['hardy'], organs: ['frost', 'water', 'crack'] }], deck: ['tap', 'tap', 'chill', 'stim'] }, { units: [{ name: '斥候', life: 30, organs: ['dagger'] }] }], actions: [{ c: 'stim', u: 0, oi: 0 }, { end: 1 }, { end: 1 }] }; fs.writeFileSync(f('s'), JSON.stringify(sc));
    const s1 = cli('scene', f('s')), s2 = cli('scene', f('s'), '--steps'); eq(s1.status, 0, s1.stderr); ok(s1.stdout.includes('执行 3 步')); const end = t => t.slice(t.indexOf('== 执行')); eq(end(s1.stdout), end(s2.stdout)); sc.actions.push({ c: 'swap', u: 0, oi: -1 }); fs.writeFileSync(f('s'), JSON.stringify(sc)); eq(cli('scene', f('s')).status, 1, '做不成的操作要报出来');
    // 交互命令和导出
    const g = f('g.json'); ok(cli(g, 'new', '0', '5').stdout.includes('培育室')); ok(cli(g, 'fight', '0').stdout.includes('手牌')); const t = JSON.parse(fs.readFileSync(g, 'utf8')).st; cli(g, 'try', '0', '0.0'); eq(JSON.parse(fs.readFileSync(g, 'utf8')).st, t, '预览不改局面'); cli(g, 'dump', f('d')); eq(S.load(JSON.parse(fs.readFileSync(f('d'), 'utf8'))), t); cli(g, 'end'); ok(cli('replay', g).stdout.includes('最终状态一致'));
  } finally { fs.rmSync(dir, { recursive: true }); }
});
test('出牌上限计数，临时改数值', () => {
  const G = S.start({ mon: 10, seed: 3 }), bot = B.makeBot(1, 1), q = bot.run(G, S.apply, 1); ok(q.hits > 0); const n = {}; G.ops.forEach(op => { if (op.end) n.k = 0; else if (op.c) ok((n.k = (n.k || 0) + 1) <= 1); });
  // 改完要还原，别的测试在同一个进程里
  const keep = [L.BASE.spike.cap, L.WAVES[5].life, L.PRICE.slot.slice()]; S.tweak('spike.cap=6'); S.tweak('wave.5.life=*2'); S.tweak('price.slot=6'); eq([L.mk('spike').cap, L.WAVES[5].life, L.PRICE.slot], [6, keep[1] * 2, [6, 6]]); for (const s of ['spike.cap', 'nosuch.cap=1', 'price.x=1', 'wave.99.life=3', 'spike.cap=abc']) { let bad = false; try { S.tweak(s); } catch (e) { bad = true; } ok(bad, s); } L.BASE.spike.cap = keep[0]; L.WAVES[5].life = keep[1]; L.PRICE.slot.splice(0, 2, ...keep[2]);
});
test('随手打的机器人也能整局复现', () => { const go = () => { const G = S.start({ mon: 3, seed: 3 }); B.makeBot(0).run(G, S.apply); return JSON.stringify(S.record(G)); }, a = go(); eq(go(), a); ok(S.replay(JSON.parse(a)).same); });
test('机器人看得到装备等级', () => { const r = run(1), f = q => ({ units: [{ name: '', life: 40, innate: [], organs: [{ base: 'great', out: 'foe', add: [], name: '大剑', q }] }] }); ok(B.trial(r, f(3), 1, false) < B.trial(r, f(0), 1, false)); });
test('调试场操作：分阶段和整回合一致，注入走正常反应', () => {
  const x = { v: S.FORMAT, rule: R.VER, seed: 3, sides: [{ units: [{ name: '雪怪', life: 30, innate: [], organs: ['spike', 'node'] }], deck: ['go'] }, { units: [{ name: '斥候', life: 30, innate: [], organs: ['dagger', 'great'] }] }] }, go = a => { const q = S.play(Object.assign({}, x, { actions: a })); eq(q.error, null); return q.st; };
  eq(go([{ phase: '我方结束' }, { phase: '敌方回合' }, { phase: '我方开始' }]), go([{ end: 1 }])); const foe = a => go(a).sides[1].mons[0], put = (i, load) => ({ inject: [1, 0, i], load });
  eq(foe([put('w', { ice: 2 })]).wall.ice, 2); eq(foe([put('b', { hit: 3 })]).body.life, 27); const m = foe([put(1, { frost: 2 }), put(1, { water: 2 })]); eq([m.organs[1].bag.ice, m.body.life], [2, 28]); eq(go([{ inject: [0, 0, 'b'], load: { exc: 2 } }]).sides[0].mons[0].body.exc, 2);
  for (const a of [{ phase: '无' }, { inject: [1, 5, 'b'], load: { hit: 1 } }, { inject: [1, 0, 9], load: { hit: 1 } }, { inject: [1, 0, 'b'], load: { nosuch: 1 } }]) ok(S.play(Object.assign({}, x, { actions: [a] })).error);
  const G = S.start({ mon: 0, seed: 1 }); S.apply(G, ['fight', 0]); ok(!S.apply(G, put('b', { hit: 99 })), '整局里不能用');
});
require('./cards.test.js');      // 材料牌、兴奋、击破保护，也能单独跑
