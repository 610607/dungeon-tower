  const pages = { here:() => hereHtml(WIDE() ? "side" : null), goal:pageGoal, chain:pageChain, team:pageTeam, bag:pageBag, rune:pageRune, region:pageRegion, set:pageSet };
  const dotSeen = {};
  let pageHtml = "", lastTab = null, revealForm = false, teamJump = false, hereKey = "";
  let treePan = null, treeSwallow = 0;
  // 树框：手指拖动走原生滚动；鼠标按住也能拖。拖过了不算点
  document.addEventListener("pointerdown", e => {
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
  document.addEventListener("click", e => { if (performance.now() < treeSwallow && e.target.closest(".twrap")) { e.stopPropagation(); e.preventDefault(); } }, true);
  // 树的缩放：按钮、滚轮、双指。以指着的那一点为中心缩放，缩完那一点还在原处
  const TZ_MIN = 0.5, TZ_MAX = 1.8;
  function applyZoom() { document.documentElement.style.setProperty("--tz", ui.treeZoom); }
  function zoomTree(tw, z, ax, ay) {
    z = Math.min(TZ_MAX, Math.max(TZ_MIN, Math.round(z * 100) / 100)); if (z === ui.treeZoom) return;
    const r = tw.getBoundingClientRect(), cs = getComputedStyle(tw), pl = parseFloat(cs.paddingLeft), pt = parseFloat(cs.paddingTop);
    if (ax == null) { ax = r.width / 2; ay = r.height / 2; }
    const cx = (tw.scrollLeft + ax - pl) / ui.treeZoom, cy = (tw.scrollTop + ay - pt) / ui.treeZoom;
    ui.treeZoom = z; applyZoom();
    tw.scrollLeft = cx * z + pl - ax; tw.scrollTop = cy * z + pt - ay;
    saveUi();
  }
  applyZoom();
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-tz]"); if (!b) return;
    const tw = b.closest(".tpage")?.querySelector(".twrap"); if (tw) zoomTree(tw, ui.treeZoom * (+b.dataset.tz > 0 ? 1.25 : 0.8));
  });
  document.addEventListener("wheel", e => {
    const tw = e.target.closest?.(".twrap"); if (!tw) return;
    e.preventDefault();
    const r = tw.getBoundingClientRect();
    zoomTree(tw, ui.treeZoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  let pinch = null;
  const tDist = ts => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  document.addEventListener("touchstart", e => {
    const tw = e.target.closest?.(".twrap");
    pinch = tw && e.touches.length === 2 ? { tw, d: tDist(e.touches), z: ui.treeZoom } : null;
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const r = pinch.tw.getBoundingClientRect(), mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
    zoomTree(pinch.tw, pinch.z * tDist(e.touches) / pinch.d, mx, my);
  }, { passive: false });
  document.addEventListener("touchend", e => { if (e.touches.length < 2) pinch = null; });
  // 桌面左栏的本层布置：不管右边开着哪一页都画；手机不用
  const PAGE_COMPONENTS = { goal: () => html`<${GoalPage} />`, region: () => html`<${RegionPage} />`, team: () => html`<${TeamPage} />`, chain: () => html`<${ChainPage} />`, rune: () => html`<${RunePage} />`, bag: () => html`<${BagPage} />`, here: () => html`<${HerePage} />` };
  // 第 4 步起左栏是 Preact 组件（web/pages/floor-pane.js），只改变了的节点；拖着时重新标一下能放的槽
  function renderFloorPane() {
    mount(WIDE() ? html`<${FloorPane} fi=${floorPrep()} />` : null, $("floorpane"));
    mount(WIDE() ? html`<${Stash} />` : null, $("stash"));
    if (typeof markDrop === "function") markDrop();
  }
  // 只保留一棵全局天赋树。离页后整棵脱离文档，不参与布局、查询和键盘导航。
  // 回来仍走组件更新，重新计算解锁状态、费用与布局。层主专精有独立的弹窗容器。
  const runeHost = document.createElement("div");
  runeHost.style.display = "contents";
  function mountPage(body, comp) {
    if (ui.tab === "rune") {
      if (runeHost.parentNode !== body) {
        if (body.dataset.vdom) mount(null, body);
        body.replaceChildren(runeHost);
        delete body.dataset.vdom;
      }
      mount(comp(), runeHost);
    } else {
      if (!body.dataset.vdom) {
        body.replaceChildren();
        body.dataset.vdom = "1";
      }
      mount(comp(), body);
    }
  }
  let loggedTab = null;
  function renderPage() {
    if (loggedTab !== ui.tab) { loggedTab = ui.tab; G.logMark("page", { tab: ui.tab }); }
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
      // 入口名称不随进度改变。合成、分解是仓库内的操作。
      const html = t(TAB_LABEL[w]) + bdg;
      if (b.hasAttribute("aria-current") !== (w === ui.tab)) {
        if (w === ui.tab) b.setAttribute("aria-current", "page");
        else b.removeAttribute("aria-current");
      }
      if (b.innerHTML !== html) b.innerHTML = html;
      b.classList.toggle("on", w === ui.tab);
    }
    $("coach").hidden = ui.tab !== "here";
    if ($("app").dataset.tab !== ui.tab) $("app").dataset.tab = ui.tab;  // 桌面仓库页对调两块（responsive.css，#260）
    if (ui.tab === "bag" && ui.wkTab === "cube" && !G.featOpen("merge")) ui.wkTab = "store";
    renderFloorPane();
    if (ui.tab === "team" && document.activeElement?.matches("select[data-wearer]")) return;
    if (ui.tab === "region" && document.activeElement?.matches("select[data-hunt]")) return;
    if (ui.tab === "set" && lastTab === "set") return;
    if ($("page-body").dataset.page !== ui.tab) $("page-body").dataset.page = ui.tab;
    $("page-body").classList.toggle("fixed", ui.tab === "here" || ui.tab === "bag");
    if (ui.tab === "here") deployN = G.deployCount();
    // 换成组件的页（#139 第 5 步）：交给 Preact，DOM 留着、滚动位置自然不丢；其余页照旧整页 innerHTML
    const body0 = $("page-body"), comp = PAGE_COMPONENTS[ui.tab];
    if (comp) {
      const entering = lastTab !== ui.tab;
      // 合成页的详情卡还是整块字符串（Raw），内容一变就整块换：留住里面词条列表的滚动位置
      const r0 = !entering && body0.querySelector(".wk-rows"), rTop = r0 ? r0.scrollTop : 0;
      mountPage(body0, comp);
      if (entering) body0.scrollTop = 0;
      const r1 = rTop && body0.querySelector(".wk-rows"); if (r1 && r1 !== r0 && rTop) r1.scrollTop = rTop;
      // 图鉴：换形态时放一次进化动画（类名放完就摘，下次还能放）；点了谁，详情滚进来
      if (revealForm) {
        const big = body0.querySelector(".team-pic .big");
        if (big) { big.classList.remove("evolving"); void big.offsetWidth; big.classList.add("evolving"); setTimeout(() => big.classList.remove("evolving"), 600); }
        revealForm = false;
      }
      if (teamJump && ui.tab === "team") body0.querySelector(".team-det")?.scrollIntoView({ block: "nearest" });
      // 天赋页：刚进页时把选中的节点滚到树框中间（首屏不再是空白一角）；同页重画树框不换，位置自己留着
      const tw = entering && ui.tab === "rune" && body0.querySelector(".twrap");
      if (tw) {
        const n = tw.querySelector(".tn.sel") || tw.querySelector(".tn.root");
        if (n) { const a = n.getBoundingClientRect(), w = tw.getBoundingClientRect(); tw.scrollLeft += a.left - w.left - (w.width - a.width) / 2; tw.scrollTop += a.top - w.top - (w.height - a.height) / 2; }
      }
      // 合成页（手机）：背包不满一屏时，详情抽屉跟着往上提；新选中的格子滚进抽屉上面露出的两行
      if (ui.tab === "bag") {
        const g1 = $("wk-grid"), wd = PHONE() && body0.querySelector(".wk-detail:not(.none)");
        if (wd && g1) wd.style.top = Math.max(150, Math.min(300, g1.offsetTop + g1.scrollHeight + 2)) + "px";
        if (ui.sel && ui.sel.uid !== wkLastSel && g1 && PHONE()) { const c = g1.querySelector(".cell.sel"); if (c) g1.scrollTop = c.offsetTop - g1.offsetTop - 4; }
        wkLastSel = ui.sel ? ui.sel.uid : 0;
      }
      teamJump = false;
      // 本层页：换了层或仓库分类时，各块滚回顶上（同一层同一类重画时位置自己留着）
      if (ui.tab === "here") {
        const dk = body0.querySelector(".dk"), g = dk && dk.querySelector(".dk-grid"), key = dk ? dk.dataset.floor + ":" + (g ? g.dataset.list : "") : "";
        if (key !== hereKey && dk) for (const el of [dk, g, dk.querySelector(".dk-bar"), dk.querySelector(".dk-sheet")]) if (el) el.scrollTop = 0;
        hereKey = key;
        markDrop();  // 拖着时重新标一下能放的槽
      } else hereKey = "";
      pageHtml = ""; lastTab = ui.tab; glowUids.clear(); return;
    }
    if (body0.dataset.vdom === "1") { mount(null, body0); delete body0.dataset.vdom; }
    const html = pages[ui.tab]();
    // 还是拼字符串的只剩设置页
    if (html !== pageHtml || lastTab !== ui.tab) {
      const body = $("page-body"), top = lastTab === ui.tab ? body.scrollTop : 0;
      body.innerHTML = html; body.scrollTop = top;
      pageHtml = html; lastTab = ui.tab;
    }
    glowUids.clear();
  }
