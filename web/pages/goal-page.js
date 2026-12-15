  // ---------- 目标页（#139 第 5 步） ----------
  // 行由核心算（G.goals，docs/view-api.md），这里只翻成文字、用 Milestone 排出来。和老的 pageGoal() 逐个一致（kit-check 比）。
  const GOAL_GO_AT = { region: () => ({ "data-goto": "region" }), dig: () => ({ "data-digrow": "1" }), rune: r => ({ "data-goto": "rune", "data-need": r.need }) };
  function GoalSection({ fi, only }) {
    const fl = S().floors[fi], b = fl.boss && G.findBoss(fl.boss);
    const rows = G.goals(fi, !!only).map(r => html`<${Milestone} icon=${goalIcon(r.icon)} text=${t(r.key, goalArgs(r.args))} value=${r.v} max=${r.max} ...${r.go ? GOAL_GO_AT[r.go](r) : {}} />`);
    if (only) return rows.length ? html`<${Section} title=${t("goal_floor", { n: fl.depth, name: b ? nameOf("boss", b) : t("lm_none") })}>${rows}</${Section}>` : null;
    return html`<${Section} title=${t("goal_h")}>${rows.length ? rows : t("goal_none")}</${Section}>`;
  }
  // 主线和当前层在前，其它层跟在后面
  function GoalPage() {
    const st = S();
    return html`<div class="goal-page"><${GoalSection} fi=${ui.activeFi} />${st.floors.map((_, fi) => fi === ui.activeFi ? null : html`<${GoalSection} fi=${fi} only />`)}</div>`;
  }
