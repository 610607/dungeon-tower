  // ---------- 连锁页（#50）：全塔每层提供什么、触发什么、缺什么、带入下层什么 ----------
  // 每分钟次数：每 10 秒记一次各层反应的累计数（核心按层记在 stat 的 rxf:层:反应），拿一分钟前的比
  const rxSnaps = [];
  function rxSample() {
    const now = performance.now(), last = rxSnaps[rxSnaps.length - 1];
    if (last && now - last.t < 10000) return;
    const m = {}, stat = S().stat || {};
    for (const k in stat) if (k.startsWith("rxf:")) m[k] = stat[k];
    rxSnaps.push({ t: now, m, g: S().t || 0 });
    while (rxSnaps.length > 8) rxSnaps.shift();
  }
  setInterval(rxSample, 2000);
  // 一层一种反应最近一分钟的次数（刚开页不满一分钟时按已有的折算）
  function rxRate(fi, id) {
    rxSample();
    const k = `rxf:${fi}:${id}`, now = (S().stat || {})[k] || 0;
    const old = rxSnaps.find(s => performance.now() - s.t <= 61000) || rxSnaps[0];
    if (!old) return 0;
    const dt = Math.max(10, (performance.now() - old.t) / 1000);
    return Math.round((now - (old.m[k] || 0)) * 60 / dt);
  }
  const HARM = ["blade", "fire", "poison", "ice"];
  const STACK = { fire: "burn", poison: "poison", oil: "oil" };
  // 一件装备提供的伤害类型和施加的状态
  function gearGives(js, own) {
    const dmg = new Set(), st = new Set();
    for (const e of ["blade", "dark", "fire", "poison", "gold", "oil", "ice"]) if (own === e || js.includes(`"hit":"${e}"`) || js.includes(`"add_${e}"`)) dmg.add(e);
    for (const e of dmg) if (STACK[e]) st.add(STACK[e]);
    for (const m of js.matchAll(/"tag":"(\w+)"/g)) if (LOC.cond[m[1]]) st.add(m[1]);
    return { dmg, st };
  }
  // 一层的“提供”：{ dmg: Map(类型 → 来源名字), st: Map(状态 → 来源名字) }
  function floorGives(fi) {
    const fl = S().floors[fi], dmg = new Map(), st = new Map();
    const add = (m, k, nm) => { if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(nm)) m.get(k).push(nm); };
    const take = (js, own, nm) => { const g = gearGives(js, own); g.dmg.forEach(e => add(dmg, e, nm)); g.st.forEach(e => add(st, e, nm)); };
    for (const u of fl.items) { const it = u && G.findItem(u); if (it) take(JSON.stringify([G.ITEMS[it.id], it.affixes || []]), G.ITEMS[it.id].tag, nameOf("item", it)); }
    for (const u of fl.mobs) { const m = u && G.findMob(u); if (m) take(JSON.stringify([G.MOBS[m.id], G.mobSays(m), m.affixes || []]), G.MOBS[m.id].elem, nameOf("mob", m)); }
    const b = fl.boss && G.findBoss(fl.boss); if (b) take(JSON.stringify(G.BOSSES[b.id]), G.BOSSES[b.id].elem, nameOf("boss", b));
    return { dmg, st };
  }
  // 这层能用到的条件：提供的伤害类型和状态，加上冒险者自带的携宝、挨打就有的“生命不满”、上一层带下来的
  function floorHave(fi, gives, prev) {
    const have = new Set([...gives.dmg.keys(), ...gives.st.keys(), "laden"]);
    if (HARM.some(e => gives.dmg.has(e))) have.add("hurt");
    if (prev && prev.has("hurt")) have.add("hurt_prev");
    return have;
  }
  // 反应在这层缺什么：[] 表示条件都有
  function rxMissing(r, have, prevHave) {
    const miss = [];
    if (r.on === "enter") { if (!prevHave || !prevHave.has(r.need)) miss.push(r.need); return miss; }
    if (r.on === "finish") return miss;
    if (r.on === "poison_full") { if (!have.has("poison")) miss.push("poison"); return miss; }
    if (!have.has(r.on)) miss.push(r.on);
    if (r.need && r.need !== "dual" && !have.has(r.need)) miss.push(r.need);
    return miss;
  }
  const kwAny = id => ["blade", "dark", "fire", "poison", "gold", "oil", "ice"].includes(id) && !LOC.cond[id] ? kwDmg(id) : LOC.cond[id] ? kwSt(id) : kwDmg(id);
  // 仓库里能补上这个条件的装备（没上阵、按强度排，最多 3 件）
  function bagFor(need) {
    const out = [];
    for (const it of S().items) {
      if (G.placeOf("item", it.uid)) continue;
      const g = gearGives(JSON.stringify([G.ITEMS[it.id], it.affixes || []]), G.ITEMS[it.id].tag);
      if (g.dmg.has(need) || g.st.has(need)) out.push({ kind: "item", o: it });
    }
    for (const m of S().mobs) {
      if (G.placeOf("mob", m.uid)) continue;
      const g = gearGives(JSON.stringify([G.MOBS[m.id], G.mobSays(m), m.affixes || []]), G.MOBS[m.id].elem);
      if (g.dmg.has(need) || g.st.has(need)) out.push({ kind: "mob", o: m });
    }
    const seen = new Set();
    return out.filter(x => { const k = x.kind + x.o.id; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
  }
  function chainFloor(fi) {
    const st = S(), fl = st.floors[fi], gives = floorGives(fi);
    const prevG = fi > 0 ? floorGives(fi - 1) : null, prevPrev = fi > 1 ? floorHave(fi - 1, floorGives(fi - 2), null) : null;
    const prevHave = prevG ? floorHave(fi - 1, prevG, prevPrev) : null;
    const have = floorHave(fi, gives, prevHave);
    const lb = fl.boss && G.findBoss(fl.boss);
    const src = (m, k) => `<span class="ch-src">${m.get(k).join("、")}</span>`;
    const giveRow = [...[...gives.dmg.keys()].map(k => `<span class="ch-it">${kwDmg(k)}${src(gives.dmg, k)}</span>`), ...[...gives.st.keys()].map(k => `<span class="ch-it">${kwSt(k)}${src(gives.st, k)}</span>`)];
    const fired = [], idle = [];
    for (const r of G.DATA.reactions) {
      const total = (st.stat || {})[`rxf:${fi}:${r.id}`] || 0, rate = total ? rxRate(fi, r.id) : 0;
      if (total && rate > 0) { fired.push(`<span class="ch-it">${kwRx(r.id)}<b>${t("ch_rate", { n: rate })}</b><span class="ch-src">${rxNeed(r, false)}</span></span>`); continue; }
      if (!rxFound(r.id)) continue;   // 未发现的不提示缺什么（配合由玩家自己发现）
      const miss = rxMissing(r, have, prevHave);
      if (!miss.length) { idle.push(`<div class="ch-miss">${kwRx(r.id)} ${t(total ? "ch_quiet" : "ch_ready")}</div>`); continue; }
      if (fi === 0 && miss.includes("hurt_prev")) continue;   // 第一层没有上一层
      const fix = miss.flatMap(bagFor), goes = fix.map(x => `<button class="sm" data-chaingo="${x.kind}:${x.o.uid}:${fi}">${nameOf(x.kind, x.o)}</button>`).join("");
      // 能补上的符文：附带这种伤害的，按名字数块数
      const gl = {}; for (const g of S().glyphs || []) if (miss.some(m => g.id === "add_" + m)) gl[g.id] = (gl[g.id] || 0) + 1;
      const glh = Object.entries(gl).map(([id, n]) => `<button class="sm" data-chainfl="${fi}">${t("ch_glyph", { name: t("affix_name." + id), n })}</button>`).join("");
      idle.push(`<div class="ch-miss">${kwRx(r.id)} ${t("ch_miss", { what: miss.map(kwAny).join(" ") })}${fix.length || glh ? `<div class="ch-fix">${t("ch_bag")}${goes}${glh}</div>` : `<div class="ch-fix dim">${t("ch_bag_none")}</div>`}</div>`);
    }
    const carry = ["burn", "poison"].filter(k => gives.st.has(k)).map(kwSt);
    if (have.has("hurt")) carry.push(kwSt("hurt_prev"));
    const row = (lab, body) => `<div class="ch-row"><div class="ch-lab">${lab}</div><div class="ch-body">${body}</div></div>`;
    return `<div class="ch-floor${fi === activeFi ? " on" : ""}"><div class="ch-head"><b>${t("floor", { n: fl.depth })}</b> ${lb ? nameOf("boss", lb) : t("lm_none")}<button class="sm" data-chainfl="${fi}">${t("ch_open")}</button></div>`
      + row(t("ch_give"), giveRow.join("") || `<span class="dim">${t("ch_none")}</span>`)
      + row(t("ch_fired"), fired.join("") || `<span class="dim">${t("ch_none")}</span>`)
      + (idle.length ? row(t("ch_idle"), idle.join("")) : "")
      + (fi < st.floors.length - 1 ? row(t("ch_carry"), carry.join(" ") || `<span class="dim">${t("ch_none")}</span>`) : "")
      + `</div>`;
  }
  function pageChain() {
    const st = S();
    return `<div class="chain"><div class="ch-tip dim">${t("ch_tip")}</div>${st.floors.map((_, fi) => chainFloor(fi)).join(`<div class="ch-down">▼</div>`)}</div>`;
  }
  // 层主页标题行的连锁条：本层最近一分钟触发的反应，点了进连锁页
  function chainStrip(fi) {
    const list = G.DATA.reactions.map(r => [r, (S().stat || {})[`rxf:${fi}:${r.id}`] ? rxRate(fi, r.id) : 0]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return `<button class="ch-strip" data-goto="chain">${list.length ? list.map(([r, n]) => `${t("reaction." + r.id)} ${t("ch_rate", { n })}`).join(" · ") : t("ch_strip_none")}</button>`;
  }
