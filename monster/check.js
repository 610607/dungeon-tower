// 逻辑检查：随机阵容 × 几种固定打法跑批，每一步查不变量，报僵局、无效牌、不出牌就赢、从不出手的器官。
// 用法：node monster/check.js [场数=600] [种子=1]；有一条不变量不过就失败。胜率只看打法差别，阵容是随机的，不是真实胜率
const L = require('./logic.js'), N = +process.argv[2] || 600;
let seed = +process.argv[3] || 1; const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, pick = a => a[Math.floor(rand() * a.length)];
const bad = {}, note = (k, d) => { (bad[k] = bad[k] || { n: 0, eg: [] }).n++; if (bad[k].eg.length < 3) bad[k].eg.push(d); };
const CAPT = 30, cards = Object.keys(L.CARDS).filter(c => c !== 'boom'), pool = L.CAT.filter(c => !c.foe);
function inv(st, tag) {
  st.sides.forEach((S, s) => S.mons.forEach((m, u) => {
    const at = tag + ' ' + s + '.' + u + ' ' + m.name;
    for (const [k, v] of Object.entries(m.body)) if (typeof v === 'number' && (!Number.isFinite(v) || (v < 0 && k !== 'life'))) note('身体层数为负或非数', at + ' ' + k + '=' + v);
    for (const [k, v] of Object.entries(m.wall)) if (typeof v === 'number') { if (!Number.isFinite(v) || v < 0) note('外壳层数为负或非数', at + ' ' + k + '=' + v); if (L.CAPS[k] && v > L.CAPS[k]) note('外壳超过上限', at + ' ' + k + '=' + v); }
    for (const [k, v] of Object.entries(m.wall.held || {})) if (v < 0) note('拦下的标签为负', at + ' ' + k + '=' + v);
    if (m.alive && m.body.life <= 0 && !st.over) note('生命归零但未倒下', at);
    if (m.organs.filter(o => o && o.temp).length > L.CYST_MAX + (m.organs.some(o => o && o.innate && o.add.includes('bloom')) ? 2 : 0)) note('菌囊超过上限', at);
    m.organs.forEach((o, i) => { if (o && o.bag) for (const [k, v] of Object.entries(o.bag)) if (typeof v === 'number' && (!Number.isFinite(v) || v < 0)) note('器官层数为负或非数', at + ' 器官' + i + ' ' + k + '=' + v); });
  }));
}
const snap = st => JSON.stringify([st.sides.map(S => [S.mons, S.maxPlays]), st.over]);
function fight(w, policy, stat) {
  const foe = L.genTeam(w, rand, 0), nU = w < 4 ? 1 : w < 9 ? 2 : 3, slots = 3 + (w > 5) + (w > 10);
  const units = Array.from({ length: nU }, () => { const m = pick(L.MONS); return { name: m.n, life: 30 + 4 * w, innate: m.add, organs: Array.from({ length: slots }, () => { const o = L.catSpec(pick(pool)), k = pick(L.SEALS); if (rand() < .3 && L.sealOk(o, k)) o.add = [k]; return o; }) }; });
  const deck = Array.from({ length: 10 }, () => pick(cards));
  const st = L.newGame((rand() * 1e9) | 0, [{ units, deck, plays: w < 6 ? 2 : 3 }, foe]);
  const used = new Set(); let ctx = L.newCtx(true); const scan = () => ctx.steps.forEach(x => { for (const n of names) if (x.t.includes(n)) used.add(n); }), names = [...new Set(units.flatMap(u => u.organs.map(o => o.name)))];
  try {
    L.startTurn(st, ctx, 0); inv(st, 'w' + w + ' 开局');
    while (!st.over && st.turn <= CAPT) {
      if (policy !== 'idle') for (let g = 0; g < 6 && !st.over && st.sides[0].plays < st.sides[0].maxPlays; g++) {
        const H = st.sides[0].hand, opts = []; H.forEach((c, hi) => L.targets(st, 0, c).forEach(t => opts.push([hi, t, c])));
        if (!opts.length) break;
        let ch = pick(opts);
        if (policy === 'greedy') { let best = -1e9; for (const o of opts) { const c = JSON.parse(JSON.stringify(st)); L.play(c, L.newCtx(false), 0, o[0], o[1][0], o[1][1]); const v = L.score(c, 0); if (v > best) { best = v; ch = o; } } }
        const b = snap(st); ctx = L.newCtx(true); L.play(st, ctx, 0, ch[0], ch[1][0], ch[1][1]); inv(st, 'w' + w + ' t' + st.turn + ' 出牌 ' + ch[2]);
        scan(); stat.plays[ch[2]] = (stat.plays[ch[2]] || 0) + 1; if (snap(st) === b) stat.noop[ch[2]] = (stat.noop[ch[2]] || 0) + 1;
      }
      if (st.over) break;
      scan(); ctx = L.newCtx(true); L.endTurn(st, ctx, 0); inv(st, 'w' + w + ' t' + st.turn + ' 回合结束'); if (st.over) break;
      L.aiTurn(st, ctx, 1, foe.ai); inv(st, 'w' + w + ' t' + st.turn + ' 对方回合'); if (st.over) break;
      st.turn++; L.startTurn(st, ctx, 0); inv(st, 'w' + w + ' t' + st.turn + ' 回合开始');
      scan();
    }
  } catch (e) { note('报错', 'w' + w + ' ' + policy + ' ' + (e.stack || e).split('\n').slice(0, 2).join(' | ')); return; }
  if (!st.over) note('僵局（' + CAPT + ' 回合未结束）', 'w' + w + ' ' + policy);
  const k = policy + ' w' + (w < 4 ? '1-3' : w < 8 ? '4-7' : w < 12 ? '8-11' : '12+'), r = stat.res[k] = stat.res[k] || { n: 0, win: 0, turns: 0, max: 0 };
  r.n++; r.turns += st.turn; r.max = Math.max(r.max, st.turn); if (st.over === 'win') r.win++;
  units.forEach(u => u.organs.forEach(o => { stat.seen[o.name] = (stat.seen[o.name] || 0) + 1; }));
  used.forEach(n => stat.fired[n] = (stat.fired[n] || 0) + 1);
  stat.overShape = stat.overShape || JSON.stringify(st.over);
}
const stat = { plays: {}, noop: {}, res: {}, seen: {}, fired: {} };
// 扩散：相邻两只都带着打击和孢子时，各传一次就停（曾经来回传到栈溢出）
{ const u = n => ({ name: n, life: 30, innate: [], organs: [null] }), st = L.newGame(1, [{ units: [u('甲'), u('乙')], deck: ['spore'], plays: 1 }, { units: [u('靶')], deck: [], plays: 0 }]), [a, b] = st.sides[0].mons;
  b.body.spore = 2; a.body.hit = b.body.hit = 1; const t = L.targets(st, 0, 'spore').find(t => t[0] === 0);
  try { L.play(st, L.newCtx(false), 0, 0, t[0], t[1]); inv(st, '扩散'); } catch (e) { note('报错', '扩散来回传 ' + e.message); } }
