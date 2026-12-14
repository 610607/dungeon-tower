  // 两种尺寸共用原始数值。只在绘制时限定百分比。
  function meter(value, max) {
    const fill = max > 0 ? Math.min(100, Math.max(0, 100 * value / max)) : 0;
    return `<span class="xp-line" aria-hidden="true"><i style="width:${fill.toFixed(2)}%"></i></span>`;
  }
  function sprite(key, size) {
    return `<span class="art-icon" aria-hidden="true" style="${artStyle(key, size, 3)}"></span>`;
  }
  // The miniature and its slot share click, drag and drop handling.
  function formationCell(target) {
    const stand = target.closest("[data-stand]");
    return stand ? document.querySelector(`#floorpane [data-slot="${stand.dataset.stand}"], #page-body [data-slot="${stand.dataset.stand}"]`) : target.closest(".cell");
  }
  function entourage(kind, fi, slots) {
    const actors = [];
    slots.forEach((uid, si) => {
      const unit = uid && findAny(kind, uid);
      if (!unit) return;
      const key = artOf(kind, unit, true);
      const active = slotSel?.fi === fi && slotSel.kind === kind && slotSel.si === si;
      actors.push(`<button class="stand${unit.revive > 0 ? " fallen" : ""}" data-stand="${kind}:${fi}:${si}"
        aria-label="${nameOf(kind,unit)}" aria-pressed="${active}">${sprite(key,48)}</button>`);
    });
    return actors.length ? `<div class="flank ${kind}">${actors.join("")}</div>` : "";
  }
  function throne(fi, b, selected) {
    const fl = S().floors[fi];
    return `<div class="hall-stage">${royalSeat(fi,b,selected)}${entourage("mob",fi,fl.mobs)}${entourage("item",fi,fl.items)}</div>`;
  }
  function royalSeat(fi, b, selected) {
    const attrs = `data-slot="boss:${fi}:0" aria-pressed="${selected}"`;
    const cls = "cell lm" + (selected ? " sel" : "");
    if (!b) {
      const spare = S().bosses.some(o => !G.placeOf("boss", o.uid));
      return `<button class="${cls} none" ${attrs}><span class="lm-q">?</span>
        <span class="lm-nm">${t("lm_none")}</span><span class="lm-lv">${t(spare ? "lm_pick" : "lm_how")}</span></button>`;
    }
    const points = G.bossTalPoints(b), xp = b.xp || 0, need = G.bossXpNeed(b);
    return `<button class="${cls} r3${b.revive > 0 ? " dead" : ""}" ${attrs} data-drag="1">
      <span class="lm-pic">${sprite(artOf("boss", b, true), PHONE() ? 96 : 144)}</span>
      ${b.revive > 0 ? `<span class="lm-rev">${reviveTime(b.revive)}</span>` : ""}
      <span class="lm-nm">${nameOf("boss", b)}</span>
      <span class="lm-lv">${t("lv", { n: b.lv })} · ${t("boss_xp", { n: xp, need })}</span>
      ${meter(xp, need)}${points ? `<span class="lm-pt" data-btree="${b.uid}">${t("lm_pt", { n: points })}</span>` : ""}
    </button>`;
  }

  // 每条只显示一个阶段的进度。觉醒看等级，王座下方看当前级的经验。
  // only：只列这一层自己的（层主、部下），用在目标页的其它层
  function milestones(fl, only) {
    const st = S(), b = fl.boss && G.findBoss(fl.boss), rows = [];
    function add(key, text, value, max, attr) {
      const progress = max ? `<strong>${nf(value)} / ${nf(max)}</strong>${meter(value, max)}` : "";
      rows.push(`<div class="milestone${attr ? " go" : ""}" ${attr || ""}>${sprite(key, 32)}<span>${text}</span>${progress}</div>`);
    }
    // 主线：本区的勇者小队。排第一条，点了去地区页
    const rid = st.region;
    if (!only && !st.cleared.includes(rid)) {
      const region = regionName(rid), hm = G.heatMaxOf(rid), need = G.raidNeed(rid), got = G.stopsIn(rid), go = `data-goto="region"`;
      if (hm < B.raid_gate) add("chest.3", t("goal_main_heat", { region, n: B.raid_gate + 1, s: need - got }), G.heatOf(rid), B.raid_gate, go);
      else if (got < need) add("chest.3", t("goal_main_stops", { region, n: need - got }), got, need, go);
      else if (G.raidReady()) add("chest.3", t("goal_main_raid", { region }), 0, 0, go);
      else if (!st.raid) add("chest.3", t("goal_main_cd", { region, s: secs(st.raidCd[rid] || 0) }), 0, 0, go);
    }
    if (b) {
      const key = portraitOf("boss", b), points = G.bossTalPoints(b);
      if (b.revive > 0) add(key, t("dk_sum_boss_dead", { s: reviveTime(b.revive) }));
      else if (points) add(key, t("lm_pt", { n: points }));
      const tier = (G.BOSSES[b.id].aw || []).find(a => b.lv < a.lv);
      if (tier && G.featOpen("awaken")) add(key, t("goal_aw", { name: nameOf("boss", b) }), b.lv, tier.lv);
    }
    const seen = new Set();
    for (const uid of fl.mobs) {
      const m = uid && G.findMob(uid), o = m && G.ownMob(m);
      if (!o || seen.has(o.id)) continue;
      seen.add(o.id);
      const f = (G.MOBS[o.id].forms || []).find(x => !G.formOpen(o, x));
      if (!f) continue;
      const what = t("rec." + f.need.key.replace(":", "_"));
      add(portraitOf("mob", o), t("goal_form", { form: t("form." + o.id + "_" + f.id), what }),
        Math.min(G.recOf(o, f.need), f.need.n), f.need.n);
    }
    if (only) return rows.length ? `<section class="milestones"><h3>${t("goal_floor", { n: fl.depth, name: b ? nameOf("boss", b) : t("lm_none") })}</h3>${rows.join("")}</section>` : "";
    // 630 队要几小时（设计者 12-13 保留），中间的台阶都列进来：下一个营地、难度奖励、下一层
    const nc = ((G.region().camps) || []).filter(c => !G.campOpen(st.region, c.id)).sort((a, b) => a.open - b.open)[0];
    if (nc) add("chest.3", t("goal_camp", { name: t("camp." + nc.id) }), G.heatMaxOf(st.region), nc.open, `data-goto="region"`);
    const ladder = G.nextLadder(st.region);
    if (ladder) add("chest.3", t("goal_ladder", { what: t("ladder." + ladder.kind) }), G.heatMaxOf(st.region), ladder.lv);
    const cost = G.digCost();
    if (cost != null) add("icon.t.dig_b2", t("goal_depth", { n: st.floors.length + 1 }), Math.min(cost, st.magic), cost, `data-digrow="1"`);
    else {
      // 下一层锁在天赋上：写出缺的那个天赋，进度是现在能学的那一步的价钱（复试：B3 的前置链藏在天赋树顶上）
      const lk = digLock();
      // 复试：先写 1500 后变 21.0k，玩家不知道 B3 到底要多少。整条链写出来：几步、下一步、合计
      if (lk) {
        const steps = lk.chain.map(id => G.RUNES[id].costs[G.nodeLv(id)] || 0), c = steps[0], total = steps.reduce((a, x) => a + x, 0);
        add("icon.t.dig_b2", t("dig_chain", { n: st.floors.length + 1, k: lk.chain.length, name: runeName(lk.need), total: nf(total) }), Math.min(c, st.magic), c, `data-goto="rune" data-need="${lk.need}"`);
      }
    }
    return `<section class="milestones"><h3>${t("goal_h")}</h3>${rows.join("") || t("goal_none")}</section>`;
  }
  // 目标页（设计者 12-14：从层主页下面搬出来，单独一页，随时点得到）：主线和当前层在前，其它层跟在后面
  function pageGoal() {
    const st = S();
    return `<div class="goal-page">${milestones(st.floors[activeFi])}${st.floors.map((fl, fi) => fi === activeFi ? "" : milestones(fl, true)).join("")}</div>`;
  }
  function reserveTabs(active, counts, filter, better) {
    const tabs = ["hunt", "mob", "item", "boss"].map(k => {
      const badge = k === "hunt" ? sprite("icon.t.drop_rate", 18) : `<small>${counts[k]}</small>`;
      return `<button class="sm" aria-pressed="${active === k}" data-dk="${k}">${t("tab_" + k)}${badge}</button>`;
    });
    return `<div class="reserve-tabs">${tabs.join("")}</div>` +
      (filter ? `<button class="tog ${better ? "on" : ""}" data-better="1">${t("dk_better")}</button>` : "");
  }
