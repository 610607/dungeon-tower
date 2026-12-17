  // ---------- 图鉴页（#139 第 5 步） ----------
  // 两页：层主和部下 / 词条。牢房收成一行，点开列卡片。和老的 pageTeam() 逐个一致（kit-check 比）。
  // 效果句、词条小卡还是字符串，用 Raw 包着放进去。
  const CodexSwitch = () => html`<${Tabs} small cls="seg cx-seg" value=${ui.teamView} attr="data-teamv"
    items=${[["unit", "cx_units"], ["words", "cx_words"]].map(([id, label]) => ({ id, label:t(label) }))} />`;
  // 词条页：反应（未发现的只露一半）和冒险者性格
  function Codex() {
    const stat = S().stat || {}, R = G.DATA.reactions, P = G.DATA.personas || [];
    const rxOk = R.filter(r => rxFound(r.id)).length;
    return html`<div class="cx"><div class="team-h">${t("cx_rx_h", { n: rxOk, m: R.length })}</div><div class="small dim">${t("cx_rx_tip")}</div><div class="cx-g">${R.map(r => {
      const ok = rxFound(r.id);
      return html`<div class=${`cx-c${ok ? "" : " off"}`}><${Raw} as="div" class="cx-t" markup=${`${ok ? kwRx(r.id) : `<b class="dim">${t("cx_unknown")}</b>`}<span class="small dim">${ok ? t("cx_rx_n", { n: nf(stat["rx:" + r.id] || 0) }) : ""}</span>`} /><${Raw} as="div" class="cx-f" markup=${rxNeed(r, !ok)} />${ok ? html`<${Raw} as="div" class="small" markup=${rxFx(r)} />` : null}</div>`;
    })}</div>
      <div class="team-h">${t("cx_persona_h")}</div><div class="small dim">${t("cx_persona_tip")}</div><div class="cx-g">${P.map(p => html`<div class="cx-c"><div class="cx-t"><b>${t("persona." + p.id)}</b><span class="small dim">${t("cx_pay", { x: p.pay })}</span></div><div class="small">${t("persona_desc." + p.id, { n: p.leave_at || 2 })}</div></div>`)}</div></div>`;
  }
  // 头像一格
  const TeamHead = ({ kind, id, art, name, on, dim, dot }) => html`<button class=${`team-head${on ? " on" : ""}${dim ? " off" : ""}`} aria-pressed=${String(on)} data-team=${`${kind}:${id}`}>${dot ? html`<span class="bd"></span>` : null}<${Sprite} k=${art} size=${48} /><span class="team-name">${name}</span></button>`;
  const Big = ({ k }) => html`<div class="big"><div class="art-icon" style=${artStyle(k, PHONE() ? 96 : 144, 3)}></div></div>`;

  // 牢房（老的 jailHtml()）
  function Jail() {
    const st = S(), cap = G.jailCap(), list = st.jail || [];
    if (!G.captureOpen()) return html`<div class="team-h">${t("jail_h", { n: 0, m: 0 })}</div><div class="small dim jail-note">${t("jail_locked")}</div>`;
    const face = (e, px) => artStyle(dolls.badge(dolls.member(e, e.kind, "captive", st.seed)) || (LIBM["mob." + e.kind] ? "mob." + e.kind : guyKey(e.kind)), px, 2);
    const bar = html`<button class=${`jail-bar${list.length ? " has" : ""}`} data-jailtog="1" aria-expanded=${String(jailOpen)}><b>${t("jail_h", { n: list.length, m: cap })}</b><span class="jail-faces">${list.length ? list.map(e => html`<span class="art-icon" style=${face(e, 28)}></span>`) : html`<span class="small dim">${t("jail_none_in")}</span>`}</span><span class="small">${t(jailOpen ? "jail_fold" : "jail_open")}</span></button>`;
    if (!jailOpen) return bar;
    const cards = list.map(e => {
      const k = G.KINDS[e.kind], c = G.recruitCost(e), hero = e.leader && G.heroOf(e.kind), dup = hero && st.bosses.some(b => b.id === hero.id);
      const name = advName(e), title = (name ? name + " · " : "") + t("kind." + e.kind);
      const note = hero ? t(dup ? "jail_leader_dup" : "jail_leader") : c == null ? t("jail_ransom_only") : kindAbility(k, 0, e.rar);
      return html`<div class="jail-c"><div class="art-icon" style=${face(e, 52)}></div><div class="jail-t"><b style=${`color:${RAR_COL[e.rar || 0]}`}>${title}</b> <span class="small">${LOC.rar[e.rar || 0]}</span><${Raw} as="div" class="small" markup=${note} /><div class="jail-b">${c == null ? null : html`<button class="sm gold" data-recruit=${e.id} disabled=${st.magic < c}>${t("jail_recruit", { c: nf(c) })}</button>`}<button class="sm" data-release=${e.id}>${t("jail_release", { g: nf(G.ransomOf(e)) })}</button></div></div></div>`;
    });
    for (let i = list.length; i < cap; i++) cards.push(html`<div class="jail-c empty"><div class="small dim">${t("jail_empty")}</div></div>`);
    return html`${bar}<div class="jail">${cards}</div>${G.runeLv("jail") < G.statMax("jail") ? html`<div class="small dim jail-note">${t("jail_tip")}</div>` : null}`;
  }
  // 换装按钮和同名几只里挑一只（老的 unitCloset()）
  function UnitCloset({ kind, unit }) {
    if (!unit || !defaultLook(kind, unit)) return null;
    const btn = html`<${DressBtn} kind=${kind} o=${unit} />`, copies = S()[kindOf[kind]].filter(x => x.id === unit.id);
    if (copies.length < 2) return btn;
    const floorOf = o => { const pl = G.placeOf(kind, o.uid); return pl ? " · " + t("floor", { n: S().floors[pl.fi].depth }) : ""; };
    if (!PHONE()) return html`<${Tabs} cls="seg wearer-seg" small value=${kind + ":" + unit.uid} attr="data-wearpick"
      items=${copies.map((o,i) => ({ id:kind + ":" + o.uid, label:(advName(o) || t("dress_unit", { n:i+1 })) + floorOf(o) }))} />${btn}`;
    return html`<select class="wearer" data-wearer=${kind} aria-label=${t("tab_" + kind)}>${copies.map((o, i) => html`<option value=${o.uid} selected=${unit === o}>${advName(o) || t("dress_unit", { n: i + 1 })}${floorOf(o)}</option>`)}</select>${btn}`;
  }
  // 一种部下：怎么得到、形态进度、样子、每一转的能力（老的 teamMob()）
  function TeamMob({ id }) {
    const d = G.MOBS[id], fs = d.forms || [], cur = G.formIdOf({ id }), o = { id };
    if (d.from) {
      const k = G.KINDS[d.from], best = representative("mob", id);
      if (!best) return null;
      return html`<div class="team-det"><div><div class="team-h">${t("team_how")}</div><div class="small">${t("team_where_jail")}</div></div>
        <div class="team-pic"><${Big} k=${artOf("mob", best, true)} /><b>${advName(best) || t("mob." + id)}</b><span class="small">${t("mob." + id)}</span><${UnitCloset} kind="mob" unit=${best} /></div>
        <div class="team-ab"><div class="team-h">${t("team_ab")}</div><div class="ability-row">◆ <b>${t("form_base")}</b><br /><${Raw} as="small" markup=${kindAbility(k)} /></div>${(k.innate || []).map((x, i) => x.length ? html`<div class="ability-row" style="color:#4db4ff">${LOC.rar[i + 1]}：<${Raw} as="small" markup=${actText(x, 0, k.elem)} /></div>` : null)}</div></div>`;
    }
    const nextF = fs.find(f => !G.formOpen(o, f)), unit = representative("mob", id);
    const curArt = unit ? artOf("mob", unit, true) : mobKey({ id });
    const nxArt = nextF && LIBM[`mob.${id}.${nextF.id}`] ? `mob.${id}.${nextF.id}` : null;
    return html`<div class="team-det"><div><div class="team-h">${t("team_how")}</div><div class="small">${t("team_where", { r: whereFrom("mob", id).join("、") || "—" })}</div>
      ${fs.map(f => { const n = Math.min(G.recOf(o, f.need), f.need.n); return html`<div class="small" style="margin-top:6px">${t("form." + id + "_" + f.id)}：${t("rec." + f.need.key.replace(":", "_"))} ${n}/${f.need.n}</div><div class="prog"><span style=${`width:${n / f.need.n * 100}%`}></span></div>`; })}
      <div class="small" style="color:var(--dim)">${t("team_rec_tip")}</div></div>
      <div class="team-pic"><${Big} k=${curArt} /><b>${cur ? t("form." + id + "_" + cur) : t("mob." + id)}</b>${d.role ? html`<span class="chip" title=${t("role." + d.role + "_tip")}>${t("role." + d.role)}</span>` : null}<${UnitCloset} kind="mob" unit=${unit} />${nxArt ? html`<div class="small">${t("team_next")}</div><div class="art-icon next" style=${artStyle(nxArt, 48)}></div>` : null}</div>
      <div class="team-ab"><div class="team-h">${t("team_ab")}</div><div class="small">${t("mob_plain", { r: LOC.rar[1], d: "" }).replace(/：$/, "")}</div>${[{ id: null }].concat(fs).map(f => {
        const open = !f.id || G.formOpen(o, f), on = (cur || null) === (f.id || null);
        const say = f.id ? (f.say || d.say || []) : (d.say || []);
        return html`<div class="ability-row" style=${`color:${open ? "var(--ink)" : "var(--dim)"}`}>${on ? "◆" : "◇"} <b>${f.id ? t("form." + id + "_" + f.id) : t("form_base")}</b> ${on ? html`<b style="color:var(--gold)">${t("form_on")}</b>` : open ? html`<button class="sm gold" data-form=${`${id}:${f.id || ""}`}>${t("form_use")}</button>` : null}<br /><${Raw} as="small" markup=${sayText(say)} /></div>`;
      })}${(d.innate || []).map((x, i) => html`<div class="ability-row" style="color:#4db4ff">${LOC.rar[i + 1]}：<${Raw} as="small" markup=${sayText(x)} /></div>`)}</div></div>`;
  }
  // 一种层主：等级、觉醒、样子、每一次觉醒的能力（老的 teamBoss()）
  function TeamBoss({ id }) {
    const st = S(), b = representative("boss", id); if (!b) return null;
    const d = G.BOSSES[id], ac = G.awCost(b), nx = (d.aw || [])[b.aw || 0], pow = G.bossMax(b).pow;
    return html`<div class="team-det"><div><div class="team-h">${t("team_how")}</div><div class="small">${t("team_where_boss", { r: whereFrom("boss", id).join("、") || "—" })}</div>
      <div class="small" style="margin-top:6px">${t("lv", { n: b.lv })} · ${t("boss_xp", { n: b.xp || 0, need: G.bossXpNeed(b) })}</div><div class="prog"><span style=${`width:${Math.min(100, (b.xp || 0) / G.bossXpNeed(b) * 100)}%`}></span></div>
      <div class="small">${t("souls_pool", { n: st.souls || 0 })}</div>
      ${ac != null ? html`<button class="gold" data-awk=${b.uid} disabled=${(st.souls || 0) < ac}>${t("awaken_btn", { c: ac, n: st.souls || 0 })}</button>` : nx && G.featOpen("awaken") ? html`<button disabled>${t("awaken_at", { n: nx.lv })}</button>` : null}
      <div class="small" style="color:var(--dim)">${t("soul_tip")}</div></div>
      <div class="team-pic"><${Big} k=${artOf("boss", b, true)} /><b>${t("boss." + id)}</b><span class="small">${t("aw_n", { n: G.awTier(b) })}</span><${UnitCloset} kind="boss" unit=${b} /></div>
      <div class="team-ab"><div class="team-h">${t("team_ab")}</div><div class="ability-row">◆ <b>${t("team_base")}</b><br /><${Raw} as="small" markup=${sayText(d.say || [], pow)} /></div>${(d.aw || []).map((a, ai) => { const on = ai < G.awTier(b); return html`<div class="ability-row" style=${`color:${on ? "var(--gold)" : "var(--dim)"}`}>${on ? "★" : "☆"} <b>${t("aw_lv", { n: a.lv })}</b><br /><${Raw} as="small" markup=${sayText(a.say, pow)} /></div>`; })}<button class="sm" data-btree=${b.uid}>${t("team_tree")}</button></div></div>`;
  }
  // 六人试玩和能俘虏以后：图鉴页顶上一行“演武”按钮和选中收编者的上阵按钮。
  // 原来在美术包 stage.js 里改写 pages.team 加上去（crewControls()），图鉴页换组件后搬到这里，打包时去掉那段改写（build.py）。
  function CrewTools() {
    if (!(companyPreview || G.captureOpen())) return null;
    const best = ui.teamSel?.kind === "mob" && representative("mob", ui.teamSel.id);
    let action = null;
    if (best && best.visitorId) {
      const place = G.placeOf("mob", best.uid), floor = S().floors[place?.fi ?? ui.activeFi], cost = G.mobSlotCost(floor);
      const expand = cost == null ? null : html`<button class="sm" data-buy=${`mob:${ui.activeFi}`} disabled=${S().magic < cost}>${t("slot_buy")} · ${nf(cost)}</button>`;
      const act = place ? t("crew_active", { n: floor.depth }) : floor.mobs.includes(null)
        ? html`<button class="sm gold" data-field=${best.uid}>${t("crew_join", { n: floor.depth })}</button>`
        : html`<button class="sm gold" data-replace=${best.uid}>${t("crew_replace", { n: floor.depth })}</button>${expand}`;
      action = html`<div class="crew-owner"><${Sprite} k=${portraitOf("mob", best)} size=${48} /><b>${advName(best)}</b><${DressBtn} kind="mob" o=${best} />${act}</div>`;
    }
    return html`<div class="crew-tools"><button class="sm" data-showcase="">${t("crew_title")}</button>${action}</div>`;
  }
  // 整页
  function TeamPage() {
    if (ui.teamView === "words") return html`<div class="team cx-wrap"><${CodexSwitch} /><${Codex} /></div>`;
    const st = S(), bossIds = [...new Set(st.bosses.map(b => b.id))];
    const owned = id => st.mobs.some(m => m.id === id);
    const mobIds = Object.keys(G.MOBS).filter(id => !G.MOBS[id].from || owned(id));
    if (!ui.teamSel) ui.teamSel = bossIds.length ? { kind: "boss", id: bossIds[0] } : { kind: "mob", id: mobIds[0] };
    const canNext = id => { const fs = G.MOBS[id].forms || []; return fs.some(f => G.formOpen({ id }, f)) && !G.formIdOf({ id }); };
    const sel = (kind, id) => ui.teamSel.kind === kind && ui.teamSel.id === id;
    return html`<${CrewTools} /><div class="team"><${CodexSwitch} /><section class="team-jail"><${Jail} /></section><section class="team-list"><div class="team-h">${t("tab_boss")}</div><div class="team-row">${bossIds.map(id => { const b = representative("boss", id);
        return html`<${TeamHead} kind="boss" id=${id} art=${portraitOf("boss", b)} name=${t("boss." + id)} on=${sel("boss", id)} dim=${false} dot=${G.awCost(b) != null && (st.souls || 0) >= G.awCost(b)} />`; })}</div>
      <div class="team-h">${t("tab_mob")}</div><div class="team-row">${mobIds.map(id => html`<${TeamHead} kind="mob" id=${id} art=${portraitOf("mob", representative("mob", id) || { id })} name=${G.formOf({ id }) ? t("form." + id + "_" + G.formOf({ id }).id) : t("mob." + id)} on=${sel("mob", id)} dim=${!owned(id)} dot=${canNext(id)} />`)}</div></section>${ui.teamSel.kind === "boss" ? html`<${TeamBoss} id=${ui.teamSel.id} />` : html`<${TeamMob} id=${ui.teamSel.id} />`}</div>`;
  }
