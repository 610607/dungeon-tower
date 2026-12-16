  // ---------- 合成页（#139 第 5 步）：仓库、合成、分解三个分页 ----------
  // 格子用部件库的 Cell、GlyphCell；详情卡（wkCard、glyphCard）和看一眼的小卡里的效果句还是字符串，用 Raw 包着。
  // 换成组件以后同页重画只改变了的节点，格子列表、抽屉的滚动位置自己留着。和老的 pageBag() 逐个一致（kit-check 比）。
  const WkIcon = ({ k }) => html`<div class="art-icon " data-k=${k} data-px="32" style=${artStyle(k, 32)}></div>`;
  function StoreTab() {
    const st = S(), counts = { item: st.items.length, mob: st.mobs.length, boss: st.bosses.length, glyph: glyphs().length };
    counts.all = counts.item + counts.mob + counts.boss;
    if (ui.sel && !(ui.sel.kind === "glyph" ? findGlyph(ui.sel.uid) : findAny(ui.sel.kind, ui.sel.uid))) ui.sel = null;
    let list = wkList();
    if (wkAuto) { wkAuto = false; if (!ui.sel && list.length && !PHONE()) { const e = list[0]; ui.sel = { kind: e.k, uid: e.o.uid }; list = wkList(); } }
    const isSel = (o, selIn) => ui.sel && (ui.sel.uid === o.uid || selIn);
    const cells = list.length ? list.map(({ k, o, pl, n, selIn }) => k === "glyph" ? html`<${GlyphCell} key=${"g" + o.uid} gl=${o} count=${n} sel=${isSel(o, selIn)} />`
      : html`<${Cell} key=${k + o.uid} kind=${k} o=${o} nodrag sock count=${n} tag=${pl ? t("floor", { n: st.floors[pl.fi].depth }) : ""} mark=${wkNew.has(o.uid) ? "new" : ""} sel=${isSel(o, selIn)} />`)
      : html`<div class="dk-none">${t("dk_none")}${st.packs.length ? html`<button class="sm gold" data-td="pack">${t("cap_open", { n: st.packs.length })}</button>` : null}</div>`;
    const fOpts = html`${[["unl", wkUnl, "wk_unl"], ["idle", wkIdle, "wk_idle"], ["open", wkOpen, "wk_open"]].map(([k, on, l]) => html`<button class=${`tog ${on ? "on" : ""}`} data-wf=${k}>${t(l)}</button>`)}<div class="seg">${["rar", "lv"].map(k => html`<button class=${`sm ${wkSort === k ? "on" : ""}`} data-wsort=${k}>${t("wk_sort_" + k)}</button>`)}</div>`;
    const kinds = html`<div class="seg">${["all", "item", "mob", "boss", "glyph"].filter(k => k !== "glyph" || G.featOpen("glyph") || counts.glyph).map(k => html`<button class=${`sm ${ui.bagKind === k ? "on" : ""}`} data-bk=${k}>${t(k === "all" ? "f_all" : "tab_" + k)} ${counts[k]}</button>`)}</div>`;
    // 桌面不收进“筛选”弹层，直接摆在分类后面（设计者 12-14：页签里不要下拉）
    const fbar = !PHONE() ? html`<div class="wk-filter">${kinds}<div class="wk-finline">${fOpts}</div></div>`
      : html`<div class="wk-filter">${kinds}<button class=${`sm wk-fbtn ${wkUnl || wkIdle || wkOpen || wkSort !== "rar" ? "on" : ""}`} data-fpop="1">${t("wk_filter")}</button>${wkFpop ? html`<div class="wk-fpop">${fOpts}</div>` : null}</div>`;
    const det = ui.sel ? (ui.sel.kind === "glyph" ? glyphCard(findGlyph(ui.sel.uid)) : wkCard(ui.sel.kind, findAny(ui.sel.kind, ui.sel.uid))) : `<div class="wk-empty">${t("wk_none")}</div>`;
    return html`${fbar}${ui.bagKind === "glyph" ? html`<div class="wk-how small">${t("wk_glyph_how")}</div>` : (tags => tags ? html`<${Raw} as="div" class="tag-f" markup=${tags} />` : null)(tagRow(wkTags))}<div class="wk-grid" id="wk-grid">${cells}</div><${Raw} as="div" class=${`wk-detail ${ui.sel ? "" : "none"}`} markup=${det} />`;
  }
  // 合成、分解页里点格子出的小卡：看一眼、锁定
  function PeekCard() {
    if (!ui.peek) return null;
    const k = ui.peek.kind, o = findAny(k, ui.peek.uid), pl = G.placeOf(k, o.uid);
    const base = k === "item" ? itemText(o) : mobText(o).stat;
    return html`<div class="wk-peek"><div class="wk-head"><${WkIcon} k=${artOf(k, o)} /><div><b class=${`rar${gradeOf(k, o)}`}>${nameOf(k, o)}</b><div class="rr">${LOC.rar[rarOf(k, o)]} · ${ilvl(o)}${pl ? " · " + t("floor", { n: S().floors[pl.fi].depth }) : ""}</div></div><button class="sm x" data-peekx="1">✕</button></div>
      <div class="pk-body"><${Raw} as="div" markup=${base} />${linesText(o).map(x => html`<${Raw} as="div" class="pk-af" markup=${x} />`)}</div>
      <div class="pk-btns"><button class=${o.lock ? "" : "gold"} data-lock=${o.uid}>${o.lock ? t("unlock") : t("lock")}</button><button data-info=${`${k}:${o.uid}`}>${t("wk_open_store")}</button></div></div>`;
  }
  function CubeGlyph() {
    // 符文：同名同阶三块合一块高一阶
    const groups = new Map();
    for (const gl of glyphs()) { if (gl.lock || (gl.t || 1) >= G.tierMax()) continue; const key = gl.id + ":" + (gl.t || 1); (groups.get(key) || groups.set(key, []).get(key)).push(gl); }
    const rows = [...groups.values()].sort((a, b) => b.length - a.length || (b[0].t || 1) - (a[0].t || 1));
    return html`<div class="cb-glist">${rows.length ? rows.map(g => { const gl = g[0], ok = g.length >= 3;
      return html`<div class="cb-grow"><${GlyphCell} gl=${gl} count=${g.length} /><${Raw} markup=${`${affixFace(gl)} ${tierLab(gl.t)} → ${tierLab((gl.t || 1) + 1)}<br><small>${t("cb_have", { n: g.length, m: 3 })}</small>`} /><button class=${ok ? "gold" : ""} data-gmerge=${gl.uid} disabled=${!ok}>${ok ? t("cb_go") : t("cb_short", { n: 3 - g.length })}</button></div>`; }) : html`<div class="small">${t("gl_none")}</div>`}</div>`;
  }
  // 合成台的状态（选档、台上的料、候选），台子和候选格（手机在页里，桌面在左下仓库）共用
  function cubeState() {
    const k = cubeKind, need = G.cubeNeed(k), have = r => G.cubeMergeable(r, k).length;
    const cubeTiers = Array.from({ length: B.rar_merge_max ?? 3 }, (_, i) => i);
    if (cubeRar == null || cubeRar < 0 || cubeRar >= cubeTiers.length) { cubeRar = cubeTiers.find(r => have(r) >= need) ?? 0; }
    const r = cubeRar, list = G.cubeMergeable(r, k), eat = cubeEat(list, need);
    return { k, need, have, cubeTiers, r, list, eat, ok: eat.length >= need };
  }
  // 候选格：这一档能用的在前（台上的标“用”，点了放上台或拿下来），锁定、上阵的压暗排后
  function CubeSide() {
    const st = S();
    if (cubeKind === "glyph") return null;
    const { k, r, list, eat } = cubeState();
    const useSet = new Set(eat.map(o => o.uid)), rest = S()[kindOf[k]].filter(o => rarOf(k, o) === r && !list.includes(o) && !o.body && !(k === "item" && G.ITEMS[o.id].unique));
    return html`<div class="cb-h">${t("cb_cand2", { n: list.length })}</div><div class="wk-grid cb-grid" id="wk-grid">${list.map(o => html`<${Cell} key=${o.uid} kind=${k} o=${o} nodrag mark=${useSet.has(o.uid) ? "use" : ""} />`)}${rest.map(o => html`<${Cell} key=${o.uid} kind=${k} o=${o} nodrag dim tag=${G.placeOf(k, o.uid) ? t("floor", { n: st.floors[G.placeOf(k, o.uid).fi].depth }) : ""} />`)}</div>`;
  }
  function CubeTab() {
    const st = S(), glyphOn = G.featOpen("glyph") || glyphs().length;
    if (cubeKind === "glyph" && !glyphOn) cubeKind = "item";
    const kinds = ["item", "mob"].concat(glyphOn ? ["glyph"] : []);
    const kindRow = html`<div class="cb-kinds">${kinds.map(k => html`<${Tier} on=${cubeKind === k} data-ck=${k}>${t("cb_kind_" + k, { n: k === "glyph" ? 3 : G.cubeNeed(k) })}</${Tier}>`)}</div>`;
    if (cubeKind === "glyph") return html`<div class="wk-body"><div class="cb-bench">${kindRow}<${CubeGlyph} /></div><div class="cb-side"></div></div><${PeekCard} />`;
    const { k, need, have, cubeTiers, r, list, eat, ok } = cubeState();
    const od = G.cubeOdds(r, k), times = Math.floor(list.length / need);
    const last = cubeLast && cubeLast.kind === k && findAny(k, cubeLast.uid);
    const hunt = (S().huntTargets || {})[S().region] || "";
    const odds = od.odds.map(x => `${t(k + "." + x.id)} ${Math.round(x.p * 100)}%${hunt === k + ":" + x.id ? " ×2" : ""}`).join("　");
    const up = last && !G.placeOf(k, last.uid) && upTarget(k, last);
    const short = need - (cubeTable ? eat.length : list.length);
    return html`<div class="wk-body"><div class="cb-bench">${kindRow}
      <div class="cb-tiers">${cubeTiers.map(x => html`<${Tier} on=${r === x} ready=${have(x) >= need} data-cr=${x}>${LOC.rar[x]}→${LOC.rar[x + 1]}<small>${have(x)}/${need}</small></${Tier}>`)}</div>
      <div class="cb-table">${eat.map(o => html`<${Cell} key=${o.uid} kind=${k} o=${o} nodrag />`)}${Array.from({ length: need - eat.length }, () => html`<span class="cell empty"></span>`)}<span class="cb-arrow">→</span>${last ? html`<${Cell} kind=${k} o=${last} nodrag mark="new" extra="cb-out" />` : html`<span class=${`cell empty cb-out r${r + 1}`}>?</span>`}</div>
      <div class="cb-btns"><button class=${`main ${ok ? "gold" : ""}`} data-cube=${`${k}:${r}`} disabled=${!ok}>${ok ? t("cb_go") : t("cb_short", { n: short })}</button>${cubeTable ? html`<button data-cubeauto="1">${t("cb_auto")}</button>` : null}<button data-cubeall=${`${k}:${r}`} disabled=${times < 2}>${t("cb_all", { n: times })}</button></div></div>
      <div class="cb-side"><${CubeSide} /></div>
      <div class="cb-foot"><div class="cb-info"><b>${ok ? t("cb_out", { r: LOC.rar[r + 1], lv: od.ilvl }) : t("cb_out0", { r: LOC.rar[r + 1] })}</b><div class="small">${odds}</div></div>
      ${last ? html`<div class="cb-res"><${Raw} as="b" markup=${t("cb_last", { name: `<span class="rar${rarOf(k, last)}">${nameOf(k, last)}</span>`, r: LOC.rar[rarOf(k, last)], lv: last.ilvl || 1 })} />${up ? html`<button class="sm gold" data-equip=${`${k}:${last.uid}:${up.fi}:${up.si}`}>${t("pack_go", { n: st.floors[up.fi].depth })}</button>` : null}<div class="small">${t("cb_ate", { list: cubeLast.eaten.join("、") })}</div></div>` : null}
      ${G.unlocked("auto_merge") ? html`<div class="wk-auto"><span>${t("auto_merge_h")}</span><${Toggle} on=${G.autoOn("auto_merge")} data-feat="auto_merge">${t(G.autoOn("auto_merge") ? "set_on" : "set_off")}</${Toggle}></div>` : html`<div class="wk-auto"><span>${t("auto_merge_h")}</span><span class="small">${t("set_need", { name: t("rune.auto_merge") })}</span></div>`}</div></div>`;
  }
  // 分解：按档一键勾（选档），再点格子增减；候选是所有能分解的，勾上的标“分”（方案甲）
  function scrapState() {
    const pv = [0, 1, 2].map(r => scrapPreview(r));
    if (scrapRar == null || scrapRar < 0 || scrapRar > 2) scrapRar = pv.findIndex(p => p.n > 0) < 0 ? 0 : pv.findIndex(p => p.n > 0);
    const r = scrapRar, picked = scrapPicked(r), sum = G.scrapSum(picked.map(x => ({ k: x.k, uid: x.o.uid })));
    return { pv, r, picked, sum, hi: picked.some(x => rarOf(x.k, x.o) >= 2) };
  }
  function ScrapSide() {
    const { picked } = scrapState(), on = new Set(picked.map(x => x.k + ":" + x.o.uid));
    // 顺序不跟着勾选变（点了不跳位置），按核心给的顺序排
    const sorted = scrapPreview(SCRAP_ALL).list;
    return html`<div class="cb-h">${t("sc_pick_h", { n: picked.length })}${scrapSel ? html` <button class="sm" data-screset="1">${t("sc_reset")}</button>` : null}</div><div class="wk-grid cb-grid" id="wk-grid">${sorted.length ? sorted.map(({ k, o }) => { const c = on.has(k + ":" + o.uid); return html`<${Cell} key=${k + o.uid} kind=${k} o=${o} nodrag mark=${c ? "cut" : ""} dim=${!c} />`; }) : html`<div class="dk-none">${t("nothing_scrap")}</div>`}</div>`;
  }
  function ScrapTab() {
    const st = S(), kinds = ["all", "item", "mob"], { pv, r, sum, hi } = scrapState();
    const key = "sa:" + scrapKind + ":" + r, sure = !hi || armed(key);
    const cap = G.autoScrapCap(), on = st.autoScrapOn, cur = Math.min(st.autoScrapRar ?? cap, cap);
    return html`<div class="wk-body"><div class="cb-bench">
      <div class="cb-kinds">${kinds.map(k => html`<${Tier} on=${scrapKind === k} data-sk=${k}>${t(k === "all" ? "f_all" : "tab_" + k)}</${Tier}>`)}</div>
      <div class="cb-tiers">${[0, 1, 2].map(x => html`<${Tier} on=${r === x && !scrapSel} data-sr=${x}>${x ? t("set_upto", { r: LOC.rar[x] }) : LOC.rar[0]}<small>${t("sc_n", { n: pv[x].n })}</small></${Tier}>`)}</div>
      <div class="cb-btns"><button class=${`main ${sum.n ? "gold" : ""}${sure ? "" : " arm"}`} data-scrapall=${r} disabled=${!sum.n}>${armed(key) ? t("scrap_all_confirm", { n: sum.n }) : t("sc_go", { n: sum.n })}</button></div></div>
      <div class="cb-side"><${ScrapSide} /></div>
      <div class="cb-foot"><div class="cb-info"><b>${t("sc_sum", { n: sum.n, d: nf(sum.d), m: nf(sum.m) })}</b><div class="small">${t("sc_safe")}</div></div>
      ${cap >= 0 ? html`<div class="wk-auto col"><span>${t("sc_auto_h")}</span><div class="cb-tiers"><${Tier} on=${!on} data-ascrap="-1">${t("set_off")}</${Tier}>${Array.from({ length: cap + 1 }, (_, x) => html`<${Tier} on=${on && cur === x} data-ascrap=${x}>${x ? t("set_upto", { r: LOC.rar[x] }) : LOC.rar[0]}</${Tier}>`)}</div></div>` : html`<div class="wk-auto"><span>${t("sc_auto_h")}</span><span class="small">${t("set_need", { name: t("rune.auto_scrap") })}</span></div>`}</div></div>`;
  }
  function BagPage() {
    const mergeOn = G.featOpen("merge");
    if (ui.wkTab === "cube" && !mergeOn) ui.wkTab = "store";
    // 桌面仓库常驻左下，这页只留合成、分解（方案甲，改 #649 的三分页）
    if (WIDE() && ui.wkTab === "store") ui.wkTab = mergeOn ? "cube" : "scrap";
    if (ui.peek && !findAny(ui.peek.kind, ui.peek.uid)) ui.peek = null;
    const tabs = ["store", "cube", "scrap"].filter(w => (w !== "cube" || mergeOn) && (w !== "store" || !WIDE())).map(w => ({ id: w, label: t("wk_tab_" + w), dot: w === "cube" && ui.wkTab !== "cube" && !G.autoOn("auto_merge") && cubeReady() }));
    const Body = ui.wkTab === "cube" ? CubeTab : ui.wkTab === "scrap" ? ScrapTab : StoreTab;
    return html`<div class=${`wk wk-${ui.wkTab}${ui.peek ? " has-peek" : ""}`} data-sub=${ui.wkTab}><${Tabs} items=${tabs} value=${ui.wkTab} attr="data-wtab" /><${Body} /></div>`;
  }
