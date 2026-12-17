// 机器人的操作：bot.js（曲线）和 trace.js（参考轨迹，#653）共用。只走玩家能点的接口。
// makeBot(g, DATA, opts) 返回 act()，每隔一段调一次。
// opts.pick 换装的看法（性格机器人，#194）：默认按件的分数；"rar" 只看稀有度（不管反应和分数）；
// "try" 研究连锁：先照默认，再在每层挑几件换上试跑一段（heatTry），拦得更多或赚得更多才留。
// opts.btal 点层主专精（上阵的层主有点数就按树的顺序点能点的）。默认不点，免得定型对照（golden）跟着变；后期存档用它。
module.exports = function makeBot(g, DATA, opts = {}) {
  const PICK = opts.pick || "score";
  const S = () => g.state;
  // 天赋树都是无损的：所有节点按价格从低到高点
  const RUNE_PRIO = DATA.runes.map(r => r.id);

  let regionT = 0, heatT = 0, tryT = -1e9;
  const retryT = {};
  function act() {
    const st = S();
    while (st.packs.length) g.openPack();
    // 优先点最便宜的可用符文（带轻微分支偏好）
    for (let guard = 0; guard < 20; guard++) {
      const avail = RUNE_PRIO
        .filter(id => g.canBuyRune(id))
        .map(id => ({ id, cost: g.runeCost(id), lv: g.runeLv(id) }))
        .sort((a, b) => a.cost - b.cost);
      if (!avail.length) break;
      g.buyRune(avail[0].id);
    }
    g.mergeAll();
    for (let r = 0; r < 3; r++) while (g.cubeMerge(r).ok) {}
    g.deployAll();
    if (opts.btal) for (const f of st.floors) {
      const b = f.boss && g.findBoss(f.boss); if (!b) continue;
      for (let guard = 0; guard < 50 && g.bossTalPoints(b) > 0; guard++) {
        const n = g.bossTree(b).find(x => g.canBossTal(b, x.id)); if (!n || !g.buyBossTal(b.uid, n.id).ok) break;
      }
    }
    // 符文：同名同档三合一，再按档位从高到低插进上阵装备的空孔
    for (const gl of (st.glyphs || []).slice()) if (g.findGlyph(gl.uid)) while (g.mergeGlyph(gl.uid).ok) {}
    for (const f of st.floors) for (const [kind, arr] of [["item", f.items], ["mob", f.mobs]]) for (const uid of arr) {
      const gear = uid && g.findGear(uid); if (!gear) continue;
      for (const gl of (st.glyphs || []).slice().sort((a, b) => b.t - a.t)) {
        if (g.usedSockets(gear) >= g.socketsOf(gear)) break;
        g.socketGlyph(gear.uid, gl.uid);
      }
    }
    if (PICK === "rar") byRarity(st);
    else {
      // 同名道具换上底数更高的（装备等级/稀有度）
      st.floors.forEach((f, fi) => f.items.forEach((uid, si) => {
        const cur = uid && g.findItem(uid); if (!cur) return;
        const better = st.items.filter(x => x.id === cur.id && !g.placeOf("item", x.uid) && g.itemSc(x) > g.itemSc(cur) * 1.05).sort((a, b) => g.itemSc(b) - g.itemSc(a))[0];
        if (better) g.install("item", better.uid, fi, si);
      }));
      st.floors.forEach((f, fi) => f.mobs.forEach((uid, si) => {
        const cur = uid && g.findMob(uid); if (!cur) return;
        const better = st.mobs.filter(x => !g.placeOf("mob", x.uid) && g.mobMax(x).atk > g.mobMax(cur).atk * 1.05).sort((a, b) => g.mobMax(b).atk - g.mobMax(a).atk)[0];
        if (better) g.install("mob", better.uid, fi, si);
      }));
      // opts.tryEvery（局内秒）：试装隔多久做一次；长局机器人每 15 秒操作一次，每次都试跑太慢
      if (PICK === "try" && !st.raid && st.time - tryT >= (opts.tryEvery || 0)) { tryT = st.time; trySwaps(st); }
    }
    for (const [i, id] of st.slots.entries()) {
      const available = st.skills.find(s => !st.slots.includes(s));
      if (!id && available) g.setSkill(i, available);
    }
    for (const b of st.bosses.slice()) {
      if (g.placeOf("boss", b.uid)) {
        while (g.feedBoss(b.uid).ok) {}
        while (g.levelBoss(b.uid).ok) {}
      }
    }
    // 换区：新区拦不住（近一分钟拦下不到一半）就退回上一区刷，过 5 分钟再试
    if (!st.raid) {
      const order = DATA.regions.map(r => r.id).filter(id => st.open.includes(id));
      const i = order.indexOf(st.region), rate = g.metrics().stopRate;
      if (st.time - regionT > 180 && rate < 50 && i > 0) { retryT[st.region] = st.time + 300; g.setRegion(order[i - 1]); regionT = st.time; }
      else if (st.time - regionT > 60 && rate >= 85 && i < order.length - 1 && st.time >= (retryT[order[i + 1]] || 0)) { g.setRegion(order[i + 1]); regionT = st.time; }
    }
    // 难度手动调：拦下九成五以上就往上开一级，不到八成五就降一级（半分钟最多动一次）
    if (!st.raid && st.time - heatT >= 30) {
      const h = g.heatOf(st.region), hm = g.heatMaxOf(st.region), rate = g.metrics().stopRate;
      if (rate < 85 && h > 0) { g.setHeat(h - 1); heatT = st.time; }
      else if (rate >= 95 && h < hm) { g.setHeat(h + 1); heatT = st.time; }
    }
    if (g.raidReady() && !st.cleared.includes(st.region)) g.startRaid();
  }
  // 只看稀有度：每个格位换上没上阵的、稀有度更高的那件（同稀有度不换）
  function byRarity(st) {
    for (const [kind, list, find] of [["item", "items", g.findItem], ["mob", "mobs", g.findMob]]) {
      st.floors.forEach((f, fi) => f[list].forEach((uid, si) => {
        const cur = uid && find(uid), r0 = cur ? cur.rar || 0 : -1;
        const best = st[list].filter(x => !g.placeOf(kind, x.uid) && (x.rar || 0) > r0).sort((a, b) => (b.rar || 0) - (a.rar || 0))[0];
        if (best) g.install(kind, best.uid, fi, si);
      }));
    }
  }
  // 研究连锁：随机挑几个格位，拿仓库里分数靠前、和格位里不同名的几件轮流换上，用 heatTry 试跑同一难度
  let tryRng = (opts.seed || 1) >>> 0;
  const rnd = n => { tryRng = (tryRng * 1103515245 + 12345) >>> 0; return tryRng % n; };
  function trySwaps(st) {
    const n = g.heatOf(st.region), score = r => r.rate * 1e12 + r.magicPerMin;
    const slots = [];
    st.floors.forEach((f, fi) => { f.items.forEach((u, si) => slots.push(["item", fi, si])); f.mobs.forEach((u, si) => slots.push(["mob", fi, si])); });
    for (let k = 0; k < Math.min(opts.tries || 3, slots.length); k++) {
      const [kind, fi, si] = slots.splice(rnd(slots.length), 1)[0];
      const fl = S().floors[fi], cur = kind === "item" ? fl.items[si] : fl.mobs[si];
      const curObj = cur && (kind === "item" ? g.findItem(cur) : g.findMob(cur));
      const cands = (g.shelf(fi, kind, si, false).list || []).filter(o => o.fi == null).map(o => kind === "item" ? g.findItem(o.uid) : g.findMob(o.uid)).filter(o => o && (!curObj || o.id !== curObj.id)).slice(0, 3);
      if (!cands.length) continue;
      let best = cur, bestS = score(g.heatTry(n));
      for (const c of cands) {
        if (!g.install(kind, c.uid, fi, si).ok) continue;
        const sc = score(g.heatTry(n));
        if (sc > bestS) { bestS = sc; best = c.uid; }
      }
      const now = kind === "item" ? S().floors[fi].items[si] : S().floors[fi].mobs[si];
      if (best && now !== best) g.install(kind, best, fi, si);
      else if (!best && now) g.uninstall(kind, now);
    }
  }
  return act;
};
