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
      const active = ui.slotSel?.fi === fi && ui.slotSel.kind === kind && ui.slotSel.si === si;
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

  // 目标页的行由核心算（G.goals，见 docs/view-api.md），这里只把 id 和秒数翻成文字、画出来。
  // only：只列这一层自己的（层主、部下），用在目标页的其它层
  const GOAL_ICON = { chest: "chest.3", dig: "icon.t.dig_b2" };
  function goalArgs(a) {
    const o = { ...a };
    if (a.region != null) o.region = regionName(a.region);
    if (a.boss != null) { const b = G.findBoss(a.boss); o.name = b ? nameOf("boss", b) : ""; }
    if (a.camp != null) o.name = t("camp." + a.camp);
    if (a.rune != null) o.name = runeName(a.rune);
    if (a.form) o.form = t("form." + a.form[0] + "_" + a.form[1]);
    if (a.rec != null) o.what = t("rec." + a.rec.replace(":", "_"));
    if (a.ladder != null) o.what = t("ladder." + a.ladder);
    if (a.rev != null) o.s = reviveTime(a.rev);
    if (a.cd != null) o.s = secs(a.cd);
    if (a.total != null) o.total = nf(a.total);
    return o;
  }
  function goalIcon(ic) {
    if (typeof ic === "string") return GOAL_ICON[ic];
    if (ic.boss != null) return portraitOf("boss", G.findBoss(ic.boss));
    const m = G.findMob(ic.mob);
    return portraitOf("mob", G.ownMob(m));
  }
  const GOAL_GO = { region: () => `data-goto="region"`, dig: () => `data-digrow="1"`, rune: r => `data-goto="rune" data-need="${r.need}"` };
  function milestones(fl, only) {
    const st = S(), fi = st.floors.indexOf(fl), b = fl.boss && G.findBoss(fl.boss);
    const rows = G.goals(fi, !!only).map(r => {
      const progress = r.max ? `<strong>${nf(r.v)} / ${nf(r.max)}</strong>${meter(r.v, r.max)}` : "";
      const attr = r.go ? GOAL_GO[r.go](r) : "";
      return `<div class="milestone${attr ? " go" : ""}" ${attr}>${sprite(goalIcon(r.icon), 32)}<span>${t(r.key, goalArgs(r.args))}</span>${progress}</div>`;
    });
    if (only) return rows.length ? `<section class="milestones"><h3>${t("goal_floor", { n: fl.depth, name: b ? nameOf("boss", b) : t("lm_none") })}</h3>${rows.join("")}</section>` : "";
    return `<section class="milestones"><h3>${t("goal_h")}</h3>${rows.join("") || t("goal_none")}</section>`;
  }
  // 目标页（设计者 12-14：从层主页下面搬出来，单独一页，随时点得到）：主线和当前层在前，其它层跟在后面
  function pageGoal() {
    const st = S();
    return `<div class="goal-page">${milestones(st.floors[ui.activeFi])}${st.floors.map((fl, fi) => fi === ui.activeFi ? "" : milestones(fl, true)).join("")}</div>`;
  }
  function reserveTabs(active, counts, filter, better) {
    const tabs = ["hunt", "mob", "item", "boss"].concat(counts.glyph != null ? ["glyph"] : []).map(k => {
      const badge = k === "hunt" ? sprite("icon.t.drop_rate", 18) : `<small>${counts[k]}</small>`;
      return `<button class="sm" aria-pressed="${active === k}" data-dk="${k}">${t("tab_" + k)}${badge}</button>`;
    });
    return `<div class="reserve-tabs">${tabs.join("")}</div>` +
      (filter ? `<button class="tog ${better ? "on" : ""}" data-better="1">${t("dk_better")}</button>` : "");
  }
