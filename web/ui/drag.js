  // ---------- 拖拽：照地城原型。移动 6px 才算拖，触屏按住 0.3 秒；幽灵跟手；松手出结果字；松手后吞掉这一次点击 ----------
  let drag = null, swallowUntil = 0;
  const DRAG_PX = 6, DRAG_MOUSE_PX = 10, HOLD_MS = 300;
  function sourceAt(e) {
    if(e.target===cv) {
      const hit=hitAt(e,true);
      if(hit?.si==null || !Cards.field(hit.kind).accepts || musterState()?.mode==="pick") return;
      const card=Cards.occupant(Cards.field(hit.kind,hit.fi,hit.si));
      if(!card) return;
      const r=cv.getBoundingClientRect();
      const box={left:r.left+hit.x*ZK,top:r.top+(hit.y-ui.activeFi*FH)*ZK,width:hit.w*ZK,height:hit.h*ZK};
      return {card,el:cv,key:hit.kind[0]+card.uid,box};
    }
    if(e.target.closest(".lm-pt")) return;
    const el=e.target.closest("[data-socket],[data-lsock],[data-stand],[data-slot],.cell[data-uid]");
    if(!el) return;
    const src=Cards.container(el);
    let card;
    if(src===Cards.warehouse && el.dataset.uid) card=Cards.card(el.dataset.k,+el.dataset.uid);
    else if(el.dataset.lsock) card=Cards.card("glyph",+el.dataset.lsock.split(":")[1]);
    else if(src && src!==Cards.warehouse) card=Cards.occupant(src);
    if(!card) return;
    const face=el.querySelector("card-face");
    const box=(face||el).getBoundingClientRect();
    return {el,card,src,box,mini:face?.hasAttribute("mini")};
  }
  document.addEventListener("pointerdown",e=>{
    if(drag || e.button>0 || !e.isPrimary) return;
    swallowUntil=0;
    const src=sourceAt(e);
    if(!src) return;
    drag={...src,...src.card,x0:e.clientX,y0:e.clientY,lx:e.clientX,ly:e.clientY,id:e.pointerId,touch:e.pointerType!=="mouse",on:false,timer:0};
    if(drag.touch) drag.timer=setTimeout(()=>{
      if(!drag || drag.on) return;
      if(drag.key) drag.ready=true;
      else startDrag();
    },HOLD_MS);
  });
  function startDrag() {
    const d = drag; d.on = true; clearTimeout(pressT); closeBp(); closeReserve();
    d.motion=CardSheet.hold(d);
    if(!d.key) d.el.classList.add("src");
    markDrop();
    try { navigator.vibrate && navigator.vibrate(8); } catch (e) {}
  }
  // 拖着时高亮能放的槽；层签也能放：停在层签上一会儿就切到那层
  function markDrop() {
    const d = drag; if (!d || !d.on) return;
    for(const el of document.querySelectorAll(Cards.selector)) {
      const dest=Cards.container(el);
      if(dest && dest!==d.src && Cards.accepts(d.card,dest)) el.classList.add("drop-ok");
    }
    if(Cards.battlefield(d.card)) for(const el of document.querySelectorAll(".lt")) el.classList.add("drop-ok");
  }
  function hoverTab(x, y) {
    const el = document.elementFromPoint(x, y), lt = el && el.closest(".lt"), fi = lt ? +lt.dataset.fi : -1;
    if (fi === drag.tabFi) return;
    clearTimeout(drag.tabT); drag.tabFi = fi;
    if (fi >= 0 && fi !== ui.activeFi) drag.tabT = setTimeout(() => { if (drag && drag.on) { setFloor(fi); ui.slotSel = null; renderPage(); renderStrip(); } }, 350);
  }
  const ghostXY = () => [drag.lx, drag.ly - (drag.touch ? 40 : 0)];
  // 桌面拖到格位上时，右栏先出那一格的对比（#269），松手或拖走就恢复
  function destination(x,y) {
    const el=document.elementFromPoint(x,y);
    if(el!==cv) return Cards.container(el,drag.src===Cards.warehouse?null:drag.card);
    const hit=hitAt({clientX:x,clientY:y},false,true);
    return hit && {...Cards.field(hit.kind,hit.fi,hit.si),hit};
  }
  function dragPeek() {
    if (!WIDE() || ui.tab !== "here" || !Cards.battlefield(drag.card)) return;
    const to=destination(...ghostXY());
    const tg=to?.type==="field" && Cards.accepts(drag.card,to)?to:null, cur=ui.dragOver;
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
    d.motion?.stop();
    for (const c of document.querySelectorAll(".drop-ok,.drop-no,.src,.swap-target")) c.classList.remove("drop-ok", "drop-no", "src","swap-target");
    drag = null; if(d.on) dirty = true;
  }
  function dropText(x, y, txt, bad) {
    const el = document.createElement("div"); el.className = "drop-txt" + (bad ? " no" : ""); el.textContent = txt;
    el.style.left = x + "px"; el.style.top = y + "px"; document.body.appendChild(el);
    if (el.animate && !RM) el.animate([{ transform: "translate(-50%,-50%)", opacity: 1 }, { transform: "translate(-50%,calc(-50% - 24px))", opacity: 0 }], { duration: 600, easing: "ease-out", fill: "forwards" });
    setTimeout(() => el.remove(), 650);
  }
  function retractDrag(d) {
    if (!RM) {
      d.motion.dock(null);
    }
    endDrag();
  }
  function dropAt() {
    const d = drag, [x, y] = ghostXY();
    if (d.prev) { ui.slotSel = d.prev.slotSel; ui.pick = d.prev.pick; d.prev = null; }
    ui.dragOver = null;
    const to=destination(x,y);
    swallowUntil=performance.now()+400;
    if(to && to===d.src) return retractDrag(d);
    const op=Cards.plan(d.card,to);
    if(!op) {
      if(to && Cards.occupant(to)?.uid!==d.uid) dropText(x,y,t("drop_no"),true);
      return retractDrag(d);
    }
    const pair=RM?null:CardSheet.exchange(op,d,to);
    const r=Cards.commit(op);
    if(!r.ok) {dropText(x,y,t("drop_no"),true);return retractDrag(d);}
    if(op.reverse) {
      G.markSeen(op.incoming.uid);
      dropText(x,y,t("drop_swap"));
    } else if(to.type==="field") {
      dropText(x,Math.max(20,y-48),t(d.from.type==="field"?(r.swapped?"drop_swap":"drop_move"):"drop_put"));
      G.markSeen(d.uid);
    } else if(to.type==="socket") {
      affSel=to.pos;
      flash={uid:to.gear,ai:to.pos,until:performance.now()+900,up:""};
      dropText(x,y,t("qs_done",{name:affixFace(slotAt(G.findGear(to.gear),to.pos).rune)}));
    } else dropText(x,y,t("drop_off"));
    if(Cards.battlefield(d.card)) {
      ui.pick=null;ui.slotSel=null;
      if(WIDE() && ui.tab==="bag" && ui.wkTab==="store") {
        const {kind,uid}=op.incoming;
        if(ui.bagKind===kind || ui.bagKind==="all") setSel({kind,uid});
      }
    }
    else if(ui.pick?.uid===d.uid) ui.pick=null;
    save();
    if(!RM) {
      d.motion.dock(pair?.primary||to);
      pair?.launch();
    }
    endDrag();
  }
  addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.lx = e.clientX; drag.ly = e.clientY;
    if (!drag.on) {
      const far = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > (drag.touch ? DRAG_PX : DRAG_MOUSE_PX);
      if (drag.touch && !drag.ready) { if (far) endDrag(); return; }
      if (!far) return;
      startDrag();
    }
    const to=destination(...ghostXY());
    if(drag.target?.cell!==to?.cell) drag.target?.cell?.classList.remove("swap-target");
    drag.target=Cards.accepts(drag.card,to)?to:null;
    drag.target?.cell?.classList.add("swap-target");
    if(Cards.battlefield(drag.card)) hoverTab(...ghostXY());
    dragPeek();
  });
  addEventListener("pointerup", e => { if (!drag || e.pointerId !== drag.id) return; if (drag.on) { drag.lx=e.clientX;drag.ly=e.clientY;dropAt(); } else endDrag(); });
  addEventListener("pointercancel", e => { if (drag && e.pointerId === drag.id) endDrag(); });
  document.addEventListener("touchmove", e => { if (drag && drag.on) e.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", e => { if (e.target.closest && e.target.closest(".cell,[data-rune]")) e.preventDefault(); });
  function quickPut(c) {
    if (c.dataset.slot) {
      const [kind, fi, si] = c.dataset.slot.split(":");
      return removeSlot(kind, +fi, +si);
    }
    const k = c.dataset.k, u = +c.dataset.uid, fi = ui.activeFi, fl = S().floors[fi];
    let to = ui.slotSel && ui.slotSel.kind === k && ui.slotSel.fi === fi ? ui.slotSel : firstEmpty(k, fi);
    if (!to) { const row = k === "boss" ? [fl.boss] : k === "item" ? fl.items : fl.mobs; let mi = -1, mp = Infinity; row.forEach((x, si) => { const q = power(k, findAny(k, x)); if (q < mp) { mp = q; mi = si; } }); if (mi >= 0) to = { fi, si: mi }; }
    if (to) { place(k, u, to.fi, to.si); ui.pick = null; }
  }
  function quickAction(e) {
    if(quickOff) return;
    const el=e.target.closest("[data-shelf] .cell[data-drag],.cell[data-slot][data-drag]");
    if(!el || !Cards.container(el)) return;
    e.preventDefault();
    quickPut(el);
  }
  for(const event of ["contextmenu","dblclick"]) $("app").addEventListener(event,quickAction);
  document.addEventListener("click", e => { if (performance.now() < swallowUntil) { swallowUntil = 0; e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener("keydown", e => { if (e.key === "Escape" && drag) { e.preventDefault(); endDrag(); } });
