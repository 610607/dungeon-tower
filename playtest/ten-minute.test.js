// tower 的十分钟回归：node --test playtest/ten-minute.test.js
// 12-12 按现在的玩法重写（层主、宝箱冷却、符文镶嵌、城主天赋树），只测会长期留着的几条规矩。
const test = require("node:test");
const assert = require("node:assert/strict");
const content = require("../content/tower.json");
const { createGame } = require("./core.js");
// 局面在 Rust 核心里：测试要直接改局面时用 game.edit(s => …)，改完整份写回

function simulate(game, seconds, observe = () => {}) {
  for (let tick = 0; tick < seconds * 10; tick++) {
    game.step(0.1);
    for (const event of game.drainFx()) observe(event);
  }
}
function openAll(game) { const got = []; while (game.state.packs.length) got.push(...game.openPack().got); return got; }
// 拿到至少 n 块符文：开局跑一段，再补宝箱
function withGlyphs(seed, n) {
  const game = createGame(content, null, { seed });
  simulate(game, 300);
  game.edit(s => { (s.feats ??= {}).glyph = 1; });  // 符文按功能开关要几十个宝箱后才掉（#646），这里直接开
  openAll(game);
  for (let i = 0; i < 200 && game.state.glyphs.length < n; i++) { game.edit(s => s.packs.push({ region: "village", raid: false, tier: 2 })); openAll(game); }
  return game;
}

test("开局：一层、层主在 B1，部下不吃经验，仓库里的不加战力", () => {
  const game = createGame(content, null, { seed: 7 });
  const st = game.state;
  assert.equal(st.floors.length, 1);
  assert.equal(game.findBoss(st.floors[0].boss).id, content.start.boss);
  const [guard, reserve] = st.mobs;
  const power = game.pw();
  game.uninstall("mob", reserve.uid);
  simulate(game, 100);
  assert.equal(guard.lv, 1);
  assert.equal(reserve.xp || 0, 0);
  game.install("mob", reserve.uid, 0, 1);
  assert.equal(game.pw(), power);
});

test("十分钟挂机：拦下讨伐队、攒金币、掉宝箱", () => {
  const game = createGame(content, null, { seed: 7 });
  simulate(game, 600);
  const st = game.state;
  assert.ok(st.partiesStopped >= 20, `拦下 ${st.partiesStopped} 队`);
  assert.ok(st.packsGot >= 3, `宝箱 ${st.packsGot}`);
  assert.ok(st.magic > content.balance.start_magic);
  const got = openAll(game);
  assert.ok(got.length > 0);
});

test("开新层送层主，一键上阵的件数和真做的一样，不打乱原来的格子", () => {
  const game = createGame(content, null, { seed: 17 });
  const st = game.state;
  simulate(game, 300);
  openAll(game);
  const need = game.digCost();
  game.edit(s => { s.magic = Math.max(s.magic, need); });
  const order = st.floors[0].items.slice();
  assert.ok(game.dig().ok);
  assert.equal(st.floors.length, 2);
  assert.equal(game.findBoss(st.floors[1].boss).id, content.start.dig_bosses[0]);
  const n = game.deployCount();
  assert.equal(game.deployAll().n, n);
  // 原来放着的不挪位置：要么还在原格，要么被更强的顶掉
  order.forEach((u, si) => {
    const now = st.floors[0].items[si];
    if (now !== u) assert.ok(game.power("item", game.findItem(now)) > game.power("item", game.findItem(u)));
  });
  assert.equal(game.deployCount(), 0);
});

test("符文镶嵌：放进词条句的位置，卸下恢复默认值，装备被吃掉时符文退回", () => {
  const game = withGlyphs(27, 2);
  const st = game.state;
  const item = st.items.find(it => game.socketsOf(it) > game.usedSockets(it));
  assert.ok(item, "要有开着空位的道具");
  const gl = st.glyphs[0];
  const n0 = st.glyphs.length, before = JSON.stringify(item.lines);
  const k = game.openSlots(item)[0];
  const slot = () => item.lines[Math.floor(k / 3)][["do", "cond", "when"][k % 3]];
  const def0 = slot().def;
  assert.ok(game.socketGlyph(item.uid, gl.uid, k).ok);
  assert.equal(st.glyphs.length, n0 - 1);
  assert.equal(game.usedSockets(item), 1);
  assert.equal(slot().rune.uid, gl.uid);
  assert.equal(slot().def, def0, "默认值留着");
  // 没开的位置放不进去
  const shut = item.lines.length * 3 - 1;
  if (!game.openSlots(item).includes(shut)) assert.equal(game.socketGlyph(item.uid, st.glyphs[0].uid, shut).ok, false);
  const r = game.unsocketGlyph(item.uid, k);
  assert.ok(r.ok);
  assert.equal(r.glyph.id, gl.id);
  assert.equal(r.glyph.t, gl.t);
  assert.equal(st.glyphs.length, n0);
  assert.equal(JSON.stringify(item.lines), before, "卸下以后恢复原样");
  // 放回去再分解：符文回到符文栏
  assert.ok(game.socketGlyph(item.uid, gl.uid, k).ok);
  game.uninstall("item", item.uid);
  game.edit(() => { item.lock = false; });
  assert.ok(game.scrap(item.uid).ok);
  assert.ok(st.glyphs.some(g => g.uid === gl.uid));
});

