  // ---------- 地城页：槽区（钉住）+ 仓库格子（只这里滚）+ 对比栏 ----------
  const slotOcc = (k, fi, si) => { const fl = S().floors[fi]; return !fl ? null : k === "boss" ? fl.boss : (k === "item" ? fl.items : fl.mobs)[si]; };
  function curOf() { return ui.slotSel ? findAny(ui.slotSel.kind, slotOcc(ui.slotSel.kind, ui.slotSel.fi, ui.slotSel.si)) : null; }
  function firstEmpty(kind, fi) {
    const fl = S().floors[fi]; if (!fl) return null;
    if (kind === "boss") return fl.boss ? null : { fi, si: 0 };
    const si = (kind === "item" ? fl.items : fl.mobs).indexOf(null);
    return si < 0 ? null : { fi, si };
  }
  // 进地城页或换层时：找第一个有更强替换的槽，选好槽和那件，右栏直接出对比（核心算，G.autoPick）
  function autoPick(fi) {
    const r = G.autoPick(fi); if (!r) return false;
    ui.slotSel = { kind: r.kind, fi, si: r.si }; ui.dkKind = r.kind; ui.pick = { kind: r.kind, uid: r.uid, auto: fi };
    return true;
  }
  // 画本层之前先把选中状态理顺（换了层、那件没了、自动选一件），左栏组件和地城页共用
  function floorPrep() {
    const st = S(), fi = Math.min(ui.activeFi, st.floors.length - 1);
    if (ui.slotSel && (ui.slotSel.fi !== fi || ui.slotSel.fi >= st.floors.length)) ui.slotSel = null;
    if (ui.pick && (ui.pick.kind !== ui.dkKind || !(ui.pick.kind === "glyph" ? findGlyph(ui.pick.uid) : findAny(ui.pick.kind, ui.pick.uid)) || G.placeOf(ui.pick.kind, ui.pick.uid)?.fi === fi)) ui.pick = null;
    if (ui.pick && ui.pick.auto != null && ui.pick.auto !== fi) ui.pick = null;  // 自动选的那件只管它那一层
    if (dkAuto && ui.tab==="here") { dkAuto = false; if (ui.dkKind !== "hunt" && !ui.slotSel && !ui.pick && !autoPick(fi)) ui.dkKind = "mob"; }
    return fi;
  }
  function slotLock(k, fl) {
    const c = k === "item" ? G.itemSlotCost(fl) : G.mobSlotCost(fl);
    if (c == null) return null;
    const troopShort = B.mob_roster && fl.mobs.some(u => { const m = u && G.findMob(u); return m && !m.body && fl.mobs.filter(x => { const b = x && G.findMob(x); return b && G.ownMob(b) === m; }).length < G.troopSize(m); });
    const arr = k === "item" ? fl.items : fl.mobs, spare = S()[kindOf[k]].some(o => !G.placeOf(k, o.uid)) || (k === "mob" && troopShort);
    return [arr.some(u => !u) ? "slot_fill_first" : !spare ? "slot_no_spare" : null, c];
  }
  // 仓库分类：符文只在桌面左下的仓库里有（手机符文还在合成页的仓库）
  const stashKind = () => ui.dkKind === "glyph" && !WIDE() ? "item" : ui.dkKind;
  function glyphGroups() {
    return glyphs().slice().sort((a,b) => b.t-a.t || a.id.localeCompare(b.id) || a.uid-b.uid).map(g => [g]);
  }
  function stashCounts(fi, c) {
    const counts = c || G.shelf(fi, "item", -1, false).counts;
    return WIDE() && (G.featOpen("glyph") || glyphs().length) ? { ...counts, glyph: glyphs().length } : counts;
  }
  function hereHtml(part) {
    const st = S(), fi = floorPrep(), fl = st.floors[fi];
    const lb = fl.boss && G.findBoss(fl.boss);
    const isSel = (k, si) => ui.slotSel && ui.slotSel.kind === k && ui.slotSel.si === si;
    // 仓库：跟着选中的槽过滤，显示本类所有候选，实际差异在详情里比较
    const k = stashKind() === "glyph" ? "item" : stashKind(), selK = !!(ui.slotSel && ui.slotSel.kind === k);
    const showTargets = k === "hunt";
    const sh0 = G.shelf(fi, k, selK ? ui.slotSel.si : -1, false), counts = sh0.counts, seen = new Set();
    const sh = showTargets ? sh0 : { ...sh0, list: sh0.list.filter(e => tagOk(k, findAny(k, e.uid), seen)) };
    const tags = showTargets ? "" : kitMarkup(TagFilters, { available:seen, value:ui.tagF });
    const grid = showTargets ? "<section>"+targetShelf(st.region, G.huntInfo(st.region), t, artStyle, NARROW() ? "<div>"+huntRates()+"</div>" : "")+"<div>"+sourceGuide(st.region,G.huntInfo(st.region))+"</div></section>" : sh.list.length ? sh.list.map(({ uid, mark, dim, fi: pfi }) =>
      cellHtml(k, findAny(k, uid), { mark:mark==="new"?mark:"", sock:true, dim:false, tag: pfi != null ? t("floor", { n: st.floors[pfi].depth }) : "", sel: ui.pick?.uid === uid })
    ).join("") : `<div class="dk-none">${t("dk_none")}${st.packs.length ? `<button class="sm gold" data-td="pack">${t("cap_open", { n: st.packs.length })}</button>` : ""}</div>`;
    const filt = reserveTabs(k, stashCounts(fi, counts));
    // 仅供旧版 DOM 对照测试序列化。
    const view=formationView(fi);
    const bar={main:kitMarkup(()=>view.main,{}),card:view.card&&kitMarkup(()=>view.card,{})};

    const idle = !ui.pick && !ui.slotSel;
    const ready = ui.pick && !ui.slotSel ? ui.pick.kind : "";
    // 布置栏一行按钮：和 floor-pane.js 的 FloorBar 逐个一致
    const pts = lb ? G.bossTalPoints(lb) : 0, bSel = !!isSel("boss", 0);
    const lord = !lb ? `<button class="lm-btn${bSel ? " sel" : ""} none" data-slot="boss:${fi}:0" aria-pressed="${bSel}"><span class="lm-q">?</span><span class="lm-nm">${t("lm_none")}</span><span class="lm-lv">${t(st.bosses.some(o => !G.placeOf("boss", o.uid)) ? "lm_pick" : "lm_how")}</span></button>`
      : `<button class="lm-btn${bSel ? " sel" : ""}${lb.revive > 0 ? " dead" : ""}" data-slot="boss:${fi}:0" aria-pressed="${bSel}" data-drag="1"><span class="lm-pic">${sprite(artOf("boss", lb, true), 32)}</span><span class="lm-nm">${nameOf("boss", lb)}</span><span class="lm-lv">${t("lv", { n: lb.lv })} · ${t("boss_xp", { n: lb.xp || 0, need: G.bossXpNeed(lb) })}</span></button>`;
    const buy = k => { const lk = slotLock(k, fl); return lk && !lk[0] ? `<button class="sm" data-buy="${k}:${fi}">${t("slot_buy_k", { k: t("lm_row_" + k), n: nf(lk[1]) })}</button>` : ""; };
    const head = `<div class="dk-bar1">${lord}${pts ? `<button class="sm gold" data-btree="${lb.uid}">${t("lm_pt", { n: pts })}</button>` : ""}${buy("mob")}${buy("item")}</div>`;
    const side = `<div class="dk-filter">${filt}</div>${tags}
      <div class="dk-grid${showTargets ? " shelf" : ""}" id="${showTargets ? "hunt-grid" : "dk-grid"}"${showTargets ? "" : ' data-shelf="reserve"'} data-list="${k}">${grid}</div>
      <div class="dk-bar">${bar.main}</div>
      ${NARROW() && ui.dkDetail && bar.card ? `<div class="dk-sheet">${bar.card}</div>` : ""}`;
    // 桌面两栏：本层布置（层主、部下、道具）常驻左栏，这一页只剩仓库和详情
    if (part === "floor") return `<div class="dk dk-floor idle" data-ready="${ready}" data-floor="${fi}">${head}</div>`;
    if (part === "side") return `<div class="dk dk-side${idle ? " idle" : ""}" data-ready="${ready}" data-floor="${fi}"><div class="dk-bar">${bar.main}</div></div>`;
    return `<div class="dk compact${idle ? " idle" : ""}" data-ready="${ready}" data-floor="${fi}">
      ${head}
      ${side}
    </div>`;
  }
  const sgn = (v, f) => (v > 0 ? "+" : v < 0 ? "−" : "±") + f(Math.abs(v));
  // 对比栏的差值由核心算（G.compare），这里只排版
  function diffLine(k, a, b) {
    const part = (lab, v, f, inv) => `<span class="${(inv ? -v : v) > 0 ? "up" : (inv ? -v : v) < 0 ? "dn" : ""}">${t(lab, { v: sgn(v, f) })}</span>`;
    const d = G.compare(k, a.uid, b.uid);
    if (k === "mob") return part("d_hp", d.hp, nf) + part("d_atk", d.atk, nf) + part("d_aspd", rt(d.aspd), x => x, true);
    if (k === "boss") return part("d_lv", d.lv, x => x);
    return part("d_affix", d.affix, x => x);
  }
  function statLine(k, o) { return k === "item" ? itemText(o) : k === "mob" ? mobText(o).stat : bossText(o).stat; }
  function pairLine(k, o, fi) {
    if (k === "boss") return `<div class="bar-l">${bossText(o).skill}</div>`;
    return `<div class="bar-l">${sockInline(o) || t("cmp_affix", { n: (o.lines || []).length })}</div>`;
  }
  const nmLv = (k, o) => `<b class="rar${rarOf(k, o)}">${nameOf(k, o)}</b> ${k === "boss" ? t("lv", { n: o.lv }) : ilvl(o)}`;
  function readCard(kind,o,comparison,lead="") {
    return wkCard(kind,o,lead,NARROW()?"sheet":"compare",comparison);
  }
  // 选中后显示对比与操作，空闲时显示本层成长。
  const treeBtn = b => { const n = G.bossTalPoints(b); return `<button class="${n ? "gold " : ""}main" data-btree="${b.uid}">${t("btal_open", { n })}</button>`; };
  // 中等宽度（761–980）也按手机的方式出对比栏和详情抽屉：右侧窄栏放不下两张卡（12-18 自查）
  const NARROW = () => !WIDE();
  // 使用槽位的真实效果 ID 配对，同名行按次消费。不同维度同时变化时不判优劣。
  function compareLines(a,b) {
    const rows=o=>(o.lines||[]).map(line=>LPOS.map((k,p)=>slotEff(line[k]||{},p)));
    const old=rows(a),next=rows(b),used=new Set(),prev=[],after=[];
    old.forEach((row,i)=>{
      const j=next.findIndex((r,j)=>!used.has(j) && r.every((eff,p)=>eff.id===row[p].id));
      if(j<0) { prev[i]="−"; return; }
      used.add(j);
      const changes=next[j].map((eff,p)=>Math.sign(eff.v-row[p].v)).filter(Boolean);
      if(changes.length && changes.every(n=>n===changes[0])) after[j]=changes[0]>0?"▲":"▼";
    });
    next.forEach((_,j)=>{if(!used.has(j)) after[j]="+";});
    return [prev,after];
  }
  function comparisonCards(k,occ,cand,lead) {
    const [a,b]=compareLines(occ,cand);
    return html`<div class="dk-pair"><div class="dp-col">${readCard(k,occ,{marks:a,label:t("cmp_cur")})}</div>
      <div class="dp-col">${wkCard(k,cand,lead,"edit",{marks:b,label:t("cmp_sel"),before:occ})}</div></div>`;
  }
  function formationView(fi) {
    // 桌面左下仓库里点了符文：右边放符文卡（合成、分解、去镶嵌）
    if (ui.pick && ui.pick.kind === "glyph") { const gl = findGlyph(ui.pick.uid); if (gl) return { main: html`<div class="dk-card">${glyphCard(gl)}</div>`, card: "" }; ui.pick = null; }
    const sk = ui.slotSel, occ = curOf(), pk = ui.pick && findAny(ui.pick.kind, ui.pick.uid);
    const cand = pk && (!sk || ui.pick.kind === sk.kind) ? pk : null, k = sk ? sk.kind : ui.pick ? ui.pick.kind : null;
    // 没选格位时：桌面右栏放层主的详情卡，手机留一行提示（“接下来”搬去目标页了）
    // 桌面没选格位时放层主的卡，“专精”放在最底下一整条（设计者 12-15：卡里孤零零一个小按钮）
    // 什么都没选时只留一行提示，不放详情（设计者 12-16：取消选择以后详情还在）
    if (!sk && !pk) return { main: h(Raw,{as:"div",markup:`${NARROW() ? "" : battleLog(fi)}<div class="bar-tip">${t(NARROW() ? "dk_idle_tip" : quickOff ? "dk_idle_tip_drag" : "dk_idle_tip_wide")}</div>`}) };
    const btn = (act, lab, cls, dis) => `<button class="${cls || ""}" data-do="${act}" ${dis ? "disabled" : ""}>${lab}</button>`;
    let lines = "", main = "";
    if (cand && occ) {
      if (NARROW()) lines = `<div class="bar-l">${nmLv(k, occ)} → ${nmLv(k, cand)}</div>`;
      if(NARROW() || k!=="mob") lines += `<div class="bar-l">${diffLine(k, occ, cand)}</div>`;
      if (NARROW()) lines += pairLine(k, cand, fi);
    }
    // 桌面右栏下面的卡已经写了这一件的属性，这里不再写一遍（#645）；手机没有卡，照写
    else if (cand) lines = NARROW() ? `<div class="bar-l">${nmLv(k, cand)}</div><div class="bar-l wrap">${statLine(k, cand)}</div>` + pairLine(k, cand, fi) : "";
    else if (occ) lines = NARROW() ? `<div class="bar-l">${nmLv(k, occ)}</div><div class="bar-l wrap">${statLine(k, occ)}</div>` + pairLine(k, occ, fi) : "";
    else lines = `<div class="bar-tip">${t("dk_empty")}</div>`;
    // 预览：装备后本层新增、失效的反应（#50 P1）
    if (cand) lines += chainPreview(fi, k, cand, sk && occ ? occ : null);
    { const from = cand && G.placeOf(k, cand.uid); if (from && from.fi !== fi) lines += `<div class="bar-l warn">${t("dk_move_warn", { n: S().floors[from.fi].depth })}</div>`; }
    if (sk && cand) main = btn("put", t(G.placeOf(k, cand.uid) ? "dk_move" : "dk_put"), "gold main");
    else if (sk && occ && k === "boss") main = treeBtn(occ);
    else if (sk && occ) main = btn("off", t("dk_off"), "main");
    else if (sk) main = btn("put", t("dk_pick_card"), "main", true);
    else main = firstEmpty(k, fi) ? btn("put", t(G.placeOf(k, cand.uid) ? "dk_move" : "dk_put"), "gold main") : btn("put", t("dk_pick_slot"), "main", true);
    const show = cand || occ;
    // 桌面有卡时，主按钮和“返回”进卡底那一排，不另起一条（设计者 12-18）
    const backBtn = wkBack ? `<button class="sub" data-wkback="1">${t("wk_back")}</button>` : "";
    const lead = (!NARROW() || ui.dkDetail) && show ? main + backBtn : "";
    const nS = show && k !== "boss" ? G.socketsOf(show) : 0;
    const sub = show && NARROW() ? btn("detail", ui.dkDetail ? t("card_less") : t("dk_detail") + (nS ? kitMarkup(SockPips,{o:show}) : ""), "sub") : "";
    // 手机将差值附在候选上，桌面两张牌并排。
    const card = !show ? "" : NARROW() ? ui.dkDetail && readCard(k, show,cand&&occ?{before:occ,marks:compareLines(occ,cand)[1],label:nameOf(k,occ)+" →"}:null,lead)
      : cand && occ ? comparisonCards(k,occ,show,lead)
      : wkCard(k, show, lead);
    const dragH = ui.dragOver && sk ? t(occ ? "drag_swap" : "drag_put", { n:S().floors[sk.fi].depth, s:sk.si+1, name:occ?nameOf(k,occ):"" }) : "";
    const mainView=html`
      ${dragH && html`<div class="drag-h">${dragH}</div>`}
      ${lines && h(Raw,{as:"div",class:"bar-txt",markup:lines})}
      ${!NARROW() && html`<div class="dk-card">${card}</div>`}
      ${!lead && h(Raw,{as:"div",class:"bar-acts",markup:main+sub+backBtn})}`;
    return {main:mainView,card};

  }
