// 整局流程（issue 368，方案 A）：选魔物 → 培育室 → 战斗 → 战利品 → 招募 → 下一波，第 15 波击败勇者通关。
// 美术版和命令行共用这一份。局面 r 是能直接存成 JSON 的对象；随机数的种子存在 r.seed 里，同种子同操作结果相同。
// r.phase：tend 培育室 / drop 战利品 / recruit 招募 / over 结束。战斗局面不存，读档后从培育室重开，同一队对手的战斗随机数不变
const L = require('./logic.js');
const VER = 2;
const RECRUIT = { 3: 1, 6: 1 };      // 打赢这几波后招募
const STOCK = [1, 4, 5, 7, 10, 13, 15];      // 第几波战前换货；15 波以后每 3 波一次
const VET = [4, 8, 12], GIFT = [8, 12];      // 第几波有精锐可选；其中哪几波的精锐多给一个写明的刻印
const TEAM = 3;
const rng = r => () => (r.seed = (Math.imul(r.seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const pick = (R, a) => a[Math.floor(R() * a.length)];
const income = (r, f) => r.low ? (3 + Math.floor(r.wave / 4)) * (f.elite ? 2 : 1) : f.gold;      // low：低收入对照组
const unit = (r, i, organs) => { const mo = L.MONS[i]; return { id: 'm' + r.uid++, mon: i, life: mo.life, organs: Array.from({ length: mo.slots }, (x, k) => organs[k] ? L.spec(L.mk(organs[k])) : null) }; };
const clean = o => ({ base: o.base, out: o.out, add: (o.add || []).filter(k => L.ADD[k]).slice(0, 1), name: o.name, ...(o.q ? { q: o.q } : {}) });
const count = (r, k, n) => r.stat[k] = (r.stat[k] || 0) + (n === undefined ? 1 : n);
const gain = (r, n) => { r.gold += n; count(r, 'gold', n); };
const pay = (r, n, what) => { if (r.gold < n) return false; r.gold -= n; count(r, 'spend'); const s = r.stat.on = r.stat.on || {}; s[what] = (s[what] || 0) + n; return true; };

// opt：mon 第几种魔物，seed 种子，asc 难度阶，best 历史最高波次（解锁用），low 低收入
function newRun(opt) {
  const r = { v: VER, phase: 'tend', wave: 1, seed: opt.seed >>> 0, seed0: opt.seed >>> 0, asc: opt.asc || 0, best: opt.best || 0, low: !!opt.low, gold: 0, kills: 0, uid: 1, units: [], deck: [], bag: [], seals: [], cut: 0, lifeBuys: 0, log: [], stat: {} };
  for (let i = 0; i < 3; i++) rng(r)();
  const route = L.ROUTES[L.MONS[opt.mon].route]; r.units.push(unit(r, opt.mon, route.organs)); r.deck = route.deck.slice(); count(r, 'organ', route.organs.length);
  r.hero = opt.hero === undefined ? Math.floor(rng(r)() * L.HEROES.length) : opt.hero; r.boss = L.genTeam(15, rng(r), { asc: r.asc, hero: r.hero }); scout(r); tend(r); return r;
}
const nextElite = w => { while (!L.isElite(w)) w++; return w; };
const scout = r => { const w = nextElite(r.wave); r.elite = w === 15 ? r.boss : L.genTeam(w, rng(r), { asc: r.asc, hero: r.hero }); };      // 下一支精英，提前公布
function offers(r) {
  const w = r.wave, R = rng(r); if (L.isElite(w)) { r.offer = [r.elite]; return; }
  const a = L.genTeam(w, R, { asc: r.asc }), vet = w > 15 ? w % 3 === 0 : VET.includes(w), b = L.genTeam(w, R, { asc: r.asc, vet, skip: [a.theme] });
  if (vet && (w > 15 || GIFT.includes(w))) b.gift = pick(R, L.SEALS); r.offer = [a, b];
}
function tend(r) { r.phase = 'tend'; if (r.wave > 15 ? r.wave % 3 === 1 : STOCK.includes(r.wave)) stock(r, true); offers(r); }
// 商店：3 件普通和 2 件稀有以上的器官，通用和路线刻印各 1，3 张牌。锁定的货留着。fresh：换货，刷新价格重置
function stock(r, fresh) {
  const R = rng(r), old = r.shop || { organs: [], seals: [], cards: [], rolls: 0 }, mr = L.mainRoute(r), keep = a => a.filter(x => x.lock);
  const s = { organs: keep(old.organs), seals: keep(old.seals), cards: keep(old.cards), rolls: fresh ? 0 : old.rolls };
  const low = x => x.rar === 0, need = (f, n) => { let g = 0; while (s.organs.filter(f).length < n && g++ < 99) { const c = L.rollCat(R, c => (f === low) === (c.rar === 0) && (g > 30 || !(s.organs.filter(f).length === 0 && f === low) || L.routeOf(c) === mr), r.wave, r.best, s.organs.map(x => x.o.name)); s.organs.push({ o: L.catSpec(c), rar: c.rar, cost: L.PRICE.organ[c.rar] }); } };
  need(low, 3); need(x => x.rar > 0, 2); s.organs.sort((a, b) => a.rar - b.rar);
  const gen = k => !L.SEAL_ROUTE[k], solo = r.units.length < 2; if (!s.seals.some(x => gen(x.k))) s.seals.unshift({ k: L.rollSeal(R, solo), cost: L.PRICE.seal[0] });
  if (!s.seals.some(x => !gen(x.k))) s.seals.push({ k: pick(R, Object.keys(L.SEAL_ROUTE).filter(k => R() < .4 || L.SEAL_ROUTE[k] === mr)) || 'thorn', cost: L.PRICE.seal[1] });
  while (s.cards.length < 3) { const c = s.cards.length ? card(R, null, s.cards.map(x => x.k)) : card(R, mr, []); s.cards.push({ k: c, cost: L.cardCost(c) }); }
  r.shop = s; count(r, 'seen', s.organs.length);
}
const card = (R, route, skip, wide) => (route && L.routeCard(R, route, skip, wide)) || pick(R, L.PRIZE_CARD.filter(c => !skip.includes(c)));
// 战利品：普通 3 选 1（对手装备相关、已装备路线相关、随机），精锐 4 选 2，精英 5 选 2；牌 3 选 1；精英另有路线刻印 3 选 1
function rollDrop(r) {
  const R = rng(r), f = r.foe, mr = L.mainRoute(r), os = [], skip = () => os.map(c => c.name), gear = [...new Set(f.gear.flatMap(g => L.GEAR_ORG[g] || []))];
  const from = { gear: c => gear.includes(c.base), route: c => L.routeOf(c) === mr, any: null }, plan = ['gear', 'route', 'any'].concat(f.elite ? ['gear', 'route'] : f.rank === 'vet' ? ['gear'] : []);
  plan.forEach(k => { let c = L.rollCat(R, from[k], r.wave, r.best, skip()); if (os.includes(c)) c = L.rollCat(R, null, r.wave, r.best, skip()); os.push(c); });
  const cs = [card(R, mr, [])]; cs.push(card(R, mr, cs, true)); cs.push(card(R, null, cs));
  r.drop = { organ: os.map(c => Object.assign(L.catSpec(c), { rar: c.rar })), card: cs, seal: f.elite ? L.rollSeals(R, mr) : [], max: { organ: f.elite || f.rank === 'vet' ? 2 : 1, card: 1, seal: f.elite ? 1 : 0 }, pick: { organ: [], card: [], seal: [] } };
  count(r, 'seen', os.length);
}
// 开战。返回战斗局面 st，交给 logic.js 打；st.ai 是对手的等级。还没开始第一回合
const ready = r => r.units.every(x => x.organs.some(Boolean));
const side = r => ({ units: r.units.map(x => ({ name: L.MONS[x.mon].n, life: x.life, organs: x.organs, innate: L.MONS[x.mon].add })), deck: r.deck });
function fight(r, i) {
  if (r.phase !== 'tend' || !r.offer[i] || !ready(r)) return null;
  r.foe = r.offer[i]; const st = L.newGame((Math.imul(r.seed ^ 0x9e3779b9, 2654435761) + i * 7919) >>> 0, [side(r), r.foe]); st.wave = r.wave; st.ai = r.foe.ai;
  st.sides[0].mons.forEach((m, k) => m.id = r.units[k].id); st.sides[1].mons.forEach((m, k) => m.id = 'F' + k); return st;
}
// 打赢：把夺来的器官记下，发魔素，出战利品
function won(r, st) {
  const f = r.foe; L.restore(st, 0); r.grab = [];
  r.units.forEach((x, u) => { const now = st.sides[0].mons[u].organs.filter(o => !o || (!o.innate && !o.temp)); x.organs = x.organs.map((old, i) => { const b = now[i]; if (!b) return old; if (!old || old.base !== b.base || (old.name || '') !== (b.name || '')) { r.grab.push([L.mk(L.spec(b)).n, old ? L.mk(old).n : null]); count(r, 'organ'); return L.spec(b); } return old; }); });
  rng(r)(); gain(r, income(r, f)); r.kills += f.units.length; r.log.push(f.name); if (r.wave === 15) r.clear = true;
  if (f.gift) { r.seals.push(f.gift); count(r, 'seal'); } r.best = Math.max(r.best, r.wave); rollDrop(r); r.phase = 'drop';
}
function lost(r) { r.phase = 'over'; }
const monOpen = (r, i) => i !== 2 || r.best >= 5;
const canRecruit = (r, i) => !!L.MONS[i] && monOpen(r, i) && !r.units.some(x => x.mon === i);
const sellV = o => Math.max(1, Math.min(L.COST.skipOrgan, Math.floor(L.organCost(o.base) / 2)));      // 不高于跳过器官的补偿
const lifeCost = r => L.COST.life + r.lifeBuys, cutCost = r => L.COST.cut + r.cut, rollCost = r => L.COST.reroll + r.shop.rolls;
const sealOn = (r, o, k) => { if (o.add && o.add.length) r.seals.push(o.add[0]); o.add = [k]; };
// 玩家的操作。都返回 true 或 false，做不成时局面不变。A.x(r, …)
const at = (r, u, i) => r.units[u] && i >= 0 && i < r.units[u].organs.length;
const A = {
  // 战利品：点选和取消，点满了换掉最早选的
  take(r, g, i) { const d = r.drop, p = d && d.pick[g]; if (!p || d[g][i] === undefined) return false; const k = p.indexOf(i); if (k >= 0) p.splice(k, 1); else { p.push(i); if (p.length > d.max[g]) p.shift(); } return true; },
  redrop(r) { if (r.phase !== 'drop' || !pay(r, L.COST.redrop, '重抽')) return false; rollDrop(r); return true; },
  // 领取并进入下一波。牌不拿 +1 魔素，器官一件不拿 +2
  done(r) {
    if (r.phase !== 'drop') return false; const d = r.drop, w = r.wave;
    d.pick.organ.forEach(i => { const o = d.organ[i]; r.bag.push({ base: o.base, out: o.out, add: [], name: o.name }); count(r, 'organ'); }); d.pick.card.forEach(i => r.deck.push(d.card[i])); d.pick.seal.forEach(i => { r.seals.push(d.seal[i]); count(r, 'seal'); });
    if (!d.pick.card.length) gain(r, L.COST.skipCard); if (!d.pick.organ.length) { gain(r, L.COST.skipOrgan); count(r, 'skip'); }
    delete r.drop; delete r.foe; r.wave++; if (L.isElite(w)) scout(r); if (RECRUIT[w] && r.units.length < TEAM) r.owed = 1; next(r); return true;
  },
  recruit(r, i) { if (r.phase !== 'recruit' || !canRecruit(r, i)) return false; const j = L.ROUTES[L.MONS[i].route].join; r.units.push(unit(r, i, j)); count(r, 'organ', j.length); r.owed--; next(r); return true; },
  // 培育室：换位、卸下、装上、刻印都不花魔素
  mv(r, u, i, v, j) { if (!at(r, u, i) || !at(r, v, j) || (u === v && i === j)) return false; const a = r.units[u].organs, b = r.units[v].organs; if (!a[i]) return false; [a[i], b[j]] = [b[j], a[i]]; return true; },
  rm(r, u, i) { const a = r.units[u] && r.units[u].organs; if (!a || !a[i]) return false; r.bag.push(a[i]); a[i] = null; return true; },
  unseal(r, u, i) { const o = at(r, u, i) && r.units[u].organs[i]; if (!o || !(o.add || []).length) return false; r.seals.push(o.add[0]); o.add = []; return true; },
  mvSeal(r, u, i, v, j) { const a = at(r, u, i) && r.units[u].organs[i], b = at(r, v, j) && r.units[v].organs[j]; if (!a || !b || a === b || !(a.add || []).length || !L.sealOk(b, a.add[0])) return false; const old = (b.add || [])[0]; b.add = [a.add[0]]; a.add = []; if (old) { if (L.sealOk(a, old)) a.add = [old]; else r.seals.push(old); } return true; },
  order(r, ids) { const a = ids.map(q => r.units.find(u => u.id === q)); if (a.length !== r.units.length || new Set(a).size !== a.length || a.includes(undefined)) return false; r.units = a; return true; },
  fwd(r, u) { const a = r.units; if (!(u > 0) || !a[u]) return false; [a[u - 1], a[u]] = [a[u], a[u - 1]]; return true; },
  sell(r, i) { const o = r.bag[i]; if (!o) return false; r.bag.splice(i, 1); gain(r, sellV(o)); if ((o.add || []).length) r.seals.push(o.add[0]); count(r, 'sold'); return true; },
  // 花魔素
  life(r, u) { if (!r.units[u] || !pay(r, lifeCost(r), '生命')) return false; r.units[u].life += L.COST.lifeN; r.lifeBuys++; return true; },
  slot(r, u) { const a = r.units[u] && r.units[u].organs; if (!a || a.length >= L.COST.maxSlots || !pay(r, L.slotCost(a.length), '器官位')) return false; a.push(null); return true; },
  cut(r, c) { const i = r.deck.indexOf(c); if (i < 0 || !pay(r, cutCost(r), '删牌')) return false; r.deck.splice(i, 1); r.cut++; return true; },
  reroll(r) { if (!r.shop || !pay(r, rollCost(r), '刷新')) return false; r.shop.rolls++; stock(r, false); return true; },
  lock(r, g, i) { const x = r.shop && r.shop[g] && r.shop[g][i]; if (!x) return false; const on = !x.lock; ['organs', 'seals', 'cards'].forEach(k => r.shop[k].forEach(y => { delete y.lock; })); if (on) x.lock = true; return true; },
  card(r, i) { const x = r.shop && r.shop.cards[i]; if (!x || !pay(r, x.cost, '牌')) return false; r.shop.cards.splice(i, 1); r.deck.push(x.k); return true; },
  // 买下放进仓库
  buy(r, i) { const x = r.shop && r.shop.organs[i]; if (!x || !pay(r, x.cost, '器官')) return false; r.shop.organs.splice(i, 1); r.bag.push(clean(x.o)); count(r, 'organ'); return true; },
  buyseal(r, i) { const x = r.shop && r.shop.seals[i]; if (!x || !pay(r, x.cost, '刻印')) return false; r.shop.seals.splice(i, 1); r.seals.push(x.k); count(r, 'seal'); return true; },
  // 装到器官位：src = { kind: 'bag' | 'seal' | 'buy' | 'buyseal', i }，后两种是买下直接装上
  put(r, src, u, i) {
    if (!fits(r, src, u, i)) return false; const a = r.units[u].organs, old = a[i];
    if (src.kind === 'buy') { if (!A.buy(r, src.i)) return false; a[i] = r.bag.pop(); if (old) r.bag.push(old); return true; }
    if (src.kind === 'bag') { a[i] = r.bag.splice(src.i, 1)[0]; if (old) r.bag.push(old); return true; }
    if (src.kind === 'buyseal') { if (!A.buyseal(r, src.i)) return false; sealOn(r, old, r.seals.pop()); return true; }
    sealOn(r, old, r.seals.splice(src.i, 1)[0]); return true;
  },
};
function fits(r, src, u, i) {
  if (!at(r, u, i)) return false; const o = r.units[u].organs[i];
  if (src.kind === 'bag') return !!r.bag[src.i]; if (src.kind === 'buy') return !!(r.shop && r.shop.organs[src.i]);
  const k = src.kind === 'seal' ? r.seals[src.i] : r.shop && (r.shop.seals[src.i] || {}).k; return !!o && !!k && L.sealOk(o, k);
}
function next(r) { if (r.owed > 0 && r.units.length < TEAM && L.MONS.some((m, i) => canRecruit(r, i))) { r.phase = 'recruit'; return; } r.owed = 0; tend(r); }
// 旧存档（没有 v）：强化、出牌次数、手牌反应按当初的价格退成魔素，牌组和刻印留着，对手、商店按新流程重出，少的魔物补招。r.notice 给界面显示
const OLD = { up: 4, plays: 9, fuse: 5 };
function migrate(old, opt) {
  if (!old || !Array.isArray(old.units) || !old.units.length || old.v > VER) return null; if (old.v === VER) return old;
  opt = opt || {}; const all = old.units.flatMap(u => u.organs).concat(old.bag || []).filter(Boolean), lv = all.reduce((a, o) => a + (o.lv || 0), 0), plays = Math.max(0, (old.plays || 2) - 2), back = lv * OLD.up + plays * OLD.plays + (old.fuse ? OLD.fuse : 0);
  const r = { v: VER, phase: 'tend', wave: old.wave || 1, seed: opt.seed >>> 0, seed0: opt.seed >>> 0, asc: old.asc || 0, best: Math.max(opt.best || 0, old.best0 || 0), low: false, gold: (old.gold || 0) + back, kills: old.kills || 0, uid: 1, bag: (old.bag || []).filter(o => o && L.BASE[o.base]).map(clean), seals: (old.seals || []).filter(k => L.ADD[k]), cut: Math.max(0, (old.cutCost || 1) - 1), lifeBuys: old.lifeBuys || 0, log: old.log || [], stat: {}, clear: (old.wave || 1) > 15 };
  r.units = old.units.map(u => ({ id: 'm' + r.uid++, mon: u.mon, life: u.life, organs: u.organs.map(o => o && L.BASE[o.base] ? clean(o) : null) })); r.deck = (old.deck || []).filter(c => L.CARDS[c]);
  const gone = (old.deck || []).length - r.deck.length; r.notice = { back, lv, plays, fuse: !!old.fuse, gone };
  r.hero = Math.floor(rng(r)() * L.HEROES.length); r.boss = L.genTeam(15, rng(r), { asc: r.asc, hero: r.hero }); scout(r); stock(r, true);
  r.owed = Math.max(0, Math.min(TEAM, 1 + (r.wave > 3) + (r.wave > 6)) - r.units.length); next(r); return r;
}
if (typeof module !== 'undefined') module.exports = { VER, newRun, migrate, rng, fight, ready, won, lost, A, fits, monOpen, canRecruit, sellV, lifeCost, cutCost, rollCost, nextElite, STOCK, TEAM, VET, GIFT, RECRUIT };