test("词条句：句数和开放位置按稀有度，部下也有", () => {
  const game = createGame(content, null, { seed: 5 });
  const st = game.state, B = content.balance;
  for (const it of st.items) {
    assert.equal(it.lines.length, B.line_n[it.rar], it.id);
    assert.equal(game.socketsOf(it), it.lines.length * B.line_open[it.rar]);
    for (const ln of it.lines) assert.ok(ln.do.def, "做什么位有默认值");
  }
  for (const m of st.mobs) assert.equal(m.lines.length, B.line_n[m.rar], m.id);
});

test("功能按开关表露出：开局只有本层，宝箱、天赋、讨伐依次出现，开过不收回", () => {
  const game = createGame(content, null, { seed: 7 });
  for (const id of Object.keys(content.feats)) assert.equal(game.featOpen(id), false, id);
  const seen = [];
  simulate(game, 600, e => { if (e.type === "feat") seen.push(e.id); });
  assert.ok(seen.includes("tab_bag") && seen.includes("tab_rune"), seen.join());
  assert.equal(game.featOpen("merge"), false);
  assert.equal(game.cubeMerge(0, "item").ok, false);
  const back = createGame(content, game.exportSave());
  for (const id of seen) assert.ok(back.featOpen(id), id);
});

test("城主天赋树：要先点前置；同一种加成分在几个节点；加格、开层、自动开箱", () => {
  const game = createGame(content, null, { seed: 42 });
  const st = game.state;
  game.edit(s => { s.magic = 1e9; });
  assert.equal(game.buyRune("dig_b3").ok, false);
  const slots = st.floors[0].items.length;
  assert.ok(game.buyRune("slot_cap").ok);
  assert.equal(st.floors[0].items.length, slots + 1);
  assert.ok(game.buyRune("dig_b2").ok);
  assert.equal(st.floors.length, 2);
  assert.equal(game.buyRune("auto_open").ok, false);
  for (const id of ["drop_rate", "pack_luck", "pack_stash", "drop_rate_2", "auto_open"]) assert.ok(game.buyRune(id).ok, id);
  assert.equal(game.runeLv("drop_rate"), 2);
  assert.equal(game.nodeLv("drop_rate_1"), 1);
  let auto = 0;
  simulate(game, 1800, ev => { if (ev.type === "pack_auto") auto++; });
  assert.ok(auto > 0);
});

test("存档读回来一样；离线一小时有收入", () => {
  const game = withGlyphs(99, 1);
  const item = game.state.items.find(it => game.socketsOf(it) > game.usedSockets(it));
  if (item) game.socketGlyph(item.uid, game.state.glyphs[0].uid);
  const raw = game.exportSave();
  const back = createGame(content, raw);
  assert.deepEqual(back.state.items, game.state.items);
  assert.deepEqual(back.state.glyphs, game.state.glyphs);
  const later = createGame(content, raw, { now: Date.now() + 3600 * 1000 });
  assert.ok(later.state.offline && later.state.offline.gain > 0);
});

