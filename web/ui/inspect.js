  // 战斗卡牌详情面板（设计者 12-16：悬停做成专门的面板）：桌面悬停卡牌或筹码，在卡旁边开；手机长按卡、点筹码开。
  // 开着时每 0.25 秒按局面刷新生命、冷却和状态。状态按叠的先后列，新的在上
  let bp = null, bpKey = "", bpHit = null, bpLock = false, pressT = 0, pressHit = null, skipClick = false;
  function bpUnit(h) {
    if (!h) return null;
    if (h.kind === "chips") return { k: h.ukind, o: h.unit, key: h.key, fi: h.fi };
    if (h.kind === "visitor") return { k: "visitor", o: h.v, key: "v" + h.v.id };
    if (h.kind !== "boss" && h.kind !== "mob" && h.kind !== "item") return null;
    const uid = occOf(h), o = uid && findAny(h.kind, uid);
    return o ? { k: h.kind, o, key: (h.kind === "boss" ? "b" : h.kind === "mob" ? "m" : "i") + uid, fi: h.fi } : null;
  }
  const bpBar = (lab, v, m, col) => `<div class="bp-bar"><i style="width:${(m > 0 ? Math.max(0, Math.min(100, v / m * 100)) : 0).toFixed(1)}%;background:${col}"></i><span>${lab} ${nf(Math.round(v))} / ${nf(Math.round(m))}</span></div>`;
  // 用战场的面值和色盘绘制详情，列表以状态 id 为键。新状态才播放入场。
  function StackRows({ owner, st, aff }) {
    const order = chipMotion.get(owner)?.order.filter(id => st?.[id]) || [];
    if (!order.length) return null;
    return html`<section class="bp-sec stacks"><h4>${t("chips_t")}</h4>
      ${order.map(id => {
        const n = st[id] === true ? 1 : Math.max(1, Math.round(st[id]));
        const coins = Math.min(5, Math.floor(n / CHIP_BIG) + n % CHIP_BIG);
        // 有相性的那种写相性的说明（不受伤害、每层的好处），不写坏处
        const good = aff && aff.has(id);
        return html`<div key=${id} class=${"stack-row" + (good ? " aff" : "")} style=${stackStyle(id)}>
          <span class="stack-pic" aria-hidden="true">${Array.from({ length: coins }, (_, i) =>
            html`<i class=${i < Math.floor(n / CHIP_BIG) ? "large" : ""} style=${"bottom:" + i * 4 + "px"}></i>`)}
          </span><div><b>${t("cond." + id)}</b><div>${good ? traitDesc("aff_" + id) : t("kw_desc.st_" + id)}</div></div><strong>×${n}</strong>
        </div>`;
      })}
    </section>`;
  }

  function InspectCard({ unit: u, detail }) {
    const { k, o, key } = u, sec = (h, body) => body ? `<div class="bp-sec"><h4>${h}</h4><div class="tx">${body}</div></div>` : "";
    let art, name, col, sub, live = "", body = "";
    if (k === "visitor") {
      art = dolls.badge(dolls.appearance(o, S().seed)) || guyKey(o.kind);
      name = advName(o) || t("kind." + o.kind); col = RAR_COL[o.rar || 0];
      sub = [LOC.rar[o.rar||0], visitorRole(o), t("kind." + o.kind), o.persona ? t("persona." + o.persona) : ""].filter(Boolean).join(" · ");
      live = bpBar(t("hp"), o.done ? 0 : shownHp(o), o.hpMax, "#e85042") + bpBar(t("sp"), o.sp, o.spMax, "#8fc7e8")
        + `<div class="bp-ln">${t("watch_pile", { n: nf(Math.round(o.pile || 0)), d: Math.round(Math.min(1, (o.door || 0) / (B.door_need || 10)) * 100) })}</div>`;
      if (o.sealed?.length) live += `<div class="bp-ln">${t("watch_sealed", { list: o.sealed.map(x => t("cond." + x.tag)).join("、") })}</div>`;
      if (o.persona) body = sec(t("persona." + o.persona), visitorBehavior(o));
      if (o.lines?.length) body+=sec(t("v_base"), visitorLines(o));
    } else {
      art = artOf(k, o); name = nameOf(k, o); col = RAR_COL[rarOf(k, o)] || "";
      sub = k === "boss" ? t("lv", { n: o.lv }) : LOC.rar[rarOf(k, o)] + " · " + ilvl(o);
      if (o.revive > 0) live = `<div class="bp-ln dead">${k==="mob"?t("cards_down"):t("cards_revive", { s: Math.ceil(o.revive / TS) })}</div>`;
      else if (k === "boss") live = bpBar(t("hp"), o.hp, G.bossMax(o).hp, "#62c97a");
      else if (k === "mob") live = bpBar(t("hp"), o.hp, G.mobMax(o).hp, "#62c97a");
      if (k === "item") body = sec(t("dc_fx"), itemText(o));
      else { const tx = k === "mob" ? mobText(o) : bossText(o); body = sec(t("dc_stat"), tx.stat) + sec(t("dc_skill"), tx.skill + (tx.pas ? "<br>" + tx.pas : "")); }
    }
    const aff = k === "item" ? new Set() : affTags(k, o, u.fi);
    if (aff.size) sub += " · " + [...aff].map(x => t("trait.aff_" + x)).join("、");
    const stacks = detail !== "reserve" && html`<${StackRows} owner=${key} st=${o.st} aff=${aff} />`;
    return html`<div class="bp-head" style=${"--accent:" + col}>
      <div class="bp-art"><div class="art-icon" style=${artStyle(art, 48, 1)}></div></div>
      <div class="bp-id"><b>${name}</b><small>${sub}</small></div></div>
      ${detail === "chips" ? stacks : null}
      ${detail !== "reserve" && live ? html`<${Raw} as="div" class="bp-live" markup=${live} />` : null}
      ${detail === "unit" ? stacks : null}
      ${detail !== "chips" && body ? html`<${Raw} as="div" markup=${body} />` : null}`;
  }
  let bpTimer = 0, pressOrigin = null;
  function closeBp() {
    clearTimeout(bpTimer);
    Surface.remove(bp);
    bp = bpHit = null; bpKey = inspectStack = ""; bpLock = false;
  }
  function paintBp(u) {
    mount(h(InspectCard, { unit: u, detail: inspectStack ? "chips" : "unit" }), bp);
    const r = cv.getBoundingClientRect(), x = r.left + bpHit.x * ZK;
    const y = r.top + (bpHit.y - ui.activeFi * FH) * ZK;
    // 宽屏优先靠战场下沿，避免挡住相邻冒险者；矮窗口改靠侧边。
    const below = r.bottom + bp.offsetHeight + 16 <= innerHeight;
    const anchor = { left:x, top:y, right:x + bpHit.w * ZK, bottom:below ? r.bottom : y + bpHit.h * ZK };
    Surface.place(bp, PHONE() ? r : anchor, PHONE() ? "phone" : below ? "below" : "side");
  }
  function refreshBp() {
    const card = hitList.find(c => c.kind === bpHit.kind && c.fi === bpHit.fi &&
      (c.kind === "visitor" ? c.v.id === bpHit.v.id : c.si === bpHit.si));
    const u = card && bpUnit(card);
    if (!u || u.key !== bpKey || (inspectStack && !hitList.some(c => c.kind === "chips" && c.key === bpKey))) return closeBp();
    bpHit = card;
    if (!ui.paused) paintBp(u);
    bpTimer = setTimeout(refreshBp, 250);
  }
  function openBp(hit, lock) {
    const u = bpUnit(hit);
    if (!u) return closeBp();
    const stack = hit.kind === "chips" ? u.key : "";
    if (bp && bpKey === u.key && stack === inspectStack) {
      if (lock) { bpLock = true; bp.classList.add("lock"); }
      return;
    }
    const card = stack ? hitList.find(c => c.kind === u.k &&
      (c.kind === "visitor" ? c.v.id === u.o.id : occOf(c) === u.o.uid)) : hit;
    if (!card) return closeBp();
    closeBp();
    bpKey = u.key; bpHit = card; bpLock = !!lock; inspectStack = stack;
    bp = Surface.create("bpanel" + (stack ? " inspecting" : "") + (lock ? " lock" : ""));
    paintBp(u);
    bpTimer = setTimeout(refreshBp, 250);
  }
  cv.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") {
      if (pressOrigin && Math.hypot(e.clientX - pressOrigin.x, e.clientY - pressOrigin.y) > 7) clearTimeout(pressT);
      return;
    }
    if (bpLock || drag?.on || e.buttons) return;
    const hit = hitAt(e, true);
    if (hit) openBp(hit); else if (bp) closeBp();
  });
  cv.addEventListener("pointerleave", () => { if (!bpLock) closeBp(); });
  cv.addEventListener("pointerdown", e => {
    skipClick = false;
    if (e.pointerType === "mouse") return;
    clearTimeout(pressT); pressHit = hitAt(e, true);
    pressOrigin = { x:e.clientX, y:e.clientY };
    if (pressHit && bpUnit(pressHit)) pressT = setTimeout(() => { openBp(pressHit, true); skipClick = true; }, 450);
  });
  for (const event of ["pointerup", "pointercancel"]) addEventListener(event, () => {
    clearTimeout(pressT); pressOrigin = null;
  }, true);
  addEventListener("pointerdown", e => {
    if (bp && e.target !== cv && !bp.contains(e.target)) closeBp();
  }, true);

  // 仓库与布置共用预览。保留原有轻点、拖放、右键和键盘激活。
  let preview = null, previewCell = null, previewDelay = 0, pinned = false;
  function closeReserve() {
    clearTimeout(previewDelay);
    if (previewCell) previewCell.removeAttribute("aria-describedby");
    Surface.remove(preview);
    preview = previewCell = null; pinned = false;
  }
  // 别的页签下点左下候选：钉住这张小卡，带“装上”“去布置”（#260），点外面或 Esc 收起
  function PinCard({ k, o }) {
    return html`<${InspectCard} unit=${{ k, o }} detail="reserve" />
      <div class="pin-acts"><button class="sm gold" data-pin-put=${k + ":" + o.uid}>${t("pin_put", { n: S().floors[ui.activeFi].depth })}</button><button class="sm" data-pin-go=${k + ":" + o.uid}>${t("pin_go")}</button></div>`;
  }
  function pinReserve(cell) {
    const k = cell.dataset.k, o = findAny(k, +cell.dataset.uid);
    const again = pinned && previewCell === cell;
    closeReserve();
    if (!o || again) return;
    previewCell = cell; pinned = true;
    preview = Surface.create("bpanel reserve-preview pinned lock");
    preview.setAttribute("role", "dialog"); preview.id = "reserve-tip"; cell.setAttribute("aria-describedby", preview.id);
    mount(h(PinCard, { k, o }), preview);
    Surface.place(preview, cell.getBoundingClientRect());
  }
  document.addEventListener("click", e => {
    const b = preview && pinned && e.target.closest?.("[data-pin-put],[data-pin-go]");
    if (!b || !preview.contains(b)) return;
    const [k, u] = (b.dataset.pinPut || b.dataset.pinGo).split(":");
    closeReserve();
    if (b.dataset.pinPut) quickPut({ dataset: { k, uid: u } });
    else toStash(k, +u);
  });
  function reservePreview(e) {
    if (pinned) return;
    const cell = e.target.closest?.(".cell[data-uid]:is(.c-mob,.c-item,.c-boss)");
    if (!cell || cell === previewCell || e.buttons || !cell.closest("[data-shelf]") || (WIDE() && cell.matches(".sel"))) return;
    closeReserve(); previewCell = cell;
    previewDelay = setTimeout(() => {
      if (!cell.isConnected || ptrDown || drag?.on || (!cell.matches(":hover") && !cell.matches(":focus-visible"))) return closeReserve();
      const k = cell.dataset.k, o = findAny(k, +cell.dataset.uid);
      if (!o) return closeReserve();
      preview = Surface.create("bpanel reserve-preview");
      preview.id = "reserve-tip"; cell.setAttribute("aria-describedby", preview.id);
      mount(h(InspectCard, { unit:{ k, o }, detail:"reserve" }), preview);
      Surface.place(preview, cell.getBoundingClientRect());
    }, e.type === "focusin" ? 0 : 245);
  }
  document.addEventListener("pointerover", e => { if (e.pointerType === "mouse") reservePreview(e); });
  document.addEventListener("focusin", e => { if (e.target.matches(":focus-visible")) reservePreview(e); });
  for (const event of ["pointerout", "focusout"]) document.addEventListener(event, e => {
    if (!pinned && previewCell?.contains(e.target) && !previewCell.contains(e.relatedTarget)) closeReserve();
  });
  addEventListener("pointerdown", e => { if (!(pinned && (preview?.contains(e.target) || previewCell?.contains(e.target)))) closeReserve(); }, true);
  addEventListener("scroll", e => { if (previewCell?.isConnected && e.target.contains?.(previewCell)) closeReserve(); }, true);
  function dismissInspectors() { closeReserve(); closeBp(); ttClose(0); }
  addEventListener("blur", dismissInspectors);
  addEventListener("resize", () => { dismissInspectors(); dirty = true; });
  addEventListener("keydown", e => {
    if (e.key !== "Escape" || !(bp || preview || tts.length || kwTrail.length)) return;
    if (kwTrail.length) { kwTrail.pop(); kwSheet(); }
    else dismissInspectors();
    e.stopPropagation();
  }, true);
