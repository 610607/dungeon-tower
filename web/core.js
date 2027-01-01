// tower 的规则在 Rust 里（core/，编成 WebAssembly）。这一层是垫片：界面照旧用 G.xxx(...)，
// 名字和参数和原来的 engine.js 一样。操作走 wasm 的 cmd，算数的查询走 q，
// 只是查找的（按 uid 找东西、在哪一格、读局面里的一个数）在这里对着局面找。
// 局面 G.state 是 wasm 给的一份 JSON，推进或操作以后按 uid 并进原来的对象里，界面拿着的对象一直有效。
// 用法：先 await TowerEngine.init(wasm 字节)（node 里可用 initSync），再 createGame(DATA, saved, opts)。
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TowerEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  let W = null;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const bind = inst => { W = inst.exports; };
  async function init(bytes) { const { instance } = await WebAssembly.instantiate(bytes, {}); bind(instance); }
  function initSync(bytes) { bind(new WebAssembly.Instance(new WebAssembly.Module(bytes), {})); }
  function raw(req) {
    const b = enc.encode(typeof req === "string" ? req : JSON.stringify(req));
    const p = W.tw_alloc(b.length);
    new Uint8Array(W.memory.buffer, p, b.length).set(b);
    const n = W.tw_call(p, b.length);
    return dec.decode(new Uint8Array(W.memory.buffer, W.tw_out(), n));
  }
  // Rust 把无穷大、NaN 写成字符串
  const NUMS = { Infinity: Infinity, "-Infinity": -Infinity, NaN: NaN };
  const revive = (k, v) => typeof v === "string" && v in NUMS ? NUMS[v] : v;
  // 金币是大数，核心写成字符串 "<整数>e<指数>"（#180）；界面当普通的数用
  const BIG = { magic: 1, totalMagic: 1 };
  const reviveS = (k, v) => typeof v === "string" && BIG[k] ? Number(v) : v;
  const arg = v => v === undefined ? null : v;

  // 新局面并进旧对象：实体按 uid（没有就按 id）认，其余按位置和键；界面手里的引用不失效
  function keyOf(o) { return o && typeof o === "object" ? (o.uid !== undefined ? "u" + o.uid : o.id !== undefined && typeof o.id !== "object" ? "i" + o.id : null) : null; }
  function merge(old, nw) {
    if (nw === null || typeof nw !== "object" || old === null || typeof old !== "object" || Array.isArray(old) !== Array.isArray(nw)) return nw;
    if (Array.isArray(nw)) {
      let byKey = null;
      for (const o of old) { const k = keyOf(o); if (k) (byKey ||= new Map()).set(k, o); }
      const out = nw.map((v, i) => { const k = keyOf(v); const o = k && byKey ? byKey.get(k) : (keyOf(old[i]) ? undefined : old[i]); return o !== undefined ? merge(o, v) : v; });
      old.length = 0; for (const v of out) old.push(v);
      return old;
    }
    for (const k in old) if (!(k in nw)) delete old[k];
    for (const k in nw) old[k] = merge(old[k], nw[k]);
    return old;
  }

  function createGame(DATA, saved, opts) {
    if (!W) throw new Error("TowerEngine.init first");
    opts = opts || {};
    const B = DATA.balance;
    const byId = l => Object.fromEntries(l.map(x => [x.id, x]));
    const ITEMS = byId(DATA.items), MOBS = byId(DATA.mobs), BOSSES = byId(DATA.bosses);
    const KINDS = byId(DATA.kinds), REGIONS = byId(DATA.regions), SKILLS = byId(DATA.skills);
    const RUNES = byId(DATA.runes || []);
    const recruitable = k => k && !k.ransom_x;
    for (const k of DATA.kinds) if (recruitable(k) && !MOBS[k.id]) MOBS[k.id] = { id: k.id, from: k.id, elem: k.elem || "blade", hp: k.hp * (B.side_x || 1), sp: k.sp * (B.side_x || 1), atk: k.atk * (B.side_x || 1), aspd: k.aspd, armor: k.armor || 0, traits: (k.traits || []).filter(t => t.startsWith("res_")), skill: { id: k.id }, revive: 1, say: [], innate: [] };
    const AFFIX = byId(DATA.affixes), REACTIONS = byId(DATA.reactions), RARE = byId(DATA.rare_defs || []), PERSONAS = byId(DATA.personas || []);
    const BT = Object.fromEntries((DATA.boss_tree || []).map(n => [n.id, n]));
    const OWN_POS = [[1, 0], [2, 0], [2, -1]];
    const TAGS = byId(DATA.tags || []), FEATS = DATA.feats || {};
    const SOCK = { do: "do", if: "if", when: "mod", who: "mod" };
    const AUTO_FEATS = ["auto_merge", "auto_socket", "auto_raid", "auto_region"];

    // ---------- 和 wasm 来回 ----------
    const seed = (opts.seed ?? Date.now()) >>> 0;
    const now0 = opts.now ?? Date.now();
    const made = JSON.parse(raw({ op: "new", data: JSON.stringify(DATA), seed, saved: saved == null ? null : typeof saved === "string" ? saved : JSON.stringify(saved), now: now0, defer: !!opts.defer }));
    if (!made.ok) throw new Error(made.err || "tower core");
    const gid = made.g;
    if (opts.cardLab) {
      const seeded = JSON.parse(raw({ op: "cmd", g: gid, name: "seedCardLab", args: [] }));
      if (!seeded.ok) throw new Error("card-lab WASM");
    }
    let lastLoadErr = made.loadErr || null;
    const call = req => raw(Object.assign(req, { g: gid }));
    // 推进攒着，到要读局面、查询或操作时一次推完
    // 推完不马上并：拿着对象跨过推进的，先读一次 G.state（或任何查找）再看对象里的数
    // opts.lag（毫秒，网页用）：只是推进了的话，局面最多这么久并一次；操作、写回以后马上并
    const lag = opts.lag || 0, clock = () => typeof performance !== "undefined" ? performance.now() : Date.now();
    let editingSockets = false, pend = 0, pendDt = 0.1, stale = 2, S = null, whole = false, at = -1e9;
    // fxNew：推进或操作过以后才可能有新的效果；没有就不去问 wasm（网页每帧都来取一次）
    let fxNew = true;
    function flush() { if (pend) { call({ op: "step", n: pend, dt: pendDt, editingSockets }); pend = 0; stale = Math.max(stale, 1); memo.clear(); fxNew = true; } }
    function state() {
      flush();
      if (stale === 2 || (stale === 1 && (!lag || clock() - at >= lag))) {
        at = clock();
        // 平时只拿变了的顶层键（道具栏这些大块多数帧没变）；第一次和整份写回以后拿整份
        if (!S || whole) { const nw = JSON.parse(call({ op: "state" }), reviveS); S = S ? merge(S, nw) : nw; whole = false; }
        else {
          const d = JSON.parse(call({ op: "diff" }), reviveS);
          for (const k in d.set) S[k] = merge(S[k], d.set[k]);
          for (const k of d.del) delete S[k];
          // 实体列表：只并变了的实体，再按新的先后排
          for (const k in d.arr) {
            const { keys, set } = d.arr[k], old = S[k] || (S[k] = []), by = new Map();
            for (const o of old) by.set(keyOf(o), o);
            const out = keys.map(key => key in set ? (by.has(key) ? merge(by.get(key), set[key]) : set[key]) : by.get(key));
            old.length = 0; for (const o of out) old.push(o);
          }
        }
        stale = 0;
      }
      return S;
    }
    // 操作以后马上并一次局面：界面常常拿着操作前的对象接着读
    const changed = () => { stale = 2; memo.clear(); fxNew = true; if (S) state(); };
    // 写入守卫：牌桌把它设成“交易机不在写入中就拒绝”，页面绕过交易门改局面会当场报错
    let guard = null;
    const cmd = name => (...a) => { if (guard) guard(name, a); flush(); const r = JSON.parse(call({ op: "cmd", name, args: a.map(arg) }), revive); changed(); if (r && r.err === "preset_wait" && opts.onBlocked) opts.onBlocked(r.err); if (LOG && !QUIET[name]) note(name, { ok: !(r && r.ok === false), a: a.filter(x => x == null || typeof x !== "object") }); return r; };
    // 行为记录（#193）：opts.log 为真时记每次操作，另可记“回来”“翻页”这类记号（logMark），只在局面外面，不进存档。
    // 一行：t 局内秒，k 操作或记号，其余是参数；snap 是局面摘要（区、档、星、拦截率、金币）。
    const LOG = opts.log ? [] : null, LOG_MAX = opts.logMax || 5000;
    const QUIET = { markSeen: 1, markAllSeen: 1, setCoach: 1, clearOffline: 1, setCostumes: 1 };
    function note(k, o) { LOG.push(Object.assign({ t: +S.time.toFixed(1), k }, o)); if (LOG.length > LOG_MAX) LOG.splice(0, LOG.length - LOG_MAX); }
    function snap() { const s = state(), m = q("metrics"); return { reg: s.region, tier: s.tier || 0, star: heatOf(s.region), stop: m.stopRate, gold: s.magic, mpm: m.magicPerMin }; }
    function logMark(k, o) { if (LOG) note(k, Object.assign({ snap: snap() }, o || {})); }
    // 查询只看局面和参数：局面没动（没推进、没操作）时同样的问法直接用上次的答案。对象参数按对象本身认
    const memo = new Map(), objId = new WeakMap();
    let objN = 0;
    const askKey = (name, a) => name + "|" + a.map(x => x && typeof x === "object" ? "#" + (objId.get(x) || (objId.set(x, ++objN), objN)) : JSON.stringify(x)).join("|");
    const q = (name, ...a) => {
      flush();
      const k = askKey(name, a);
      if (memo.has(k)) return memo.get(k);
      const r = JSON.parse(call({ op: "q", name, args: a.map(arg) }), revive);
      memo.set(k, r);
      return r;
    };

    function step(dt) { if (dt !== pendDt) { flush(); pendDt = dt; } pend++; }
    // Unlike a state() read, this leaves the inventory diff pending. Only
    // the resource total in the battle projection uses the large-number codec.
    function battleView(fi) {
      if (!Number.isSafeInteger(fi) || fi < 0) return null;
      flush();
      const view = JSON.parse(call({ op: "battle", fi }));
      if (view && typeof view.magic === "string") view.magic = Number(view.magic);
      return view;
    }
    function drainFx() { flush(); if (!fxNew) return []; fxNew = false; return JSON.parse(call({ op: "fx" })); }
    // 事实记录（docs/facts.md）：开着时规则里每件事记一条，回放和演出读。默认关，不影响局面。
    function setTrace(on) { flush(); call({ op: "trace_on", on: on !== false }); }
    function drainTrace() { flush(); return JSON.parse(call({ op: "trace" })); }
    function exportSave(now) { flush(); const s = call({ op: "save", now: now ?? Date.now() }); changed(); return s; }
    // 读档。离线的时间照在线规则推进（docs/design/24-offline.md）：默认读档时一次推完；
    // opts.defer 为真只记下要推进多久，之后一段段调 catchUp(秒)（返回还剩几秒游戏时间），界面好显示进度。
    function loadSave(r, now, opts) { flush(); const res = JSON.parse(call({ op: "load", raw: typeof r === "string" ? r : JSON.stringify(r), now: now ?? Date.now(), defer: !!(opts && opts.defer) })); lastLoadErr = res.err || null; changed(); return res.ok; }
    function catchUp(secs) { flush(); const r = JSON.parse(call({ op: "cmd", name: "catchUp", args: secs == null ? [] : [secs] }), revive); whole = true; changed(); return r.left; }
    // 测试和调试用：直接改局面，改完整份写回 Rust
    function edit(fn) { flush(); stale = 2; const s = state(); fn(s); const r = JSON.parse(call({ op: "put", S: s })); if (!r.ok) throw new Error(r.err); whole = true; changed(); return s; }
    function free() { call({ op: "free" }); }

    // ---------- 查找（对着局面） ----------
    const st = () => state();
    const findItem = uid => st().items.find(x => x.uid === uid) || null;
    const findMob = uid => st().mobs.find(x => x.uid === uid) || (st().bodies || []).find(x => x.uid === uid) || null;
    const findBoss = uid => st().bosses.find(x => x.uid === uid) || null;
    const findGear = uid => findItem(uid) || findMob(uid);
    const findGlyph = uid => (st().glyphs || []).find(x => x.uid === uid) || null;
    const findJail = id => (st().jail || []).find(e => e.id === id) || null;
    const ownMob = m => (m && m.body && st().mobs.find(x => x.uid === m.body)) || m;
    const gearKind = g => st().mobs.includes(g) || (g && g.body) ? "mob" : "item";
    function placeOf(kind, uid) {
      const s = st();
      for (let fi = 0; fi < s.floors.length; fi++) {
        const f = s.floors[fi];
        if (kind === "item") { const si = f.items.indexOf(uid); if (si >= 0) return { fi, si }; }
        if (kind === "mob") { const si = f.mobs.indexOf(uid); if (si >= 0) return { fi, si }; }
        if (kind === "boss" && f.boss === uid) return { fi, si: 0 };
      }
      return null;
    }
    const region = () => REGIONS[st().region];
    const heatOf = rid => (st().heat && st().heat[rid]) || 0;
    const heatMaxOf = rid => (st().heatMax && st().heatMax[rid]) || 0;
    const stopsIn = rid => (st().stopsIn && st().stopsIn[rid]) || 0;
    // 营地：每区选一处，来的职业和掉落用它的（空的用地区自己的）
    const campDef = (rid, c) => (REGIONS[rid]?.camps || []).find(x => x.id === c);
    const campOf = rid => { const c = st().camp && st().camp[rid]; return campDef(rid, c) ? c : null; };
    const campOpen = (rid, c) => { const d = campDef(rid, c); return !!d && (d.open == null || heatMaxOf(rid) >= d.open); };
    const kindsIn = rid => { const d = campDef(rid, campOf(rid)); return d && d.kinds && d.kinds.length ? d.kinds : REGIONS[rid].kinds; };
    const poolIn = rid => { const d = campDef(rid, campOf(rid)); return d && d.pool && d.pool.length ? d.pool : REGIONS[rid].pool; };
    const nodeLv = id => (st().runes && st().runes[id]) || 0;
    const raidNeed = rid => REGIONS[rid].raid_stops || 0;
    const rosterNeed = r => Math.pow(3, r + 1);
    const heroOf = kind => DATA.bosses.find(b => b.from === kind) || null;
    const btLv = (b, id) => (b && b.tal && b.tal[id]) || 0;
    function bossTree(b) {
      const own = ((b && BOSSES[b.id].own) || []).map((id, i) => Object.assign({ id, branch: "own", pos: OWN_POS[i] }, DATA.boss_own[id], i ? { req: { [BOSSES[b.id].own[i - 1]]: 1 } } : {}));
      return [...(DATA.boss_tree || []), ...own];
    }
    const btNode = (b, id) => BT[id] || (b && bossTree(b).find(n => n.id === id)) || null;
    const formIdOf = m => m && st().mform && st().mform[m.id];
    const formOf = m => m && formIdOf(m) && (MOBS[m.id].forms || []).find(f => f.id === formIdOf(m)) || null;
    const mobRar = m => m.rar ?? Math.min(3, (m.star || 1) - 1);
    const isMobObj = o => !!(o && MOBS[o.id] && !ITEMS[o.id] && !BOSSES[o.id]);
    const recOf = (o, need) => { o = o && ownMob(o); const r = !o ? {} : isMobObj(o) ? (st().mrec || {})[o.id] || {} : o.rec || {}; return r[need.key] || 0; };
    const sayW = sy => { const w = B.say_w || {}; return (sy.self && w[sy.at + "_self"]) || w[sy.at] || 1; };
    const awTier = b => q("awTier", b);
    const awOf = b => (BOSSES[b.id].aw || [])[awTier(b) - 1] || null;
    const mobInnate = m => { m = ownMob(m); const r = mobRar(m); return B.innate_stack ? (MOBS[m.id].innate || []).slice(0, r).flat() : (r > 0 && (MOBS[m.id].innate || [])[r - 1]) || []; };
    const mobSays = m => { m = ownMob(m); if (B.n_mob_say === false && mobRar(m) === 0 && !formOf(m)) return []; return ((formOf(m) && formOf(m).say) || MOBS[m.id].say || []).concat(mobInnate(m)); };
    function bossSays(b) {
      const d = BOSSES[b.id], a = awOf(b);
      const sk = (a && a.say) || d.say || [];
      const s2 = btLv(b, "skill2") > 0 ? (d.skill2.say || []) : [];
      // 点亮的专精节点（#235）
      const sp = (d.spec || []).filter(n => btLv(b, n.id) > 0).flatMap(n => n.say || []);
      return sk.concat(s2, sp);
    }
    function huntInfo(rid) {
      const s = st(), options = (REGIONS[rid] ? poolIn(rid) : []).filter(([kind]) => kind === "item" || kind === "mob").map(([kind, id]) => kind + ":" + id);
      const key = s.huntTargets?.[rid] || "";
      // 营地特色之外，列出本区来客偏好的公共掉落，仍受起始地区限制。
      const kinds = [...new Set(REGIONS[rid] ? kindsIn(rid) : [])];
      const preferred = id => kinds.filter(k => B.source_pool?.[k]?.[0].includes(id));
      const regionIndex = id => DATA.regions.findIndex(r => r.id === id);
      for (const [kind,id] of DATA.drop_common || []) {
        if (!preferred(id).length || options.includes(kind+":"+id)) continue;
        const def = kind === "item" ? ITEMS[id] : kind === "mob" ? MOBS[id] : null;
        if (def && regionIndex(def.drop_from) <= regionIndex(rid)) options.push(kind+":"+id);
      }
      const sources = key ? preferred(key.split(":")[1]) : [];
      return { options, key, sources, count: s.finds?.[rid]?.[key] || 0, misses: s.huntMisses?.[rid]?.[key] || 0 };
    }
    function regionInfo(id) {
      const R = REGIONS[id], s = st();
      const kinds = [...new Set(kindsIn(id))].map(k => KINDS[k]);
      return { id, scale: R.scale, bounty: R.bounty, packCd: R.pack_cd, packP: R.pack_p ?? B.pack_base_p, party: R.party, unlock: R.unlock, kinds: kinds.map(k => k.id), traits: [...new Set(kinds.flatMap(k => k.traits || []))], skills: [...new Set(kinds.flatMap(k => (k.act || []).map(a => a.id).filter(Boolean)))], open: s.open.includes(id), cleared: s.cleared.includes(id), raid: R.raid, raidBoss: R.raid_boss, pool: poolIn(id) };
    }
    const floorIx = fl => { const i = st().floors.indexOf(fl); return i >= 0 ? i : fl && fl.depth ? fl.depth - 1 : -1; };
    const objs = (find, l) => l.map(find).filter(Boolean);
    const who = m => m && m.uid !== undefined ? m : m && m.id;

    return {
      DATA, ITEMS, MOBS, BOSSES, KINDS, REGIONS, SKILLS, AFFIX, REACTIONS, RARE, PERSONAS, RUNES, BT, TAGS, FEATS, SOCK, AUTO_FEATS,
      get state() { return state(); },
      get commandGuard() { return guard; }, set commandGuard(f) { guard = f; },
      cardCollection(spec = {}) { flush(); return JSON.parse(call({ op: "q", name: "cardCollection", args: [spec] })); },
      warehouseProjection(request) { flush(); return JSON.parse(call({ op: "q", name: "warehouseProjection", args: [request] })); },
      warehouseFacets() { flush(); return JSON.parse(call({ op: "q", name: "warehouseFacets", args: [] })); },
      compareProjected(pair) { return JSON.parse(call({ op: "q", name: "compareProjected", args: [pair] })); },
      moveHand(plan) { flush(); return JSON.parse(call({ op: "q", name: "moveHand", args: [plan] })); },
      // 传了存档却没读成（版本不对或档坏了），开的是新局
      loaded: !!made.loaded,
      // 没读成的原因（文字键 err.save.*），读成或没给存档是 null
      get loadErr() { return lastLoadErr; },
      setSocketEditing(on) { if (editingSockets !== on) { flush(); editingSockets = on; } },
      step, battleView, drainFx, setTrace, drainTrace, exportSave, loadSave, catchUp, edit, free,
      // 行为记录（opts.log）
      logMark, logGet: () => LOG ? LOG.slice() : [], logPut: l => { if (LOG && Array.isArray(l)) { LOG.length = 0; LOG.push(...l.slice(-LOG_MAX)); } },
      // 查找
      region, findItem, findMob, findGear, gearKind, findBoss, findGlyph, findJail, placeOf, ownMob, heatOf, heatMaxOf, stopsIn, campOf, campOpen, kindsIn, poolIn, nodeLv, raidNeed, rosterNeed, heroOf,
      btLv, bossTree, btNode, formIdOf, formOf, recOf, sayW, awTier, awOf, mobInnate, mobSays, bossSays, huntInfo, regionInfo,
      troopSize: m => 1 + Math.min(2, mobRar(m)),
      // 查询（Rust 算）
      itemSc: it => q("itemSc", it), mobMax: m => q("mobMax", m), bossMax: b => q("bossMax", b), power: (kind, o) => o ? q("power", kind, o.uid) : 0,
      socketsOf: g => q("socketsOf", g), usedSockets: g => q("usedSockets", g), openSlots: g => q("openSlots", g), ilvlUpCost: o => q("ilvlUpCost", o),
      canBuyRune: id => q("canBuyRune", id), runeCost: id => q("runeCost", id), runeReqOk: id => q("runeReqOk", id), runeOpen: id => q("runeOpen", id),
      runeLv: s => q("runeLv", s), statSum: s => q("statSum", s), statMax: s => q("statMax", s), statOf: id => q("statOf", id), unlocked: s => q("unlocked", s),
      autoOn: id => q("autoOn", id), featOpen: id => q("featOpen", id), autoScrapCap: () => q("autoScrapCap"), autoScrapMax: () => q("autoScrapMax"), tierMax: () => q("tierMax"), cubeNeed: k => q("cubeNeed", k), pw: () => q("pw"),
      awCost: b => b ? q("awCost", b.uid) : null, bossTalPoints: b => b ? q("bossTalPoints", b.uid) : 0, bossTalReqOk: (b, id) => q("bossTalReqOk", b && b.uid, id), canBossTal: (b, id) => !!b && q("canBossTal", b.uid, id),
      bossSoulsNeed: b => q("bossSoulsNeed", b), bossXpNeed: b => q("bossXpNeed", b), feedValue: b => q("feedValue", b),
      captureOpen: () => q("captureOpen"), recruitOpen: () => q("recruitOpen"), leaderOpen: () => q("leaderOpen"), leaderStats: id => q("leaderStats", id), recruitStats: id => q("recruitStats", id), jailCap: () => q("jailCap"),
      cubeMergeable: (r, k) => objs(k === "mob" ? findMob : findItem, q("cubeMergeable", r, k)), cubeOdds: (r, k) => q("cubeOdds", r, k),
      deployCount: () => q("deployCount"), digCost: () => q("digCost"), itemSlotCost: fl => q("itemSlotCost", floorIx(fl)), mobSlotCost: fl => q("mobSlotCost", floorIx(fl)),
      bossFood: uid => objs(findBoss, q("bossFood", uid)), mergeable: uid => objs(findItem, q("mergeable", uid)), mobMergeable: uid => objs(findMob, q("mobMergeable", uid)),
      floorClear: fl => q("floorClear", floorIx(fl)), formOpen: (m, f) => q("formOpen", who(m), f && f.id),
      goalBonus: rid => q("goalBonus", rid), goalTier: (rid, k) => q("goalTier", rid, k), heatCapOf: rid => q("heatCapOf", rid), nextLadder: rid => q("nextLadder", rid),
      metrics: () => q("metrics"), heatTry: n => q("heatTry", n), floorStatus: fi => q("floorStatus", fi), floorReport: fi => q("floorReport", fi), presets: () => q("presets"), shelf: (fi, kind, si, better) => q("shelf", fi, kind, si, better), autoPick: fi => q("autoPick", fi), goals: (fi, only) => q("goals", fi, only), compare: (k, a, b) => q("compare", k, a, b), upTarget: (k, uid, fi) => q("upTarget", k, uid, fi), scrapPreview: (r, k) => q("scrapPreview", r, k), floorPower: fi => q("floorPower", fi), digLock: () => q("digLock"), runesAffordable: () => q("runesAffordable"), raidReady: () => q("raidReady"), ilvlTarget: () => q("ilvlTarget"), itemCd: it => q("itemCd", it),
      ransomOf: e => q("ransomOf", e), recruitCost: e => q("recruitCost", e), scrapValue: it => q("scrapValue", it), scrapSum: list => q("scrapSum", list), scrapMagic: it => q("scrapMagic", it),
      scrapMobValue: m => q("scrapMobValue", m), scrapMobMagic: m => q("scrapMobMagic", m), magicPerSec: () => q("magicPerSec"),
      // 操作（Rust 做）
      openPack: cmd("openPack"), buyRune: cmd("buyRune"), mergeAll: cmd("mergeAll"), cubeMerge: cmd("cubeMerge"), deployAll: cmd("deployAll"), autoFill: cmd("autoFill"),
      encounterLab: cmd("encounterLab"), cardWork: cmd("cardWork"), restLab: cmd("restLab"), placeCard: cmd("placeCard"), unitHealth: () => q("unitHealth"), install: cmd("install"), uninstall: cmd("uninstall"), refine: cmd("refine"), takeAim: cmd("takeAim"), transferGlyph: cmd("transferGlyph"), socketGlyph: cmd("socketGlyph"), unsocketGlyph: cmd("unsocketGlyph"), scrapGlyph: cmd("scrapGlyph"),
      scrap: cmd("scrap"), scrapMob: cmd("scrapMob"), scrapAll: cmd("scrapAll"), merge: cmd("merge"), mergeMob: cmd("mergeMob"), raiseIlvl: cmd("raiseIlvl"),
      buySlot: cmd("buySlot"), dig: cmd("dig"), buySkillSlot: cmd("buySkillSlot"), setSkill: cmd("setSkill"), feedBoss: cmd("feedBoss"), levelBoss: cmd("levelBoss"),
      buyBossTal: cmd("buyBossTal"), resetBossTal: cmd("resetBossTal"),
      // 专精重配（#235，docs/spec-api.md）：改草稿不影响战斗，应用才生效
      specAdd: cmd("specAdd"), specSub: cmd("specSub"), specClear: cmd("specClear"), specUndo: cmd("specUndo"), specCancel: cmd("specCancel"), specApply: cmd("specApply"), specSwap: cmd("specSwap"), specPick: cmd("specPick"),
      presetSave: cmd("presetSave"), presetName: cmd("presetName"), presetPlan: cmd("presetPlan"), presetSwitch: cmd("presetSwitch"), presetCancel: cmd("presetCancel"),
      specDraft: b => b ? q("specDraft", b.uid) : null, specSubPreview: (b, id) => b ? q("specSubPreview", b.uid, id) : null, setForm: (m, id) => cmd("setForm")(typeof m === "object" && m ? m.uid : m, id), awaken: cmd("awaken"),
      watchVisitor: cmd("watchVisitor"), jailFilter: cmd("jailFilter"), convertLeader: cmd("convertLeader"), contract: cmd("contract"),
      recruit: cmd("recruit"), release: cmd("release"), setHeat: cmd("setHeat"), setTier: cmd("setTier"), setAutoOpen: cmd("setAutoOpen"), setAutoScrap: cmd("setAutoScrap"), setAutoFeat: cmd("setAutoFeat"),
      setHunt: cmd("setHunt"), lockItem: cmd("lockItem"), junkItem: cmd("junkItem"), markSeen: cmd("markSeen"), markAllSeen: cmd("markAllSeen"), setRegion: cmd("setRegion"), setCamp: cmd("setCamp"), startRaid: cmd("startRaid"),
      // 界面自己的记号（教学提示、离线弹窗、换装），存在局面里跟存档走
      setCoach: cmd("setCoach"), clearOffline: cmd("clearOffline"), setCostumes: cmd("setCostumes"),
    };
  }
  return { init, initSync, createGame };
});
