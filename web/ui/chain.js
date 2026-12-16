  // ---------- 连锁页（#50）：全塔每层提供什么、触发什么、缺什么、带入下层什么 ----------
  // 每分钟次数：每 10 秒记一次各层反应的累计数（核心按层记在 stat 的 rxf:层:反应），拿一分钟前的比
  // 时钟只在没暂停时走：暂停后连锁页停在暂停前的数，不会一分钟后全变 0
  const rxSnaps = [];
  let rxClk = 0, rxWall = performance.now();
  function rxNow() { const n = performance.now(); if (!ui.paused) rxClk += n - rxWall; rxWall = n; return rxClk; }
  function rxSample() {
    const now = rxNow(), last = rxSnaps[rxSnaps.length - 1];
    if (last && now - last.t < 10000) return;
    const m = {}, stat = S().stat || {};
    for (const k in stat) if (k.startsWith("rxf:") || k.startsWith("dmgf:")) m[k] = stat[k];
    rxSnaps.push({ t: now, m, g: S().t || 0 });
    while (rxSnaps.length > 8) rxSnaps.shift();
  }
  setInterval(rxSample, 2000);
  // 一层一种反应最近一分钟的次数（刚开页不满一分钟时按已有的折算）
  function rxRate(fi, id) {
    rxSample();
    const k = `rxf:${fi}:${id}`, now = (S().stat || {})[k] || 0;
    const t = rxNow(), old = rxSnaps.find(s => t - s.t <= 61000) || rxSnaps[0];
    if (!old) return 0;
    const dt = Math.max(10, (t - old.t) / 1000);
    return Math.round((now - (old.m[k] || 0)) * 60 / dt);
  }
  // 一层最近一分钟的伤害（核心按层记 dmgf:层）
  function dmgRate(fi) {
    rxSample();
    const k = `dmgf:${fi}`, now = (S().stat || {})[k] || 0;
    const t = rxNow(), old = rxSnaps.find(s => t - s.t <= 61000) || rxSnaps[0];
    if (!old) return 0;
    const dt = Math.max(10, (t - old.t) / 1000);
    return Math.round((now - (old.m[k] || 0)) * 60 / dt);
  }
  // 反应章：金边单色章，右上角绯红角标写次数；未触发是空座（#59）
  const medal = (id, n, off) => `<span class="rxmd${off ? " off" : ""}" style="--c:${(G.REACTIONS[id] || {}).color || "#ffc94a"}" data-kw="rx:${id}">${n ? `<b>×${n}</b>` : ""}</span>`;
  const HARM = ["blade", "fire", "poison", "ice"];
  const STACK = { fire: "burn", poison: "poison", oil: "oil", ice: "ice", dark: "fear", blade: "hurt" };
  // 一件装备提供的伤害类型和施加的状态
  function gearGives(js, own) {
    const dmg = new Set(), st = new Set();
    for (const e of ["blade", "dark", "fire", "poison", "gold", "oil", "ice"]) if (own === e || js.includes(`"hit":"${e}"`)) dmg.add(e);
    for (const e of dmg) if (STACK[e]) st.add(STACK[e]);
    for (const m of js.matchAll(/"tag":"(\w+)"/g)) if (LOC.cond[m[1]]) st.add(m[1]);
    return { dmg, st };
  }
  // 一件的词条：带的伤害类型和施加的状态，状态归到它的伤害类型（仓库按词条筛，方案甲）
  const tagCache = new Map();
  function unitTags(k, o) {
    const key = k + ":" + o.uid + ":" + JSON.stringify(o.lines || []) + (k === "mob" ? ":" + (o.lv || 0) : ""), hit = tagCache.get(key);
    if (hit) return hit;
    const own = k === "item" ? G.ITEMS[o.id].tag : k === "mob" ? G.MOBS[o.id].elem : G.BOSSES[o.id].elem;
    const g = gearGives(gearSig(k, o), own), have = new Set(g.dmg);
    for (const x of g.st) have.add(Object.keys(STACK).find(d => STACK[d] === x) || x);  // 燃烧算火、惊恐算暗……
    const out = TAG_ORDER().filter(x => have.has(x));
    if (tagCache.size > 2000) tagCache.clear();
    tagCache.set(key, out);
    return out;
  }
  const DMG_IDS = ["fire", "ice", "poison", "dark", "oil", "blade", "gold"];
  const TAG_ORDER = () => [...DMG_IDS, ...Object.keys(LOC.cond).filter(x => !Object.values(STACK).includes(x))];
  const tagOk = (k, o) => !ui.tagF || k === "glyph" || unitTags(k, o).includes(ui.tagF);
  // 词条一排：只列这批里出现过的；点一个只留带它的，再点取消
  function tagRow(seen) {
    if (ui.tagF) seen.add(ui.tagF);
    if (seen.size < 2 && !ui.tagF) return "";
    return TAG_ORDER().filter(x => seen.has(x)).map(x => `<button class="sm tog${ui.tagF === x ? " on" : ""}" data-tagf="${x}">${DMG_IDS.includes(x) ? t("tag." + x) : t("cond." + x)}</button>`).join("");
  }
  // 一层的“提供”：{ dmg: Map(类型 → 来源名字), st: Map(状态 → 来源名字) }
  // sw：预览用，{ kind, out: 换下的 uid 或 null, in: 换上的那件 }
  function floorGives(fi, sw) {
    const fl = S().floors[fi], dmg = new Map(), st = new Map();
    const add = (m, k, nm) => { if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(nm)) m.get(k).push(nm); };
    const take = (js, own, nm) => { const g = gearGives(js, own); g.dmg.forEach(e => add(dmg, e, nm)); g.st.forEach(e => add(st, e, nm)); };
    const list = (k, row) => { const l = row.map(u => u && findAny(k, u)).filter(Boolean); if (sw && sw.kind === k) { const i = l.findIndex(o => o.uid === sw.out); if (i >= 0) l.splice(i, 1); if (!l.some(o => o.uid === sw.in.uid)) l.push(sw.in); } return l; };
    for (const it of list("item", fl.items)) take(gearSig("item", it), G.ITEMS[it.id].tag, nameOf("item", it));
    for (const m of list("mob", fl.mobs)) take(gearSig("mob", m), G.MOBS[m.id].elem, nameOf("mob", m));
    const b = fl.boss && G.findBoss(fl.boss); if (b) take(JSON.stringify(G.BOSSES[b.id]), G.BOSSES[b.id].elem, nameOf("boss", b));
    return { dmg, st };
  }
  // 这层能用到的条件：提供的伤害类型和状态，加上冒险者自带的携宝、挨打就有的“生命不满”、上一层带下来的
  function floorHave(fi, gives, prev) {
    // 冒险者开门拿财宝就携宝；挨打就受伤；身上的标签带到下一层
    const have = new Set([...gives.dmg.keys(), ...gives.st.keys(), "laden"]);
    if (HARM.some(e => gives.dmg.has(e))) have.add("hurt");
    if (prev) for (const k of prev) if (LOC.cond[k]) have.add(k);
    return have;
  }
  // 反应在这层缺什么：[] 表示条件都有
  function rxMissing(r, have) {
    return [r.a, r.b].filter(x => x && !have.has(x));
  }
  const kwAny = id => ["blade", "dark", "fire", "poison", "gold", "oil", "ice"].includes(id) && !LOC.cond[id] ? kwDmg(id) : LOC.cond[id] ? kwSt(id) : kwDmg(id);
  // 仓库里能补上这个条件的装备（没上阵、按强度排，最多 3 件）
  function bagFor(need) {
    const out = [];
    for (const it of S().items) {
      if (G.placeOf("item", it.uid)) continue;
      const g = gearGives(gearSig("item", it), G.ITEMS[it.id].tag);
      if (g.dmg.has(need) || g.st.has(need)) out.push({ kind: "item", o: it });
    }
    for (const m of S().mobs) {
      if (G.placeOf("mob", m.uid)) continue;
      const g = gearGives(gearSig("mob", m), G.MOBS[m.id].elem);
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
      if (total && rate > 0) { fired.push(`<span class="ch-it ch-md">${medal(r.id, rate)}<span>${kwRx(r.id)}<span class="ch-src">${rxNeed(r, false)}</span></span></span>`); continue; }
      if (!rxFound(r.id)) continue;   // 未发现的不提示缺什么（配合由玩家自己发现）
      const miss = rxMissing(r, have, prevHave);
      if (!miss.length) { idle.push(`<div class="ch-miss">${kwRx(r.id)} ${t(total ? "ch_quiet" : "ch_ready")}</div>`); continue; }
      const fix = miss.flatMap(bagFor), goes = fix.map(x => `<button class="sm" data-chaingo="${x.kind}:${x.o.uid}:${fi}">${nameOf(x.kind, x.o)}</button>`).join("");
      // 能补上的符文：附带这种伤害的，按名字数块数
      const gl = {}; for (const g of S().glyphs || []) if (miss.includes(g.id)) gl[g.id] = (gl[g.id] || 0) + 1;
      const glh = Object.entries(gl).map(([id, n]) => `<button class="sm" data-chainfl="${fi}">${t("ch_glyph", { name: t("affix_name." + id), n })}</button>`).join("");
      idle.push(`<div class="ch-miss">${kwRx(r.id)} ${t("ch_miss", { what: miss.map(kwAny).join(" ") })}${fix.length || glh ? `<div class="ch-fix">${t("ch_bag")}${goes}${glh}</div>` : `<div class="ch-fix dim">${t("ch_bag_none")}</div>`}</div>`);
    }
    const carry = ["burn", "poison"].filter(k => gives.st.has(k)).map(kwSt);
    const row = (lab, body) => `<div class="ch-row"><div class="ch-lab">${lab}</div><div class="ch-body">${body}</div></div>`;
    return `<div class="ch-floor${fi === ui.activeFi ? " on" : ""}"><div class="ch-head"><b class="flagx">${t("floor", { n: fl.depth })}</b> ${lb ? nameOf("boss", lb) : t("lm_none")}<span class="ch-dpm"><b>${nf(dmgRate(fi))}</b>${t("ch_per_min")}</span><button class="sm" data-chainfl="${fi}">${t("ch_open")}</button></div>`
      + row(t("ch_give"), giveRow.join("") || `<span class="dim">${t("ch_none")}</span>`)
      + row(t("ch_fired"), fired.join("") || `<span class="dim">${t("ch_none")}</span>`)
      + (idle.length ? row(t("ch_idle"), idle.join("")) : "")
      + (roleRows(fi) ? row(t("ch_role"), roleRows(fi)) : "")
      + (fi < st.floors.length - 1 ? row(t("ch_carry"), carry.join(" ") || `<span class="dim">${t("ch_none")}</span>`) : "")
      + `</div>`;
  }
  function pageChain() {
    const st = S();
    const total = st.floors.reduce((a, _, fi) => a + dmgRate(fi), 0), stat = st.stat || {};
    const kinds = G.DATA.reactions.filter(r => stat["rx:" + r.id]).length, fired = st.floors.reduce((a, _, fi) => a + G.DATA.reactions.filter(r => rxRate(fi, r.id) > 0).length, 0);
    const top = `<div class="ch-floor ch-top"><div class="ch-head"><span class="dim">${t("ch_total")}</span><span class="dim ch-meta">${t("ch_total_meta", { k: kinds, n: fired })}</span></div><div class="big48">${nf(total)}</div>${dmgSources(true)}</div>`;
    // 桌面左右分栏（设计者 12-14）：左边总数和伤害来源，右边各层并排，冒险者从左往右走
    if (!PHONE()) return `<div class="chain chain-wide"><div class="ch-side">${top}<div class="ch-tip dim">${t("ch_tip_wide")}</div>${dmgSources()}</div><div class="ch-floors">${st.floors.map((_, fi) => chainFloor(fi)).join(`<div class="ch-down">▶</div>`)}</div></div>`;
    return `<div class="chain">${top}<div class="ch-tip dim">${t("ch_tip")}</div>${st.floors.map((_, fi) => chainFloor(fi)).join(`<div class="ch-down">▼</div>`)}${dmgSources()}</div>`;
  }
  // 层主页标题下的本层连锁条：最近一分钟触发的反应、缺一个条件的反应、垫场 → 预备 → 收尾；点了进连锁页
  function chainStripInner(fi) {
    const stat = S().stat || {};
    const on = G.DATA.reactions.map(r => [r, stat[`rxf:${fi}:${r.id}`] ? rxRate(fi, r.id) : 0]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const can = floorCan(fi), miss = G.DATA.reactions.filter(r => rxFound(r.id) && !can.has(r.id) && !(fi === 0 && r.need === "hurt_prev")).slice(0, on.length ? 1 : 2);
    const prevHave = fi > 0 ? floorHave(fi - 1, floorGives(fi - 1), null) : null, have = floorHave(fi, floorGives(fi), prevHave);
    const items = on.map(([r, n]) => `${kwRx(r.id)}<b>${t("ch_rate", { n })}</b>`).concat(miss.map(r => `${kwRx(r.id)}<span class="dim">${t("ch_miss", { what: rxMissing(r, have, prevHave).map(kwAny).join(" ") })}</span>`));
    return `${items.length ? items.join(`<span class="ch-sep"></span>`) : `<span class="dim">${t("ch_strip_none")}</span>`}${roleRows(fi)}`;
  }
  const chainStrip = fi => `<div class="ch-line" data-goto="chain">${chainStripInner(fi)}</div>`;

  // 一层现在能触发的反应（已发现、条件都有）：预览和连锁条用
  function floorCan(fi, sw) {
    const prevG = fi > 0 ? floorGives(fi - 1) : null, prevHave = prevG ? floorHave(fi - 1, prevG, fi > 1 ? floorHave(fi - 2, floorGives(fi - 2), null) : null) : null;
    const have = floorHave(fi, floorGives(fi, sw), prevHave);
    return new Set(G.DATA.reactions.filter(r => rxFound(r.id) && !rxMissing(r, have, prevHave).length && !(fi === 0 && r.need === "hurt_prev")).map(r => r.id));
  }
  // 选中一件准备装备到 fi 层（换下 out）：新增、失效的反应
  function chainPreview(fi, kind, cand, out) {
    if (!cand || kind === "boss") return "";
    const a = floorCan(fi), b = floorCan(fi, { kind, out: out ? out.uid : null, in: cand });
    const add = [...b].filter(x => !a.has(x)), lost = [...a].filter(x => !b.has(x));
    if (!add.length && !lost.length) return "";
    return `<div class="bar-l ch-pv">${add.length ? `<span class="ch-add">${t("ch_pv_add")}${add.map(kwRx).join("")}</span>` : ""}${lost.length ? `<span class="ch-lost">${t("ch_pv_lost")}${lost.map(kwRx).join("")}</span>` : ""}</div>`;
  }
  // 垫场 → 预备 → 收尾：每种能预备的状态一行；收尾没有目标、垫场没有收尾时写出来
  function roleRows(fi) {
    const fl = S().floors[fi], out = [];
    const gear = [...fl.items.map(u => u && ["item", G.findItem(u)]), ...fl.mobs.map(u => u && ["mob", G.findMob(u)])].filter(x => x && x[1]);
    const def = ([k, o]) => k === "item" ? G.ITEMS[o.id] : G.MOBS[o.id];
    for (const rt of G.DATA.tags.filter(x => x.hold === "ready")) {
      const S0 = rt.of, gives = floorGives(fi).st.get(S0) || [];
      const pay = gear.filter(g => def(g).role === "payoff" && JSON.stringify(def(g).fx || def(g).say || []).includes(`"consume":"${S0}"`));
      const setup = gear.filter(g => def(g).role === "setup" && (floorGives(fi).st.get(S0) || []).includes(nameOf(g[0], g[1])));
      if (!pay.length && !setup.length) continue;
      const n = (S().stat || {})[`rxf:${fi}:consume_${S0}`] ? rxRate(fi, "consume_" + S0) : 0;
      if (pay.length && !gives.length) { out.push(`<div class="ch-role warn">${t("ch_role_idle", { pay: pay.map(g => nameOf(g[0], g[1])).join("、"), tag: kwSt(rt.id), src: kwSt(S0) })}</div>`); continue; }
      const parts = [kwSt(S0), `${t("role.setup")} ${(setup.length ? setup : gives).map(g => typeof g === "string" ? g : nameOf(g[0], g[1])).join("、")}`, kwSt(rt.id),
        pay.length ? `${t("role.payoff")} ${pay.map(g => nameOf(g[0], g[1])).join("、")} ${t("ch_eat", { n })}` : `<span class="dim">${t("ch_role_nopay")}</span>`];
      out.push(`<div class="ch-role">${parts.join(" → ")}</div>`);
    }
    return out.join("");
  }
  // 伤害来源：按反应分（核心记在 stat 的 rxd:反应），其余算“不靠反应”
  function dmgSources(strip) {
    const stat = S().stat || {}; let all = 0, rx = 0; const by = [];
    for (const k in stat) {
      if (k.startsWith("rxd:")) { const id = k.slice(4), v = stat[k]; if (v > 0) { by.push([id, v]); rx += v; } }
      else if (/^dmg:(item|mob|boss|skill):/.test(k)) all += stat[k];
    }
    const tot = all + rx; if (!tot) return "";
    by.sort((a, b) => b[1] - a[1]);
    // 总数下面一条分色条：各反应的伤害占比，普通伤害放最后
    if (strip) {
      const col = id => id.startsWith("consume_") ? "#ff8a3c" : (G.REACTIONS[id] || {}).color || "#ffc94a", pc = v => Math.round(v / tot * 100);
      const segs = by.slice(0, 5).map(([id, v]) => `<i style="width:${pc(v)}%;background:${col(id)}"></i>`).join("") + `<i style="flex:1;background:#5a5eaa"></i>`;
      const leg = by.slice(0, 4).filter(([id, v]) => !id.startsWith("consume_") && pc(v) > 0).map(([id, v]) => `<span class="ch-lg">${medal(id, 0)}${pc(v)}%</span>`).join("") + `<span class="ch-lg dim">${t("ch_dmg_plain")} ${pc(all)}%</span>`;
      return `<div class="ch-share">${segs}</div><div class="ch-legend">${leg}</div>`;
    }
    const bar = (lab, v, c) => `<div class="ch-dm"><span class="ch-dl">${lab}</span><span class="ch-db"><i style="width:${Math.round(v / tot * 100)}%;background:${c}"></i></span><b>${Math.round(v / tot * 100)}%</b></div>`;
    return `<div class="ch-floor"><div class="ch-head"><b>${t("ch_dmg")}</b></div>${by.slice(0, 6).map(([id, v]) => bar(id.startsWith("consume_") ? t("fx_consume_tag", { k: "", tag: t("cond." + id.slice(8)) }).replace(/\s+/g, "") : kwRx(id), v, id.startsWith("consume_") ? "#ff8a3c" : (G.REACTIONS[id] || {}).color || "#ffc94a")).join("")}${bar(t("ch_dmg_plain"), all, "#5a5eaa")}</div>`;
  }
