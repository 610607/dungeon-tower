  const dotSeen = {};
  let lastTab = null, revealForm = false, teamJump = false, hereKey = "";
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
    mount(h(TableNav,{active:ui.tab,alerts:{
      rune:rBuy>(dotSeen.rune??0),bag:nFresh,region:raidDot,
      team:awN>(dotSeen.team??0) || dolls.company && st.jail?.length
    }}),$("page-nav"));
    $("coach").hidden = ui.tab !== "here";
    if ($("app").dataset.tab !== ui.tab) $("app").dataset.tab = ui.tab;
    if (ui.tab === "bag" && ui.wkTab === "cube" && !G.featOpen("merge")) ui.wkTab = "store";
    const table=tableView();
    $("app").dataset.muster=table.mode;
    if(table.mode) $("coach").hidden=true;
    mount(table.floor,$("floorpane"));
    mount(table.stock,$("stash"));
    mount(table.roster,$("roster"));
    markDrop();
    if (ui.tab === "team" && document.activeElement?.matches("select[data-wearer], select[data-jfilter]")) return;
    if (ui.tab === "region" && document.activeElement?.matches("select[data-hunt]")) return;
    if ($("page-body").dataset.page !== ui.tab) $("page-body").dataset.page = ui.tab;
    $("page-body").classList.toggle("fixed", table.fixed);
    if (ui.tab === "here") deployN = G.deployCount();
    const body0 = $("page-body"), comp = table.content;
    const entering = lastTab !== ui.tab;
    const previousSocket=body0.querySelector("[data-aff].on");
    mountPage(body0,comp);
    if(entering) body0.scrollTop=0;
    const chosen=body0.querySelector("[data-aff].on");
    if(chosen && previousSocket!==chosen) chosen.scrollIntoView({block:"nearest",inline:"nearest"});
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
    // 仓库新选中或从布置返回时，将选中牌滚到可见范围。
    if (ui.tab === "bag") {
      const g1 = $("wk-grid"), wd = body0.querySelector(".wk-detail:not(.none)");
      if (wd && g1 && ui.sel && (entering || ui.sel.uid !== wkLastSel)) {
        const cell = g1.querySelector(".sel");
        if (cell && (cell.offsetTop < g1.scrollTop || cell.offsetTop + cell.offsetHeight > g1.scrollTop + g1.clientHeight))
          g1.scrollTop = cell.offsetTop - 4;
      }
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
    lastTab = ui.tab;
    glowUids.clear();
  }
