  // ---------- 地区页（#139 第 5 步） ----------
  // 难度、讨伐、营地、效率、目标掉落、地区列表、击退目标各一块。和老的 pageRegion() 逐个一致（kit-check 比）。
  const Box = ({ head, sub, children }) => html`<div class="box-card">${head != null ? html`<div class="lsec-h">${head}${sub != null ? html`<span class="dim">${sub}</span>` : null}</div>` : null}${children}</div>`;
  const Need = ({ ok, children, ...at }) => html`<div class=${`need ${ok ? "ok" : "no"}`} ...${at}>${children}</div>`;

  // 升难度前的预计（核心抄一份局面跑几分钟，算完前显示“预计中”）
  function HeatForecast({ rid, hn, cap }) {
    if (S().raid) return null;
    const need = [hn - 1, hn, hn + 1].filter(n => n >= 0 && n <= cap);
    if (!need.every(n => heatTryReady(rid, n))) {
      heatForecast(rid, hn, cap);  // 排上一拍一级的计算
      return html`<div class="heat-try"><div class="small dim">${t("heat_try_h")}</div><div class="need dim">${t("heat_try_wait")}</div></div>`;
    }
    const lv = [hn, hn + 1 <= cap ? hn + 1 : null].filter(x => x != null), cur = heatTry(rid, hn);
    if (hn > 0 && (cur.rate < 90 || cur.bossDown)) lv.unshift(hn - 1);
    const bad = r => r.rate < 90 || r.bossDown;
    const up = hn + 1 <= cap ? heatTry(rid, hn + 1) : null;
    const tip = bad(cur) && hn > 0 ? t("heat_try_lower", { n: starN(hn - 1) }) : up && bad(up) ? t("heat_try_warn", { n: starN(hn + 1) }) : "";
    return html`<div class="heat-try"><div class="small dim">${t("heat_try_h")}</div>${lv.map(n => { const r = n === hn ? cur : heatTry(rid, n);
      return html`<${Need} ok=${!bad(r)}>${t(n === hn ? "heat_try_now" : "heat_try_lv", { n: starN(n), r: r.rate, g: nf(r.magicPerMin * TS) })}${r.bossDown ? t("heat_try_down") : ""}</${Need}>`; })}${tip ? html`<div class="need no"><b>${tip}</b></div>` : null}</div>`;
  }
  // 档位（普通/困难/噩梦）
  function TierRow() {
    const st = S(), tn = st.tier || 0, tmax = st.tierMax || 0, tiers = (B.tier_hp || [1]).length;
    if (tiers <= 1) return null;
    return html`<div class="tier-row"><${Tabs} cls="seg" small value=${tn} attr="data-tier" items=${Array.from({ length:tiers }, (_, id) => ({ id, label:tierName(id), disabled:id > tmax || !!st.raid }))} /><div class="small dim">${tn < tiers - 1 ? (tmax > tn ? t("tier_can", { name: tierName(tn + 1) }) : t("tier_lock", { region: regionName(DATA.regions[DATA.regions.length - 1].id), name: tierName(tn + 1) })) : t("tier_top")}</div></div>`;
  }
  // 难度：星级梯子、升降、预计
  function HeatBox({ rid }) {
    const st = S(), hn = G.heatOf(rid), hm = G.heatMaxOf(rid), cap = G.heatCapOf(rid), tn = st.tier || 0;
    const top = Math.max(B.raid_gate, cap === Infinity ? hm + 3 : cap);
    return html`<${Box} head=${t("heat_h", { t: tierName(tn), s: stars(hn) })} sub=${cap === Infinity ? t("heat_nocap", { m: starN(hm) }) : t("heat_cap", { m: starN(hm), c: starN(cap) })}>
      <${TierRow} />
      <div class="ladder">${Array.from({ length: top + 1 }, (_, i) => html`<i class=${`${i === hn ? "cur" : i <= hm ? "got" : ""} ${i === B.raid_gate && !st.cleared.includes(rid) ? "gate" : ""}`}>${starN(i)}★</i>`)}${cap !== Infinity ? html`<i class=${`boss ${st.cleared.includes(rid) ? "got" : ""}`}>${t("raid_pip")}</i>` : null}</div>
      <div class="row-btns"><button data-heat="-1" disabled=${hn <= 0 || !!st.raid}>${t("heat_down")}</button><button data-heat="1" disabled=${hn >= hm || !!st.raid}>${t("heat_up")}</button></div>
      <${HeatForecast} rid=${rid} hn=${hn} cap=${cap} />
      ${hn >= hm && hm < cap ? html`<div class="need no" style="margin-top:6px">${t("heat_up_why", { n: starN(hm + 1), k: B.heat_auto_run, c: hn === hm ? (st.heatRun || 0) : 0 })}</div>` : null}</${Box}>`;
  }
  // 讨伐勇者小队
  function RaidBox({ rid }) {
    const st = S(), hm = G.heatMaxOf(rid), next = DATA.regions.find(r => r.unlock === rid), need = G.raidNeed(rid), got = G.stopsIn(rid), rcd = st.raidCd[rid] || 0;
    return html`<${Box} head=${t("raid_t", { region: regionName(rid) })} sub=${st.cleared.includes(rid) ? t("raid_done") : next ? t("raid_need", { next: regionName(next.id) }) : ""}>
      <${Need} ok=${hm >= B.raid_gate}>${hm >= B.raid_gate ? "✓" : "✗"} ${t("need_heat", { n: starN(B.raid_gate), m: starN(hm) })}</${Need}>
      ${need > 0 ? html`<${Need} ok=${got >= need}>${got >= need ? "✓" : "✗"} ${t("need_stops", { n: Math.min(got, need), m: need })}</${Need}>` : null}
      <div class="row-btns" style="margin-top:7px"><button class="gold" data-raid="1" disabled=${!G.raidReady()}>${st.raid ? t("raid_live") : rcd > 0 ? t("raid_cd", { s: secs(rcd) }) : hm < B.raid_gate ? t("raid_need_heat", { n: starN(B.raid_gate) }) : got < need ? t("raid_need_stops", { n: need - got }) : t("raid_go")}</button></div></${Box}>`;
  }
  // 营地地图和选中营地的说明
  function CampMap({ rid }) {
    const R = G.region(), camps = R.camps || [], curCamp = G.campOf(rid) || (camps[0] && camps[0].id);
    if (!camps.length) return null;
    const kindTags = k => { const K = G.KINDS[k] || {}, a = K.armor || 0;
      return [a ? t("armor_tag", { name: LOC.armor_name[a], p: Math.round((B.armor_pct[a] || 0) * 100) }) : "", ...(K.traits || []).map(x => t("trait." + x))].filter(Boolean).join("、"); };
    const campKinds = c => [...new Set(c.kinds && c.kinds.length ? c.kinds : R.kinds)];
    const campPool = c => (c.pool && c.pool.length ? c.pool : R.pool).filter(p => p[0] === "item" || p[0] === "mob");
    const cc = camps.find(c => c.id === curCamp);
    return html`<${Box} head=${t("camp_h")} sub=${t("camp_tip")}>
      <div class="camp-map">${camps.map(c => { const open = G.campOpen(rid, c.id);
        return html`<div class="camp-pin" style=${`left:${c.pos[0]}%;top:${c.pos[1]}%`}><button class=${`camp${c.id === curCamp ? " cur" : ""}${open ? "" : " locked"}`} data-camp=${c.id} disabled=${!open}><b>${t("camp." + c.id)}</b><small>${open ? campKinds(c).map(k => t("kind." + k)).join("、") : t("camp_lock", { n: starN(c.open) })}</small></button></div>`; })}</div>
      ${cc ? html`<div class="camp-card"><b>${t("camp." + cc.id)}</b>
        <div class="small">${t("camp_foes")}：${campKinds(cc).map(k => { const tg = kindTags(k); return t("kind." + k) + (tg ? `（${tg}）` : ""); }).join("、")}</div>
        ${[...new Set(campKinds(cc).flatMap(k => (G.KINDS[k] || {}).traits || []))].map(x => html`<div class="small dim">${t("trait." + x)}：${traitDesc(x)}</div>`)}
        <div class="small dim">${t("camp_spec")}</div><div class="camp-drops">${campPool(cc).map(([k, id]) => html`<span><i class="art-icon" style=${artStyle(k + "." + id, 32)}></i><small>${t(k + "." + id)}</small></span>`)}</div></div>` : null}</${Box}>`;
  }
  // 刷图效率
  function EffBox() {
    const m = G.metrics();
    return html`<${Box} head=${t("eff_h")}>
      <${Raw} as="div" markup=${huntRates()} />
      <${Readings} items=${[
        [t("eff_magic", { n:t("magic") }), nf(m.magicPerMin * TS)],
        [t("eff_packs", { n:"" }).trim(), r2(m.packsPerMin * TS)],
        [t("stop_label"), m.stopRate+"%", t("eff_clear", { s:m.avgClearS ? rt(m.avgClearS) : "—" }), m.stopRate < 90]
      ]} />
      <div class="small">${boxProgress(m)} · ${t("box_rule")}</div></${Box}>`;
  }
  // 追踪掉落（老的 targetShelf()，地城页的仓库也还用老的）
  function TargetShelf({ rid, info, compact }) {
    return html`<section class="targets"><div class="shelf-title">${t("hunt.ground", { region: t("region." + rid) })}
      ${info.key ? html`<strong>${t("hunt.selected")} · ${t(info.key.replace(":", "."))}</strong><button class="sm" data-huntset=${`${rid}|`}>${t("hunt.none")}</button>` : null}</div>
      ${info.sources?.length ? html`<div class="hunt-event">${t("source_hint",{who:info.sources.map(k=>t("kind."+k)).join("、")})}</div>` : null}
      <div class="target-list">${info.options.map(key => {
        const [kind, id] = key.split(":"), active = info.key === key, target = t(kind + "." + id);
        const label = active ? t("hunt.cancel", { target }) : t("hunt.focus", { target });
        return html`<button class="target" aria-label=${label} aria-pressed=${String(active)} title=${label} data-huntset=${`${rid}|${active ? "" : key}`}>
          <span class="art-icon" style=${artStyle(kind + "." + id, 48)}></span>
          <span>${target}</span>
        </button>`; })}</div>${compact ? html`<${Raw} as="div" markup=${huntRates()} />` : null}</section>`;
  }
  let quarry = "knight", runs = 1;
  function Contracts() {
    if (!G.captureOpen()) return null;
    const st=S(), c=st.contract, n=st.maps||0, choices={knight:"banner",priest:"reliquary",mage:"frost"};
    const target=c?.crew[0], kind=target?.kind||quarry;
    return html`<${Box} head=${t("v_map",{n})}>
      ${!st.mapOpen ? html`<div class="small dim">${t("v_map_tip")}</div>` : html`
        ${c ? html`<div class="visitor-head"><${Sprite} k=${guyKey(kind)} size=${40} /><b style=${"color:"+RAR_COL[target.rar]}>${advName(target)} · ${t("kind."+kind)}</b></div>
          <div class="small">${c.active ? t(c.running?"v_run":"v_busy",{n:c.left}) : (c.attempted?t("v_lost"):t("v_hold"))+" · "+regionName(c.region)+" / "+LOC.tier_name[c.tier]+" / "+starN(c.heat)}</div>` :
          html`<div class="visitor-tools">${Object.keys(choices).map(k=>html`<button class=${"sm"+(k===kind?" gold":"")} aria-pressed=${String(k===kind)} data-quarry=${k}><${Sprite} k=${guyKey(k)} size=${28} />${t("kind."+k)}</button>`)}</div>`}
        <div class="small">${t("v_drop",{item:t("item."+choices[kind])})}</div>
        <div class="visitor-tools">
        ${!c ? html`<button class="sm gold" disabled=${!n||!!st.raid} data-contract=${kind}>${t("v_contract")}</button><button class="sm" data-runs=${runs===1?3:runs===3?10:1}>${t("v_batch",{n:runs})}</button>` :
          c.active ? (!c.running ? html`<button class="sm" data-contract="cancel">${t("v_cancel")}</button>` : c.left>1?html`<button class="sm" data-contract="stop">${t("v_stop")}</button>`:null) :
          html`<button class="sm gold" data-contract="retry">${t(c.attempted?"v_again":"v_contract")}</button><button class="sm" data-contract="abandon">${t(armed("abandon")?(c.attempted?"v_abandon2":"v_forfeit"):"v_abandon")}</button>`}
        </div>
        ${!c && runs>1?html`<div class="small dim">${t("v_cost")}</div>`:null}
        ${st.jailFilter===6?html`<div class="small">${t("v_away")}</div>`:null}
        ${(st.jail?.length||0)>=G.jailCap()?html`<div class="small">${t("v_full")}</div>`:null}`}
    </${Box}>`;
  }
  function HuntBox({ rid }) {
    const st = S(), hunt = G.huntInfo(rid), trail = [];
    if (hunt.key) {
      trail.push(t("hunt.finds", { n: hunt.count }));
      const [hk, hid] = hunt.key.split(":");
      if (hk === "mob") trail.push(t("hunt.copies", { n: Math.min(3, st.mobs.filter(x => x.id === hid && rarOf("mob", x) === 0).length) }));
      if (hunt.misses) trail.push(t("hunt.tracks", { n: hunt.misses }));
    }
    return html`<${Box}><${TargetShelf} rid=${rid} info=${hunt} />
      <div class="hunt-trail">${trail.join(" · ")}</div></${Box}>`;
  }
  // 地区列表：开没开、难度、能追踪的掉落、前往
  function RegionList({ rid }) {
    const st = S();
    return html`<${Box} head=${t("region_t")} sub=${html`<button class="sm" data-regdetail="1">${t("region_detail")}</button>`}>${DATA.regions.map(r => {
      const open = st.open.includes(r.id), cur = r.id === rid;
      const hi = G.huntInfo(r.id), f1 = hi.options.find(k => k.startsWith("item:")), f2 = hi.options.find(k => k.startsWith("mob:"));
      const loot = hi.key ? t("hunt.tracking", { name: huntName(hi.key) }) : [f1, f2].filter(Boolean).map(huntName).join("、");
      return html`<div class=${`rgrow ${cur ? "cur" : ""} ${open ? "" : "locked"}`}><b>${regionName(r.id)}</b><span class="small">${open ? t("heat_short", { n: starN(G.heatOf(r.id)), m: starN(G.heatMaxOf(r.id)) }) + (st.cleared.includes(r.id) ? " · " + t("cleared") : "") : t("region_locked", { prev: regionName(r.unlock) })}<br />${loot}</span>${cur ? html`<span class="chip">${t("region_cur")}</span>` : open ? html`<button class="sm gold" data-go=${r.id} disabled=${!!st.raid}>${t("region_go")}</button>` : null}</div>`;
    })}</${Box}>`;
  }
  // 击退各类冒险者的目标
  function KillGoals({ rid }) {
    const st = S(), R = G.region(), camps = R.camps || [];
    return html`<${Box} head=${t("goals_t")} sub=${t("goal_bonus", { n: Math.round(G.goalBonus(rid) * 100) })}>${[...new Set([R.kinds, ...camps.map(c => c.kinds || [])].flat())].map(k => {
      const n = (st.goals[rid] || {})[k] || 0, tier = G.goalTier(rid, k), nx = B.goal_tiers[tier];
      return html`<div class="small">${t("goal_row", { region: regionName(rid), kind: t("kind." + k), n, next: nx ?? "—" })}<div class="bar2"><span style=${`width:${nx ? Math.min(100, n / nx * 100) : 100}%`}></span></div></div>`;
    })}</${Box}>`;
  }
  // 桌面分三栏：难度和讨伐 | 营地和效率 | 目标掉落、地区、目标；手机两段
  function RegionPage() {
    const rid = S().region;
    const right = html`<${HuntBox} rid=${rid} /><${Contracts} /><${RegionList} rid=${rid} /><${KillGoals} rid=${rid} />`;
    if (!PHONE()) return html`<div class="reg-split reg3"><div class="col"><${HeatBox} rid=${rid} /><${RaidBox} rid=${rid} /></div><div class="col"><${CampMap} rid=${rid} /><${EffBox} /></div><div class="col">${right}</div></div>`;
    return html`<div class="reg-split"><div><${HeatBox} rid=${rid} /><${CampMap} rid=${rid} /><${EffBox} /><${RaidBox} rid=${rid} /></div><div>${right}</div></div>`;
  }
