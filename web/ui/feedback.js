  // ---------- 引擎事件消费 ----------
  let heatCheckAt = 0, lastJailToast = -1e9, lastEscToast = -1e9, lastLostToast = -1e9, lastChainToast = -1e9, chainSeen = -1, lastHeatTip = -1e9;
  // 反应在本次打开页面后头顶写过几次；条件写成纯文字（画在画布上）
  const rxTold = {};
  const rxPlainNeed = r => t("cond." + r.a) + " + " + t("cond." + r.b);
  const mpGet = () => $("magic-pill").getBoundingClientRect();
  const pkGet = () => $("pack-chip").getBoundingClientRect();
  const cvGet = () => cv.getBoundingClientRect();
  // 动效分档：×3 去掉 0 档（挨打闪白、出手前冲），×10 只留 2 档以上；不是选中层的也只留 1 档以上
  const tier0 = fi => !RM && ui.speed < 3 && (fi == null || fi === ui.activeFi || ui.speed === 1);
  const popAt = now => (fi, pos, txt, col, big, key, at) => {
      if (!pos) return;
      if (ui.speed >= 10 || (!big && ui.speed > 3)) return;
      if (key != null) { if (now - (popGate[key] || 0) < (big ? 460 : 280)) return; popGate[key] = now; }
      const baseY = Math.max(fi * FH + 16, pos[1] - 58);
      const stack = pops.filter(p => Math.abs(p.x - pos[0]) < 68 && Math.abs(p.y - baseY) < 34 && now - p.t < 620).length;
      if (stack >= 3 && at == null) return;
      if (pops.filter(p => p.fi === fi && now - p.t < 700).length >= 3) return;
      if (pops.length > 18) pops.shift();
      pops.push({ fi, x: pos[0] + (Math.random() - 0.5) * 6, y: baseY - Math.min(stack, 2) * 14, txt, col, big, t: at ?? now });
  };

  // ---------- 逐个结算的排队 ----------
  // 一次出手的道具、反应在核心里同一刻算完；这里按“先道具、再小反应、最后大反应、再结局”排开，
  // 每拍 320ms×0.85^i（最短 70ms），×3 减半；同一道具合成一拍，同种反应合成一拍写“×N”，伤害前三的放大并多停一拍。
  // 待演的伤害记在 beatOwe：头顶血条和层顶的来袭生命条先不扣这部分，演到才扣。×10 和减少动效不排队。
  const beatQ = [], beatOwe = {}, beatHold = {};
  let beatEnd = 0;
  const queueable = fx => !RM && ui.speed < 10 && fx.fi === ui.activeFi && (fx.type === "hit" || fx.type === "react" || fx.type === "consume" || fx.type === "settle");
  function owe(parts, k) { for (const [vid, n] of parts) { beatOwe[vid] = (beatOwe[vid] || 0) + k * n; if (beatOwe[vid] <= 0.5) delete beatOwe[vid]; } }
  function enqueue(batch, now) {
    const hits = {}, rxs = {}, cons = [], ends = [];
    for (const fx of batch) {
      const n = fx.n > 0 ? fx.n : 0;
      if (fx.type === "hit") {
        const k = fx.src + ":" + fx.uid, h = hits[k] || (hits[k] = { fx, n: 0, parts: [] });
        h.n += n; h.parts.push([fx.vid, n]); if (n > (h.fx.n || 0)) h.fx = fx;
      } else if (fx.type === "react") {
        const r = rxs[fx.rid] || (rxs[fx.rid] = { fx, n: 0, cnt: 0, parts: [] });
        r.n += n; r.cnt++; r.parts.push([fx.vid, n]); if (n > (r.fx.n || 0)) r.fx = fx;
      } else if (fx.type === "consume") cons.push({ fx, n, parts: [[fx.vid, n]] });
      else ends.push(fx);
    }
    const byN = (a, b) => a.n - b.n;
    const rx = Object.values(rxs).sort(byN), top = new Set(rx.filter(r => r.n > 0).slice(-3));
    const order = Object.values(hits).sort(byN).map(h => ({ ...h.fx, n: h.n, _parts: h.parts }))
      .concat(cons.sort(byN).map(c => ({ ...c.fx, _parts: c.parts })))
      .concat(rx.filter(r => !top.has(r)).map(r => ({ ...r.fx, n: r.n, _cnt: r.cnt, _parts: r.parts })))
      .concat(rx.filter(r => top.has(r)).map(r => ({ ...r.fx, n: r.n, _cnt: r.cnt, _parts: r.parts, _big: true })))
      .concat(ends);
    const k = ui.speed >= 3 ? 0.5 : 1;
    let at = Math.max(now, beatEnd);
    // 积压超过 3 秒就加快，不让演出越拖越晚
    const rush = at - now > 3000;
    order.forEach((fx, i) => {
      if (fx._big && !rush) at += 220 * k;
      fx._at = at;
      at += rush ? 30 : Math.max(70, 320 * Math.pow(0.85, i)) * k;
      if (fx._parts) owe(fx._parts, 1);
      if (fx.type === "settle" && fx.end !== "captured") beatHold[fx.vid] = true;
      beatQ.push(fx);
    });
    beatEnd = at;
  }
  function releaseBeats(now) {
    const out = [];
    // 切了层或调到 ×10：剩下的一次放完
    const flush = RM || ui.speed >= 10 || (beatQ.length && beatQ[0].fi !== ui.activeFi);
    while (beatQ.length && (flush || beatQ[0]._at <= now)) {
      const fx = beatQ.shift();
      if (fx._parts) owe(fx._parts, -1);
      if (fx.type === "settle") delete beatHold[fx.vid];
      fx._q = true; out.push(fx);
    }
    if (!beatQ.length) beatEnd = 0;
    return out;
  }
  // 画血条用：还没演到的伤害先加回去
  window.__beatHp = v => Math.min(v.hpMax, v.hp + (beatOwe[v.id] || 0));
  window.__beatHold = beatHold;
  window.__beatQ = () => beatQ.length;

  const sessionEvents=new Set([
    "spec","preset","raid_snapshot","feat","pack_drop","pack_open","pack_auto","map_found",
    "contract_won","contract_lost","capture","jail_full","recruit","ransom","pack_up",
    "pack_lost","ladder","heat_open","tier_open","party","party_lost","raid_win",
    "region_open","goal","glyph_move"
  ]);
  function ingestFx() {
    const now = performance.now();
    const st0 = S(), cc = st0.chainCut || 0;
    if (cc > chainSeen) { if (chainSeen >= 0 && now - lastChainToast > 60000) { lastChainToast = now; toast(t("chain_full", { name: t("rune.chain") })); } chainSeen = cc; } else if (chainSeen < 0) chainSeen = cc;
    if (now >= heatCheckAt && now - lastHeatTip > 90000 && G.heatOf(st0.region) < G.heatCapOf(st0.region)) {
      heatCheckAt = now + 1000;
      const m = G.metrics();
      // 有人逃走就不提示升难度，免得和地区页“升了会漏人”对不上（#181）
      if (m.avgClearS > 0 && m.avgClearS < (B.fast_clear_s || 3) && m.stopsPerMin >= 3 && m.stopRate >= 100) { lastHeatTip = now; toast(t("heat_low_tip")); bump($("heat-chip"), "pulse"); }
    }
    const fxs = G.drainFx(), stat = S().stat || {}, rxN = {};
    for (const fx of fxs) rememberFight(fx, now);
    cardBridge?.events(fxs);
    for (const fx of fxs) if (fx.type === "react") rxN[fx.rid] = (rxN[fx.rid] || 0) + 1;
    // 第一次触发的反应提示一句（#50 P2）：本批次里的次数就是累计次数 = 刚发现
    for (const id in rxN) if ((stat["rx:" + id] || 0) <= rxN[id] && !rxTold["new:" + id]) { rxTold["new:" + id] = 1; toast(t("kw_new_rx", { name: t("reaction." + id), a: G.REACTIONS[id] ? rxPlainNeed(G.REACTIONS[id]) : "" })); }
    // 逐个结算（设计者 12-15 选甲）：选中层这一帧的命中、反应、消耗、结局不一帧全出，排队一个个演
    if(cardBridge){
      // The old stage is unmounted visually. Preserve rewards, reports and
      // notifications without accumulating particles in its unpainted queues.
      for(const fx of fxs)if(sessionEvents.has(fx.type))one(fx,now);
      return;
    }
    const live = [], batch = [];
    for (const fx of fxs) (queueable(fx) ? batch : live).push(fx);
    if (batch.length) enqueue(batch, now);
    for (const fx of live) one(fx, now);
    for (const b of releaseBeats(now)) one(b, now);
  }
  // 掉落流水（#269）：开箱、俘虏、收编得到的部下和道具记最近几条，战报下面列出来
  const LOOT_N = 5;
  function noteLoot(src, kind, uid, now) { if (kind !== "item" && kind !== "mob" && kind !== "boss") return; ui.loot.unshift({ at: now, src, kind, uid }); if (ui.loot.length > LOOT_N * 2) ui.loot.length = LOOT_N * 2; }
  function one(fx, now) {
    if (fx.type === "pack_open" || fx.type === "pack_auto") for (const g of fx.got || []) noteLoot("chest", g.kind, g.uid, now);
    else if (fx.type === "recruit") noteLoot("recruit", fx.kind, fx.uid, now);
    const pop = popAt(now);
    {
      if (fx.type === "spec") {
        const boss = G.findBoss(fx.uid);
        if (boss) toast(t(fx.how === "swap" ? "spec_swapped" : "spec_applied", { name:nameOf("boss", boss) }));
        return;
      }
      if (fx.type === "preset") {
        if (fx.how === "switch") toast(t(fx.missing ? "preset_done_miss" : "preset_done", { name: presetName(G.presets().list[fx.i]), n: fx.missing }));
        if ($("mbox").querySelector("[data-preset]") && $("modal").classList.contains("on")) { if (fx.how === "switch") closeModal(); else showPresets(); }
        return;
      }
      if (fx.type === "raid_snapshot") { recordCrossing(fx); return; }
      if (fx.type === "feat") { toast(t("feat." + fx.id)); for (const w in TAB_FEAT) if (TAB_FEAT[w] === fx.id) newTabs.add(w); dirty = true; return; }
      if (fx.type === "hit") {
        if (!RM && fx.fi === ui.activeFi && ui.speed < 10 && fx.src === "item") {
          const p = vpos[fx.vid];
          if (p && p[2] === fx.fi && G.findItem(fx.uid)?.id === "spikes")
            spawnFx("fx.spikes",p[0],p[1]-1,{vid:fx.vid,fps:20});
        }
        if (!tier0(fx.fi)) return;
        if (fx.src === "item") {
          CardSheet.attack("i"+fx.uid,now);
          const ip = ipos[fx.fi + ":" + fx.si], vp = vpos[fx.vid];
          if (ip && vp && vp[2] === fx.fi && beams.length < 16) beams.push({ fi: fx.fi, x0: ip[0], y0: ip[1], x1: vp[0], y1: vp[1] - 20, col: (G.DATA.hits[fx.elem]?.color) || "#ffe08a", t: now });
        }
        // 出手的卡冲向挨打的那张；挨打的卡抖、溅碎屑（道具的碎屑等光弹到了再溅）
        const tgt = cpos["v" + fx.vid];
        if (fx.src === "mob") { CardSheet.attack("m"+fx.uid,now,tgt); }
        if (fx.src === "boss") { CardSheet.attack("b"+fx.uid,now,tgt); }
        const hitT = RM ? 0 : (CardMotion.impact[fx.src] ?? 0);
        CardSheet.hit("v"+fx.vid,now+hitT,cpos[fx.src?.[0]+fx.uid]);
        if (fx.src !== "item" && tgt && fx.fi === ui.activeFi) spawnSparks(tgt[0], tgt[1] - 10, (G.DATA.hits[fx.elem]?.color) || "#ffd0a0", 7, hitT);
        const vp = vpos[fx.vid];
        if (vp && vp[2] === fx.fi && fx.fi === ui.activeFi) {
          const cue = fx.elem === "blade" && fx.src === "mob" ? "fx.claw" : ELEM_FX[fx.elem] || "fx.impact";
          spawnFx(cue,vp[0],vp[1]-22,{flip:true,delay:hitT});
        }
      } else if (fx.type === "mob_atk" || fx.type === "boss_atk") {
        // 普通速度由排队的命中事件驱动，避免同一击先后冲两次。
        if (!RM && ui.speed>=3 && ui.speed<10) {
          const key=(fx.type==="mob_atk"?"m":"b")+fx.uid;
          CardSheet.attack(key,now,cpos["v"+fx.vid]);
        }
      } else if (fx.type === "v_atk") {
        const tk = (fx.boss ? "b" : "m") + fx.uid;
        const dash = !RM && ui.speed < 10;
        if (dash) { CardSheet.attack("v"+fx.vid,now,cpos[tk]); }
        if (tier0(fx.fi)) { CardSheet.hit(tk,now+(dash?CardMotion.impact.visitor:0),cpos["v"+fx.vid]); if (cpos[tk] && fx.fi === ui.activeFi) spawnSparks(cpos[tk][0], cpos[tk][1] - 10, "#ff9a7a", 7, dash ? CardMotion.impact.visitor : 0); const mp = mpos[fx.uid]; if (mp && fx.fi === ui.activeFi) spawnFx("fx.impact", mp[0] - 4, mp[1], { fps: 20, delay:CardMotion.impact.visitor }); }
      } else if (fx.type === "mob_down") {
        CardSheet.life("m"+fx.uid,true,now);
      } else if (fx.type === "boss_down") {
        CardSheet.life("b"+fx.uid,true,now);
        // 层主倒下：提示条写哪层、多久复活，那层闪红
        const b = G.findBoss(fx.uid), fl = S().floors[fx.fi];
        if (b && fl) { toast(t("boss_fell", { n: fl.depth, name: nameOf("boss", b), s: reviveTime(b.revive) })); flashes.push({ fi: fx.fi, t: now, rgb: "255,90,70" }); }
      } else if (fx.type === "revive") {
        CardSheet.life((fx.boss?"b":"m")+fx.uid,false,now);
        const mp = mpos[fx.uid]; if (mp && fx.fi === ui.activeFi) spawnFx("fx.heal", mp[0], mp[1] + 12, { fps: 18 });
      } else if (fx.type === "second" || fx.type === "ward_on" || fx.type === "recite" || (fx.type === "ward" && fx.broke)) {
        // 免死、骨盾、骨盾碎裂、重演：部下头顶写一个词
        const key = fx.type === "ward" ? "ward_break" : fx.type;
        pop(fx.fi, mpos[fx.uid], t("fx_" + key), key === "ward_break" ? "#ff9a7a" : "#e8e2c8", false, key + fx.uid);
      } else if (fx.type === "eat" || fx.type === "seal" || fx.type === "unseal") {
        // 引毒、封存、解封：冒险者头顶的标签条
        const vid = fx.vid ?? fx.who?.vid, p = vpos[vid], col = fx.tag === "poison" ? "#7fd44a" : "#e3a23c";
        if (p && fx.fi === ui.activeFi && tags.length < 8) tags.push({ vid, txt: t("fx_" + fx.type + "_tag", { n: Math.round(fx.n || 1), tag: t("cond." + fx.tag) }), col, t: now, dur: 1200 });
      } else if (fx.type === "mark_step") {
        const p = vpos[fx.vid];
        // 一队踩冰只写一次
        if (p && fx.fi === ui.activeFi && tags.length < 8 && !tags.some(g => g.txt === t("mark_step") && now - g.t < 1500)) tags.push({ vid: fx.vid, txt: t("mark_step"), col: "#8fd3ff", t: now, dur: 1200 });
      } else if (fx.type === "consume") {
        // 消耗：头顶闪“消耗燃烧”，伤害往上飘（流放之路 2 调研，12-13）
        const p = vpos[fx.vid], col = fx.tag === "burn" ? "#ff8338" : "#7fd44a";
        if (p && fx.fi === ui.activeFi && tags.length < 8) tags.push({ vid: fx.vid, txt: t("fx_consume_tag", { k: Math.round(fx.k || 0), tag: t("cond." + fx.tag) }), col, t: now, dur: 1200 });
        if (fx.n) pop(fx.fi, p, "-" + nf(fx.n), col, true, null, now);
        if (p && fx.fi === ui.activeFi) spawnFx("fx.ring", p[0], p[1] - 22, { fps: 18 });
      } else if (fx.type === "react") {
        // 连锁逐环亮：每环间隔 420ms×0.85^i，最短 110ms
        const r = G.REACTIONS[fx.rid], p = vpos[fx.vid];
        const lbl = fx.n > 0 ? "−" + nf(Math.round(fx.n)) : "";
        let at = now;
        if (!RM && ui.speed < 10 && !fx._q) {
          const c = chains[fx.vid] && now < chains[fx.vid].next + 600 ? chains[fx.vid] : (chains[fx.vid] = { i: 0, next: now });
          at = Math.max(now, c.next); c.next = at + Math.max(110, 420 * Math.pow(0.85, c.i)); c.i++;
        }
        // 反应名：头顶闪一下的小标（不飘、不写括号）；数字照常往上飘，和别的字错开一行
        // 头几次写成算式“沾油 + 火 → 点燃”，之后只写名字；×3 以上只写名字（#50 P1）
        const nm = t("reaction." + fx.rid), seenN = rxTold[fx.rid] = (rxTold[fx.rid] || 0) + 1;
        const cnt = fx._cnt || 1;
        const txt = cnt > 1 ? t("rx_times", { name: nm, n: cnt }) : r && seenN <= (B.rx_formula_n || 3) && ui.speed < 3 ? t("rx_formula", { a: rxPlainNeed(r), name: nm }) : nm;
        if (p && fx.fi === ui.activeFi && tags.length < 8 && !tags.some(g => g.vid === fx.vid && (g.txt === nm || g.txt === txt) && Math.abs(g.t - at) < 300)) tags.push({ vid: fx.vid, txt, col: (r && r.color) || "#ffe08a", t: at, dur: txt === nm ? 650 : 1300 });
        // 有演出的反应（点燃、毒爆、暴击）走六拍，数字在章上滚；其余照旧闪环、飘字
        const val = fx.n || 0, fmt = v => "−" + nf(Math.round(v));
        // 排队来的：只有伤害前三的走六拍或大字，其余只写名字和小字
        const shown = r && r.show && p && fx.fi === ui.activeFi && (!fx._q || fx._big) && rxShow(fx, r, at, val, fmt, cnt);
        if (lbl && !shown) pop(fx.fi, p, lbl, (r && r.color) || "#ffe08a", !!fx._big, null, at);
        if (fx._big && !shown && fx.fi === ui.activeFi) flashes.push({ fi: fx.fi, t: at, rgb: "255,224,138" });
        if (p && fx.fi === ui.activeFi && !shown) spawnFx("fx.ring", p[0], p[1] - 22, { delay: at - now, fps: 18 });
      } else if (fx.type === "settle") {
        const pos = vpos[fx.vid];
        if (pos && !RM && (fx.end === "dead" || fx.end === "dual" || fx.end === "fled" || fx.end === "escaped") && ghosts.length < 12 && ui.speed < 10) {
          const key="v"+fx.vid;
          if(fx.end==="dead" || fx.end==="dual") CardSheet.life(key,true,now,true);
          ghosts.push({key,origin:cpos[key],kind: fx.kind, fi:fx.fi, rank:pos[4] || 0, look: pos[3], x: pos[0], y: pos[1], t: now, dur: fx.end === "fled" ? 700 : 900, mode: fx.end === "escaped" ? "exit" : fx.end === "fled" ? "run" : "fall" });
          if (fx.end !== "fled" && fx.end !== "escaped" && fx.fi === ui.activeFi) { spawnFx("fx.skull", pos[0], pos[1] - 30, { fps: 12 }); spawnFx("fx.spark", pos[0], pos[1] - 20, { fps: 14, delay: 120 }); }
        }
        if (fx.end !== "escaped") {
          const batch = ui.speed >= 10 && bursts.find(b => b.fi === fx.fi && b.fast && now - b.t < 550);
          if (batch) { batch.n += fx.gained; batch.txt = "+" + nf(batch.n); }
          else if (pos && !bursts.some(b => Math.abs(b.x - pos[0]) < 44 && Math.abs(b.y - pos[1]) < 60 && now - b.t < 460)) {
            bursts.push({ fi: fx.fi, n:fx.gained, fast:ui.speed>=10, x:pos[0], y: Math.max(fx.fi * FH + 30, pos[1] - 48), txt: "+" + nf(fx.gained), sub: t("end_" + fx.end) + " ×" + fx.mult, t: now });
          }
          if (!RM && crystals.length < 10) {
            const br = cvGet(), mp = mpGet();
            const on = pos && fx.fi === ui.activeFi, x0 = br.left + (on ? pos[0] * ZK : br.width * 0.5), y0 = br.top + (on ? (pos[1] - 20 - ui.activeFi * FH) * ZK : br.height * 0.5);
            for (let k = 0; k < Math.min(4, 1 + Math.floor(Math.log10(fx.gained + 1))); k++) {
              crystals.push({ x0, y0, tx: mp.left + 16, ty: mp.top + 14, cx: (x0 + mp.left) / 2 + (Math.random() - 0.5) * 80, cy: Math.min(y0, mp.top) - 20, t0: now + k * 40, dur: 480 });
            }
          }
        }
        // 本层最后一个冒险者倒下：层顶写“击退”，画面一震
        if (fx._q && fx.end !== "escaped" && fx.end !== "fled" && !Object.keys(beatHold).length && !S().visitors.some(v => !v.done && v.fi === fx.fi && v.progress >= 0)) {
          banners.push({ fi: fx.fi, txt: t("wave_clear"), col: "#ffd36a", t: now });
          if (!RM && $("tower").animate) $("tower").animate([{ transform: "translate(0,0)" }, { transform: "translate(-3px,1px)" }, { transform: "translate(3px,-1px)" }, { transform: "translate(0,0)" }], { duration: 220 });
        }
        delete vpos[fx.vid]; delete chains[fx.vid];
      } else if (fx.type === "cast") {
        flashes.push({ fi: fx.fi, t: now, rgb: "175,150,255" });
        if (fx.fi === ui.activeFi) { let k = 0; for (const id in vpos) { const vp = vpos[id]; if (vp[2] === fx.fi && k < 5) spawnFx("fx.bolt", vp[0], vp[1] - 26, { delay: 60 * k++, fps: 18 }); } }
        if (!banners.some(b => b.fi === fx.fi && now - b.t < 900)) banners.push({ fi: fx.fi, txt: t("skill." + fx.id), col: "#dfd2ff", t: now });
        bump($("skillbar").children[fx.slot], "fire");
      } else if (fx.type === "boss_skill") {
        CardSheet.attack("b"+fx.uid,now);
        if (fx.fi === ui.activeFi) { let k = 0; for (const id in vpos) { const vp = vpos[id]; if (vp[2] === fx.fi && k < 5) spawnFx("fx.boom", vp[0], vp[1] - 22, { delay: 70 * k++, fps: 16 }); } }
        if (!banners.some(b => b.fi === fx.fi && now - b.t < 900)) banners.push({ fi: fx.fi, txt: t("boss_skill." + fx.id).split("：")[0], col: "#ffb08a", t: now });
      } else if (fx.type === "boss_enter") {
        flashes.push({ fi: fx.fi, t: now, rgb: "210,75,60" });
        { const fl = S().floors[fx.fi], mp = fl && fl.boss && mpos[fl.boss]; if (mp && fx.fi === ui.activeFi) spawnFx("fx.dark", mp[0], mp[1], { sc: 2, fps: 18 }); }
        banners.push({ fi: fx.fi, txt: t("exposed"), col: "#ff8a78", t: now });
      } else if (fx.type === "vskill") {
        pop(fx.fi, vpos[fx.vid], t("vskill." + fx.id), "#9fd0ff", true);
      } else if (fx.type === "pack_drop" || fx.type === "pack_auto") {
        if (!cardBridge && !RM && chests.length < 6) {
          const br = cvGet(), pk = pkGet();
          const x0 = br.left + br.width * 0.55, y0 = br.top + br.height * 0.5;
          chests.push({ x0, y0, tx: pk.left + pk.width / 2, ty: pk.top + pk.height / 2, cx: (x0 + pk.left) / 2, cy: Math.min(y0, pk.top) - 26, tier: fx.tier || 0, t0: now, dur: 580 });
        }
        if (fx.type === "pack_drop" && fx.tier >= 2) toast(t("toast_pack_t", { tier: LOC.tier[fx.tier] }));
        dirty = true;
      } else if (fx.type === "map_found" || fx.type === "contract_won" || fx.type === "contract_lost") {
        toast(fx.type==="map_found"?t("v_found"):fx.type==="contract_won"?t("v_won",{item:t("item."+fx.item)}):t("v_lost")); dirty=true;
      } else if (fx.type === "capture") {
        // 入牢提示即时出现。收牌与它同步，不等连锁队列里的结算飘字。
        const pos=vpos[fx.vid];
        if (pos && pos[2]===ui.activeFi && !RM && ui.speed<10 && ghosts.length<12) {
          ghosts.push({kind:fx.kind,fi:pos[2],rank:fx.rar||0,look:pos[3],x:pos[0],y:pos[1],t:now,dur:900,mode:"capture"});
        }
        if(ui.tab!=="team" && !placing) jailOpen=true;
        const inmate = S().jail?.find(e => e.visitorId === fx.vid);
        const face = dolls.badge(dolls.member(inmate || {...fx, visitorId:fx.vid},fx.kind,"captive",S().seed));
        toast(t("cap_t", { name: advName(fx) || t("kind." + fx.kind) }),face,fx.vid); bump($("page-nav").querySelector('[data-w="team"]'), "pulse"); dirty = true;
      } else if (fx.type === "jail_full") {
        if (now - lastJailToast > 30000) { lastJailToast = now; toast(t("cap_full_t")); }
      } else if (fx.type === "recruit") {
        const o = fx.kind === "boss" ? G.findBoss(fx.uid) : fx.kind === "mob" ? G.findMob(fx.uid) : null;
        if (fx.uid!==lastRecruit) toast(fx.kind === "soul" ? t("recruit_soul_t") : t(fx.kind === "boss" ? "recruit_boss_t" : "recruit_mob_t", { name: advName(o) || nameOf(fx.kind, o) }), o && dolls.badge(allyLook(fx.kind,o))); dirty = true;
      } else if (fx.type === "ransom") {
        toast(t("ransom_t", { g: nf(fx.n) })); dirty = true;
      } else if (fx.type === "pack_up") {
        toast(t("pack_up", { tier: LOC.tier[2] }));
      } else if (fx.type === "pack_lost") {
        if (now - lastLostToast > 15000) { lastLostToast = now; toast(t("pack_full_tip")); }
      } else if (fx.type === "ladder") {
        toast(t("ladder_got", { n: fx.n + 1, what: fx.got.kind === "skill" && fx.got.id ? t("skill." + fx.got.id) : t("ladder." + fx.got.kind) }));
      } else if (fx.type === "heat_open") {
        bump($("heat-chip"), "pulse");
        toast(t("heat_open", { n: fx.n + 1 }));
      } else if (fx.type === "tier_open") {
        toast(t("tier_open", { name: LOC.tier_name[fx.n] }));
      } else if (fx.type === "party" && fx.treasure) {
        toast(t("toast_treasure"));
      } else if (fx.type === "party_lost") {
        if (fx.raid) raidResult(false);
        else if (now - lastEscToast > 22000) { lastEscToast = now; toast(t("toast_escaped", { n: fx.n })); }
      } else if (fx.type === "raid_win") {
        // 3 档：只有打退讨伐队才震屏
        if (!RM && $("tower").animate) $("tower").animate([{ transform: "translate(0,0)" }, { transform: "translate(-4px,2px)" }, { transform: "translate(4px,-2px)" }, { transform: "translate(-2px,1px)" }, { transform: "translate(0,0)" }], { duration: 320 });
        raidResult(true, fx.region); dirty = true;
      } else if (fx.type === "region_open") {
        setTimeout(() => toast(t("toast_region", { name: regionName(fx.id) })), 1400);
      } else if (fx.type === "goal") {
        toast(t("toast_goal", { kind: t("kind." + fx.kind), tier: fx.tier, n: Math.round(B.goal_bonus * 100) }));
      } else if (fx.type === "glyph_move") {
        toast(fx.back ? t("glyph_moved_back", { n: fx.moved, k: fx.back }) : t("glyph_moved", { n: fx.moved }));
        dirty = true;
      } else if (fx.type === "install" || fx.type === "uninstall" || fx.type === "levelup" || fx.type === "slot" || fx.type === "dig" || fx.type === "rune") {
        if (fx.fi != null) flashes.push({ fi: fx.fi, t: now, rgb: "255,224,138" });
        if (fx.fi === ui.activeFi && fx.uid) { const mp = mpos[fx.uid] || (fx.si != null && ipos[fx.fi + ":" + fx.si]); if (mp) spawnFx("fx.stars", mp[0], mp[1], { fps: 20, delay:CardMotion.impact.visitor }); }
        if (fx.uid) glowUids.add(fx.uid);
        dirty = true;
      }
    }
  }

  const floorNews = new Map();
  function rememberFight(fx, now) {
    if (fx.fi == null) return;
    let label, art;
    if (fx.type === "cover") {
      label = t("cover_note",{who:t("kind."+fx.kind)}); art = "icon.shield";
      const dir = Math.sign((vpos[fx.ally]?.[0] || 0) - (vpos[fx.vid]?.[0] || 0));
      CardSheet.cover("v"+fx.vid,now,dir);
      if (fx.fi === ui.activeFi) tags.push({vid:fx.vid,txt:t("cover"),col:"#92defa",t:now,dur:900});
    } else if (fx.type === "pickup") {
      label = t("take_note"); art = "icon.sack";
    } else if (fx.type === "react") {
      art = fx.rid === "drop_loot" ? "icon.sack" : fx.rid === "burden" ? "item.barrel" : null;
      const result = fx.rid === "drop_loot" ? t("bag_note") : fx.rid === "burden" ? t("slow_note") : G.REACTIONS[fx.rid] ? rxPlainNeed(G.REACTIONS[fx.rid]) : "";
      label = t("reaction."+fx.rid)+" · "+result;
    } else return;
    const rows = floorNews.get(fx.fi) || [];
    const personal = fx.type !== "react" || ["burden","drop_loot"].includes(fx.rid);
    // 同一反应只占一行。给最近的掩护、负重和捡包留位置。
    const i = rows.findIndex(r => r.label === label);
    const previous = i < 0 ? null : rows.splice(i, 1)[0];
    const n = previous && now - previous.at < 15000 ? previous.n + 1 : 1;
    rows.unshift({ label, art, rid:fx.rid, n, personal, at:now });
    if (rows.length > 5) {
      const old = rows.findLastIndex(r => !r.personal || now - r.at > 15000);
      rows.splice(old > 0 ? old : 5, 1);
    }
    floorNews.set(fx.fi, rows);
  }
  function recentNews(fi) {
    const now = performance.now();
    return (floorNews.get(fi) || []).filter(r => now - r.at < 15000)
      .sort((a, b) => Number(b.personal) - Number(a.personal));
  }
  function newsRow(r) {
    return `<div class="hunt-event">${r.art ? sprite(r.art,22) : medal(r.rid)}${r.label}${r.n>1 ? " ×"+r.n : ""}</div>`;
  }
  function battleLine(fi) {
    const r = recentNews(fi)[0];
    return r ? newsRow(r) : "";
  }
  function battleLog(fi) {
    const last = S().recentParties?.at(-1);
    const events = recentNews(fi).slice(0,4).map(newsRow).join("");
    return `<div class="hunt-log">${events}</div>
      ${last?.total && last.region === S().region ? '<div class="small">'+t("trial_team",{n:last.stopped,m:last.total})+'</div>' : ""}
      ${huntRates()}`;
  }

  // 只列出当前营地及本区能掉的装备。符文还未开放时隐藏符文列。
  function sourceGuide(rid, info) {
    const rows = [];
    for (const kind of new Set(G.kindsIn(rid))) {
      const pref = B.source_pool[kind];
      if (!pref) continue;
      const gear = info.options.filter(key => pref[0].includes(key.split(":")[1])).map(huntName);
      const runes = G.featOpen("glyph") ? pref[1].map(k => t("affix_name."+k)) : [];
      if (!gear.length && !runes.length) continue;
      const pic = dolls.badge(dolls.appearance({id:0,kind},S().seed),false) || guyKey(kind);
      rows.push(`<div class="source-row${info.sources.includes(kind) ? " selected" : ""}">${sprite(pic,36)}<b>${t("kind."+kind)}</b>
        <span>${gear.join("、") || "—"}</span>${runes.length ? '<span>'+runes.join("、")+'</span>' : ""}</div>`);
    }
    return rows.length ? `<div class="source-list"><div class="source-row"><b>${t("source_who")}</b><span>${t("source_gear")}</span>${G.featOpen("glyph") ? '<span>'+t("source_rune")+'</span>' : ""}</div>${rows.join("")}</div>` : "";
  }
