// 定型对照（换芯以后代替和 engine.js 的对照）：Rust 核心同一个种子、同一串操作（机器人照常操作，另外每次随手点几下，
// 界面用到的查询都问一遍，中途存档、读回），每分钟把整份局面和这一分钟里所有操作、查询的结果算一个指纹，
// 和 playtest/golden.json 逐个比。这份指纹 12-13 换芯时记下，当时和 engine.js 逐项一致（swap.test.js，见 docs/writeback.md）。
// 有意改玩法、改数值时指纹会变：确认是想要的变化后 GOLDEN_BLESS=1 重记，合并请求里写明为什么变。
// node --test playtest/golden.test.js
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/tower.json"), "utf8"));
const RS = require("./core.js");
const GOLDEN = path.join(__dirname, "golden.json");
const policy = require("./policy.js");

// 比较用：实体换成 uid，非有限数换成字符串
const norm = v => v === undefined ? "undefined" : JSON.parse(JSON.stringify(v, (k, x) => typeof x === "number" && !isFinite(x) ? String(x) : x));
const ent = v => v && typeof v === "object" && !Array.isArray(v) && v.uid !== undefined ? { uid: v.uid } : v;
const normRes = v => norm(Array.isArray(v) ? v.map(ent) : ent(v));
const clean = s => { const o = norm(s); delete o.lastSeen; return o; };
// 键排好序再算（和并进对象的先后无关）；空对象、null 当作没有
const canon = v => {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v).sort()) { const x = v[k]; if (x === null || x === undefined || (typeof x === "object" && !Array.isArray(x) && !Object.keys(x).length)) continue; o[k] = canon(x); } return o; }
  return v;
};
// FNV-1a 64 位
const fnv = (h, text) => { for (let i = 0; i < text.length; i++) { h ^= BigInt(text.charCodeAt(i)); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; } return h; };
const FNV0 = 0xcbf29ce484222325n;

