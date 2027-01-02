// 会打整局的机器人。用来批量对照，看曲线和找错；难不难以人的试玩为准。
// 战斗：每一步试所有手牌和目标，推算到结束回合、敌方行动、我方下回合开始以后再打分。局外：换装、采购都用固定种子的短模拟比较。
// 机器人自己的随机种子固定，不读局面以外的东西，同种子整局可复现。不偷看抽牌堆：抽到的牌只按张数估值
const L = require('./logic.js'), R = require('./run.js');
// 等级 0 随手打：只看打完这张牌的即时估值，局外不做带牌试打；1 普通；2 熟练。
// plies 推算几个回合；wide 便宜打分后留几个细看；keep 培育室每步留几个方案带牌细看；seeds 每个方案打几场；buys 一波最多花几次魔素；rolls 一波最多刷新几次；
// tidy 一次整理最多改几处；weak 只考虑换掉最弱的几个器官位
const LEVEL = { 0: { now: true }, 1: { plies: 1, wide: 5, keep: 2, seeds: 1, buys: 4, rolls: 0, tidy: 3, weak: 3 }, 2: { plies: 2, wide: 12, keep: 3, seeds: 2, buys: 6, rolls: 1, tidy: 4, weak: 6 } };
const SIM = { plies: 1, wide: 1, max: 7 };      // 试打时用的简化打法：手牌从左到右每张只看一次
const CAP = 30;      // 一回合最多出几张，防无限循环
// ---------- 战斗 ----------
// 只复制会变的部分，字段写全、顺序固定：推演要复制几百万次，形状统一才快
const cb = b => ({ fire: b.fire, oil: b.oil, hit: b.hit, ember: b.ember, boom: b.boom, frost: b.frost, water: b.water, ice: b.ice, pos: b.pos, neg: b.neg, spore: b.spore, food: b.food, exc: b.exc });
const co = o => o && ({ base: o.base, out: o.out, add: o.add, k: o.k, cap: o.cap, name: o.name, n: o.n, cost: o.cost, lines: o.lines, own: o.own, txt: o.txt, bag: cb(o.bag), off: o.off, was: o.was, pin: o.pin, temp: o.temp, para: o.para, innate: o.innate });
const cm = m => { const w = m.wall, b = m.body; return { name: m.name, id: m.id, alive: m.alive, maxLife: m.maxLife, lost: m.lost, molted: m.molted, fed: m.fed, wall: { armor: w.armor, grease: w.grease, thorn: w.thorn, film: w.film, ice: w.ice, held: cb(w.held) },
  body: { fire: b.fire, oil: b.oil, hit: b.hit, ember: b.ember, boom: b.boom, frost: b.frost, water: b.water, ice: b.ice, pos: b.pos, neg: b.neg, spore: b.spore, food: b.food, exc: b.exc, life: b.life, armor: b.armor, mines: b.mines.length ? b.mines.map(x => ({ t: x.t, load: x.load, skip: x.skip })) : [] }, organs: m.organs.map(co) }; };
