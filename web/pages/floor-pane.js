  // ---------- 桌面左栏：本层布置（#139 第 4 步） ----------
  // 原来每次局面变了整块 innerHTML 重写（左栏每秒换 1.7 次），现在交给 Preact 只改变了的地方。
  // 画出来的 DOM 和 hereHtml("floor") 逐个一致（kit-check 比）。点、拖照旧由 #floorpane 上的委托处理，靠 data-* 认。

  // 换装按钮（老的 dressButton()）
  const DressBtn = ({ kind, o }) => o && defaultLook(kind, o) ? html`<button class="dress-open" data-dress=${`${kind}:${o.uid}`}>${t("dress_open")}</button>` : null;

  // 层名一行：层号、本层状态、战力、换装、本层冒险者数
  function FloorTitle({ fi }) {
    const st = S(), fl = st.floors[fi], [cls, why] = floorWhy(fl);
    const vs = st.visitors.filter(v => !v.done && v.fi === fi && v.progress >= 0).length;
    const [sk, so] = floorSubject(fl.boss && G.findBoss(fl.boss));
    return html`<div class="dk-title"><b>${t("floor", { n: fl.depth })}</b><span class=${cls}>${why}</span><span class="power"><${Sprite} k="icon.attack" size=${18} />${nf(G.floorPower(fi))}</span>${sk === "item" ? null : html`<${DressBtn} kind=${sk} o=${sk === "mob" ? G.ownMob(so) : so} />`}${vs ? html`<span class="dim">${t("fl_vis", { n: vs })}</span>` : null}</div>`;
  }
  // 本层连锁条：词条小卡还是拼字符串（连锁页换部件时一起换）
  const ChainStrip = ({ fi }) => html`<div class="ch-line" data-goto="chain" dangerouslySetInnerHTML=${{ __html: chainStripInner(fi) }}></div>`;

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

  // 层名、连锁条、布置按钮：桌面左栏和手机本层页共用
  const FloorHead = ({ fi }) => html`<${FloorTitle} fi=${fi} /><${ChainStrip} fi=${fi} /><${FloorBar} fi=${fi} />`;
  // 整个左栏（设计者 12-16：桌面最右那栏的对比和详情挪到左下，右边只放仓库等分页）
  function FloorPane({ fi }) {
    const ready = ui.pick && !ui.slotSel ? ui.pick.kind : "";
    return html`<div class="dk dk-floor idle" data-ready=${ready} data-floor=${fi}><${FloorHead} fi=${fi} /><${Raw} as="div" class="dk-bar" markup=${barHtml(fi).main} /></div>`;
  }
