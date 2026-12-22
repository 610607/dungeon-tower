  // ---------- 合成页：分页 仓库 / 合成 / 分解（Fable 方案，#649） ----------
  // 仓库：找东西 + 单件打磨（详情卡）；合成、分解各一整页：选档、自动填、看会用掉哪些、再按键
  function enterBag() {
    const st = S(); wkNew = new Set([...st.items, ...st.mobs, ...st.bosses].filter(o => o.isNew).map(o => o.uid));
    if (wkNew.size) { G.markAllSeen(); saveSeenSoon(); }
    wkAuto = true;
  }
  let wkExpanded = false;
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
  let wkIdle = false, wkOpen = false, wkJunk = false, wkSort = "rar", wkFpop = false, wkBack = false;
  let cubeKind = "item", cubeRar = null, cubeLast = null, scrapKind = "all", scrapRar = null;
  // 点两次才做的键：第一次只把键变成“再点一次”，2 秒内再点才算
  let armKey = null, armUntil = 0;
  const armed = k => k != null && armKey === k && performance.now() < armUntil;
  function arm(k) { armKey = k; armUntil = performance.now() + 4000; dirty = true; setTimeout(() => { if (armKey === k && !armed(k)) { armKey = null; dirty = true; } }, 4050); }
  const dIco = `<i class="ico-dust"></i>`;
  const gradeOf = (k, o) => k === "boss" ? (B.rar_unique ?? 3) : rarOf(k, o);
  const stackKey = (k, o) => [k, o.id, dolls.company ? o.visitorId : "", rarOf(k, o), o.ilvl || 0, o.enh || 0, o.lv || 0, o.star || 0, JSON.stringify(o.lines || [])].join("|");
  let wkTags = new Set();  // 这批里出现过的词条（筛选排用）
  function wkList() {
    const st = S(), out = [], stacks = new Map();
    wkTags = new Set();
    if (ui.bagKind === "glyph") {
      for (const gl of glyphs()) out.push({k:"glyph",o:gl,n:1});
      return out.sort((a, b) => (b.o.t || 1) - (a.o.t || 1) || a.o.id.localeCompare(b.o.id) || a.o.uid - b.o.uid);
    }
    const kinds = ui.bagKind === "all" ? ["item", "mob", "boss"] : [ui.bagKind];
    for (const k of kinds) for (const o of st[kindOf[k]]) {
      if (wkUnl && o.lock) continue;
      if (!tagOk(k, o, wkTags)) continue;
      const pl = G.placeOf(k, o.uid);
      if (wkIdle && pl) continue;
      if (wkJunk && !o.junk) continue;
      if (wkOpen && (k === "boss" || G.usedSockets(o) >= G.socketsOf(o))) continue;
      if (!pl && !o.lock && !wkNew.has(o.uid) && k !== "boss") {
        const key = stackKey(k, o), hit = stacks.get(key);
        if (hit) { hit.n++; if (ui.sel && ui.sel.uid === o.uid) hit.selIn = true; continue; }
        const e = { k, o, pl, n: 1 }; stacks.set(key, e); out.push(e); continue;
      }
      out.push({ k, o, pl, n: 1 });
    }
    // 每件只取一次排序字段。打磨时保留原顺序，新增物品在末尾按当前规则排序。
    for (const e of out) {
      e.rank = ui.sel ? (wkRank.get(e.o.uid) ?? wkRank.size) : 0;
      e.fresh = +wkNew.has(e.o.uid);
      e.grade = gradeOf(e.k, e.o);
      e.level = e.o.ilvl || e.o.lv || 0;
    }
    out.sort((a, b) => a.rank - b.rank || b.fresh - a.fresh ||
      (wkSort === "lv" ? b.level - a.level || b.grade - a.grade : b.grade - a.grade || b.level - a.level) ||
      a.o.id.localeCompare(b.o.id) || a.o.uid - b.o.uid);
    if (!ui.sel) wkRank = new Map(out.map((e, i) => [e.o.uid, i]));
    return out;
  }
  // 批量分解会分掉哪些、得多少：核心算（G.scrapPreview，和 scrapAll 同一套条件：锁定、上阵、独特的不动）
  function scrapPreview(r, kind) {
    const p = G.scrapPreview(r, kind || scrapKind);
    return { ...p, list: p.list.map(({ k, uid }) => ({ k, o: findAny(k, uid) })) };
  }
  const cubeReady = () => G.featOpen("merge") && ["item", "mob"].some(k => [0, 1, 2].some(r => G.cubeMergeable(r, k).length >= G.cubeNeed(k)));
  function pageBag() {
    const items = workshopTabs();
    const tabs = kitMarkup(Tabs, { items, value: ui.wkTab, attr: "data-wtab" });
    const body = ui.wkTab === "cube" || ui.wkTab === "scrap" ? "" : pageStore();  // 合成、分解只有组件版（bag-page.js）
    return `<div class="wk wk-${ui.wkTab}${ui.peek ? " has-peek" : ""}" data-sub="${ui.wkTab}">${tabs}${body}</div>`;
  }
  // 旧字符串页只作兼容，列表、排序、筛选和详情均由 StoreTab 生成。
  function pageStore() { return kitMarkup(StoreTab, {}); }
  const tierBtn = (on, attr, lab, ready) => `<button class="${on ? "on" : ""}${ready ? " ready" : ""}" ${attr}>${lab}</button>`;
  function RuneBody({gl}) {
    const targets=[];
    S().floors.forEach((fl,fi)=>[["mob",fl.mobs],["item",fl.items]].forEach(([kind,list])=>
      list.forEach((uid,si)=>{
        const o=uid && findAny(kind,uid);
        if(!o || !G.socketsOf(o) || G.usedSockets(o)>=G.socketsOf(o)) return;
        targets.push(h(Cell,{key:uid,kind,o,sock:true,nodrag:true,tag:t("floor",{n:fl.depth}),jump:[kind,fi,si].join(":")}));
      })));
    return html`<section class="rune-reading">
      ${runeEffects(gl).map(({label,text})=>html`<div><${SocketDot} rune=${gl} /><small>${label}</small><${Raw} markup=${text} /></div>`)}
      ${gl.talent!=null && html`<p><b>${t("trait_name_"+gl.talent)}</b> ${runeTrait(gl)}</p>`}
      <h4>${t(targets.length?"gl_to_h":"gl_to_none")}</h4>
      <div class="recipients">${targets}</div>
    </section>`;
  }
  function glyphCard(gl) {
    const st=S();
    const confirm = armed("s:" + gl.uid);
    const dust = Math.round(B.glyph_dust * gl.t * (1 + DATA.regions.findIndex(r => r.id === st.region)));
    return h(DetailCard,{key:gl.uid,kind:"glyph",o:gl,
      actions:`${refineButton(gl)}<button class="${confirm ? "arm" : ""}" data-gscrap="${gl.uid}" ${protectedRune(gl) ? "disabled" : ""}>${confirm ? t("scrap_confirm") : t("gl_scrap", { n:dust })}</button>`});
  }
  // 槽位索引遵循存档顺序。显示顺序由 DetailLine 决定。
  const LPOS = ["do", "cond", "when"];
  const slotAt = (o, k) => { const ln = (o.lines || [])[Math.floor(k / 3)]; return ln ? ln[LPOS[k % 3]] || {} : null; };
  let gpick = false;
  function glyphTray(o,pos) {
    const preferred=wkBack?.kind==="glyph"?wkBack.uid:null;
    const fit=glyphs().slice().sort((a,b)=>Number(b.uid===preferred)-Number(a.uid===preferred)||b.t-a.t||a.id.localeCompare(b.id));
    const label=t("gl_pick_h2",{pos:t("line.pos_"+LPOS[pos%3]),n:Math.floor(pos/3)+1});
    return html`<div class="glyph-tray"><div class="wk-pick-h">${label}<button class="sm" data-gpick="0">${t("cancel2")}</button></div>
      <div data-shelf="glyph" class="wk-pick">${fit.length?h(GlyphChoices,{fit,uid:o.uid,slot:pos,preferred}):t("gl_none")}</div></div>`;

  }
  function defAff(o) {
    const open = openN(o);
    for (let li = 0; li < (o.lines || []).length; li++) for (let p = 0; p < open; p++) return li * 3 + p;
    return null;
  }
  // lead：桌面布置页把“装备/卸下”放进卡底同一排（#260 后续，设计者 12-18：不要单独一块大按钮）
  function wkCard(kind,o,lead="",mode="edit",comparison=null) {
    const st=S(),placed=G.placeOf(kind,o.uid);
    if(mode!=="compare") {
      if(kind==="boss") affSel=null;
      else if(affSel==null || !slotAt(o,affSel) || affSel%3>=openN(o)) affSel=defAff(o);
    }
    const rows = [];
    let base = "", extra = "", tray = "", tail = "";
    if (kind === "boss") {
      const tx = bossText(o);
      base = tx.stat;
      rows.push(`<div class="wr skill intrinsic"><span class="tx2">${tx.skill}</span></div>`);
      if (tx.pas) rows.push(`<div class="wr skill">◇ <span class="tx2">${tx.pas}</span></div>`);
      { const on = G.btLv(o, "skill2") > 0; rows.push(`<div class="wr skill ${on ? "on" : "off"}">◇ <span class="tx2">${tx.s2}${on ? "" : " · " + t("s2_tal")}</span></div>`); }
      rows.push(`<div class="wr skill note"><span class="tx2">${t("soul_tip")}</span></div>`);
      for (const [ai, a] of (G.BOSSES[o.id].aw || []).entries()) { const on = ai < G.awTier(o); rows.push(`<div class="wr skill ${on ? "on" : "off"}">${on ? "★" : "☆"} <span class="tx2">${t("aw_lv", { n: a.lv })}${a.human ? " · " + t("human") : ""}：${sayText(a.say, G.bossMax(o).pow)}</span></div>`); }
    } else {
      base = kind === "item" ? itemText(o) : (() => { const tx = mobText(o); rows.push(`<div class="wr skill intrinsic"><span class="tx2">${tx.skill}</span></div>`); if (tx.innate) rows.push(`<div class="wr skill innate">◆ <span class="tx2">${tx.innate}</span></div>`); return tx.stat; })();
      const formRows = [];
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
          formRows.push(`<div class="wr skill ${open ? "" : "off"}">${on ? "◆" : "◇"} <span class="tx2">${nm}${prog ? " · " + prog : ""}${f.say ? "<br><small>" + sayText(f.say) + "</small>" : ""}</span>${btn}</div>`);
        }
      }
      if(mode!=="compare" && gpick && affSel!=null && slotAt(o,affSel)) tray=glyphTray(o,affSel);
      if(mode==="edit" && (formRows.length>1 || B.mob_roster)) tail=formRows.join("");
      if(mode!=="edit" && placed && !tray && G.usedSockets(o)<G.socketsOf(o)) tail+=quickSock(o);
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
      if (!lead.includes("data-btree")) left += `<button class="gold" data-btree="${o.uid}">${t("btal_open", { n: G.bossTalPoints(o) })}</button>`;
      right = placed ? `<button data-off="boss:${o.uid}">${t("remove")}</button>` : "";
      if (placed && !lead) right += `<button class="gold" data-goslot="boss:${placed.fi}:0">${t("wk_go", { n: st.floors[placed.fi].depth })}</button>`;
    } else {
      const cs = affSel != null ? slotAt(o, affSel) : null;
      if (cs && cs.rune) left = `<button class="gold ${gpick ? "on" : ""}" data-gpick="1">${t("gl_swap")}</button>`;
      else if (cs) left = `<button class="wide gold ${gpick ? "on" : ""}" data-gpick="1">${t("gl_sock")}</button>`;
      if (G.ilvlUpCost(o)) left += cost(G.ilvlUpCost(o), `data-ilvl="${o.uid}"`, t("ilvl_up", { n: G.ilvlTarget(), c: nf(G.ilvlUpCost(o)) }), cs ? "" : "gold wide");
      const sv = kind === "item" ? G.scrapValue(o) : G.scrapMobValue(o);
      const why = placed ? t("why_placed") : o.lock ? t("why_locked") : kind === "item" && G.ITEMS[o.id].unique ? t("unique") : "";
      right = `<button data-lock="${o.uid}">${o.lock ? t("unlock") : t("lock")}</button>` + (placed ? "" : `<button data-junk="${o.uid}">${o.junk ? t("junk_off") : t("junk_on")}</button>`) + (placed && lead ? "" : placed ? `<button class="gold" data-goslot="${kind}:${placed.fi}:${placed.si}">${t("wk_go", { n: st.floors[placed.fi].depth })}</button>` : why ? `<button disabled>${why}</button>` : armed("s:" + o.uid) ? `<button class="arm" data-${kind === "item" ? "scrap" : "scrapm"}="${o.uid}">${t("scrap_confirm")}</button>` : `<button data-${kind === "item" ? "scrap" : "scrapm"}="${o.uid}">${t("scrap", { n: dIco + nf(sv) })}</button>`);
    }
    if(kind==="boss") rows.unshift(`<div class="wr skill">${G.bossSoulsNeed(o)===Infinity?t("max"):t("boss_xp",{n:o.xp||0,need:G.bossXpNeed(o)})+" · "+t("souls_pool",{n:st.souls||0})}</div>`);
    if (!placed && !lead && ui.tab==="bag") lead=`<button class="gold main" data-arrange="${kind}:${o.uid}">${t("v_deploy")}</button>`;
    // 每张卡只强调一个动作。上阵优先，其次是当前孔位。
    const secondary = buttons => buttons.replace(/\bgold\b/g, "");
    if (lead.includes("gold")) { left=secondary(left); right=secondary(right); }
    else if (left.includes("gold")) right=secondary(right);
    const note = kind === "item" ? `${t("trig", { n: nf(o.trig) })} · ${t("earned", { n: nf(o.earned) })}` : kind === "mob" ? t("earned", { n: nf(o.earned) }) : "";
    if(mode==="edit") tail+=(note?`<div class="wk-note">${note}</div>`:"")+extra;
    const actions=tray?"":mode==="edit"?lead+left+right:lead+(kind==="boss"?"":`<button class="sm" data-do="forge" data-u="${kind}:${o.uid}">${t("wk_open_store")}</button>`);
    return h(DetailCard,{key:o.uid,kind,o,mode,comparison,base,rows:rows.join(""),tail,tray,actions});
  }
  let qsHover = null;
  document.addEventListener("pointerover", e => {
    if (e.pointerType !== "mouse") return;
    const r = e.target.closest && e.target.closest("[data-qsh]"), v = r ? +r.dataset.qsh : null;
    if (v !== qsHover && (r || !e.target.closest?.(".qs"))) { qsHover = v; dirty = true; }
  }, true);
  // 详情里的词条句（只读）
  function sockInline(o) {
    return o.lines?.length ? `<span class="sock-in">${slotHead()}${o.lines.map((ln,i)=>slotRow(o,ln,i)).join("")}</span>` : "";
  }
  // 层主页直接镶嵌：列能放进第一个空位的符文，点一下放上
  function quickSock(o) {
    const out = [], open = openN(o);
    let free = null;
    (o.lines || []).forEach((ln, li) => { for (let p = 0; p < open && free == null; p++) if (!(ln[LPOS[p]] || {}).rune) free = li * 3 + p; });
    if (free == null) return "";
    const fit = glyphs().slice().sort((a, b) => (b.t || 1) - (a.t || 1));
    for (const gl of fit) {
      const trait = gl.talent == null ? "" : " · " + t("trait_name_" + gl.talent);
      const e = slotEff({ rune: gl }, free % 3);
      out.push(`<button class="qs-r${qsHover === gl.uid ? " hv" : ""}" data-qsh="${gl.uid}" data-lsock="${o.uid}:${gl.uid}:${free}">${kitMarkup(CardMini,{gl})}${rarityText(gl.t)}<span class="qs-tx">${glyphName(gl)}${trait}：${posText(free % 3, e, o)}</span></button>`);
    }
    return out.length ? `<div class="qs-h">${t("qs_h2", { pos: t("line.pos_" + LPOS[free % 3]), n: Math.floor(free / 3) + 1 })}</div><div data-shelf="glyph" class="qs">${out.join("")}</div>` : `<div class="qs-h dim">${t("qs_none")}</div>`;
  }


  // 升阶只在确认时提交实例编号。战斗继续，提交时由规则层重新检查孔位、材料、费用。
  function runeTrait(gl) {
    return gl.talent == null ? "" : t("trait_" + gl.talent, { s:B.glyph_window, n:Math.round(B.glyph_bonus * 100) });
  }
  function protectedRune(gl) {
    return gl.lock || (S().presets || []).some(p => p?.runes?.some(r => r.glyph == null ? r.id === gl.id && r.t === gl.t : r.glyph === gl.uid));
  }
  function refineButton(gl, uid = 0, k = 0) {
    return gl.t >= G.tierMax() ? '<button disabled>' + t("gl_top") + '</button>'
      : `<button data-refine="${gl.uid}:${uid}:${k}">${t("refine")}</button>`;
  }
  // 提升稀有度以后：换上新目标，或保留原目标。关掉不算选，下次提升前再问
  function aimDialog(gl) {
    const panel = document.createElement("dialog");
    panel.className = "refinery";
    panel.innerHTML = `<header>${kitMarkup(CardMini,{gl})}<b>${affixFace(gl)}　${rarityText(gl.t)}</b><button data-back>✕</button></header>
      <section><small>${t("aim_old")}</small><div>${aimText(gl.aim)}</div><small>${t("aim_new")}</small><div>${aimText(gl.offer)}</div></section>
      <footer><button data-aim="0">${t("aim_keep")}</button><button class="gold" data-aim="1">${t("aim_take")}</button></footer>`;
    panel.onclick = e => {
      const button = e.target.closest("button");
      if (!button) return;
      if (button.dataset.aim) { G.takeAim(gl.uid, button.dataset.aim === "1"); save(); dirty = true; }
      panel.close();
    };
    panel.onclose = () => panel.remove();
    panel.onkeydown = e => e.stopPropagation();
    document.body.append(panel); panel.showModal();
  }
  function refineDialog(key) {
    const [uid, gear, k] = key.split(":").map(Number);
    const o = gear ? G.findGear(gear) : null;
    const gl = gear ? o && slotAt(o, k)?.rune : findGlyph(uid);
    if (!gl || gl.uid !== uid) return toast(t("refine_changed"));
    if (gl.offer) return aimDialog(gl);
    const cost = B.glyph_dust * gl.t ** 2, need = B.glyph_points;
    const points = g => 2 - (gl.t - g.t) + Number(g.id === gl.id);
    const options = glyphs().filter(g => g.uid !== uid && !protectedRune(g) && [0,1].includes(gl.t - g.t))
      .sort((a,b) => points(b) - points(a) || a.uid - b.uid);
    const chosen = new Set(), panel = document.createElement("dialog");
    const next = { ...gl, t:gl.t+1, v:gl.t+1 };
    const base = gear ? posText(k%3,slotEff({...slotAt(o,k),rune:null},k%3),o) : "";
    const where = gear ? nameOf(G.findItem(gear) ? "item" : "mob", o) + " · " + t("refine_slot", {n:Math.floor(k/3)+1,pos:t("line.pos_"+LPOS[k%3])}) : t("tab_glyph");
    const preview = g => gear ? posText(k%3, slotEff({ ...slotAt(o,k), rune:g },k%3), o) : runeText(g);
    panel.className = "refinery";
    panel.innerHTML = `<header>${kitMarkup(CardMini,{gl})}<b>${affixFace(gl)}　${rarityText(gl.t)} → ${rarityText(next.t)}</b><button data-back>✕</button></header>
      <small>${where}</small><section>${preview(gl)}<div>↓　${preview(next)}</div>${base ? `<small>${t("empty_socket")} · ${base}</small><br>` : ""}${runeTrait(gl)}</section>
      <header><b>${t("refine_material")}</b><strong></strong></header>
      <article>${options.map(g=>kitMarkup(GlyphCell,{gl:g,points:points(g),sel:false})).join("") || t("refine_empty")}</article>
      <small>${t("refine_note")}</small><footer>${dIco}${nf(cost)} / ${nf(S().dust)}<button data-back>${t("cancel2")}</button><button class="gold" data-confirm></button></footer>`;
    const confirm = panel.querySelector("[data-confirm]");
    function sync() {
      const total = options.reduce((s,g) => s + (chosen.has(g.uid) ? points(g) : 0), 0);
      panel.querySelector("strong").textContent = t("refine_total",{n:total,m:need});
      panel.querySelectorAll("[data-mat]").forEach(b => {
        const on = chosen.has(+b.dataset.mat);
        b.setAttribute("aria-pressed", String(on));
        b.classList.toggle("sel",on);
        b.disabled = !on && total >= need;
      });
      confirm.disabled = total < need || S().dust < cost;
      confirm.textContent = total < need ? t("refine_short",{n:need-total}) : S().dust < cost ? t("short_dust",{n:nf(cost-S().dust)}) : t("refine_ok");
    }
    panel.onclick = e => {
      const button = e.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-back")) return panel.close();
      if (button.dataset.mat) {
        const u = +button.dataset.mat;
        if (!chosen.delete(u)) chosen.add(u);
        sync();
      } else if (button === confirm) {
        const r = G.refine(uid,gear,k,[...chosen]);
        panel.close();
        if (r.ok) save();
        // 牌桌在前面时由牌桌问（状态机 offer），旧页面在这里问
        const up = r.ok && !cardBridge?.active && (gear ? slotAt(G.findGear(gear), k)?.rune : findGlyph(uid));
        if (up?.offer) aimDialog(up);
        toast(r.ok ? t("gl_merged",{ name:affixFace(gl),t:runeRarity(next.t) }) : t("refine_changed"));
        dirty = true;
      }
    };
    panel.onclose = () => panel.remove();
    panel.onkeydown = e => e.stopPropagation();
    sync(); document.body.append(panel); panel.showModal();
  }
  document.addEventListener("wheel",e=>{
    const tray=e.target.closest?.(".wk-pick");
    if(!tray || e.ctrlKey || e.deltaX || tray.scrollWidth<=tray.clientWidth) return;
    tray.scrollLeft+=e.deltaY*(e.deltaMode===1?16:1);
    e.preventDefault();
  },{passive:false});
