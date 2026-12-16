  // ---------- 词牌和小卡（#50） ----------
  // 词牌：伤害类型（实心）、状态（描边，预备加白框）、反应（色块）、时机（虚线）、层上的痕（冰蓝点线）。
  // 全游戏同一个样子：说明文字先出词牌再拼句子。桌面悬停出小卡，停约 1 秒锁定，可以移进去看里面的词；
  // 手机点一下从底部出卡，带返回。小卡只写效果一句加“本层来源”。
  const ST_COL = { burn: "#ff8338", poison: "#7fd44a", oil: "#c8a070", laden: "#ebb946", hurt: "#e8695c", fear: "#a382f0", ice: "#8fd3ff", maimed: "#e8695c", fear_half: "#a382f0", iced: "#8fd3ff", raid: "#ff5b49" };
  const kwCol = (k, id) => k === "dmg" ? ((G.DATA.hits || {})[id] || {}).color || "#b4b8c4"
    : k === "rx" ? (G.REACTIONS[id] || {}).color || "#ffe08a"
    : k === "mark" ? "#8fd3ff"
    : k === "st" ? ST_COL[id.replace(/_ready$/, "")] || "#c8bca8" : "#c8bca8";
  // 一块词牌（HTML）。k：dmg 伤害类型、st 状态、rx 反应、at 时机和对象、mark 痕
  function kw(k, id, label) {
    const ready = k === "st" && /_ready$/.test(id) ? " kw-ready" : "";
    return `<span class="kw kw-${k}${ready}" data-kw="${k}:${id}" style="--c:${kwCol(k, id)}">${label}</span>`;
  }
  // 文字表里的“[{tag}]”放进词牌以后去掉方括号
  const kwStrip = s => s.replace(/\[(<span class="kw[^>]*>[^<]*<\/span>)\]/g, "$1");
  const kwSt = id => kw("st", id, t("cond." + id));
  const kwDmg = id => kw("dmg", id, t("tag." + id));
  const kwRx = id => rxFound(id) ? kw("rx", id, t("reaction." + id)) : kw("rx", id, t("kw_unknown"));
  const rxFound = id => ((S().stat || {})["rx:" + id] || 0) > 0;
  // 反应的条件写成“火 + 沾油”；未发现的只露出一半
  function rxNeed(r, half) {
    const one = (id, at) => kwSt(id) + (at ? " " + t("kw_at", { n: at }) : "");
    const a = one(r.a, r.at_a), b = one(r.b, r.at_b);
    if (half) return a + " + " + t("kw_unknown");
    return a + " + " + b;
  }
  const rxFx = r => t("reaction_desc." + r.id, { harm: r.harm, mult: r.mult, fear: r.fear, burn: r.burn, harm_per: r.harm_per, mult_per: r.mult_per, fin: r.fin || r.base }).replace(/^.*?：/, "");
  // 本层哪几件提供这个词（伤害类型看件的标签、元素和附带词条；状态看句子里施加的）
  function kwSources(k, id, fi) {
    const fl = S().floors[fi]; if (!fl) return [];
    const stackOf = { burn: "fire", poison: "poison", oil: "oil" };
    const test = (js, own) => k === "dmg" ? own === id || js.includes(`"hit":"${id}"`) || js.includes(`"add_${id}"`)
      : k === "st" ? js.includes(`"tag":"${id}"`) || (stackOf[id] && (own === stackOf[id] || js.includes(`"hit":"${stackOf[id]}"`) || js.includes(`"add_${stackOf[id]}"`)))
      : k === "mark" ? js.includes(`"mark":"${id}"`) : false;
    const out = [];
    for (const u of fl.items) { const it = u && G.findItem(u); if (it && test(gearSig("item", it), G.ITEMS[it.id].tag)) out.push(nameOf("item", it)); }
    for (const u of fl.mobs) { const m = u && G.findMob(u); if (m && test(gearSig("mob", m), G.MOBS[m.id].elem)) out.push(nameOf("mob", m)); }
    const b = fl.boss && G.findBoss(fl.boss); if (b && test(JSON.stringify(G.BOSSES[b.id]), G.BOSSES[b.id].elem)) out.push(nameOf("boss", b));
    return [...new Set(out)];
  }
  // 小卡内容：{ name, kind, h }；没有可说的返回 null
  function kwCard(k, id) {
    const fi = ui.activeFi, rows = [];
    const srcRow = () => { const s = kwSources(k, id, fi); rows.push(`<div class="kw-src">${t("kw_src", { n: S().floors[fi] ? S().floors[fi].depth : 1 })}${s.length ? s.join("、") : t("kw_src_none")}</div>`); };
    const rxRows = list => { if (!list.length) return; rows.push(`<div class="kw-h">${t("kw_can")}</div>` + list.map(r => `<div class="kw-ln">${kwRx(r.id)} ${rxNeed(r, !rxFound(r.id))}</div>`).join("")); };
    if (k === "hud") return hudCard(id);
    if (k === "dmg") {
      rows.push(`<div>${t("kw_desc.dmg_" + id)}</div>`);
      { const st = { fire: "burn", poison: "poison", oil: "oil", ice: "ice", dark: "fear", blade: "hurt" }[id]; rxRows(G.DATA.reactions.filter(r => st && (r.a === st || r.b === st))); } srcRow();
      return { name: t("tag." + id), kind: t("kw_kind.dmg"), h: rows.join("") };
    }
    if (k === "st") {
      const base = id.replace(/_ready$/, ""), rp = G.TAGS[base + "_ready"];
      if (id !== base && rp && rp.prime) rows.push(`<div>${t("kw_desc.ready", { tag: kwSt(base), a: rp.prime[0], b: rp.prime[1], c: rp.prime[2] })}</div>`);
      else rows.push(`<div>${t("kw_desc.st_" + id)}</div>`);
      if (id === base && rp && rp.prime) rows.push(`<div class="kw-ln">${t("kw_ready_at", { tag: kwSt(base + "_ready"), a: rp.prime[0], b: rp.prime[1], c: rp.prime[2] })}</div>`);
      rxRows(G.DATA.reactions.filter(r => r.a === base || r.b === base)); { const s = kwSources(k, base, fi); rows.push(`<div class="kw-src">${t("kw_src", { n: S().floors[fi] ? S().floors[fi].depth : 1 })}${s.length ? s.join("、") : t("kw_src_none")}</div>`); }
      return { name: t("cond." + id), kind: t("kw_kind.st"), h: rows.join("") };
    }
    if (k === "rx") {
      const r = G.REACTIONS[id]; if (!r) return null;
      const found = rxFound(id);
      rows.push(`<div class="kw-ln">${rxNeed(r, !found)}${found ? " → " + rxFx(r) : ""}</div>`);
      rows.push(`<div class="kw-src">${found ? t("kw_fired", { n: nf((S().stat || {})["rx:" + id] || 0) }) : t("kw_rx_hidden")}</div>`);
      return { name: found ? t("reaction." + id) : t("kw_unknown"), kind: t("kw_kind.rx"), h: rows.join(""), c: r.color };
    }
    if (k === "mark") {
      const d = G.TAGS[G.DATA.tags.find(x => x.hold === "mark" && x.of === id)?.id] || {};
      rows.push(`<div>${t("kw_desc.mark_" + id, { s: d.secs || 6, n: d.max || 3 })}</div>`); srcRow();
      return { name: t("mark_" + id), kind: t("kw_kind.mark"), h: rows.join("") };
    }
    return null;
  }
  function kwCardHtml(b) {
    return `<div class="tth"><b style="border-left:5px solid ${b.c || "var(--c, #e0b02a)"};padding-left:5px">${b.name}</b><span class="tmk">${b.kind}</span></div><div class="ttb">${b.h}</div>`;
  }

  // 桌面：悬停小卡（照旧仓库 dungeon 版的 htip 栈）
  const TT_SHOW = 220, TT_LOCK = 1100, TT_GRACE = 260; let tts = [], ttMx = 0, ttMy = 0;
  const ttHover = matchMedia("(hover:hover) and (pointer:fine)").matches;
  function ttClose(from) { while (tts.length > from) { const q = tts.pop(); clearTimeout(q.st); clearTimeout(q.lt); if (q.el) q.el.remove(); } }
  function ttOpenAt(level, anchor) {
    ttClose(level);
    const [k, ...rest] = anchor.dataset.kw.split(":"), id = rest.join(":");
    const q = { anchor, rect: anchor.getBoundingClientRect(), key: anchor.dataset.kw, el: null, locked: false, out: 0 }; tts.push(q);
    q.st = setTimeout(() => {
      if (tts[level] !== q) return;
      const b = kwCard(k, id); if (!b) { ttClose(level); return; }
      const el = document.createElement("div"); el.className = "htip"; el.style.zIndex = 85 + level;
      el.innerHTML = `<i class="ttl" style="animation-duration:${TT_LOCK}ms"></i>` + kwCardHtml(b);
      document.body.appendChild(el); q.el = el;
      const r = q.rect, w = el.offsetWidth, h = el.offsetHeight; let x = r.left, y = r.bottom + 6;
      if (y + h > innerHeight - 6) y = r.top - h - 6;
      if (y < 6) { y = Math.max(6, Math.min(innerHeight - h - 6, r.top)); x = r.right + 8; if (x + w > innerWidth - 6) x = r.left - w - 8; }
      x = Math.max(6, Math.min(innerWidth - w - 6, x)); el.style.left = x + "px"; el.style.top = y + "px";
      q.lt = setTimeout(() => { if (tts[level] !== q) return; q.locked = true; el.classList.add("lock"); }, TT_LOCK);
    }, level ? 120 : TT_SHOW);
  }
  // 页面每隔一阵重画，词牌元素会换掉：按打开时记下的位置判断指针还在不在
  const ttIn = (r, pad = 2) => r && ttMx >= r.left - pad && ttMx <= r.right + pad && ttMy >= r.top - pad && ttMy <= r.bottom + pad;
  function ttTick() {
    let keep = -1; const now = performance.now();
    for (let i = tts.length - 1; i >= 0; i--) { const q = tts[i]; if (ttIn(q.rect) || (q.locked && q.el && ttIn(q.el.getBoundingClientRect()))) { keep = i; break; } }
    for (let i = tts.length - 1; i > keep; i--) { const q = tts[i]; if (!q.out) q.out = now; if (now - q.out > (q.locked ? TT_GRACE : 60)) ttClose(i); }
    for (let i = 0; i <= keep; i++) tts[i].out = 0;
  }
  if (ttHover) {
    document.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return; ttMx = e.clientX; ttMy = e.clientY;
      const a = e.target.closest && e.target.closest("[data-kw]");
      if (a) {
        const host = a.closest(".htip"), level = host ? tts.findIndex(q => q.el === host) + 1 : 0;
        if ((level === 0 || (tts[level - 1] && tts[level - 1].locked)) && !(tts[level] && tts[level].key === a.dataset.kw && (level || ttIn(tts[level].rect)))) ttOpenAt(level, a);
      }
      ttTick();
    }, true);
    setInterval(() => { if (tts.length) ttTick(); }, 120);
    document.addEventListener("pointerdown", e => { if (!(e.target.closest && e.target.closest(".htip"))) ttClose(0); }, true);
    addEventListener("wheel", e => { if (!(e.target.closest && e.target.closest(".htip"))) ttClose(0); }, { passive: true });
  }
  addEventListener("keydown", e => { if (e.key === "Escape" && tts.length) ttClose(0); }, true);

  // 手机（或没有悬停的设备）：点词牌从底部出卡，卡里的词再点叠一层，带返回
  let kwTrail = [];
  function kwSheet() {
    let el = document.getElementById("kwsheet");
    if (!kwTrail.length) { if (el) el.classList.remove("on"); return; }
    if (!el) { el = document.createElement("div"); el.id = "kwsheet"; document.body.appendChild(el); }
    const [k, ...rest] = kwTrail[kwTrail.length - 1].split(":"), b = kwCard(k, rest.join(":"));
    if (!b) { kwTrail.pop(); kwSheet(); return; }
    el.innerHTML = `<div class="kw-bar">${kwTrail.length > 1 ? `<button class="sm" data-kwback="1">${t("back")}</button>` : "<span></span>"}<button class="sm" data-kwx="1">✕</button></div>` + kwCardHtml(b);
    el.classList.add("on");
  }
  document.addEventListener("click", e => {
    const tgt = e.target.closest && e.target;
    if (!tgt) return;
    if (tgt.closest("[data-kwx]")) { kwTrail = []; kwSheet(); e.stopPropagation(); return; }
    if (tgt.closest("[data-kwback]")) { kwTrail.pop(); kwSheet(); e.stopPropagation(); return; }
    const a = tgt.closest("[data-kw]");
    if (!a || ttHover) { if (kwTrail.length && !tgt.closest("#kwsheet")) { kwTrail = []; kwSheet(); } return; }
    // 按钮里的词条字（词条位置、快捷镶嵌行）不当词条点：先让按钮本身起作用，不弹说明盖住卡上的按钮（Fable 12-16）
    if (a.parentElement && a.parentElement.closest("button") && !a.closest("#kwsheet")) return;
    const [k, ...rest] = a.dataset.kw.split(":");
    if (!kwCard(k, rest.join(":"))) return;
    e.stopPropagation(); e.preventDefault();
    if (!a.closest("#kwsheet")) kwTrail = [];
    kwTrail.push(a.dataset.kw); kwSheet();
  }, true);