// 12-12 收编（#630）：生命和士气一起打空的冒险者降服，开商道后关进牢房；收编成部下用同一张角色卡
function breakOne(game, pickV) {
  for (let i = 0; i < 600; i++) {
    game.step(0.1); game.drainFx();
    const v = game.state.visitors.find(x => !x.done && x.state === "fight" && pickV(x));
    if (v) {
      // 结算看事件：关进牢房的冒险者会从局面里拿掉
      let end = null;
      game.edit(() => { v.hp = 0; v.sp = 0; });
      simulate(game, 2, e => { if (e.type === "settle" && e.vid === v.id) end = e.end; });
      return { id: v.id, end };
    }
  }
  return null;
}
test("降服：开商道后学习降服才进牢房；收编成部下、放掉换赎金", () => {
  const game = createGame(content, null, { seed: 5 });
  const v0 = breakOne(game, () => true);
  assert.equal(v0.end, "dual");
  assert.equal(game.jailCap(), 0);
  game.edit(s => s.open.push("trade"));
  assert.equal(game.jailCap(), 0);
  assert.equal(breakOne(game, () => true).end, "dual");
  game.edit(s => { s.magic = 1e9; s.runes.legion_hp_1 = 1; });
  assert.equal(game.buyRune("recruit").ok, false);
  assert.ok(game.buyRune("capture").ok);
  assert.equal(game.jailCap(), 1);
  const v1 = breakOne(game, () => true);
  assert.equal(v1.end, "captured");
  assert.equal(game.state.jail.length, 1);
  const v2 = breakOne(game, () => true);
  assert.equal(v2.end, "dual", "满了只给赏金");
  const e = game.state.jail[0];
  game.edit(s => { s.magic = 1e9; });
  const gold = game.state.magic;
  assert.equal(game.recruit(e.id).ok, false);
  assert.equal(game.state.magic, gold);
  assert.equal(game.state.jail.length, 1);
  assert.ok(game.buyRune("recruit").ok);
  const r = game.recruit(e.id);
  assert.ok(r.ok);
  const m = game.findMob(r.uid);
  assert.equal(m.id, e.kind);
  assert.equal(e.visitorId, v1.id);
  assert.equal(m.visitorId, v1.id);
  const restored = createGame(content, game.exportSave());
  assert.equal(restored.findMob(m.uid).visitorId, v1.id);
  assert.equal(game.MOBS[m.id].from, e.kind);
  assert.equal(game.state.jail.length, 0);
  // 商人不收编，只换赎金
  game.edit(s => s.jail.push({ id: 9999, kind: "merchant", rar: 0, bounty: 100, region: "trade" }));
  assert.equal(game.recruitCost(game.state.jail[0]), null);
  assert.equal(game.recruit(9999).ok, false);
  const before = game.state.magic;
  assert.ok(game.release(9999).ok);
  assert.ok(game.state.magic > before);
});
test("技能句子两边通用：牧师在冒险者队里奶冒险者，收编后奶部下", () => {
  const game = createGame(content, null, { seed: 3 });
  const st = game.state;
  game.edit(s => {
    s.open.push("trade");
    s.runes.capture = s.runes.recruit = 1;
    s.jail = [{ id: 1, kind: "priest", rar: 0, bounty: 10, region: "trade", ilvl: 1 }];
    s.magic = 1e9;
  });
  const m = game.findMob(game.recruit(1).uid);
  game.install("mob", m.uid, 0, 0);
  const mate = game.findMob(st.floors[0].mobs.find(u => u && u !== m.uid));
  let healed = false;
  for (let i = 0; i < 3000 && !healed; i++) {
    const low = Math.max(1, Math.round(game.mobMax(mate).hp * 0.3));
    if (mate.revive <= 0 && mate.hp !== low) game.edit(() => { mate.hp = low; });
    const was = mate.hp;
    game.step(0.1); game.drainFx(); game.state;
    if (mate.revive <= 0 && mate.hp > was + 1 && st.visitors.some(v => !v.done && v.fi === 0)) healed = true;
  }
  assert.ok(healed);
  assert.ok((st.stat["act:o:every"] || 0) > 0);
});
test("勇者队长：开前哨后降服的队长可选择转化为层主，已有同名就变觉醒石", () => {
  const game = createGame(content, null, { seed: 4 });
  const st = game.state;
  game.edit(s => {
    s.open.push("trade", "outpost");
    s.magic = 1e9;
    s.jail = [{ id: 1, kind: "knight", rar: 3, bounty: 10, region: "outpost", leader: true, lv: 6 }, { id: 2, kind: "knight", rar: 3, bounty: 10, region: "outpost", leader: true, lv: 6 }];
  });
  game.edit(s => { s.runes.capture = 1; });
  assert.equal(game.convertLeader(1).ok, false);
  game.edit(s => { s.runes.recruit = 1; });
  const r = game.convertLeader(1);
  assert.equal(r.kind, "boss");
  const b = game.findBoss(r.uid);
  assert.equal(b.id, "hero_knight");
  assert.equal(b.visitorId, 1, "旧牢房记录沿用牢房编号");
  assert.equal(b.lv, 6);
  const souls = st.souls || 0;
  assert.equal(game.convertLeader(2).kind, "soul");
  assert.ok(st.souls > souls);
});

