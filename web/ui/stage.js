  // ---------- 战场：当前层的道具、部下和来袭者 ----------
  const cv = $("cv"), ctx = cv.getContext("2d");
  const fxc = $("fxc"), fctx = fxc.getContext("2d");
  let hitList = [], FH = 124, CW = 600, ZK = 1;
  const vpos = {}, ipos = {}, readySeen = {};
  const pops = [], beams = [], bursts = [], crystals = [], chests = [], flashes = [], lunges = {}, hurts = {}, banners = [], popGate = {}, ghosts = [], chains = {};
  const mobDeadAt = {}, riseAt = {};
  const RAR_COL = ["#8f857b", "#5ca8eb", "#c47ef0", "#e0559b", "#f4a626", "#ff4d4d"];
  const TIER_COL = ["#b0885a", "#d69454", "#9ec4f0", "#ffd559"];
  const SC = 2, BSC = 1;
  const corridor = new Image();
  corridor.src = "__BATTLE__";
  const TINT_OF = { village: null, border: null, trade: "rgba(255,200,120,0.10)", outpost: "rgba(80,110,170,0.16)", citadel: null };
  const WH = 40;
  // 道道：后排道具、中排小怪、前排冒险者（离地面顶的距离）
  const LANE = { back: 26, mid: 56, front: 84 };
  const ITEM_X = [0.085, 0.185, 0.285, 0.385];
  const MOB_X = [0.53, 0.625, 0.72, 0.815];
  const BOSS_X = 0.915;
  const FIGHT_X = [0.465, 0.405, 0.345, 0.285, 0.225];
  const MAX_VIS = 5;
  const sfx = [], mpos = {}, tags = [], lastV = {};
  const shownHp = v => (window.__beatHp ? window.__beatHp(v) : v.hp);

  const bgCache = {};
  // Tile wide screens instead of stretching the corridor across the desktop.
  function sceneBg(W) {
    if (bgCache.width === W && bgCache.ok === corridor.complete) return bgCache.c;
    const off = document.createElement("canvas");
    off.width = Math.ceil(W); off.height = FH;
    const o = off.getContext("2d");
    o.imageSmoothingEnabled = false;
    o.fillStyle = "#17132b"; o.fillRect(0,0,W,FH);
    if (corridor.naturalWidth) {
      const cols = Math.max(1,Math.round(W/384));
      for(let i=0;i<cols;i++){
        const x=Math.round(i*W/cols);
        o.drawImage(corridor,x,0,Math.round((i+1)*W/cols)-x,FH);
      }
    }
    Object.assign(bgCache,{width:W,ok:corridor.complete,c:off});
    return off;
  }

  function drawBar(x, y, w, h, ratio, col) {
    ctx.fillStyle = "#09070c"; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = col; ctx.fillRect(x, y, Math.max(0, Math.min(1, ratio)) * w, h);
  }
  const hurtK = (key, now) => { const t0 = hurts[key]; return t0 ? Math.max(0, 1 - (now - t0) / 180) : 0; };
  // Static sprites lean back during the last tick and hold the impact briefly.
  // Only the drawing moves. Hitboxes, formation and engine ticks stay fixed.
  function stance(unit,engaged,attack,hurt,reach) {
    if (RM || ui.speed >= 10) return 0;
    if (ui.speed >= 3) return -Math.round(attack*reach*.5);
    if (attack > 0) return -Math.round(reach * Math.min(1,attack*1.32)**2);
    if (hurt > 0) return Math.round(5*hurt*hurt);
    const until=(Math.ceil(unit.atkT*10)/10-acc)/TS;
    return engaged && until>0 && until<.2 ? Math.round(4*(1-until/.2)) : 0;
  }
  function withFlash(k, fn) {
    if (k > 0.45 && !RM) { ctx.save(); ctx.filter = "brightness(2.6)"; fn(); ctx.restore(); } else fn();
  }
  const shadow = (x, y, rx) => { ctx.fillStyle = "#0000004d"; ctx.beginPath(); ctx.ellipse(x, y - 1, rx, rx * 0.3, 0, 0, Math.PI * 2); ctx.fill(); };
  // 复活中：淡蓝剪影（35%）+ 脚下读秒环
  const silCache = {};
  function drawSil(key, fr, x, y, sc) {
    const f = LIBM[key]; if (!f || !LIBI.complete) return;
    const i = ((fr % f.length) + f.length) % f.length, ck = key + ":" + i;
    let c = silCache[ck];
    if (!c) {
      const [sx, sy, w, h] = f[i]; c = document.createElement("canvas"); c.width = w; c.height = h;
      const o = c.getContext("2d"); o.drawImage(LIBI, sx, sy, w, h, 0, 0, w, h); o.globalCompositeOperation = "source-in"; o.fillStyle = "#c9d6ff"; o.fillRect(0, 0, w, h);
      silCache[ck] = c;
    }
    ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 0.35;
    ctx.drawImage(c, Math.round(x - c.width * sc / 2), Math.round(y - c.height * sc), c.width * sc, c.height * sc);
    ctx.globalAlpha = 1;
  }
  const reviveMax = {};
  function reviveRing(uid, x, y, left) {
    const mx = reviveMax[uid] = Math.max(reviveMax[uid] || 0, left), k = mx > 0 ? 1 - left / mx : 1;
    ctx.lineWidth = 3; ctx.strokeStyle = "#0b0a12b0"; ctx.beginPath(); ctx.ellipse(x, y - 2, 15, 6, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#9fc4ff"; ctx.beginPath(); ctx.ellipse(x, y - 2, 15, 6, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
    // 读秒只写在下面的槽位格子上：战场上这里正是击退飘字出来的地方，写了会叠在一起（#645）
  }
  function spawnFx(key, x, y, opt) {
    if (RM || sfx.length >= 24) return;
    sfx.push({ key, x, y, vid:opt?.vid, t: performance.now() + ((opt && opt.delay) || 0), fps: (opt && opt.fps) || 16, sc: (opt && opt.sc) || SC, flip: opt && opt.flip, fi: opt?.fi ?? ui.activeFi });
  }
  const ELEM_FX = { blade: "fx.blade", fire: "fx.fire", poison: "fx.poison", dark: "fx.dark" };
  const guyKey = kind => LIBM["adv." + kind] ? "adv." + kind : "adv.novice";

  function idleLift(unit, now) {
    if (RM || unit.revive > 0) return 0;
    const flying = ["bat","wisp","moth","shade","lich"].includes(unit.id);
    const wave = Math.sin(now/(flying ? 170 : 320) + unit.uid*2);
    return flying ? Math.round(5+wave*3) : wave>.45 ? 1 : 0;
  }
  function drawFloor(fi, W, now) {
    const st = S(), fl = st.floors[fi];
    if (!fl) return;
    // 结局还在排队演的冒险者留在场上，演到结局才倒下（逐个结算）
    const hold = window.__beatHold || {}, seen = new Set();
    const vsHere = st.visitors.filter(v => v.fi === fi && v.progress >= 0 && (!v.done || hold[v.id]));
    for (const v of vsHere) { lastV[v.id] = v; seen.add(v.id); }
    for (const id in hold) { const v = lastV[id]; if (v && v.fi === fi && !seen.has(v.id)) vsHere.push(v); }
    for (const id in lastV) if (!seen.has(+id) && !seen.has(id) && !hold[id]) delete lastV[id];
    const engaged = vsHere.some(v => v.state === "fight");
    const y0 = fi * FH, EDGE = 4;
    const last = fi === st.floors.length - 1, clear = G.floorClear(fl);
    const want = drag && drag.on ? drag.kind : null;
    const pulse = 0.55 + 0.4 * Math.sin(now / 170);
    const yBack = y0 + WH + LANE.back, yMid = y0 + WH + LANE.mid, yFront = y0 + WH + LANE.front;
    const X = u => Math.round(W * u);
    hitList.push({ kind: "floor", fi, x: 0, y: y0, w: W, h: FH });

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sceneBg(W), 0, y0);
    const tint = TINT_OF[st.region];
    if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, y0, W, FH); }
    // 越深越暗
    if (fi) { ctx.fillStyle = `rgba(8,5,12,${Math.min(0.3, fi * 0.1).toFixed(2)})`; ctx.fillRect(0, y0, W, FH - EDGE); }
    ctx.fillStyle = "#0b080e"; ctx.fillRect(0, y0 + FH - EDGE, W, EDGE);

    if (!RM) {
      ctx.fillStyle="#ffbd7277";
      for (let j=0; j<10; j++){
        const phase=(now/1700+j*.73)%1;
        ctx.fillRect(Math.round(W*((j*.37+.04)%1)+4*Math.sin(j+phase*4)),y0+Math.round(53-phase*46),1,2);
      }
    }
    const ff = flashes.find(f => f.fi === fi && now - f.t < 420);
    if (ff && !RM) { ctx.fillStyle = `rgba(${ff.rgb},${(0.22 * (1 - (now - ff.t) / 420)).toFixed(2)})`; ctx.fillRect(0, y0, W, FH - EDGE); }

    // 后排：道具摆件，固定①–④的位置
    fl.items.forEach((uid, si) => {
      const sx = X(ITEM_X[si] ?? 0.3), sy = yBack, it = uid && G.findItem(uid);
      const selHere = ui.slotSel && ui.slotSel.kind === "item" && ui.slotSel.fi === fi && ui.slotSel.si === si;
      ipos[fi + ":" + si] = [sx, sy - 16];
      hitList.push({ kind: "item", fi, si, x: sx - 22, y: sy - 46, w: 44, h: 52 });
      if (it) {
        const key = itemKey(it), lp = lunges["i" + uid], lk = lp ? Math.max(0, 1 - (now - lp) / 300) : 0;
        shadow(sx, sy, 14);
        if (lk > 0 && !RM) { ctx.fillStyle = `rgba(255,224,138,${(0.35 * lk).toFixed(2)})`; ctx.beginPath(); ctx.ellipse(sx, sy - 10, 18, 14, 0, 0, Math.PI * 2); ctx.fill(); }
        const lift = key.endsWith(".leg") ? idleLift(it, now) : 0;
        drawLib(ctx, key, 0, sx, sy - lift - Math.round(lk * 5), W < 420 ? .67 : .88);
        const cd = G.itemCd(it);
        if (it.cdT > 0 && cd > 0) drawBar(sx - 14, sy + 3, 28, 3, 1 - it.cdT / cd, "#ffd36a");
      }
      if (!it || selHere || want === "item") {
        ctx.strokeStyle = selHere ? "#ffe08a" : want === "item" ? `rgba(255,212,102,${pulse.toFixed(2)})` : "#c8b89a99";
        ctx.lineWidth = selHere || want === "item" ? 2 : 1.2;
        if (!it) ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.ellipse(sx, sy - 1, 15, 5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        if (!it) { ctx.font = "900 14px sans-serif"; ctx.fillStyle = want === "item" ? "#ffe59c" : "#d8c8ac"; ctx.textAlign = "center"; ctx.fillText("+", sx, sy - 7); ctx.textAlign = "left"; }
      }
    });

    // 中排：小怪站成一道防线（行走帧原地踏步，朝左迎敌）
    fl.mobs.forEach((uid, si) => {
      const sx = X(MOB_X[si] ?? 0.65), sy = yMid + (si % 2 ? 4 : -2), m = uid && G.findMob(uid);
      const selHere = ui.slotSel && ui.slotSel.kind === "mob" && ui.slotSel.fi === fi && ui.slotSel.si === si;
      hitList.push({ kind: "mob", fi, si, x: sx - 20, y: sy - 54, w: 40, h: 60 });
      if (!m || selHere || want === "mob") {
        ctx.strokeStyle = selHere ? "#ffe08a" : want === "mob" ? `rgba(255,212,102,${pulse.toFixed(2)})` : "#c0b0d099";
        ctx.lineWidth = selHere || want === "mob" ? 2 : 1.2;
        if (!m) ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.ellipse(sx, sy - 1, 15, 5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        if (!m) { ctx.font = "900 14px sans-serif"; ctx.fillStyle = want === "mob" ? "#ffe59c" : "#d4c6e6"; ctx.textAlign = "center"; ctx.fillText("+", sx, sy - 7); ctx.textAlign = "left"; return; }
      }
      const mx = G.mobMax(m), dead = m.revive > 0;
      if (dead && !mobDeadAt[uid]) { mobDeadAt[uid] = now; spawnFx("fx.smoke", sx, sy - 18, { fps: 12 }); }
      if (!dead && mobDeadAt[uid]) { delete mobDeadAt[uid]; if (!RM) riseAt[uid] = now; }
      const fk = dead && !RM ? Math.min(1, (now - mobDeadAt[uid]) / 320) : dead ? 1 : 0;
      const rk = riseAt[uid] ? Math.max(0, 1 - (now - riseAt[uid]) / 420) : 0;
      const lp = lunges["m" + uid], lk = lp ? Math.max(0, 1 - (now - lp) / 190) : 0;
      const hk = hurtK("m" + uid, now);
      const look = allyLook("mob", m), key = mobKey(m), scale = W < 420 ? .72 : .92, h = look ? 50 : libH(key, scale);
      mpos[uid] = [sx, sy - h / 2];
      const fr = dead || RM ? 0 : Math.floor(now / (lk > 0 ? 90 : 210) + si * 1.3);
      if (!dead) { ctx.strokeStyle = "#6aa8ffb0"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(sx, sy - 1, 15, 5, 0, 0, Math.PI * 2); ctx.stroke(); }
      if (dead) { if (!drawAlly(look, m, now, sx, sy, 0, 0, engaged)) drawSil(key, 0, sx, sy, scale); reviveRing(uid, sx, sy, m.revive); return; }
      delete reviveMax[uid];
      shadow(sx, sy, 14);
      if (!drawAlly(look, m, now, sx, sy, lk, hk, engaged)) withFlash(hk, () => drawLib(ctx, key, fr, sx + stance(m,engaged,lk,hk,10), sy + Math.round(rk * 8) - idleLift(m, now), scale, false, 1 - rk * 0.7));
      if (m.hp < mx.hp) drawBar(sx - 11, Math.max(y0 + 2, sy - h - 4), 22, 3, m.hp / mx.hp, "#62c97a");
      // 我方也会沾上标签（友伤不减轻）：小怪头上写层数
      if (m.st) { let cx = sx - 11; const cy = Math.max(y0 + 2, sy - h - 4) - 11; ctx.font = "800 8px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (const [id, col] of ST_CHIPS) { const n = m.st[id]; if (!n || n === true) continue; const txt = String(Math.round(n)), w = Math.max(9, ctx.measureText(txt).width + 4);
          ctx.fillStyle = "#09070c"; ctx.fillRect(cx - 1, cy - 1, w + 2, 11); ctx.fillStyle = col; ctx.fillRect(cx, cy, w, 9); ctx.fillStyle = "#140c08"; ctx.fillText(txt, cx + w / 2, cy + 5); cx += w + 3; }
        ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; }
    });

    // 中排右端：首领台（大一号，脚下一圈光）
    {
      const sx = X(BOSS_X), sy = yFront - 4, b = fl.boss && G.findBoss(fl.boss);
      const selHere = ui.slotSel && ui.slotSel.kind === "boss" && ui.slotSel.fi === fi;
      hitList.push({ kind: "boss", fi, si: 0, x: sx - 26, y: sy - 70, w: 52, h: 76 });
      const col = b ? G.BOSSES[b.id].color : "#6b5534";
      const g = ctx.createRadialGradient(sx, sy - 2, 2, sx, sy - 2, 26);
      g.addColorStop(0, col + "70"); g.addColorStop(1, col + "00");
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sx, sy - 2, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
      if (selHere || want === "boss" || !b) {
        ctx.strokeStyle = selHere ? "#ffe08a" : want === "boss" ? `rgba(255,212,102,${pulse.toFixed(2)})` : "#c8a06099";
        ctx.lineWidth = selHere || want === "boss" ? 2 : 1.2; if (!b) ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.ellipse(sx, sy - 2, 20, 6, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      if (!b) drawLib(ctx, "icon.boss", 0, sx, sy - 6, 0.75, false, 0.55);
      else {
        const dead = b.revive > 0, lp = lunges["b" + b.uid], lk = lp ? Math.max(0, 1 - (now - lp) / 220) : 0, hk = hurtK("b" + b.uid, now);
        const rk = riseAt[b.uid] ? Math.max(0, 1 - (now - riseAt[b.uid]) / 420) : 0;
        const look = allyLook("boss", b), key = bossKey(b), bsc = BSC, h = look ? 50 : libH(key, bsc);
        mpos[b.uid] = [sx, sy - h / 2];
        if (b.exposed && !dead) { ctx.fillStyle = "#d9554833"; ctx.fillRect(sx - 26, sy - h - 4, 52, h + 6); }
        const fr = dead || RM ? 0 : Math.floor(now / (lk > 0 ? 90 : 240));
        // 兽形层主（beasts.png）朝右，翻过来面向冒险者；出手、受击、倒地各有一格
        const beast = !look && LIBM["boss." + b.id + ".down"], pose = p => beast ? "boss." + b.id + "." + p : key;
        if (dead) { if (!drawAlly(look, b, now, sx, sy, 0, 0, b.exposed)) { if (beast) drawLib(ctx, pose("down"), 0, sx, sy, bsc, true, 0.55); else drawSil(key, 0, sx, sy, bsc); } reviveRing(b.uid, sx, sy, b.revive); }
        else {
          delete reviveMax[b.uid];
          shadow(sx, sy, 18);
          if (!drawAlly(look, b, now, sx, sy, lk, hk, b.exposed)) withFlash(hk, () => drawLib(ctx, lk > 0 && !RM ? pose("attack") : hk > 0 && !RM ? pose("hurt") : key, fr, sx + stance(b,b.exposed,lk,hk,12), sy + Math.round(rk * 10) - idleLift(b, now), bsc, !!beast, 1 - rk * 0.7));
          const bm = G.bossMax(b), by = Math.max(y0 + 3, Math.min(sy - h - 8, y0 + FH - 30));
          drawBar(sx - 16, by, 32, 3, b.hp / bm.hp, "#e86352");
          drawBar(sx - 16, by + 5, 32, 2, 1 - Math.max(0, Math.min(1, b.cd / bm.cd)), "#a382f0");
        }
      }
    }

    // 前排：冒险者排成单列，走到小怪前停下；最多画 5 个（侧视战斗帧，翻成朝右）
    // 丢下的财宝：留在本层地上，下一个进层的人捡走（丢包反应）
    const loot = Math.round(fl.loot || 0);
    if (loot > 0) {
      const iy = Math.min(yFront - 3, y0 + FH - EDGE - 6);
      for (let j = 0; j < Math.min(loot, 4); j++) drawLib(ctx, "chest.2", 0, X(0.08) + j * 16, iy, 0.3);
      ctx.font = "800 10px sans-serif"; ctx.textAlign = "left"; ctx.lineWidth = 3; ctx.strokeStyle = "#09070c"; ctx.textBaseline = "middle";
      const lab = t("loot_here", { n: loot }), lx = X(0.08) - 8, ly = iy - 14;
      ctx.strokeText(lab, lx, ly); ctx.fillStyle = "#ffe08a"; ctx.fillText(lab, lx, ly); ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    }
    const fighting = vsHere.filter(v => v.state !== "walk"), walking = vsHere.filter(v => v.state === "walk").sort((a, b) => b.progress - a.progress);
    // 手机条窄，2 倍图只放得下 3 个冒险者，其余记在左边 +N
    const mv = W < 420 ? 3 : MAX_VIS, FX = W < 420 ? [0.47, 0.35, 0.23] : FIGHT_X;
    const shown = fighting.slice(0, mv).concat(walking.slice(0, Math.max(0, mv - fighting.length)));
    const hidden = vsHere.length - shown.length;
    let fq = 0;
    const fightEnd = FIGHT_X[0];
    for (const v of shown) {
      let tx;
      if (v.state === "walk") tx = X(0.04 + (fightEnd - 0.04) * Math.max(0, Math.min(1, v.progress)));
      else tx = X(FX[Math.min(fq++, FX.length - 1)]);
      const ty = yFront, pv = vpos[v.id];
      const sx = pv && pv[2] === fi ? pv[0] + (tx - pv[0]) * 0.25 : tx;
      const look = dolls.appearance(v, st.seed);
      vpos[v.id] = [sx, ty, fi, look];
      if (look) hitList.push({kind:"visitor", fi, v, look, x:sx-17, y:ty-53, w:36, h:54});
      shadow(sx, ty - 2, 13);
      ctx.strokeStyle = v.isRaid ? "#ff5b49" : v.elite ? "#ffd35a" : "#ff6a5a90"; ctx.lineWidth = v.isRaid || v.elite ? 2 : 1.2;
      ctx.beginPath(); ctx.ellipse(sx, ty - 3, 12, 4, 0, 0, Math.PI * 2); ctx.stroke();
      // 停一拍（滑倒、冻结）：脚下一圈冰
      if (v.stun > 0) { ctx.fillStyle = "#bfe8ff70"; ctx.beginPath(); ctx.ellipse(sx, ty - 3, 15, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#8fd3ff"; ctx.lineWidth = 1.5; ctx.stroke(); }
      const lp = lunges["v" + v.id], lk = lp ? Math.max(0, 1 - (now - lp) / 240) : 0, hk = hurtK("v" + v.id, now);
      if (!dolls.actor(ctx, look, v, now, sx, ty, lk, hk, ui.speed * TS, RM, acc)) {
        withFlash(hk, () => drawLib(ctx, guyKey(v.kind), 0, sx + Math.round(lk * 6) - Math.round(hk * 3), ty, 1, false));
      }
      const bw = 22, bx = Math.round(sx - bw / 2), by = Math.max(y0 + 2, ty - 72);   // 小人高 54（#87）
      ctx.fillStyle = "#09070ce8"; ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
      ctx.fillStyle = "#e85042"; ctx.fillRect(bx, by, bw * Math.max(0, shownHp(v) / v.hpMax), 2);
      ctx.fillStyle = "#a382f0"; ctx.fillRect(bx, by + 3, bw * Math.max(0, v.sp / v.spMax), 2);
      // 门的进度：头顶一条金线，满了就过门（最底层没有门）
      if (fi < st.floors.length - 1) { ctx.fillStyle = "#09070ce8"; ctx.fillRect(bx - 1, by + 6, bw + 2, 3); ctx.fillStyle = "#ffd36a"; ctx.fillRect(bx, by + 6, bw * Math.max(0, Math.min(1, (v.door || 0) / (B.door_need || 10))), 2); }
      if (v.treasure) drawLib(ctx, "chest.2", 0, bx + bw + 7, by + 8, 0.35);
      // 身后的赏金：结局时兑现，走出去就全带走
      if (v.pile > 0) { ctx.font = "800 9px sans-serif"; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.lineWidth = 3; ctx.strokeStyle = "#09070c"; const px = bx - (v.armorPct > 0 ? 12 : 3), txt = nf(Math.round(v.pile)); ctx.strokeText(txt, px, by + 3); ctx.fillStyle = "#ffd36a"; ctx.fillText(txt, px, by + 3); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; }
      if (v.rar) { const nm = advName(v); ctx.font = "bold 9px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.lineWidth = 3; ctx.strokeStyle = "#09070c"; const ny = by - (v.traits && v.traits.length ? 12 : 2); ctx.strokeText(nm, sx, ny); ctx.fillStyle = RAR_COL[v.rar]; ctx.fillText(nm, sx, ny); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; }
      if (v.armorPct > 0) { const a = Math.round(v.armorPct * 10); ctx.fillStyle = "#09070ce8"; ctx.fillRect(bx - 9, by - 2, 8, 9); ctx.fillStyle = a >= 5 ? "#e8e4dc" : a >= 3 ? "#b8b2a6" : "#8a8478"; ctx.beginPath(); ctx.moveTo(bx - 8, by - 1); ctx.lineTo(bx - 2, by - 1); ctx.lineTo(bx - 2, by + 3); ctx.lineTo(bx - 5, by + 6); ctx.lineTo(bx - 8, by + 3); ctx.closePath(); ctx.fill(); }
      if (v.traits && v.traits.length) { ctx.font = "bold 8px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top"; let tx2 = bx; for (const tr of v.traits) { const c = LOC.trait_short[tr]; if (!c) continue; ctx.fillStyle = "#09070ce8"; ctx.fillRect(tx2 - 1, by - 11, 10, 10); ctx.fillStyle = "#ffd98a"; ctx.fillText(c, tx2, by - 10); tx2 += 11; } ctx.textBaseline = "alphabetic"; }
      // 状态层数：带数字的小牌，放在血条和头之间（七种状态，沾油、受伤只有有没有）
      const chips = [];
      for (const [id, col] of ST_CHIPS) {
        const n = v.st[id]; if (!n) continue;
        chips.push([col, n === true ? "" : String(Math.round(n)), false]);
      }
      ctx.font = "800 8px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      let cx = bx;
      for (const [col, txt, hi] of chips) {
        const w = txt ? Math.max(9, ctx.measureText(txt).width + 4) : 5, cy = by + 10;
        if (hi) { ctx.globalAlpha = RM ? 1 : 0.65 + 0.35 * Math.sin(now / 120); ctx.fillStyle = "#fff"; ctx.fillRect(cx - 2, cy - 2, w + 4, 13); ctx.globalAlpha = 1; }
        ctx.fillStyle = "#09070c"; ctx.fillRect(cx - 1, cy - 1, w + 2, 11);
        ctx.fillStyle = col; ctx.fillRect(cx, cy, w, 9);
        if (txt) { ctx.fillStyle = "#140c08"; ctx.fillText(txt, cx + w / 2, cy + 5); }
        cx += w + (hi ? 5 : 3);
      }
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    }
    if (hidden > 0) {
      const tx = X(0.035), ty = yFront - 22;
      ctx.font = "800 11px sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "#09070c";
      ctx.strokeText("+" + hidden, tx + 8, ty); ctx.fillStyle = "#bcd8ff"; ctx.fillText("+" + hidden, tx + 8, ty); ctx.textAlign = "left";
    }

    // 左上角：层名和状态
    {
      const [cls, why] = floorWhy(fl);
      const lbB = fl.boss && G.findBoss(fl.boss), lbl = `${t("floor", { n: fl.depth })} · ${lbB ? nameOf("boss", lbB) : t("lm_none")}`;
      // 前面画冒险者名字时可能把对齐改成了居中，这里先复位，不然层主名和状态字叠在一起（#645）
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.font = PHONE() ? "800 11px sans-serif" : "800 12px sans-serif";
      const w1 = ctx.measureText(lbl).width, bx = 24, by = y0 + 4;
      // 有冒险者在场时，层名右边换成来袭生命条（本层状态底下那行还写着）：生命合计随逐个结算一格格往下掉，像 Balatro 的目标分
      if (vsHere.length) {
        let hp = 0, mx = 0, pile = 0;
        for (const v of vsHere) { hp += v.done ? 0 : shownHp(v); mx += v.hpMax; pile += v.pile || 0; }
        const k = mx > 0 ? Math.max(0, Math.min(1, hp / mx)) : 0, gx = bx + w1 + 14, gw = Math.round(Math.max(90, Math.min(260, W - gx - 30)));
        ctx.fillStyle = "#0b080ed0"; ctx.fillRect(bx, by - 2, w1 + gw + 22, 17);
        ctx.fillStyle = "#ffe5a3"; ctx.fillText(lbl, bx + 6, by + 11);
        ctx.fillStyle = "#4a1712"; ctx.fillRect(gx, by, gw, 13);
        ctx.fillStyle = "#c8392d"; ctx.fillRect(gx, by, Math.round(gw * k), 13);
        ctx.fillStyle = "#ff8a7a"; ctx.fillRect(gx, by, Math.round(gw * k), 2);
        ctx.font = "800 9px sans-serif"; ctx.textBaseline = "middle"; ctx.lineWidth = 2.5; ctx.strokeStyle = "#09070c";
        const lab = t("wave_hp", { n: vsHere.length, hp: nf(Math.round(hp)) });
        ctx.strokeText(lab, gx + 4, by + 7); ctx.fillStyle = "#fff2e0"; ctx.fillText(lab, gx + 4, by + 7);
        if (pile > 0 && ctx.measureText(lab).width + 70 < gw) { const pl = t("wave_pile", { g: nf(Math.round(pile)) }); ctx.textAlign = "right"; ctx.strokeText(pl, gx + gw - 3, by + 7); ctx.fillStyle = "#ffd36a"; ctx.fillText(pl, gx + gw - 3, by + 7); ctx.textAlign = "left"; }
        ctx.textBaseline = "alphabetic";
      } else {
        const w2 = ctx.measureText(why).width;
        ctx.fillStyle = "#0b080ed0"; ctx.fillRect(bx, by - 2, w1 + w2 + 18, 17);
        ctx.fillStyle = "#ffe5a3"; ctx.fillText(lbl, bx + 6, by + 11);
        ctx.fillStyle = cls === "ok" ? "#7de89a" : cls === "half" ? "#ffd07a" : "#ff8a7a"; ctx.fillText(why, bx + 12 + w1, by + 11);
      }
    }
  }

  const ST_CHIPS = [["burn", "#ff8338"], ["poison", "#7fd44a"], ["fear", "#a382f0"], ["ice", "#8fd3ff"], ["laden", "#ebb946"], ["oil", "#c8a070"], ["hurt", "#e8695c"]];
  // ---------- 反应演出六拍（#59）----------
  // 施加的币弹出 → 出手光束（hit 事件已画）→ 命中白十字 → 两枚币相撞成章 → 招牌特效 + 滚动数字 → 章飞进连锁条
  // 分档：×3 缩短、去掉飞章（连锁条直接跳一下）；×10 只留章和数字。一名冒险者同时只挂一枚章，同种反应叠成 ×N
  const shows = [], flyMedals = [], rxParts = [];
  const SHOW_MS = [[300, 70, 160, 450, 400], [150, 30, 120, 300, 0], [0, 0, 0, 250, 0]];
  const coinOf = k => (typeof COIN !== "undefined" && COIN[k]) || "#c79bff";
  function rxShow(fx, r, at, val, fmt, cnt) {
    if (RM) return false;
    const tier = ui.speed >= 10 ? 2 : ui.speed >= 3 ? 1 : 0, p = vpos[fx.vid];
    const mine = shows.filter(s => s.vid === fx.vid);
    const same = mine.find(s => s.rid === fx.rid && at < s.b[3]);
    if (same) { same.n += cnt || 1; same.val += val; same.b[3] = Math.max(same.b[3], at + SHOW_MS[tier][3] * 0.6); same.b[4] = same.b[3] + SHOW_MS[tier][4]; return true; }
    if (mine.length >= 2 || !p) return false;
    const t0 = Math.max(at, ...mine.map(s => s.b[2])), d = SHOW_MS[tier], b = [];
    let acc = t0; for (const x of d) b.push(acc += x);
    shows.push({ vid: fx.vid, rid: fx.rid, fi: fx.fi, tier, t0, b, n: 1, val, fmt, x: p[0], y: p[1], col: r.color || "#ffe08a", sig: r.show.sig, ca: coinOf(r.show.a), cb: coinOf(r.show.b), ga: r.show.a, gb: r.show.b, stage: 0 });
    shows[shows.length - 1].n = cnt || 1;
    return true;
  }
  // 币面、章面的刻纹：5×5 点阵占位，正式图案归美术
  const GLYPH = {
    fire: ["...#.", "..##.", ".###.", "#####", ".###."], oil: ["..#..", "..#..", ".###.", "#####", ".###."],
    poison: [".###.", "#.#.#", "#####", ".###.", ".#.#."], blade: ["....#", "...#.", "#.#..", ".#...", "#.#.."],
    gold: ["..#..", ".###.", "#####", ".###.", "..#.."], dark: [".###.", "##...", "#....", "##...", ".###."],
    ice: ["#.#.#", ".###.", "#####", ".###.", "#.#.#"], crit: ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  };
  const SIG_GLYPH = { flame: "fire", bubble: "poison", crit: "crit" };
  function drawGlyph(c, g, x, y, px, col) {
    const rows = GLYPH[g]; if (!rows) return;
    c.fillStyle = col;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (rows[j][i] === "#") c.fillRect(x + (i - 2.5) * px, y + (j - 2.5) * px, px, px);
  }
  // flip：-1..1，币绕竖轴翻转时的横向比例；接近 0 只剩一条币边
  function drawCoin(c, x, y, rad, col, glyph, flip, sc) {
    const R = Math.max(2, rad * (sc || 1)), f = flip == null ? 1 : flip, w = Math.max(.18, Math.abs(f));
    c.save(); c.translate(Math.round(x), Math.round(y)); c.scale(w, 1);
    c.fillStyle = "#17183c"; c.beginPath(); c.arc(0, 0, R + 1.5 / w, 0, 7); c.fill();
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.arc(0, 1, R, 0, Math.PI); c.fill();           // 下半暗
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, R - 1.5, 0, 7); c.fill();
    c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, R - 1, Math.PI * 1.05, Math.PI * 1.6); c.stroke();
    if (w > .5 && f > 0) drawGlyph(c, glyph, 0, 0, R >= 8 ? 2 : 1, "rgba(23,24,60,.6)");
    c.restore();
  }
  function drawMedal(c, x, y, rad, col, n, glyph, fx) {
    x = Math.round(x); y = Math.round(y);
    const t = (fx && fx.t) || 0;
    if (fx && fx.rays > 0) {             // 背后转动的光芒
      c.save(); c.translate(x, y); c.rotate(t / 700); c.globalAlpha *= .5 * fx.rays; c.fillStyle = col;
      for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.beginPath(); c.moveTo(-2.5, 0); c.lineTo(0, -(rad + 6 + (i % 2) * 5)); c.lineTo(2.5, 0); c.fill(); }
      c.restore();
    }
    const teeth = 10, tr = rad * .32;
    c.fillStyle = "#17183c"; for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2 + t / 2400; c.beginPath(); c.arc(x + Math.cos(a) * rad, y + Math.sin(a) * rad, tr + 1.2, 0, 7); c.fill(); }
    c.fillStyle = "#ffc94a"; for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2 + t / 2400; c.beginPath(); c.arc(x + Math.cos(a) * rad, y + Math.sin(a) * rad, tr, 0, 7); c.fill(); }
    c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
    c.fillStyle = "#9a6418"; c.beginPath(); c.arc(x, y + 1, rad - 2, 0, 7); c.fill();
    c.fillStyle = col; c.beginPath(); c.arc(x, y, rad - 2.5, 0, 7); c.fill();
    drawGlyph(c, glyph, x, y, rad >= 8 ? 2 : 1, "rgba(23,24,60,.65)");
    if (fx && fx.sweep > 0 && fx.sweep < 1) {   // 一道斜光扫过章面
      c.save(); c.beginPath(); c.arc(x, y, rad, 0, 7); c.clip();
      const sx = x - rad * 2 + fx.sweep * rad * 4; c.fillStyle = "rgba(255,255,255,.7)";
      c.beginPath(); c.moveTo(sx, y - rad); c.lineTo(sx + 4, y - rad); c.lineTo(sx - 2, y + rad); c.lineTo(sx - 6, y + rad); c.fill(); c.restore();
    } else { c.fillStyle = "rgba(255,255,255,.7)"; c.fillRect(Math.round(x - rad * .55), Math.round(y - rad * .6), 2, 2); }
    if (n > 1) {
      c.font = "12px TowerPx, monospace"; c.textAlign = "left"; c.lineWidth = 3; c.strokeStyle = "#17183c";
      const s = "×" + n; c.strokeText(s, x + rad, y - rad + 4); c.fillStyle = "#ffe9a8"; c.fillText(s, x + rad, y - rad + 4); c.textAlign = "center";
    }
  }
  // 四角星闪光
  function drawStar(c, x, y, len, a) {
    c.save(); c.globalAlpha *= a; c.fillStyle = "#fff"; c.translate(Math.round(x), Math.round(y));
    for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(-2, 0); c.lineTo(0, -len); c.lineTo(2, 0); c.fill(); }
    c.rotate(Math.PI / 4); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(-1.5, 0); c.lineTo(0, -len * .5); c.lineTo(1.5, 0); c.fill(); }
    c.restore();
  }
  function burstSig(s) {
    const room = 120 - rxParts.length, cx = s.x, cy = s.y - 26, t = s.b[2];
    const add = (o) => { if (rxParts.length < 120) rxParts.push(Object.assign({ t, life: s.tier ? 320 : 460 }, o)); };
    const k = Math.min(room, s.tier === 2 ? 5 : s.tier ? 8 : 14);
    for (let i = 0; i < k; i++) {
      const a = i / k * Math.PI * 2;
      if (s.sig === "flame") add({ x: cx + (i % 5 - 2) * 4, y: cy + 6, vx: Math.cos(a) * 12, vy: -50 - (i * 37 % 40), g: -20, col: i % 3 ? "#ff8a3c" : "#ffe08a", sz: 3 - (i % 2) });
      else if (s.sig === "bubble") add({ x: cx, y: cy, vx: Math.cos(a) * 48, vy: Math.sin(a) * 34 - 10, g: 30, col: i % 2 ? "#a8c938" : "#57d06a", sz: 3, ring: 1 });
      else add({ x: cx, y: cy, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, g: 0, col: i % 2 ? "#ffe08a" : "#ffffff", sz: 2, line: 1 });
    }
  }
  function flyTarget(fi) {
    const el = document.querySelector(`.dk[data-floor="${fi}"] > .ch-line`);
    if (el && el.getBoundingClientRect().width > 0) return el;
    return $("page-nav").querySelector('[data-w="chain"]');
  }
  // 两枚币相撞那一下，整层抖 2 像素
  function showShake(now) {
    for (const s of shows) if (s.fi === ui.activeFi && s.tier < 2 && now >= s.b[1] && now < s.b[2]) return [((now / 33) | 0) % 2 ? 2 : -2, ((now / 47) | 0) % 2 ? 1 : -1];
    return [0, 0];
  }
  function drawShows(now) {
    for (let i = shows.length - 1; i >= 0; i--) {
      const s = shows[i], vp = vpos[s.vid];
      if (vp && vp[2] === s.fi) { s.x = vp[0]; s.y = vp[1]; }
      if (s.fi !== ui.activeFi) { shows.splice(i, 1); continue; }
      if (now < s.t0) continue;
      const hx = s.x, hy = s.y - 26;   // 画在身上：头顶有血条和反应名
      if (now >= s.b[3]) {
        shows.splice(i, 1);
        const to = flyTarget(s.fi);
        if (s.tier === 0 && to && flyMedals.length < 8) {
          const br = cv.getBoundingClientRect(), tr = to.getBoundingClientRect();
          const x0 = br.left + hx * ZK, y0 = br.top + (hy - ui.activeFi * FH) * ZK, tx = tr.left + Math.min(tr.width / 2, 40), ty = tr.top + tr.height / 2;
          flyMedals.push({ x0, y0, tx, ty, cx: (x0 + tx) / 2, cy: Math.min(y0, ty) - 40, t0: now, dur: s.b[4] - s.b[3], col: s.col, n: s.n, to, glyph: SIG_GLYPH[s.sig] });
        } else bump(to, "pulse");
        continue;
      }
      ctx.save(); ctx.textAlign = "center";
      const CR = 6, GAP = 11;
      if (now < s.b[0]) {                     // 1 施加：攻击的币翻着从左上飞来（带拖尾），状态的币从身上弹起
        const k = (now - s.t0) / (s.b[0] - s.t0);
        const ka = Math.min(1, k / .7), ea = 1 - (1 - ka) * (1 - ka);
        const arc = q => [hx - GAP - 26 * (1 - q), hy - 20 * (1 - q) - 14 * Math.sin(q * Math.PI)];
        for (let g = 3; g >= 1; g--) { const q = ea - g * .07; if (q > 0 && ka < 1) { const [gx, gy] = arc(q); ctx.globalAlpha = .28 - g * .06; ctx.fillStyle = s.ca; ctx.beginPath(); ctx.arc(gx, gy, CR - g, 0, 7); ctx.fill(); } }
        ctx.globalAlpha = 1;
        const [ax, ay] = arc(ea), land = k > .7 ? Math.sin((k - .7) / .3 * Math.PI) * 2 : 0;
        drawCoin(ctx, ax, ay - land, CR, s.ca, s.ga, Math.cos(ea * Math.PI * 4));
        const kb = Math.max(0, Math.min(1, (k - .15) / .6));
        if (kb > 0) { const up = Math.sin(kb * Math.PI) * 9 * (1 - kb * .4), sc = kb < .4 ? .5 + kb / .4 * .9 : 1.4 - .4 * Math.min(1, (kb - .4) / .4); drawCoin(ctx, hx + GAP, hy + 12 * (1 - kb) - up, CR, s.cb, s.gb, Math.cos(kb * Math.PI * 2), sc); }
      } else if (now < s.b[1]) {              // 3 命中：四角星闪光，被打的人闪白
        if (s.stage < 1) { s.stage = 1; hurts["v" + s.vid] = now; }
        drawCoin(ctx, hx - GAP, hy, CR, s.ca, s.ga); drawCoin(ctx, hx + GAP, hy, CR, s.cb, s.gb);
        drawStar(ctx, hx, hy + 6, 12, 1);
      } else if (now < s.b[2]) {              // 4 合成：先往外一蓄，再对撞；撞上白光一闪，章弹出来
        const k = (now - s.b[1]) / (s.b[2] - s.b[1]);
        if (k < .78) {
          const q = k / .78, dx = q < .3 ? GAP + 5 * Math.sin(q / .3 * Math.PI / 2) : (GAP + 5) * (1 - Math.pow((q - .3) / .7, 3));
          const tilt = q < .3 ? 0 : (q - .3) / .7;
          drawCoin(ctx, hx - dx, hy, CR, s.ca, s.ga, Math.cos(tilt * Math.PI * 2), 1 + tilt * .15); drawCoin(ctx, hx + dx, hy, CR, s.cb, s.gb, Math.cos(tilt * Math.PI * 2), 1 + tilt * .15);
        } else {
          const q = (k - .78) / .22;
          ctx.globalAlpha = 1 - q * .6; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(hx, hy, 6 + 8 * q, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
          drawStar(ctx, hx, hy, 10 + 10 * q, 1 - q * .5);
          drawMedal(ctx, hx, hy, 4 + 4 * q, s.col, 1, SIG_GLYPH[s.sig]);
        }
      } else {                                // 5 结算：章弹大回落、背后光芒、斜光扫过，招牌特效 + 滚动数字
        if (s.stage < 2) { s.stage = 2; burstSig(s); }
        const k = Math.min(1, (now - s.b[2]) / Math.max(1, s.b[3] - s.b[2]));
        const sc = k < .12 ? .8 + k / .12 * .6 : k < .3 ? 1.4 - (k - .12) / .18 * .45 : k < .42 ? .95 + (k - .3) / .12 * .05 : 1;
        if (k < .4 && s.tier < 2) { ctx.globalAlpha = (1 - k / .4) * .8; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx, hy, 8 + 22 * (k / .4), 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
        const bob = k > .42 ? Math.round(Math.sin((k - .42) * 14)) : 0;
        drawMedal(ctx, hx, hy + bob, 9 * sc, s.col, s.n, SIG_GLYPH[s.sig], { t: now, rays: s.tier < 2 ? Math.min(1, k / .15) * (k > .8 ? (1 - k) / .2 : 1) : 0, sweep: (k - .25) / .3 });
        if (s.val) {
          const v = s.val * (.3 + .7 * Math.min(1, k / .6)), txt = s.fmt(v);
          const big = s.sig === "crit" && s.tier === 0;
          ctx.font = `${big ? 24 : 12}px TowerPx, monospace`; ctx.lineWidth = 2; ctx.strokeStyle = "#17183c"; ctx.textBaseline = "middle";
          const ny = hy - (big ? 22 : 17) - Math.round(3 * k), nx = hx;   // 章正上方：右边常挨着下一个冒险者
          ctx.globalAlpha = k > .85 ? (1 - k) / .15 : 1;
          ctx.strokeText(txt, nx, ny); ctx.fillStyle = s.col; ctx.fillText(txt, nx, ny); ctx.textBaseline = "alphabetic";
        }
      }
      ctx.restore();
    }
    for (let i = rxParts.length - 1; i >= 0; i--) {
      const q = rxParts[i], a = (now - q.t) / q.life;
      if (a < 0) continue;
      if (a >= 1) { rxParts.splice(i, 1); continue; }
      const sec = (now - q.t) / 1000, x = q.x + q.vx * sec, y = q.y + q.vy * sec + q.g * sec * sec;
      ctx.globalAlpha = 1 - a * a; ctx.fillStyle = q.col; ctx.strokeStyle = q.col;
      if (q.line) { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(q.x + (x - q.x) * .4, q.y + (y - q.y) * .4); ctx.lineTo(x, y); ctx.stroke(); }
      else if (q.ring) { ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, q.sz + a * 2, 0, 7); ctx.stroke(); }
      else ctx.fillRect(Math.round(x), Math.round(y), q.sz, q.sz);
    }
    ctx.globalAlpha = 1;
  }

  function drawFxLayer(now, W) {
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i], k = (now - g.t) / g.dur;
      if (k >= 1) { ghosts.splice(i, 1); continue; }
      if (g.mode === "fall") {
        const x = g.x - Math.round(9*(1-(1-Math.min(k*3,1))**3));
        if (!dolls.depart(ctx, g, k, x, now)) drawLib(ctx, guyKey(g.kind), 0, x, g.y, 1, false, 1 - k * k);
      } else {
        const x = g.x - k * W * 0.25;
        if (!dolls.depart(ctx, g, k, x, now)) drawLib(ctx, guyKey(g.kind), 0, x, g.y, 1, true, 1 - k * k);
        ctx.font = "900 13px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#ffe08a"; ctx.fillText("!", x, g.y - 48); ctx.textAlign = "left";
      }
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i], k = (now - b.t) / 260;
      if (k >= 1) { beams.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = b.col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke(); ctx.restore();
    }
    for (let i = sfx.length - 1; i >= 0; i--) {
      const e = sfx[i], k = (now - e.t) * e.fps / 6000;
      if (k >= 1 || e.fi !== ui.activeFi || RM) { sfx.splice(i,1); continue; }
      if (k < 0) continue;
      if (e.key === "fx.spikes") {
        springSpikes(ctx, vpos[e.vid]?.[0] ?? e.x, e.y, k);
      } else drawCue(ctx, e.key, e.x, e.y, k, e.sc / SC, e.flip);
    }
    ctx.textAlign = "center";
    const rows = [];
    for (let i = tags.length - 1; i >= 0; i--) {
      const g = tags[i], k = (now - g.t) / (g.dur || 650), vp = vpos[g.vid];
      if (k < 0) continue;
      if (k >= 1 || !vp) { tags.splice(i, 1); continue; }
      const sc = !RM && k < 0.15 ? 1.25 - k * 1.6 : 1;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      ctx.font = `800 ${Math.round(10 * sc)}px sans-serif`;
      const w = ctx.measureText(g.txt).width + 8;
      // 挨得近的几条字往上排开，不压在一起
      let row = 0; while (rows.some(r => r[1] === row && Math.abs(r[0] - vp[0]) < (r[2] + w) / 2)) row++;
      rows.push([vp[0], row, w]);
      const x = vp[0], y = Math.max(ui.activeFi * FH + 12 + row * 15, vp[1] - 78 - row * 15);

      ctx.fillStyle = "#0b0a12e0"; ctx.fillRect(Math.round(x - w / 2), y - 10, w, 14);
      ctx.fillStyle = g.col; ctx.fillRect(Math.round(x - w / 2), y + 3, w, 1);
      ctx.fillText(g.txt, x, y + 1);
    }
    ctx.globalAlpha = 1;
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], k = (now - p.t) / (p.big ? 980 : 680);
      if (k < 0) continue;
      if (k >= 1) { pops.splice(i, 1); continue; }
      const sc = p.big && !RM && k < 0.12 ? 1.35 - k * 2.9 : 1;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `${p.big ? 900 : 800} ${Math.round((p.big ? 12 : 10.5) * sc)}px sans-serif`;
      ctx.lineWidth = 3; ctx.strokeStyle = "#09070c";
      ctx.strokeText(p.txt, p.x, p.y - k * 16); ctx.fillStyle = p.col; ctx.fillText(p.txt, p.x, p.y - k * 16);
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], k = (now - b.t) / 1080;
      if (k >= 1 || (b.fast && k >= .5)) { bursts.splice(i, 1); continue; }
      ctx.globalAlpha = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
      if (b.fast) {
        ctx.font = "900 12px sans-serif"; ctx.lineWidth=3; ctx.strokeStyle="#10091a";
        const y=b.fi*FH+16;
        ctx.strokeText(b.txt,W-42,y); ctx.fillStyle="#ffdf88"; ctx.fillText(b.txt,W-42,y);
        continue;
      }
      drawLib(ctx, "icon.gold", 0, b.x - 4 - ctx.measureText("+" + b.txt).width / 2 - 8, b.y - k * 18 + 6, 0.4);
      ctx.font = "900 14px sans-serif"; ctx.lineWidth = 3.5; ctx.strokeStyle = "#09070c";
      ctx.strokeText(b.txt, b.x, b.y - k * 18); ctx.fillStyle = "#ffe08a"; ctx.fillText(b.txt, b.x, b.y - k * 18);
      ctx.font = "800 10px sans-serif";
      ctx.strokeText(b.sub, b.x, b.y + 12 - k * 18); ctx.fillStyle = "#e8dcc8"; ctx.fillText(b.sub, b.x, b.y + 12 - k * 18);
    }
    for (let i = banners.length - 1; i >= 0; i--) {
      const b = banners[i], k = (now - b.t) / 1000;
      if (k >= 1) { banners.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, 2.5 * (1 - k));
      const y = b.fi * FH + WH + 14;
      ctx.font = "900 13px sans-serif"; ctx.lineWidth = 3; ctx.strokeStyle = "#09070c";
      ctx.strokeText(b.txt, W * 0.62, y); ctx.fillStyle = b.col; ctx.fillText(b.txt, W * 0.62, y);
    }
    ctx.globalAlpha = 1; ctx.textAlign = "left";
    drawShows(now);
  }

  // 画布宽度只在窗口或栏宽变时量，不每帧读 clientWidth（会逼出一次同步布局）
  let towerWidth = 0, towerRO = null;
  function towerW(tw) {
    if (!towerRO && typeof ResizeObserver === "function") {
      towerRO = new ResizeObserver(es => { towerWidth = es[0].contentRect.width; });
      towerRO.observe(tw); towerWidth = tw.clientWidth;
    }
    return towerRO ? towerWidth : tw.clientWidth;
  }
  function renderTower(now) {
    const st = S(), tw = $("tower");
    if (ui.activeFi >= st.floors.length) ui.activeFi = st.floors.length - 1;
    FH = 128; ZK = PHONE() ? 1 : 1.5;  // 桌面整条放大 1.5 倍：小人 2 倍变 3 倍，还是整数像素
    const W = Math.max(240, (towerW(tw) || 600) / ZK), H = FH;
    CW = W;
    const dpr = Math.min(2, devicePixelRatio || 1), k = dpr * ZK;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    // 只画选中的一层：坐标还按“第 fi 层在 fi×FH”算，整体往上平移
    const [shx, shy] = showShake(now);
    ctx.setTransform(k, 0, 0, k, shx * k, (shy - ui.activeFi * FH) * k);
    ctx.clearRect(0, ui.activeFi * FH, W, H);
    hitList = [];
    drawFloor(ui.activeFi, W, now);
    drawFxLayer(now, W);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    while (flashes.length && now - flashes[0].t > 500) flashes.shift();

    // 飞向顶栏的魔力结晶和卡包
    const fw = Math.round(innerWidth * dpr), fh = Math.round(innerHeight * dpr);
    if (fxc.width !== fw || fxc.height !== fh) { fxc.width = fw; fxc.height = fh; }
    const fxOn = crystals.length > 0 || chests.length > 0 || flyMedals.length > 0;
    if (fxc.classList.contains("off") === fxOn) fxc.classList.toggle("off", !fxOn);
    if (fxOn) { fctx.setTransform(dpr, 0, 0, dpr, 0, 0); fctx.clearRect(0, 0, innerWidth, innerHeight); }
    for (let i = crystals.length - 1; i >= 0; i--) {
      const c = crystals[i], k = (now - c.t0) / c.dur;
      if (k < 0) continue;
      if (k >= 1) { crystals.splice(i, 1); bump($("magic-pill"), "pulse"); continue; }
      const e = k * k;
      const x = (1 - e) * (1 - e) * c.x0 + 2 * (1 - e) * e * c.cx + e * e * c.tx;
      const y = (1 - e) * (1 - e) * c.y0 + 2 * (1 - e) * e * c.cy + e * e * c.ty;
      drawLib(fctx, "icon.gold", 0, x, y + 6, 0.38);
    }
    for (let i = chests.length - 1; i >= 0; i--) {
      const c = chests[i], k = (now - c.t0) / c.dur;
      if (k < 0) continue;
      if (k >= 1) { chests.splice(i, 1); bump($("pack-chip"), "pulse"); continue; }
      const e = 1 - Math.pow(1 - k, 2);
      const x = (1 - e) * (1 - e) * c.x0 + 2 * (1 - e) * e * c.cx + e * e * c.tx;
      const y = (1 - e) * (1 - e) * c.y0 + 2 * (1 - e) * e * c.cy + e * e * c.ty;
      drawLib(fctx, "chest." + Math.min(5, c.tier || 0), 0, x, y + 9, 0.75);
    }
    // 6 计入连锁条：章沿弧线飞过去，落下时连锁条跳一下
    for (let i = flyMedals.length - 1; i >= 0; i--) {
      const m = flyMedals[i], k = (now - m.t0) / m.dur;
      if (k < 0) continue;
      if (k >= 1) { flyMedals.splice(i, 1); bump(m.to, "pulse"); continue; }
      const at = q => { const e = q * q * (3 - 2 * q); return [(1 - e) * (1 - e) * m.x0 + 2 * (1 - e) * e * m.cx + e * e * m.tx, (1 - e) * (1 - e) * m.y0 + 2 * (1 - e) * e * m.cy + e * e * m.ty, e]; };
      // 拖尾：身后几个渐淡的小圆
      for (let g = 4; g >= 1; g--) { const q = k - g * .045; if (q <= 0) continue; const [gx, gy] = at(q); fctx.globalAlpha = .34 - g * .07; fctx.fillStyle = g % 2 ? m.col : "#ffc94a"; fctx.beginPath(); fctx.arc(gx, gy, (7 - g) * ZK * .8, 0, 7); fctx.fill(); }
      fctx.globalAlpha = 1;
      const [x, y, e] = at(k);
      drawMedal(fctx, x, y, 9 * ZK * (1 - .35 * e), m.col, m.n, m.glyph, { t: now * 3 });
    }
  }

  // ---------- 点地图：点层选层，点格子换装（手机弹底部半屏） ----------
  function hitAt(e, visitors = false) {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / ZK, y = (e.clientY - r.top) / ZK + ui.activeFi * FH;
    // Preserve equipment and placement targets where the two rows overlap.
    let person;
    for (let i = hitList.length - 1; i >= 0; i--) {
      const h = hitList[i];
      if (x < h.x || x > h.x+h.w || y < h.y || y > h.y+h.h) continue;
      if (h.kind === "visitor") { if (visitors && !person) person = h; continue; }
      return h.kind === "floor" && person ? person : h;
    }
    return person || null;
  }
  const occOf = h => { const fl = S().floors[h.fi]; return h.kind === "item" ? fl.items[h.si] : h.kind === "mob" ? fl.mobs[h.si] : fl.boss; };
  cv.addEventListener("click", e => {
    const h = hitAt(e,true);
    if (!h) return;
    if (h.kind === "visitor") { watchVisitor(h.v,h.look); return; }
    if (h.kind === "floor") return;
    const occ = occOf(h);
    if (ui.pick && (ui.pick.auto != null || ui.pick.kind !== h.kind)) ui.pick = null;
    if (ui.pick && ui.pick.kind === h.kind && ui.pick.uid !== occ) { place(ui.pick.kind, ui.pick.uid, h.fi, h.si); ui.pick = null; return; }
    ui.slotSel = { kind: h.kind, fi: h.fi, si: h.si }; ui.dkKind = h.kind; ui.dkDetail = false;
    setFloor(h.fi);
    if (ui.tab !== "here") { ui.tab = "here"; saveUi(); }
    dirty = true;
  });
  cv.addEventListener("contextmenu", e => {
    e.preventDefault();
    if (ui.sel) { setSel(null); return; }
    const h = hitAt(e);
    if (h && h.kind !== "floor") { const occ = occOf(h); if (occ) { G.uninstall(h.kind, occ); save(); dirty = true; } }
  });
  window.__rxShows = () => shows.map(s => s.rid + ":" + s.tier);
  window.__hits = () => { const r = cv.getBoundingClientRect(); return hitList.filter(h => h.kind !== "floor" && h.kind !== "visitor").map(h => ({ kind: h.kind, fi: h.fi, si: h.si, cx: r.left + (h.x + h.w / 2) * ZK, cy: r.top + (h.y - ui.activeFi * FH + h.h / 2) * ZK })); };
  window.__people = () => { const r = cv.getBoundingClientRect(); return hitList.filter(h => h.kind === "visitor").map(h => ({ id: h.v.id, cx: r.left + (h.x + h.w / 2) * ZK, cy: r.top + (h.y - ui.activeFi * FH + h.h / 2) * ZK })); };
