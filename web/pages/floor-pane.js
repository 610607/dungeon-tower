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

  // 一排槽：放了东西的格子、空格、开格子、没有的位置
  function SlotRow({ k, fi }) {
    const fl = S().floors[fi], arr = k === "item" ? fl.items : fl.mobs;
    const sel = si => !!(ui.slotSel && ui.slotSel.kind === k && ui.slotSel.si === si);
    return Array.from({ length: 4 }, (_, si) => {
      if (si < arr.length) {
        const o = arr[si] && findAny(k, arr[si]), key = `${k}:${fi}:${si}`;
        if (!o) return html`<button class=${`cell empty${sel(si) ? " sel" : ""}`} data-slot=${key}><span class="c-ph">${t("tab_" + k)}</span></button>`;
        return html`<${Cell} kind=${k} o=${o} slot=${key} sel=${sel(si)} tag=${o.revive > 0 ? reviveTime(o.revive) : ""} sock />`;
      }
      if (si > arr.length) return html`<span class="cell void"></span>`;
      const lk = slotLock(k, fl);
      if (!lk) return html`<span class="cell void"></span>`;
      if (lk[0]) return html`<span class="cell locked off"><span class="c-ph">${t(lk[0])}</span></span>`;
      return html`<button class="cell locked" data-buy=${`${k}:${fi}`}><span class="c-ph">${t("slot_buy")}<br />${nf(lk[1])}</span></button>`;
    });
  }

  // 层主座（老的 royalSeat()）
  function RoyalSeat({ fi, b, selected }) {
    const at = { "data-slot": `boss:${fi}:0`, "aria-pressed": String(selected) }, cls = "cell lm" + (selected ? " sel" : "");
    if (!b) {
      const spare = S().bosses.some(o => !G.placeOf("boss", o.uid));
      return html`<button class=${cls + " none"} ...${at}><span class="lm-q">?</span><span class="lm-nm">${t("lm_none")}</span><span class="lm-lv">${t(spare ? "lm_pick" : "lm_how")}</span></button>`;
    }
    const points = G.bossTalPoints(b), xp = b.xp || 0, need = G.bossXpNeed(b);
    return html`<button class=${`${cls} r3${b.revive > 0 ? " dead" : ""}`} ...${at} data-drag="1">
      <span class="lm-pic"><${Sprite} k=${artOf("boss", b, true)} size=${PHONE() ? 96 : 144} /></span>
      ${b.revive > 0 ? html`<span class="lm-rev">${reviveTime(b.revive)}</span>` : null}
      <span class="lm-nm">${nameOf("boss", b)}</span>
      <span class="lm-lv">${t("lv", { n: b.lv })} · ${t("boss_xp", { n: xp, need })}</span>
      <${Meter} value=${xp} max=${need} />${points ? html`<span class="lm-pt" data-btree=${b.uid}>${t("lm_pt", { n: points })}</span>` : null}
    </button>`;
  }
  // 层主两边站着的部下、道具小人（老的 entourage()）
  function Flank({ kind, fi }) {
    const fl = S().floors[fi], slots = kind === "item" ? fl.items : fl.mobs;
    const actors = slots.map((uid, si) => {
      const unit = uid && findAny(kind, uid); if (!unit) return null;
      const active = ui.slotSel?.fi === fi && ui.slotSel.kind === kind && ui.slotSel.si === si;
      return html`<button class=${`stand${unit.revive > 0 ? " fallen" : ""}`} data-stand=${`${kind}:${fi}:${si}`} aria-label=${nameOf(kind, unit)} aria-pressed=${String(active)}><${Sprite} k=${artOf(kind, unit, true)} size=${48} /></button>`;
    }).filter(Boolean);
    return actors.length ? html`<div class=${`flank ${kind}`}>${actors}</div>` : null;
  }
  // 大厅：层主座加两边（老的 throne()）
  const Hall = ({ fi, b, selected }) => html`<div class="hall-stage"><${RoyalSeat} fi=${fi} b=${b} selected=${selected} /><${Flank} kind="mob" fi=${fi} /><${Flank} kind="item" fi=${fi} /></div>`;

  // 层名、连锁条、槽和大厅：桌面左栏和手机本层页共用
  function FloorHead({ fi }) {
    const fl = S().floors[fi], lb = fl.boss && G.findBoss(fl.boss);
    const bossSel = !!(ui.slotSel && ui.slotSel.kind === "boss" && ui.slotSel.si === 0);
    return html`<${FloorTitle} fi=${fi} /><${ChainStrip} fi=${fi} />
      <div class="dk-slots lmv"><div class="dk-col"><b class="dk-ch">${t("lm_row_mob")}</b><${SlotRow} k="mob" fi=${fi} /></div><${Hall} fi=${fi} b=${lb} selected=${bossSel} /><div class="dk-col"><b class="dk-ch">${t("lm_row_item")}</b><${SlotRow} k="item" fi=${fi} /></div></div>`;
  }
  // 整个左栏
  function FloorPane({ fi }) {
    const ready = ui.pick && !ui.slotSel ? ui.pick.kind : "";
    return html`<div class="dk dk-floor idle" data-ready=${ready} data-floor=${fi}><${FloorHead} fi=${fi} /></div>`;
  }
