  // ---------- 文本工具 ----------
  const regionName = id => t("region." + id);
  function opNum(op, sc) {
    const R = G.region();
    if (op.hit === "gold" || op.hit === "oil") return Math.round(op.n * sc * R.bounty / 5);
    if (op.hit === "poison") return Math.round(op.n * sc);
    return Math.round(op.n * sc * G.pw());
  }
  function fxText(list, sc, it) {
    const parts = [];
    for (const op of list || []) {
      if (op.if) {
        const th = fxText(op.then, sc, it), el = fxText(op.else, sc, it);
        parts.push(t("fx.if", { cond: kwSt(op.if) }) + th + (el ? "；" + t("fx.else") + el : ""));
        continue;
      }
      if (op.hit) {
        if (op.pct) parts.push(t(op.hit === "dark" ? "fx.pct_sp" : "fx.pct_hp", { tag: kwDmg(op.hit), n: Math.round(op.pct * 100) }));
        else parts.push(t("fx.hit", { tag: kwDmg(op.hit), n: opNum(op, sc) }));
        // 火、毒打中会叠层（垫场看这句知道在叠什么）
        const sk = { fire: "burn", poison: "poison" }[op.hit];
        if (sk && !op.pct) parts.push(kwStrip(t("fx.stack", { tag: kwSt(sk) })));
      }
      if (op.base_x) parts.push(t("fx.base_x", { n: op.base_x }));
      if (op.mult) parts.push(t("fx.mult", { n: r2(op.mult * Math.sqrt(sc)) }));
      if (op.bonus) parts.push(t("fx.bonus_" + op.bonus, { n: r2(it ? it.bonus || 0 : 0) }));
      if (op.mult_per_burn) parts.push(t("fx.mult_per_burn", { n: r2(op.mult_per_burn * Math.sqrt(sc)) }));
      if (op.fear_per_burn) parts.push(t("fx.fear_per_burn", { n: r2(op.fear_per_burn * sc * G.pw()) }));
      if (op.sac) parts.push(t("fx.sac", { n: op.sac }));
      if (op.double_poison) parts.push(t("fx.double_poison", { n: Math.round(op.double_poison * sc) }));
      if (op.items_again) parts.push(t("fx.items_again"));
      if (op.eat) parts.push(kwStrip(t("fx.eat", { tag: kwSt(op.eat), dmg: kwDmg({ burn: "fire", fear: "dark" }[op.eat] || op.eat), p: Math.round((op.pct || 1) * 100), n: op.n || 1 })));
      if (op.stun) parts.push(t("fx.stun", { n: op.stun }));
      if (op.tag) parts.push(kwStrip(t("fx.tag", { n: Math.round((op.n || 1) * sc), tag: kwSt(op.tag) })));
      if (op.emit) parts.push(t("fx.emit_" + op.emit));
      if (op.raise) parts.push(op.raise >= 9 ? t("fx.raise_all") : t("fx.raise", { n: op.raise }));
      if (op.heal) parts.push(t(op.heal === "sp" ? "fx.heal_sp" : "fx.heal_hp", { n: Math.round((op.n || 0.1) * 100) }));
    }
    return parts.join("，");
  }
  // 句子：什么时候、对谁、条件、做什么（tower.json 的 say）
  function sayText(says, sc) {
    return (says || []).map(sy => {
      const at = t("say.at_" + sy.at + (sy.self && LOC.say["at_" + sy.at + "_self"] ? "_self" : ""), { n: sy.nth || "" });
      const who = sy.who && LOC.say["who_" + sy.who] && t("say.who_" + sy.who) ? kw("at", "who_" + sy.who, t("say.who_" + sy.who)) : "";
      const cond = sy.if ? t("say.if", { cond: kwSt(sy.if) }) : sy.tag ? kwStrip(t("say.if_tag", { tag: kwSt(sy.tag) })) : "";
      const atK = at.replace(/[，：]$/, ""), atP = at.slice(atK.length);
      return (atK ? kw("at", sy.at, atK) + atP : at) + cond + who + fxText(sy.do, (sc || 1) * G.sayW(sy), null);
    }).join("。");
  }
  // 技能句子（冒险者和收编的部下通用）：给了 atk 写成数，没给写倍数
  function actText(acts, atk, elem, brief=false) {
    const move=(key,args)=>t((brief && LOC.move[key]?"move.":"act.")+key,args);
    return (acts || []).map(a => {
      const who = move("who_" + a.who);
      const at = move("at_" + a.at, { s: rt(a.s || 0) });
      const effect = a.do.map(op => {
        if (op.hit) { const e = op.hit === "own" ? elem : op.hit; return atk ? move("hit", { who, n: nf(Math.round(atk * (op.x || 1))), elem: kwDmg(e) }) : t("act.hit_x", { who, x: op.x || 1, elem: kwDmg(e) }); }
        if (op.heal) return t(op.heal === "sp" ? "act.heal_sp" : "act.heal_hp", { who, p: Math.round((op.n || 0.1) * 100) });
        if (op.haste) return move("haste", { who, p: Math.round(op.haste * 100), s: rt(op.s || 6) });
        if (op.self_burn) return t("act.self_burn", { n: op.self_burn });
        if (op.cover) return move("cover");
        if (op.taunt) return move("taunt");
        if (op.aim) return move("aim_" + op.aim);
        return "";
      }).filter(Boolean).join("，");
      return brief ? `<div class="pc-act"><span>${at}</span><span>${effect}</span></div>` : at+effect;
    }).join(brief?"":"。");
  }
  function kindAbility(k, atk, rar, brief=false) {
    const inn = rar ? (k.innate || []).slice(0, rar).flat() : [];
    let acts=(k.act || []).concat(inn);
    // 常驻槽（72-innate-slots）排前面；简版里和“攻击时打最高生命”重复的那条不再写一遍
    const dup=brief && acts.some(a=>a.at==="strike" && a.who==="top");
    acts=acts.filter(a=>a.at==="passive" && !(dup && a.do.some(op=>op.aim))).concat(acts.filter(a=>a.at!=="passive"));
    return actText(acts, atk, k.elem || "blade",brief) || t("act.none");
  }
  const advName = o => {
    if (!companyPreview && o?.nm != null && LOC.adv_names) return LOC.adv_names[o.nm % LOC.adv_names.length];
    const id = o?.visitorId ?? o?.vid ?? (o?.party ? o.id : 0);
    if (dolls.company && id > 0) {
      const index = (id-1) % dolls.company.length, round = Math.floor((id-1)/dolls.company.length);
      return dolls.company[index].name + (round ? " · "+(round+1) : "");
    }
    return o && o.nm != null && LOC.adv_names ? LOC.adv_names[o.nm % LOC.adv_names.length] : "";
  };
  // ---------- 词条句（73-target-slot.md）：每句三个位置 效果 · 目标 · 时机（存档键 do、cond、when） ----------
  const POS = ["do", "cond", "when"];
  const slotOf = (ln, p) => ln[POS[p]] || {};
  // 现在生效的值：盖着的符文，没有就是默认值
  const slotEff = (sl, p) => sl.rune ? { id: [sl.rune.id, sl.rune.aim, sl.rune.when][p], v: sl.rune.v || 1, rare: false, rune: sl.rune } : { id: sl.def || "", v: sl.dv || 1, rare: !!sl.rare, rune: null };
  const tierK = v => 1 + ((v || 1) - 1) * (B.tier_step ?? 0.25);
  // 这件的出手规模：道具按装备，部下按攻击 × mob_glyph_k
  function linePow(o) {
    if (o.kind && G.KINDS[o.kind]) return (o.atk || G.KINDS[o.kind].atk || 1) * (B.mob_glyph_k ?? 1);
    if (G.gearKind(o) === "mob") return G.mobMax(o).atk * (B.mob_glyph_k ?? 1);
    return G.pw() * G.itemSc(o) * (B.item_dmg_k ?? 1);
  }
  const EV_OF = id => t("ev." + id);
  // 伤害写成具体的数；符文还没镶上时不知道规模，写倍数
  const runeHit = (n, v, o) => o.loose ? Math.round((n || 1) * tierK(v) * 10) / 10 + "×" : Math.round((n || 1) * tierK(v) * linePow(o));
  // 目标：冒险者自己的句子，“冒险者”换成守方单位
  function aimText(id, o, brief) {
    const a = DATA.aims.find(x => x.id === id);
    return a ? t((brief ? "aim_brief." : "aim.") + id, { n: a.n || 1, foe: t(o?.kind && G.KINDS[o.kind] ? "line.foe_ours" : "line.foe_adv") }) : t("line.empty");
  }
  // 符文名：时机类·效果类
  const glyphName = gl => t("wc." + (gl.when === "pulse" ? "steady" : G.AFFIX[gl.when]?.wc)) + "·" + t("ec." + G.AFFIX[gl.id]?.ec);
  // 一个位置读成一句短话（不带位置名）
  function posText(p, e, o, brief=false) {
    const prefix=brief?"brief.":"line.";
    if (!e.id || e.id === "pulse") return p !== 2 ? t("line.empty") : t(o.loose ? "line.when_pulse" : o.kind || G.gearKind(o) === "mob" ? "line.when_none_mob" : "line.when_none_item");
    if (p === 1) return aimText(e.id, o, brief);
    if (e.rare) {
      const R = (G.RARE || {})[e.id] || {};
      return t("line.rare_" + e.id, { n: R.nth || (R.elem ? runeHit(R.n, e.v, o) : Math.max(1, Math.round((R.n || 1) * tierK(e.v)))) });
    }
    const A = G.AFFIX[e.id]; if (!A) return e.id;
    const tag = kwSt(e.id);
    if (p === 0) {
      if (A.fam === "event") return t(prefix + "do_event", { ev: EV_OF(e.id) });
      const n = (A.n || 1) * tierK(e.v);
      return A.elem ? t(prefix + (A.elem === "gold" ? "do_gold" : "do_hit"), { n: runeHit(A.n, e.v, o), elem: kwDmg(A.elem), tag }) : t(prefix + "do_tag", { n: Math.max(1, Math.round(n)), tag });
    }
    return A.fam === "event" ? t(prefix + "when_event", { ev: t("when_ev." + e.id) }) : t(prefix + "when_state", { tag });
  }
  // 一句词条句，按时机、目标、效果排
  const slotHead = () => `<span class="slot-matrix slot-head"><span></span>${[2,1,0].map(p=>`<span>${t("line.pos_"+POS[p])}</span>`).join("")}</span>`;
  function slotRow(o,ln,i,mark="") {
    const cells=[2,1,0].map(p=>{
      const e=slotEff(slotOf(ln,p),p);
      return `<span${e.rune?' class="slot-rune"':""}>${posText(p,e,o,true)}</span>`;
    });
    return `<span class="slot-matrix"><b>${["Ⅰ","Ⅱ","Ⅲ"][i]||i+1}</b>${cells.join("")}</span>${mark?`<small>${mark}</small>`:""}`;
  }
  // 开着的位置数（按稀有度）
  const openN = o => Math.min(3, (B.line_open || [])[Math.min((B.line_open || []).length - 1, rarOf(G.gearKind(o), o))] || 0);
  // 符文本身的三行
  function runeEffects(gl) {
    if (!G.AFFIX[gl.id]) return [];
    const o = { loose: true, lines: [], rar: 0, id: "" };
    return [2,1,0].map(p => ({ label: t("line.pos_" + LPOS[p]), text: posText(p, slotEff({ rune: gl }, p), o, true) }));
  }
  function runeText(gl) {
    return runeEffects(gl).map(e=>e.label+"："+e.text).join("<br>") || gl.id;
  }
  function itemText(it) {
    const d = G.ITEMS[it.id], role = d.role ? t("role." + d.role) + " · " : "";
    let s = role;
    if (d.fx && d.fx.length) s += t("fx.when_every", { s: rt(G.itemCd(it)) }) + fxText(d.fx, G.itemSc(it), it);
    if (d.say && d.say.length) s += (d.fx && d.fx.length ? "。" : "") + sayText(d.say, G.itemSc(it));
    if (d.seal) {
      s += (s ? "。" : "") + kwStrip(t("fx.seal", { tag: kwSt(d.seal) }));
      // 放的位置不生效时说原因：在最底层，或上面的层已经有一件
      const at = it.uid != null ? G.placeOf("item", it.uid) : null, fl = S().floors;
      const upper = at && fl.slice(0, at.fi).some(f => f.items.some(u => u != null && G.ITEMS[G.findItem(u)?.id]?.seal === d.seal));
      if (at && at.fi === fl.length - 1) s += "。" + t("fx.seal_bottom");
      else if (upper) s += "。" + t("fx.seal_upper");
    }
    return s;
  }
  // 一件装备的“签名”：本体数据 + 词条句做什么位读成的动作（给连锁页、词卡找来源）
  function gearSig(kind, o) {
    const ops = [];
    for (const ln of o.lines || []) {
      const e = slotEff(ln.do || {}, 0); if (!e.id) continue;
      if (e.rare) { const R = (G.RARE || {})[e.id] || {}; if (R.elem) ops.push({ hit: R.elem }); if (R.tag) ops.push({ tag: R.tag }); if (R.mul) ops.push({ tag: R.mul }); continue; }
      const A = G.AFFIX[e.id]; if (!A || A.fam !== "state") continue;
      ops.push(A.elem ? { hit: A.elem } : { tag: e.id });
    }
    const def = kind === "item" ? G.ITEMS[o.id] : kind === "mob" ? G.MOBS[o.id] : G.BOSSES[o.id];
    return JSON.stringify([def, kind === "mob" ? G.mobSays(o) : [], ops]);
  }
  // 旧名字留着：符文的说明和符文面
  const affixText = gl => runeText(gl);
  const affixFace = gl => gl ? glyphName(gl) + (gl.talent == null ? "" : "（" + t("trait_name_" + gl.talent) + "）") : "";
  // 相性（12-16 甲）：单位身上的 aff_<标签> 特质，加上本层层主领域给我方的那一种。返回标签 id 的集合
  function affTags(kind, o, fi) {
    const s = new Set();
    if (!o) return s;
    const tr = kind === "visitor" ? (o.traits || []) : kind === "mob" ? ((G.MOBS[(G.ownMob(o) || o).id] || {}).traits || []) : kind === "boss" ? ((G.BOSSES[o.id] || {}).traits || []) : [];
    for (const x of tr) if (x.startsWith("aff_")) s.add(x.slice(4));
    if (kind !== "visitor" && fi != null) {
      const f = S().floors[fi], b = f && f.boss != null ? G.findBoss(f.boss) : null;
      const im = b && !(b.revive > 0) && b.hp > 0 && ((G.BOSSES[b.id] || {}).domain || {}).immune;
      if (im) s.add(im);
    }
    return s;
  }
  // 特质说明：相性的数从标签表取（每层多少），别的照旧
  function traitDesc(x) {
    if (x.startsWith("aff_")) {
      const a = (G.TAGS[x.slice(4)] || {}).aff || {}, k = Object.keys(a)[0], v = a[k] || 0;
      return t("trait_desc." + x, { p: k === "coat" ? v : Math.round(v * 1000) / 10 });
    }
    return t("trait_desc." + x, { x: B.brave_sp });
  }
  const affNames = tr => (tr || []).filter(x => x.startsWith("aff_")).map(x => t("trait." + x)).join("、");
  function mobText(m) {
    const d = G.MOBS[m.id], mx = G.mobMax(m);
    if (d.from) { const o = G.ownMob(m), k = G.KINDS[d.from], r = rarOf("mob", o); return { stat: t("mob_stat", { hp: nf(mx.hp), atk: nf(mx.atk), aspd: rt(mx.aspd) }), skill: t("kind."+d.from) + " · " + kwDmg(d.elem) + " · " + kindAbility(k, mx.atk, 0), innate: r ? t("innate", { r: LOC.rar[r], d: actText((k.innate || []).slice(0, r).flat(), mx.atk, d.elem) }) : "" }; }
    const o = G.ownMob(m), f = G.formOf(o);
    const nm = (f ? t("form." + m.id + "_" + f.id) + " · " : "") + (d.role ? t("role." + d.role) + " · " : "");
    const inn = G.mobInnate(m), base = G.mobSays(m).slice(0, G.mobSays(m).length - inn.length);
    const af = affNames(d.traits);
    return { stat: t("mob_stat", { hp: nf(mx.hp), atk: nf(mx.atk), aspd: rt(mx.aspd) }) + (af ? " · " + af : ""), skill: nm + kwDmg(d.elem) + " · " + (base.length ? sayText(base) : t("mob_plain", { r: LOC.rar[1], d: sayText(d.say || []) })), innate: inn.length ? t("innate", { r: LOC.rar[rarOf("mob", o)], d: sayText(inn) }) : "" };
  }
  function bossText(b) {
    const d = G.BOSSES[b.id], mx = G.bossMax(b), s = G.pw();
    const aw = G.awOf(b), sk = (aw && aw.say) || d.say;
    const pas = LOC.boss_domain && LOC.boss_domain[b.id] ? t("boss_domain_h") + t("boss_domain." + b.id) : "";
    const s2 = d.skill2.say ? sayText(d.skill2.say, mx.pow) : t("boss_skill2." + d.skill2.id);
    const act = d.act ? "。" + actText(d.act, mx.atk, d.elem) : "";
    const af = affNames(d.traits);
    return { stat: t("boss_stat", { hp: nf(mx.hp), atk: nf(mx.atk), cd: rt(mx.cd) }) + (af ? " · " + af : ""), skill: (advName(b) ? advName(b) + " · " : "") + (aw ? t("aw_lv", { n: aw.lv }) + " · " : "") + sayText(sk, mx.pow) + act, pas, s2 };
  }
  function skillText(id) { const d = G.SKILLS[id]; return fxText(d.fx, 1, null) + " · " + t("t_s", { s: rt(d.cd) }); }
  const kindOf = { item: "items", mob: "mobs", boss: "bosses" };
  const findAny = (kind, uid) => kind === "item" ? G.findItem(uid) : kind === "mob" ? G.findMob(uid) : G.findBoss(uid);
  const itemKey = it => "item." + it.id;  // 传说道具不再换人物化身（设计者 12-16 甲，#219）
  function allyLook(kind, o) {
    if (kind === "mob") return costumeLook(kind, G.ownMob(o));
    if (kind === "boss") return costumeLook(kind, o);
    return null;
  }
  // 守方头像只走头像图集（portraits.json）一个入口：“谁.形态”，形态没定是 base。收编来的冒险者和图集里没有的照旧用纸娃娃拼
  function ptKey(kind, o) {
    if (!o || (kind !== "mob" && kind !== "boss")) return null;
    const u = kind === "mob" ? (G.ownMob(o) || o) : o;
    if (u.visitorId) return null;
    const k = u.id + "." + ((kind === "mob" && G.formIdOf(u)) || "base");
    return PTM.tiles[k] ? "pt." + k : null;
  }
  // 全身线冻结（美术 12-16）：大图也用头像放大，不再取全身（body 参数留着不用）
  const artOf = (kind, o, body = false) => ptKey(kind, o) || dolls.badge(allyLook(kind, o), false) ||
    (kind === "mob" ? mobKey(o) : kind === "boss" ? bossKey(o) : kind === "item" ? itemKey(o) : kind + "." + o.id);
  function portraitOf(kind, o) {
    const key = artOf(kind, o);
    if (key?.startsWith("party-") || key?.startsWith("pt.")) return key;
    const face = (kind === "boss" ? "boss." + o.id : key) + ".portrait";
    return LIBM[face] ? face : key;
  }
  function drawAlly(look, o, now, x, y, attack, hurt, engaged) {
    return dolls.actor(ctx, look, o, now, x, y, attack, hurt, ui.speed * TS, RM, acc, engaged);
  }
  // 符文沿用装备的六种稀有度，最高难度另有远古。存档仍从 1 编号。
  const runeRank = n => (n || 1) - 1;
  const runeRarity = n => LOC.rar[runeRank(n)] ?? t("rune_ancient");
  const rarityText = n => `<i class="tb rar${runeRank(n)}">${runeRarity(n)}</i>`;
  const nameOf = (kind, o) => {
    if (kind === "mob" && o.visitorId && advName(o)) return advName(o);
    if (kind === "mob") { const f = G.formIdOf(o); if (f) return t("form." + o.id + "_" + f); }
    return t((kind === "item" ? "item." : kind === "mob" ? "mob." : "boss.") + o.id);
  };
  const elemOf = (kind, o) => kind === "item" ? G.ITEMS[o.id].tag : kind === "mob" ? G.MOBS[o.id].elem : G.BOSSES[o.id].elem;
  const rarOf = (kind, o) => kind === "item" ? o.rar : kind === "mob" ? (o.rar ?? Math.min(LOC.rar.length - 1, (o.star || 1) - 1)) : (B.rar_unique ?? 3);

  let toastPlace = 0;
  // 仓库可见时借楼层摘要显示提示，保留卡牌和装备按钮的操作区。
  function placeToast(el) {
    // 桌面固定在顶栏中间（theme.css，#260），不跟着楼层摘要走
    if (matchMedia("(min-width:981px)").matches) {
      // 放进顶栏中间的空处（.spacer），不压开宝箱、魔石这些按钮；空处太窄就放到顶栏下面（12-18 自查）
      el.style.bottom = "";
      const gap = document.querySelector("#hud .spacer")?.getBoundingClientRect(), hud = $("hud").getBoundingClientRect();
      if (gap && gap.width >= 240) { el.style.left = Math.round(gap.left + gap.width / 2) + "px"; el.style.top = ""; el.style.maxWidth = Math.round(gap.width - 16) + "px"; }
      else { el.style.left = ""; el.style.top = Math.round(hud.bottom + 4) + "px"; el.style.maxWidth = ""; }
      return;
    }
    el.style.left = el.style.top = el.style.maxWidth = "";
    const grid = document.querySelector("#dk-grid, #hunt-grid");
    const head = document.querySelector(".dk-title");
    if (grid?.clientHeight && head?.clientHeight) {
      const rect = head.getBoundingClientRect();
      // 非固定定位的平板本就贴近战场下沿。
      if (rect.top >= 0 && rect.bottom <= innerHeight &&
          matchMedia("(max-width:760px)").matches) {
        el.style.bottom = Math.round(innerHeight - rect.bottom) + "px";
        return;
      }
    }
    if (!matchMedia("(max-width:760px)").matches) { el.style.bottom = ""; return; }
    let top = innerHeight;
    for (const b of document.querySelectorAll("#page-nav, .dk-bar, #page-body .wk-btns, #page-body .cb-btns")) {
      const r = b.getBoundingClientRect();
      if (r.height > 0 && r.bottom > innerHeight * 0.6 && r.top < top) top = r.top;
    }
    el.style.bottom = Math.max(0, Math.round(innerHeight - top + 6)) + "px";
  }
  function toast(msg, badge, captiveId) {
    const el = $("toast");
    el.classList.toggle("portrait", !!badge);
    el.textContent = msg;
    if (badge) {
      const pic = document.createElement("span");
      pic.className = "art-icon";
      pic.style.cssText = dolls.style(badge,48);
      el.prepend(pic);
    }
    if (captiveId) {
      const go=document.createElement("button");
      go.className="sm"; go.textContent=t("v_jail");
      go.onclick=()=>{
        el.classList.remove("on");
        if(cardBridge)cardHost.open('jail',{vid:captiveId});else openJail(captiveId);
      };
      el.append(go);
    }
    el.classList.add("on");
    placeToast(el);
    // 提示出来以后页面可能还在换（开层后跳到本层页、选中东西出详情条），在显示期间跟着挪
    clearInterval(toastPlace);
    toastPlace = setInterval(() => { if (!el.classList.contains("on")) clearInterval(toastPlace); else placeToast(el); }, 250);
    clearTimeout(toastTimer);
    // 字多就多停一会，试玩里长提示没读完就没了（#645）
    toastTimer = setTimeout(() => { el.classList.remove("on"); }, Math.min(5000, 2200 + Math.max(0, String(msg).length - 10) * 120));
  }
  function visitorRole(v) {
    if (v.contract) return t(v.target ? "v_target" : "v_escort");
    if (v.solo) return t("v_solo");
    return [t("v_paired", {n:S().parties.find(a=>a.id===v.party)?.vids.length||1}), v.detached ? t("v_split") : v.waiting != null ? t("v_wait") : ""].filter(Boolean).join(" · ");
  }
  function visitorLines(v) {
    return v.lines?.length ? slotHead()+v.lines.map((ln,i)=>slotRow(v,ln,i,i===v.lastLine?t("v_recent"):"")).join("") : "";
  }
  function visitorBehavior(v) {
    const p=G.DATA.personas.find(p=>p.id===v.persona);
    if (!p) return "";
    return v.solo && ["plain","brawler","cleric","wary"].includes(p.id) ? t("v_solo_hint") : t("persona_desc."+p.id,{n:p.leave_at||2});
  }
  function watchVisitor(v, look) {
    closeBp();
    const st=S(), k=G.KINDS[v.kind], cap=G.jailCap(), n=st.jail?.length || 0;
    const locked=v.leader && !st.open.includes(B.leader_unlock);
    const open=G.captureOpen(), eligible=open && !v.done && !locked && (!v.contract || v.target);
    const lowSp=v.sp*2<v.spMax, lowHp=v.hp*2<v.hpMax;
    const key=n>=cap?"v_full":lowSp&&lowHp?"v_both":lowSp?"v_hp":lowHp?"v_sp":"v_cond";
    const hint=eligible ? `<button class="sm pc-hint" data-kw="surrender:${k.ransom_x?"ransom":"unit"}">${t(key)} ?</button>` : "";
    $("mbox").innerHTML=`<div class="visitor-sheet pc-page">
      <article class="pc-card">${personCard(v,"wild",look,hint)}</article>
      ${eligible ? `<footer class="pc-foot"><div class="pc-buttons"><button class="gold" data-watch="${st.watch===v.id?0:v.id}">${t(st.watch===v.id?"v_clear":"v_watch")}</button>
      <button data-prison="1">${t("jail_h",{n,m:cap})}</button></div></footer>` : ""}</div>`;
    $("mbox").scrollTop=0;
    $("modal").classList.add("on");
  }
  const lastBump = new WeakMap();
  function bump(el, kind) {
    if (!el || RM || !el.animate) return;
    const now = performance.now(); if (now - (lastBump.get(el) || 0) < 160) return; lastBump.set(el, now);
    const kf = kind === "fire" ? [{ borderColor: "#6c5aa6" }, { borderColor: "#ffe08a" }, { borderColor: "#6c5aa6" }] :
      [{ transform: "scale(1)" }, { transform: "scale(1.06)", filter: "brightness(1.25)" }, { transform: "scale(1)" }];
    el.animate(kf, { duration: 220, easing: "ease-out" });
  }
  // 本层状态一句话：结论由核心算（G.floorStatus），这里只翻成文字
  function floorWhy(fl) {
    const r = G.floorStatus(S().floors.indexOf(fl)) || { kind: "bad", key: "why_bare" };
    return [r.kind, t(r.key, { s: r.s != null ? reviveTime(r.s) : "", n: r.n })];
  }
