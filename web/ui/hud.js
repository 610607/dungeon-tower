  // ---------- 战斗条：左边层签，右上城主技能 ----------
  let deployN = 0, ltabsHtml = "";
  const LS_CHAR = { ok: "ls_ok", fight: "ls_fight", boss: "ls_boss", broken: "ls_broken", revive: "ls_revive" };
  function floorState(fl, fi) {
    const st = S(), vs = st.visitors.filter(v => !v.done && v.fi === fi && v.progress >= 0);
    const b = fl.boss && G.findBoss(fl.boss);
    if ((!fl.mobs.some(Boolean) && !fl.boss) || G.floorClear(fl)) return "broken";
    if (b && b.exposed && b.revive <= 0 && vs.length) return "boss";
    if (vs.some(v => v.state !== "walk")) return "fight";
    if (fl.mobs.some(u => { const m = u && G.findMob(u); return m && m.revive > 0; }) || (b && b.revive > 0)) return "revive";
    return "ok";
  }
  function renderStrip() {
    const st = S(), bar = $("skillbar"), n = B.skill_slot_costs.length;
    if (bar.children.length !== n) bar.innerHTML = Array.from({ length: n }, (_, i) => `<button class="sk" data-i="${i}"></button>`).join("");
    [...bar.children].forEach((el, i) => {
      const id = st.slots[i], locked = i >= st.slots.length;
      const cls = "sk" + (locked ? " locked" : id ? "" : " empty");
      if (el.className !== cls) el.className = cls;
      const html = locked ? `<span>·</span>` : id ? `${icon(G.SKILLS[id].art, "sm")}<div class="cdm"></div>` : `<span>＋</span>`;
      if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; el.title = locked ? t("locked") : id ? t("skill." + id) : t("skill_none"); }
      const m = el.querySelector(".cdm");
      if (m && id) { const h = Math.round(Math.max(0, Math.min(1, st.skillCd[i] / G.SKILLS[id].cd)) * 100) + "%"; if (m.dataset.h !== h) { m.style.height = h; m.dataset.h = h; } }
    });
    const dc = G.digCost(), lockDig = dc == null ? digLock() : null, nf2 = st.floors.length + (dc != null || lockDig ? 1 : 0), th = Math.min(44, Math.floor(128 / Math.max(1, nf2)));
    let lh = st.floors.map((fl, fi) => {
      const s = floorState(fl, fi), alarm = s === "broken" || s === "boss", b = fl.boss && G.findBoss(fl.boss);
      const face = b ? `<div class="lt-face${b.revive > 0 ? " dead" : ""}">${icon(artOf("boss", b), "sm")}</div>` : `<div class="lt-face none">?</div>`;
      return `<button class="lt s-${s}${fi === activeFi ? " on" : ""}${alarm ? " alarm" : ""}" data-fi="${fi}" title="${(b ? nameOf("boss", b) : t("lm_none")) + " · " + t("lst_" + s)}" style="height:${th}px">${face}<b>${t("floor", { n: fl.depth })}</b></button>`;
    }).join("");
    if (dc != null) lh += `<button class="lt dig${st.magic >= dc ? " can" : ""}" data-dig="1" title="${t("lm_dig_tip", { n: st.floors.length + 1 })}" style="height:${th}px"><b>＋B${st.floors.length + 1}</b><i>${nf(dc)}</i></button>`;
    else if (lockDig) lh += `<button class="lt dig lock" data-dig="lock" data-need="${lockDig.need}" title="${t("dig_lock", { n: st.floors.length + 1, name: runeName(lockDig.direct) })}" style="height:${th}px"><b>🔒</b><i>${t("floor", { n: st.floors.length + 1 })}</i></button>`;
    if (lh !== ltabsHtml) { $("ltabs").innerHTML = lh; ltabsHtml = lh; }
  }
  // 下一层的开掘节点还没学到前置：层签底下留一个锁着的“＋”，点了去天赋页选中缺的那个
  function digLock() {
    const n = S().floors.length + 1, id = "dig_b" + n, r = G.RUNES[id];
    if (!r || G.nodeLv(id) > 0 || !G.runeOpen(id)) return null;
    // 标题写直接缺的那个；点了选中现在就能学的那一步（前置的前置）
    let need = id, direct = null;
    const chain = [id];
    for (let guard = 0; guard < 20; guard++) {
      const miss = Object.entries(G.RUNES[need].req || {}).find(([k, m]) => G.nodeLv(k) < m);
      if (!miss) break;
      need = miss[0]; direct = direct || need; chain.unshift(need);
    }
    // chain：从现在能学的那一步到开层，依次要学的
    return direct ? { id, need, direct, chain } : null;
  }
  $("dust-pill").addEventListener("click", () => toast(t("dust_tip")));
  $("ltabs").addEventListener("click", e => {
    const b = e.target.closest(".lt"); if (!b) return;
    if (b.dataset.dig === "lock") {
      toast(b.title); runeSel = b.dataset.need; goTab("rune"); return;
    }
    if (b.dataset.dig) {
      const st = S(), dc = G.digCost(); if (dc == null) return;
      if (st.magic < dc) { toast(t("lm_dig_short", { c: nf(dc - st.magic) })); return; }
      const n0 = st.floors.length;
      if (G.dig().ok && S().floors.length > n0) {
        save(); tab = "here"; setFloor(S().floors.length - 1);
        const fl = S().floors[S().floors.length - 1], lb = fl.boss && G.findBoss(fl.boss);
        toast(lb ? t("lm_new", { n: fl.depth, name: nameOf("boss", lb) }) : t("lm_new_none", { n: fl.depth }));
        if (lb) glowUids.add(lb.uid);
      }
      return;
    }
    setFloor(+b.dataset.fi);
  });

  $("skillbar").addEventListener("click", e => {
    const b = e.target.closest(".sk"); if (!b) return;
    const i = +b.dataset.i, st = S();
    if (i >= st.slots.length) { tab = "rune"; dirty = true; saveUi(); return; }
    const r = b.getBoundingClientRect(), el = $("sheet");
    sheetCtx = { skill: i };
    el.innerHTML = `<div class="sh-h"><b>${t("skill_pick", { n: i + 1 })}</b><button class="sm" data-x="1">✕</button></div>` + st.skills.map(id => `<button class="pick" data-sk="${id}">${icon(G.SKILLS[id].art, "sm")}<div><div class="pn">${t("skill." + id)}${st.slots[i] === id ? " ✓" : ""}</div><div class="ps">${skillText(id)}</div></div></button>`).join("");
    el.classList.add("on");
    el.style.left = Math.max(6, Math.min(innerWidth - el.offsetWidth - 6, r.left)) + "px";
    el.style.top = Math.max(6, Math.min(innerHeight - el.offsetHeight - 8, r.bottom + 6)) + "px";
    e.stopPropagation();
  });

  function closeSheet() { sheetCtx = null; $("sheet").classList.remove("on"); }
  document.addEventListener("click", e => {
    if (sheetCtx && !e.target.closest("#sheet") && !e.target.closest("#skillbar")) closeSheet();
  });
  $("sheet").addEventListener("click", e => {
    e.stopPropagation();
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.x) return closeSheet();
    if (b.dataset.sk) { G.setSkill(sheetCtx.skill, b.dataset.sk); save(); dirty = true; closeSheet(); }
  });

  // ---------- 顶栏：魔力、地区悬赏、卡包、下个目标 ----------
  function milestone() {
    const st = S(), rid = st.region;
    if (!st.cleared.includes(rid)) {
      if (G.heatMaxOf(rid) < B.raid_gate) return ["region", t("ms_heat", { n: B.raid_gate + 1, m: G.heatMaxOf(rid) + 1 })];
      const left = G.raidNeed(rid) - G.stopsIn(rid);
      if (left > 0) return ["region", t("ms_stops", { n: left })];
      return ["region", G.raidReady() ? t("ms_raid") : t("ms_raid_cd", { s: secs(st.raidCd[rid] || 0) })];
    }
    const dc = G.digCost(); if (dc != null) return ["here", t("ms_dig", { n: st.floors.length + 1, c: nf(Math.max(0, dc - st.magic)) })];
    return ["region", t("ms_region_clear", { name: regionName(rid) })];
  }
  // 魔力数字滚上去，不跳
  let shownMagic = null, lastHudT = 0;
  function tickMagic(now) {
    const target = S().magic, dt = Math.min(0.5, (now - (lastHudT || now)) / 1000); lastHudT = now;
    if (shownMagic === null || RM || target < shownMagic) shownMagic = target;
    else shownMagic += (target - shownMagic) * Math.min(1, dt * 7);
    if (target - shownMagic < 1) shownMagic = target;
    const s = nf(shownMagic);
    if ($("magic-num").textContent !== s) $("magic-num").textContent = s;
  }
  // 开局几步提示：一次只给一条，做到了或点 ✕ 就不再出；记在存档里
  // 倍速只给测试用（设计者 12-13，#28）：build.py --dev 打的包、网址带 dev 或 localStorage tower-dev=1 才显示
  const DEV = devBuild || /[?&#]dev\b/.test(location.search + location.hash) || (() => { try { return localStorage.getItem("tower-dev") === "1"; } catch (e) { return false; } })();
  $("spd").style.display = DEV ? "" : "none";
  let speedTouched = false;
  const COACH = [
    ["deploy", st => deployN > 0 && st.time > 20, st => deployN === 0],
    ["rune", st => G.featOpen("tab_rune") && affordableRuneCount() > 0, st => Object.values(st.runes).some(v => v > 0)],
    ["speed", st => DEV && st.time > 180, () => speedTouched],
    ["dig", st => st.floors.length === 1 && G.digCost() != null && G.digCost() <= st.magic, st => st.floors.length > 1],
    ["dust", st => st.items.some(it => { const c = G.ilvlUpCost(it); return c > 0 && st.dust >= c; }), st => !!(st.coach && st.coach.ilvl)],
    ["raid", st => G.raidReady() && !st.cleared.length, st => st.cleared.length > 0 || tab === "region"],
  ];
  function renderCoach() {
    const st = S(), done = st.coach || {}, mark = k => { if (!done[k]) G.setCoach(k); };
    let cur = null;
    for (const [k, show, fin] of COACH) {
      if (done[k]) continue;
      if ((done["s_" + k] || k !== "deploy") && fin(st)) { mark(k); continue; }
      if (k === "deploy" && (tab !== "here" || slotSel || pick || $("offer").classList.contains("on"))) continue;
      if (show(st)) { mark("s_" + k); cur = k; break; }
    }
    const h = cur ? `<span>${t("coach." + cur)}</span><button class="sm" data-coach="${cur}">✕</button>` : "";
    const el = $("coach");
    if (el.innerHTML !== h) { el.innerHTML = h; el.classList.toggle("on", !!cur); }
  }
  $("coach").addEventListener("click", e => { const b = e.target.closest("[data-coach]"); if (b) { G.setCoach(b.dataset.coach); save(); renderCoach(); } });
  function renderHUD() {
    const st = S(), rid = st.region, m = G.metrics();
    $("mps-num").textContent = t("per_min", { n: nf(m.magicPerMin * TS * speed) }); if (!$("magic-pill").dataset.kw) $("mps-num").title = t("per_min_tip");
    $("dust-pill").textContent = t("dust", { n: nf(st.dust) }); if (!$("dust-pill").dataset.kw) $("dust-pill").title = t("dust_tip");
    const camp = G.campOf(rid), hc = `${regionName(rid)}${camp ? "·" + t("camp." + camp) : ""} · ${t("heat_chip", { t: LOC.tier_name[st.tier || 0], n: G.heatOf(rid) + 1 })}`;
    if ($("heat-chip").innerHTML !== hc) $("heat-chip").innerHTML = hc;
    // 胶囊：顶栏唯一的待办。卡包满 > 有卡包 > 可迎战 > 都没有
    const np = st.packs.length, raidOk = G.raidReady() && !st.cleared.includes(rid);
    const capState = np >= m.packCap ? "full" : np ? "ready" : raidOk ? "raid" : "none";
    // 宝箱式冷却：胶囊底边一条进度，没卡包时写倒计时
    const cd = m.packCd || 1, left = m.packIn ?? 0;
    const pk = capState === "full" ? t("cap_full", { n: np, cap: m.packCap }) : capState === "ready" ? t("cap_open", { n: np }) : capState === "raid" ? t("cap_raid") : left > 0 ? t("cap_next", { s: secs(left) }) : t("cap_wait");
    const pkh = `${pk}<i class="pk-bar" style="width:${Math.round((1 - Math.min(1, left / cd)) * 100)}%"></i>`;
    if ($("pack-chip").innerHTML !== pkh) $("pack-chip").innerHTML = pkh;
    const pc = "chip2 " + capState;
    if ($("pack-chip").className !== pc) $("pack-chip").className = pc;
    $("spd").title = t("spd_tip");
    $("pause").textContent = paused ? t("resume") : t("pause");
    $("pause").classList.toggle("on", paused);
    if ($("offer").classList.contains("on")) {
      const tag = $("offer").querySelector(".live-tag"), note = t(paused ? "pack_paused" : "pack_live_note");
      if (tag && tag.textContent !== note) tag.textContent = note;
    }
  }

  // 顶栏悬停详情（设计者 12-14）：只在有鼠标的设备上挂词牌，手机照旧点了跳页
  if (matchMedia("(hover:hover) and (pointer:fine)").matches) {
    for (const [el, k] of [["magic-pill", "magic"], ["heat-chip", "heat"], ["pack-chip", "pack"], ["dust-pill", "dust"]]) { $(el).dataset.kw = "hud:" + k; $(el).removeAttribute("title"); }
    $("mps-num").removeAttribute("title");
  }
  function hudCard(id) {
    const st = S(), rid = st.region, m = G.metrics(), row = s => `<div class="kw-ln">${s}</div>`, dim = s => `<div class="kw-src">${s}</div>`;
    const stop = row(t("hud_stop", { r: m.stopRate, n: r2(m.stopsPerMin * TS) }));
    if (id === "magic") {
      const dc = G.digCost(), ms = milestone()[1];
      return { name: t("magic"), kind: "", h: row(t("hud_now", { n: nf(st.magic) })) + row(t("hud_rate", { n: nf(m.magicPerMin * TS) })) + stop
        + (dc != null ? row(t("hud_dig", { n: st.floors.length + 1, c: nf(dc) })) : dim(ms)) + dim(t("per_min_tip")) };
    }
    if (id === "heat") {
      const camp = G.campOf(rid), hn = G.heatOf(rid), hm = G.heatMaxOf(rid), raid = st.cleared.includes(rid) ? t("ms_region_clear", { name: regionName(rid) }) : milestone()[1];
      return { name: regionName(rid) + (camp ? " · " + t("camp." + camp) : ""), kind: "", h: row(t("hud_tier", { t: LOC.tier_name[st.tier || 0], n: hn + 1, m: hm + 1 })) + stop
        + row(raid) + dim(t("hud_click_region")) };
    }
    if (id === "pack") {
      const left = m.packIn ?? 0;
      return { name: t("hud_pack_h"), kind: "", h: row(left > 0 ? t("cap_next", { s: secs(left) }) : t("cap_wait")) + row(t("hud_pack_n", { n: st.packs.length, cap: m.packCap }))
        + row(t("hud_pack_rate", { n: r2(m.packsPerMin * TS) })) + (st.packs.length ? dim(t("hud_click_pack")) : dim(t("pack_none_tip"))) + dim(t("hud_pack_full")) };
    }
    if (id === "dust") return { name: t("hud_dust_h"), kind: "", h: row(t("hud_now", { n: nf(st.dust) })) + dim(t("dust_tip")) };
    return null;
  }
  $("heat-chip").addEventListener("click", () => { tab = "region"; dirty = true; saveUi(); });
  $("pack-chip").addEventListener("click", () => {
    const st = S();
    if (st.packs.length) openPack(st.packs.length > 1);
    else if (G.raidReady() && !st.cleared.includes(st.region)) { tab = "region"; dirty = true; saveUi(); }
    else toast(t("pack_none_tip"));
  });
  $("spd").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; setSpeed(+b.dataset.s); });
  $("pause").addEventListener("click", () => { paused = !paused; renderHUD(); });
  $("set-btn").addEventListener("click", () => { tab = tab === "set" ? "here" : "set"; $("set-btn").classList.toggle("on", tab === "set"); dirty = true; saveUi(); });
  function setSpeed(v) { if (v !== 1) speedTouched = true; speed = v; for (const x of $("spd").children) x.classList.toggle("on", +x.dataset.s === v); }
  window.__speed = setSpeed;
  window.__floor = setFloor;

  // ---------- 页面：本层（手机才有页签）/ 天赋 / 背包 / 地区 ----------
  const TAB_FEAT = { team: "tab_team", bag: "tab_bag", rune: "tab_rune", region: "tab_region" };
  function featNeedText(id) {
    const c = (DATA.feats || {})[id] || {}, st = S();
    if (c.packs != null) return t("feat_need_packs", { n: Math.max(1, c.packs - (st.packsGot || 0)) });
    if (c.heat) return t("feat_need_heat", { region: t("region." + c.heat[0]), n: c.heat[1] + 1 });
    if (c.region) return t("feat_need_region", { region: t("region." + c.region) });
    return t("feat_need_soon");
  }
  const newTabs = new Set();  // 刚开放、还没点进去过的页签（#646 试玩：只多一个红点看不出来）
  const TAB_LABEL = { here: "tab_dungeon", goal: "tab_goal", chain: "tab_chain", team: "tab_team", bag: "tab_forge", rune: "tab_rune", region: "tab_region", set: "tab_set" };
  // 底栏红点：72 个天赋挨个问 wasm，每次重画都问太贵（审阅 12-14：每秒 206 次）。天赋没变时一秒最多问一次
  let runeCnt = { at: -1e9, sig: "", n: 0 };
  function affordableRuneCount() {
    const now = performance.now(), sig = JSON.stringify(S().runes);
    if (sig === runeCnt.sig && now - runeCnt.at < 1000) return runeCnt.n;
    runeCnt = { at: now, sig, n: (DATA.runes || []).filter(r => G.canBuyRune(r.id)).length };
    return runeCnt.n;
  }
  const power = (kind, o) => o ? G.power(kind, o) : 0;
  // 和当前这件比强度：两倍以上写“×2.4”，不写“↑1148%”
  function cmpMark(kind, o, cur) {
    if (!cur) return `<span class="cmp up">${t("cmp_new")}</span>`;
    const a = power(kind, o), b = power(kind, cur), q = a / b;
    if (q >= 2) return `<span class="cmp up">×${q >= 10 ? Math.round(q) : r2(q).toFixed(1)}</span>`;
    return q > 1.02 ? `<span class="cmp up">+${Math.round((q - 1) * 100)}%</span>` : q < 0.98 ? `<span class="cmp down">${t("cmp_weaker")}</span>` : `<span class="cmp eq">＝</span>`;
  }
  const ilvl = o => t("ilvl", { n: o.ilvl || 1 });