const cs = S => ({ mons: S.mons.map(cm), free: S.free, maxPlays: S.maxPlays, deck: S.deck.slice(), hand: S.hand.slice(), discard: S.discard.slice(), plays: S.plays, flow: S.flow, moves: S.moves && S.moves.slice() });
const copy = st => ({ seed: st.seed, turn: st.turn, over: st.over, cut: st.cut, ai: st.ai, wave: st.wave, sides: [cs(st.sides[0]), cs(st.sides[1])] });
const N = () => L.newCtx(false);
function side(st, s) {
  let v = 0; const near = o => { const k = L.stock(o); return k * (.25 + .35 * Math.min(1, k / o.cap)); };
  for (const m of st.sides[s].mons) {
    if (!m.alive) continue; const b = m.body, w = m.wall; v += 8 + b.life + Math.min(b.life, 10) * .4 + w.armor * .5 + w.grease * .2 + w.film * .5 + w.thorn * .5 - w.ice * .3 - b.ember * 1.3 - b.oil * .4 - b.spore * .6 + b.food * .5 + b.exc * .3;
    for (const x of b.mines) for (const t in x.load) v -= x.load[t] * .8;
    for (const o of m.organs) { if (!o || o.innate) continue; if (o.temp) v += o.para ? -5 : 1.5;
      if (o.cap) { const k = near(o); v += L.frozen(o) ? k * .4 - 1 : o.off ? k * .5 - 1 : k; } else if (o.off) v -= .5; v += Math.min(2, o.bag.pos + o.bag.neg) * .3; }
  }
  return v;
}
const value = st => st.over ? (st.over === 'win' ? 1000 - st.turn : -1000 + st.turn) : side(st, 0) - side(st, 1);
// 不再出牌，推算 n 个回合以后的价值
function ahead(c, n) {
  for (let k = 0; k < n && !c.over; k++) { L.endTurn(c, N(), 0); if (!c.over) L.aiTurn(c, N(), 1, 0); if (!c.over) { c.turn++; L.startTurn(c, N(), 0); } } return value(c);
}
const ONE = { quake: 1, chill: 1, ripen: 1, flow: 1 };      // 选哪只魔物都一样的牌
function options(st, only) {
  const S = st.sides[0], view = { sides: [Object.assign({}, S, { hand: [] }), st.sides[1]] }, out = [];
  for (const c of only ? [only] : new Set(S.hand)) { let t = L.targets(view, 0, c); if (ONE[c]) t = t.slice(0, 1);
    for (const [u, oi] of t) { if (c === 'move') L.ALL.forEach(tag => { if (S.mons[u].organs[oi].bag[tag] > 0) out.push({ c, u, oi, tag }); }); else out.push({ c, u, oi }); } }
  return out;
}
const DRAW = 1.5;
// 等级 0：打完这张牌马上更好就打，不推算回合结束和敌方行动
function snatch(st, os) {
  let best = null, bv = value(st) + .05; const S = st.sides[0], n = S.hand.length; for (const o of os) { const c = copy(st); L.play(c, N(), 0, S.hand.indexOf(o.c), o.u, o.oi, o.tag); const v = value(c) + (c.sides[0].hand.length - n + 1) * DRAW; if (v > bv) { bv = v; best = o; } } return best;
}
// 选下一张牌；没有值得打的返回 null。memo 记住上次算好的基准；only 只看这一种牌
function pick(st, lv, memo, only) {
  const os = options(st, only); if (!os.length) return null; if (lv.now) return snatch(st, os); const S = st.sides[0], n = S.hand.length, base = memo && memo.v !== undefined ? memo.v : ahead(copy(st), lv.plies), a = [];
  for (const o of os) { const c = copy(st); L.play(c, N(), 0, S.hand.indexOf(o.c), o.u, o.oi, o.tag); if (c.over === 'win') return o; const got = (c.sides[0].hand.length - n + 1) * DRAW; a.push({ o, c, got, v: value(c) + got }); }
  a.sort((x, y) => y.v - x.v); let best = null, bv = base + .15;
  for (const x of a.slice(0, lv.wide)) { const v = ahead(x.c, lv.plies) + x.got; if (v > bv) { bv = v; best = x.o; if (memo) memo.v = v - x.got; } } return best;
}
// ---------- 试打 ----------
// 开战局面。器官现成的拷一份，比每次重新组装快
const made = new Map(), organ = x => { if (!x) return null; const k = x.base + '|' + (x.out || '') + '|' + (x.add || []) + '|' + (x.name || '') + '|' + (x.q || 0); let o = made.get(k); if (!o) made.set(k, o = L.mkOrgan(x)); return co(o); };
const body = (x, u) => { const m = u.mon === undefined ? u : L.MONS[u.mon], add = u.mon === undefined ? u.innate : m.add; x.organs = u.organs.map(organ); if (add && add.length) { const o = organ({ base: 'node', out: null, add, name: '固有能力' }); o.innate = true; x.organs.push(o); } };
const arena = (r, foe, seed, deck) => { const bare = a => a.map(u => ({ name: '', life: u.life, organs: [], innate: [] })), st = copy(L.newGame(seed, [{ units: bare(r.units), deck }, { units: bare(foe.units), deck: [], plays: 0 }])); st.sides[0].mons.forEach((m, i) => body(m, r.units[i])); st.sides[1].mons.forEach((m, i) => body(m, foe.units[i])); return st; };
const frac = (st, s) => { let a = 0, b = 0; for (const m of st.sides[s].mons) { a += Math.max(0, m.body.life); b += m.maxLife; } return a / b; };
// 打一场，分数：赢 1 到 2，输 -1 以下，按剩余生命和回合数细分。cards 为 false 时不出牌，很快
function trial(r, foe, seed, cards) {
  const st = arena(r, foe, seed, cards ? r.deck : []), turns = cards ? 8 : 6; L.startTurn(st, N(), 0);
  while (!st.over && st.turn <= turns) {
    if (cards) for (let k = 0, i = 0, memo = {}, H = st.sides[0].hand; k < SIM.max && i < H.length && !st.over;) { const o = pick(st, SIM, memo, H[i]); if (!o) { i++; continue; } k++; L.play(st, N(), 0, st.sides[0].hand.indexOf(o.c), o.u, o.oi, o.tag); }
    if (!st.over) L.endTurn(st, N(), 0); if (!st.over) L.aiTurn(st, N(), 1, 0); if (!st.over) { st.turn++; L.startTurn(st, N(), 0); }
  }
  const a = frac(st, 0), b = frac(st, 1); return st.over === 'win' ? 1 + a - .02 * st.turn : st.over === 'lose' ? -1 - b + .02 * st.turn : a - b;
}
const SEEDS = [11, 23, 37, 51, 68, 97];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// foes：[[队伍, 权重]]
// 不出牌的结果只看双方阵容，记下来免得重算
let memo = new Map(), foeId = new WeakMap(), foeN = 0;
const quick = (r, foes) => { const k = r.units.map(u => u.mon + ',' + u.life + ',' + u.organs.map(tag).join('/')).join(';'); if (memo.size > 2e4) memo = new Map();
  return foes.reduce((a, [f, w]) => { if (!foeId.has(f)) foeId.set(f, foeN++); const q = foeId.get(f) + ':' + k; let v = memo.get(q); if (v === undefined) memo.set(q, v = trial(r, f, 1, false)); return a + w * v; }, 0); };
