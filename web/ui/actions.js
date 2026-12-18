  // ---------- 选中与交互 ----------
  function setSel(s) {
    ui.sel = s; dirty = true;
    if (s) G.markSeen(s.uid);
  }
  $("hint").addEventListener("click", e => { if (e.target.closest("[data-cancel]")) setSel(null); });
  function place(kind, uid, fi, si) {
    const from = G.placeOf(kind, uid);
    if (from && from.fi === fi && from.si === si) return;
    const r = G.install(kind, uid, fi, si);
    if (!r.ok) { toast(t("slot_full")); return; }
    if (r.swapped && from) toast(t("positions_swapped", { a: nameOf(kind, findAny(kind, uid)), b: nameOf(kind, findAny(kind, r.swapped)) }));
    else if (r.swapped) toast(t("swapped2", { a: nameOf(kind, findAny(kind, uid)), b: nameOf(kind, findAny(kind, r.swapped)) }));
    else toast(t("put_done", { name: nameOf(kind, findAny(kind, uid)) }));
    G.markSeen(uid); save(); dirty = true;
  }
  function doTodo(k) {
    if (k === "raid") { const b = document.createElement("button"); b.dataset.raid = "1"; act(b); }
    else if (k === "pack") { if (S().packs.length) openPack(S().packs.length > 1); }
    else if (k === "rune") { ui.tab = "rune"; dirty = true; saveUi(); }
    else if (k.startsWith("region:")) { const id = k.slice(7); if (G.setRegion(id).ok) { toast(t("region_now", { name: regionName(id) })); save(); dirty = true; } }
    renderHUD();
  }
  function act(b) {
    const d = b.dataset;
    let r = { ok: true };
    if (d.dress) { const [kind,uid] = d.dress.split(":"); openWardrobe(kind, +uid); return; }
    if (d.tnode) { ui.runeSel = d.tnode; dirty = true; return; }
    if (d.btree) { openBossTree(+d.btree); return; }
    if (d.rune) {
      r = G.buyRune(d.rune);
      if (r.ok) {
        toast(t("rune_bought", { name: runeName(r.id), lv: r.lv }));
      }
    } else if (d.cube != null) {
      // 结果留在台上：先记下这一次会用掉的几件（引擎按同样的顺序取前 N 件）
      const [ck, cr] = d.cube.split(":"), eat = cubeEat(G.cubeMergeable(+cr, ck), G.cubeNeed(ck)), eaten = eat.map(o => nameOf(ck, o));
      r = G.cubeMerge(+cr, ck, eat.map(o => o.uid));
      if (r.ok) { const o = findAny(ck, r.uid); toast(t("cube_merged", { name: nameOf(ck, o), r: LOC.rar[r.rar] })); cubeLast = { kind: ck, uid: r.uid, eaten }; ui.peek = null; cubeTable = null; }
      else toast(t("cube_need", { n: G.cubeNeed(ck), r: LOC.rar[+cr] }));
    } else if (d.cubeauto) { cubeTable = null; dirty = true; return;
    } else if (d.screset) { scrapSel = null; armKey = null; dirty = true; return;
    } else if (d.cubeall) {
      // 全部合成：只合当前这一档，合到不够数为止
      const [ck, cr] = d.cubeall.split(":"), made = [], need = G.cubeNeed(ck);
      let eaten = 0;
      while (G.cubeMergeable(+cr, ck).length >= need && made.length < 200) { const m = G.cubeMerge(+cr, ck); if (!m.ok) break; made.push(m); eaten += need; }
      r = { ok: made.length > 0 };
      if (r.ok) { cubeTable = null; const m = made[made.length - 1]; cubeLast = { kind: ck, uid: m.uid, eaten: [t("cb_ate_n", { n: eaten, r: LOC.rar[+cr] })] }; ui.peek = null; toast(t("merged_list", { list: made.slice(0, 4).map(x => LOC.rar[x.rar] + " " + nameOf(x.kind, findAny(x.kind, x.uid) || { id: x.id, rar: x.rar })).join("、") + (made.length > 4 ? t("and_more", { n: made.length }) : "") })); }
    } else if (d.short) { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); const du = $("wk-dust"); if (du) { du.classList.add("dust-red"); setTimeout(() => du.classList.remove("dust-red"), 300); } return; }
    else if (d.wtab) { ui.wkTab = d.wtab; ui.peek = null; armKey = null; if (ui.wkTab === "store") wkAuto = true; lastTab = null; saveUi(); dirty = true; return; }
    else if (d.ck) { cubeKind = d.ck; cubeRar = null; cubeTable = null; ui.peek = null; dirty = true; return; }
    else if (d.cr != null) { cubeRar = +d.cr; cubeTable = null; ui.peek = null; dirty = true; return; }
    else if (d.sk) { scrapKind = d.sk; scrapSel = null; ui.peek = null; armKey = null; dirty = true; return; }
    else if (d.sr != null) { scrapRar = +d.sr; scrapSel = null; ui.peek = null; armKey = null; dirty = true; return; }
    else if (d.fpop) { wkFpop = !wkFpop; dirty = true; return; }
    else if (d.wf) { if (d.wf === "unl") wkUnl = !wkUnl; else if (d.wf === "idle") wkIdle = !wkIdle; else if (d.wf === "junk") wkJunk = !wkJunk; else wkOpen = !wkOpen; wkRank = new Map(); dirty = true; return; }
    else if (d.wsort) { wkSort = d.wsort; wkRank = new Map(); dirty = true; return; }
    else if (d.goslot) {
      // 仓库卡“去 Bn”：跳到层主页选中它的槽，层主页给“回仓库”
      const [k, fi, si] = d.goslot.split(":"); ui.slotSel = { kind: k, fi: +fi, si: +si }; setFloor(+fi); ui.tab = "here"; ui.dkKind = k; ui.pick = null; ui.dkDetail = PHONE(); dkAuto = false; wkBack = true; lastTab = null; saveUi(); dirty = true; return;
    }
    else if (d.wkback) { wkBack = false; ui.tab = "bag"; ui.wkTab = "store"; lastTab = null; saveUi(); dirty = true; return; }
    else if (d.peekx) { ui.peek = null; dirty = true; return; }
    else if (d.ascrap != null) { const x = +d.ascrap; r = x < 0 ? G.setAutoScrap(false) : G.setAutoScrap(true, x); }
    else if (d.equip) {
      const [k, u, fi, si] = d.equip.split(":"), o = findAny(k, +u);
      if (!o || G.placeOf(k, +u)) return;
      place(k, +u, +fi, +si); ui.tab = "here"; setFloor(+fi); ui.dkKind = k; dkAuto = false; ui.dkDetail = false; ui.pick = null; ui.onlyBetter = null;
      ui.slotSel = { kind: k, fi: +fi, si: +si }; lastTab = null; saveUi(); dirty = true; return;
    }
    else if (d.unl) wkUnl = !wkUnl;
    else if (d.merge) r = G.merge(+d.merge);
    else if (d.mmerge) r = G.mergeMob(+d.mmerge);
    else if (d.feed) r = G.feedBoss(+d.feed);
    else if (d.lock) r = G.lockItem(+d.lock);
    else if (d.junk) r = G.junkItem(+d.junk);
    else if ((d.scrap || d.scrapm) && needSure(d.scrap ? "item" : "mob", +(d.scrap || d.scrapm)) && !armed("s:" + (d.scrap || d.scrapm))) { arm("s:" + (d.scrap || d.scrapm)); return; }
    else if (d.scrap) { r = G.scrap(+d.scrap); if (r.ok) { toast(t("scrap_got", { d: r.dust, m: nf(r.magic) })); setSel(null); } }
    else if (d.scrapm) { r = G.scrapMob(+d.scrapm); if (r.ok) { toast(t("scrap_got", { d: r.dust, m: nf(r.magic) })); setSel(null); } }
    else if (d.lvb) r = G.levelBoss(+d.lvb);
    else if (d.recruit) { r = G.recruit(+d.recruit); if (r.ok && r.kind !== "soul") ui.teamSel = { kind: r.kind, uid: r.uid, id: (r.kind === "boss" ? G.findBoss(r.uid) : G.findMob(r.uid)).id }; }
    else if (d.release) r = G.release(+d.release);
    else if (d.awk) { const b0 = G.findBoss(+d.awk), a0 = b0 && artOf("boss", b0), s0 = b0 && bossText(b0).skill; r = G.awaken(+d.awk); if (r.ok) awakenPop(b0, a0, s0); }
    else if (d.gscrap) { r = G.scrapGlyph(+d.gscrap); if (r.ok) { toast(t("gl_scrapped", { n: r.dust })); ui.sel = null; } }
    else if (d.ilvl) { r = G.raiseIlvl(+d.ilvl); if (r.ok) { toast(t("ilvl_done", { n: G.ilvlTarget() })); if (!(S().coach && S().coach.ilvl)) G.setCoach("ilvl"); } }
    else if (d.form != null) { const [u, id] = d.form.split(":"); r = G.setForm(isNaN(+u) ? u : +u, id || null); revealForm = r.ok && !RM && ui.tab === "team"; }
    else if (d.teamv) { ui.teamView = d.teamv; dirty = true; return; }
    else if (d.team) { const [k, id] = d.team.split(":"); ui.teamSel = { kind: k, id }; teamJump = true; dirty = true; return; }
    else if (d.jailtog) { jailOpen = !jailOpen; dirty = true; return; }
    else if (d.gpick) { gpick = d.gpick === "1" && !gpick; dirty = true; return; }
    else if (d.lsock) { const [gu, lu, k] = d.lsock.split(":").map(Number), gl = findGlyph(lu); r = G.socketGlyph(gu, lu, k); if (r.ok) toast(t("qs_done", { name: affixFace(gl) })); }
    else if (d.pull) { const [u, a] = d.pull.split(":").map(Number); r = G.unsocketGlyph(u, a); if (r.ok) { toast(t("gl_pulled", { name: affixFace(r.glyph) })); affSel = null; } }
    else if (d.gmerge) { r = G.mergeGlyph(+d.gmerge); if (r.ok) toast(t("gl_merged", { name: affixFace(findGlyph(+d.gmerge)), t: findGlyph(+d.gmerge).t })); }
    else if (d.off) { const [k, u] = d.off.split(":"); r = G.uninstall(k, +u); }
    else if (d.setsk) { const [i, id] = d.setsk.split(":"); r = G.setSkill(+i, id); }
    else if (d.mergeall) { r = G.mergeAll(); toast(r.ok ? t("merged_list", { list: r.made.slice(0, 4).map(m => LOC.rar[m.rar] + " " + nameOf(m.kind, { id: m.id, rar: m.rar })).join("、") + (r.made.length > 4 ? t("and_more", { n: r.made.length }) : "") }) : t("nothing_merge")); }
    else if (d.scrapall != null) {
      // 分解勾上的那些（没点过格子就是选的那一档）；勾到稀有以上要再点一次
      const key = "sa:" + scrapKind + ":" + d.scrapall, list = scrapPicked(+d.scrapall);
      if (list.some(x => rarOf(x.k, x.o) >= 2) && !armed(key)) { arm(key); return; }
      armKey = null; ui.peek = null; let dust = 0, mg = 0, n = 0;
      for (const { k, o } of list) { const q = k === "item" ? G.scrap(o.uid) : G.scrapMob(o.uid); if (q.ok) { n++; dust += q.dust || 0; mg += q.magic || 0; } }
      scrapSel = null; r = { ok: n > 0 }; toast(n ? t("scrap_got", { d: dust, m: nf(mg) }) : t("nothing_scrap")); }
    else if (d.tagf) { ui.tagF = ui.tagF === d.tagf ? null : d.tagf; lastTab = null; }
    else if (d.filter) ui.filter = d.filter;
    else if (d.bk) { ui.bagKind = d.bk; ui.filter = "all"; gpick = false; if (ui.sel && (ui.sel.kind === "glyph") !== (ui.bagKind === "glyph")) ui.sel = null; }
    else if (d.gjump) { const [k, fi, si] = d.gjump.split(":"); wkBack = true; ui.slotSel = { kind: k, fi: +fi, si: +si }; setFloor(+fi); setSel(null); ui.tab = "here"; ui.dkKind = k; ui.pick = null; ui.dkDetail = true; lastTab = null; saveUi(); dirty = true; return; }
    else if (d.slot) { const [k, fi, si] = d.slot.split(":"); ui.slotSel = { kind: k, fi: +fi, si: +si }; setFloor(+fi); setSel(null); ui.tab = "here"; ui.dkKind = k; dirty = true; return; }
    else if (d.feat) { G.setAutoFeat(d.feat, !G.autoOn(d.feat)); lastTab = null; }
    else if (d.toggle) { if (d.toggle === "open") G.setAutoOpen(!S().autoOpenOn); else G.setAutoScrap(!S().autoScrapOn); lastTab = null; }
    else if (d.scraprar != null) { G.setAutoScrap(S().autoScrapOn, +d.scraprar); lastTab = null; }
    else if (d.quicktog) { quickOff = !quickOff; saveUi(); lastTab = null; dirty = true; return; }
    else if (d.rmtog) { rmUser = !rmUser; RM = RM_SYS || rmUser; document.documentElement.classList.toggle("still",RM); saveUi(); lastTab = null; dirty = true; return; }
    else if (d.td) { doTodo(d.td); return; }
    else if (d.dk) { ui.dkKind = d.dk; ui.onlyBetter = null; if (ui.slotSel && ui.slotSel.kind !== ui.dkKind) ui.slotSel = null; ui.pick = null; ui.dkDetail = false; }
    else if (d.better) ui.onlyBetter = !lastBetter;
    else if (d.buy) { const [k, fi] = d.buy.split(":"); r = G.buySlot(+fi, k); if (!r.ok) toast(t("need_magic")); }
    else if (d.do) {
      const k = ui.slotSel ? ui.slotSel.kind : ui.pick && ui.pick.kind;
      if (d.do === "detail") { ui.dkDetail = !ui.dkDetail; dirty = true; return; }
      if (d.do === "forge" && WIDE()) { const [kk, u] = d.u.split(":"); toStash(kk, +u); return; }
      if (d.do === "forge") { const [kk, u] = d.u.split(":"); ui.tab = "bag"; ui.wkTab = "store"; ui.peek = null; ui.bagKind = "all"; affSel = null; ui.filter = "all"; setSel({ kind: kk, uid: +u }); lastTab = null; saveUi(); return; }
      if (d.do === "off") { const u = slotOcc(ui.slotSel.kind, ui.slotSel.fi, ui.slotSel.si); if (u) { r = G.uninstall(ui.slotSel.kind, u); toast(t("drop_off")); } }
      if (d.do === "put" && ui.pick) {
        const to = ui.slotSel && ui.slotSel.kind === ui.pick.kind ? ui.slotSel : firstEmpty(ui.pick.kind, ui.activeFi);
        if (to) { place(ui.pick.kind, ui.pick.uid, to.fi, to.si); ui.pick = null; }
      }
      ui.dkDetail = false;
    }
    else if (d.exp) { const raw = G.exportSave(), box = $("save-box"); if (box) box.value = raw; try { navigator.clipboard.writeText(raw).then(() => toast(t("save_copied")), () => {}); } catch (e) {} return; }
    else if (d.logexp) { const raw = JSON.stringify(G.logGet()), box = $("save-box"); if (box) box.value = raw; try { navigator.clipboard.writeText(raw).then(() => toast(t("save_copied")), () => {}); } catch (e) {} return; }
    else if (d.late) { if (lateSave && window.__import(lateSave, 0)) { toast(t("save_loaded")); lastTab = null; } else toast(t("save_bad")); return; }
    else if (d.imp) { const box = $("save-box"); if (box && box.value.trim() && window.__import(box.value.trim())) { toast(t("save_loaded")); lastTab = null; } else toast(t("save_bad")); return; }
    else if (d.reorder) { if (ui.slotSel && ui.slotSel.kind === "item") place("item", +d.reorder, ui.slotSel.fi, ui.slotSel.si); return; }
    else if (d.info && WIDE()) { const [k, u] = d.info.split(":"); toStash(k, +u); return; }
    else if (d.info) { const [k, u] = d.info.split(":"); ui.tab = "bag"; ui.wkTab = "store"; ui.peek = null; ui.bagKind = k; wkUnl = false; lastTab = null; saveUi(); setSel({ kind: k, uid: +u }); return; }
    else if (d.put) { const [k, u] = d.put.split(":"); if (ui.slotSel) place(k, +u, ui.slotSel.fi, ui.slotSel.si); return; }
    else if (d.heat) { r = G.setHeat(G.heatOf(S().region) + +d.heat); if (r.ok) toast(t("heat_set", { n: G.heatOf(S().region) + 1 })); }
    else if (d.tier != null) { r = G.setTier(+d.tier); if (r.ok) toast(t("tier_set", { name: LOC.tier_name[+d.tier], region: t("region." + S().region) })); }
    else if (d.raid) { r = G.startRaid(); if (r.ok) { raidSpeed = ui.speed; setSpeed(1); setFloor(0); flashes.push({ fi: 0, t: performance.now(), rgb: "255,90,70" }); toast(t("raid_start", { n: 1 })); } }
    else if (d.camp) { r = G.setCamp(d.camp); if (r.ok) toast(t("camp_now", { name: t("camp." + d.camp) })); }
    else if (d.go) { r = G.setRegion(d.go); if (r.ok) toast(t("region_now", { name: regionName(d.go) })); }
    else if (d.regdetail) { openRegions(); return; }
    else if (d.desel && ui.tab === "here") { ui.pick = null; ui.slotSel = null; affSel = null; gpick = false; dirty = true; return; }
    else if (d.desel) setSel(null);
    else if (d.reset) { if (b.dataset.armed) window.__reset(); else { b.dataset.armed = "1"; b.textContent = t("reset_confirm"); } return; }
    else return;
    save(); dirty = true;
  }
  // 稀有以上、插着符文的件，单件分解要点两次
  // 桌面：去左下仓库看这一件（右边布置页出它的整卡），代替“在仓库看”跳合成页
  function toStash(k, u) { ui.tab = "here"; ui.dkKind = k; ui.slotSel = null; ui.pick = { kind: k, uid: u }; affSel = null; gpick = false; lastTab = null; saveUi(); dirty = true; }
  const findAnyOrGlyph = s => s.kind === "glyph" ? findGlyph(s.uid) : findAny(s.kind, s.uid);
  function needSure(k, u) { const o = findAny(k, u); return !!o && (rarOf(k, o) >= 2 || G.usedSockets(o) > 0); }
  function onPanelClick(e) {
    // 层主像右上角的专精点：直接开专精，不先选中层主（选中会换布局）
    const bt = ui.tab === "here" && e.target.closest(".lm-pt[data-btree]");
    if (bt) { e.stopPropagation(); openBossTree(+bt.dataset.btree); return; }
    const gt = e.target.closest("[data-goto]");
    if (gt) { if (gt.dataset.need) ui.runeSel = gt.dataset.need; goTab(gt.dataset.goto); return; }
    // 目标页“开掘下一层”：和战斗画面左边的“＋B”同一个按钮（审阅 12-14：进度满了这一行点不动）
    if (e.target.closest("[data-digrow]")) { $("ltabs").querySelector("[data-dig]")?.click(); return; }
    // 连锁页：看这一层 / 把仓库里那件拿去这一层配置（#50）
    const cf = e.target.closest("[data-chainfl]");
    if (cf) { goTab("here"); setFloor(+cf.dataset.chainfl); return; }
    const cg = e.target.closest("[data-chaingo]");
    if (cg) { const [k, u, fi] = cg.dataset.chaingo.split(":"); goTab("here"); setFloor(+fi); ui.dkKind = k; dkAuto = false; ui.slotSel = null; ui.pick = { kind: k, uid: +u }; dirty = true; return; }
    const ls = ui.tab === "here" && e.target.closest("[data-lsock]");
    if (ls) { act(ls); return; }
    const cell = ui.tab === "here" && formationCell(e.target);
    if (cell && !cell.dataset.sock) {
      if (cell.dataset.slot) {
        const [k, fi, si] = cell.dataset.slot.split(":"), same = ui.slotSel && ui.slotSel.kind === k && ui.slotSel.fi === +fi && ui.slotSel.si === +si;
        if (ui.pick && ui.pick.auto != null) ui.pick = null;  // 自动选的那张不跟着点格位放下去，免得误换
        if (ui.pick && ui.pick.kind === k && !same && slotOcc(k, +fi, +si) !== ui.pick.uid) { place(k, ui.pick.uid, +fi, +si); ui.pick = null; ui.slotSel = { kind: k, fi: +fi, si: +si }; ui.onlyBetter = null; ui.dkDetail = false; dirty = true; return; }
        ui.slotSel = same ? null : { kind: k, fi: +fi, si: +si }; ui.onlyBetter = null;
        if (!same) { ui.dkKind = k; if (ui.pick && ui.pick.kind !== k) ui.pick = null; }
        ui.dkDetail = false; dirty = true; return;
      }
      if (cell.dataset.uid) {
        const u = +cell.dataset.uid, k = cell.dataset.k;
        const off = ui.pick && ui.pick.uid === u && ui.pick.kind === k;
        ui.pick = off ? null : { kind: k, uid: u };
        if (off) ui.slotSel = null;  // 再点一下取消：格位也放开，详情收起
        if (k === "glyph") ui.slotSel = null;
        affSel = null; gpick = false;
        G.markSeen(u); ui.dkDetail = false; dirty = true; return;
      }
    }
    // 整卡（wkCard）桌面也在布置页右边，镶嵌和选词条位置两边都能点
    const wkOn = ui.tab === "bag" || (ui.tab === "here" && WIDE());
    const sk = wkOn && e.target.closest(".cell[data-sock]");
    if (sk) {
      const [gu, lu, k] = sk.dataset.sock.split(":").map(Number), r = G.socketGlyph(gu, lu, k);
      if (r.ok) { gpick = false; affSel = k; flash = { uid: gu, ai: k, until: performance.now() + 900, up: "" }; save(); }
      else toast(t("drop_no"));
      dirty = true; return;
    }
    const wc = ui.tab === "bag" && e.target.closest(".cell[data-uid]");
    // 合成：点候选或台上的一件，放上台或拿下来；分解：点一件勾上或去掉（方案甲）。台子右边的产出格不算
    if (wc && ui.wkTab !== "store") {
      if (wc.dataset.k === "glyph" || wc.classList.contains("cb-out")) return;
      const u = +wc.dataset.uid;
      if (ui.wkTab === "cube") cubeToggle(cubeKind, cubeRar, u);
      else if (ui.wkTab === "scrap") { scrapToggle(scrapRar, wc.dataset.k, u); armKey = null; }
      ui.peek = null; dirty = true; return;
    }
    if (wc) { gpick = false; const u = +wc.dataset.uid; affSel = null; setSel(ui.sel && ui.sel.uid === u ? null : { kind: wc.dataset.k, uid: u }); return; }
    const row = wkOn && e.target.closest("[data-aff]");
    if (row) { affSel = affSel === +row.dataset.aff ? null : +row.dataset.aff; gpick = false; dirty = true; return; }
    const hb = e.target.closest("[data-huntset]");
    if (hb) { const [rid, k] = hb.dataset.huntset.split("|"); G.setHunt(rid, k); save(); dirty = true; return; }
    const b = e.target.closest("button"); if (b) act(b);
  }
  $("page-body").addEventListener("click", onPanelClick);
  // 左栏点了本层的格子：右边换回层主页，好看仓库和详情
  $("floorpane").addEventListener("click", e => { if (ui.tab !== "here" && e.target.closest("[data-stand],[data-slot]")) { ui.tab = "here"; saveUi(); } }, true);
  $("floorpane").addEventListener("click", onPanelClick);
  // 桌面左下候选：别的页签下点了格子，不跳页，就地钉一张小卡（装上 / 去布置）（#260）
  $("stash").addEventListener("click", e => {
    const c = ui.tab !== "here" && ui.tab !== "bag" && e.target.closest(".cell[data-uid]:is(.c-mob,.c-item,.c-boss)");
    if (c) { e.stopPropagation(); pinReserve(c); }
  }, true);
  $("stash").addEventListener("click", onPanelClick);
  $("page-body").addEventListener("click", e => {
    const b = e.target.closest("[data-wearpick]"); if (!b) return;
    const [kind, uid] = b.dataset.wearpick.split(":"), unit = findAny(kind, +uid);
    if (unit) { ui.teamSel = { kind, id: unit.id, uid: unit.uid }; dirty = true; }
  });
  $("page-body").addEventListener("change", e => {
    const kind = e.target.dataset.wearer;
    if (kind) {
      e.target.blur();
      const unit = findAny(kind, +e.target.value);
      if (unit) { ui.teamSel = {kind,id:unit.id,uid:unit.uid}; dirty = true; }
      return;
    }
    if (!e.target.matches("select[data-hunt]")) return;
    G.setHunt(e.target.dataset.hunt, e.target.value);
    e.target.blur(); save(); dirty = true;
  });
  $("page-nav").addEventListener("click", e => {
    const b = e.target.closest(".tab"); if (b) goTab(b.dataset.w);
  });
  function goTab(w) {
    if (TAB_FEAT[w] && !G.featOpen(TAB_FEAT[w])) { toast(featNeedText(TAB_FEAT[w])); return; }
    ui.tab = w; ui.filter = "all"; lastTab = null; ui.peek = null; wkBack = false; wkFpop = false; $("set-btn").classList.remove("on");
    if (ui.tab === "bag") { ui.wkTab = "store"; enterBag(); }
    if (ui.tab === "here") dkAuto = true;
    // 布置和仓库共用一个选中：切页不清，带过去（#260）
    if (ui.tab === "bag" && ui.pick && ui.pick.auto == null) { const p = ui.pick; if (p.kind === "glyph") ui.bagKind = "glyph"; else if (ui.bagKind !== "all" && ui.bagKind !== p.kind) ui.bagKind = "all"; setSel({ kind: p.kind, uid: p.uid }); }
    if (ui.tab === "here" && ui.sel && findAnyOrGlyph(ui.sel)) { ui.pick = { kind: ui.sel.kind, uid: ui.sel.uid }; ui.dkKind = ui.sel.kind; ui.slotSel = null; dkAuto = false; }
    ui.dkDetail = false;
    dirty = true; saveUi();
  }
  addEventListener("keydown", e => {
    if (wardrobe.open) return;
    if (e.code === "Space" && !e.target.closest("button,select")) { e.preventDefault(); ui.paused = !ui.paused; renderHUD(); }
    if (e.key === "ArrowUp" && !e.target.closest("select")) setFloor(ui.activeFi - 1);
    if (e.key === "ArrowDown" && !e.target.closest("select")) setFloor(ui.activeFi + 1);
    if (e.key === "Escape") { setSel(null); ui.pick = null; ui.slotSel = null; affSel = null; gpick = false; closeSheet(); $("offer").classList.remove("on"); $("modal").classList.remove("on"); }
  });

  // 觉醒：前后两张像并排，加新技能
  function awakenPop(b, a0, s0) {
    const a1 = artOf("boss", b), s1 = bossText(b).skill, px = PHONE() ? 96 : 128;
    const pic = k => `<div class="art-icon" style="display:inline-block;${artStyle(k, px, 4)}"></div>`;
    $("mbox").innerHTML = `<div class="mhead"><h2>${t("awaken_t", { name: nameOf("boss", b), n: b.aw })}</h2></div><div class="aw-pop">${pic(a0)}<span class="aw-arrow">→</span>${pic(a1)}</div><div class="small dim" style="margin-top:8px;text-decoration:line-through">${s0}</div><div style="font-size:13.5px;margin:4px 0 12px;line-height:1.6">${s1}</div><button class="gold" data-close="1">${t("ok")}</button>`;
    $("modal").classList.add("on");
  }
  // ---------- 天赋长按连升 ----------
  let runeHold = null;
  $("page-body").addEventListener("pointerdown", e => {
    const b = ui.tab === "rune" && e.target.closest("[data-rune]"); if (!b || b.disabled) return;
    const id = b.dataset.rune, n0 = G.nodeLv(id);
    runeHold = { id, n: 0, t: setTimeout(function tick() {
      if (!runeHold) return;
      const r = G.buyRune(id);
      if (!r.ok) { stopHold(); return; }
      runeHold.n++; swallowUntil = performance.now() + 600; save(); renderPage(); renderHUD();
      runeHold.t = setTimeout(tick, 100);
    }, 400) };
  });
  function stopHold() { if (!runeHold) return; clearTimeout(runeHold.t); if (runeHold.n) { const id = runeHold.id; toast(t("rune_bought", { name: runeName(id), lv: G.nodeLv(id) })); dirty = true; } runeHold = null; }
  addEventListener("pointerup", stopHold); addEventListener("pointercancel", stopHold);
