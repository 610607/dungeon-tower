  // ---------- 连锁页（#139 第 5 步） ----------
  // 全塔每层提供什么、触发什么、缺什么、带入下层什么。算法还在 web/ui/chain.js（层主页的连锁条、换装预览也用），
  // 词条（kwRx、kwSt 这些）还是字符串，用 Raw 包在最里一层的块上。和老的 pageChain() 逐个一致（kit-check 比）。
  const ChRow = ({ lab, children, markup }) => html`<div class="ch-row"><div class="ch-lab">${lab}</div>${markup != null ? html`<${Raw} as="div" class="ch-body" markup=${markup} />` : html`<div class="ch-body">${children}</div>`}</div>`;
  const ChNone = () => html`<span class="dim">${t("ch_none")}</span>`;
  // 一种反应还缺条件时：缺什么，仓库里能补上的装备和符文
  function chMissMarkup(r, miss, fi) {
    const fix = miss.flatMap(bagFor), goes = fix.map(x => `<button class="sm" data-chaingo="${x.kind}:${x.o.uid}:${fi}">${nameOf(x.kind, x.o)}</button>`).join("");
    const gl = {}; for (const g of S().glyphs || []) if (miss.includes(g.id)) gl[g.id] = (gl[g.id] || 0) + 1;
    const glh = Object.entries(gl).map(([id, n]) => `<button class="sm" data-chainfl="${fi}">${t("ch_glyph", { name: t("affix_name." + id), n })}</button>`).join("");
    return `${kwRx(r.id)} ${t("ch_miss", { what: miss.map(kwAny).join(" ") })}${fix.length || glh ? `<div class="ch-fix">${t("ch_bag")}${goes}${glh}</div>` : `<div class="ch-fix dim">${t("ch_bag_none")}</div>`}`;
  }
  function ChainFloor({ fi }) {
    const st = S(), fl = st.floors[fi], gives = floorGives(fi);
    const prevG = fi > 0 ? floorGives(fi - 1) : null, prevPrev = fi > 1 ? floorHave(fi - 1, floorGives(fi - 2), null) : null;
    const prevHave = prevG ? floorHave(fi - 1, prevG, prevPrev) : null;
    const have = floorHave(fi, gives, prevHave), lb = fl.boss && G.findBoss(fl.boss);
    const src = (m, k) => `<span class="ch-src">${m.get(k).join("、")}</span>`;
    const give = [...[...gives.dmg.keys()].map(k => kwDmg(k) + src(gives.dmg, k)), ...[...gives.st.keys()].map(k => kwSt(k) + src(gives.st, k))];
    const fired = [], idle = [];
    for (const r of G.DATA.reactions) {
      const total = (st.stat || {})[`rxf:${fi}:${r.id}`] || 0, rate = total ? rxRate(fi, r.id) : 0;
      if (total && rate > 0) { fired.push(html`<${Raw} class="ch-it ch-md" markup=${`${medal(r.id, rate)}<span>${kwRx(r.id)}<span class="ch-src">${rxNeed(r, false)}</span></span>`} />`); continue; }
      if (!rxFound(r.id)) continue;   // 未发现的不提示缺什么（配合由玩家自己发现）
      const miss = rxMissing(r, have, prevHave);
      idle.push(html`<${Raw} as="div" class="ch-miss" markup=${miss.length ? chMissMarkup(r, miss, fi) : `${kwRx(r.id)} ${t(total ? "ch_quiet" : "ch_ready")}`} />`);
    }
    const carry = ["burn", "poison"].filter(k => gives.st.has(k)).map(kwSt);
    if (have.has("hurt")) carry.push(kwSt("hurt_prev"));
    const roles = roleRows(fi);
    return html`<div class=${`ch-floor${fi === ui.activeFi ? " on" : ""}`}><div class="ch-head"><b class="flagx">${t("floor", { n: fl.depth })}</b> ${lb ? nameOf("boss", lb) : t("lm_none")}<span class="ch-dpm"><b>${nf(dmgRate(fi))}</b>${t("ch_per_min")}</span><button class="sm" data-chainfl=${fi}>${t("ch_open")}</button></div>
      <${ChRow} lab=${t("ch_give")}>${give.length ? give.map(m => html`<${Raw} class="ch-it" markup=${m} />`) : html`<${ChNone} />`}</${ChRow}>
      <${ChRow} lab=${t("ch_fired")}>${fired.length ? fired : html`<${ChNone} />`}</${ChRow}>
      ${idle.length ? html`<${ChRow} lab=${t("ch_idle")}>${idle}</${ChRow}>` : null}
      ${roles ? html`<${ChRow} lab=${t("ch_role")} markup=${roles} />` : null}
      ${fi < st.floors.length - 1 ? (carry.length ? html`<${ChRow} lab=${t("ch_carry")} markup=${carry.join(" ")} />` : html`<${ChRow} lab=${t("ch_carry")}><${ChNone} /></${ChRow}>`) : null}</div>`;
  }
  // 伤害来源：按反应分（核心记在 stat 的 rxd:反应），其余算“不靠反应”。strip = 总数下面那条分色条和图例
  function dmgSplit() {
    const stat = S().stat || {}; let all = 0, rx = 0; const by = [];
    for (const k in stat) {
      if (k.startsWith("rxd:")) { const id = k.slice(4), v = stat[k]; if (v > 0) { by.push([id, v]); rx += v; } }
      else if (/^dmg:(item|mob|boss|skill):/.test(k)) all += stat[k];
    }
    by.sort((a, b) => b[1] - a[1]);
    return { by, all, tot: all + rx };
  }
  const dmgCol = id => id.startsWith("consume_") ? "#ff8a3c" : (G.REACTIONS[id] || {}).color || "#ffc94a";
  function DmgShare() {
    const { by, all, tot } = dmgSplit(); if (!tot) return null;
    const pc = v => Math.round(v / tot * 100);
    const leg = by.slice(0, 4).filter(([id, v]) => !id.startsWith("consume_") && pc(v) > 0).map(([id, v]) => `<span class="ch-lg">${medal(id, 0)}${pc(v)}%</span>`).join("") + `<span class="ch-lg dim">${t("ch_dmg_plain")} ${pc(all)}%</span>`;
    return html`<div class="ch-share">${by.slice(0, 5).map(([id, v]) => html`<i style=${`width:${pc(v)}%;background:${dmgCol(id)}`}></i>`)}<i style="flex:1;background:#5a5eaa"></i></div><${Raw} as="div" class="ch-legend" markup=${leg} />`;
  }
  function DmgSources() {
    const { by, all, tot } = dmgSplit(); if (!tot) return null;
    const pc = v => Math.round(v / tot * 100);
    const bar = (lab, v, c) => html`<div class="ch-dm"><${Raw} class="ch-dl" markup=${lab} /><span class="ch-db"><i style=${`width:${pc(v)}%;background:${c}`}></i></span><b>${pc(v)}%</b></div>`;
    return html`<div class="ch-floor"><div class="ch-head"><b>${t("ch_dmg")}</b></div>${by.slice(0, 6).map(([id, v]) => bar(id.startsWith("consume_") ? t("fx_consume_tag", { k: "", tag: t("cond." + id.slice(8)) }).replace(/\s+/g, "") : kwRx(id), v, dmgCol(id)))}${bar(t("ch_dmg_plain"), all, "#5a5eaa")}</div>`;
  }
  function ChainPage() {
    const st = S(), stat = st.stat || {};
    const total = st.floors.reduce((a, _, fi) => a + dmgRate(fi), 0);
    const kinds = G.DATA.reactions.filter(r => stat["rx:" + r.id]).length, fired = st.floors.reduce((a, _, fi) => a + G.DATA.reactions.filter(r => rxRate(fi, r.id) > 0).length, 0);
    const top = html`<div class="ch-floor ch-top"><div class="ch-head"><span class="dim">${t("ch_total")}</span><span class="dim ch-meta">${t("ch_total_meta", { k: kinds, n: fired })}</span></div><div class="big48">${nf(total)}</div><${DmgShare} /></div>`;
    const wide = !PHONE();
    // 各层之间一个箭头；桌面左右分栏（设计者 12-14）：左边总数和伤害来源，右边各层并排，冒险者从左往右走
    const floors = st.floors.flatMap((_, fi) => [fi ? html`<div class="ch-down">${wide ? "▶" : "▼"}</div>` : null, html`<${ChainFloor} fi=${fi} />`]);
    if (wide) return html`<div class="chain chain-wide"><div class="ch-side">${top}<div class="ch-tip dim">${t("ch_tip_wide")}</div><${DmgSources} /></div><div class="ch-floors">${floors}</div></div>`;
    return html`<div class="chain">${top}<div class="ch-tip dim">${t("ch_tip")}</div>${floors}<${DmgSources} /></div>`;
  }
