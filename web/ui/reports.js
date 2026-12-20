  // ---------- 地区详情 / 讨伐战报 / 离线汇报 ----------
  function openRegions() {
    const st = S();
    let h = `<div class="mhead"><h2>${t("region_t")}</h2><button class="sm" data-close="1">✕</button></div>`;
    for (const R of DATA.regions) {
      const info = G.regionInfo(R.id), cur = R.id === st.region, prev = R.unlock && regionName(R.unlock);
      const drops = [...new Set(R.pool.map(p => p[0] === "item" ? t("item." + p[1]) : p[0] === "mob" ? t("mob." + p[1]) : p[0] === "skill" ? t("skill." + p[1]) : ""))].filter(Boolean);
      const aff = Object.entries(R.affix_w || {}).sort((a, b) => b[1] - a[1]).map(([id]) => t("affix_name." + id));
      if (!info.open) { h += `<div class="rg locked"><div class="rh"><b>${regionName(R.id)}</b><span class="chip">${t("region_locked", { prev })}</span><span class="small">${t("region_scale", { n: R.scale })} · ${t("region_bounty", { n: R.bounty })}</span></div></div>`; continue; }
      h += `<div class="rg ${cur ? "cur" : ""}"><div class="rh"><b>${regionName(R.id)}</b>${cur ? `<span class="chip">${t("region_cur")}</span>` : `<button class="sm gold" data-go="${R.id}" ${st.raid ? "disabled" : ""}>${t("region_go")}</button>`}</div>
        <div class="rs">${t("region_scale", { n: R.scale })} · ${t("region_bounty", { n: R.bounty })} · ${t("box_rule")}</div>
        <div class="rs">${t("region_kinds")}：${info.kinds.map(k => { const a = (G.KINDS[k] || {}).armor || 0; return t("kind." + k) + (a ? `（${t("armor_tag", { name: LOC.armor_name[a], p: Math.round((B.armor_pct[a] || 0) * 100) })}）` : ""); }).join("、")}</div>
        <div class="rs">${info.traits.map(x => `<span class="chip">${t("trait." + x)}：${traitDesc(x)}</span>`).join("")}${info.kinds.map(k => G.KINDS[k]).filter(k => (k.act || []).length || k.taunt || k.aim).map(k => `<span class="chip vsk">${t("kind." + k.id)}：${kindAbility(k)}</span>`).join("")}</div>
        <div class="rs">${t("region_drops")}：${drops.join("、")}</div>
        <div class="rs">${t("region_affix")}：${aff.join("、")} · ${t("region_unique")}：${t("item." + R.unique)} · ${t("region_raid_boss")}：${R.raid_boss.map(b => t("boss." + b)).join("、")}</div></div>`;
    }
    $("mbox").innerHTML = h;
    $("modal").classList.add("on");
  }
  function closeModal() { releaseSpec(); $("modal").classList.remove("on"); renderHUD(); }
  $("modal").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (e.target === $("modal") || (b && b.dataset.close)) { closeModal(); return; }
    if (b?.dataset.watch != null) { const id=+b.dataset.watch, v=S().visitors.find(o=>o.id===id);
      const result=G.watchVisitor(id); closeModal();
      if (result.ok) { save(); toast(id?t("pc_seen",{name:advName(v)}):t("pc_watchoff")); }
      dirty=true; return; }
    if (b?.dataset.prison) { closeModal(); openJail(); return; }
    if (b && b.hasAttribute("data-review-floor")) {
      closeModal();
      ui.tab = "here";
      setSel(null);
      ui.pick = ui.slotSel = null;
      ui.dkDetail = false;
      setFloor(Number(b.dataset.reviewFloor));
      dkAuto = false;
      return;
    }
    if (b && b.dataset.go) { G.setRegion(b.dataset.go); save(); closeModal(); toast(t("region_now", { name: regionName(b.dataset.go) })); dirty = true; }
    if (b?.dataset.bnode) { confirmSpecSwap = false; ui.btSel = b.dataset.bnode; renderBossTree(); }
    if (b?.dataset.spec) specCommand(b.dataset.spec);
  });
  let raidLog = null, raidSpeed = null, raidFollowFi = -1;
  function sampleRaid() {
    const rv = S().visitors.filter(v => v.isRaid && !v.done && v.progress >= 0);
    if (!rv.length) return;
    const fi = Math.min(...rv.map(v => v.fi));
    if (fi !== raidFollowFi) {
      raidFollowFi = fi;
      if (!ui.sel && ui.activeFi !== fi) setFloor(fi);
    }
  }

  function recordCrossing(fx) {
    if (!raidLog || raidLog.party !== fx.party) {
      raidLog = {party:fx.party, fl:{}, members:new Set(), hpMax:0, spMax:0};
    }
    if (!raidLog.members.has(fx.vid)) {
      raidLog.members.add(fx.vid);
      raidLog.hpMax += fx.hpMax;
      raidLog.spMax += fx.spMax;
    }
    const e = raidLog.fl[fx.fi] ??= {start:fx.at, entrants:new Set(), hp0:0, sp0:0, hp1:0, sp1:0, passed:new Map()};
    e.t = fx.at - e.start;
    if (!e.entrants.has(fx.vid)) {
      e.entrants.add(fx.vid);
      e.hp0 += fx.phase === "enter" ? fx.hp : fx.hpMax;
      e.sp0 += fx.phase === "enter" ? fx.sp : fx.spMax;
    }
    // A returning visitor replaces their earlier crossing, never counting twice.
    const last = e.passed.get(fx.vid);
    if(last) { e.hp1 -= last.hp; e.sp1 -= last.sp; e.passed.delete(fx.vid); }
    if(fx.phase === "pass") {
      e.passed.set(fx.vid,fx); e.hp1 += fx.hp; e.sp1 += fx.sp;
    }
  }
  function raidLines() {
    if (!raidLog) return "";
    const L = raidLog, rows = S().floors.map((f, fi) => {
      const e = L.fl[fi];
      if (!e) return `<tr><td>B${f.depth}</td><td colspan="3" class="small">${t("rl_never")}</td></tr>`;
      const pc = (x, max = L.hpMax) => Math.max(0, Math.min(100, Math.round(x / Math.max(1,max) * 100))) + "%";
      return `<tr><td><button class="sm" data-review-floor="${fi}">B${f.depth} ›</button></td><td>${t("rl_time", { s: Math.round(e.t / TS) })}<small>${t("rl_passed", { n:e.passed.size, total:e.entrants.size })}</small></td><td>${t("rl_hp", { a: pc(e.hp0), b: pc(e.hp1) })}</td><td>${t("rl_sp", { a: pc(e.sp0,L.spMax), b: pc(e.sp1,L.spMax) })}</td></tr>`;
    });
    raidLog = null; raidFollowFi = -1;
    return `<table class="rl"><tr><th>${t("rl_floor")}</th><th>${t("rl_t")}</th><th>${t("rl_h")}</th><th>${t("rl_s")}</th></tr>${rows.join("")}</table><div class="small">${t("rl_tip")}</div>`;
  }
  function raidResult(win, rid) {
    if (raidSpeed != null) { setSpeed(raidSpeed); raidSpeed = null; }
    let left = null, escaped = 0;
    if (!win && raidLog) { const fs = Object.keys(raidLog.fl).map(Number), e = fs.length ? raidLog.fl[Math.max(...fs)] : null; if (e?.passed.size && raidLog.hpMax) { escaped = e.passed.size; left = Math.max(1, Math.round(e.hp1 / raidLog.hpMax * 100)); } }
    const lines = raidLines(), st = S(), next = DATA.regions.find(r => r.unlock === (rid || st.region));
    const body = win ? (next ? t("raid_win_s", { next: regionName(next.id) }) : t("raid_final_s", { name: regionName(rid || st.region) })) : t("raid_lost_s") + (left != null ? "<br>" + t("raid_lost_left", { p:left, n:escaped, floor:st.floors.length }) : "");
    $("mbox").innerHTML = `<div class="mhead"><h2>${win ? t("toast_raid_win") : t("toast_raid_lost")}</h2></div><div style="font-size:13.5px;margin:8px 0 10px;line-height:1.6">${body}</div>${lines}<div class="row-btns" style="margin-top:10px">${win && next && S().open.includes(next.id) && S().region !== next.id ? `<button class="gold" data-go="${next.id}">${t("go_next", { name: regionName(next.id) })}</button>` : ""}<button class="${win ? "" : "gold"}" data-close="1">${t("ok")}</button></div>`;
    $("modal").classList.add("on");
  }
  const spanText = s => { const hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60); return hh ? t("t_h", { h: hh, m: mm }) : t("t_m", { m: mm }); };
  // 离开期间的战斗：读档只记下要推多久，这里每帧推一小段，弹窗里走进度条；推完换成回报
  let catching = null;
  function startCatchUp() {
    const left = S().catchUp || 0;
    if (!(left > 0)) { showOffline(); return; }
    catching = { total: left, left };
    $("mbox").innerHTML = `<div class="mhead"><h2>${t("offline_t")}</h2></div><div role="status" style="font-size:14px;margin:8px 0 14px;line-height:1.7"><div>${t("offline_run")}</div><span class="xp-line" aria-hidden="true"><i id="offline-bar" style="width:0%"></i></span><strong id="offline-pct">0%</strong></div>`;
    $("modal").classList.add("on");
  }
  // 主循环每帧调：还在推就占用这一帧（约 12 毫秒），返回真；在线的推进先停着
  function catchUpStep() {
    if (!catching) return false;
    const t0 = performance.now();
    do { catching.left = G.catchUp(10); } while (catching.left > 0 && performance.now() - t0 < 12);
    const p = Math.round(100 * (1 - catching.left / catching.total));
    const bar = $("offline-bar"), pct = $("offline-pct");
    if (bar) bar.style.width = p + "%";
    if (pct) pct.textContent = p + "%";
    if (catching.left > 0) return true;
    catching = null; dirty = true;
    showOffline();
    return true;
  }
  // 整塔预设（docs/design/34-presets.md）：三份；切换先看对照，确认后等来客离塔再整套换上
  const presetName = p => p.name || t("preset_n", { n: p.i + 1 });
  const presetWho = (kind, uid) => { const st = S(), o = kind === "boss" ? G.findBoss(uid) : (kind === "mob" ? st.mobs : st.items).find(x => x.uid === uid); return o ? nameOf(kind, o) : t("preset_gone"); };
  const presetAt = p => p ? t("preset_at", { f: t("floor", { n: S().floors[p.fi].depth }), n: p.si + 1 }) : t("preset_store");
  function showPresets(plan) {
    const v = G.presets();
    let body;
    if (v.wait != null) {
      body = `<div class="rg"><div class="rh"><b>${t("preset_wait_t", { name: presetName(v.list[v.wait]) })}</b><span class="chip">${t("preset_here", { n: v.here })}</span></div><div class="rs">${t("preset_wait_d")}</div></div><button class="gold" data-preset="cancel">${t("preset_cancel")}</button>`;
    } else if (plan) {
      const p = v.list[plan.i], rows = [];
      plan.moves.forEach(m => rows.push(t("preset_move", { name: presetWho(m.kind, m.uid), a: presetAt(m.from), b: presetAt(m.to) })));
      if (plan.runes) rows.push(t("preset_runes", { n: plan.runes }));
      plan.specs.filter(x => x.ok).forEach(x => rows.push(t("preset_spec", { name: presetWho("boss", x.uid) })));
      const miss = [];
      plan.missing.forEach(m => miss.push(t("preset_miss", { a: presetAt(m) })));
      plan.runesMissing.forEach(m => miss.push(t("preset_miss_rune", { name: presetWho(S().mobs.some(x => x.uid === m.uid) ? "mob" : "item", m.uid) })));
      plan.specs.filter(x => !x.ok).forEach(x => miss.push(t("preset_miss_spec", { name: presetWho("boss", x.uid) })));
      body = `<div class="rg"><div class="rh"><b>${t("preset_plan_t", { name: presetName(p) })}</b><span class="chip">${t("preset_changes", { n: rows.length })}</span></div>${rows.length ? rows.map(x => `<div class="rs">${x}</div>`).join("") : `<div class="rs">${t("preset_same")}</div>`}</div>`
        + (miss.length ? `<div class="rg"><div class="rh"><b>${t("preset_missing_t")}</b><span class="chip">${miss.length}</span></div>${miss.map(x => `<div class="rs">${x}</div>`).join("")}</div>` : "")
        + `<div class="rs">${plan.wait ? t("preset_will_wait", { n: v.here }) : t("preset_now")}</div><button class="gold" data-preset="go:${plan.i}">${t("preset_go")}</button> <button class="sm" data-preset="back">${t("preset_back")}</button>`;
    } else {
      body = v.list.map(p => `<div class="rg"><div class="rh"><b>${presetName(p)}</b><span class="chip">${p.saved ? t("preset_floors", { n: p.floors }) : t("preset_empty")}</span></div><div class="rs"><button class="sm" data-preset="plan:${p.i}"${p.saved ? "" : " disabled"}>${t("preset_switch")}</button> <button class="sm" data-preset="save:${p.i}">${t("preset_save")}</button></div></div>`).join("");
    }
    $("mbox").innerHTML = `<div class="mhead"><h2>${t("preset_t")}</h2><button class="sm" data-close="1">✕</button></div>${body}`;
    $("modal").classList.add("on");
  }
  document.addEventListener("click", e => {
    if (e.target.closest("[data-presets]")) { showPresets(); return; }
    const b = e.target.closest("[data-preset]"); if (!b) return;
    const [op, i] = b.dataset.preset.split(":");
    if (op === "plan") showPresets(G.presetPlan(+i));
    else if (op === "save") { G.presetSave(+i); toast(t("preset_saved", { name: presetName(G.presets().list[+i]) })); showPresets(); }
    else if (op === "go") { const r = G.presetSwitch(+i); if (r.wait) showPresets(); else closeModal(); }
    else if (op === "cancel") G.presetCancel();
    else showPresets();
  });
  function showOffline() {
    const o = S().offline; if (!o) { if ($("offline-bar")) closeModal(); return; }
    const rows = [t("offline_s", { t: spanText(o.secs), n: nf(o.gain) }),
      o.sim > 0 && t("offline_sim", { t: spanText(o.sim / TS) }),
      (o.stopped > 0 || o.lost > 0) && t("offline_parties", { a: o.stopped || 0, b: o.lost || 0 }),
      o.packs > 0 && t("offline_packs", { n: o.packs }),
      o.pending > 0 && t("offline_pending", { n: o.pending }),
      o.preset != null && t("offline_preset", { name: presetName(G.presets().list[o.preset]) })].filter(Boolean);
    $("mbox").innerHTML = `<div class="mhead"><h2>${t("offline_t")}</h2></div><div style="font-size:14px;margin:8px 0 14px;line-height:1.7">${rows.join("<br>")}</div><button class="gold" data-close="1">${t("ok")}</button>`;
    $("modal").classList.add("on");
    G.clearOffline();
  }