function run(seed, minutes, per) {
  const now0 = 1e12;
  const games = [RS.createGame(DATA, null, { seed, now: now0 })];
  const marks = [];
  let h = FNV0;
  const acts = games.map(g => policy(g, DATA));
  let x = (seed * 2654435761 >>> 0) || 1;
  const r = n => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; };
  const one = a => a.length ? a[r(a.length)] : undefined;
  // 参数描述：{ e: [种类, uid] } 在每一局里各自换成局面里的对象
  const S = () => games[0].state;
  const uids = l => (l || []).map(o => o.uid).concat([987654]);
  const ent = k => { const l = k === "item" ? S().items : k === "mob" ? S().mobs : k === "boss" ? S().bosses : k === "glyph" ? S().glyphs : (S().jail || []); const o = one(l); return o ? { e: [k, k === "jail" ? o.id : o.uid] } : null; };
  const resolve = (g, a) => {
    if (a && typeof a === "object" && a.e) { const [k, u] = a.e; return k === "item" ? g.findItem(u) : k === "mob" ? g.findMob(u) : k === "boss" ? g.findBoss(u) : k === "glyph" ? g.findGlyph(u) : g.findJail(u); }
    if (a && typeof a === "object" && a.floor !== undefined) return g.state.floors[a.floor];
    if (a && typeof a === "object" && a.form) return (g.MOBS[a.form[0]].forms || []).find(f => f.id === a.form[1]);
    if (a && typeof a === "object" && a.aff) { const o = g.findGear(a.aff[0]); return o && o.affixes[a.aff[1]]; }
    return a;
  };
  const gearE = () => one([ent("item"), ent("mob")].filter(Boolean)) || null;
  const regions = DATA.regions.map(x => x.id), runes = DATA.runes.map(x => x.id).concat(["slot_cap", "legion_hp", "nope"]);
  const stats = ["legion_atk", "drop_rate", "auto_scrap", "sock_item", "pack_stash", "nope"];
  const forms = DATA.mobs.flatMap(m => (m.forms || []).map(f => [m.id, f.id]));
  const own = () => S().bosses.flatMap(b => (DATA.bosses.find(d => d.id === b.id).own || []));
  const talIds = () => (DATA.boss_tree || []).map(n => n.id).concat(own(), ["nope"]);
  const kinds = ["item", "mob", "boss"];
  const C = {
    openPack: () => [], buyRune: () => [one(runes)], mergeAll: () => [], cubeMerge: () => [r(4), one(["item", "mob"])], deployAll: () => [], autoFill: () => [one(kinds)],
    install: () => { const k = one(kinds); const p = k === "item" ? S().items : k === "mob" ? S().mobs : S().bosses; return [k, one(uids(p)), r(S().floors.length + 1), r(5)]; },
    uninstall: () => { const k = one(kinds); const p = k === "item" ? S().items : k === "mob" ? S().mobs : S().bosses; return [k, one(uids(p))]; },
    mergeGlyph: () => [one(uids(S().glyphs))], socketGlyph: () => [one(uids(S().items).concat(uids(S().mobs))), one(uids(S().glyphs))],
    unsocketGlyph: () => [one(uids(S().items).concat(uids(S().mobs))), r(4)], scrapGlyph: () => [one(uids(S().glyphs))],
    scrap: () => [one(uids(S().items))], scrapMob: () => [one(uids(S().mobs))], scrapAll: () => [r(3), one(["item", "mob", undefined])],
    merge: () => [one(uids(S().items))], mergeMob: () => [one(uids(S().mobs))],
    reroll: () => [one(uids(S().items).concat(uids(S().mobs))), r(4)], reforge: () => [one(uids(S().items).concat(uids(S().mobs))), r(4)], raiseIlvl: () => [one(uids(S().items).concat(uids(S().mobs)))],
    buySlot: () => [r(4), one(["item", "mob"])], dig: () => [], buySkillSlot: () => [],
    setSkill: () => [r(S().slots.length + 1), one(S().skills.concat([null, "nope"]))],
    feedBoss: () => [one(uids(S().bosses))], levelBoss: () => [one(uids(S().bosses))],
    buyBossTal: () => [one(uids(S().bosses)), one(talIds())], resetBossTal: () => [one(uids(S().bosses))],
    setForm: () => { const f = one(forms); return r(2) ? [one(uids(S().mobs)), f && f[1]] : [f && f[0], r(3) ? f && f[1] : null]; },
    awaken: () => [one(uids(S().bosses))], recruit: () => [one((S().jail || []).map(e => e.id).concat([987654]))], release: () => [one((S().jail || []).map(e => e.id).concat([987654]))],
    setHeat: () => [r(25)], setAutoOpen: () => [!!r(4)], setAutoScrap: () => [!!r(2), r(5)],
    setAutoFeat: () => [one(games[0].AUTO_FEATS.concat(["nope"])), !!r(3)],
    setHunt: () => { const rid = one(regions); return [rid, one(games[0].huntInfo(rid).options.concat(["", "mob:nope"]))]; },
    lockItem: () => [one(uids(S().items).concat(uids(S().mobs)))], markSeen: () => [one(uids(S().items).concat(uids(S().bosses)))], markAllSeen: () => [one(kinds.concat([undefined]))],
    setRegion: () => [one(regions)], setCamp: () => [one(DATA.regions.flatMap(r => (r.camps || []).map(c => c.id)).concat(["nope"]))], startRaid: () => [],
  };
  // 界面用到的查询
  const Q = {
    itemSc: () => [ent("item")], mobMax: () => [ent("mob")], bossMax: () => [ent("boss")], power: () => { const k = one(kinds); return [k, ent(k)]; },
    socketsOf: () => [gearE()], usedSockets: () => [gearE()], rerollCost: () => [gearE()], reforgeCost: () => [gearE()], ilvlUpCost: () => [gearE()],
    canBuyRune: () => [one(runes)], runeCost: () => [one(runes)], runeReqOk: () => [one(runes)], runeOpen: () => [one(runes)],
    runeLv: () => [one(stats)], statSum: () => [one(stats)], statMax: () => [one(stats)], statOf: () => [one(runes)], unlocked: () => [one(stats.concat(games[0].AUTO_FEATS))],
    autoOn: () => [one(games[0].AUTO_FEATS)], featOpen: () => [one(Object.keys(DATA.feats || {}).concat(["nope"]))], autoScrapCap: () => [], autoScrapMax: () => [], tierMax: () => [], cubeNeed: () => [one(["item", "mob"])], pw: () => [],
    troopSize: () => [ent("mob")], awCost: () => [ent("boss")], awTier: () => [ent("boss")], awOf: () => [ent("boss")], bossTalPoints: () => [ent("boss")],
    bossTalReqOk: () => [ent("boss"), one(talIds())], canBossTal: () => [ent("boss"), one(talIds())],
    bossSoulsNeed: () => [ent("boss")], bossXpNeed: () => [ent("boss")], feedValue: () => [ent("boss")], captureOpen: () => [], jailCap: () => [],
    cubeMergeable: () => [r(4), one(["item", "mob"])], cubeOdds: () => [r(3), one(["item", "mob"])], deployCount: () => [], digCost: () => [],
    itemSlotCost: () => [{ floor: r(S().floors.length) }], mobSlotCost: () => [{ floor: r(S().floors.length) }], floorClear: () => [{ floor: r(S().floors.length) }],
    bossFood: () => [one(uids(S().bosses))], mergeable: () => [one(uids(S().items))], mobMergeable: () => [one(uids(S().mobs))], glyphMergeable: () => [one(uids(S().glyphs))],
    formOpen: () => { const m = r(2) && one(S().mobs); const own = m && forms.filter(f => f[0] === m.id); const f = own && own.length ? one(own) : one(forms); return [m && own.length ? { e: ["mob", m.uid] } : { id: f[0] }, { form: f }]; },
    goalBonus: () => [one(regions)], goalTier: () => [one(regions), one(["stop", "kill", "nope"])], heatCapOf: () => [one(regions)], nextLadder: () => [one(regions)],
    metrics: () => [], raidReady: () => [], ilvlTarget: () => [], itemCd: () => [ent("item")],
    pairOn: () => { const it = one(S().items.filter(i => i.affixes.some(a => a.k))); const ai = it ? it.affixes.findIndex(a => a.k) : 0; return [r(S().floors.length), it ? { aff: [it.uid, ai] } : null]; },
    ransomOf: () => [ent("jail")], recruitCost: () => [ent("jail")],
    scrapValue: () => [ent("item")], scrapMagic: () => [ent("item")], scrapMobValue: () => [ent("mob")], scrapMobMagic: () => [ent("mob")], magicPerSec: () => [],
    mobSays: () => [ent("mob")], bossSays: () => [ent("boss")], mobInnate: () => [ent("mob")], recOf: () => { const f = one(forms.filter(f => DATA.mobs.find(m => m.id === f[0]).forms.find(x => x.id === f[1]).need)); return f ? [ent("mob"), DATA.mobs.find(m => m.id === f[0]).forms.find(x => x.id === f[1]).need] : [null, { key: "x" }]; },
    huntInfo: () => [one(regions)], regionInfo: () => [one(regions)], heatOf: () => [one(regions)], heatMaxOf: () => [one(regions)], stopsIn: () => [one(regions)], campOf: () => [one(regions)], kindsIn: () => [one(regions)], poolIn: () => [one(regions)], campOpen: () => { const r = one(DATA.regions); return [r.id, one((r.camps || []).map(c => c.id).concat(["nope"]))]; },
    placeOf: () => { const k = one(kinds); return [k, one(uids(k === "item" ? S().items : k === "mob" ? S().mobs : S().bosses))]; },
    whenOf: () => [ent("item")], formIdOf: () => [ent("mob")], formOf: () => [ent("mob")], btLv: () => [ent("boss"), one(talIds())], nodeLv: () => [one(runes)],
  };
  const cnames = Object.keys(C), qnames = Object.keys(Q);
  const STEPS = minutes * 600;
  let saved = null;
  for (let t = 1; t <= STEPS; t++) {
    for (const g of games) { g.step(0.1); g.drainFx(); }
    if ((t - 1) % 150 === 0) {
      for (const a of acts) a();
      for (let i = 0; i < per; i++) {
        const n = one(cnames), args = C[n]();
        h = fnv(h, n + JSON.stringify(canon(normRes(games[0][n](...args)))));
      }
      for (let i = 0; i < per * 3; i++) {
        const n = one(qnames), args = Q[n]();
        if (args.some(a => a === null)) continue;
        const g = games[0], a = args.map(x => resolve(g, x));
        if (a.some(v => v == null)) continue;
        h = fnv(h, n + JSON.stringify(canon(normRes(g[n](...a)))));
      }
    }
    if (t % 36000 === 0) { const d = JSON.parse(games[0].exportSave()); d.S.lastSeen = now0; saved = JSON.stringify(d); }
    if (saved && t % 36000 === 18000) { for (const g of games) { assert.ok(g.loadSave(saved, now0 + 4 * 3600e3)); g.drainFx(); } saved = null; }
    if (t % 600 === 0) {
      h = fnv(h, JSON.stringify(canon(clean(games[0].state))));
      marks.push(h.toString(16).padStart(16, "0"));
      h = FNV0;
    }
  }
  games[0].free();
  return marks;
}

