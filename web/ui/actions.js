  // ---------- 选中与交互 ----------
  function setSel(s) {
    if (!s && ui.tab === "bag") ui.pick = null;
    if (!s) wkExpanded=false;
    ui.sel = s; dirty = true;
    if (s) G.markSeen(s.uid);
  }
  $("hint").addEventListener("click", e => { if (e.target.closest("[data-cancel]")) setSel(null); });
  function place(kind, uid, fi, si) {
    const from = G.placeOf(kind, uid);
    if (from && from.fi === fi && from.si === si) return;
    const r = Cards.move(Cards.card(kind,uid),Cards.field(kind,fi,si));
    if (!r.ok) { toast(t("slot_full")); return; }
    if (r.swapped && from) toast(t("positions_swapped", { a: nameOf(kind, findAny(kind, uid)), b: nameOf(kind, findAny(kind, r.swapped)) }));
    else if (r.swapped) toast(t("swapped2", { a: nameOf(kind, findAny(kind, uid)), b: nameOf(kind, findAny(kind, r.swapped)) }));
    else toast(t("put_done", { name: nameOf(kind, findAny(kind, uid)) }));
    G.markSeen(uid); save(); dirty = true; return true;
  }
  // 画布与页面上的格位共用一次点击。手动拿起的候选才可放下。
  function removeSlot(kind, fi, si) {
    const uid = slotOcc(kind, fi, si);
    if (!uid || !Cards.move(Cards.occupant(Cards.field(kind,fi,si)),Cards.warehouse).ok) return;
    toast(t("drop_off")); save(); dirty = true;
  }
  function selectSlot(kind, fi, si, explicit = false) {
    const prev = ui.slotSel;
    const same = prev && prev.kind === kind && prev.fi === fi && prev.si === si;
    const held = ui.tab === "here" && (explicit || ui.pick?.auto == null) && ui.pick?.kind === kind
      && ui.pick.uid !== slotOcc(kind, fi, si);
    const arrived=held && kind==="mob" && ui.pick.uid===placing ? placing : null;
    if (held && !place(kind, ui.pick.uid, fi, si)) return;
    ui.slotSel = same && !held ? null : { kind, fi, si };
    ui.tab = "here"; ui.dkKind = kind;
    clearCandidate();
    stationed=arrived;
    if(arrived) { lastRecruit=null; jailOpen=false; }
    setFloor(fi);
    dkAuto = false;
  }
  function clearCandidate() {
    placing=stationed=null; armKey = null; ui.pick = null; ui.dkDetail = false;
    affSel = null; gpick = false;
    setSel(null);
  }
  function socketCandidate(key) {
    const [uid, rune, pos] = key.split(":").map(Number);
    const gl = findGlyph(rune);
    if (!gl || !Cards.move(Cards.card("glyph",rune),Cards.socket(uid,pos)).ok) return toast(t("drop_no"));
    gpick = false; affSel = pos;
    flash = { uid, ai:pos, until:performance.now() + 900, up:"" };
    toast(t("qs_done", { name:affixFace(gl) }));
    save(); dirty = true;
  }
  function toggleCandidate(kind, uid, reserve) {
    armKey = null;
    const current = reserve ? ui.pick : ui.sel;
    const off = current?.kind === kind && current.uid === uid;
    const chosen = off ? null : { kind, uid };
    if (reserve) {
      ui.pick = chosen;
      if (off || kind === "glyph") ui.slotSel = null;
    }
    ui.dkDetail = false; affSel = null; gpick = false;
    if (reserve) { setSel(null); G.markSeen(uid); }
    else setSel(chosen);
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
    if (!(d.convert || d.release || d.contract || d.scrap || d.scrapm || d.gscrap || d.scrapall != null)) armKey = null;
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
    else if (d.wtab) { if (d.wtab === ui.wkTab) return; ui.wkTab = d.wtab; ui.peek = null; armKey = null; if (ui.wkTab === "store") wkAuto = true; lastTab = null; saveUi(); dirty = true; return; }
    else if (d.ck) { if (d.ck === cubeKind) return; cubeKind = d.ck; cubeRar = null; cubeTable = null; ui.peek = null; dirty = true; return; }
    else if (d.cr != null) { if (+d.cr === cubeRar) return; cubeRar = +d.cr; cubeTable = null; ui.peek = null; dirty = true; return; }
    else if (d.sk) { if (d.sk === scrapKind) return; scrapKind = d.sk; scrapSel = null; ui.peek = null; armKey = null; dirty = true; return; }
    else if (d.sr != null) { if (+d.sr === scrapRar) return; scrapRar = +d.sr; scrapSel = null; ui.peek = null; armKey = null; dirty = true; return; }
    else if (d.fpop) { wkFpop = !wkFpop; dirty = true; return; }
    else if (d.wf) { if (d.wf === "unl") wkUnl = !wkUnl; else if (d.wf === "idle") wkIdle = !wkIdle; else if (d.wf === "junk") wkJunk = !wkJunk; else wkOpen = !wkOpen; wkRank = new Map(); dirty = true; return; }
    else if (d.wsort) { wkSort = d.wsort; wkRank = new Map(); dirty = true; return; }
    else if (d.floorlog!=null) {
      const fi=ui.activeFi, [cls,why]=floorWhy(S().floors[fi]);
      $("mbox").innerHTML=`<div class="mhead"><span class="${cls}">${why}</span><button data-close="1" class="sm" aria-label="${t("card_close")}">✕</button></div>${kitMarkup(FloorReport,{fi})}`;
      $("mbox").scrollTop=0; $("modal").classList.add("on"); return;
    }
    else if (d.arrange) {
      const [k,u]=d.arrange.split(":");
      if(!findAny(k,+u) || G.placeOf(k,+u)) return;
      wkBack=ui.sel; toStash(k,+u); return;
    }
    else if (d.goslot) {
      // 仓库卡“去 Bn”：跳到层主页选中它的槽，层主页给“回仓库”
      const [k, fi, si] = d.goslot.split(":"); ui.slotSel = { kind: k, fi: +fi, si: +si }; setFloor(+fi); ui.tab = "here"; ui.dkKind = k; ui.pick = null; ui.dkDetail = PHONE(); dkAuto = false; wkBack = ui.sel || true; lastTab = null; saveUi(); dirty = true; return;
    }
    else if (d.wkback) {
      ui.pick=null; ui.dkDetail=false; ui.tab="bag"; ui.wkTab="store";
      if (wkBack?.uid && findAnyOrGlyph(wkBack)) setSel(wkBack);
      wkBack=false; affSel=null; gpick=false; lastTab=null; saveUi(); dirty=true; return;
    }
    else if (d.peekx) { ui.peek = null; dirty = true; return; }
    else if (d.ascrap != null) { const x = +d.ascrap; r = x < 0 ? G.setAutoScrap(false) : G.setAutoScrap(true, x); }
    else if (d.equip) {
      const [k, u, fi, si] = d.equip.split(":"), o = findAny(k, +u);
      if (!o || G.placeOf(k, +u)) return;
      place(k, +u, +fi, +si); ui.tab = "here"; setFloor(+fi); ui.dkKind = k; dkAuto = false; ui.dkDetail = false; ui.pick = null;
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
    else if (d.pickdetails) { pickDetails=!pickDetails; dirty=true; return; }
    else if (d.position!=null && musterState()?.mode==="pick") { selectSlot("mob",ui.activeFi,+d.position); return; }
    else if (d.inmate) { inmateId=+d.inmate; lastRecruit=null; dirty=true; return; }
    else if (d.exitperson) { if(d.exitperson==="post" && !d.inspect) ui.slotSel=null; leaveMuster(d.exitperson); return; }
    else if (d.morejail) { openJail(); return; }
    else if (d.deploy) {
      if(!G.findMob(+d.deploy)||G.placeOf("mob",+d.deploy)) return;
      pickDetails=false; placing=+d.deploy; stationed=null; dkAuto=false;
      setSel(null); toStash("mob",placing); return;
    }
    else if (d.quarry) { quarry=d.quarry; dirty=true; return; }
    else if (d.runs) { runs=+d.runs; dirty=true; return; }
    else if (d.contract) {
      if (d.contract==="abandon" && !armed("abandon")) return arm("abandon");
      armKey=null; r=G.contract(d.contract,runs);
      if (!r.ok) toast(t("v_block"));
    }
    else if (d.convert || d.release || d.recruit) {
      const key=d.convert ? "convert:"+d.convert : d.release ? "release:"+d.release : null;
      if (key && !armed(key)) return arm(key);
      armKey=null;
      r=d.convert ? G.convertLeader(+d.convert) : d.release ? G.release(+d.release) : G.recruit(+d.recruit);
      if(r.ok) { inmateId=null; if(d.convert) jailOpen=false; }
      if (r.ok && (r.kind==="boss" || r.kind==="mob")) {
        ui.teamSel={kind:r.kind,uid:r.uid,id:findAny(r.kind,r.uid).id};
        lastRecruit=r.kind==="mob"?r.uid:null;
      }
    }
    else if (d.awk) { const b0 = G.findBoss(+d.awk), a0 = b0 && artOf("boss", b0), s0 = b0 && bossText(b0).skill; r = G.awaken(+d.awk); if (r.ok) awakenPop(b0, a0, s0); }
    else if (d.gscrap) {
      const gl = findGlyph(+d.gscrap);
      if (!gl || protectedRune(gl)) return;
      const key = "s:" + gl.uid;
      if (!armed(key)) return arm(key);
      armKey = null;
      r = G.scrapGlyph(gl.uid);
      if (r.ok) { toast(t("gl_scrapped", { n:r.dust })); clearCandidate(); }
    }
    else if (d.ilvl) { r = G.raiseIlvl(+d.ilvl); if (r.ok) { toast(t("ilvl_done", { n: G.ilvlTarget() })); if (!(S().coach && S().coach.ilvl)) G.setCoach("ilvl"); } }
    else if (d.form != null) { const [u, id] = d.form.split(":"); r = G.setForm(isNaN(+u) ? u : +u, id || null); revealForm = r.ok && !RM && ui.tab === "team"; }
    else if (d.teamv) { ui.teamView = d.teamv; dirty = true; return; }
    else if (d.team) { const [k, id] = d.team.split(":"); ui.teamSel = { kind: k, id }; teamJump = true; dirty = true; return; }
    else if (d.jailtog) { jailOpen = !jailOpen; dirty = true; return; }
    else if (d.gpick) { gpick = d.gpick === "1" && !gpick; dirty = true; return; }
    else if (d.lsock) return socketCandidate(d.lsock);
    else if (d.pull) { const [u, a] = d.pull.split(":").map(Number); r = Cards.move(Cards.occupant(Cards.socket(u,a)),Cards.warehouse); if (r.ok) { toast(t("gl_pulled", { name: affixFace(r.glyph) })); affSel = null; } }
    else if (d.refine) { refineDialog(d.refine); return; }
    else if (d.off) {
      const [kind, uid] = d.off.split(":"), pos = G.placeOf(kind, +uid);
      if (pos) removeSlot(kind, pos.fi, pos.si ?? 0);
      return;
    }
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
    else if (d.expandcard) { wkExpanded=!wkExpanded; dirty=true; return; }
    else if (d.bk) { if (d.bk === ui.bagKind) return; ui.bagKind = d.bk; wkAuto=true; ui.filter = "all"; gpick = false; if (ui.sel && (ui.bagKind === "all" ? ui.sel.kind === "glyph" : ui.sel.kind !== ui.bagKind)) clearCandidate(); }
    else if(d.gjump) {
      const [kind,f,s]=d.gjump.split(":"),fi=+f,si=+s;
      const gear=findAny(kind,slotOcc(kind,fi,si));
      const source=ui.selection?.card;
      if(!gear || source?.kind!=="glyph" || !findGlyph(source.uid)) return;
      const free=gear.lines.flatMap((line,i)=>[2,0,1].filter(p=>p<openN(gear)&&!line[LPOS[p]]?.rune).map(p=>i*3+p))[0];
      if(free==null) return;
      wkBack=source; ui.selection=null; ui.slotSel={kind,fi,si}; setFloor(fi);
      ui.tab="here"; ui.dkKind=kind; ui.dkDetail=true; dkAuto=false;
      gpick=true; affSel=free; lastTab=null; saveUi(); dirty=true; return;
    }
    else if (d.slot) { const [k, fi, si] = d.slot.split(":"); ui.slotSel = { kind: k, fi: +fi, si: +si }; setFloor(+fi); setSel(null); ui.tab = "here"; ui.dkKind = k; dirty = true; return; }
    else if (d.feat) { G.setAutoFeat(d.feat, !G.autoOn(d.feat)); lastTab = null; }
    else if (d.toggle) { if (d.toggle === "open") G.setAutoOpen(!S().autoOpenOn); else G.setAutoScrap(!S().autoScrapOn); lastTab = null; }
    else if (d.scraprar != null) { G.setAutoScrap(S().autoScrapOn, +d.scraprar); lastTab = null; }
    else if (d.quicktog) { quickOff = !quickOff; saveUi(); lastTab = null; dirty = true; return; }
    else if (d.rmtog) { rmUser = !rmUser; RM = RM_SYS || rmUser; document.documentElement.classList.toggle("still",RM); saveUi(); lastTab = null; dirty = true; return; }
    else if (d.td) { doTodo(d.td); return; }
    else if (d.dk) { if (d.dk === ui.dkKind) return; ui.dkKind = d.dk; if (ui.slotSel && ui.slotSel.kind !== ui.dkKind) ui.slotSel = null; clearCandidate(); }
    else if (d.buy) { const [k, fi] = d.buy.split(":"); r = G.buySlot(+fi, k); if (!r.ok) toast(t("need_magic")); }
    else if (d.do) {
      const k = ui.slotSel ? ui.slotSel.kind : ui.pick && ui.pick.kind;
      if (d.do === "detail") { ui.dkDetail = !ui.dkDetail; dirty = true; return; }
      if (d.do === "forge") { const [kk, u] = d.u.split(":"); ui.tab = "bag"; ui.wkTab = "store"; ui.peek = null; ui.bagKind = kk; wkBack=false; wkExpanded=PHONE(); gpick=false; affSel = null; ui.filter = "all"; setSel({ kind: kk, uid: +u }); lastTab = null; saveUi(); return; }
      if (d.do === "off" && ui.slotSel) { const { kind, fi, si } = ui.slotSel; ui.dkDetail = false; return removeSlot(kind, fi, si); }
      if (d.do === "put" && ui.pick) {
        const to = ui.slotSel && ui.slotSel.kind === ui.pick.kind ? ui.slotSel : firstEmpty(ui.pick.kind, ui.activeFi);
        if (to) selectSlot(ui.pick.kind, to.fi, to.si, true);
      }
      ui.dkDetail = false;
    }
    else if (d.exp) { const raw = window.__export(), box = $("save-box"); if (box) box.value = raw; try { navigator.clipboard.writeText(raw).then(() => toast(t("save_copied")), () => {}); } catch (e) {} return; }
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
    else if (d.desel && ui.tab === "here") { ui.slotSel = null; clearCandidate(); return; }
    else if (d.desel) clearCandidate();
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
    const ref = e.target.closest("[data-refine]"); if (ref) { act(ref); return; }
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
    const cell=e.target.closest("[data-shelf] .cell[data-uid]");
    if(cell && !cell.dataset.sock) {
      const scope=cell.closest("[data-shelf]").dataset.shelf;
      if(scope==="reserve" && ui.tab!=="here") return pinReserve(cell);
      return toggleCandidate(cell.dataset.k,+cell.dataset.uid,scope==="reserve");
    }
    const receiver=e.target.closest("[data-gjump]");
    if(receiver) return act(receiver);
    const dest=Cards.container(e.target);
    if(dest?.type==="field") {
      if(ui.tab!=="here") goTab("here");
      return selectSlot(dest.kind,dest.fi,dest.si);
    }
    // 整卡（wkCard）桌面也在布置页右边，镶嵌和选词条位置两边都能点
    const wkOn = ui.tab === "bag" || ui.tab === "here";
    const sk = wkOn && e.target.closest(".cell[data-sock]");
    if (sk) return socketCandidate(sk.dataset.sock);
    const wc = ui.tab === "bag" && e.target.closest(".cell[data-uid]");
    // 合成：点候选或台上的一件，放上台或拿下来；分解：点一件勾上或去掉（方案甲）。台子右边的产出格不算
    if (wc && ui.wkTab !== "store") {
      if (wc.dataset.k === "glyph" || wc.classList.contains("cb-out")) return;
      const u = +wc.dataset.uid;
      if (ui.wkTab === "cube") cubeToggle(cubeKind, cubeRar, u);
      else if (ui.wkTab === "scrap") { scrapToggle(scrapRar, wc.dataset.k, u); armKey = null; }
      ui.peek = null; dirty = true; return;
    }
    if (wc) return toggleCandidate(wc.dataset.k, +wc.dataset.uid, false);
    const row = wkOn && e.target.closest("[data-aff]");
    if (row) { const pos=+row.dataset.aff; gpick = !(gpick && affSel===pos); affSel=pos; dirty = true; return; }
    const hb = e.target.closest("[data-huntset]");
    if (hb) { const [rid, k] = hb.dataset.huntset.split("|"); G.setHunt(rid, k); save(); dirty = true; return; }
    const b = e.target.closest("button"); if (b) act(b);
  }
  $("floor-log").textContent=t("card_report");
  $("floor-log").addEventListener("click",()=>act($("floor-log")));
  $("roster").addEventListener("click",e=>{
    const row=e.target.closest("[data-position]");
    if(row && musterState()?.mode==="pick") selectSlot("mob",ui.activeFi,+row.dataset.position);
  });
  $("app").addEventListener("click",e=>{
    if(e.target.closest("#page-body,#floorpane,#stash")) onPanelClick(e);
  });
  $("page-body").addEventListener("click", e => {
    const b = e.target.closest("[data-wearpick]"); if (!b) return;
    const [kind, uid] = b.dataset.wearpick.split(":"), unit = findAny(kind, +uid);
    if (unit) { ui.teamSel = { kind, id: unit.id, uid: unit.uid }; dirty = true; }
  });
  $("page-body").addEventListener("change", e => {
    if (e.target.dataset.jfilter) { G.jailFilter(+e.target.value); e.target.blur(); dirty=true; save(); return; }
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
    const b = e.target.closest(".tab"); if (b && b.dataset.w !== ui.tab) goTab(b.dataset.w);
  });
  function goTab(w) {
    if (TAB_FEAT[w] && !G.featOpen(TAB_FEAT[w])) { toast(featNeedText(TAB_FEAT[w])); return; }
    if(cardBridge?.route(w,ui.runeSel))return;
    if (ui.tab==="here" && placing && w!=="here") clearCandidate();
    if(w!=="here") stationed=null;
    armKey = null; ui.tab = w; ui.filter = "all"; lastTab = null; ui.peek = null; wkBack = false; wkFpop = false; $("set-btn").classList.remove("on");
    if (ui.tab === "bag") { ui.wkTab = "store"; enterBag(); }
    if (ui.tab === "here") dkAuto = false;
    // 先读旧选择和真实位置，最后一次写入新归属。已在本层的牌直接定位到驻守格。
    const selected=ui.selection;
    if(selected && selected.card.auto==null && findAnyOrGlyph(selected.card)) {
      const {kind,uid}=selected.card;
      if(w==="bag" && selected.scope==="reserve") {
        if(kind==="glyph" || ui.bagKind==="glyph") ui.bagKind=kind;
        else if(ui.bagKind!==kind) ui.bagKind="all";
        setSel({kind,uid});
      } else if(w==="here" && selected.scope==="store") {
        const loc=kind!=="glyph" && G.placeOf(kind,uid);
        const local=loc && loc.fi===ui.activeFi;
        ui.dkKind=kind;
        ui.slotSel=local ? {kind,fi:loc.fi,si:loc.si} : null;
        ui.selection=local ? null : {scope:"reserve",card:{kind,uid}};
      }
    }
    wkExpanded=false; affSel=null; gpick=false;
    ui.dkDetail = false;
    dirty = true; saveUi();
  }
  addEventListener("keydown", e => {
    if (wardrobe.open || e.defaultPrevented || document.querySelector("dialog[open]")) return;
    const sheet = $("sheet").classList.contains("on");
    const modal = $("modal").classList.contains("on");
    const offer = $("offer").classList.contains("on");
    if (e.key === "Escape") {
      if (e.repeat || drag) return;
      if (sheet) return closeSheet();
      if (modal) return closeModal();
      if (offer) return $("take-all")?.click();
      dirty = true;
      if (armed(armKey)) { armKey = null; return; }
      if (ui.peek) { ui.peek = null; return; }
      if (ui.tab==="bag" && wkExpanded && !gpick && !wkFpop) { wkExpanded=false; return; }
      if (ui.tab === "bag" && wkFpop) { wkFpop = false; return; }
      if(musterState()) return leaveMuster(musterState().mode);
      if (gpick) { gpick = false; return; }
      if (ui.dkDetail) { ui.dkDetail = false; return; }
      if (wkBack && ui.tab === "here") return act({ dataset:{ wkback:"1" } });
      if (ui.tab === "here" || ui.tab === "bag") { ui.slotSel = null; clearCandidate(); }
      return;
    }
    if (sheet || modal || offer || e.target.closest("input,textarea,[contenteditable]")) return;
    if (e.code === "Space" && !e.target.closest("button,select")) { e.preventDefault(); ui.paused = !ui.paused; dirty=true; renderHUD(); }
    if (e.key === "ArrowUp" && !e.target.closest("select")) setFloor(ui.activeFi - 1);
    if (e.key === "ArrowDown" && !e.target.closest("select")) setFloor(ui.activeFi + 1);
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
