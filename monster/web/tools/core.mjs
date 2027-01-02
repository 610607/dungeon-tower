// 把玩法原型的规则（logic.js）变成样板用的 src/core.js：规则一行不改，只在关键处加“事件”，给画面播放和预测用。
// 原型更新以后重跑：node tools/core.mjs <logic.js>；有一处锚点对不上就报错。唯一的差别见 RULE
import fs from 'node:fs'
let s=fs.readFileSync(process.argv[2],'utf8')
const bad=[]
const rep=(a,b)=>{const n=s.split(a).length-1;if(n!==1){bad.push(n+' 处匹配：'+a.slice(0,110));return}s=s.replace(a,()=>b)}
const after=(a,b)=>rep(a,a+b),before=(a,b)=>rep(a,b+a)
before('const front = (st, s)',`const EV = (st, ctx, e) => { if (!ctx.ev) return; if (ctx.snap) e.sn = JSON.stringify(st.sides.map(x => x.mons)); ctx.ev.push(e); };
const nz = b => { const r = {}; for (const t in b) if (b[t] > 0 && T[t]) r[t] = b[t]; return r; };
`)
after(`m.body.life = 0; m.alive = false;`,` EV(st, ctx, { k: 'fall', q: m.id });`)
after(`ALL.forEach(t => a.body[t] += load[t] || 0);`,` EV(st, ctx, { k: 'pass', q: m.id, to: a.id, load: nz(load) });`)
rep(`if (c[0] === 'gen') {`,`if (c[0] === 'gen') { ctx.src = line.w;`)
after(`m.wall[c[2]] = Math.min(CAPS[c[2]], m.wall[c[2]] + c[3]);`,` EV(st, ctx, { k: 'wall', q: m.id, i: oi, t: c[2], n: c[3], w: line.w });`)
rep(`if (c[2] === 'life') m.body.life = Math.min(Math.max(m.maxLife, m.body.life), m.body.life + c[3]);`,`if (c[2] === 'life') { m.body.life = Math.min(Math.max(m.maxLife, m.body.life), m.body.life + c[3]); EV(st, ctx, { k: 'heal', q: m.id, i: oi, n: c[3] }); }`)
after(`b[c[2]] -= n; step(st, ctx, me + '：' + (c[2] === 'life' ? '' : '清除 ') + (c[2] === 'life' ? '-' : '') + n + ' ' + T[c[2]], [K, key(s, u, -1)]);`,` EV(st, ctx, { k: 'clean', q: m.id, i: oi, t: c[2], n });`)
rep(`enter(st, ctx, e, f, load, src === 'batch'); }
  else if (dst === 'foeall')`,`EV(st, ctx, { k: 'send', q: m.id, i: oi, to: mon(st, e, f).id, load: nz(load) }); enter(st, ctx, e, f, load, src === 'batch'); }
  else if (dst === 'foeall')`)
rep(`const x = mon(st, e, f); ALL.forEach(t => x.body[t] += load[t] || 0);`,`const x = mon(st, e, f); EV(st, ctx, { k: 'send', q: m.id, i: oi, to: x.id, load: nz(load), pierce: 1 }); ALL.forEach(t => x.body[t] += load[t] || 0); EV(st, ctx, { k: 'land', q: x.id, load: nz(load) });`)
after(`o.off = Math.max(o.off, 1); o.pin = 0;`,` EV(st, ctx, { k: 'break', q: m.id, i: oi, load: nz(load) });`)
rep(`[key(s, u, t)]); put(st, ctx, s, u, t, { [f]: n }); if (!m.alive) return; }`,`[key(s, u, t)]); ctx.src = 'mv'; EV(st, ctx, { k: 'mv', t: f, n, a: [m.id, -1], b: [m.id, t] }); put(st, ctx, s, u, t, { [f]: n }); if (!m.alive) return; }`)
after(`bag[r.out] += n * r.mul;`,` EV(st, ctx, { k: 'mix', q: m.id, i: oi, a: r.a, b: r.b, n, out: r.out, m: n * r.mul });`)
after(`step(st, ctx, w + '：正电与负电相遇，放电 ' + n + ' 次', k);`,` EV(st, ctx, { k: 'zap', q: m.id, i: oi, n });`)
before(`if (checkDead(st, ctx, s, u)) return;
  }
  if (lit`,`if (r.kind === 'cancel') EV(st, ctx, { k: 'hurt', q: m.id, t: r.a, n });
    `)
