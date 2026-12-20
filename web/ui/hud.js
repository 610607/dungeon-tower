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
      const skill = locked ? "locked" : id || "empty";
      if (el.dataset.skill !== skill) {
        el.dataset.skill = skill;
        el.innerHTML = locked ? "<span>·</span>" : id ? `${icon(G.SKILLS[id].art, "sm")}<div class="cdm"></div>` : "<span>＋</span>";
        el.title = locked ? t("locked") : id ? t("skill." + id) : t("skill_none");
      }
      const m = el.querySelector(".cdm");
      if (m && id) { const h = Math.round(Math.max(0, Math.min(1, st.skillCd[i] / G.SKILLS[id].cd)) * 100) + "%"; if (m.dataset.h !== h) { m.style.height = h; m.dataset.h = h; } }
    });
    const dc = G.digCost(), lockDig = dc == null ? digLock() : null, nf2 = st.floors.length + (dc != null || lockDig ? 1 : 0), th = Math.min(44, Math.floor(128 / Math.max(1, nf2)));
    let lh = st.floors.map((fl, fi) => {
      const s = floorState(fl, fi), alarm = s === "broken" || s === "boss", b = fl.boss && G.findBoss(fl.boss);
      const face = b ? `<div class="lt-face${b.revive > 0 ? " dead" : ""}">${icon(artOf("boss", b), "sm")}</div>` : `<div class="lt-face none">?</div>`;
      return `<button class="lt s-${s}${fi === ui.activeFi ? " on" : ""}${alarm ? " alarm" : ""}" data-fi="${fi}" title="${(b ? nameOf("boss", b) : t("lm_none")) + " · " + t("lst_" + s)}" style="height:${th}px">${face}<b>${t("floor", { n: fl.depth })}</b></button>`;
    }).join("");
    if (dc != null) lh += `<button class="lt dig${st.magic >= dc ? " can" : ""}" data-dig="1" title="${t("lm_dig_tip", { n: st.floors.length + 1 })}" style="height:${th}px"><b>＋B${st.floors.length + 1}</b><i>${nf(dc)}</i></button>`;
    else if (lockDig) lh += `<button class="lt dig lock" data-dig="lock" data-need="${lockDig.need}" title="${t("dig_lock", { n: st.floors.length + 1, name: runeName(lockDig.direct) })}" style="height:${th}px"><b>🔒</b><i>${t("floor", { n: st.floors.length + 1 })}</i></button>`;
    lh += `<button class="lt${G.presets().wait != null ? " alarm" : ""}" data-presets="1" title="${t("preset_t")}" style="height:44px;margin-top:auto"><b>${t("preset_btn")}</b></button>`;
    if (lh !== ltabsHtml) { $("ltabs").innerHTML = lh; ltabsHtml = lh; }
  }
  // 下一层的开掘节点还没学到前置：层签底下留一个锁着的“＋”，点了去天赋页选中缺的那个（核心算，G.digLock）
  const digLock = () => G.digLock();
  $("dust-pill").addEventListener("click", () => toast(t("dust_tip")));
  $("ltabs").addEventListener("click", e => {
    const b = e.target.closest(".lt"); if (!b || b.dataset.presets) return;
    if (b.dataset.dig === "lock") {
      toast(b.title); ui.runeSel = b.dataset.need; goTab("rune"); return;
    }
    if (b.dataset.dig) {
      const st = S(), dc = G.digCost(); if (dc == null) return;
      if (st.magic < dc) { toast(t("lm_dig_short", { c: nf(dc - st.magic) })); return; }
      const n0 = st.floors.length;
      if (G.dig().ok && S().floors.length > n0) {
        save(); ui.tab = "here"; setFloor(S().floors.length - 1);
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
    if (i >= st.slots.length) { ui.tab = "rune"; dirty = true; saveUi(); return; }
    const r = b.getBoundingClientRect(), el = $("sheet");
    sheetCtx = { skill: i };
    el.innerHTML = `<div class="sh-h"><b>${t("skill_pick", { n: i + 1 })}</b><button class="sm" data-x="1">✕</button></div>` + st.skills.map(id => `<button class="pick" data-sk="${id}">${icon(G.SKILLS[id].art, "sm")}<div><div class="pn">${t("skill." + id)}${st.slots[i] === id ? " ✓" : ""}</div><div class="ps">${skillText(id)}</div></div></button>`).join("");
    el.classList.add("on");
    Surface.place(el, r, "below");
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
    ["raid", st => G.raidReady() && !st.cleared.length, st => st.cleared.length > 0 || ui.tab === "region"],
  ];
  function renderCoach() {
    const st = S(), done = st.coach || {}, mark = k => { if (!done[k]) G.setCoach(k); };
    let cur = null;
    for (const [k, show, fin] of COACH) {
      if (done[k]) continue;
      if ((done["s_" + k] || k !== "deploy") && fin(st)) { mark(k); continue; }
      // 已经在提示指的那一页上，就不再占一行
      if ({ rune: "rune", dust: "bag", raid: "region" }[k] === ui.tab) continue;
      if (k === "deploy" && (ui.tab !== "here" || ui.slotSel || ui.pick || $("offer").classList.contains("on"))) continue;
      if (show(st)) { mark("s_" + k); cur = k; break; }
    }
    const h = cur ? `<span>${t("coach." + cur)}</span><button class="sm" data-coach="${cur}">✕</button>` : "";
    const el = $("coach");
    if (el.innerHTML !== h) { el.innerHTML = h; el.classList.toggle("on", !!cur); }
  }
  $("coach").addEventListener("click", e => { const b = e.target.closest("[data-coach]"); if (b) { G.setCoach(b.dataset.coach); save(); renderCoach(); } });
  const setHudTitle = (el, value) => { if (el.title !== value) el.title = value; };
  const setHudText = (el, value) => { if (el.textContent !== value) el.textContent = value; };
  const packLabel = document.createTextNode(""), packBar = document.createElement("i");
  packBar.className = "pk-bar";
  $("pack-chip").append(packLabel, packBar);
  function renderHUD() {
    const st = S(), rid = st.region, m = G.metrics();
    sampleHunt(st);
    syncSpec(st);
    setHudText($("mps-num"), t("per_min", { n: nf(m.magicPerMin * TS * ui.speed) })); if (!$("magic-pill").dataset.kw) setHudTitle($("mps-num"), t("per_min_tip"));
    setHudText($("dust-pill"), t("dust", { n: nf(st.dust) })); if (!$("dust-pill").dataset.kw) setHudTitle($("dust-pill"), t("dust_tip"));
    const camp = G.campOf(rid), hc = `<span>${regionName(rid)}${camp ? `<s class="hc-c">·${t("camp." + camp)}</s>` : ""}</span><span class="hc-t">${t("heat_chip", { t: LOC.tier_name[st.tier || 0], n: G.heatOf(rid) + 1 })}</span>`;
    if ($("heat-chip").innerHTML !== hc) $("heat-chip").innerHTML = hc;
    // 胶囊：顶栏唯一的待办。卡包满 > 有卡包 > 可迎战 > 都没有
    const np = st.packs.length, raidOk = G.raidReady() && !st.cleared.includes(rid);
    const capState = np >= m.packCap ? "full" : np ? "ready" : raidOk ? "raid" : "none";
    // 宝箱式冷却：胶囊底边一条进度，没卡包时写倒计时
    const cd = m.packGoal || 1, left = m.packIn ?? 0;
    const pk = capState === "full" ? t("cap_full", { n: np, cap: m.packCap }) : capState === "ready" ? t("cap_open", { n: np }) : capState === "raid" ? t("cap_raid") : boxProgress(m);
    const progress = Math.round((1 - Math.min(1, left / cd)) * 100) + "%";
    if (packLabel.data !== pk) packLabel.data = pk;
    if (packBar.style.width !== progress) packBar.style.width = progress;
    const pc = "chip2 " + capState;
    if ($("pack-chip").className !== pc) $("pack-chip").className = pc;
    setHudTitle($("spd"), t("spd_tip"));
    setHudText($("pause"), ui.paused ? t("resume") : t("pause"));
    $("pause").classList.toggle("on", ui.paused);
    if ($("offer").classList.contains("on")) {
      const tag = $("offer").querySelector(".live-tag"), note = t(ui.paused ? "pack_paused" : "pack_live_note");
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
      return { name: t("hud_pack_h"), kind: "", h: row(boxProgress(m)) + row(t("hud_pack_n", { n: st.packs.length, cap: m.packCap }))
        + row(t("hud_pack_rate", { n: r2(m.packsPerMin * TS) })) + (st.packs.length ? dim(t("hud_click_pack")) : dim(t("pack_none_tip"))) + dim(t("hud_pack_full")) };
    }
    if (id === "dust") return { name: t("hud_dust_h"), kind: "", h: row(t("hud_now", { n: nf(st.dust) })) + dim(t("dust_tip")) };
    return null;
  }
  $("heat-chip").addEventListener("click", () => { ui.tab = "region"; dirty = true; saveUi(); });
  $("pack-chip").addEventListener("click", () => {
    const st = S();
    if (st.packs.length) openPack(st.packs.length > 1);
    else if (G.raidReady() && !st.cleared.includes(st.region)) { ui.tab = "region"; dirty = true; saveUi(); }
    else toast(t("pack_none_tip"));
  });
  $("spd").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; setSpeed(+b.dataset.s); });
  $("pause").addEventListener("click", () => { ui.paused = !ui.paused; dirty=true; renderHUD(); });
  $("set-btn").addEventListener("click", () => { ui.tab = ui.tab === "set" ? "here" : "set"; $("set-btn").classList.toggle("on", ui.tab === "set"); dirty = true; saveUi(); });
  function setSpeed(v) { if (v !== 1) speedTouched = true; ui.speed = v; for (const x of $("spd").children) x.classList.toggle("on", +x.dataset.s === v); }
  window.__speed = setSpeed;
  window.__floor = setFloor;

  // ---------- 页面：本层（手机才有页签）/ 天赋 / 背包 / 地区 ----------
  const TAB_FEAT = Object.fromEntries(Object.entries(routes).map(([id,r])=>[id,r.feature]));
  function featNeedText(id) {
    const c = (DATA.feats || {})[id] || {}, st = S();
    if (c.packs != null) return t("feat_need_packs", { n: Math.max(1, c.packs - (st.packsGot || 0)) });
    if (c.heat) return t("feat_need_heat", { region: t("region." + c.heat[0]), n: c.heat[1] + 1 });
    if (c.region) return t("feat_need_region", { region: t("region." + c.region) });
    return t("feat_need_soon");
  }
  const newTabs = new Set();  // 刚开放、还没点进去过的页签（#646 试玩：只多一个红点看不出来）
  const TAB_LABEL = Object.fromEntries(Object.entries(routes).map(([id,r])=>[id,r.label]));
  // 底栏红点：买得起的天赋个数，核心一次算完（原来界面挨个问 72 遍）
  const affordableRuneCount = () => G.runesAffordable();
  const power = (kind, o) => o ? G.power(kind, o) : 0;
  const ilvl = o => t("ilvl", { n: o.ilvl || 1 });

  function boxProgress(m) {
    const n = Math.floor(100*(1-Math.min(1,m.packIn/(m.packGoal || m.packCd || 1))));
    return t("box_pct",{n});
  }
  // 只比较本次游戏中同区同星、实际完成的普通队。按游戏时间折回一倍速。
  let huntSample;
  function sampleHunt(st) {
    const key = [st.seed,st.region,st.tier,G.heatOf(st.region),G.campOf(st.region)].join("/");
    const layout = st.floors.map(f => [f.boss,...f.items,...f.mobs].map(u => {
      const o = u && G.findGear(u);
      return o ? u + ":" + (o.lines || []).map(l => LPOS.map(k => l[k]?.rune ? l[k].rune.uid+"-"+l[k].rune.t : "").join(".")).join(";") : u;
    }).join(",")).join("/");
    if (!huntSample || key !== huntSample.key || st.time < huntSample.start) {
      huntSample = {key,layout,start:st.time};
    } else if (layout !== huntSample.layout) {
      const prev = currentRates(st);
      huntSample = {key,layout,start:st.time,prev};
    }
  }
  function currentRates(st) {
    const win = Math.min(60,st.time-huntSample.start);
    const rows = (st.recentParties || []).filter(r => r.region===st.region && r.t>huntSample.start && r.total);
    if (rows.length < 3 || win < 10) return null;
    const sum = k => rows.reduce((s,r) => s+r[k],0);
    return {s:Math.round(win/TS),stops:r2(sum("stopped")*60*TS/win),boxes:r2(sum("credit")*3600*TS/win/G.metrics().packCd),rate:Math.round(rows.filter(r=>r.ok).length*100/rows.length)};
  }
  function huntRates() {
    const st=S();
    if (!huntSample) sampleHunt(st);
    const render = (r,label) => `<div class="hunt-rate"><b>${label} · ${t("trial_rate",{s:r.s})}</b><div>${t("trial_stops",{n:r.stops})} · ${t("stop_label")} ${r.rate}% · ${t("trial_boxes",{n:r.boxes})}</div></div>`;
    const cur=currentRates(st), prev=huntSample.prev;
    const n=(st.recentParties || []).filter(r=>r.region===st.region && r.t>huntSample.start).length;
    return (prev ? render(prev,t("trial_prev")) : "") + (cur ? render(cur,prev?t("trial_now"):regionName(st.region)) : '<div class="hunt-rate">'+t("trial_wait",{n})+'</div>') +
      (G.featOpen("glyph") ? '<div class="small">'+t("trial_pity",{n:B.glyph_pity-(st.glyphMisses||0)})+'</div>' : "");
  }
