  // 天赋：四条分支并排
  // ---------- 连线树（天赋页、首领天赋共用，照 TBH 的符文树：方块节点 + 连线，点节点看详情） ----------
  // nodes: [{id, branch, pos:[x,y], req}]；st(id) → "max" | "can" | "open" | "locked"；lv(id)；ic(id) 图标键
  function treeEdges(nodes) {
    const first = {}, out = [];
    for (const n of nodes) {
      const rq = n.req && Object.keys(n.req)[0];
      if (rq) out.push([rq, n.id]);
      else if (first[n.branch]) out.push([first[n.branch], n.id]);
      else out.push(["root", n.id]);
      if (!first[n.branch]) first[n.branch] = n.id;
    }
    return out;
  }
  const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  // 同一种加成拆成好几个节点时，名字后面带段号
  function runeName(id) {
    const r = G.RUNES[id], stat = G.statOf(id), seg = r && r.stat ? +id.slice(stat.length + 1) : 0;
    return seg ? t("rune_seg", { name: t("rune." + stat), n: ROMAN[seg] || seg }) : t("rune." + stat);
  }
  const pageRune = () => kitMarkup(RunePage, {});

  // 草稿、在用等级和退点预览都以核心返回为准。弹窗只保留选中项和换回确认。
  let specHost = null, confirmSpecSwap = false;
  const specName = id => t("btal." + id);
  function openBossTree(uid) {
    if (!G.findBoss(uid)) return;
    ui.btUid = uid; ui.btSel = null;
    confirmSpecSwap = false;
    specHost = document.createElement("div");
    specHost.className = "spec-editor";
    $("mbox").replaceChildren(specHost);
    $("modal").classList.add("on");
    renderBossTree();
  }
  function releaseSpec() {
    if (!specHost) return;
    mount(null, specHost);
    specHost.remove();
    specHost = null;
    ui.btUid = ui.btSel = null;
  }
  // 挂机时只看等级和全局奖励有没有变，点数仍由核心查询。
  function syncSpec(st) {
    if (!specHost?.isConnected) return;
    const b = G.findBoss(ui.btUid);
    if (!b || specHost.level !== b.lv || specHost.bonus !== st.bossPtBonus) renderBossTree();
  }
  function renderBossTree() {
    if (!specHost?.isConnected) return;
    const b = G.findBoss(ui.btUid);
    if (!b) { closeModal(); return; }
    specHost.level = b.lv; specHost.bonus = S().bossPtBonus;
    const v = G.specDraft(b);
    const selected = v.nodes.find(n => n.id === ui.btSel) || v.nodes.find(n => n.lv !== n.cur)
      || v.nodes.find(n => !n.why) || v.nodes[0];
    ui.btSel = selected.id;
    mount(h(SpecEditor, { b, v, selected, confirming:confirmSpecSwap }), specHost);
  }
  function specCommand(action) {
    const uid = ui.btUid, id = ui.btSel;
    if (!specHost?.isConnected || !G.findBoss(uid)) return;
    if (action === "swap" && !confirmSpecSwap && G.specDraft(G.findBoss(uid)).dirty) {
      confirmSpecSwap = true; renderBossTree(); return;
    }
    confirmSpecSwap = false;
    if (action === "keep") { renderBossTree(); return; }
    // 要选一个标签的节点（留手）：马上生效，不进草稿
    if (action.startsWith("pick:")) {
      if (G.specPick(uid, id, action.slice(5)).ok) { save(); dirty = true; }
      else toast(t("spec_failed"));
      renderBossTree(); return;
    }
    const commands = { add:G.specAdd, sub:G.specSub, undo:G.specUndo, cancel:G.specCancel,
      clear:G.specClear, apply:G.specApply, swap:G.specSwap };
    const cmd = commands[action];
    if (!cmd) return;
    const result = action === "add" || action === "sub" ? cmd(uid, id) : cmd(uid);
    if (result.ok) { save(); dirty = true; }
    else toast(t("spec_failed"));
    renderBossTree();
  }
  function specDescription(b, node) {
    const skill = node.id === "skill2" ? t("boss_skill2." + G.BOSSES[b.id].skill2.id) : "";
    const effect = node.say?.[0]?.do?.[0];
    const percent = effect?.pct ?? (effect?.pass ? effect.n : node.step);
    return t("btal_desc." + node.id, { s:skill, n:effect?.n ?? effect?.soul, p:(percent || 0) * 100 });
  }
  function SpecEditor({ b, v, selected, confirming }) {
    const definitions = new Map(G.bossTree(b).map(n => [n.id, n]));
    const extra = G.BOSSES[b.id].spec || [];
    // 六个入口排在根节点下方，交叉节点在下一排。只展开当前关注的交叉连线。
    const rows = [extra.filter(n => !n.any?.length), extra.filter(n => n.any?.length)];
    rows.forEach((row, y) => row.forEach((n, i) => definitions.set(n.id, {
      ...n, branch:"spec", pos:[i - (row.length - 1) / 2, y + 1]
    })));
    const nodes = v.nodes.map(n => ({ ...definitions.get(n.id), ...n }));
    const lookup = new Map(nodes.map(n => [n.id, n])), node = lookup.get(selected.id);
    const preview = node.lv ? G.specSubPreview(b, node.id) : null;
    const drops = preview?.ok ? preview.dropped : [];
    const related = new Set([...node.req.map(r => r.id), ...node.any]);
    const edges = [];
    for (const n of nodes) {
      if (!n.req.length && !n.any.length) edges.push(["root", n.id]);
      for (const r of n.req) edges.push([r.id, n.id]);
      for (const id of n.any) if (node.id === n.id || node.id === id) {
        edges.push([id, n.id]);
        if (node.id === id) related.add(n.id);
      }
    }
    const iconKey = id => "icon.bt." + id;
    const o = {
      attr:"data-bnode", sel:node.id, edges, spacing:PHONE() ? 52 : 74, row:PHONE() ? 68 : 80,
      lv:id => lookup.get(id).lv, name:specName, ic:iconKey,
      st:id => ({max:"max",req:"locked",points:"open"})[lookup.get(id).why] || "can",
      revision:nodes.map(n => n.cur).join(","),
      mark:n => (n.cur !== n.lv ? " changed" : "") + (drops.some(d => d.id === n.id) ? " dropping" : related.has(n.id) ? " linked" : ""),
      caption:n => `<span class="spec-caption">${specName(n.id)}</span>`,
      root:`<div class="art-icon" style="${artStyle(portraitOf("boss", b), PHONE() ? 32 : 40)}"></div>`
    };
    const item = r => t("spec_item", { name:specName(r.id), lv:r.lv });
    const reqs = [node.req.length ? t("spec_req", { list:node.req.map(item).join("、") }) : "",
      node.any.length ? t("spec_any", { list:node.any.map(specName).join("、") }) : ""].filter(Boolean).join(" · ");
    const refund = preview?.ok && t(drops.length ? "spec_drop" : "spec_refund", { n:preview.refund, list:drops.map(item).join("、") });
    const cost = node.why === "max" ? t("rune_max") : t("spec_add", { n:node.cost });
    const changed = nodes.filter(n => n.cur !== n.lv);
    const detail = html`<${TalentDetail} node=${node} name=${specName(node.id)} art=${iconKey(node.id)}
        levels=${t("spec_levels", node)} desc=${specDescription(b, node)}
        note=${node.why !== "req" && reqs} reqs=${node.why === "req" && reqs}
        locked=${node.why === "points" && t("spec_need", { n:node.cost })}>
      ${refund && html`<div class=${drops.length ? "spec-refund loss" : "spec-refund"}>${refund}</div>`}
      ${node.picks?.length && html`<div class="spec-step">
        <span>${t("spec_pick")}</span>
        <div class="seg wrap" role="group" aria-label=${t("spec_pick")}>${node.picks.map(id =>
          html`<button key=${id} class=${(node.pick || node.picks[0]) === id ? "on" : ""} aria-pressed=${(node.pick || node.picks[0]) === id} data-spec=${"pick:" + id}>${t("cond." + id)}</button>`)}</div>
      </div>`}
      <div class="spec-step">
        <button data-spec="sub" disabled=${!preview?.ok}>${t("spec_sub")}</button>
        <button data-spec="add" disabled=${!!node.why}>${cost}</button>
      </div>
    </${TalentDetail}>`;
    return html`<div class="mhead">
        <h2>${t("btal_t", { name:nameOf("boss", b), lv:b.lv })}</h2>
        <strong aria-live="polite">${t("spec_points", v)}</strong>
        <button class="sm" data-close="1" aria-label=${t("close")}>✕</button>
      </div>
      <${TalentPane} nodes=${nodes} o=${o} modal>${detail}</${TalentPane}>
      <div class="spec-status" role="status">
        <b>${t(v.dirty ? "spec_edit" : "spec_same")}</b>
        ${v.dirty && html`<span>${changed.map(n => specName(n.id) + " " + n.cur + "→" + n.lv).join(" · ")}</span>`}
      </div>
      ${confirming ? html`<div class="spec-tools confirm">
        <span>${t("spec_confirm")}</span>
        <button data-spec="keep">${t("spec_no")}</button>
        <button class="danger" data-spec="swap">${t("spec_yes")}</button>
      </div>` : html`<div class="spec-tools">
        <button data-spec="undo" disabled=${!v.undo}>${t("spec_undo")}${v.undo ? " " + v.undo : ""}</button>
        <button data-spec="clear" disabled=${!nodes.some(n => n.lv)}>${t("spec_clear")}</button>
        <button data-spec="cancel" disabled=${!v.dirty && !v.undo}>${t("spec_cancel")}</button>
        <button data-spec="swap" disabled=${!v.prev}>${t("spec_swap")}</button>
        <button class=${v.dirty ? "gold" : ""} data-spec="apply" disabled=${!v.dirty}>${t("spec_apply")}</button>
      </div>`}`;
  }
