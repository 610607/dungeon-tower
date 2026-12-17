  function Tree({ nodes, o }) {
    // 详情和余额独立刷新。只要可见节点、等级、解锁状态和价格不变，就复用上次的树。
    const state = new Map();
    const signature = nodes.map(({ id }) => {
      const lv = o.lv(id), st = o.st(id);
      const price = o.cost && (st === "can" || st === "open") ? nf(o.cost(id)) : "";
      state.set(id, { lv, st, price });
      return id + ":" + lv + ":" + st + ":" + price;
    }).join("|");
    return useMemo(() => drawTalentTree(nodes, o, state), [signature, o.sel, o.root, o.attr, o.gap, o.revision, PHONE()]);
  }
  function drawTalentTree(nodes, o, state) {
    const U = o.spacing || Math.round((PHONE() ? 44 : 58) * (o.gap || 1)), V = o.row || U, N = PHONE() ? 40 : 44;
    const all = [{ id: "root", pos: [0, 0] }, ...nodes];
    const xs = all.map(n => n.pos[0]), ys = all.map(n => n.pos[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), W = (Math.max(...xs) - x0 + 1) * U, H = (Math.max(...ys) - y0 + 1) * V;
    const points = new Map(all.map(n => [n.id, [(n.pos[0] - x0 + .5) * U, (n.pos[1] - y0 + .5) * V]]));
    const P = id => points.get(id);
    const box = (id, markup, cls, at) => { const [x, y] = P(id); return html`<${Raw} as="button" key=${id} class=${`tn ${cls}`} ...${at} style=${`left:${x - N / 2}px;top:${y - N / 2}px;width:${N}px;height:${N}px`} markup=${markup} />`; };
    const edges = { "":"", open:"", on:"" };
    for (const [a,b] of o.edges || treeEdges(nodes)) {
      const lit = (a === "root" || state.get(a).lv > 0) && state.get(b).st !== "locked";
      edges[state.get(b).lv > 0 && (!o.edges || lit) ? "on" : lit ? "open" : ""] += `M${P(a)}L${P(b)}`;
    }
    return html`<div class="tree" style=${`width:${W}px;height:${H}px`}><svg width=${W} height=${H}>${Object.entries(edges).map(([cls,d]) => d && html`<path class=${cls} d=${d} fill="none" />`)}</svg>${box("root", o.root, "root", {})}${nodes.map(n => {
      const { st, lv, price } = state.get(n.id);
      return box(n.id, `${icon(o.ic(n.id), "")}${lv ? `<i>${lv}</i>` : ""}${price ? `<s>${price}</s>` : ""}${o.caption ? o.caption(n) : ""}`, `b-${n.branch} ${st}${o.mark ? o.mark(n) : ""}${lv ? " learned" : ""}${o.sel === n.id ? " sel" : ""}`, { [o.attr]: n.id, title: o.name(n.id), "aria-label":o.name(n.id), "aria-pressed":String(o.sel === n.id) });
    })}</div>`;
  }
  function TalentPane({ nodes, o, modal, children }) {
    return html`<div class=${modal ? "tpage modal-t" : "tpage"}><div class="tzoom">
      <button class="sm" aria-label=${t("spec_minus")} data-tz="-1">－</button><button class="sm" aria-label=${t("spec_plus")} data-tz="1">＋</button>
    </div><div class="twrap"><${Tree} nodes=${nodes} o=${o} /></div>${children}</div>`;
  }
  function TalentDetail({ node, art, name, branch, lv, desc, note, reqs, locked, action, can, cost, levels, children }) {
    return html`<div class=${"tdet b-" + node.branch}>
      <div class="tdet-h"><${Icon} k=${art} /><div><b>${name}</b><div class="small">${levels || `${branch} · ${t("rune_lv", { n:lv, m:node.max })}`}</div></div></div>
      <div class="tdet-d">${desc}</div>
      ${note && html`<div class="small dim">${note}</div>`}
      ${reqs && html`<div class="tdet-req">${reqs}</div>`}
      ${locked && html`<div class="tdet-req">${locked}</div>`}
      <div class="tdet-f">${children || (lv >= node.max ? html`<button disabled>${t("rune_max")}</button>`
        : html`<button class=${can ? "gold" : ""} ...${{ [action]:node.id }} disabled=${!can}>${cost}</button>`)}</div>
    </div>`;
  }
  function RuneDetail({ r }) {
    const st = S(), stat = G.statOf(r.id), lv = G.nodeLv(r.id), cost = G.runeCost(r.id), reqOk = G.runeReqOk(r.id), can = G.canBuyRune(r.id);
    const reqs = !reqOk && r.req ? Object.entries(r.req).filter(([k, n]) => G.nodeLv(k) < n).map(([k, n]) => t("rune_req", { name: runeName(k), n })).join(" · ") : "";
    const tot = G.runeLv(stat), totMax = G.statMax(stat);
    const desc = t("rune_desc." + stat, { p: Math.round((r.step || 0) * 100), n: r.step || 1, k: r2(1 + G.statSum(stat)), s: Math.round(G.statSum(stat) * 100) });
    return h(TalentDetail, {
      node:r, art:"icon.t." + stat, name:runeName(r.id), branch:t("rune_branch." + r.branch), lv, desc, reqs,
      note:totMax > r.max && t("rune_stat_tot", { n:tot, m:totMax }),
      locked:!G.runeOpen(r.id) && t("rune_open_need", { name:t("region." + r.open) }),
      action:"data-rune", can, cost:can || !reqOk ? t("tal_buy", { c:nf(cost) }) : t("short_magic", { n:nf(cost - st.magic) })
    });
  }
  function RunePage() {
    // 没开放的地区段不画（#646）：开了新区，树上才长出新的一段
    const st = S(), nodes = (DATA.runes || []).filter(r => G.runeOpen(r.id));
    const totalLv = nodes.reduce((a, r) => a + G.nodeLv(r.id), 0);
    const stOf = id => { const r = G.RUNES[id]; return G.nodeLv(id) >= r.max ? "max" : !G.runeReqOk(id) || !G.runeOpen(id) ? "locked" : G.canBuyRune(id) ? "can" : "open"; };
    if (!ui.runeSel || !nodes.some(r => r.id === ui.runeSel)) ui.runeSel = (nodes.find(r => stOf(r.id) === "can") || nodes[0]).id;
    const o = { lv: G.nodeLv, st: stOf, ic: id => "icon.t." + G.statOf(id), name: runeName, cost: G.runeCost, attr: "data-tnode", gap: 1.5, sel: ui.runeSel, root: icon("icon.t.root") };
    return html`<div class="rune-bar"><b>${t("tab_rune")}</b><span class="small">${t("rune_total", { n: totalLv })} · ${t("magic")} ${nf(st.magic)}</span><button class="sm" data-reset="1">${t("reset")}</button></div>
      <${TalentPane} nodes=${nodes} o=${o}><${RuneDetail} r=${G.RUNES[ui.runeSel]} /></${TalentPane}>`;
  }
