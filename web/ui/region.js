  // 区内危险度按星显示（设计者 12-14：不要一长串数字），核心里还是 0 起的步数
  const starN = n => n + 1;
  const stars = n => (n + 1) + "★";
  const tierName = n => LOC.tier_name[n || 0];
  // 升难度前的预计（复试：盲升被打穿）。核心抄一份局面在那一级跑几分钟；阵容和难度不变时半分钟才重算一次
  const tryMemo = new Map();
  function heatTry(rid, n) {
    const st = S(), sig = rid + "|" + n + "|" + JSON.stringify(st.floors.map(f => [f.boss, f.mobs, f.items])), now = Date.now();
    const hit = tryMemo.get(sig);
    if (hit && now - hit.at < 30000) return hit.r;
    if (tryMemo.size > 40) tryMemo.clear();
    const r = G.heatTry(n);
    tryMemo.set(sig, { at: now, r });
    return r;
  }
  // 头一次进地区页要跑三遍模拟（慢机器两三秒）：先把页面画出来，下一拍再算，算完重画（审阅 12-14 后实测）
  let tryPending = false;
  function heatTryReady(rid, n) {
    const st = S(), sig = rid + "|" + n + "|" + JSON.stringify(st.floors.map(f => [f.boss, f.mobs, f.items])), hit = tryMemo.get(sig);
    return hit && Date.now() - hit.at < 30000;
  }
  function heatForecast(rid, hn, cap) {
    if (S().raid) return "";
    const need = [hn - 1, hn, hn + 1].filter(n => n >= 0 && n <= cap);
    if (!need.every(n => heatTryReady(rid, n))) {
      if (!tryPending) {
        // 一拍只算一级，中间让出主线程，页面不会整个冻住
        tryPending = true;
        const next = () => { const n = need.find(x => !heatTryReady(rid, x)); if (n == null) { tryPending = false; dirty = true; return; } heatTry(rid, n); setTimeout(next, 30); };
        setTimeout(next, 60);
      }
      return `<div class="heat-try"><div class="small dim">${t("heat_try_h")}</div><div class="need dim">${t("heat_try_wait")}</div></div>`;
    }
    const lv = [hn, hn + 1 <= cap ? hn + 1 : null].filter(x => x != null);
    let cur = heatTry(rid, hn);
    if (hn > 0 && (cur.rate < 90 || cur.bossDown)) lv.unshift(hn - 1);
    const bad = r => r.rate < 90 || r.bossDown;
    const rows = lv.map(n => { const r = n === hn ? cur : heatTry(rid, n);
      return `<div class="need ${bad(r) ? "no" : "ok"}">${t(n === hn ? "heat_try_now" : "heat_try_lv", { n: starN(n), r: r.rate, g: nf(r.magicPerMin * TS) })}${r.bossDown ? t("heat_try_down") : ""}</div>`; });
    const up = hn + 1 <= cap ? heatTry(rid, hn + 1) : null;
    const tip = bad(cur) && hn > 0 ? t("heat_try_lower", { n: starN(hn - 1) }) : up && bad(up) ? t("heat_try_warn", { n: starN(hn + 1) }) : "";
    return `<div class="heat-try"><div class="small dim">${t("heat_try_h")}</div>${rows.join("")}${tip ? `<div class="need no"><b>${tip}</b></div>` : ""}</div>`;
  }
  // Page 4: 地区与刷图效率
  const huntName = key => t(key.replace(":", "."));
  function pageRegion() {
    const st = S(), rid = st.region, R = G.region(), hn = G.heatOf(rid), hm = G.heatMaxOf(rid), cap = G.heatCapOf(rid);
    const m = G.metrics(), top = Math.max(B.raid_gate, cap === Infinity ? hm + 3 : cap);
    const next = DATA.regions.find(r => r.unlock === rid), need = G.raidNeed(rid), got = G.stopsIn(rid), rcd = st.raidCd[rid] || 0;
    // 营地地图（设计者 12-13）：地图上几处营地随便选，来的冒险者和掉落各不同
    const camps = R.camps || [], curCamp = G.campOf(rid) || (camps[0] && camps[0].id);
    const kindTags = k => { const K = G.KINDS[k] || {}, a = K.armor || 0;
      return [a ? t("armor_tag", { name: LOC.armor_name[a], p: Math.round((B.armor_pct[a] || 0) * 100) }) : "", ...(K.traits || []).map(x => t("trait." + x))].filter(Boolean).join("、"); };
    const campKinds = c => [...new Set(c.kinds && c.kinds.length ? c.kinds : R.kinds)];
    const campPool = c => (c.pool && c.pool.length ? c.pool : R.pool).filter(p => p[0] === "item" || p[0] === "mob");
    const cc = camps.find(c => c.id === curCamp);
    const map = camps.length ? `<div class="box-card"><div class="lsec-h">${t("camp_h")}<span class="dim">${t("camp_tip")}</span></div>
      <div class="camp-map">${camps.map(c => { const open = G.campOpen(rid, c.id);
        return `<div class="camp-pin" style="left:${c.pos[0]}%;top:${c.pos[1]}%"><button class="camp${c.id === curCamp ? " cur" : ""}${open ? "" : " locked"}" data-camp="${c.id}"${open ? "" : " disabled"}><b>${t("camp." + c.id)}</b><small>${open ? campKinds(c).map(k => t("kind." + k)).join("、") : t("camp_lock", { n: starN(c.open) })}</small></button></div>`; }).join("")}</div>
      ${cc ? `<div class="camp-card"><b>${t("camp." + cc.id)}</b>
        <div class="small">${t("camp_foes")}：${campKinds(cc).map(k => { const tg = kindTags(k); return t("kind." + k) + (tg ? `（${tg}）` : ""); }).join("、")}</div>
        ${[...new Set(campKinds(cc).flatMap(k => (G.KINDS[k] || {}).traits || []))].map(x => `<div class="small dim">${t("trait." + x)}：${t("trait_desc." + x, { x: B.brave_sp })}</div>`).join("")}
        <div class="small dim">${t("camp_spec")}</div><div class="camp-drops">${campPool(cc).map(([k, id]) => `<span><i class="art-icon" style="${artStyle(k + "." + id, 32)}"></i><small>${t(k + "." + id)}</small></span>`).join("")}</div></div>` : ""}</div>` : "";
    // 难度栏放最前：复试桌面玩家停在营地地图，没往下滚，整局没找到调难度的地方
    // 档位（普通/困难/噩梦）套在五个区外面：打退最后一区的勇者小队开下一档，换档后从新手村重来
    const tn = st.tier || 0, tmax = st.tierMax || 0, tiers = (B.tier_hp || [1]).length;
    const tierRow = tiers > 1 ? `<div class="tier-row"><div class="seg">${Array.from({ length: tiers }, (_, i) => `<button class="sm ${i === tn ? "on" : ""}" aria-pressed="${i === tn}" data-tier="${i}" ${i > tmax || st.raid ? "disabled" : ""}>${tierName(i)}</button>`).join("")}</div><div class="small dim">${tn < tiers - 1 ? (tmax > tn ? t("tier_can", { name: tierName(tn + 1) }) : t("tier_lock", { region: regionName(DATA.regions[DATA.regions.length - 1].id), name: tierName(tn + 1) })) : t("tier_top")}</div></div>` : "";
    const heatBox = `      <div class="box-card"><div class="lsec-h">${t("heat_h", { t: tierName(tn), s: stars(hn) })}<span class="dim">${cap === Infinity ? t("heat_nocap", { m: starN(hm) }) : t("heat_cap", { m: starN(hm), c: starN(cap) })}</span></div>
      ${tierRow}
      <div class="ladder">${Array.from({ length: top + 1 }, (_, i) => `<i class="${i === hn ? "cur" : i <= hm ? "got" : ""} ${i === B.raid_gate && !st.cleared.includes(rid) ? "gate" : ""}">${starN(i)}★</i>`).join("")}${cap !== Infinity ? `<i class="boss ${st.cleared.includes(rid) ? "got" : ""}">${t("raid_pip")}</i>` : ""}</div>
      <div class="row-btns"><button data-heat="-1" ${hn <= 0 || st.raid ? "disabled" : ""}>${t("heat_down")}</button><button data-heat="1" ${hn >= hm || st.raid ? "disabled" : ""}>${t("heat_up")}</button></div>
      ${heatForecast(rid, hn, cap)}
      ${hn >= hm && hm < cap ? `<div class="need no" style="margin-top:6px">${t("heat_up_why", { n: starN(hm + 1), k: B.heat_auto_run, c: hn === hm ? (st.heatRun || 0) : 0 })}</div>` : ""}</div>`;
    const effBox = `<div class="box-card"><div class="lsec-h">${t("eff_h")}</div>
      <div class="eff-grid">
        <div class="eff-card"><b>${nf(m.magicPerMin * TS)}</b><span>${t("eff_magic", { n: t("magic") })}</span></div>
        <div class="eff-card"><b>${r2(m.packsPerMin * TS)}</b><span>${t("eff_packs", { n: "" }).trim()}</span></div>
        <div class="eff-card"><b style="color:${m.stopRate >= 90 ? "var(--ink)" : "#ff8a3c"}">${m.stopRate}%</b><span>${t("stop_label")} · ${t("eff_clear", { s: m.avgClearS ? rt(m.avgClearS) : "—" })}</span></div>
      </div>
      <div class="small">${t("eff_cd", { cd: rt(m.packCd) })} · ${m.packIn > 0 ? t("cap_next", { s: secs(m.packIn) }) : t("cap_wait")}</div></div>`;
    const raidBox = `<div class="box-card"><div class="lsec-h">${t("raid_t", { region: regionName(rid) })}<span class="dim">${st.cleared.includes(rid) ? t("raid_done") : next ? t("raid_need", { next: regionName(next.id) }) : ""}</span></div>
      <div class="need ${hm >= B.raid_gate ? "ok" : "no"}">${hm >= B.raid_gate ? "✓" : "✗"} ${t("need_heat", { n: starN(B.raid_gate), m: starN(hm) })}</div>
      ${need > 0 ? `<div class="need ${got >= need ? "ok" : "no"}">${got >= need ? "✓" : "✗"} ${t("need_stops", { n: Math.min(got, need), m: need })}</div>` : ""}
      <div class="row-btns" style="margin-top:7px"><button class="gold" data-raid="1" ${G.raidReady() ? "" : "disabled"}>${st.raid ? t("raid_live") : rcd > 0 ? t("raid_cd", { s: secs(rcd) }) : hm < B.raid_gate ? t("raid_need_heat", { n: starN(B.raid_gate) }) : got < need ? t("raid_need_stops", { n: need - got }) : t("raid_go")}</button></div></div>`;

    const hunt = G.huntInfo(rid);
    const trail = [];
    if (hunt.key) {
      trail.push(t("hunt.finds", { n: hunt.count }));
      const [hk, hid] = hunt.key.split(":");
      if (hk === "mob") trail.push(t("hunt.copies", { n: Math.min(3, st.mobs.filter(x => x.id === hid && rarOf("mob", x) === 0).length) }));
      if (hunt.misses) trail.push(t("hunt.tracks", { n: hunt.misses }));
    }
    const right = `<div class="box-card">${targetShelf(rid, hunt, t, artStyle)}
      <div class="hunt-trail">${trail.join(" · ")}</div></div>
      <div class="box-card"><div class="lsec-h">${t("region_t")}<span class="dim"><button class="sm" data-regdetail="1">${t("region_detail")}</button></span></div>` +
      DATA.regions.map(r => {
        const open = st.open.includes(r.id), cur = r.id === rid;
        const hi = G.huntInfo(r.id), f1 = hi.options.find(k => k.startsWith("item:")), f2 = hi.options.find(k => k.startsWith("mob:"));
        const loot = hi.key ? t("hunt.tracking", { name: huntName(hi.key) }) : [f1, f2].filter(Boolean).map(huntName).join("、");
        return `<div class="rgrow ${cur ? "cur" : ""} ${open ? "" : "locked"}"><b>${regionName(r.id)}</b><span class="small">${open ? t("heat_short", { n: starN(G.heatOf(r.id)), m: starN(G.heatMaxOf(r.id)) }) + (st.cleared.includes(r.id) ? " · " + t("cleared") : "") : t("region_locked", { prev: regionName(r.unlock) })}<br>${loot}</span>${cur ? `<span class="chip">${t("region_cur")}</span>` : open ? `<button class="sm gold" data-go="${r.id}" ${st.raid ? "disabled" : ""}>${t("region_go")}</button>` : ""}</div>`;
      }).join("") + `</div>
      <div class="box-card"><div class="lsec-h">${t("goals_t")}<span class="dim">${t("goal_bonus", { n: Math.round(G.goalBonus(rid) * 100) })}</span></div>` +
      [...new Set([R.kinds, ...camps.map(c => c.kinds || [])].flat())].map(k => {
        const n = (st.goals[rid] || {})[k] || 0, tier = G.goalTier(rid, k), nx = B.goal_tiers[tier];
        return `<div class="small">${t("goal_row", { region: regionName(rid), kind: t("kind." + k), n, next: nx ?? "—" })}<div class="bar2"><span style="width:${nx ? Math.min(100, n / nx * 100) : 100}%"></span></div></div>`;
      }).join("") + `</div>`;
    // 桌面分三栏（设计者 12-14：页签里不往下拉，左右分栏）：难度和讨伐 | 营地和效率 | 目标掉落、地区、目标
    if (!PHONE()) return `<div class="reg-split reg3"><div class="col">${heatBox + raidBox}</div><div class="col">${map + effBox}</div><div class="col">${right}</div></div>`;
    return `<div class="reg-split"><div>${heatBox + map + effBox + raidBox}</div><div>${right}</div></div>`;
  }
