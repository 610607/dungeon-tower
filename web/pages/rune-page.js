  // ---------- 天赋页（#139 第 5 步） ----------
  // 连线树和详情。树的算法照旧用 talents.js 的 treeEdges（层主天赋弹窗也用老的 treeHtml）。
  // 换成组件以后同页重画只改变了的节点，树框不再整块换，滚动位置自己留着。和老的 pageRune() 逐个一致（kit-check 比）。
  // 老的 icon()（atlas.js）：32 格图标
  const Icon = ({ k }) => html`<div class="art-icon " data-k=${k} data-px="32" style=${artStyle(k, 32)}></div>`;
  function Tree({ nodes, o }) {
    const U = Math.round((PHONE() ? 44 : 58) * (o.gap || 1)), N = PHONE() ? 36 : 44;
    const all = [{ id: "root", pos: [0, 0] }, ...nodes];
    const xs = all.map(n => n.pos[0]), ys = all.map(n => n.pos[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), W = (Math.max(...xs) - x0 + 1) * U, H = (Math.max(...ys) - y0 + 1) * U;
    const P = id => { const n = all.find(m => m.id === id); return [(n.pos[0] - x0) * U + U / 2, (n.pos[1] - y0) * U + U / 2]; };
    const box = (id, markup, cls, at) => { const [x, y] = P(id); return html`<${Raw} as="button" key=${id} class=${`tn ${cls}`} ...${at} style=${`left:${x - N / 2}px;top:${y - N / 2}px;width:${N}px;height:${N}px`} markup=${markup} />`; };
    return html`<div class="tree" style=${`width:${W}px;height:${H}px`}><svg width=${W} height=${H}>${treeEdges(nodes).map(([a, b]) => {
      const [ax, ay] = P(a), [bx, by] = P(b), lit = (a === "root" || o.lv(a) > 0) && o.st(b) !== "locked";
      return html`<line x1=${ax} y1=${ay} x2=${bx} y2=${by} class=${o.lv(b) > 0 ? "on" : lit ? "open" : ""} />`;
    })}</svg>${box("root", o.root, "root", {})}${nodes.map(n => {
      const st = o.st(n.id), lv = o.lv(n.id);
      const price = o.cost && (st === "can" || st === "open") ? `<s>${nf(o.cost(n.id))}</s>` : "";
      return box(n.id, `${icon(o.ic(n.id), "")}${lv ? `<i>${lv}</i>` : ""}${price}`, `b-${n.branch} ${st}${o.sel === n.id ? " sel" : ""}`, { [o.attr]: n.id, title: o.name(n.id) });
    })}</div>`;
  }
  function RuneDetail({ r }) {
    const st = S(), stat = G.statOf(r.id), lv = G.nodeLv(r.id), cost = G.runeCost(r.id), reqOk = G.runeReqOk(r.id), can = G.canBuyRune(r.id), max = lv >= r.max;
    const reqs = !reqOk && r.req ? Object.entries(r.req).filter(([k, n]) => G.nodeLv(k) < n).map(([k, n]) => t("rune_req", { name: runeName(k), n })).join(" · ") : "";
    const tot = G.runeLv(stat), totMax = G.statMax(stat);
    const desc = t("rune_desc." + stat, { p: Math.round((r.step || 0) * 100), n: r.step || 1, k: r2(1 + G.statSum(stat)), s: Math.round(G.statSum(stat) * 100) });
    return html`<div class=${`tdet b-${r.branch}`}><div class="tdet-h"><${Icon} k=${"icon.t." + stat} /><div><b>${runeName(r.id)}</b><div class="small">${t("rune_branch." + r.branch)} · ${t("rune_lv", { n: lv, m: r.max })}</div></div></div>
      <div class="tdet-d">${desc}</div>${totMax > r.max ? html`<div class="small dim">${t("rune_stat_tot", { n: tot, m: totMax })}</div>` : null}${reqs ? html`<div class="tdet-req">${reqs}</div>` : null}${!G.runeOpen(r.id) ? html`<div class="tdet-req">${t("rune_open_need", { name: t("region." + r.open) })}</div>` : null}
      <div class="tdet-f">${max ? html`<button disabled>${t("rune_max")}</button>` : html`<button class=${can ? "gold" : ""} data-rune=${r.id} disabled=${!can}>${can || !reqOk ? t("tal_buy", { c: nf(cost) }) : t("short_magic", { n: nf(cost - st.magic) })}</button>`}</div></div>`;
  }
  function RunePage() {
    // 没开放的地区段不画（#646）：开了新区，树上才长出新的一段
    const st = S(), nodes = (DATA.runes || []).filter(r => G.runeOpen(r.id));
    const totalLv = nodes.reduce((a, r) => a + G.nodeLv(r.id), 0);
    const stOf = id => { const r = nodes.find(x => x.id === id); return G.nodeLv(id) >= r.max ? "max" : !G.runeReqOk(id) || !G.runeOpen(id) ? "locked" : G.canBuyRune(id) ? "can" : "open"; };
    if (!ui.runeSel || !nodes.some(r => r.id === ui.runeSel)) ui.runeSel = (nodes.find(r => stOf(r.id) === "can") || nodes[0]).id;
    const o = { lv: G.nodeLv, st: stOf, ic: id => "icon.t." + G.statOf(id), name: runeName, cost: G.runeCost, attr: "data-tnode", gap: 1.5, sel: ui.runeSel, root: icon("icon.t.root") };
    return html`<div class="rune-bar"><b>${t("tab_rune")}</b><span class="small">${t("rune_total", { n: totalLv })} · ${t("magic")} ${nf(st.magic)}</span><button class="sm" data-reset="1">${t("reset")}</button></div>
      <div class="tpage"><div class="tzoom"><button class="sm" data-tz="-1">－</button><button class="sm" data-tz="1">＋</button></div><div class="twrap"><${Tree} nodes=${nodes} o=${o} /></div><${RuneDetail} r=${nodes.find(x => x.id === ui.runeSel)} /></div>`;
  }
