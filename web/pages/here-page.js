  // ---------- 本层页（#139 第 5 步） ----------
  // 桌面：右栏只放仓库和详情（本层布置在左栏 FloorPane）；手机：本层布置在上，仓库和详情在下。
  // 对比栏、详情卡还是字符串（formation.js 的 barHtml），用 Raw 包着；格子用部件库的 Cell。
  // 和老的 hereHtml() 逐个一致（kit-check 比）。
  // 仓库（分类条 + 格子）：手机在本层页里；桌面常驻左下（#stash，方案甲，设计者 12-16），各页签下都在
  function ReserveTabs({ active, counts, filter, better }) {
    const keys = ["hunt", "mob", "item", "boss"];
    if (counts.glyph != null) keys.push("glyph");
    const items = keys.map(id => ({ id, label:html`${t("tab_" + id)}${id === "hunt"
      ? html`<${Sprite} k="icon.t.drop_rate" size=${18} />` : html`<small>${counts[id]}</small>`}` }));
    return html`<${Tabs} small cls="reserve-tabs" attr="data-dk" value=${active} items=${items} />
      ${filter ? html`<${Toggle} on=${better} data-better="1">${t("dk_better")}</${Toggle}>` : null}`;
  }
  function StashGrid({ fi }) {
    const st = S(), k = stashKind(), selK = !!(ui.slotSel && ui.slotSel.kind === k), showTargets = k === "hunt";
    if (k === "glyph") {
      const gs = glyphGroups();
      return html`<div class="dk-filter"><${ReserveTabs} active=${k} counts=${stashCounts(fi)} /></div>
        <${CardGrid} class="dk-grid" id="dk-grid" data-list="glyph" cards=${gs.length ? gs.map(g => stockCell("glyph", g[0], g.length, ui.pick && ui.pick.kind === "glyph" && g.some(x => x.uid === ui.pick.uid))) : html`<div class="dk-none">${t("gl_none")}</div>`} />`;
    }
    const sh0 = G.shelf(fi, k, selK ? ui.slotSel.si : -1, !!ui.onlyBetter), cur = sh0.cur != null, seen = new Set();
    const sh = showTargets ? sh0 : { ...sh0, list: sh0.list.filter(e => tagOk(k, findAny(k, e.uid), seen)) };
    const better = lastBetter = cur ? (ui.onlyBetter ?? false) : false;  // 默认全列，更强的标 ↑
    const grid = showTargets ? html`<${TargetShelf} rid=${st.region} info=${G.huntInfo(st.region)} />` : sh.list.length ? sh.list.map(({ uid, mark, dim, fi: pfi }) =>
      stockCell(k, findAny(k, uid), 1, ui.pick && ui.pick.uid === uid, pfi, { mark, dim }))
      : html`<div class="dk-none">${t("dk_none")}${st.packs.length ? html`<button class="sm gold" data-td="pack">${t("cap_open", { n: st.packs.length })}</button>` : null}${better ? html`<button class="sm" data-better="1">${t("dk_all")}</button>` : null}</div>`;
    return html`<div class="dk-filter"><${ReserveTabs} active=${k} counts=${stashCounts(fi, sh.counts)} filter=${cur && sh.list.length} better=${better} /></div>
      ${!showTargets && html`<${TagFilters} available=${seen} value=${ui.tagF} />`}<${CardGrid} class=${`dk-grid${showTargets ? " shelf" : ""}`} id=${showTargets ? "hunt-grid" : "dk-grid"} data-list=${k} cards=${grid} />`;
  }
  function Stash() {
    if (!WIDE()) return null;
    if (ui.tab === "bag" && ui.wkTab === "store") return html`<div class="dk dk-stash store-shelf"><${StoreShelf} /></div>`;
    // 合成、分解页：左下换成候选格（点了放上台、勾分解），台子在右边
    if (ui.tab === "bag" && G.featOpen("merge") && ui.wkTab === "cube" && cubeKind !== "glyph") return html`<div class="dk dk-stash wk-mode"><div class="cb-side"><${CubeSide} /></div></div>`;
    if (ui.tab === "bag" && ui.wkTab === "scrap") return html`<div class="dk dk-stash wk-mode"><div class="cb-side"><${ScrapSide} /></div></div>`;
    const fi = floorPrep();
    return html`<div class="dk dk-stash" data-floor=${fi}><${StashGrid} fi=${fi} /></div>`;
  }
  function HereSide({ fi }) {
    const bar = barHtml(fi);
    return html`<${StashGrid} fi=${fi} />
      <${Raw} as="div" class="dk-bar" markup=${bar.main} />
      ${NARROW() && ui.dkDetail && bar.card ? html`<${Raw} as="div" class="dk-sheet" markup=${`<div class="row-btns" style="justify-content:flex-end;margin-bottom:6px"><button class="sm" data-do="detail">✕</button></div>${bar.card}`} />` : null}`;
  }
  // 桌面布置页什么都没选时：右栏放本层战报（#260，数据是 G.floorReport，docs/report-api.md）
  const ENDS = ["dead", "dual", "fled", "captured", "escaped", "pass"];
  const pct = x => x == null ? "—" : Math.round(x * 100) + "%";
  const avgTags = o => Object.entries(o || {}).filter(([, v]) => v >= 0.1).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([id, v]) => t("fr_tag", { name: t("cond." + id), n: v.toFixed(1) })).join(" · ") || t("fr_none");
  function FloorReport({ fi }) {
    const r = G.floorReport(fi), now = r && r.now, prev = r && r.prev, depth = S().floors[fi].depth;
    const tip = html`<div class="fr-tip">${t(quickOff ? "dk_idle_tip_drag" : "dk_idle_tip_wide")}</div>`;
    if (!now || !now.n) return html`<div class="fr"><h3>${t("fr_title", { n: depth })}</h3><div class="fr-l dim">${t("fr_empty")}</div>${tip}<${LootFeed} /></div>`;
    const box = (lab, val, sub) => html`<div class="fr-box"><small>${lab}</small><b>${val}</b>${sub ? html`<small>${sub}</small>` : null}</div>`;
    const ends = ENDS.filter(k => now.ends && now.ends[k]).map(k => t("fr_end." + k) + " " + now.ends[k]).join(" · ") || t("fr_none");
    const rx = (now.rx || []).map(x => t("fr_rx", { name: t("reaction." + x.id), n: x.n })).join(" · ") || t("fr_none");
    return html`<div class="fr">
      <h3>${t("fr_title", { n: depth })} <small>${t("fr_count", { n: now.n })}</small></h3>
      <div class="fr-row">${box(t("fr_stay"), pct(now.stay))}${box(t("fr_gain"), nf(Math.round(now.gain || 0)), t("fr_avg", { n: nf(Math.round(now.gainAvg || 0)) }))}${box(t("fr_pass"), t("fr_people", { n: (now.ends && now.ends.pass) || 0 }))}</div>
      <div class="fr-l"><b>${t("fr_ends")}</b>${ends}</div>
      <div class="fr-l"><b>${t("fr_rxh")}</b>${rx}</div>
      <div class="fr-l"><b>${t("fr_in")}</b>${avgTags(now.in)}<br /><b>${t("fr_out")}</b>${avgTags(now.out)}</div>
      ${prev && prev.n ? html`<div class="fr-l dim"><b>${t("fr_prev")}</b>${t("fr_prev_l", { stay: pct(prev.stay), gain: nf(Math.round(prev.gain || 0)), n: prev.n })}</div>` : null}
      ${tip}<${LootFeed} /></div>`;
  }
  // 最近掉落（#269）：已经分解、合掉的不列
  function LootFeed() {
    const nowT = performance.now(), rows = [];
    for (const x of ui.loot) {
      const o = findAny(x.kind, x.uid); if (!o) continue;
      const up = x.kind !== "boss" && !G.placeOf(x.kind, o.uid) && G.upTarget(x.kind, o.uid, ui.activeFi);
      const s = Math.round((nowT - x.at) / 1000), ago = s < 5 ? t("loot_now") : s < 60 ? t("loot_s", { n: s }) : t("loot_m", { n: Math.floor(s / 60) });
      rows.push(html`<div class="lf-r"><small>${ago}</small><small>${t("loot_src." + x.src)}</small><b class=${"rar" + rarOf(x.kind, o)}>${nameOf(x.kind, o)}</b> <span class="dim">${LOC.rar[rarOf(x.kind, o)]}${o.ilvl ? " · " + t("lv_n", { n: o.ilvl }) : ""}</span>${up ? html` <span class="up">${t("loot_up", { n: S().floors[up.fi].depth })}</span>` : null}</div>`);
      if (rows.length >= 5) break;
    }
    if (!rows.length) return null;
    return html`<div class="lf"><h4>${t("loot_h")}</h4>${rows}</div>`;
  }
  function HerePage() {
    const fi = floorPrep(), idle = !ui.pick && !ui.slotSel, ready = ui.pick && !ui.slotSel ? ui.pick.kind : "";
    if (WIDE() && idle) return html`<div class="dk dk-side report" data-floor=${fi}><div class="dk-bar"><${FloorReport} fi=${fi} /></div></div>`;
    if (WIDE()) return html`<div class=${`dk dk-side${idle ? " idle" : ""}`} data-ready=${ready} data-floor=${fi}><${Raw} as="div" class="dk-bar" markup=${barHtml(fi).main} /></div>`;
    return html`<div class=${`dk compact${idle ? " idle" : ""}`} data-ready=${ready} data-floor=${fi}><${FloorHead} fi=${fi} /><${HereSide} fi=${fi} /></div>`;
  }