before(`put(st, ctx, s, v, i, { fire: 1 });`,`EV(st, ctx, { k: 'spread', q: x.id, i, a: [m.id, oi] }); ctx.src = 'spread'; `)
after(`load[r.tag] -= a; m.wall[r.wall] -= a;`,` EV(st, ctx, { k: 'block', q: m.id, t: r.tag, w: r.wall, n: a });`)
after(`  ALL.forEach(t => m.body[t] += load[t]);
`,`  if (sum(load)) EV(st, ctx, { k: 'land', q: m.id, load: nz(load) });
`)
after(`const ts = ownTags(o); ctx.fired.add(key(s, u, oi));`,` EV(st, ctx, { k: 'emit', q: mon(st, s, u).id, i: oi, keep: !!keep, n: stock(o) });`)
rep(`ts.forEach((t, i) => o.bag[t] += save[i]);`,`{ ts.forEach((t, i) => o.bag[t] += save[i]); EV(st, ctx, { k: 'keep', q: mon(st, s, u).id, i: oi }); }`)
rep(`if (oi < 0) { ALL.forEach(t => m.body[t] += load[t] || 0);`,`if (oi < 0) { ALL.forEach(t => m.body[t] += load[t] || 0); EV(st, ctx, { k: 'put', q: m.id, i: -1, load: nz(load), w: ctx.src, by: ctx.by }); ctx.by = undefined;`)
after(`EV(st, ctx, { k: 'heal', q: m.id, i: oi, n: c[3] }); } else `,`{ ctx.by = oi; `)
after(`{ ctx.by = oi; put(st, ctx, s, u, -1, { [c[2]]: c[3] });`,` }`)
after(`let o = m.organs[oi]; if (!o) return; ALL.forEach(t => o.bag[t] += load[t] || 0);`,` EV(st, ctx, { k: 'put', q: m.id, i: oi, load: nz(load), w: ctx.src });`)
after(`step(st, ctx, SIDE[s] + '回合开始', []);`,` EV(st, ctx, { k: 'ph', s });`)
after(`const S = st.sides[s]; ctx.ending = s;`,` EV(st, ctx, { k: 'ph', s, end: 1 });`)
rep(`const f = front(st, x); if (f < 0) continue; mon(st, x, f).body.life -= n;`,`const f = front(st, x); if (f < 0) continue; mon(st, x, f).body.life -= n; EV(st, ctx, { k: 'hurt', q: mon(st, x, f).id, t: 'tired', n });`)
after(`S[t[0]].organs[t[1]].bag[tag] += n; hit.set(kk, (hit.get(kk) || 0) + n);`,` EV(st, ctx, { k: 'mv', t: tag, n, a: [S[u].id, i], b: [S[t[0]].id, t[1]], con: 1 });`)
before(`step(st, ctx, SIDE[s] + '打出「' + d.n + '」，目标为'`,`EV(st, ctx, { k: 'play', s, card, q: mon(st, s, u).id, i: oi }); `)
// —— 其余机制的事件 ——
rep(`else if (c[1] === 'foe') { const f = front(st, 1 - s); if (f >= 0) enter(`,`else if (c[1] === 'foe') { const f = front(st, 1 - s); if (f >= 0) EV(st, ctx, { k: 'send', q: m.id, i: oi, to: mon(st, 1 - s, f).id, load: { [c[2]]: c[3] } }); if (f >= 0) enter(`)
rep(`if (c[2] === 'life') am.body.life = Math.min(Math.max(am.maxLife, am.body.life), am.body.life + c[3]);`,`if (c[2] === 'life') { am.body.life = Math.min(Math.max(am.maxLife, am.body.life), am.body.life + c[3]); EV(st, ctx, { k: 'heal', q: am.id, i: oi, n: c[3], by: m.id }); }`)
after(`if (b.mines.length) { b.mines = [];`,` EV(st, ctx, { k: 'clean', q: m.id, i: oi, t: 'mine', n: 1 });`)
after(`b[c[2]] -= n; b[c[3]] = (b[c[3]] || 0) + n * c[4];`,` EV(st, ctx, { k: 'turn', q: m.id, i: oi, at: c[1], a: c[2], b: c[3], n, m: n * c[4] });`)
after(`mon(st, ts, tu).body.mines.push({ t: c[3], load });`,` EV(st, ctx, { k: 'wrap', q: m.id, i: oi, to: mon(st, ts, tu).id, load: nz(load), t: c[3] });`)
after(`const k = Math.min(c[1], b.ice || 0); b.ice -= k; n += k; });`,` if (n) EV(st, ctx, { k: 'clean', q: m.id, i: oi, t: 'ice', n });`)
after(`if (m.organs[oi]) m.organs[oi].off = c[1];`,` EV(st, ctx, { k: 'seal', q: m.id, i: oi });`)
after(`m.wall = e.wall; e.wall = w;`,` EV(st, ctx, { k: 'swap', q: m.id, to: e.id });`)
after(`m.organs[free >= 0 ? free : oi] = Object.assign(e.organs[t], { off: 0 }); e.organs[t] = null;`,` EV(st, ctx, { k: 'grab', q: m.id, i: free >= 0 ? free : oi, from: e.id, fi: t });`)
before(`step(st, ctx, me + '将 ' + fmt(load) + ' 移入' + m.organs[t].n, [K, key(s, u, t)]); put(`,`EV(st, ctx, { k: 'pipe', q: m.id, i: oi, b: [m.id, t], load: nz(load) }); ctx.src = 'pipe'; `)
before(`step(st, ctx, me + '右侧无可用器官，'`,`EV(st, ctx, { k: 'pipe', q: m.id, i: oi, b: [m.id, -1], load: nz(load) }); ctx.src = 'pipe'; `)
before(`step(st, ctx, me + '后方无队友，'`,`EV(st, ctx, { k: 'pipe', q: m.id, i: oi, b: [m.id, -1], load: nz(load) }); ctx.src = 'pipe'; `)
before(`step(st, ctx, me + '将 ' + fmt(load) + ' 移交' + who(st, s, a)`,`EV(st, ctx, { k: 'pipe', q: m.id, i: oi, b: [am.id, t], load: nz(load) }); ctx.src = 'pipe'; `)
rep(`if (any && mon(st, e, f).alive) enter(st, ctx, e, f, part); });`,`if (any && mon(st, e, f).alive) { EV(st, ctx, { k: 'send', q: m.id, i: oi, to: mon(st, e, f).id, load: nz(part) }); enter(st, ctx, e, f, part); } });`)
before(`enter(st, ctx, 1 - s, front(st, 1 - s), { hit: bone });`,`EV(st, ctx, { k: 'send', q: m.id, i: oi, to: mon(st, 1 - s, front(st, 1 - s)).id, load: { hit: bone } }); `)
after(`more = has(st, 1 - s, 'cold'); m.body.life -= n; m.lost += n;`,` EV(st, ctx, { k: 'hurt', q: m.id, t: 'ice', n, i: oi });`)
after(`if (more) { o.bag.ice += more;`,` EV(st, ctx, { k: 'put', q: m.id, i: oi, load: { ice: more }, w: 'cold' });`)
rep(`const n = bag[f]; bag[f] = 0; step(st, ctx, who(st, s, u) + '：' + n + ' ' + T[f] + '移入' + m.organs[t].n, [key(s, u, t)]); m.organs[t].bag[f] += n;`,`const n = bag[f]; bag[f] = 0; step(st, ctx, who(st, s, u) + '：' + n + ' ' + T[f] + '移入' + m.organs[t].n, [key(s, u, t)]); m.organs[t].bag[f] += n; EV(st, ctx, { k: 'mv', t: f, n, a: [m.id, -1], b: [m.id, t] });`)
after(`m.organs.push(c);`,` EV(st, ctx, { k: 'cyst', q: m.id, i: m.organs.length - 1 });`)
after(`if (bag.ice > 0 && m.alive) { m.wall.ice += bag.ice;`,` { const n = bag.ice; bag.ice = 0; EV(st, ctx, { k: 'icewall', q: m.id, n }); bag.ice = n; }`)
after(`if (t >= 0) { m.organs[t].bag.hit++;`,` EV(st, ctx, { k: 'put', q: m.id, i: t, load: { hit: 1 }, w: 'fury' });`)
rep(`if (f >= 0 && !bounced) enter(st, ctx, 1 - s, f, { water: n }, true);`,`EV(st, ctx, { k: 'wet', q: m.id, n }); if (f >= 0 && !bounced) { EV(st, ctx, { k: 'send', q: m.id, i: -1, to: mon(st, 1 - s, f).id, load: { water: n } }); enter(st, ctx, 1 - s, f, { water: n }, true); }`)
rep(`if (f >= 0) enter(st, ctx, 1 - s, f, { hit: a }, true);`,`if (f >= 0) { EV(st, ctx, { k: 'send', q: m.id, i: -1, to: mon(st, 1 - s, f).id, load: { hit: a }, back: 1 }); enter(st, ctx, 1 - s, f, { hit: a }, true); }`)
after(`if (load.ice > 0) { W.ice += load.ice;`,` EV(st, ctx, { k: 'icewall', q: m.id, n: load.ice });`)
rep(`if (any) step(st, ctx, me + '外壳：黏膜拦下 ' + fmt(got), kk);`,`if (any) { EV(st, ctx, { k: 'catch', q: m.id, load: got }); step(st, ctx, me + '外壳：黏膜拦下 ' + fmt(got), kk); }`)
rep(`{ k: 'block', q: m.id, t: r.tag, w: r.wall, n: a }`,`{ k: 'block', q: m.id, t: r.tag, w: r.wall, n: a, m: r.kind === 'burn' ? a * r.mul : 0 }`)
before(`mon(st, 1 - s, f).body.oil += splash;`,`EV(st, ctx, { k: 'send', q: m.id, i: -1, to: mon(st, 1 - s, f).id, load: { oil: splash }, pierce: 1 }); `)
after(`mon(st, 1 - s, f).body.oil += splash;`,` EV(st, ctx, { k: 'land', q: mon(st, 1 - s, f).id, load: { oil: splash } });`)
rep(`const f = front(st, 1 - s); if (f >= 0) enter(st, ctx, 1 - s, f, load, true); });`,`const f = front(st, 1 - s); if (f >= 0) { EV(st, ctx, { k: 'send', q: m.id, i: -1, to: mon(st, 1 - s, f).id, load: nz(load), back: 1 }); enter(st, ctx, 1 - s, f, load, true); } });`)
after(`Math.floor(n / 2); b[r.b] -= n;`,` EV(st, ctx, { k: 'hurt', q: m.id, t: r.a, n, dot: 1 });`)
rep(`if (n) { b.life -= n; m.lost += n; step(`,`if (n) { b.life -= n; m.lost += n; EV(st, ctx, { k: 'hurt', q: m.id, t: 'spore', n, dot: 1 }); step(`)
after(`b.food = 0; m.fed = false; b.life = Math.min(Math.max(m.maxLife, b.life), b.life + n);`,` EV(st, ctx, { k: 'heal', q: m.id, i: -1, n, t: 'food' });`)
after(`ALL.forEach(t => b[t] += x.load[t] || 0);`,` EV(st, ctx, { k: 'pop', q: m.id, load: nz(x.load) });`)
// —— 第十一版：跨路线反应、核心器官和核心牌、联动器官、新刻印 ——
after(`m.body.life = m.wall.armor; m.wall.armor = 0;`,` EV(st, ctx, { k: 'molt', q: m.id, n: m.body.life });`)
rep(`if (n) { step(st, ctx, me + ' +' + n + ' 孢子', [K]); put(`,`if (n) { ctx.src = line.w; step(st, ctx, me + ' +' + n + ' 孢子', [K]); put(`)
after(`{ m.body.life -= c[1]; m.lost += c[1];`,` EV(st, ctx, { k: 'hurt', q: m.id, t: 'drain', n: c[1], i: oi, dot: 1 });`)
after(`st.sides[s][c[1]] = (st.sides[s][c[1]] || 0) + c[2];`,` EV(st, ctx, { k: 'flow', s });`)
after(`[m.organs[oi], B[t[1]]] = [B[t[1]], m.organs[oi]];`,` EV(st, ctx, { k: 'shift', a: [m.id, oi], b: [mon(st, s, t[0]).id, t[1]] });`)
after(`x.bag.frost = 0; x.bag.ice += n;`,` EV(st, ctx, { k: 'turn', q: e.id, i, at: 'self', a: 'frost', b: 'ice', n, m: n });`)
after(`m.organs.push(newCyst(false));`,` EV(st, ctx, { k: 'cyst', q: m.id, i: m.organs.length - 1, bud: 1 });`)
after(`m.organs.splice(oi, 1); e.organs.push(parasite(o));`,` EV(st, ctx, { k: 'graft', q: m.id, i: oi, to: e.id, ti: e.organs.length - 1 });`)
before(`step(st, ctx, me + '释放 ' + fmt(load) + '，移入' + who(st, s, t) + '身体'`,`EV(st, ctx, { k: 'pipe', q: m.id, i: oi, b: [mon(st, s, t).id, -1], load: nz(load) }); ctx.src = 'pipe'; `)
before(`enter(st, ctx, 1 - s, front(st, 1 - s), { spore: husk });`,`EV(st, ctx, { k: 'send', q: m.id, i: oi, to: mon(st, 1 - s, front(st, 1 - s)).id, load: { spore: husk } }); `)
before(`put(st, ctx, s, t, -1, { spore: a });`,`EV(st, ctx, { k: 'infect', q: m.id, to: mon(st, s, t).id, n: a }); ctx.src = 'infect'; `)
rep(`if (ctx.deep === s) bag.ice += n;`,`if (ctx.deep === s) { bag.ice += n; EV(st, ctx, { k: 'put', q: m.id, i: oi, load: { ice: n }, w: 'deep' }); }`)
before(`put(st, ctx, e, f, -1, load); };`,`EV(st, ctx, { k: 'jolt', q: m.id, n: v, load }); ctx.src = 'jolt'; `)
after(`m.wall.ice -= a; load.hit += SHATTER * a;`,` EV(st, ctx, { k: 'shatter', q: m.id, n: a, m: SHATTER * a });`)
// —— 第十二版（issue 368）：新牌、新器官、兴奋 ——
after(`if (n) step(st, ctx, who(st, s, u) + '消耗 ' + n * EXC + ' 兴奋，抽 ' + n + ' 张牌', [key(s, u, -1)]);`,` if (n) EV(st, ctx, { k: 'draw', s, q: m.id, n, hand: S.hand.slice(), deck: S.deck.length, pile: S.discard.length });`)
after(`if (!st.cut) { st.cut = true;`,` EV(st, ctx, { k: 'cut' });`)
before(`linesOf(o, 'turn').forEach(l => { if (m.organs[oi] === o) run(st, ctx, s, u, oi, l); });`,`EV(st, ctx, { k: 'work', q: m.id, i: oi }); `)
after(`const n = m.body[c[1]]; if (!n) continue; m.body[c[1]] = 0;`,` ctx.src = 'soak'; EV(st, ctx, { k: 'mv', t: c[1], n, a: [m.id, -1], b: [m.id, oi] });`)
after(`const n = Math.min(c[1], o.bag[g]); o.bag[g] -= n;`,` ctx.src = 'mv'; EV(st, ctx, { k: 'mv', t: g, n, a: [m.id, oi], b: [mon(st, s, t[0]).id, t[1]] });`)
after(`{ o.pin = 1;`,` EV(st, ctx, { k: 'pin', q: m.id, i: oi });`)
after(`if (!g) return; o.bag[g] -= c[1];`,` EV(st, ctx, { k: 'pay', q: m.id, i: oi, t: g, n: c[1] });`)
after(`[x.bag.pos, x.bag.neg] = [x.bag.neg, x.bag.pos]; });`,` EV(st, ctx, { k: 'polar', q: m.id });`)
// RULE：原型（PR 356 起）已经能选自己任何没停用的器官和身体；这里只多放开一点：打出后局面不变的位置也能选（调换、连发、寒潮、催熟除外；比如正电放进有负电的负极）
if(!process.env.PURE)rep(`return out.filter(t => {`,`return out.filter(t => { if (t[1] > -2 && !['shift', 'chain', 'chill', 'ripen'].includes(card) && (tg === 'any' || tg === 'organ' || tg === 'none')) return true;`)
rep(`if (typeof module !== 'undefined') module.exports = {`,`export {`);s=s.replace(/(const EV|export \{)/,m=>m)
if(bad.length){console.error(bad.join('\n'));process.exit(1)}
// 整局流程 run.js 也从仓库来，只换成模块写法：import * as L from './core.js'
if(!process.env.PURE){let r=fs.readFileSync(process.argv[2].replace(/logic\.js$/,'run.js'),'utf8');r=r.replace("const L = require('./logic.js');","import * as L from './core.js';").replace("if (typeof module !== 'undefined') module.exports = {",'export {');if(/require\(|module\./.test(r))throw Error('run.js 还有没换掉的模块写法');fs.writeFileSync('src/run.js','// 由 tools/core.mjs 从玩法原型 run.js 生成，不手改\n'+r)}
fs.writeFileSync(process.argv[3]||'src/core.js','// 由 tools/core.mjs 从玩法原型 logic.js 生成，不手改\n'+s)
