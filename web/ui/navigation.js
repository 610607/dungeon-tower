  const pages = { here:() => hereHtml(WIDE() ? "side" : null), goal:pageGoal, chain:pageChain, team:pageTeam, bag:pageBag, rune:pageRune, region:pageRegion, set:pageSet };
  const dotSeen = {};
  let pageHtml = "", lastTab = null, revealForm = false, teamJump = false;
  let treePan = null, treeSwallow = 0;
  // 树框：手指拖动走原生滚动；鼠标按住也能拖。拖过了不算点
  $("page-body").addEventListener("pointerdown", e => {
    const tw = e.target.closest(".twrap"); if (!tw) return;
    if (e.pointerType === "mouse" && e.button === 0) treePan = { tw, x: e.clientX, y: e.clientY, l: tw.scrollLeft, t: tw.scrollTop, moved: false };
  });
  addEventListener("pointermove", e => {
    const p = treePan; if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) > 6) { p.moved = true; p.tw.classList.add("panning"); }
    if (p.moved) { p.tw.scrollLeft = p.l - dx; p.tw.scrollTop = p.t - dy; }
  });
  addEventListener("pointerup", () => { if (treePan?.moved) { treeSwallow = performance.now() + 250; treePan.tw.classList.remove("panning"); } treePan = null; });
  $("page-body").addEventListener("click", e => { if (performance.now() < treeSwallow && e.target.closest(".twrap")) { e.stopPropagation(); e.preventDefault(); } }, true);
  // 桌面左栏的本层布置：不管右边开着哪一页都画；手机不用
  const PAGE_COMPONENTS = { goal: () => html`<${GoalPage} />`, region: () => html`<${RegionPage} />`, team: () => html`<${TeamPage} />`, chain: () => html`<${ChainPage} />`, rune: () => html`<${RunePage} />` };
  // 第 4 步起左栏是 Preact 组件（web/pages/floor-pane.js），只改变了的节点；拖着时重新标一下能放的槽
  function renderFloorPane() {
    mount(WIDE() ? html`<${FloorPane} fi=${floorPrep()} />` : null, $("floorpane"));
    if (typeof markDrop === "function") markDrop();
  }
  function renderPage() {
    const rBuy = affordableRuneCount(), st = S();
    const nFresh = st.items.filter(o => o.isNew).length + st.mobs.filter(o => o.isNew).length + st.bosses.filter(o => o.isNew).length;
    const raidDot = G.raidReady() && !st.cleared.includes(st.region);
    const awN = st.bosses.filter(b => { const c = G.awCost(b); return (c != null && (st.souls || 0) >= c) || (G.placeOf("boss", b.uid) && G.bossTalPoints(b) > 0); }).length;
    // 页签按功能开关露出（#646）：没开的不画，开着的页被收回时回本层
    if (TAB_FEAT[ui.tab] && !G.featOpen(TAB_FEAT[ui.tab])) ui.tab = "here";
    newTabs.delete(ui.tab);
    if (ui.tab === "rune") dotSeen.rune = rBuy; else if (dotSeen.rune > rBuy) dotSeen.rune = rBuy;
    if (ui.tab === "team") dotSeen.team = awN; else if (dotSeen.team > awN) dotSeen.team = awN;
    for (const b of $("page-nav").querySelectorAll(".tab")) {
      const w = b.dataset.w;
      const off = !!TAB_FEAT[w] && !G.featOpen(TAB_FEAT[w]);
      // 没开放的页签灰着占位（设计者 12-13：位置不挪），点了说怎么开
      b.classList.toggle("locked", off); b.style.opacity = off ? "0.35" : "";
      // 角标只用点：数字（能点的天赋、新到的卡）容易让人以为是“能做几次”
      // 红点只标新的：进过这页就灭，等能做的事变多了再亮（Fable 问题 8 甲）
      const bdg = newTabs.has(w) ? `<span class="bd">${t("tab_new")}</span>` : w === "rune" && rBuy > (dotSeen.rune ?? 0) ? `<span class="bd g dot"></span>` : w === "bag" && nFresh ? `<span class="bd dot"></span>` : w === "team" && (awN > (dotSeen.team ?? 0) || dolls.company && st.jail?.length) ? `<span class="bd dot"></span>` : w === "region" && raidDot ? `<span class="bd dot"></span>` : "";
      // 合成没开之前这页只是仓库，叫仓库
      const html = t(w === "bag" && !G.featOpen("merge") ? "tab_store" : TAB_LABEL[w]) + bdg;
      if (b.innerHTML !== html) b.innerHTML = html;
      b.classList.toggle("on", w === ui.tab);
    }
    $("coach").hidden = ui.tab !== "here";
    renderFloorPane();
    if (ui.tab === "team" && document.activeElement?.matches("select[data-wearer]")) return;
    if (ui.tab === "region" && document.activeElement?.matches("select[data-hunt]")) return;
    if (ui.tab === "set" && lastTab === "set") return;
    $("page-body").dataset.page = ui.tab;
    $("page-body").classList.toggle("fixed", ui.tab === "here" || ui.tab === "bag");
    if (ui.tab === "here") deployN = G.deployCount();
    // 换成组件的页（#139 第 5 步）：交给 Preact，DOM 留着、滚动位置自然不丢；其余页照旧整页 innerHTML
    const body0 = $("page-body"), comp = PAGE_COMPONENTS[ui.tab];
    if (comp) {
      if (body0.dataset.vdom !== "1") { body0.innerHTML = ""; body0.dataset.vdom = "1"; }
      if (lastTab !== ui.tab) body0.scrollTop = 0;
      mount(comp(), body0);
      // 图鉴：换形态时放一次进化动画（类名放完就摘，下次还能放）；点了谁，详情滚进来
      if (revealForm) {
        const big = body0.querySelector(".team-pic .big");
        if (big) { big.classList.remove("evolving"); void big.offsetWidth; big.classList.add("evolving"); setTimeout(() => big.classList.remove("evolving"), 600); }
        revealForm = false;
      }
      if (teamJump && ui.tab === "team") body0.querySelector(".team-det")?.scrollIntoView({ block: "nearest" });
      // 天赋页：刚进页时把选中的节点滚到树框中间（首屏不再是空白一角）；同页重画树框不换，位置自己留着
      const tw = lastTab !== ui.tab && body0.querySelector(".twrap");
      if (tw) {
        const n = tw.querySelector(".tn.sel") || tw.querySelector(".tn.root");
        if (n) { const a = n.getBoundingClientRect(), w = tw.getBoundingClientRect(); tw.scrollLeft += a.left - w.left - (w.width - a.width) / 2; tw.scrollTop += a.top - w.top - (w.height - a.height) / 2; }
      }
      teamJump = false;
      pageHtml = ""; lastTab = ui.tab; glowUids.clear(); return;
    }
    if (body0.dataset.vdom === "1") { mount(null, body0); delete body0.dataset.vdom; }
    const html = pages[ui.tab]();
    if (html !== pageHtml || lastTab !== ui.tab) {
      const body = $("page-body"), top = lastTab === ui.tab ? body.scrollTop : 0, g0 = $("dk-grid") || $("wk-grid"), gTop = lastTab === ui.tab && g0 ? g0.scrollTop : 0;
      const r0 = document.querySelector(".wk-rows"), rTop = r0 ? r0.scrollTop : 0;
      // 合成、分解分页（手机整页在 .wk-body 里滚）：同一分页重画时留住位置
      const wb0 = lastTab === ui.tab && body.querySelector(".wk-body"), wbAt = wb0 ? [wb0.closest(".wk").dataset.sub, wb0.scrollTop] : null;
      // 战斗更新会重建编队。保留同一层、同一页的滚动位置。
      const sameFloor = ui.tab === "here" && lastTab === ui.tab && body.querySelector(".dk")?.dataset.floor === String(ui.activeFi);
      const offsets = new Map();
      if (sameFloor) {
        for (const selector of [".dk", ".dk.idle .dk-bar", ".dk-grid.shelf", ".dk-sheet"]) {
          const y = body.querySelector(selector)?.scrollTop;
          if (y) offsets.set(selector, y);
        }
      }
      body.innerHTML = html; body.scrollTop = top;
      if (revealForm) {
        body.querySelector(".team-pic .big")?.classList.add("evolving");
        revealForm = false;
      }
      for (const [selector, y] of offsets) {
        const panel = body.querySelector(selector);
        if (panel) panel.scrollTop = y;
      }
      const g1 = $("dk-grid") || $("wk-grid");
      const subSame = !g0?.closest(".wk") || g0.closest(".wk").dataset.sub === g1?.closest(".wk")?.dataset.sub;
      if (g1 && (ui.tab === "bag" && subSame || sameFloor && g0?.dataset.list === g1.dataset.list)) g1.scrollTop = gTop;
      markDrop();
      const r1 = document.querySelector(".wk-rows"); if (r1) r1.scrollTop = rTop;
      const wb1 = body.querySelector(".wk-body"); if (wb1 && wbAt && wb1.closest(".wk").dataset.sub === wbAt[0]) wb1.scrollTop = wbAt[1];
      // 图鉴：点了谁，详情滚进来（手机详情在列表下面）
      if (teamJump && ui.tab === "team") body.querySelector(".team-det")?.scrollIntoView({ block: "nearest" });
      teamJump = false;
      // 手机合成页：背包不满一屏时，详情抽屉跟着往上提，不留一大块空、也不把详情压成一小条
      const wd = PHONE() && body.querySelector(".wk-detail:not(.none)"), wg = wd && body.querySelector("#wk-grid");
      if (wg) wd.style.top = Math.max(150, Math.min(300, wg.offsetTop + wg.scrollHeight + 2)) + "px";
      // 手机：选中的格子滚进抽屉上面露出的两行
      if (ui.tab === "bag" && ui.sel && ui.sel.uid !== wkLastSel && g1) { const c = g1.querySelector(".cell.sel"); if (c && PHONE()) g1.scrollTop = c.offsetTop - g1.offsetTop - 4; }
      wkLastSel = ui.sel ? ui.sel.uid : 0;
      pageHtml = html; lastTab = ui.tab;
    }
    glowUids.clear();
  }
