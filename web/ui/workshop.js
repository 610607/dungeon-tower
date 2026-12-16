  // ---------- 合成页：分页 仓库 / 合成 / 分解（Fable 方案，#649） ----------
  // 仓库：找东西 + 单件打磨（详情卡）；合成、分解各一整页：选档、自动填、看会用掉哪些、再按键
  function enterBag() {
    const st = S(); wkNew = new Set([...st.items, ...st.mobs, ...st.bosses].filter(o => o.isNew).map(o => o.uid));
    G.markAllSeen(); save(); wkAuto = true;
  }
  let wkUnl = false, affSel = null, flash = null, wkLastSel = 0, wkRank = new Map();
  // 合成台上的料：null = 自动（按顺序取前 N 件）；数组 = 玩家换过的 uid（方案甲，设计者 12-16）
  let cubeTable = null;
  // 分解勾选：null = 跟着选的档（核心的 scrapPreview）；Set = 玩家点过以后的（"k:uid"）
  let scrapSel = null;
  function cubeEat(list, need) {
    if (!cubeTable) return list.slice(0, need);
    return cubeTable.map(u => list.find(o => o.uid === u)).filter(Boolean).slice(0, need);
  }
  function cubeToggle(k, r, u) {
    const list = G.cubeMergeable(r, k), need = G.cubeNeed(k);
    if (!list.some(o => o.uid === u)) return false;
    let tb = cubeEat(list, need).map(o => o.uid);
    if (tb.includes(u)) tb = tb.filter(x => x !== u);
    else if (tb.length < need) tb.push(u);
    else tb[tb.length - 1] = u;
    cubeTable = tb; return true;
  }
  const SCRAP_ALL = 9;  // 候选池：所有能分解的（不论档）
  function scrapPicked(r) {
    if (!scrapSel) return scrapPreview(r).list;
    return scrapPreview(SCRAP_ALL).list.filter(x => scrapSel.has(x.k + ":" + x.o.uid));
  }
  function scrapToggle(r, k, u) {
    if (!scrapSel) scrapSel = new Set(scrapPreview(r).list.map(x => x.k + ":" + x.o.uid));
    const key = k + ":" + u; if (scrapSel.has(key)) scrapSel.delete(key); else scrapSel.add(key);
  }
  // 仓库筛选（筛选 ▾）：未锁定、未上阵、有空孔；排序 稀有度 / 等级
  let wkIdle = false, wkOpen = false, wkSort = "rar", wkFpop = false, wkBack = false;
  let cubeKind = "item", cubeRar = null, cubeLast = null, scrapKind = "all", scrapRar = null;
  // 点两次才做的键：第一次只把键变成“再点一次”，2 秒内再点才算
  let armKey = null, armUntil = 0;
  const armed = k => armKey === k && performance.now() < armUntil;
  function arm(k) { armKey = k; armUntil = performance.now() + 4000; dirty = true; setTimeout(() => { if (armKey === k) { armKey = null; dirty = true; } }, 4050); }
  const dIco = `<i class="ico-dust"></i>`;
  const gradeOf = (k, o) => k === "boss" ? (B.rar_unique ?? 3) : rarOf(k, o);
  const stackKey = (k, o) => [k, o.id, dolls.company ? o.visitorId : "", rarOf(k, o), o.ilvl || 0, o.enh || 0, o.lv || 0, o.star || 0, JSON.stringify(o.lines || [])].join("|");
  let wkTags = new Set();  // 这批里出现过的词条（筛选排用）
  function wkList() {
    const st = S(), out = [], stacks = new Map();
    wkTags = new Set();
    if (ui.bagKind === "glyph") {
      for (const gl of glyphs()) {
        const key = gl.id + "|" + gl.t + "|" + gl.v + "|" + (gl.ref || ""), hit = stacks.get(key);
        if (hit) { hit.n++; if (ui.sel && ui.sel.uid === gl.uid) hit.selIn = true; continue; }
        const e = { k: "glyph", o: gl, n: 1 }; stacks.set(key, e); out.push(e);
      }
      return out.sort((a, b) => (b.o.t || 1) - (a.o.t || 1) || a.o.id.localeCompare(b.o.id) || a.o.uid - b.o.uid);
    }
    const kinds = ui.bagKind === "all" ? ["item", "mob", "boss"] : [ui.bagKind];
    for (const k of kinds) for (const o of st[kindOf[k]]) {
      if (wkUnl && o.lock) continue;
      unitTags(k, o).forEach(x => wkTags.add(x));
      if (!tagOk(k, o)) continue;
      const pl = G.placeOf(k, o.uid);
      if (wkIdle && pl) continue;
      if (wkOpen && (k === "boss" || G.usedSockets(o) >= G.socketsOf(o))) continue;
      if (!pl && !o.lock && !wkNew.has(o.uid) && k !== "boss") {
        const key = stackKey(k, o), hit = stacks.get(key);
        if (hit) { hit.n++; if (ui.sel && ui.sel.uid === o.uid) hit.selIn = true; continue; }
        const e = { k, o, pl, n: 1 }; stacks.set(key, e); out.push(e); continue;
      }
      out.push({ k, o, pl, n: 1 });
    }
    out.sort((a, b) => (wkNew.has(b.o.uid) ? 1 : 0) - (wkNew.has(a.o.uid) ? 1 : 0) || (wkSort === "lv" ? (b.o.ilvl || b.o.lv || 0) - (a.o.ilvl || a.o.lv || 0) || gradeOf(b.k, b.o) - gradeOf(a.k, a.o) : gradeOf(b.k, b.o) - gradeOf(a.k, a.o) || (b.o.ilvl || b.o.lv || 0) - (a.o.ilvl || a.o.lv || 0)) || a.o.id.localeCompare(b.o.id) || a.o.uid - b.o.uid);
    // 选着一件打磨时不重排：已有的格子位置不动，新来的排到后面
    if (!ui.sel) { wkRank = new Map(out.map((e, i) => [e.o.uid, i])); return out; }
    const rk = e => wkRank.get(e.o.uid) ?? 1e9;
    return out.map((e, i) => [e, i]).sort((a, b) => rk(a[0]) - rk(b[0]) || a[1] - b[1]).map(x => x[0]);
  }
  // 批量分解会分掉哪些、得多少：核心算（G.scrapPreview，和 scrapAll 同一套条件：锁定、上阵、独特的不动）
  function scrapPreview(r, kind) {
    const p = G.scrapPreview(r, kind || scrapKind);
    return { ...p, list: p.list.map(({ k, uid }) => ({ k, o: findAny(k, uid) })) };
  }
  const cubeReady = () => G.featOpen("merge") && ["item", "mob"].some(k => [0, 1, 2].some(r => G.cubeMergeable(r, k).length >= G.cubeNeed(k)));
  function pageBag() {
    const st = S(), mergeOn = G.featOpen("merge");
    if (ui.wkTab === "cube" && !mergeOn) ui.wkTab = "store";
    if (WIDE() && ui.wkTab === "store") ui.wkTab = mergeOn ? "cube" : "scrap";
    if (ui.peek && !findAny(ui.peek.kind, ui.peek.uid)) ui.peek = null;
    const tabs = `<div class="wk-tabs">${["store", "cube", "scrap"].filter(w => (w !== "cube" || mergeOn) && (w !== "store" || !WIDE())).map(w => `<button class="${ui.wkTab === w ? "on" : ""}" data-wtab="${w}">${t("wk_tab_" + w)}${w === "cube" && ui.wkTab !== "cube" && !G.autoOn("auto_merge") && cubeReady() ? `<span class="bd dot"></span>` : ""}</button>`).join("")}</div>`;
    const body = ui.wkTab === "cube" || ui.wkTab === "scrap" ? "" : pageStore(st);  // 合成、分解只有组件版（bag-page.js）
    return `<div class="wk wk-${ui.wkTab}${ui.peek ? " has-peek" : ""}" data-sub="${ui.wkTab}">${tabs}${body}</div>`;
  }
  function pageStore(st) {
    const counts = { item: st.items.length, mob: st.mobs.length, boss: st.bosses.length, glyph: glyphs().length };
    counts.all = counts.item + counts.mob + counts.boss;
    if (ui.sel && !(ui.sel.kind === "glyph" ? findGlyph(ui.sel.uid) : findAny(ui.sel.kind, ui.sel.uid))) ui.sel = null;
    let list = wkList();
    if (wkAuto) { wkAuto = false; if (!ui.sel && list.length && !PHONE()) { const e = list[0]; ui.sel = { kind: e.k, uid: e.o.uid }; list = wkList(); } }
    const cells = list.length ? list.map(({ k, o, pl, n, selIn }) => k === "glyph" ? glyphCell(o, { count: n, sel: ui.sel && (ui.sel.uid === o.uid || selIn) }) : cellHtml(k, o, { nodrag: true, sock: true, count: n, tag: pl ? t("floor", { n: st.floors[pl.fi].depth }) : "", mark: wkNew.has(o.uid) ? "new" : "", sel: ui.sel && (ui.sel.uid === o.uid || selIn) })).join("")
      : `<div class="dk-none">${t("dk_none")}${st.packs.length ? `<button class="sm gold" data-td="pack">${t("cap_open", { n: st.packs.length })}</button>` : ""}</div>`;
    const fOpts = `${[["unl", wkUnl, "wk_unl"], ["idle", wkIdle, "wk_idle"], ["open", wkOpen, "wk_open"]].map(([k, on, l]) => `<button class="tog ${on ? "on" : ""}" data-wf="${k}">${t(l)}</button>`).join("")}<div class="seg">${["rar", "lv"].map(k => `<button class="sm ${wkSort === k ? "on" : ""}" data-wsort="${k}">${t("wk_sort_" + k)}</button>`).join("")}</div>`;
    // 桌面不收进“筛选”弹层，直接摆在分类后面（设计者 12-14：页签里不要下拉）
    const fbar = !PHONE() ? `<div class="wk-filter"><div class="seg">${["all", "item", "mob", "boss", "glyph"].filter(k => k !== "glyph" || G.featOpen("glyph") || counts.glyph).map(k => `<button class="sm ${ui.bagKind === k ? "on" : ""}" data-bk="${k}">${t(k === "all" ? "f_all" : "tab_" + k)} ${counts[k]}</button>`).join("")}</div><div class="wk-finline">${fOpts}</div></div>`
      : `<div class="wk-filter"><div class="seg">${["all", "item", "mob", "boss", "glyph"].filter(k => k !== "glyph" || G.featOpen("glyph") || counts.glyph).map(k => `<button class="sm ${ui.bagKind === k ? "on" : ""}" data-bk="${k}">${t(k === "all" ? "f_all" : "tab_" + k)} ${counts[k]}</button>`).join("")}</div><button class="sm wk-fbtn ${wkUnl || wkIdle || wkOpen || wkSort !== "rar" ? "on" : ""}" data-fpop="1">${t("wk_filter")}</button>${wkFpop ? `<div class="wk-fpop">${fOpts}</div>` : ""}</div>`;
    return `${fbar}
      ${ui.bagKind === "glyph" ? `<div class="wk-how small">${t("wk_glyph_how")}</div>` : (tags => tags ? `<div class="tag-f">${tags}</div>` : "")(tagRow(wkTags))}<div class="wk-grid" id="wk-grid">${cells}</div>
      <div class="wk-detail ${ui.sel ? "" : "none"}">${ui.sel ? (ui.sel.kind === "glyph" ? glyphCard(findGlyph(ui.sel.uid)) : wkCard(ui.sel.kind, findAny(ui.sel.kind, ui.sel.uid))) : `<div class="wk-empty">${t("wk_none")}</div>`}</div>`;
  }
  // 合成、分解页里点格子出的小卡：看一眼、锁定
  function peekCard() {
    if (!ui.peek) return "";
    const k = ui.peek.kind, o = findAny(k, ui.peek.uid), pl = G.placeOf(k, o.uid);
    const base = k === "item" ? itemText(o) : mobText(o).stat;
    const affs = linesText(o).map(x => `<div class="pk-af">${x}</div>`).join("");
    return `<div class="wk-peek"><div class="wk-head">${icon(artOf(k, o))}<div><b class="rar${gradeOf(k, o)}">${nameOf(k, o)}</b><div class="rr">${LOC.rar[rarOf(k, o)]} · ${ilvl(o)}${pl ? " · " + t("floor", { n: S().floors[pl.fi].depth }) : ""}</div></div><button class="sm x" data-peekx="1">✕</button></div>
      <div class="pk-body"><div>${base}</div>${affs}</div>
      <div class="pk-btns"><button class="${o.lock ? "" : "gold"}" data-lock="${o.uid}">${o.lock ? t("unlock") : t("lock")}</button><button data-info="${k}:${o.uid}">${t("wk_open_store")}</button></div></div>`;
  }
  const tierBtn = (on, attr, lab, ready) => `<button class="${on ? "on" : ""}${ready ? " ready" : ""}" ${attr}>${lab}</button>`;
  // 符文怎么用的说明只在第一次看符文的这一局里出（存在局面的 coach 里）
  let glHowOn = false;
  function glyphCard(gl) {
    if (!(S().coach || {}).gl_how) { G.setCoach("gl_how"); glHowOn = true; }
    const m = G.glyphMergeable(gl.uid).length + 1, canM = (gl.t || 1) < G.tierMax();
    const rows = [`<div class="wr fixed">${slotLab(gl)}<i class="tb t${gl.t || 1}">${tierLab(gl.t)}</i><span class="tx2">${runeText(gl)}</span></div>`];
    // 有空位的上阵件：点一下跳到层主页选中那一格（镶嵌在层主页做）
    const st = S(), to = [];
    st.floors.forEach((fl, fi) => [["mob", fl.mobs], ["item", fl.items]].forEach(([k, arr]) => arr.forEach((u, si) => {
      const o = u != null && findAny(k, u);
      if (!o || G.usedSockets(o) >= G.socketsOf(o)) return;
      to.push(`<button class="sm" data-gjump="${k}:${fi}:${si}">${t("floor", { n: fl.depth })} ${nameOf(k, o)} ${G.usedSockets(o)}/${G.socketsOf(o)}</button>`);
    })));
    if (to.length) rows.push(`<div class="wr skill"><span class="tx2">${t("gl_to_h")}</span></div><div class="qs-to">${to.slice(0, 8).join("")}</div>`);
    else rows.push(`<div class="wr skill"><span class="tx2">${t("gl_to_none")}</span></div>`);
    return `<div class="wk-card">
      <div class="wk-head"><span class="g-rune hd t${gl.t || 1}">${t("affix_name." + gl.id).slice(-1)}</span><div><b>${t("affix_name." + gl.id)}</b><div class="rr">${t("tab_glyph")} · ${tierLab(gl.t)}</div></div><button class="sm x" data-desel="1">✕</button></div>
      ${glHowOn ? `<div class="wk-base">${t("gl_how")}</div>` : ""}
      <div class="wk-rows">${rows.join("")}</div>
      <div class="wk-btns">${canM ? `<button class="wide ${m >= 3 ? "gold" : ""}" data-gmerge="${gl.uid}" ${m >= 3 ? "" : "disabled"}>${t("gl_merge", { n: Math.min(3, m), t: (gl.t || 1) + 1 })}</button>` : `<button class="wide" disabled>${t("gl_top")}</button>`}<button data-gscrap="${gl.uid}">${t("gl_scrap", { n: Math.round((B.glyph_dust || 5) * (gl.t || 1) * (1 + DATA.regions.findIndex(r => r.id === S().region))) })}</button></div>
    </div>`;
  }
  // 词条句：每句一行，三个位置按 时机 · 做什么 · 条件 读（条件是加成，放最后）。开着的位置能点（选中后镶嵌或卸下）
  const LPOS = ["do", "cond", "when"];
  const slotAt = (o, k) => { const ln = (o.lines || [])[Math.floor(k / 3)]; return ln ? ln[LPOS[k % 3]] || {} : null; };
  function linesBlock(o, opt) {
    opt = opt || {};
    const open = openN(o), now = performance.now();
    if (!(o.lines || []).length) return `<div class="wr skill"><span class="tx2">${t("ln_none")}</span></div>`;
    return (o.lines || []).map((ln, li) => {
      const chips = [2, 0, 1].map(p => {
        const k = li * 3 + p, sl = ln[LPOS[p]] || {}, e = slotEff(sl), isOpen = p < open;
        const txt = posText(p, e, o), cls = `lc lc-${LPOS[p]}${isOpen ? " open" : " shut"}${sl.rune ? " rn" : ""}${e.rare ? " rare" : ""}${opt.pick && affSel === k ? " on" : ""}${flash && flash.uid === o.uid && flash.ai === k && now < flash.until ? " flash" : ""}`;
        const tb = sl.rune ? `<i class="tb t${sl.rune.t || 1}">${tierLab(sl.rune.t)}</i>` : "";
        const lab = `<small>${t("line.pos_" + LPOS[p])}${isOpen ? (sl.rune ? "" : " · " + t("ln_free")) : ""}</small>`;
        return opt.pick && isOpen ? `<button class="${cls}" data-aff="${k}">${lab}${tb}<span>${txt}</span></button>` : `<span class="${cls}">${lab}${tb}<span>${txt}</span></span>`;
      }).join("");
      return `<div class="ln"><span class="ln-n">${li + 1}</span>${chips}</div>`;
    }).join("");
  }
  let gpick = false;
  function defAff(o) {
    const open = openN(o);
    for (let li = 0; li < (o.lines || []).length; li++) for (let p = 0; p < open; p++) return li * 3 + p;
    return null;
  }
  function wkCard(kind, o) {
    const st = S(), placed = G.placeOf(kind, o.uid), now = performance.now();
    if (kind === "boss") affSel = null;
    else if (affSel == null || !slotAt(o, affSel) || affSel % 3 >= openN(o)) affSel = defAff(o);
    const tb = a => `<i class="tb t${a.t || 1}">${tierLab(a.t)}</i>`;
    const fl = ai => flash && flash.uid === o.uid && flash.ai === ai && now < flash.until ? (flash.up ? " flash2" : " flash") : "";
    const up = ai => fl(ai) ? (flash.old ? `<span class="was">${t("wk_was", { text: flash.old })}</span>` : "") + (flash.up ? `<span class="tier-up">${flash.up}</span>` : "") : "";
    const rows = [];
    let base = "", extra = "";
    if (kind === "boss") {
      const tx = bossText(o);
      base = tx.stat;
      rows.push(`<div class="wr skill">◇ <span class="tx2">${tx.skill}</span></div>`);
      if (tx.pas) rows.push(`<div class="wr skill">◇ <span class="tx2">${tx.pas}</span></div>`);
      { const on = G.btLv(o, "skill2") > 0; rows.push(`<div class="wr skill ${on ? "on" : "off"}">◇ <span class="tx2">${tx.s2}${on ? "" : " · " + t("s2_tal")}</span></div>`); }
      rows.push(`<div class="wr skill note"><span class="tx2">${t("soul_tip")}</span></div>`);
      for (const [ai, a] of (G.BOSSES[o.id].aw || []).entries()) { const on = ai < G.awTier(o); rows.push(`<div class="wr skill ${on ? "on" : "off"}">${on ? "★" : "☆"} <span class="tx2">${t("aw_lv", { n: a.lv })}${a.human ? " · " + t("human") : ""}：${sayText(a.say, G.bossMax(o).pow)}</span></div>`); }
    } else {
      base = kind === "item" ? itemText(o) : (() => { const tx = mobText(o); rows.push(`<div class="wr skill">◇ <span class="tx2">${tx.skill}</span></div>`); if (tx.innate) rows.push(`<div class="wr skill innate">◆ <span class="tx2">${tx.innate}</span></div>`); return tx.stat; })();
      if (kind === "mob") {
        // 名册：部队人数、形态（战绩到数解锁，随时换）
        const ow = G.ownMob(o), cur = G.formIdOf(ow) || null;
        if (B.mob_roster) rows.push(`<div class="wr skill"><span class="tx2">${t("troop", { n: G.troopSize(ow), c: ow.copies || 1, need: G.rosterNeed(rarOf("mob", ow)) })}</span></div><div class="wr skill note"><span class="tx2">${t("troop_tip")}</span></div>`);
        const forms = [{ id: null }].concat(G.MOBS[o.id].forms || []);
        for (const f of forms) {
          const open = !f.id || G.formOpen(ow, f), on = cur === f.id;
          const nm = f.id ? t("form." + o.id + "_" + f.id) + (f.human ? " · " + t("human") : "") : t("form_base");
          const fsl = G.MOBS[o.id].forms || [], fpi = fsl.indexOf(f), prevOk = fpi <= 0 || G.formOpen(ow, fsl[fpi - 1]);
          const prog = f.need ? (prevOk ? "" : t("form_prev") + " · ") + t("form_need", { what: t("rec." + f.need.key.replace(":", "_")), n: Math.min(G.recOf(ow, f.need), f.need.n), need: f.need.n }) : "";
          const btn = on ? `<b class="on">${t("form_on")}</b>` : open ? `<button class="sm gold" data-form="${ow.uid}:${f.id || ""}">${t("form_use")}</button>` : "";
          rows.push(`<div class="wr skill ${open ? "" : "off"}">${on ? "◆" : "◇"} <span class="tx2">${nm}${prog ? " · " + prog : ""}${f.say ? "<br><small>" + sayText(f.say) + "</small>" : ""}</span>${btn}</div>`);
        }
      }
      const nS = G.socketsOf(o), cur = affSel != null ? slotAt(o, affSel) : null;
      if (gpick && cur) {
        // 镶嵌：从符文栏里挑，放进选中的位置
        const fit = glyphs().slice().sort((a, b) => (b.t || 1) - (a.t || 1) || a.id.localeCompare(b.id));
        rows.length = 0;
        rows.push(`<div class="wk-pick-h">${t("gl_pick_h2", { pos: t("line.pos_" + LPOS[affSel % 3]), n: Math.floor(affSel / 3) + 1 })}<button class="sm" data-gpick="0">${t("cancel2")}</button></div>`);
        rows.push(fit.length ? `<div class="wk-pick">${fit.map(gl => glyphCell(gl).replace('data-k="glyph"', `data-k="glyph" data-sock="${o.uid}:${gl.uid}:${affSel}"`)).join("")}</div>` : `<div class="wr skill"><span class="tx2">${t("gl_none")}</span></div>`);
      } else {
        rows.push(`<div class="sh">${t("ln_head", { n: G.usedSockets(o), m: nS })}</div>` + linesBlock(o, { pick: true }));
        if (!nS) rows.push(`<div class="wr skill"><span class="tx2">${t("ln_closed")}</span></div>`);
      }
      if (B.merge_same !== false && kind === "item" && o.rar < (B.rar_merge_max ?? 3) && !G.ITEMS[o.id].unique) { const m = G.mergeable(o.uid).length + 1; extra = `<button class="sm ${m >= 3 ? "gold" : ""}" data-merge="${o.uid}" ${m >= 3 ? "" : "disabled"}>${t("wk_merge", { n: Math.min(3, m), r: LOC.rar[o.rar + 1] })}</button>`; }
      if (B.merge_same !== false && kind === "mob" && rarOf("mob", o) < (B.rar_merge_max ?? 3) && !B.mob_roster) { const m = G.mobMergeable(o.uid).length + 1; extra = `<button class="sm ${m >= 3 ? "gold" : ""}" data-mmerge="${o.uid}" ${m >= 3 ? "" : "disabled"}>${t("wk_merge", { n: Math.min(3, m), r: LOC.rar[rarOf("mob", o) + 1] })}</button>`; }
    }
    // 卡底：左组跟着选中的词缀行，右组管整件
    const cost = (c, attr, lab, cls) => st.dust >= c ? `<button class="${cls || ""}" ${attr}>${lab}</button>` : `<button class="short ${cls || ""}" data-short="${c - st.dust}">${t("short_dust", { n: nf(c - st.dust) })}</button>`;
    let left = "", right = "";
    if (kind === "boss") {
      const need = G.bossSoulsNeed(o), food = G.bossFood(o.uid);
      const ac = G.awCost(o), nx = (G.BOSSES[o.id].aw || [])[o.aw || 0];
      left = (ac != null ? `<button class="gold" data-awk="${o.uid}" ${(st.souls || 0) >= ac ? "" : "disabled"}>${t("awaken_btn", { c: ac, n: st.souls || 0 })}</button>` : nx ? `<button disabled>${t("awaken_at", { n: nx.lv })}</button>` : "") + `${food.length ? `<button data-feed="${o.uid}">${t("feed", { n: G.feedValue(food[0]) })}</button>` : ""}`;
      left += `<button class="gold" data-btree="${o.uid}">${t("btal_open", { n: G.bossTalPoints(o) })}</button>`;
      right = placed ? `<button data-off="boss:${o.uid}">${t("remove")}</button><button class="gold" data-goslot="boss:${placed.fi}:0">${t("wk_go", { n: st.floors[placed.fi].depth })}</button>` : "";
    } else {
      const cs = affSel != null ? slotAt(o, affSel) : null;
      if (cs && cs.rune) left = `<button data-pull="${o.uid}:${affSel}">${t("gl_pull")}</button><button class="gold ${gpick ? "on" : ""}" data-gpick="1">${t("gl_swap")}</button>`;
      else if (cs) left = `<button class="wide gold ${gpick ? "on" : ""}" data-gpick="1">${t("gl_sock")}</button>`;
      if (G.ilvlUpCost(o)) left += cost(G.ilvlUpCost(o), `data-ilvl="${o.uid}"`, t("ilvl_up", { n: G.ilvlTarget(), c: nf(G.ilvlUpCost(o)) }), cs ? "" : "gold wide");
      const sv = kind === "item" ? G.scrapValue(o) : G.scrapMobValue(o);
      const why = placed ? t("why_placed") : o.lock ? t("why_locked") : kind === "item" && G.ITEMS[o.id].unique ? t("unique") : "";
      right = `<button data-lock="${o.uid}">${o.lock ? t("unlock") : t("lock")}</button>` + (placed ? `<button class="gold" data-goslot="${kind}:${placed.fi}:${placed.si}">${t("wk_go", { n: st.floors[placed.fi].depth })}</button>` : why ? `<button disabled>${why}</button>` : armed("s:" + o.uid) ? `<button class="arm" data-${kind === "item" ? "scrap" : "scrapm"}="${o.uid}">${t("scrap_confirm")}</button>` : `<button data-${kind === "item" ? "scrap" : "scrapm"}="${o.uid}">${t("scrap", { n: dIco + nf(sv) })}</button>`);
    }
    const sub = kind === "boss" ? `${t("lv", { n: o.lv })} · ${G.bossSoulsNeed(o) === Infinity ? t("max") : t("boss_xp", { n: o.xp || 0, need: G.bossXpNeed(o) }) + " · " + t("souls_pool", { n: st.souls || 0 })}` : `${LOC.rar[rarOf(kind, o)]} · ${ilvl(o)}${placed ? " · " + t("floor", { n: st.floors[placed.fi].depth }) : ""}`;
    const note = kind === "item" ? `${t("trig", { n: nf(o.trig) })} · ${t("earned", { n: nf(o.earned) })}` : kind === "mob" ? t("earned", { n: nf(o.earned) }) : "";
    return `<div class="wk-card">
      <div class="wk-head">${icon(artOf(kind, o))}<div><b class="rar${gradeOf(kind, o)}">${nameOf(kind, o)}</b><div class="rr">${sub}</div></div><button class="sm x" data-desel="1">✕</button></div>
      <div class="wk-base">${base}</div>
      <div class="wk-rows">${rows.join("")}</div>
      ${note ? `<div class="wk-note">${note}</div>` : ""}
      <div class="wk-extra">${extra}</div>
      <div class="wk-btns">${left}<div class="right">${right}</div></div>
    </div>`;
  }
  // 地城页的只读详情卡用（ro）
  // 层主页直接镶嵌：空孔下面列能插的符文（★ 凑成符文组合排前面），点一下插上；插着的点“拔出”
  let qsHover = null;
  document.addEventListener("pointerover", e => {
    if (e.pointerType !== "mouse") return;
    const r = e.target.closest && e.target.closest("[data-qsh]"), v = r ? +r.dataset.qsh : null;
    if (v !== qsHover && (r || !e.target.closest?.(".qs"))) { qsHover = v; dirty = true; }
  }, true);
  // 详情里的词条句（只读）
  function sockInline(o) {
    const l = linesText(o);
    return l.length ? `<span class="sock-in">${l.map(x => `<span class="kw kw-sock">${x}</span>`).join("")}</span>` : "";
  }
  // 层主页直接镶嵌：列能放进第一个空位的符文，点一下放上
  function quickSock(o) {
    const k = G.gearKind(o), seen = new Set(), out = [], open = openN(o);
    let free = null;
    (o.lines || []).forEach((ln, li) => { for (let p = 0; p < open && free == null; p++) if (!(ln[LPOS[p]] || {}).rune) free = li * 3 + p; });
    if (free == null) return "";
    const fit = glyphs().slice().sort((a, b) => (b.t || 1) - (a.t || 1));
    for (const gl of fit) {
      const key = gl.id + ":" + (gl.t || 1);
      if (seen.has(key)) continue;
      seen.add(key);
      const n = fit.filter(x => x.id === gl.id && (x.t || 1) === (gl.t || 1)).length;
      const e = { id: gl.id, v: gl.v || gl.t || 1 };
      out.push(`<button class="qs-r${qsHover === gl.uid ? " hv" : ""}" data-qsh="${gl.uid}" data-lsock="${o.uid}:${gl.uid}:${free}"><i class="tb t${gl.t || 1}">${tierLab(gl.t)}</i><span class="qs-tx">${t("affix_name." + gl.id)}：${posText(free % 3, e, o)}</span>${n > 1 ? `<span class="qs-n">×${n}</span>` : ""}</button>`);
    }
    return out.length ? `<div class="qs-h">${t("qs_h2", { pos: t("line.pos_" + LPOS[free % 3]), n: Math.floor(free / 3) + 1 })}</div><div class="qs">${out.join("")}</div>` : `<div class="qs-h dim">${t("qs_none")}</div>`;
  }
  function gearAffixHtml(o, placed, st, ro) {
    const nS = G.socketsOf(o);
    return linesBlock(o, {}) +
      (ro ? (o.lines || []).flatMap((ln, li) => LPOS.map((p, pi) => ln[p] && ln[p].rune ? `<div class="af">${t("line.pos_" + p)} ${li + 1}：${t("affix_name." + ln[p].rune.id)}<button class="sm pull" data-pull="${o.uid}:${li * 3 + pi}">${t("gl_pull")}</button></div>` : "")).join("") : "") +
      (ro && placed && G.usedSockets(o) < nS ? quickSock(o) : "");
  }
