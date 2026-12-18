  // ---------- 拖拽：照地城原型。移动 6px 才算拖，触屏按住 0.3 秒；幽灵跟手；松手出结果字；松手后吞掉这一次点击 ----------
  let drag = null, swallowUntil = 0;
  const DRAG_PX = 6, DRAG_MOUSE_PX = 10, HOLD_MS = 300;
  function cellInfo(c) {
    if (c.dataset.slot) { const [k, fi, si] = c.dataset.slot.split(":"); const u = slotOcc(k, +fi, +si); return u ? { kind: k, uid: u, from: { fi: +fi, si: +si } } : null; }
    if (c.dataset.uid) return { kind: c.dataset.k, uid: +c.dataset.uid, from: null };
    return null;
  }
  const onFloor = e => e.target.closest && e.target.closest("#floorpane");
  const dragStart = e => {
    // 桌面合成页的仓库也能拖：左栏一直是本层布置（设计者 12-15：仓库无法直接拖到本层）
    const fromStore = ui.tab === "bag" && ui.wkTab === "store" && !PHONE() && e.target.closest("#wk-grid .cell[data-uid]");
    if ((ui.tab !== "here" && !onFloor(e) && !fromStore) || drag || e.button > 0) return;
    if (e.target.closest(".lm-pt")) return;
    const c = formationCell(e.target); if (!c || !(c.hasAttribute("data-drag") || (fromStore && ["mob", "item", "boss"].includes(c.dataset.k)))) return;
    const info = cellInfo(c); if (!info) return;
    drag = Object.assign(info, { el: c, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, touch: e.pointerType !== "mouse", on: false, timer: 0 });
    if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.on) startDrag(); }, HOLD_MS);
  };
  $("page-body").addEventListener("pointerdown", dragStart);
  $("floorpane").addEventListener("pointerdown", dragStart);
  $("stash").addEventListener("pointerdown", dragStart);
  function startDrag() {
    const d = drag; d.on = true; closeBp();
    const r = d.el.getBoundingClientRect(), g = d.el.cloneNode(true);
    g.classList.add("ghost"); g.classList.remove("sel", "dim"); g.style.width = r.width + "px"; g.style.height = r.height + "px";
    document.body.appendChild(g); d.ghost = g;
    d.el.classList.add("src");
    markDrop();
    try { navigator.vibrate && navigator.vibrate(8); } catch (e) {}
    moveGhost();
  }
  // 拖着时高亮能放的槽；层签也能放：停在层签上一会儿就切到那层
  function markDrop() {
    const d = drag; if (!d || !d.on) return;
    for (const c of document.querySelectorAll("#page-body .cell[data-slot], #floorpane .cell[data-slot]")) c.classList.add(c.dataset.slot.startsWith(d.kind + ":") ? "drop-ok" : "drop-no");
    if (d.from && $("dk-grid")?.dataset.list === d.kind) $("dk-grid").classList.add("drop-ok");
    for (const c of document.querySelectorAll("#page-body .cell[data-uid], #floorpane .cell[data-uid]")) if (+c.dataset.uid === d.uid) c.classList.add("src");
    for (const c of document.querySelectorAll(".lt")) c.classList.add("drop-ok");
  }
  function hoverTab(x, y) {
    const el = document.elementFromPoint(x, y), lt = el && el.closest(".lt"), fi = lt ? +lt.dataset.fi : -1;
    if (fi === drag.tabFi) return;
    clearTimeout(drag.tabT); drag.tabFi = fi;
    if (fi >= 0 && fi !== ui.activeFi) drag.tabT = setTimeout(() => { if (drag && drag.on) { setFloor(fi); ui.slotSel = null; renderPage(); renderStrip(); } }, 350);
  }
  const ghostXY = () => [drag.lx, drag.ly - (drag.touch ? 40 : 0)];
  function moveGhost() { const [x, y] = ghostXY(); drag.ghost.style.transform = `translate(${x - 34}px,${y - 34}px)`; }
  // 桌面拖到格位上时，右栏先出那一格的对比（#269），松手或拖走就恢复
  function dragTarget() {
    const [x, y] = ghostXY(), el = document.elementFromPoint(x, y);
    if (!el) return null;
    const hit = el === cv ? hitAt({ clientX: x, clientY: y }, false, true) : null;
    const tg = hit && ["boss", "mob", "item"].includes(hit.kind) ? [hit.kind, hit.fi, hit.si] : formationCell(el)?.dataset.slot?.split(":");
    if (!tg || tg[0] !== drag.kind || +tg[1] !== ui.activeFi) return null;
    if (drag.from && drag.from.fi === +tg[1] && drag.from.si === +tg[2]) return null;
    return { kind: tg[0], fi: +tg[1], si: +tg[2] };
  }
  function dragPeek() {
    if (!WIDE() || ui.tab !== "here") return;
    const tg = dragTarget(), cur = ui.dragOver;
    if (tg ? cur && cur.fi === tg.fi && cur.si === tg.si && cur.kind === tg.kind : !cur) return;
    if (!drag.prev) drag.prev = { slotSel: ui.slotSel, pick: ui.pick };
    ui.dragOver = tg;
    ui.slotSel = tg || drag.prev.slotSel; ui.pick = tg ? { kind: drag.kind, uid: drag.uid } : drag.prev.pick;
    renderPage();
  }
  function endDrag() {
    const d = drag; if (!d) return;
    if (d.prev) { ui.slotSel = d.prev.slotSel; ui.pick = d.prev.pick; }
    ui.dragOver = null;
    clearTimeout(d.timer); clearTimeout(d.tabT);
    if (d.ghost) d.ghost.remove();
    for (const c of document.querySelectorAll(".drop-ok,.drop-no,.src")) c.classList.remove("drop-ok", "drop-no", "src");
    drag = null; dirty = true;
  }
  function dropText(x, y, txt, bad) {
    const el = document.createElement("div"); el.className = "drop-txt" + (bad ? " no" : ""); el.textContent = txt;
    el.style.left = x + "px"; el.style.top = y + "px"; document.body.appendChild(el);
    if (el.animate && !RM) el.animate([{ transform: "translate(-50%,-50%)", opacity: 1 }, { transform: "translate(-50%,calc(-50% - 24px))", opacity: 0 }], { duration: 600, easing: "ease-out", fill: "forwards" });
    setTimeout(() => el.remove(), 650);
  }
  function dropAt() {
    const d = drag, [x, y] = ghostXY();
    if (d.prev) { ui.slotSel = d.prev.slotSel; ui.pick = d.prev.pick; d.prev = null; }
    ui.dragOver = null;
    d.ghost.style.display = "none";
    const el = document.elementFromPoint(x, y), slot = el && formationCell(el), toGrid = el && el.closest("#dk-grid");
    // 松手还在原来那张卡上：是手抖着点了一下，不是拖。照点击算，不吞（设计者 12-14：网页上经常要点几次才生效）
    if (el && d.el.isConnected && d.el.contains(el)) { endDrag(); return; }
    swallowUntil = performance.now() + 400;
    const hit = el === cv ? hitAt({ clientX: x, clientY: y }, false, true) : null;
    const target = hit && ["boss", "mob", "item"].includes(hit.kind)
      ? [hit.kind, hit.fi, hit.si] : slot?.dataset.slot?.split(":");
    if (target) {
      const [k, fi, si] = target;
      if (k === d.kind && d.from && d.from.fi === +fi && d.from.si === +si) { endDrag(); return; }
      if (k !== d.kind) { dropText(x, y, t("drop_no"), true); endDrag(); return; }
      const wasPlaced = !!G.placeOf(k, d.uid), r = G.install(k, d.uid, +fi, +si);
      if (!r.ok) dropText(x, y, t("drop_no"), true);
      else {
        dropText(x, y, t(d.from ? (r.swapped ? "drop_swap" : "drop_move") : wasPlaced ? "drop_move" : "drop_put"));
        G.markSeen(d.uid); ui.slotSel = null; ui.pick = null; save();
      }
    } else if (toGrid && d.from && toGrid.dataset.list === d.kind) {
      G.uninstall(d.kind, d.uid); ui.pick = ui.slotSel = null;
      dropText(x, y, t("drop_off")); save();
    }
    else if (d.ghost.animate && !RM) {
      const r0 = d.el.getBoundingClientRect(), g = d.ghost; d.ghost = null; g.style.display = "";
      g.animate([{ transform: g.style.transform }, { transform: `translate(${r0.left}px,${r0.top}px)` }], { duration: 120 }).onfinish = () => g.remove();
    }
    endDrag();
  }
  addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.lx = e.clientX; drag.ly = e.clientY;
    if (!drag.on) {
      const far = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > (drag.touch ? DRAG_PX : DRAG_MOUSE_PX);
      if (drag.touch) { if (far) endDrag(); return; }
      if (!far) return;
      startDrag();
    }
    moveGhost(); hoverTab(...ghostXY()); dragPeek();
  });
  addEventListener("pointerup", e => { if (!drag || e.pointerId !== drag.id) return; if (drag.on) dropAt(); else endDrag(); });
  addEventListener("pointercancel", e => { if (drag && e.pointerId === drag.id) endDrag(); });
  document.addEventListener("touchmove", e => { if (drag && drag.on) e.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", e => { if (e.target.closest && e.target.closest(".cell,[data-rune]")) e.preventDefault(); });
  function quickPut(c) {
    if (c.dataset.slot) { const [k, fi, si] = c.dataset.slot.split(":"), u = slotOcc(k, +fi, +si); if (u) { G.uninstall(k, u); toast(t("drop_off")); save(); dirty = true; } return; }
    const k = c.dataset.k, u = +c.dataset.uid, fi = ui.activeFi, fl = S().floors[fi];
    let to = ui.slotSel && ui.slotSel.kind === k && ui.slotSel.fi === fi ? ui.slotSel : firstEmpty(k, fi);
    if (!to) { const row = k === "boss" ? [fl.boss] : k === "item" ? fl.items : fl.mobs; let mi = -1, mp = Infinity; row.forEach((x, si) => { const q = power(k, findAny(k, x)); if (q < mp) { mp = q; mi = si; } }); if (mi >= 0) to = { fi, si: mi }; }
    if (to) { place(k, u, to.fi, to.si); ui.pick = null; }
  }
  // 桌面左下候选也能双击、右键直接装上（#260；仓库页的格子不算）
  const quickOk = (host, e) => !quickOff && (ui.tab === "here" || onFloor(e) || (host === "stash" && ui.tab !== "bag"));
  for (const host of ["page-body", "floorpane", "stash"]) {
    $(host).addEventListener("contextmenu", e => { const c = quickOk(host, e) && e.target.closest(".cell[data-drag]"); if (!c) return; e.preventDefault(); quickPut(c); });
    $(host).addEventListener("dblclick", e => { const c = quickOk(host, e) && e.target.closest(".cell[data-drag]"); if (!c) return; quickPut(c); });
  }
  document.addEventListener("click", e => { if (performance.now() < swallowUntil) { swallowUntil = 0; e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener("keydown", e => { if (e.key === "Escape" && drag) endDrag(); });
