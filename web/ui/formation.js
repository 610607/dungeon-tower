  // ---------- 地城页：槽区（钉住）+ 仓库格子（只这里滚）+ 对比栏 ----------
  let lastBetter = false;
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
    if (dkAuto) { dkAuto = false; if (!ui.slotSel && !ui.pick && !autoPick(fi)) ui.dkKind = "mob"; }
    return fi;
  }
  // 详情和换装按钮说的是哪一件：选中的候选 > 选中的槽 > 层主
  function floorSubject(lb) {
    const pk = ui.pick && ui.pick.kind !== "glyph" ? ui.pick : null;
    const subject = pk ? findAny(pk.kind, pk.uid) : ui.slotSel ? curOf() : lb;
    return [pk?.kind || ui.slotSel?.kind || "boss", subject];
  }
  // 开格子：有空格、或者仓库里没有闲着的，就先不让开（试玩里有人开了格没东西放）。返回 null（这格没有）、[原因] 或 [null, 价钱]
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
    const m = new Map();
    for (const gl of glyphs()) { const key = gl.id + ":" + (gl.t || 1) + ":" + (gl.lock ? 1 : 0); (m.get(key) || m.set(key, []).get(key)).push(gl); }
    return [...m.values()].sort((a, b) => (b[0].t || 1) - (a[0].t || 1) || a[0].id.localeCompare(b[0].id));
  }
  function stashCounts(fi, c) {
    const counts = c || G.shelf(fi, "item", -1, false).counts;
    return WIDE() && (G.featOpen("glyph") || glyphs().length) ? { ...counts, glyph: glyphs().length } : counts;
  }
  function hereHtml(part) {
    const st = S(), fi = floorPrep(), fl = st.floors[fi];
    const [cls, why] = floorWhy(fl), vs = st.visitors.filter(v => !v.done && v.fi === fi && v.progress >= 0).length;
    const lb = fl.boss && G.findBoss(fl.boss);
    const title = t("floor", { n: fl.depth });
    const isSel = (k, si) => ui.slotSel && ui.slotSel.kind === k && ui.slotSel.si === si;
    // 仓库：跟着选中的槽过滤，按强度排；比槽里强的标 ↑，弱的压暗（排序和标记都由核心算，G.shelf）
    const k = stashKind() === "glyph" ? "item" : stashKind(), selK = !!(ui.slotSel && ui.slotSel.kind === k);
    const showTargets = k === "hunt";
    const sh0 = G.shelf(fi, k, selK ? ui.slotSel.si : -1, !!ui.onlyBetter), counts = sh0.counts, cur = sh0.cur != null, seen = new Set();
    const sh = showTargets ? sh0 : { ...sh0, list: sh0.list.filter(e => tagOk(k, findAny(k, e.uid), seen)) };
    const tags = showTargets ? "" : kitMarkup(TagFilters, { available:seen, value:ui.tagF });
    const better = lastBetter = cur ? (ui.onlyBetter ?? false) : false;  // 默认全列，更强的标 ↑
    const grid = showTargets ? targetShelf(st.region, G.huntInfo(st.region), t, artStyle) : sh.list.length ? sh.list.map(({ uid, mark, dim, fi: pfi }) =>
      cellHtml(k, findAny(k, uid), { mark, dim, tag: pfi != null ? t("floor", { n: st.floors[pfi].depth }) : "", sel: ui.pick && ui.pick.uid === uid })
    ).join("") : `<div class="dk-none">${t("dk_none")}${st.packs.length ? `<button class="sm gold" data-td="pack">${t("cap_open", { n: st.packs.length })}</button>` : ""}${better ? `<button class="sm" data-better="1">${t("dk_all")}</button>` : ""}</div>`;
    const filt = reserveTabs(k, stashCounts(fi, counts), cur && sh.list.length, better);
    const bar = barHtml(fi);
    const flPow = G.floorPower(fi);
    const idle = !ui.pick && !ui.slotSel;
    const ready = ui.pick && !ui.slotSel ? ui.pick.kind : "";
    const [subjectKind, subject] = floorSubject(lb);
    const closet = subjectKind==="item" ? "" : dressButton(subjectKind,subjectKind==="mob" ? G.ownMob(subject) : subject);
    // 布置栏一行按钮：和 floor-pane.js 的 FloorBar 逐个一致
    const pts = lb ? G.bossTalPoints(lb) : 0, bSel = !!isSel("boss", 0);
    const lord = !lb ? `<button class="lm-btn${bSel ? " sel" : ""} none" data-slot="boss:${fi}:0" aria-pressed="${bSel}"><span class="lm-q">?</span><span class="lm-nm">${t("lm_none")}</span><span class="lm-lv">${t(st.bosses.some(o => !G.placeOf("boss", o.uid)) ? "lm_pick" : "lm_how")}</span></button>`
      : `<button class="lm-btn${bSel ? " sel" : ""}${lb.revive > 0 ? " dead" : ""}" data-slot="boss:${fi}:0" aria-pressed="${bSel}" data-drag="1"><span class="lm-pic">${sprite(artOf("boss", lb, true), 32)}</span><span class="lm-nm">${nameOf("boss", lb)}</span><span class="lm-lv">${t("lv", { n: lb.lv })} · ${t("boss_xp", { n: lb.xp || 0, need: G.bossXpNeed(lb) })}</span></button>`;
    const buy = k => { const lk = slotLock(k, fl); return lk && !lk[0] ? `<button class="sm" data-buy="${k}:${fi}">${t("slot_buy_k", { k: t("lm_row_" + k), n: nf(lk[1]) })}</button>` : ""; };
    const head = `<div class="dk-title"><b>${title}</b><span class="${cls}">${why}</span><span class="power">${sprite("icon.attack", 18)}${nf(flPow)}</span>${closet}${vs ? `<span class="dim">${t("fl_vis", { n: vs })}</span>` : ""}</div>${chainStrip(fi)}<div class="dk-bar1">${lord}${pts ? `<button class="sm gold" data-btree="${lb.uid}">${t("lm_pt", { n: pts })}</button>` : ""}${buy("mob")}${buy("item")}</div>`;
    const side = `<div class="dk-filter">${filt}</div>${tags}
      <div class="dk-grid${showTargets ? " shelf" : ""}" id="${showTargets ? "hunt-grid" : "dk-grid"}" data-list="${k}">${grid}</div>
      <div class="dk-bar">${bar.main}</div>
      ${NARROW() && ui.dkDetail && bar.card ? `<div class="dk-sheet"><div class="row-btns" style="justify-content:flex-end;margin-bottom:6px"><button class="sm" data-do="detail">✕</button></div>${bar.card}</div>` : ""}`;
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
    // 写和层上“战力”同一个数的增减，不写百分比（Opus 试玩：宝箱写强度 +277%，换上战力只 +3）
    const d = G.compare(k, a.uid, b.uid), pw = part("d_pw", d.pw, nf);
    if (k === "mob") return pw + part("d_hp", d.hp, nf) + part("d_atk", d.atk, nf) + part("d_aspd", rt(d.aspd), x => x, true);
    if (k === "boss") return part("d_lv", d.lv, x => x) + pw;
    return pw + part("d_affix", d.affix, x => x);
  }
  function statLine(k, o) { return k === "item" ? itemText(o) : k === "mob" ? mobText(o).stat : bossText(o).stat; }
  function pairLine(k, o, fi) {
    if (k === "boss") return `<div class="bar-l">${bossText(o).skill}</div>`;
    return `<div class="bar-l">${sockInline(o) || t("cmp_affix", { n: (o.lines || []).length })}</div>`;
  }
  const nmLv = (k, o) => `<b class="rar${rarOf(k, o)}">${nameOf(k, o)}</b> ${k === "boss" ? t("lv", { n: o.lv }) : ilvl(o)}`;
  // 详情卡（设计者 12-14：点开道具详情不清楚）：头像 + 大号名字 + 战力，下面分“效果 / 属性 / 技能 / 符文孔”几块，按钮在最下
  function readCard(kind, o) {
    const placed = G.placeOf(kind, o.uid), st = S(), rar = rarOf(kind, o);
    const sec = (h, body, cls) => body ? `<div class="dc-sec ${cls || ""}"><h4>${h}</h4>${body}</div>` : "";
    const sockSec = x => { const nS = G.socketsOf(x); return sec(nS ? t("dc_sock", { n: G.usedSockets(x), m: nS }) : t("dc_affix"), gearAffixHtml(x, placed, st, true), "dc-sock"); };
    let h = `<div class="insp-box dcard"><div class="dc-head">${icon(portraitOf(kind, o))}<div class="dc-id"><b class="dc-name rar${rar}">${nameOf(kind, o)}</b><div class="dc-meta">${kind === "boss" ? "" : `<span class="dc-chip rar${rar}">${LOC.rar[rar]}</span>`}<span class="dc-chip">${kind === "boss" ? t("lv", { n: o.lv }) : ilvl(o)}</span><span class="where ${placed ? "on" : ""}">${placed ? t("where_on", { n: st.floors[placed.fi].depth }) : t("where_bag")}</span></div></div><div class="dc-pw"><small>${t("dc_power")}</small><b>${nf(Math.round(power(kind, o)))}</b></div></div>`;
    if (kind === "item") h += sec(t("dc_fx"), `<div class="tx">${itemText(o)}</div>`) + sockSec(o);
    else if (kind === "mob") { const tx = mobText(o); h += sec(t("dc_stat"), `<div class="tx">${tx.stat}</div>`) + sec(t("dc_skill"), `<div class="tx">${tx.skill}</div>`) + sockSec(o); }
    else { const tx = bossText(o); h += sec(t("dc_stat"), `<div class="tx">${tx.stat}</div>`) + sec(t("dc_skill"), `<div class="tx">${tx.skill}</div>${tx.pas ? `<div class="tx">${tx.pas}</div>` : ""}`); }
    return h + `<div class="acts">${kind === "item" ? "" : dressButton(kind,kind==="mob" ? G.ownMob(o) : o)}${kind === "boss" ? "" : `<button class="sm" data-do="forge" data-u="${kind}:${o.uid}">${t("wk_open_store")}</button>`}</div></div>`;
  }
  // 选中后显示对比与操作，空闲时显示本层成长。
  const treeBtn = b => { const n = G.bossTalPoints(b); return `<button class="${n ? "gold " : ""}main" data-btree="${b.uid}">${t("btal_open", { n })}</button>`; };
  // 中等宽度（761–980）也按手机的方式出对比栏和详情抽屉：右侧窄栏放不下两张卡（12-18 自查）
  const NARROW = () => !WIDE();
  // 对比逐条标升降（#269）：两张卡的词条行按“去掉数字后的字”配对。
  // 现役有、选中没有的标红（换下后没了）；选中有、现役没有的标绿；配上了的比第一个数，大了 ▲ 小了 ▼。
  function markPair(markup) {
    const tpl = document.createElement("template"); tpl.innerHTML = markup;
    const cols = tpl.content.querySelectorAll(".dp-col"); if (cols.length !== 2) return markup;
    const read = ln => { const c = ln.cloneNode(true); c.querySelectorAll(".ln-n, .tb, small").forEach(x => x.remove()); const s = c.textContent.replace(/\s+/g, ""); const m = s.match(/\d+(\.\d+)?/); return { key: s.replace(/[+-]?\d+(\.\d+)?[kKMB]?/g, "#"), n: m ? +m[0] : null }; };
    const [a, b] = [...cols].map(c => [...c.querySelectorAll(".ln")].map(ln => ({ ln, ...read(ln) })));
    const mark = (ln, cls, txt) => { ln.classList.add(cls); const n = ln.querySelector(".ln-n"); if (n && txt) n.insertAdjacentHTML("beforeend", `<i class="ln-d">${txt}</i>`); };
    const used = new Set();
    let lose = 0;
    for (const x of a) { const y = b.find(y => !used.has(y) && y.key === x.key); if (!y) { mark(x.ln, "ln-lose"); lose++; continue; } used.add(y); if (y.n != null && x.n != null && y.n !== x.n) mark(y.ln, y.n > x.n ? "ln-up" : "ln-dn", y.n > x.n ? "▲" : "▼"); }
    for (const y of b) if (!used.has(y)) mark(y.ln, "ln-gain");
    const h = cols[0].querySelector(".dc-sock h4");
    if (h && lose) h.insertAdjacentHTML("beforeend", `<span class="cmp-tag">${t("cmp_lose", { n: lose })}</span>`);
    return tpl.innerHTML;
  }
  function barHtml(fi) {
    // 桌面左下仓库里点了符文：右边放符文卡（合成、分解、去镶嵌）
    if (ui.pick && ui.pick.kind === "glyph") { const gl = findGlyph(ui.pick.uid); if (gl) return { main: `<div class="dk-card">${glyphCard(gl)}</div>`, card: "" }; ui.pick = null; }
    const sk = ui.slotSel, occ = curOf(), pk = ui.pick && findAny(ui.pick.kind, ui.pick.uid);
    const cand = pk && (!sk || ui.pick.kind === sk.kind) ? pk : null, k = sk ? sk.kind : ui.pick ? ui.pick.kind : null;
    // 没选格位时：桌面右栏放层主的详情卡，手机留一行提示（“接下来”搬去目标页了）
    // 桌面没选格位时放层主的卡，“专精”放在最底下一整条（设计者 12-15：卡里孤零零一个小按钮）
    // 什么都没选时只留一行提示，不放详情（设计者 12-16：取消选择以后详情还在）
    if (!sk && !pk) return { main: `<div class="bar-tip">${t(NARROW() ? "dk_idle_tip" : quickOff ? "dk_idle_tip_drag" : "dk_idle_tip_wide")}</div>` };
    const btn = (act, lab, cls, dis) => `<button class="${cls || ""}" data-do="${act}" ${dis ? "disabled" : ""}>${lab}</button>`;
    let lines = "", main = "";
    if (cand && occ) lines = `<div class="bar-l">${nmLv(k, occ)} → ${nmLv(k, cand)}</div><div class="bar-l">${diffLine(k, occ, cand)}</div>` + pairLine(k, cand, fi);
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
    const lead = !NARROW() && show ? main + backBtn : "";
    const nS = show && k !== "boss" ? G.socketsOf(show) : 0;
    const sub = show && NARROW() ? btn("detail", nS ? t("dk_sock", { n: G.usedSockets(show), m: nS }) : t("dk_detail"), "sub" + (nS && G.usedSockets(show) < nS && glyphs().length ? " gold" : "")) : "";
    // 手机：底部详情层用简卡。桌面：现役和选中并排（方案甲），选中那张用仓库的整卡（镶嵌、锁定、分解都在上面）
    const card = !show ? "" : NARROW() ? readCard(k, show)
      : cand && occ ? markPair(`<div class="dk-pair"><div class="dp-col"><div class="cur-h">${t("cmp_cur")}</div>${readCard(k, occ)}</div><div class="dp-col"><div class="cur-h">${t("cmp_sel")}</div>${wkCard(k, show, lead)}</div></div>`)
      : wkCard(k, show, lead);
    const mini = !NARROW() && cand && occ ? `<div class="pair-mini"><div class="pm cur">${icon(artOf(k, occ))}<div><b class="rar${rarOf(k, occ)}">${nameOf(k, occ)}</b><small data-l="${t("cmp_cur")}">${k === "boss" ? t("lv", { n: occ.lv }) : ilvl(occ)}</small></div></div><div class="pm">${icon(artOf(k, cand))}<div><b class="rar${rarOf(k, cand)}">${nameOf(k, cand)}</b><small>${k === "boss" ? t("lv", { n: cand.lv }) : ilvl(cand)}</small></div></div></div>` : "";
    const acts = lead ? "" : `<div class="bar-acts">${main}${sub}${backBtn}</div>`;
    const dragH = ui.dragOver && sk ? `<div class="drag-h">${t(occ ? "drag_swap" : "drag_put", { n: S().floors[sk.fi].depth, s: sk.si + 1, name: occ ? nameOf(k, occ) : "" })}</div>` : "";
    return { main: `${dragH}${mini}<div class="bar-txt">${lines}</div>${NARROW() ? "" : `<div class="dk-card">${card}</div>`}${acts}`, card };
  }