const careful = (r, foes, n) => foes.reduce((a, [f, w]) => a + w * mean(SEEDS.slice(0, n).map(s => trial(r, f, s, true))), 0);
// 备战时按对手生命 1.5 倍试打：眼前打得轻松时，也分得出哪个方案更强
const hard = new WeakMap(), tougher = f => { let h = hard.get(f); if (!h) hard.set(f, h = Object.assign({}, f, { units: f.units.map(u => Object.assign({}, u, { life: Math.round(u.life * 1.5) })) })); return h; };
// 只够培育室操作用的一份局面
const lite = r => ({ phase: r.phase, wave: r.wave, units: r.units.map(u => Object.assign({}, u, { organs: u.organs.map(o => o && Object.assign({}, o)) })), deck: r.deck.slice(), bag: r.bag.map(o => Object.assign({}, o)), seals: r.seals.slice(), shop: r.shop && Object.assign({}, r.shop, { organs: r.shop.organs.slice(), seals: r.shop.seals.slice(), cards: r.shop.cards.slice() }), gold: r.gold, cut: r.cut, lifeBuys: r.lifeBuys, stat: {} });
const does = (r, ops) => { const c = lite(r); return ops.every(([k, ...a]) => R.A[k](c, ...a)) ? c : null; };
const spotsOf = r => r.units.flatMap((u, i) => u.organs.map((o, k) => [i, k, o]));
const tag = o => o ? [o.base, o.out || '', o.add || [], o.q || 0].join() : '', sameOrg = (a, b) => tag(a) === tag(b);
// 免费的改动：仓库换装、换位、刻印、前后排
function freeMoves(r, level, weak) {
  const out = [], sp = spotsOf(r), seen = new Set(), low = (u, i) => weak.some(x => x[0] === u && x[1] === i); r.bag.forEach((o, b) => { const k = tag(o); if (seen.has(k)) return; seen.add(k); weak.forEach(([u, i, x]) => { if (!sameOrg(o, x)) out.push([['put', { kind: 'bag', i: b }, u, i]]); }); });
  sp.forEach(([u, i, a], p) => sp.slice(p + 1).forEach(([v, j, b]) => { if (!sameOrg(a, b) && (level > 1 ? u === v || low(u, i) || low(v, j) : u === v && j - i === 1)) out.push(a ? [['mv', u, i, v, j]] : [['mv', v, j, u, i]]); }));
  for (let u = 1; u < r.units.length; u++) out.push([['fwd', u]]);
  new Set(r.seals).forEach(k => sp.forEach(([u, i, o]) => { if (o && L.sealOk(o, k) && !(o.add || []).length) out.push([['put', { kind: 'seal', i: r.seals.indexOf(k) }, u, i]]); }));
  if (level > 1) sp.forEach(([u, i, o]) => { if (o && (o.add || []).length) { out.push([['unseal', u, i]]); sp.forEach(([v, j, x]) => { if (x && x !== o && L.sealOk(x, o.add[0])) out.push([['mvSeal', u, i, v, j]]); }); } });
  return out;
}
// 花魔素的改动。prior 是模拟看不出的长远价值
function buyMoves(r, use, weak) {
  const out = [], sp = spotsOf(r), add = (ops, cost, prior) => { if (cost <= r.gold) out.push({ ops, cost, prior: prior || 0 }); };
  const least = r.units.map(u => u.organs.length), rare = o => L.organCost(o.base) > L.PRICE.organ[0] ? .04 : 0;
  r.units.forEach((u, i) => { const n = u.organs.length; if (n >= L.COST.maxSlots) return; const c = L.slotCost(n), pr = .12 - .03 * (least[i] - Math.min(...least)); r.bag.forEach((o, b) => add([['slot', i], ['put', { kind: 'bag', i: b }, i, n]], c, pr)); if (r.shop) r.shop.organs.forEach((x, k) => add([['slot', i], ['put', { kind: 'buy', i: k }, i, n]], c + x.cost, pr + rare(x.o))); });
  if (r.shop) {
    r.shop.organs.forEach((x, k) => weak.forEach(([u, i, o]) => { if (!sameOrg(x.o, o)) add([['put', { kind: 'buy', i: k }, u, i]], x.cost, rare(x.o)); }));
    r.shop.seals.forEach((x, k) => sp.forEach(([u, i, o]) => { if (o && !(o.add || []).length && L.sealOk(o, x.k)) add([['put', { kind: 'buyseal', i: k }, u, i]], x.cost, .03); }));
    r.shop.cards.forEach((x, k) => add([['card', k]], x.cost));
  }
  // 删牌看实际用得上的次数
  new Set(r.deck).forEach(c => { const q = use[c] || { seen: 0, played: 0 }, idle = q.seen >= 4 ? 1 - q.played / q.seen : .3; add([['cut', c]], R.cutCost(r), .1 * (idle - .45)); });
  r.units.forEach((u, i) => add([['life', i]], R.lifeCost(r)));
  return out;
}
// ---------- 整局 ----------
// act(操作) 由外面执行并记录；G 是 scene.js 的整局
function makeBot(level, limit) {
  const lv = LEVEL[level === undefined ? 1 : level], cap = limit === undefined ? CAP : limit, use = {}; let bought = -1, buys = 0, rolls = 0, hits = 0;
  const note = (c, k) => { const q = use[c] = use[c] || { seen: 0, played: 0 }; q[k]++; };
  function battle(G, act) {
    while (G.st) { const st = G.st; st.sides[0].hand.forEach(c => note(c, 'seen')); let k = 0;
      for (; k < cap && G.st; k++) { const o = pick(st, lv), had = st.sides[0].hand.length; if (!o) break; act(o); note(o.c, 'played'); if (G.st) st.sides[0].hand.slice(had - 1).forEach(c => note(c, 'seen')); }
      if (G.st) { if (cap && k >= cap) hits++; act({ end: 1 }); } }
  }
  // 从一组方案里挑：先不出牌快速打分，留下几个带牌细看。返回 { x, gain }
  function choose(r, list, foes, base) {
    const q0 = quick(r, foes), a = []; for (const x of list) { const c = does(r, x.ops); if (!c || !R.ready(c)) continue; a.push({ x, c, v: quick(c, foes) - q0 + (x.prior || 0) }); }
    const p = a.filter(y => y.x.card), rest = a.filter(y => !y.x.card).sort((m, n) => n.v - m.v).slice(0, lv.keep); let best = null;
    for (const y of rest.concat(p)) { const gain = careful(y.c, foes, lv.seeds) - base + (y.x.prior || 0), rate = gain - .012 * (y.x.cost || 0); if (!best || rate > best.rate) best = { x: y.x, gain, rate, c: y.c }; } return best;
  }
  // 最弱的几个器官位：空位在前，其余按拿掉以后变差多少排
  const weakest = (r, foes) => { const q = quick(r, foes); return spotsOf(r).map(x => { if (!x[2]) return [x, -9]; const c = lite(r); c.units[x[0]].organs[x[1]] = null; return [x, q - quick(c, foes)]; }).sort((a, b) => a[1] - b[1]).slice(0, lv.weak).map(x => x[0]); };
  // 换装和采购拿来比较的对手：普通只看下一支精英或勇者，熟练连眼前的对手和勇者一起看
  const weigh = r => { if (level < 2) return [[tougher(r.elite), 1]]; const a = [[tougher(r.offer[r.offer.length - 1]), .6]]; if (r.elite.wave !== r.wave) a.push([tougher(r.elite), .4]); else if (r.wave !== 15) a.push([tougher(r.boss), .4]); return a; };
  function tidy(r, act, foes, times) {
    for (let k = 0, base = careful(r, foes, lv.seeds); k < times; k++) { const b = choose(r, freeMoves(r, level, weakest(r, foes)).map(ops => ({ ops })), foes, base); if (!b || b.gain < .02) return; b.x.ops.forEach(act); base += b.gain; }
  }
  function tend(G, act) {
    const r = G.r; if (bought !== r.wave) { bought = r.wave; buys = rolls = 0; } const foes = weigh(r); if (level > 1) tidy(r, act, foes, lv.tidy); let base = null;
    while (buys < lv.buys) {
      if (base === null) base = careful(r, foes, lv.seeds); const list = buyMoves(r, use, weakest(r, foes)).map(x => Object.assign(x, { card: x.ops[0][0] === 'cut' ? 0 : x.ops[0][0] === 'card' })), b = list.length ? choose(r, list, foes, base) : null;
      if (b && b.rate > .005) { b.x.ops.forEach(act); base += b.gain - (b.x.prior || 0); buys++; continue; }
      if (rolls < lv.rolls && r.gold >= R.rollCost(r) + 8) { act(['reroll']); rolls++; continue; }
      break;
    }
    // 买不起但最想要的一件稀有以上器官，锁到下次
    if (level > 1 && !r.shop.organs.concat(r.shop.seals, r.shop.cards).some(x => x.lock)) { const mr = L.mainRoute(r), i = r.shop.organs.findIndex(x => x.cost > r.gold && L.routeOf(L.CAT.find(c => c.base === x.o.base)) === mr); if (i >= 0) act(['lock', 'organs', i]); }
    // 仓库多出来的卖掉：先卖重复和普通的
    while (r.bag.length > 7) { const s = r.bag.map((o, i) => [L.organCost(o.base) - 3 * r.bag.slice(0, i).some(x => x.base === o.base), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]; act(['sell', s[1]]); }
    // 选对手：先看会不会赢，再看收益。首次危险释放越早越谨慎
    const est = r.offer.map((f, i) => { const a = SEEDS.slice(0, lv.seeds + 1).map(s => trial(r, f, s, true)), o = L.omen(f, 3).reduce((n, x) => n + (x.load.hit || 0) + (x.load.fire || 0) + (x.load.boom || 0), 0);
      return { i, v: mean(a) + Math.min(0, Math.min(...a)) * .5 - .01 * o + (Math.min(...a) > 1.25 ? (f.rank === 'vet' ? .35 : 0) + (f.gift ? .25 : 0) : 0) }; }).sort((a, b) => b.v - a.v)[0];
    tidy(r, act, [[r.offer[est.i], 1]], lv.tidy); act(['fight', est.i]);
  }
  function drop(G, act) {
    const r = G.r, d = r.drop, next = r.elite.wave === r.wave ? r.boss : r.elite, foes = level < 2 || next.wave === 15 ? [[tougher(next), 1]] : [[tougher(next), .6], [tougher(r.boss), .4]], mr = L.mainRoute(r), base = quick(r, foes), weak = weakest(r, foes);
    if (r.wave < 15) {
      const os = d.organ.map((o, i) => { const c = lite(r); c.bag.push({ base: o.base, out: o.out, add: [], name: o.name }); const b = c.bag.length - 1, best = Math.max(...weak.map(([u, k]) => { const e = does(c, [['put', { kind: 'bag', i: b }, u, k]]); return e && R.ready(e) ? quick(e, foes) - base : -9; })); return [i, best + .04 * o.rar + (L.routeOf(L.CAT.find(x => x.base === o.base)) === mr ? .05 : 0)]; }).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
      os.slice(0, d.max.organ).forEach(([i, v]) => { if (v > -.05 || r.bag.length < 3) act(['take', 'organ', i]); });
      const c0 = careful(r, foes, lv.seeds), cs = d.card.map((k, i) => { const c = lite(r); c.deck.push(k); return [i, careful(c, foes, lv.seeds) - c0 + (L.CARD_ROUTE[k] === mr ? .03 : 0)]; }).sort((a, b) => b[1] - a[1])[0]; if (cs[1] > .04) act(['take', 'card', cs[0]]);
      if (d.seal.length) { const ss = d.seal.map((k, i) => { const c = lite(r); c.seals.push(k); const q = c.seals.length - 1; return [i, Math.max(-9, ...spotsOf(c).map(([u, j]) => { const e = does(c, [['put', { kind: 'seal', i: q }, u, j]]); return e ? quick(e, foes) - base : -9; }))]; }).sort((a, b) => b[1] - a[1])[0]; act(['take', 'seal', ss[0]]); }
    }
    act(['done']);
  }
  // 招募：试打最好的那只，没有的路线加分
  function recruit(G, act) {
    const r = G.r, foes = [[tougher(r.elite), .6], [tougher(r.boss), .4]], have = new Set(r.units.map(u => L.MONS[u.mon].route)), a = L.MONS.map((m, i) => i).filter(i => R.canRecruit(r, i)).map(i => { const c = L.clone(r); R.A.recruit(c, i); return [i, quick(c, foes), have.has(L.MONS[i].route) ? 0 : .05]; }).sort((x, y) => y[1] + y[2] - x[1] - x[2]).slice(0, lv.keep);
    const b = a.map(([i, , p]) => { const c = L.clone(r); R.A.recruit(c, i); return [i, careful(c, foes, lv.seeds) + p]; }).sort((x, y) => y[1] - x[1])[0]; act(['recruit', b[0]]);
  }
  // 等级 0 的局外：有空位就装，稀有的优先；剩下的魔素随便买。换装只用不出牌的推演比较一次
  let dice = 0; const roll = n => { dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0; return Math.floor(dice / 4294967296 * n); }, rank = o => L.organCost(o.base), top = (a, f) => a.reduce((b, x, i) => b < 0 || f(x) > f(a[b]) ? i : b, -1);
  const lazy = {
    tend(G, act) {
      const r = G.r, foe = r.offer[0], room = () => spotsOf(r).find(x => !x[2]);
      const fill = () => { for (let x; r.bag.length && (x = room());) act(['put', { kind: 'bag', i: top(r.bag, rank) }, x[0], x[1]]); };
      fill();
      if (r.bag.length) { const b = top(r.bag, rank), x = spotsOf(r).sort((a, c) => rank(a[2]) - rank(c[2]))[0], op = ['put', { kind: 'bag', i: b }, x[0], x[1]], c = does(r, [op]); if (c && quick(c, [[foe, 1]]) > quick(r, [[foe, 1]])) act(op); }
      for (let k = 0; k < 6; k++) {
        const s = r.shop, u = top(r.units, x => -x.organs.length), a = []; if (r.units[u].organs.length < L.COST.maxSlots && r.gold >= L.slotCost(r.units[u].organs.length)) { act(['slot', u]); fill(); }
        s.organs.forEach((x, i) => { if (x.cost <= r.gold) { a.push(['buy', i]); if (room()) a.push(['buy', i], ['buy', i]); } }); s.seals.forEach((x, i) => { if (x.cost <= r.gold) a.push(['buyseal', i]); }); s.cards.forEach((x, i) => { if (x.cost <= r.gold) a.push(['card', i]); }); r.units.forEach((x, i) => { if (R.lifeCost(r) <= r.gold) a.push(['life', i]); });
        if (!a.length) break; act(a[roll(a.length)]); fill();
      }
      for (let i = r.seals.length - 1; i >= 0; i--) { const x = spotsOf(r).find(x => x[2] && !(x[2].add || []).length && L.sealOk(x[2], r.seals[i])); if (x) act(['put', { kind: 'seal', i }, x[0], x[1]]); }
      while (r.bag.length > 7) act(['sell', top(r.bag, o => -rank(o))]);
      // 每场开始时生命都是满的，用上一场剩余的平均生命衡量状态
      const last = G.hist[G.hist.length - 1], vet = r.offer.findIndex(f => f.rank === 'vet'); act(['fight', vet >= 0 ? (last && last.left > 70 ? vet : 1 - vet) : roll(r.offer.length)]);
    },
    drop(G, act) { const d = G.r.drop; d.organ.map((o, i) => [o.rar, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, d.max.organ).forEach(x => act(['take', 'organ', x[1]])); if (roll(2)) act(['take', 'card', roll(d.card.length)]); if (d.seal.length) act(['take', 'seal', roll(d.seal.length)]); act(['done']); },
    recruit(G, act) { const a = L.MONS.map((m, i) => i).filter(i => R.canRecruit(G.r, i)); act(['recruit', a[roll(a.length)]]); },
  };
  // 打到通关或倒下。last 打到第几波为止
  function run(G, apply, last) {
    const act = op => { if (!apply(G, op)) throw new Error('机器人的操作做不成：' + JSON.stringify(op) + '，第 ' + G.r.wave + ' 波'); };
    dice = G.r.seed0; const step = lv.now ? lazy : { tend, drop, recruit };
    while (G.r.phase !== 'over' && G.r.wave <= (last || 15)) { if (G.st) battle(G, act); else step[G.r.phase](G, act); if (G.r.clear && (last || 15) <= 15) break; } return { hits, use };
  }
  return { run, battle, pick: st => pick(st, lv) };
}
module.exports = { makeBot, pick, trial, LEVEL, CAP };