test("同种子同操作，每分钟的局面和操作结果和记下的指纹一样", () => {
  const got = {};
  for (const seed of [7, 1, 12345]) got[seed] = run(seed, 60, 4);
  if (process.env.GOLDEN_BLESS) { fs.writeFileSync(GOLDEN, JSON.stringify(got, null, 1) + "\n"); return; }
  const want = JSON.parse(fs.readFileSync(GOLDEN, "utf8"));
  for (const seed in want) {
    const i = want[seed].findIndex((x, k) => x !== got[seed][k]);
    assert.equal(i, -1, `种子 ${seed} 第 ${i + 1} 分钟起和记下的不一样（有意改玩法的话 GOLDEN_BLESS=1 重记）`);
  }
});

test("存档读回来一样；离线有收入；坏存档开新局", () => {
  const a = RS.createGame(DATA, null, { seed: 9 });
  for (let i = 0; i < 3000; i++) a.step(0.1);
  const raw = a.exportSave();
  const b = RS.createGame(DATA, raw, { now: JSON.parse(raw).S.lastSeen });
  assert.deepEqual(canon(clean(b.state)), canon(clean(a.state)));
  const c = RS.createGame(DATA, raw, { now: Date.now() + 2 * 3600e3 });
  assert.ok(c.state.offline && c.state.offline.gain > 0);
  const d = RS.createGame(DATA, "不是存档", { seed: 9 });
  assert.deepEqual(canon(clean(d.state)), canon(clean(RS.createGame(DATA, null, { seed: 9 }).state)));
});
