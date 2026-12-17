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
  function openBossTree(uid) { ui.btUid = uid; ui.btSel = null; renderBossTree(); $("modal").classList.add("on"); }
  function renderBossTree() {
    const b = G.findBoss(ui.btUid); if (!b) return;
    const nodes = G.bossTree(b), pts = G.bossTalPoints(b);
    const stOf = id => G.btLv(b, id) >= G.btNode(b, id).max ? "max" : !G.bossTalReqOk(b, id) ? "locked" : G.canBossTal(b, id) ? "can" : "open";
    if (!ui.btSel || !nodes.some(n => n.id === ui.btSel)) ui.btSel = (nodes.find(n => stOf(n.id) === "can") || nodes[0]).id;
    const o = { lv: id => G.btLv(b, id), st: stOf, ic: id => "icon.bt." + id, name: id => t("btal." + id), attr: "data-bnode", gap: 1.35, sel: ui.btSel, root: `<div class="art-icon" style="${artStyle(portraitOf("boss", b), PHONE() ? 32 : 40)}"></div>` };
    const n = G.btNode(b, ui.btSel), lv = G.btLv(b, ui.btSel), can = G.canBossTal(b, ui.btSel);
    const reqs = !G.bossTalReqOk(b, ui.btSel) ? Object.entries(n.req || {}).map(([k, m]) => t("rune_req", { name: t("btal." + k), n: m })).join(" · ") : "";
    const sk = ui.btSel === "skill2" ? t("boss_skill2." + G.BOSSES[b.id].skill2.id) : "";
    const detail = h(TalentDetail, {
      node:n, art:"icon.bt." + n.id, name:t("btal." + n.id), branch:t("btal_branch." + n.branch), lv, reqs,
      desc:t("btal_desc." + n.id, { p: Math.round(n.step * 100), s: sk }),
      action:"data-btal", can, cost:pts ? t("btal_buy") : t("btal_nopt")
    });
    $("mbox").innerHTML = `<div class="mhead"><h2>${t("btal_t", { name: nameOf("boss", b), lv: b.lv })}</h2><button class="sm" data-close="1">✕</button></div>
      <div class="small" style="margin:-4px 0 8px">${t("btal_pts", { n: pts })} · ${t("souls_pool", { n: S().souls || 0 })}
      <button class="sm" data-btreset="1">${t("btal_reset")}</button></div>
      ${kitMarkup(TalentPane, { nodes, o, modal:true, children:detail })}`;
  }
