  // ---------- 桌面左栏：本层布置（#139 第 4 步） ----------
  // 原来每次局面变了整块 innerHTML 重写（左栏每秒换 1.7 次），现在交给 Preact 只改变了的地方。
  // 画出来的 DOM 和 hereHtml("floor") 逐个一致（kit-check 比）。点、拖照旧由 #floorpane 上的委托处理，靠 data-* 认。

  // 换装按钮（老的 dressButton()）
  const DressBtn = ({ kind, o }) => o && defaultLook(kind, o) ? html`<button class="dress-open" data-dress=${`${kind}:${o.uid}`}>${t("dress_open")}</button>` : null;

  // 布置栏收成一行按钮（设计者 12-16 卡片“收成一行按钮”）：层主、部下、道具都画在战斗区的卡上，
  // 点卡选槽、拖到卡上换装；这里只留层主（点了选中层主槽）、专精点和两种解锁格位
  function LordBtn({ fi, b, selected }) {
    const at = { "data-slot": `boss:${fi}:0`, "aria-pressed": String(selected) }, cls = "lm-btn" + (selected ? " sel" : "");
    if (!b) {
      const spare = S().bosses.some(o => !G.placeOf("boss", o.uid));
      return html`<button class=${cls + " none"} ...${at}><span class="lm-q">?</span><span class="lm-nm">${t("lm_none")}</span><span class="lm-lv">${t(spare ? "lm_pick" : "lm_how")}</span></button>`;
    }
    return html`<button class=${`${cls}${b.revive > 0 ? " dead" : ""}`} ...${at} data-drag="1"><span class="lm-pic"><${Sprite} k=${artOf("boss", b, true)} size=${32} /></span><span class="lm-nm">${nameOf("boss", b)}</span><span class="lm-lv">${t("lv", { n: b.lv })} · ${t("boss_xp", { n: b.xp || 0, need: G.bossXpNeed(b) })}</span></button>`;
  }
  function BuySlot({ k, fi }) {
    const lk = slotLock(k, S().floors[fi]);
    return lk && !lk[0] ? html`<button class="sm" data-buy=${`${k}:${fi}`}>${t("slot_buy_k", { k: t("lm_row_" + k), n: nf(lk[1]) })}</button>` : null;
  }
  function FloorBar({ fi }) {
    const fl = S().floors[fi], b = fl.boss && G.findBoss(fl.boss), pts = b ? G.bossTalPoints(b) : 0;
    const sel = !!(ui.slotSel && ui.slotSel.kind === "boss" && ui.slotSel.si === 0);
    return html`<div class="dk-bar1"><${LordBtn} fi=${fi} b=${b} selected=${sel} />${pts ? html`<button class="sm gold" data-btree=${b.uid}>${t("lm_pt", { n: pts })}</button>` : null}<${BuySlot} k="mob" fi=${fi} /><${BuySlot} k="item" fi=${fi} /></div>`;
  }

  const FloorHead = ({ fi }) => html`<${FloorBar} fi=${fi} />`;
  // 整个左栏
  function FloorPane({ fi }) {
    const ready = ui.pick && !ui.slotSel ? ui.pick.kind : "";
    return html`<div class="dk dk-floor idle" data-ready=${ready} data-floor=${fi}><${FloorHead} fi=${fi} /></div>`;
  }
