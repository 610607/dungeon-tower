  // ---------- 合成页（#139 第 5 步）：仓库、合成、分解三个分页 ----------
  // 牌库和完整详情均由实体编号驱动。
  // 换成组件以后同页重画只改变了的节点，格子列表、抽屉的滚动位置自己留着。和老的 pageBag() 逐个一致（kit-check 比）。
  function StoreShelf() {
    const st = S(), counts = { item: st.items.length, mob: st.mobs.length, boss: st.bosses.length, glyph: glyphs().length };
    counts.all = counts.item + counts.mob + counts.boss;
    const list = wkList();
    if (wkAuto) { wkAuto = false; if (!ui.sel && list.length && !PHONE()) { const e = list[0]; ui.sel = { kind: e.k, uid: e.o.uid, auto:true }; } }
    const cells = list.map(e=>({...e,mark:wkNew.has(e.o.uid)?"new":""}));
    const fOpts = html`${[["unl", wkUnl, "wk_unl"], ["idle", wkIdle, "wk_idle"], ["open", wkOpen, "wk_open"], ["junk", wkJunk, "wk_junk"]].map(([k, on, l]) => html`<${Toggle} on=${on} data-wf=${k}>${t(l)}</${Toggle}>`)}<${Tabs} small cls="seg" attr="data-wsort" value=${wkSort} items=${["rar","lv"].map(id => ({ id, label:t("wk_sort_" + id) }))} />`;
    const options = ["all","mob","item","boss","glyph"].filter(k => k !== "glyph" || G.featOpen("glyph") || counts.glyph);
    const kinds = html`<${Tabs} small cls="seg" attr="data-bk" value=${ui.bagKind} items=${options.map(id => ({ id, label:t(id === "all" ? "f_all" : "tab_" + id) + " " + counts[id] }))} />`;
    // 桌面不收进“筛选”弹层，直接摆在分类后面（设计者 12-14：页签里不要下拉）
    const fbar = !PHONE() ? html`<div class="wk-filter">${kinds}<div class="wk-finline">${fOpts}</div></div>`
      : html`<div class="wk-filter">${kinds}<button class=${`sm wk-fbtn ${wkUnl || wkIdle || wkOpen || wkJunk || wkSort !== "rar" ? "on" : ""}`} data-fpop="1">${t("wk_filter")}</button>${wkFpop ? html`<div class="wk-fpop">${fOpts}</div>` : null}</div>`;
    return html`${fbar}${ui.bagKind === "glyph" ? html`<div class="wk-how small">${t("wk_glyph_how")}</div>` : html`<${TagFilters} available=${wkTags} value=${ui.tagF} />`}<${StockGrid} scope="store" key=${ui.bagKind} entries=${cells} />`;
  }
  function StoreTab() {
    const det = ui.sel ? (ui.sel.kind === "glyph" ? glyphCard(findGlyph(ui.sel.uid)) : wkCard(ui.sel.kind, findAny(ui.sel.kind, ui.sel.uid))) : html`<div class="wk-empty">${t("wk_none")}</div>`;
    return html`${!WIDE() && html`<${StoreShelf} />`}<div class=${`wk-detail ${ui.sel ? (wkExpanded?"expanded":"") : "none"}`}>${det}</div>`;
  }
  // 合成、分解页里点格子出的小卡：看一眼、锁定
  function PeekCard() {
    if (!ui.peek) return null;
    const k = ui.peek.kind, o = findAny(k, ui.peek.uid), pl = G.placeOf(k, o.uid);
    const base = k === "item" ? itemText(o) : mobText(o).stat;
    return html`<div class="wk-peek"><div class="wk-head"><${Icon} k=${artOf(k, o)} /><div><b class=${`rar${gradeOf(k, o)}`}>${nameOf(k, o)}</b><div class="rr">${LOC.rar[rarOf(k, o)]} · ${ilvl(o)}${pl ? " · " + t("floor", { n: S().floors[pl.fi].depth }) : ""}</div></div><button class="sm x" data-peekx="1">✕</button></div>
      <div class="pk-body"><${Raw} as="div" markup=${base} /><${Raw} as="div" class="pk-af" markup=${sockInline(o)} /></div>
      <div class="pk-btns"><button class=${o.lock ? "" : "gold"} data-lock=${o.uid}>${o.lock ? t("unlock") : t("lock")}</button><button data-info=${`${k}:${o.uid}`}>${t("wk_open_store")}</button></div></div>`;
  }
  function CubeGlyph() {
    const cap = G.tierMax();
    const rows = glyphGroups().map(([gl]) => {
      const next = gl.t < cap ? gl.t + 1 : null;
      return html`<div class="cb-grow" key=${gl.uid}>
        <${GlyphCell} gl=${gl} />
        <div class="cb-rune-info">
          ${next ? html`<span class=${"rar" + runeRank(next)}>${t("gl_merge", { t:runeRarity(next) })}</span>` : html`<span class="dim">${t("gl_top")}</span>`}
          <small>${runeTrait(gl)}</small>
        </div>
        ${next ? html`<${Raw} markup=${refineButton(gl)} />` : null}
      </div>`;
    });
    return html`<div class="cb-glyphs">${rows.length ? rows : t("gl_none")}</div>`;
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
    if (!list.length && !rest.length) return html`<div class="cb-h">${t("cb_cand2", { n: 0 })}</div><div class="dk-none">${t("cb_none", { r: LOC.rar[r], k: t("tab_" + k) })}</div>`;
    return html`<div class="cb-h">${t("cb_cand2", { n: list.length })}</div><${CardGrid} class="wk-grid cb-grid" id="wk-grid" cards=${[
      ...list.map(o => stockCell(k, o, 1, null, null, { nodrag:true, mark:useSet.has(o.uid) ? "use" : "" })),
      ...rest.map(o => stockCell(k, o, 1, null, G.placeOf(k,o.uid)?.fi, { nodrag:true, dim:true }))
    ]} />`;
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
    // 档位 -1 = 只分标了垃圾的（#269）；pv 按档位号取，pv[-1] 也有
    const pv = { [-1]: scrapPreview(-1), 0: scrapPreview(0), 1: scrapPreview(1), 2: scrapPreview(2) };
    if (scrapRar == null || scrapRar < -1 || scrapRar > 2) scrapRar = [-1, 0, 1, 2].find(r => pv[r].n > 0) ?? 0;
    const r = scrapRar, picked = scrapPicked(r), sum = G.scrapSum(picked.map(x => ({ k: x.k, uid: x.o.uid })));
    return { pv, r, picked, sum, hi: picked.some(x => rarOf(x.k, x.o) >= 2) };
  }
  function ScrapSide() {
    const { picked } = scrapState(), on = new Set(picked.map(x => x.k + ":" + x.o.uid));
    // 顺序不跟着勾选变（点了不跳位置），按核心给的顺序排
    const sorted = scrapPreview(SCRAP_ALL).list;
    return html`<div class="cb-h">${t("sc_pick_h", { n: picked.length })}${scrapSel ? html` <button class="sm" data-screset="1">${t("sc_reset")}</button>` : null}</div><${CardGrid} class="wk-grid cb-grid" id="wk-grid" cards=${sorted.length ? sorted.map(({ k, o }) => { const c = on.has(k + ":" + o.uid); return html`<${Cell} key=${k + o.uid} kind=${k} o=${o} nodrag mark=${c ? "cut" : ""} dim=${!c} />`; }) : html`<div class="dk-none">${t("nothing_scrap")}</div>`} />`;
  }
  function ScrapTab() {
    const st = S(), kinds = ["all", "item", "mob"], { pv, r, sum, hi } = scrapState();
    const key = "sa:" + scrapKind + ":" + r, sure = !hi || armed(key);
    const cap = G.autoScrapCap(), on = st.autoScrapOn, cur = Math.min(st.autoScrapRar ?? cap, cap);
    return html`<div class="wk-body"><div class="cb-bench">
      <div class="cb-kinds">${kinds.map(k => html`<${Tier} on=${scrapKind === k} data-sk=${k}>${t(k === "all" ? "f_all" : "tab_" + k)}</${Tier}>`)}</div>
      <div class="cb-tiers">${[-1, 0, 1, 2].map(x => html`<${Tier} on=${r === x && !scrapSel} data-sr=${x}>${x < 0 ? t("wk_junk") : x ? t("set_upto", { r: LOC.rar[x] }) : LOC.rar[0]}<small>${t("sc_n", { n: pv[x].n })}</small></${Tier}>`)}</div>
      <div class="cb-btns"><button class=${`main ${sum.n ? "gold" : ""}${sure ? "" : " arm"}`} data-scrapall=${r} disabled=${!sum.n}>${armed(key) ? t("scrap_all_confirm", { n: sum.n }) : t("sc_go", { n: sum.n })}</button></div></div>
      <div class="cb-side"><${ScrapSide} /></div>
      <div class="cb-foot"><div class="cb-info"><b>${t("sc_sum", { n: sum.n, d: nf(sum.d), m: nf(sum.m) })}</b><div class="small">${t("sc_safe")}</div></div>
      ${cap >= 0 ? html`<div class="wk-auto col"><span>${t("sc_auto_h")}</span><div class="cb-tiers"><${Tier} on=${!on} data-ascrap="-1">${t("set_off")}</${Tier}>${Array.from({ length: cap + 1 }, (_, x) => html`<${Tier} on=${on && cur === x} data-ascrap=${x}>${x ? t("set_upto", { r: LOC.rar[x] }) : LOC.rar[0]}</${Tier}>`)}</div></div>` : html`<div class="wk-auto"><span>${t("sc_auto_h")}</span><span class="small">${t("set_need", { name: t("rune.auto_scrap") })}</span></div>`}</div></div>`;
  }
  function workshopTabs() {
    const mergeOn = G.featOpen("merge");
    if (ui.sel && !(ui.sel.kind === "glyph" ? findGlyph(ui.sel.uid) : findAny(ui.sel.kind, ui.sel.uid))) ui.sel = null;
    if (ui.wkTab === "cube" && !mergeOn) ui.wkTab = "store";
    if (ui.peek && !findAny(ui.peek.kind, ui.peek.uid)) ui.peek = null;
    return ["store", "cube", "scrap"].filter(w => w !== "cube" || mergeOn).map(w => ({ id: w, label: t("wk_tab_" + w), dot: w === "cube" && ui.wkTab !== "cube" && !G.autoOn("auto_merge") && cubeReady() }));
  }
  function BagPage() {
    const tabs = workshopTabs();
    const Body = ui.wkTab === "cube" ? CubeTab : ui.wkTab === "scrap" ? ScrapTab : StoreTab;
    return html`<div class=${`wk wk-${ui.wkTab}${ui.peek ? " has-peek" : ""}`} data-sub=${ui.wkTab}><${Tabs} items=${tabs} value=${ui.wkTab} attr="data-wtab" /><${Body} /></div>`;
  }
