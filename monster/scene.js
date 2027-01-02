// 局面快照、单步执行和整局操作记录。命令行、机器人、测试共用，开发调试场读写同一份格式（写在 README.md）
const L = require('./logic.js'), R = require('./run.js');
const FORMAT = 1;
const REV = 2;      // 起手牌或结算变了就加一。旧记录不能重放，旧存档照样能继续玩
const DEED = new Set(Object.keys(R.A));
// 一种牌现在按规则能选的目标，不筛掉“打出后局面不变”的；筛过的用 L.targets(st, 0, card)
const spots = (st, card) => L.aims(st, 0, card);
// 战斗里的一步：{ c: 牌, u, oi, tag, s } 出牌，s 为 1 时目标在敌方，不写是我方；{ end: 1 } 结束回合。一次结算一个 ctx，和美术版一致。
// 调试场另有两种：{ phase: '我方结束' | '敌方回合' | '我方开始' } 只走一个阶段；{ inject: [side, u, i], load: { 标签: 层数 } } 注入标签，触发正常反应，i 是器官位、'b' 身体、'w' 从外壳打进来。
// 做不成返回 null；做成返回 { lines 战斗记录, chain 最长一次结算执行了几句, drawn 抽到几张 }
function act(st, a, rec) {
  const S = st.sides[0], out = { lines: [], chain: 0, drawn: 0 }; if (st.over) return null;
  const go = f => { const ctx = L.newCtx(!!rec); f(ctx); out.chain = Math.max(out.chain, ctx.n); if (rec) out.lines.push(...ctx.steps.map(x => x.t)); };
  if (a.end) {
    go(c => L.endTurn(st, c, 0)); if (!st.over) go(c => L.aiTurn(st, c, 1, st.ai === undefined ? 1 : st.ai));
    if (!st.over) { st.turn++; go(c => L.startTurn(st, c, 0)); } out.drawn = S.hand.length; return out;
  }
  const ai = c => L.aiTurn(st, c, 1, st.ai === undefined ? 1 : st.ai);
  if (a.phase) { const f = { 我方结束: c => L.endTurn(st, c, 0), 敌方回合: ai, 我方开始: c => { st.turn++; L.startTurn(st, c, 0); } }[a.phase]; if (!f) return null; go(f); return out; }
  if (a.inject) {
    const [s, u, i] = a.inject, m = st.sides[s] && st.sides[s].mons[u], w = a.load; if (!m || !m.alive || !w || !Object.keys(w).length || !Object.keys(w).every(t => L.ALL.includes(t) && Number.isInteger(w[t]) && w[t] > 0) || !(i === 'w' || i === 'b' || m.organs[+i])) return null;
    go(c => { if (i === 'w') L.enter(st, c, s, u, w); else L.put(st, c, s, u, i === 'b' ? -1 : +i, w); }); return out;
  }
  const hi = S.hand.indexOf(a.c); if (hi < 0 || !L.canAim(st, 0, a.c, a.u, a.oi, a.s)) return null;
  const n = S.hand.length; go(c => L.play(st, c, 0, hi, a.u, a.oi, a.tag, a.s)); out.drawn = S.hand.length - n + 1; return out;
}
// ---- 快照 ----
// st 是进行到一半的战斗；没有 st 时按 sides（和 L.newGame 的参数相同）从第一回合开始
const dump = (st, actions) => ({ v: FORMAT, rule: R.VER, st: L.clone(st), actions: actions || [] });
function load(x) {
  if (!x || x.v !== FORMAT) throw new Error('快照格式版本不对：' + (x && x.v)); if (x.rule !== R.VER) throw new Error('快照的规则版本是 ' + x.rule + '，现在是 ' + R.VER);
  if (x.st) return L.clone(x.st); if (!Array.isArray(x.sides) || x.sides.length !== 2) throw new Error('快照里没有 st 或 sides');
  const c = L.clone(x.sides); c[1] = Object.assign({ plays: 0 }, c[1]); c.forEach(s => { s.deck = s.deck || []; });
  const st = L.newGame(x.seed || 1, c); st.ai = x.ai === undefined ? 1 : x.ai; L.startTurn(st, L.newCtx(false), 0); return st;
}
// 执行快照里的操作序列。有一步做不成就停下，error 写明是第几步
function play(x, onStep) {
  const st = load(x), out = { st, done: 0, error: null };
  for (const a of x.actions || []) { const r = act(st, a, true); if (!r) { out.error = '第 ' + (out.done + 1) + ' 步做不成：' + JSON.stringify(a); break; } out.done++; if (onStep) onStep(a, r, st); }
  return out;
}
// ---- 整局 ----
// G = { opt 开局参数, r 整局, st 战斗（没有时为 null）, ops 全部操作, hist 每场记录 }。操作：['mv', 0, 1, 1, 0] 这样的培育室操作（名字同 run.js 的 A），['fight', 队号]，以及战斗里的一步
function start(opt) { return { opt, rev: REV, r: R.newRun(opt), st: null, ops: [], hist: [] }; }
function apply(G, op, rec) {
  const r = G.r; let out = { lines: [] };
  if (Array.isArray(op)) {
    if (G.st) return null; const [k, ...a] = op;
    if (k === 'fight') {
      const st = R.fight(r, a[0]); if (!st) return null; G.st = st; if (r.wave === 15 && !G.at15) G.at15 = { organ: r.stat.organ || 0, seal: r.stat.seal || 0 };
      const ctx = L.newCtx(!!rec); L.startTurn(st, ctx, 0); out.lines = ctx.steps.map(x => x.t); G.cur = { wave: r.wave, rank: r.foe.rank, foe: r.foe.name, title: r.foe.title, plays: 0, drawn: st.sides[0].hand.length, chain: ctx.n };
    } else if (!DEED.has(k) || !R.A[k](r, ...L.clone(a))) return null;
  } else { if (!G.st || op.phase || op.inject) return null; out = act(G.st, op, rec); if (!out) return null; const c = G.cur; if (!op.end) c.plays++; c.drawn += out.drawn; c.chain = Math.max(c.chain, out.chain); }
  G.ops.push(op);
  if (G.st && G.st.over) {
    const st = G.st, win = st.over === 'win', f = s => st.sides[s].mons.reduce((a, m) => [a[0] + Math.max(0, m.body.life), a[1] + m.maxLife], [0, 0]), [x, y] = f(0);
    G.hist.push(Object.assign(G.cur, { win, turns: st.turn, cut: !!st.cut, left: Math.round(100 * x / y) })); G.st = null; G.cur = null; if (win) R.won(r, st); else R.lost(r);
  }
  return out;
}
const record = G => ({ v: FORMAT, rule: R.VER, rev: G.rev, opt: G.opt, set: G.set, ops: G.ops, final: G.r, st: G.st || undefined });
// 重放整局，same 表示最终状态和记录的一致
function replay(x) {
  if (x.v !== FORMAT || x.rule !== R.VER) throw new Error('记录的版本是 ' + x.v + '/' + x.rule + '，现在是 ' + FORMAT + '/' + R.VER); if (x.rev !== REV) throw new Error('这份记录来自旧规则，不能重放。存档可以继续玩'); const G = start(x.opt); let bad = null;
  x.ops.some((op, i) => { if (apply(G, op)) return false; bad = '第 ' + (i + 1) + ' 步做不成：' + JSON.stringify(op); return true; });
  return { G, error: bad, same: !bad && JSON.stringify(G.r) === JSON.stringify(x.final) && JSON.stringify(G.st || null) === JSON.stringify(x.st || null) };
}
// 首次危险释放：无人干预时，第一次一回合内释放的打击、火焰、爆炸合计到 3 层。没有则返回 null
function danger(team, turns) {
  const a = L.omen(team, turns || 8), by = {}; for (const x of a) { const n = (x.load.hit || 0) + (x.load.fire || 0) + (x.load.boom || 0); by[x.turn] = (by[x.turn] || 0) + n; if (by[x.turn] >= 3) return { turn: x.turn, who: team.units[x.u].name, what: L.mk(team.units[x.u].organs[x.i]).n, n: by[x.turn] }; } return null;
}
// ---- 临时改数值（只改内存）----
// 器官 spike.cap=4、spike.gen=2；波次 wave.5.life=40、wave.5.gear=3、wave.5.size=1,2（wave.* 是全部波次）；价格 price.slot=6（整组）或 price.slot.1=9；
// 花费 cost.life=3；魔物 mon.3.life=30、mon.3.slots=4；起手牌 deck.burn=go,go,stim；起手器官 organs.burn=oil,fire。数字前加 * 是按倍数改，结果四舍五入
function tweak(s) {
  const [path, raw] = s.split('='), p = path.split('.'), fail = () => { throw new Error('--set 写法不对：' + s); }; if (raw === undefined || raw === '') fail();
  const num = old => { const n = raw[0] === '*' ? Math.round(old * raw.slice(1)) : +raw; if (!Number.isFinite(n)) fail(); return n; }, list = ok => { const a = raw.split(','); if (!a.every(ok)) fail(); return a; };
  const set = (o, k) => { if (!o || typeof o[k] !== 'number') fail(); o[k] = num(o[k]); }, [g, a, b] = p;
  if (g === 'wave') { const ws = a === '*' ? L.WAVES.slice(1) : [L.WAVES[a]]; ws.forEach(w => { if (!w) fail(); if (b === 'size') w.size = raw.split(',').map(Number); else set(w, b); }); }
  else if (g === 'price') { if (!L.PRICE[a]) fail(); if (b === undefined) L.PRICE[a].forEach((x, i) => { L.PRICE[a][i] = num(x); }); else set(L.PRICE[a], b); }
  else if (g === 'cost') set(L.COST, a); else if (g === 'mon') set(L.MONS[a], b);
  else if (g === 'deck') { if (!L.ROUTES[a]) fail(); L.ROUTES[a].deck = list(c => L.CARDS[c]); } else if (g === 'organs') { if (!L.ROUTES[a]) fail(); L.ROUTES[a].organs = list(c => L.BASE[c]); }
  else if (L.BASE[g] && a === 'cap') set(L.BASE[g], 'cap');
  else if (L.BASE[g] && a === 'gen') { const x = L.BASE[g].lines.flatMap(l => l.acts).find(c => c[0] === 'gen' && c[3]); if (!x) fail(); x[3] = num(x[3]); }
  else fail();
}
module.exports = { FORMAT, REV, spots, act, dump, load, play, start, apply, record, replay, danger, tweak };