// 战锤、短匕：两只魔物各两个器官，战锤击破前排最右，短匕击破后排最左，别的不动
for (const [gear, want] of [['hammer', '0-1'], ['knife', '1-0']]) {
  const u = n => ({ name: n, life: 30, innate: [], organs: ['node', 'node', null] }), st = L.newGame(1, [{ units: [u('前'), u('后')], deck: [], plays: 0 }, { units: [{ name: '靶', life: 30, innate: [], organs: [{ base: gear, add: [] }] }], deck: [], plays: 0 }]);
  for (let t = 0; t < (gear === 'hammer' ? 3 : 1); t++) L.startTurn(st, L.newCtx(false), 1);
  const off = st.sides[0].mons.flatMap((m, a) => m.organs.map((o, i) => o && o.off ? a + '-' + i : '')).filter(Boolean).join(); if (off !== want) note('按位置击破错了', gear + ' 停用 ' + (off || '无') + '，应为 ' + want); }
// 雷法队：不出牌，两回合内要在大剑上放电
{ let f; while (!f || !f.units[0].organs.some(o => o && o.base === 'rodn')) f = L.genTeam(6, rand, 0);
  const st = L.newGame(1, [{ units: [{ name: '靶', life: 99, innate: [], organs: [null] }], deck: [], plays: 0 }, f]); let hit = false;
  for (let t = 0; t < 2; t++) { const c = L.newCtx(true); L.startTurn(st, c, 1); L.endTurn(st, c, 1); hit = hit || c.steps.some(x => x.t.includes('大剑') && x.t.includes('放电')); } if (!hit) note('雷法队没有放电', f.name); }