test("火狐和月蛾可以追踪、开箱、上阵、化形并打出对应属性", () => {
  const game = createGame(content, null, { seed: 7 }), st = game.state;
  game.edit(s => s.open.push("border", "trade"));
  for (const [slot, id, region] of [[0, "fox", "border"], [1, "moth", "trade"]]) {
    const hunt = "mob:" + id;
    assert.ok(game.setHunt(region, hunt).ok);
    for (let i = 0; i < 40 && !st.mobs.some(m => m.id === id); i++) {
      game.edit(s => s.packs.push({ region, hunt, tier: 1, raid: false }));
      game.openPack();
    }
    const mob = st.mobs.find(m => m.id === id);
    assert.ok(mob);
    assert.ok(game.install("mob", mob.uid, 0, slot).ok);
    game.edit(s => { (s.mrec ??= {})[id] = { attack: 80, part: 1200 }; });
    assert.ok(game.setForm(mob.uid, game.MOBS[id].forms[1].id).ok);
  }
  const elements = new Set();
  simulate(game, 24, event => {
    if (event.type === "hit" && event.src === "mob") elements.add(event.elem);
  });
  assert.ok(elements.has("fire") && elements.has("dark"));
});

test("普通宝箱按真实拦截结算，空等没有进度", () => {
  const g = createGame(content,null,{seed:7});
  g.edit(s=>{ s.spawnT=100; s.parties=[]; s.visitors=[]; });
  const before=g.metrics().packIn;
  simulate(g,8);
  assert.equal(g.metrics().packIn,before);
  g.edit(s=>{s.spawnT=0;});
  simulate(g,14);
  assert.ok(g.state.recentParties.some(p=>p.stopped>0));
  for(const p of g.state.recentParties) {
    assert.equal(p.ok, p.stopped===p.total);
    const flow=content.regions.find(r=>r.id===p.region).flow_cap;
    assert.ok(Math.abs(p.credit-p.stopped*60/flow*(p.ok?1:content.balance.partial_credit))<0.01);
  }
});

test("每箱最多一枚符文，保底不占装备位",()=>{
  const g=createGame(content,null,{seed:7});
  g.edit(s=>{(s.feats??={}).glyph=1;s.glyphMisses=content.balance.glyph_pity-1;s.packs=[{region:"village",tier:2,source:"novice"}];});
  const result=g.openPack();
  assert.equal(result.source,"novice");
  assert.equal(result.got.filter(x=>x.kind==="glyph").length,1);
  assert.ok(result.got.some(x=>x.kind!=="glyph"));
  assert.equal(g.state.glyphMisses,0);
  assert.ok([0,1,2].includes(g.state.glyphs.at(-1).talent));
});

test("原孔升阶保留特性，拒绝重复、锁定与预设材料",()=>{
  const g=withGlyphs(9,3);
  const gear=g.state.items.find(o=>g.openSlots(o).length);
  const slot=g.openSlots(gear)[0];
  const [main,a,b]=g.state.glyphs.map(x=>x.uid);
  g.edit(s=>{
    s.dust=20;
    Object.assign(s.glyphs[0],{id:"laden",t:2,v:2,talent:0});
    Object.assign(s.glyphs[1],{id:"laden",t:2,v:2,lock:true});
    Object.assign(s.glyphs[2],{id:"poison",t:1,v:1});
  });
  assert.equal(g.socketGlyph(gear.uid,main,slot).ok,true);
  const apply=ids=>g.refine(main,gear.uid,slot,ids).ok;
  assert.equal(apply([a,b]),false);
  g.edit(s=>{s.glyphs.find(x=>x.uid===a).lock=false;s.presets=[{runes:[{uid:gear.uid,glyph:a,k:slot,id:"laden",t:2}]}];});
  assert.equal(apply([a,b]),false);
  g.edit(s=>{s.presets[0].runes[0].glyph=main;});
  assert.equal(apply([a,a]),false);
  assert.equal(apply([b]),false);
  assert.equal(g.state.dust,20);
  assert.equal(apply([a,b]),true);
  assert.equal(g.state.dust,0);
  assert.equal(g.state.presets[0].runes[0].t,3);
  const gl=g.findItem(gear.uid).lines[Math.floor(slot/3)][["do","cond","when"][slot%3]].rune;
  assert.deepEqual([gl.uid,gl.t,gl.talent],[main,3,0]);
  assert.ok(!g.findGlyph(a)&&!g.findGlyph(b));
});
