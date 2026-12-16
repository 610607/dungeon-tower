  // ---------- 本层页（#139 第 5 步） ----------
  // 桌面：右栏只放仓库和详情（本层布置在左栏 FloorPane）；手机：本层布置在上，仓库和详情在下。
  // 分类条、对比栏、详情卡还是字符串（formation.js 的 reserveTabs、barHtml），用 Raw 包着；格子用部件库的 Cell。
  // 和老的 hereHtml() 逐个一致（kit-check 比）。
  // 仓库（分类条 + 格子）：手机在本层页里；桌面常驻左下（#stash，方案甲，设计者 12-16），各页签下都在
  function StashGrid({ fi }) {
    const st = S(), k = stashKind(), selK = !!(ui.slotSel && ui.slotSel.kind === k), showTargets = k === "hunt";
    if (k === "glyph") {
      const gs = glyphGroups();
      return html`<${Raw} as="div" class="dk-filter" markup=${reserveTabs(k, stashCounts(fi), false, false)} />
        <div class="dk-grid" id="dk-grid" data-list="glyph">${gs.length ? gs.map(g => html`<${GlyphCell} key=${"g" + g[0].uid} gl=${g[0]} count=${g.length} sel=${ui.pick && ui.pick.kind === "glyph" && g.some(x => x.uid === ui.pick.uid)} />`) : html`<div class="dk-none">${t("gl_none")}</div>`}</div>`;
    }
    const sh0 = G.shelf(fi, k, selK ? ui.slotSel.si : -1, !!ui.onlyBetter), cur = sh0.cur != null, seen = new Set();
    const sh = showTargets ? sh0 : { ...sh0, list: sh0.list.filter(e => { const o = findAny(k, e.uid); unitTags(k, o).forEach(x => seen.add(x)); return tagOk(k, o); }) };
    const tags = showTargets ? "" : tagRow(seen);
    const better = lastBetter = cur ? (ui.onlyBetter ?? false) : false;  // 默认全列，更强的标 ↑
    const grid = showTargets ? html`<${TargetShelf} rid=${st.region} info=${G.huntInfo(st.region)} />` : sh.list.length ? sh.list.map(({ uid, mark, dim, fi: pfi }) =>
      html`<${Cell} key=${uid} kind=${k} o=${findAny(k, uid)} mark=${mark} dim=${dim} tag=${pfi != null ? t("floor", { n: st.floors[pfi].depth }) : ""} sel=${ui.pick && ui.pick.uid === uid} />`)
      : html`<div class="dk-none">${t("dk_none")}${st.packs.length ? html`<button class="sm gold" data-td="pack">${t("cap_open", { n: st.packs.length })}</button>` : null}${better ? html`<button class="sm" data-better="1">${t("dk_all")}</button>` : null}</div>`;
    return html`<${Raw} as="div" class="dk-filter" markup=${reserveTabs(k, stashCounts(fi, sh.counts), cur && sh.list.length, better)} />
      ${tags ? html`<${Raw} as="div" class="tag-f" markup=${tags} />` : null}<div class=${`dk-grid${showTargets ? " shelf" : ""}`} id=${showTargets ? "hunt-grid" : "dk-grid"} data-list=${k}>${grid}</div>`;
  }
  function Stash() {
    if (!WIDE()) return null;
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
      ${PHONE() && ui.dkDetail && bar.card ? html`<${Raw} as="div" class="dk-sheet" markup=${`<div class="row-btns" style="justify-content:flex-end;margin-bottom:6px"><button class="sm" data-do="detail">✕</button></div>${bar.card}`} />` : null}`;
  }
  function HerePage() {
    const fi = floorPrep(), idle = !ui.pick && !ui.slotSel, ready = ui.pick && !ui.slotSel ? ui.pick.kind : "";
    if (WIDE()) return html`<div class=${`dk dk-side${idle ? " idle" : ""}`} data-ready=${ready} data-floor=${fi}><${Raw} as="div" class="dk-bar" markup=${barHtml(fi).main} /></div>`;
    return html`<div class=${`dk compact${idle ? " idle" : ""}`} data-ready=${ready} data-floor=${fi}><${FloorHead} fi=${fi} /><${HereSide} fi=${fi} /></div>`;
  }