// 流派的器官和牌：固定局面，读数不对就报
{ const U = (n, o, life = 60) => ({ name: n, life, innate: [], organs: o.map(b => b ? { base: b, add: [] } : null) }), N0 = () => L.newCtx(false);
  const go = (mine, foe, card, at, pre, T = 0) => { const st = L.newGame(1, [{ units: mine, deck: card ? [card] : [], plays: 9 }, { units: foe, deck: [], plays: 0 }]); if (pre) pre(st); L.startTurn(st, N0(), 0); if (card) L.play(st, N0(), 0, 0, ...at); for (let t = 0; t < T; t++) { L.endTurn(st, N0(), 0); L.startTurn(st, N0(), 1); L.endTurn(st, N0(), 1); L.startTurn(st, N0(), 0); } inv(st, '流派'); return st; };
  const is = (n, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) note('流派规则不对', n + '：' + JSON.stringify(got) + '，应为 ' + JSON.stringify(want)); };
  const org = (st, s, u, i) => st.sides[s].mons[u].organs[i], life = (st, s, u) => st.sides[s].mons[u].body.life, foe = [U('靶前', ['node', null]), U('靶后', ['node', null])];
  let st = go([U('甲', ['forge'])], foe, 'fire', [0, 0], null); is('熔炉腺', [org(st, 0, 0, 0).off, life(st, 1, 0), life(st, 0, 0)], [0, 56, 57]);
  st = go([U('甲', ['cellar'])], foe, 'thaw', [0, 0], st => { org(st, 0, 0, 0).bag.ice = 6; org(st, 0, 0, 0).bag.hit = 5; }); is('冰窖囊', life(st, 1, 0), 53);
  st = go([U('甲', ['node', 'rod', 'node'])], foe, 'pos', [0, 1], null, 1); is('避雷骨', org(st, 0, 0, 1).bag.pos, 1);
  st = go([U('甲', ['anode', 'coil', 'coil'])], foe, 'flow', [0, -1], null, 1); is('线圈骨、增流', [org(st, 0, 0, 1).bag.hit, org(st, 0, 0, 2).bag.hit], [1, 1]);
  st = go([U('甲', ['horn'])], [U('靶', ['great'])], null, null, st => { st.sides[0].mons[0].wall.armor = 8; }, 3); is('撞角', [life(st, 1, 0), life(st, 0, 0)], [54, 60]);
  st = go([U('甲', ['flail', 'spike', 'spike'])], foe, 'chain', [0, 1], null); is('连枷骨、连发', [org(st, 0, 0, 0).bag.hit, life(st, 1, 0)], [2, 58]);
  st = go([U('甲', ['jaw'])], [U('靶', ['spike'])], 'quake', [0, -1], st => { org(st, 1, 0, 0).bag.hit = 1; }); is('碎颚', org(st, 0, 0, 0).bag.hit, 4);
  st = go([U('甲', ['cold', 'frost1'])], [U('靶', ['spike'])], null, null, st => { org(st, 1, 0, 0).bag.water = 2; }); is('寒核', org(st, 1, 0, 0).bag.ice, 2);
  st = go([U('甲', ['node'])], [U('靶', ['spike'])], 'chill', [0, -1], st => { org(st, 1, 0, 0).bag.frost = 2; }); is('寒潮', [org(st, 1, 0, 0).bag.ice, life(st, 1, 0)], [2, 58]);
  st = go([U('甲', ['blast', 'spike'])], foe, 'go', [0, 1], st => { st.sides[1].mons[0].body.spore = 3; org(st, 0, 0, 1).bag.hit = 1; }); is('爆孢骨', st.sides[1].mons[1].body.spore, 4);
  st = go([U('甲', ['bellow'])], foe, null, null, st => { st.sides[1].mons[0].body.ember = st.sides[1].mons[1].body.ember = 8; }, 1); is('风箱骨', st.sides[1].mons.map(m => m.body.ember), [6, 4]);
  st = go([U('甲', ['bed', 'food', 'mother'])], foe, 'graft', [0, 3], null, 3); is('移植', [org(st, 1, 0, 2).para, life(st, 1, 0), st.sides[1].mons[1].body.spore > 0], [true, 54, true]);
  // 联动器官和刻印
  const W = (b, ...add) => ({ base: b, out: 'foe', add }), V = (n, o) => ({ name: n, life: 60, innate: [], organs: o }), one = (foeO, mine, card, at, pre, T) => go([V('甲', mine)], foeO, card, at, pre, T), spk = [V('靶前', [W('spike')]), V('靶后', [W('spike')])];
  const bag = (s, i, t, n) => st => { org(st, s, 0, i).bag[t] = n; }, B = (st, i, t) => org(st, 0, 0, i).bag[t];
  st = one(spk, [W('heater'), W('spike'), W('tough')], 'pos', [0, 1], bag(0, 1, 'neg', 1)); is('电热腺、硬骨', [B(st, 0, 'fire'), st.sides[0].mons[0].wall.armor], [1, 1]);
  st = one(spk, [W('humus'), W('oil')], 'fire', [0, 1]); is('腐殖腺', B(st, 0, 'spore'), 2);
  st = one(spk, [W('hypha'), W('bed'), W('food')], 'ripen', [0, -1], null); is('菌丝', B(st, 0, 'pos'), 0);
  st = go([V('甲', [W('hypha'), W('bed'), W('food')])], spk, 'ripen', [0, -1], null, 0); { const t = org(st, 0, 0, 3); t.bag.spore = 1; st.sides[0].hand = ['ripen']; L.play(st, N0(), 0, 0, 0, -1); is('菌丝', B(st, 0, 'pos'), 1); }
  st = one([V('靶', [W('dagger')])], [W('rimer')], null, null, st => { st.sides[0].mons[0].wall.armor = 5; }, 1); is('霜甲腺', B(st, 0, 'frost'), 2);
  st = one(spk, [W('crack')], 'chill', [0, -1], bag(1, 0, 'frost', 2)); is('裂冰骨', B(st, 0, 'hit'), 4);
  st = one(spk, [W('spike', 'back')], 'go', [0, 0]); is('后排', [life(st, 1, 0), life(st, 1, 1)], [60, 59]);
  st = one([V('靶', [null])], [W('spike', 'pierce')], 'go', [0, 0], st => { st.sides[1].mons[0].wall.armor = 5; }); is('穿透', [org(st, 0, 0, 0).cap, life(st, 1, 0)], [3, 59]);
  st = one(spk, [W('frost1', 'deep')], null, null, bag(1, 0, 'water', 1)); is('深寒', org(st, 1, 0, 0).bag.ice, 2);
  st = one(spk, [W('anode'), W('node', 'insul'), W('spike2')], null, null, null, 1); is('绝缘', [B(st, 1, 'pos'), B(st, 2, 'pos')], [0, 1]);
  st = one(spk, [W('spike2', 'supra')], 'pos', [0, 0], st => { const b = org(st, 0, 0, 0).bag; b.neg = 1; b.hit = 2; }); is('超导', life(st, 1, 0), 56);
  st = go([V('甲', [W('node', 'bud'), W('spike', 'husk')])], [V('靶', [W('hammer')])], null, null, st => { org(st, 1, 0, 0).bag.hit = 2; org(st, 0, 0, 1).bag.hit = 2; }, 1); is('孢壁', st.sides[1].mons[0].body.spore, 1);
  st = one([V('靶', [W('hammer')])], [W('node', 'bud')], null, null, bag(1, 0, 'hit', 2), 1); is('分株', st.sides[0].mons[0].organs.length, 2);
  st = one([V('靶', ['mine'].map(() => W('spike', 'pierce')))], [W('node', 'molt')], null, null, st => { const m = st.sides[0].mons[0]; m.body.life = 1; m.wall.armor = 7; org(st, 1, 0, 0).bag.hit = 2; }, 1); is('蜕壳', [life(st, 0, 0), st.sides[0].mons[0].wall.armor], [5, 0]);
  st = go([U('前', ['spike', 'node']), U('后', ['anode', 'oil'])], foe, 'shift', [1, 1], null); is('调换', org(st, 0, 0, 0).base, 'oil'); L.restore(st, 0); is('调换复原', [org(st, 0, 0, 0).base, org(st, 0, 1, 1).base], ['spike', 'oil']);
}
for (let i = 0; i < N; i++) fight(1 + Math.floor(rand() * 15), ['idle', 'random', 'greedy'][i % 3], stat);
console.log('场数', N, ' 结束标记样例', stat.overShape);
console.log('\n== 不变量和僵局 =='); if (!Object.keys(bad).length) console.log('全部通过'); for (const [k, v] of Object.entries(bad)) console.log(k, '×' + v.n, '\n   ' + v.eg.join('\n   '));
console.log('\n== 胜率和回合数（idle 是一张牌不出）=='); Object.keys(stat.res).sort().forEach(k => { const r = stat.res[k]; console.log(k.padEnd(16), '场', String(r.n).padStart(3), ' 胜', (100 * r.win / r.n).toFixed(0).padStart(3) + '%', ' 平均回合', (r.turns / r.n).toFixed(1), ' 最长', r.max); });
console.log('\n== 打出后局面不变的牌（次数/总次数）=='); Object.keys(stat.plays).sort().forEach(c => { const n = stat.noop[c] || 0; if (n) console.log(L.CARDS[c].n, n + '/' + stat.plays[c]); });
console.log('\n== 出场多次但战斗记录里从未出现的器官 =='); Object.keys(stat.seen).filter(n => stat.seen[n] >= 10 && !stat.fired[n]).forEach(n => console.log(n, '出场', stat.seen[n]));
process.exitCode = Object.keys(bad).length ? 1 : 0;
