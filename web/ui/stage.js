  // ---------- 战场：当前层的道具、部下和来袭者 ----------
  const cv = $("cv"), ctx = cv.getContext("2d");
  const fxc = $("fxc"), fctx = fxc.getContext("2d");
  let hitList = [], FH = 124, CW = 600, ZK = 1;
  // 和 responsive.css 收掉布置按钮行的宽度一致
  const NO_BAR = matchMedia("(max-width: 760px)");
  const vpos = {}, ipos = {}, readySeen = {};
  const pops = [], beams = [], bursts = [], crystals = [], chests = [], flashes = [], lunges = {}, hurts = {}, lungeTo = {}, cpos = {}, sparks = [], banners = [], popGate = {}, ghosts = [], chains = {};
  const riseAt = {};
  const RAR_COL = ["#8f857b", "#5ca8eb", "#c47ef0", "#e0559b", "#f4a626", "#ff4d4d"];
  const TIER_COL = ["#b0885a", "#d69454", "#9ec4f0", "#ffd559"];
  const SC = 2, BSC = 1;
  const corridor = new Image();
  corridor.src = "__BATTLE__";
  const TINT_OF = { village: null, border: null, trade: "rgba(255,200,120,0.10)", outpost: "rgba(80,110,170,0.16)", citadel: null };
  const WH = 40;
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
  const hurtK = (key, now) => { const t0 = hurts[key]; return t0 && now >= t0 ? Math.max(0, 1 - (now - t0) / 280) : 0; };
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
  function spawnFx(key, x, y, opt) {
    if (RM || sfx.length >= 24) return;
    sfx.push({ key, x, y, vid:opt?.vid, t: performance.now() + ((opt && opt.delay) || 0), fps: (opt && opt.fps) || 16, sc: (opt && opt.sc) || SC, flip: opt && opt.flip, fi: opt?.fi ?? ui.activeFi });
  }
  const ELEM_FX = { blade: "fx.blade", fire: "fx.fire", poison: "fx.poison", dark: "fx.dark" };
  const guyKey = kind => LIBM["adv." + kind] ? "adv." + kind : "adv.novice";

  // ---------- 卡牌战斗（设计者 12-15：战斗换成卡牌，用 48×48 头像，不用像素小人）----------
  // 上排冒险者卡，中排层主卡 + 部下卡，下排道具牌。出手的卡往对面一冲，挨打的卡抖一下、闪白；
  // 状态直接印在卡上（名字 + 层数），我方也印。特效层（飘字、反应章、光束）照旧按 vpos/mpos/ipos 落在卡上。
  const CARD = { w: 54, h: 78, gap: 5, face: 48 }, CARD_PHONE = { w: 54, h: 78, gap: 3, face: 48 };
  const faceImg = {}, itemCdOf = {};
  // 纸娃娃头像：party-layer 的 badge 把 48×48 头像写成 CSS 变量，这里读出来转成图，按 key 缓存
  const lookKey = new WeakMap();
  function faceOfLook(look) {
    if (!look) return null;
    let key = lookKey.get(look);
    if (key === undefined) { key = dolls.badge(look); if (key) lookKey.set(look, key); }
    if (!key) return null;
    let im = faceImg[key];
    if (!im) {
      const url = getComputedStyle(document.documentElement).getPropertyValue("--" + key).trim().replace(/^url\(["']?/, "").replace(/["']?\)$/, "");
      if (!url) return null;
      im = faceImg[key] = new Image(); im.src = url;
    }
    return im.complete && im.naturalWidth ? im : null;
  }
  // flip：我方（层主、部下，含收编来的冒险者）朝左；图都朝右，我方左右镜像（美术 12-16）
  function drawFace(look, libKey, x, y, s, alpha, flip) {
    const pt = libKey && libKey.startsWith("pt.") && PTI.complete ? ptRect(libKey) : null;
    const im = pt ? null : faceOfLook(look);
    ctx.imageSmoothingEnabled = false;
    if (alpha != null) ctx.globalAlpha = alpha;
    if (flip) { ctx.save(); ctx.translate(Math.round(x) * 2 + s, 0); ctx.scale(-1, 1); }
    if (pt) ctx.drawImage(PTI, pt[0], pt[1], pt[2], pt[3], Math.round(x), Math.round(y), s, s);
    else if (im) ctx.drawImage(im, Math.round(x), Math.round(y), s, s);
    else if (libKey && LIBM[libKey] && LIBI.complete) {
      // 没有头像的（兽形小怪、道具图标）：按宽放大到整数倍，高出头像框的部分只取上半身
      const [sx, sy, w, h] = LIBM[libKey][0], k = s / w, sc = k >= 1 ? Math.floor(k) : k;
      const dw = w * sc, dh = Math.min(h * sc, s), srcH = dh / sc;
      ctx.drawImage(LIBI, sx, sy, w, srcH, Math.round(x + (s - dw) / 2), Math.round(y + s - dh - (h * sc < s ? (s - dh) / 2 : 0)), dw, dh);
    }
    if (flip) ctx.restore();
    ctx.globalAlpha = 1;
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  // 卡底：深色面 + 4px 厚底（风格“地下城的宝藏”：不描细线，用色块和厚底）
  function cardBase(x, y, w, h, face, edge, hi) {
    ctx.fillStyle = "#07060b"; rr(x, y + 3, w, h, 5); ctx.fill();
    ctx.fillStyle = edge; rr(x, y, w, h, 5); ctx.fill();
    ctx.fillStyle = face; rr(x + 2, y + 2, w - 4, h - 4, 4); ctx.fill();
    if (hi) { ctx.strokeStyle = hi; ctx.lineWidth = 2; rr(x - 2, y - 2, w + 4, h + 4, 6); ctx.stroke(); }
  }
  function cardBar(x, y, w, h, k, col) {
    ctx.fillStyle = "#07060bd8"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, k))), h);
  }
  function cardText(txt, x, y, col, size, align) {
    ctx.font = `800 ${size || 9}px sans-serif`; ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 2.5; ctx.strokeStyle = "#07060b"; ctx.strokeText(txt, x, y); ctx.fillStyle = col; ctx.fillText(txt, x, y);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }
  // 状态筹码（设计者 12-16：一层一枚）：筹码侧着叠成一摞立在卡右边，每沾上一层就往顶上放一枚，
  // 少一层从最早那枚拿掉，所以颜色从下到上就是沾上的先后。同一种满 5 层换一枚金边大面值；一摞最多画 12 枚，再多压在底下，
  // 有大面值或压住了就在顶上那枚左边写总层数。
  // 悬停（手机点按）看详情。先后由界面记（核心只给每种状态的层数）
  const stStack = {}, chipCache = {}, STACK_MAX = 60, STACK_SHOW = 12, CHIP_BIG = 5;
  const shade = (hex, k) => { const n = parseInt(hex.slice(1, 7), 16), f = c => Math.max(0, Math.min(255, Math.round(c * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  function chipImg(id, big, good) {
    const ck = id + (big ? "+" : "") + (good ? "!" : "");
    let c = chipCache[ck];
    if (c) return c;
    const col = COIN[id] || "#c79bff";
    c = chipCache[ck] = document.createElement("canvas"); c.width = 14; c.height = 7;
    const o = c.getContext("2d");
    o.fillStyle = "#17183c"; o.beginPath(); o.ellipse(7, 4, 7, 3, 0, 0, 7); o.fill(); o.fillRect(0, 2, 14, 3);
    o.fillStyle = shade(col, 0.62); o.fillRect(1, 3, 12, 2); o.beginPath(); o.ellipse(7, 4.5, 6, 2, 0, 0, Math.PI); o.fill();
    o.fillStyle = "rgba(255,255,255,.75)"; o.fillRect(3, 3, 2, 2); o.fillRect(9, 3, 2, 2);   // 侧边的白条，像赌场筹码
    o.fillStyle = col; o.beginPath(); o.ellipse(7, 2.5, 6, 2, 0, 0, 7); o.fill();
    // 大面值（一枚顶 CHIP_BIG 层）：金边，侧边白条换成金条
    if (big) { o.strokeStyle = "#ffd36a"; o.lineWidth = 1; o.beginPath(); o.ellipse(7, 2.5, 5.5, 1.6, 0, 0, 7); o.stroke(); o.fillStyle = "#ffd36a"; o.fillRect(3, 3, 2, 2); o.fillRect(9, 3, 2, 2); }
    // 有相性（12-16 甲）：这枚是好筹码，外圈亮绿描边
    if (good) { o.strokeStyle = "#9dffb0"; o.lineWidth = 1; o.beginPath(); o.ellipse(7, 3.5, 6.5, 3, 0, 0, 7); o.stroke(); }
    return c;
  }
  // 冒险者开门的速度（每局内秒），按最近几秒平滑；换层、门清零就重新量
  const doorObs = new Map();
  function doorEta(v, fi) {
    const now = S().time, d = v.door || 0, o = doorObs.get(v.id);
    if (!o || o.fi !== fi || d < o.d) { if (doorObs.size > 400) doorObs.clear(); doorObs.set(v.id, { d, t: now, r: 0, fi }); return null; }
    const dt = now - o.t;
    if (dt >= 1) { const r = (d - o.d) / dt; o.r = o.r ? o.r * 0.6 + r * 0.4 : r; o.d = d; o.t = now; }
    if (!(o.r > 0)) return null;
    return Math.max(1, Math.ceil(((B.door_need || 10) - d) / o.r / TS));
  }
  function stChips(key, st, x, yBottom, unit, kind, fi) {
    const stack = stStack[key] || (stStack[key] = []);
    for (const [id] of ST_CHIPS) {
      const v = st && st[id], cur = Math.min(STACK_MAX, v === true ? 1 : v ? Math.max(1, Math.round(v)) : 0);
      let prev = 0; for (const s of stack) if (s === id) prev++;
      for (let k = prev; k > cur; k--) stack.splice(stack.indexOf(id), 1);
      for (let k = prev; k < cur; k++) stack.push(id);
    }
    if (!stack.length) return;
    // 同一种满 CHIP_BIG 层换成一枚大面值：最早的那些层合起来，放在凑满那一层的位置，先后不乱
    const n = {}, c = {}, chips = [];
    for (const id of stack) n[id] = (n[id] || 0) + 1;
    for (const id of stack) {
      const k = c[id] = (c[id] || 0) + 1, bigN = Math.floor(n[id] / CHIP_BIG) * CHIP_BIG;
      if (k <= bigN) { if (k % CHIP_BIG === 0) chips.push([id, true]); } else chips.push([id, false]);
    }
    const shown = chips.slice(-STACK_SHOW), top = yBottom - 5 - (shown.length - 1) * 3;
    const aff = affTags(kind, unit, fi);
    shown.forEach(([id, big], i) => ctx.drawImage(chipImg(id, big, aff.has(id)), Math.round(x) - 7, yBottom - 7 - i * 3));
    let total = 0; for (const [id] of ST_CHIPS) { const v = st[id]; if (v) total += v === true ? 1 : Math.round(v); }
    // 筹码在卡的左边（叠着排时右边的卡压住左边的，左边露在外面，设计者 12-16）；总层数写在这一摞顶上那枚的右边，垫一块暗底
    if (total > shown.length || shown.length < chips.length) { const tx = Math.round(x) + 9, ty = top; ctx.font = "800 8px sans-serif"; const tw = Math.ceil(ctx.measureText(String(total)).width) + 4; ctx.fillStyle = "#0b0912d0"; rr(tx, ty - 5, tw, 10, 3); ctx.fill(); cardText(String(total), tx + 2, ty, "#fff2e0", 8, "left"); }
    // 详情按最近一次沾上的先后列（新的在前）
    const ord = []; for (let i = stack.length - 1; i >= 0; i--) if (!ord.includes(stack[i])) ord.push(stack[i]);
    hitList.push({ kind: "chips", key, unit, ukind: kind, fi, st, ord: ord.reverse(), x: x - 10, y: top - 12, w: 20, h: yBottom - top + 14 });
  }
  // 卡牌动效（设计者 12-16“卡牌对战动效也需要加入”）
  // 出手：先往后收一下蓄力，再朝目标那张卡冲过去、放大一点、歪向目标，再弹回原位；
  // 挨打：左右抖、歪一下，先闪白再泛红，命中点溅出碎屑。目标位置记在 lungeTo（feedback.js 按事件填）
  const easeOut = k => 1 - (1 - k) * (1 - k), easeIO = k => k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
  function cardFx(key, now, dur, dirY) {
    const f = { dx: 0, dy: 0, rot: 0, sc: 1, hk: hurtK(key, now), lk: 0 };
    if (RM) return f;
    const lp = lunges[key], k = lp ? (now - lp) / dur : 1;
    if (k >= 0 && k < 1) {
      const me = cpos[key], to = lungeTo[key];
      let ux = 0, uy = dirY, dist = 16;
      if (me && to) { const ax = to[0] - me[0], ay = to[1] - me[1], d = Math.hypot(ax, ay) || 1; ux = ax / d; uy = ay / d; dist = Math.max(12, Math.min(34, d * 0.45)); }
      const m = k < 0.2 ? -0.22 * Math.sin(k / 0.2 * Math.PI / 2) : k < 0.42 ? -0.22 + 1.22 * easeOut((k - 0.2) / 0.22) : 1 - easeIO((k - 0.42) / 0.58);
      f.dx = ux * dist * m; f.dy = uy * dist * m; f.lk = Math.max(0, m);
      f.sc = 1 + 0.1 * f.lk; f.rot = ux * 0.08 * f.lk;
    }
    if (f.hk > 0) { f.dx += Math.sin(f.hk * 40) * 5 * f.hk; f.rot += Math.sin(f.hk * 26) * 0.06 * f.hk; }
    f.dx = Math.round(f.dx); f.dy = Math.round(f.dy);
    return f;
  }
  // 按 cardFx 的旋转、缩放套上画布变换（以卡中心为轴）；返回要不要 restore
  function cardPush(f, x, y, w, h) {
    if (!f.rot && f.sc === 1) return false;
    const cx = x + w / 2, cy = y + h / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.rot); ctx.scale(f.sc, f.sc); ctx.translate(-cx, -cy);
    return true;
  }
  function flashCard(x, y, w, h, hk) {
    if (hk <= 0 || RM) return;
    ctx.fillStyle = hk > 0.7 ? `rgba(255,255,255,${(0.75 * hk).toFixed(2)})` : `rgba(255,60,40,${(0.5 * hk).toFixed(2)})`;
    rr(x, y, w, h, 5); ctx.fill();
  }
  // 冲刺时卡后面拖一道残影
  function trailCard(f, x, y, w, h, col) {
    if (f.lk < 0.25) return;
    ctx.save(); ctx.globalAlpha = 0.28 * f.lk; ctx.fillStyle = col;
    rr(x - f.dx * 0.5, y - f.dy * 0.5, w, h, 5); ctx.fill(); ctx.restore();
  }
  // 命中碎屑：从命中点往外溅几块小方块
  function spawnSparks(x, y, col, n = 7, delay = 0) {
    if (RM || sparks.length > 120) return;
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 50 + Math.random() * 90; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, col, t: performance.now() + delay, life: 260 + Math.random() * 160 }); }
  }
  function drawCards(fi, W, now) {
    const st = S(), fl = st.floors[fi];
    if (!fl) return;
    const y0 = fi * FH, phone = W < 420, C = phone ? CARD_PHONE : CARD;
    // 敌我两排（设计者 12-16）：上排冒险者，下排层主 + 部下；道具缩成小格竖排在左边，
    // 右边那一栏留给以后的冒险者道具（桌面先空着，手机放不下先不留）
    const IT = phone ? 28 : 32, itRows = Math.max(1, Math.floor((FH - 26) / (IT + 4)));
    // 手机没有布置按钮行（设计者 12-16 照 Fable 推荐）：能开的格位画成排尾带价钱的空卡，专精点挂在层主卡角上
    const noBar = NO_BAR.matches, lkOk = k => { if (!noBar) return null; const lk = slotLock(k, fl); return lk && !lk[0] ? lk[1] : null; };
    const buyMob = lkOk("mob"), buyItem = lkOk("item");
    const nI = fl.items.length + (buyItem != null ? 1 : 0), itCols = Math.max(1, Math.ceil(nI / itRows));
    const L = 4 + itCols * (IT + 4), R = phone ? 4 : L, mid = (L + W - R) / 2, room = W - L - R;
    const want = drag && drag.on ? drag.kind : null;
    const pulse = 0.55 + 0.4 * Math.sin(now / 170);
    hitList.push({ kind: "floor", fi, x: 0, y: y0, w: W, h: FH });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sceneBg(W), 0, y0, W, FH);
    ctx.fillStyle = "#0b0912b8"; ctx.fillRect(0, y0, W, FH);
    const hold = window.__beatHold || {}, seen = new Set();
    const vsAll = st.visitors.filter(v => v.fi === fi && v.progress >= 0 && (!v.done || hold[v.id]));
    for (const v of vsAll) { lastV[v.id] = v; seen.add(v.id); }
    for (const id in hold) { const v = lastV[id]; if (v && v.fi === fi && !seen.has(v.id)) vsAll.push(v); }
    for (const id in lastV) if (!seen.has(+id) && !seen.has(id) && !hold[id]) delete lastV[id];
    const engaged = vsAll.some(v => v.state === "fight");

    // 头一行：层名 + 来袭生命条（没人时写层状态）
    drawHead(fi, fl, vsAll, W, y0);

    // 上排：冒险者卡（先画在打的，再画走过来的，走过来的半透明）
    // 手机放不下时卡叠着排（最多 6 张），多的写 +N
    const rowA = y0 + 22, fitA = Math.max(1, Math.floor((room - 16) / (C.w + C.gap)));
    const order = vsAll.filter(v => v.state !== "walk").concat(vsAll.filter(v => v.state === "walk").sort((a, b) => b.progress - a.progress));
    const slots = phone ? Math.max(fitA, 6) : fitA;
    const shown = order.slice(0, slots), hidden = order.length - shown.length;
    const padA = hidden > 0 ? 24 : 0;
    const stepA = shown.length > 1 ? Math.min(C.w + C.gap, Math.floor((room - 8 - padA - C.w) / (shown.length - 1))) : C.w + C.gap;
    const startA = Math.round(mid - ((shown.length - 1) * stepA + C.w + padA) / 2);
    // 正在冲的卡最后画，压在对面那排上面
    const lateV = [];
    shown.forEach((v, i) => {
      const bx = startA + i * stepA;
      cpos["v" + v.id] = [bx + C.w / 2, rowA + C.h / 2];
      hitList.push({ kind: "visitor", fi, v, look: dolls.appearance(v, st.seed), x: bx, y: rowA, w: C.w, h: C.h });
      const f = cardFx("v" + v.id, now, 340, 1);
      if (f.lk > 0) lateV.push([v, bx, f]); else drawV(v, bx, f);
    });
    function drawV(v, bx, f) {
      const look = dolls.appearance(v, st.seed), walk = v.state === "walk" && !v.done, hk = f.hk;
      const x = bx + f.dx, y = rowA + f.dy;
      vpos[v.id] = [x + C.w / 2, y + 62, fi, look];
      const edge = v.isRaid ? "#d9473a" : v.elite ? "#e8b54a" : v.rar ? RAR_COL[v.rar] : "#7a3b3b";
      trailCard(f, x, y, C.w, C.h, edge);
      const pushed = cardPush(f, x, y, C.w, C.h);
      ctx.globalAlpha = walk ? 0.55 : 1;
      cardBase(x, y, C.w, C.h, "#2a1c24", edge);
      drawFace(look, guyKey(v.kind), x + 3, y + 3, C.face);
      flashCard(x, y, C.w, C.h, hk);
      if (v.pile > 0) cardText(nf(Math.round(v.pile)), x + C.w - 3, y + 8, "#ffd36a", 8, "right");
      if (v.treasure) drawLib(ctx, "chest.2", 0, x + 10, y + 14, 0.3);
      const hp = v.done ? 0 : shownHp(v);
      cardBar(x + 3, y + 53, C.w - 6, 5, hp / v.hpMax, "#e85042");
      // 门的进度：金线，满了就过门（最底层没有门）
      if (fi < st.floors.length - 1) {
        cardBar(x + 3, y + 59, C.w - 6, 2, (v.door || 0) / (B.door_need || 10), "#ffd36a");
        // 多久进下一层：按最近开门的速度估（设计者 12-16）
        const eta = walk ? null : doorEta(v, fi);
        if (eta != null) { ctx.font = "800 8px sans-serif"; const s = t("cards_door", { s: eta }), tw = Math.ceil(ctx.measureText(s).width) + 4; ctx.fillStyle = "#0b0912c0"; rr(x + C.w - 3 - tw, y + 41, tw, 10, 3); ctx.fill(); cardText(s, x + C.w - 5, y + 46, "#ffd36a", 8, "right"); }
      }
      cardText(v.rar ? advName(v) : t("kind." + v.kind), x + C.w / 2, y + 68, v.rar ? RAR_COL[v.rar] : "#f0e2d0", 9);
      stChips("v" + v.id, v.st, x + 8, y + 50, v, "visitor", fi);
      if (v.stun > 0) { ctx.strokeStyle = "#8fd3ff"; ctx.lineWidth = 2; rr(x + 1, y + 1, C.w - 2, C.h - 2, 5); ctx.stroke(); }
      ctx.globalAlpha = 1;
      if (pushed) ctx.restore();
    }
    if (hidden > 0) cardText("+" + hidden, startA + (shown.length - 1) * stepA + C.w + 4, rowA + C.h / 2, "#bcd8ff", 12, "left");
    if (!shown.length) cardText(t("cards_none"), mid, rowA + C.h / 2, "#8a8296", 11);

    // 下排：层主卡（宽一号）+ 部下卡
    const rowB = rowA + C.h + 8, bw = C.w + (phone ? 4 : 10);
    const nM = fl.mobs.length + (buyMob != null ? 1 : 0);
    const stepB = nM > 1 ? Math.min(C.w + C.gap, Math.floor((room - bw - C.gap - C.w) / (nM - 1))) : C.w + C.gap;
    const totB = bw + C.gap + (nM ? (nM - 1) * stepB + C.w : -C.gap);
    let x = Math.round(mid - Math.min(totB, room) / 2);
    {
      const b = fl.boss && G.findBoss(fl.boss);
      const selHere = ui.slotSel && ui.slotSel.kind === "boss" && ui.slotSel.fi === fi;
      hitList.push({ kind: "boss", fi, si: 0, x, y: rowB, w: bw, h: C.h });
      const hi = selHere ? "#ffe08a" : want === "boss" ? `rgba(255,212,102,${pulse.toFixed(2)})` : null;
      if (!b) { cardBase(x, rowB, bw, C.h, "#1c1a28", "#3a3550", hi); cardText("+", x + bw / 2, rowB + C.h / 2, "#d4c6e6", 16); }
      else {
        cpos["b" + b.uid] = [x + bw / 2, rowB + C.h / 2];
        const dead = b.revive > 0, f = cardFx("b" + b.uid, now, 360, -1), hk = f.hk, cx = x + f.dx, cy = rowB + f.dy;
        mpos[b.uid] = [cx + bw / 2, cy + 30];
        trailCard(f, cx, cy, bw, C.h, "#e0b04a");
        const pushed = cardPush(f, cx, cy, bw, C.h);
        const look = allyLook("boss", b), col = G.BOSSES[b.id].color || "#c8a060";
        cardBase(cx, cy, bw, C.h, b.exposed && !dead ? "#3a1a1c" : "#262033", "#e0b04a", hi);
        drawFace(look, portraitOf("boss", b), cx + (bw - C.face) / 2, cy + 3, C.face, dead ? 0.3 : 1, true);
        flashCard(cx, cy, bw, C.h, hk);
        if (dead) {
          // 层主复活中：卡变灰，中间大字读秒，不留空场
          ctx.fillStyle = "#0b0912a0"; rr(cx, cy, bw, C.h, 5); ctx.fill();
          cardText(t("cards_revive", { s: Math.ceil(b.revive / TS) }), cx + bw / 2, cy + 28, "#9fc4ff", 11);
        } else {
          stChips("b" + b.uid, b.st, cx + 8, cy + 50, b, "boss", fi);
          const bm = G.bossMax(b);
          cardBar(cx + 3, cy + 53, bw - 6, 5, b.hp / bm.hp, "#62c97a");
          cardBar(cx + 3, cy + 59, bw - 6, 2, 1 - b.cd / bm.cd, "#a382f0");
        }
        cardText(nameOf("boss", b), cx + bw / 2, cy + 68, "#ffe5a3", 9);
        if (pushed) ctx.restore();
        void col;
        const pts = noBar ? G.bossTalPoints(b) : 0;
        if (pts > 0) {
          const px = x + bw - 6, py = rowB + 6;
          ctx.fillStyle = "#07060b"; ctx.beginPath(); ctx.arc(px, py + 1, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#e8b54a"; ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fill();
          cardText(String(pts), px, py, "#3a2400", 11);
          hitList.push({ kind: "btree", fi, uid: b.uid, x: px - 16, y: py - 16, w: 32, h: 32 });
        }
      }
      x += bw + C.gap;
    }
    fl.mobs.forEach((uid, si) => {
      const m = uid && G.findMob(uid);
      const selHere = ui.slotSel && ui.slotSel.kind === "mob" && ui.slotSel.fi === fi && ui.slotSel.si === si;
      const hi = selHere ? "#ffe08a" : want === "mob" ? `rgba(255,212,102,${pulse.toFixed(2)})` : null;
      hitList.push({ kind: "mob", fi, si, x, y: rowB, w: C.w, h: C.h });
      if (!m) { cardBase(x, rowB, C.w, C.h, "#1c1a28", "#3a3550", hi); cardText("+", x + C.w / 2, rowB + C.h / 2, "#d4c6e6", 16); x += stepB; return; }
      cpos["m" + uid] = [x + C.w / 2, rowB + C.h / 2];
      const dead = m.revive > 0, f = cardFx("m" + uid, now, 320, -1), hk = f.hk, cx = x + f.dx, cy = rowB + f.dy;
      mpos[uid] = [cx + C.w / 2, cy + 30];
      trailCard(f, cx, cy, C.w, C.h, RAR_COL[rarOf("mob", m)] || "#4a5a80");
      const pushed = cardPush(f, cx, cy, C.w, C.h);
      cardBase(cx, cy, C.w, C.h, "#1e2233", RAR_COL[rarOf("mob", m)] || "#4a5a80", hi);
      drawFace(allyLook("mob", m), portraitOf("mob", m), cx + 3, cy + 3, C.face, dead ? 0.3 : 1, true);
      flashCard(cx, cy, C.w, C.h, hk);
      if (dead) {
        ctx.fillStyle = "#0b0912a0"; rr(cx, cy, C.w, C.h, 5); ctx.fill();
        cardText(t("cards_revive", { s: Math.ceil(m.revive / TS) }), cx + C.w / 2, cy + 28, "#9fc4ff", 10);
      } else {
        stChips("m" + uid, m.st, cx + 8, cy + 50, m, "mob", fi);
        const mx = G.mobMax(m);
        cardBar(cx + 3, cy + 53, C.w - 6, 5, m.hp / mx.hp, "#62c97a");
        if (mx.aspd > 0) cardBar(cx + 3, cy + 59, C.w - 6, 2, 1 - (m.atkT || 0) / mx.aspd, "#8fc7e8");
      }
      cardText(nameOf("mob", m), cx + C.w / 2, cy + 68, "#dfe6ff", 9);
      if (pushed) ctx.restore();
      x += stepB;
    });
    // 开格位的空卡：虚线框，写“+部下”和价钱
    function buyCard(bx, by, w, h, k, cost) {
      hitList.push({ kind: "buy", fi, k, x: bx, y: by, w, h });
      ctx.fillStyle = "#14121c"; rr(bx, by, w, h, 5); ctx.fill();
      ctx.save(); ctx.setLineDash([4, 3]); ctx.strokeStyle = "#8a7a50"; ctx.lineWidth = 2; rr(bx + 1, by + 1, w - 2, h - 2, 5); ctx.stroke(); ctx.restore();
      const gold = S().magic >= cost ? "#ffd36a" : "#8a8296";
      if (h > 40) { cardText("+" + t("lm_row_" + k), bx + w / 2, by + h / 2 - 8, "#d4c6e6", 10); cardText(nf(cost), bx + w / 2, by + h / 2 + 8, gold, 9); }
      else { cardText("+", bx + w / 2, by + h / 2 - 4, "#d4c6e6", 12); cardText(nf(cost), bx + w / 2, by + h / 2 + 8, gold, 8); }
    }
    if (buyMob != null) buyCard(x, rowB, C.w, C.h, "mob", buyMob);
    if (buyItem != null) { const si = fl.items.length; buyCard(4 + Math.floor(si / itRows) * (IT + 4), y0 + 24 + (si % itRows) * (IT + 4), IT, IT, "item", buyItem); }

    // 道具：左边一列小格（图标按半尺寸画），底下一条冷却；到点出手往右一跳、外圈亮一下
    fl.items.forEach((uid, si) => {
      const it = uid && G.findItem(uid);
      const selHere = ui.slotSel && ui.slotSel.kind === "item" && ui.slotSel.fi === fi && ui.slotSel.si === si;
      const hi = selHere ? "#ffe08a" : want === "item" ? `rgba(255,212,102,${pulse.toFixed(2)})` : null;
      const ix = 4 + Math.floor(si / itRows) * (IT + 4), iy = y0 + 24 + (si % itRows) * (IT + 4);
      hitList.push({ kind: "item", fi, si, x: ix, y: iy, w: IT, h: IT });
      const lp = it && lunges["i" + uid], lk = lp ? Math.max(0, 1 - (now - lp) / 360) : 0;
      const dx = RM ? 0 : Math.round(6 * Math.sin(Math.min(1, lk) * Math.PI)), x0 = ix + dx;
      ipos[fi + ":" + si] = [x0 + IT / 2, iy + IT / 2];
      if (!it) { cardBase(ix, iy, IT, IT, "#1c1a28", "#3a3550", hi); cardText("+", ix + IT / 2, iy + IT / 2, "#d4c6e6", 13); return; }
      cardBase(x0, iy, IT, IT, lk > 0.2 ? "#4a3a20" : "#231d2a", RAR_COL[it.rar] || "#6b5534", hi);
      drawFace(null, itemKey(it), x0 + (IT - 24) / 2, iy + 1, 24);
      const cd = itemCdOf[it.id] ?? (itemCdOf[it.id] = G.itemCd(it));
      if (cd > 0) cardBar(x0 + 2, iy + IT - 4, IT - 4, 2, 1 - (it.cdT || 0) / cd, "#ffd36a");
      if (lk > 0 && !RM) { ctx.save(); ctx.globalAlpha = lk; ctx.strokeStyle = RAR_COL[it.rar] || "#ffe08a"; ctx.lineWidth = 2; const g = Math.round((1 - lk) * 6); rr(x0 - g, iy - g, IT + 2 * g, IT + 2 * g, 5); ctx.stroke(); ctx.restore(); }
    });
    for (const a of lateV) drawV(...a);
    const loot = Math.round(fl.loot || 0);
    if (loot > 0) cardText(t("loot_here", { n: loot }), W - 6, y0 + 30, "#ffe08a", 9, "right");
    void engaged;
  }
  // 头一行：层名；有冒险者时右边换成来袭生命条（像 Balatro 的目标分，随逐个结算一格格往下掉）
  function drawHead(fi, fl, vsHere, W, y0) {
    const [cls, why] = floorWhy(fl);
    const lbB = fl.boss && G.findBoss(fl.boss), lbl = `${t("floor", { n: fl.depth })} · ${lbB ? nameOf("boss", lbB) : t("lm_none")}`;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.font = PHONE() ? "800 11px sans-serif" : "800 12px sans-serif";
    const w1 = ctx.measureText(lbl).width, bx = 6, by = y0 + 4;
    if (vsHere.length) {
      let hp = 0, mx = 0, pile = 0;
      for (const v of vsHere) { hp += v.done ? 0 : shownHp(v); mx += v.hpMax; pile += v.pile || 0; }
      const k = mx > 0 ? Math.max(0, Math.min(1, hp / mx)) : 0, gx = bx + w1 + 14, gw = Math.round(Math.max(90, Math.min(300, W - gx - 8)));
      ctx.fillStyle = "#0b080ed0"; ctx.fillRect(bx, by - 2, w1 + gw + 22, 17);
      ctx.fillStyle = "#ffe5a3"; ctx.fillText(lbl, bx + 6, by + 11);
      ctx.fillStyle = "#4a1712"; ctx.fillRect(gx, by, gw, 13);
      ctx.fillStyle = "#c8392d"; ctx.fillRect(gx, by, Math.round(gw * k), 13);
      ctx.fillStyle = "#ff8a7a"; ctx.fillRect(gx, by, Math.round(gw * k), 2);
      const lab = t("wave_hp", { n: vsHere.length, hp: nf(Math.round(hp)) });
      cardText(lab, gx + 4, by + 7, "#fff2e0", 9, "left");
      ctx.font = "800 9px sans-serif";
      if (pile > 0 && ctx.measureText(lab).width + 70 < gw) cardText(t("wave_pile", { g: nf(Math.round(pile)) }), gx + gw - 3, by + 7, "#ffd36a", 9, "right");
    } else {
      const w2 = ctx.measureText(why).width;
      ctx.fillStyle = "#0b080ed0"; ctx.fillRect(bx, by - 2, w1 + w2 + 18, 17);
      ctx.fillStyle = "#ffe5a3"; ctx.fillText(lbl, bx + 6, by + 11);
      ctx.fillStyle = cls === "ok" ? "#7de89a" : cls === "half" ? "#ffd07a" : "#ff8a7a"; ctx.fillText(why, bx + 12 + w1, by + 11);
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
    // 倒下、逃走的冒险者：卡片往下落（倒下）或往左滑走（逃走），淡出
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i], k = (now - g.t) / g.dur;
      if (k >= 1) { ghosts.splice(i, 1); continue; }
      const run = g.mode !== "fall", C = CARD;
      const x = g.x - C.w / 2 - (run ? k * W * 0.2 : 0), y = g.y - 62 + (run ? 0 : Math.round(k * k * 18));
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      cardBase(x, y, C.w, C.h, "#2a1c24", run ? "#8a7a50" : "#4a2a2a");
      drawFace(g.look, guyKey(g.kind), x + 3, y + 3, C.face, Math.max(0, 1 - k * k) * (run ? 1 : 0.6));
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      cardText(t(run ? "end_fled" : "end_dead"), x + C.w / 2, y + 62, run ? "#ffe08a" : "#ff8a7a", 10);
      ctx.globalAlpha = 1;
    }
    // 道具出手：一颗光弹从道具卡飞向目标，拖尾，到了溅碎屑
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i], k = (now - b.t) / 240;
      if (k >= 1) { if (!b.hit) spawnSparks(b.x1, b.y1, b.col, 5); beams.splice(i, 1); continue; }
      if (k < 0) continue;
      const e = easeIO(k), px = b.x0 + (b.x1 - b.x0) * e, py = b.y0 + (b.y1 - b.y0) * e - Math.sin(k * Math.PI) * 18;
      ctx.save();
      for (let j = 3; j >= 0; j--) {
        const kk = Math.max(0, k - j * 0.06), ee = easeIO(kk), tx = b.x0 + (b.x1 - b.x0) * ee, ty = b.y0 + (b.y1 - b.y0) * ee - Math.sin(kk * Math.PI) * 18;
        ctx.globalAlpha = j ? 0.5 - j * 0.12 : 1; ctx.fillStyle = j ? b.col : "#fff";
        const r = j ? 3 - j * 0.5 : 2; ctx.fillRect(Math.round(tx - r), Math.round(ty - r), Math.ceil(r * 2), Math.ceil(r * 2));
      }
      ctx.globalAlpha = 0.6; ctx.fillStyle = b.col; ctx.fillRect(Math.round(px) - 4, Math.round(py) - 1, 8, 2); ctx.fillRect(Math.round(px) - 1, Math.round(py) - 4, 2, 8);
      ctx.restore();
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i], k = (now - p.t) / p.life;
      if (k >= 1 || RM) { sparks.splice(i, 1); continue; }
      if (k < 0) continue;
      const s = (now - p.t) / 1000, x = p.x + p.vx * s, y = p.y + p.vy * s + 260 * s * s;
      ctx.globalAlpha = 1 - k; ctx.fillStyle = p.col; const r = k < 0.5 ? 2 : 1;
      ctx.fillRect(Math.round(x) - r, Math.round(y) - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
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
    FH = 192; ZK = 1;  // 卡牌战斗：头像按 48 像素原大画；敌我两排，道具在左边一列
    const W = Math.max(240, (towerW(tw) || 600) / ZK), H = FH;
    CW = W;
    const dpr = Math.min(2, devicePixelRatio || 1), k = dpr * ZK;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    // 只画选中的一层：坐标还按“第 fi 层在 fi×FH”算，整体往上平移
    const [shx, shy] = showShake(now);
    ctx.setTransform(k, 0, 0, k, shx * k, (shy - ui.activeFi * FH) * k);
    ctx.clearRect(0, ui.activeFi * FH, W, H);
    hitList = [];
    drawCards(ui.activeFi, W, now);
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
  // 战斗卡牌详情面板（设计者 12-16：悬停做成专门的面板）：桌面悬停卡牌或筹码，在卡旁边开；手机长按卡、点筹码开。
  // 开着时每 0.25 秒按局面刷新生命、冷却和状态。状态按叠的先后列，新的在上
  let bp = null, bpKey = "", bpHit = null, bpLock = false, pressT = 0, pressHit = null, skipClick = false;
  function bpUnit(h) {
    if (!h) return null;
    if (h.kind === "chips") return { k: h.ukind, o: h.unit, key: h.key };
    if (h.kind === "visitor") return { k: "visitor", o: h.v, key: "v" + h.v.id };
    if (h.kind !== "boss" && h.kind !== "mob" && h.kind !== "item") return null;
    const uid = occOf(h), o = uid && findAny(h.kind, uid);
    return o ? { k: h.kind, o, key: (h.kind === "boss" ? "b" : h.kind === "mob" ? "m" : "i") + uid } : null;
  }
  const bpBar = (lab, v, m, col) => `<div class="bp-bar"><i style="width:${(m > 0 ? Math.max(0, Math.min(100, v / m * 100)) : 0).toFixed(1)}%;background:${col}"></i><span>${lab} ${nf(Math.round(v))} / ${nf(Math.round(m))}</span></div>`;
  function bpStates(key, stt, aff) {
    const stack = stStack[key] || [], ord = [];
    for (let i = stack.length - 1; i >= 0; i--) if (!ord.includes(stack[i])) ord.push(stack[i]);
    // 有相性的那种写相性的说明（不受伤害、每层的好处），不写坏处
    const rows = ord.filter(id => stt && stt[id]).map(id => { const n = stt[id], good = aff && aff.has(id); return `<div class="kw-ln${good ? " aff" : ""}"><b><i class="bp-dot" style="background:${COIN[id] || "#fff"}"></i>${t("cond." + id)}${n === true ? "" : " " + Math.round(n)}</b> ${good ? traitDesc("aff_" + id) : t("kw_desc.st_" + id)}</div>`; }).join("");
    return rows ? `<div class="bp-sec"><h4>${t("chips_t")}</h4>${rows}</div>` : "";
  }
  function bpHtml(u) {
    const { k, o, key } = u, sec = (h, body) => body ? `<div class="bp-sec"><h4>${h}</h4><div class="tx">${body}</div></div>` : "";
    let art, name, col, sub, live = "", body = "";
    if (k === "visitor") {
      art = dolls.badge(dolls.appearance(o, S().seed)) || guyKey(o.kind);
      name = o.rar ? advName(o) : t("kind." + o.kind); col = o.rar ? RAR_COL[o.rar] : "";
      sub = [t("kind." + o.kind), o.persona ? t("persona." + o.persona) : ""].filter(Boolean).join(" · ");
      live = bpBar(t("hp"), o.done ? 0 : shownHp(o), o.hpMax, "#e85042") + bpBar(t("sp"), o.sp, o.spMax, "#8fc7e8")
        + `<div class="bp-ln">${t("watch_pile", { n: nf(Math.round(o.pile || 0)), d: Math.round(Math.min(1, (o.door || 0) / (B.door_need || 10)) * 100) })}</div>`;
      if (o.persona) body = sec(t("persona." + o.persona), t("persona_desc." + o.persona, { n: (G.DATA.personas.find(p => p.id === o.persona) || {}).leave_at || 2 }));
    } else {
      art = artOf(k, o); name = nameOf(k, o); col = RAR_COL[rarOf(k, o)] || "";
      sub = k === "boss" ? t("lv", { n: o.lv }) : LOC.rar[rarOf(k, o)] + " · " + ilvl(o);
      if (o.revive > 0) live = `<div class="bp-ln dead">${t("cards_revive", { s: Math.ceil(o.revive / TS) })}</div>`;
      else if (k === "boss") live = bpBar(t("hp"), o.hp, G.bossMax(o).hp, "#62c97a");
      else if (k === "mob") live = bpBar(t("hp"), o.hp, G.mobMax(o).hp, "#62c97a");
      if (k === "item") body = sec(t("dc_fx"), itemText(o));
      else { const tx = k === "mob" ? mobText(o) : bossText(o); body = sec(t("dc_stat"), tx.stat) + sec(t("dc_skill"), tx.skill + (tx.pas ? "<br>" + tx.pas : "")); }
    }
    const aff = k === "item" ? new Set() : affTags(k, o, u.fi);
    if (aff.size) sub += " · " + [...aff].map(x => t("trait.aff_" + x)).join("、");
    return `<div class="bp-head"><div class="bp-art"><div class="art-icon" style="${artStyle(art, 48, 1)}"></div></div><div class="bp-id"><b${col ? ` style="color:${col}"` : ""}>${name}</b><small>${sub}</small></div></div>${live}${bpStates(key, o.st, aff)}${body}`;
  }
  function closeBp() { if (bp) { bp.remove(); bp = null; bpKey = ""; bpHit = null; bpLock = false; } }
  function placeBp(h) {
    const r = cv.getBoundingClientRect(), x = r.left + h.x * ZK, y = r.top + (h.y - ui.activeFi * FH) * ZK, w = bp.offsetWidth, ht = bp.offsetHeight;
    // 先放卡右边，放不下放左边；手机放在战斗区下面，横向居中
    let left = x + h.w * ZK + 8, top = y;
    if (PHONE()) { left = (innerWidth - w) / 2; top = r.bottom + 4; }
    else if (left + w > innerWidth - 6) left = x - w - 8;
    bp.style.left = Math.max(6, Math.min(innerWidth - w - 6, left)) + "px";
    bp.style.top = Math.max(6, Math.min(innerHeight - ht - 6, top)) + "px";
  }
  function openBp(h, lock) {
    const u = bpUnit(h); if (!u) { closeBp(); return; }
    // 筹码的面板挂在它那张卡上
    const card = h.kind === "chips" ? hitList.find(c => (c.kind === "visitor" && "v" + c.v.id === u.key) || ((c.kind === "boss" || c.kind === "mob") && (c.kind === "boss" ? "b" : "m") + occOf(c) === u.key)) || h : h;
    if (bp && bpKey === u.key) { bpLock = bpLock || !!lock; bp.classList.toggle("lock", bpLock); return; }
    closeBp();
    bp = document.createElement("div"); bp.className = "htip bpanel" + (lock ? " lock" : ""); bpKey = u.key; bpHit = card; bpLock = !!lock;
    bp.innerHTML = bpHtml(u); document.body.appendChild(bp); placeBp(card);
  }
  setInterval(() => {
    if (!bp || !bpHit) return;
    const h = hitList.find(c => c.kind === bpHit.kind && c.fi === bpHit.fi && (c.kind === "visitor" ? c.v.id === bpHit.v.id : c.si === bpHit.si));
    const u = h && bpUnit(h);
    if (!u || u.key !== bpKey) { closeBp(); return; }
    bpHit = h; bp.innerHTML = bpHtml(u); placeBp(h);
  }, 250);
  cv.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") { if (pressHit && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(pressT); return; }
    if (bpLock) return;
    const h = hitAt(e, true);
    if (h && bpUnit(h)) openBp(h); else closeBp();
  });
  cv.addEventListener("pointerleave", () => { if (!bpLock) closeBp(); });
  // 手机长按开面板（松手后的那下点击不算）
  cv.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse") return;
    clearTimeout(pressT); pressHit = hitAt(e, true);
    if (pressHit && bpUnit(pressHit)) pressT = setTimeout(() => { openBp(pressHit, true); skipClick = true; }, 450);
  });
  addEventListener("pointerup", () => clearTimeout(pressT), true);
  addEventListener("pointerdown", e => { if (bp && e.target !== cv && !bp.contains(e.target)) closeBp(); }, true);
  cv.addEventListener("click", e => {
    if (skipClick) { skipClick = false; return; }
    const h = hitAt(e,true);
    // 点空处：放开选中的格位和拿着的那件
    if (!h || h.kind === "floor") { if (ui.slotSel || ui.pick) { ui.slotSel = null; ui.pick = null; dirty = true; } return; }
    if (h.kind === "chips") { openBp(h, e.pointerType !== "mouse"); return; }
    if (!(e.pointerType === "mouse" && bp && !bpLock)) closeBp();
    if (h.kind === "visitor") { watchVisitor(h.v,h.look); return; }
    if (h.kind === "btree") { openBossTree(h.uid); return; }
    if (h.kind === "buy") { const r = G.buySlot(h.fi, h.k); if (!r.ok) toast(t("need_magic")); else save(); dirty = true; return; }
    const occ = occOf(h);
    if (ui.pick && (ui.pick.auto != null || ui.pick.kind !== h.kind)) ui.pick = null;
    if (ui.pick && ui.pick.kind === h.kind && ui.pick.uid !== occ) { place(ui.pick.kind, ui.pick.uid, h.fi, h.si); ui.pick = null; return; }
    const ss = ui.slotSel;
    if (ss && ss.kind === h.kind && ss.fi === h.fi && ss.si === h.si) { ui.slotSel = null; ui.pick = null; ui.dkDetail = false; dirty = true; return; }  // 再点一下取消
    ui.slotSel = { kind: h.kind, fi: h.fi, si: h.si }; ui.dkKind = h.kind; ui.dkDetail = false;
    setFloor(h.fi);
    if (ui.tab !== "here") { ui.tab = "here"; saveUi(); }
    dirty = true;
  });
  cv.addEventListener("contextmenu", e => {
    e.preventDefault();
    if (ui.sel) { setSel(null); return; }
    const h = hitAt(e);
    if (h && h.kind !== "floor" && h.kind !== "chips" && h.kind !== "buy" && h.kind !== "btree") { const occ = occOf(h); if (occ) { G.uninstall(h.kind, occ); save(); dirty = true; } }
  });
  window.__rxShows = () => shows.map(s => s.rid + ":" + s.tier);
  window.__hits = () => { const r = cv.getBoundingClientRect(); return hitList.filter(h => h.kind !== "floor" && h.kind !== "visitor" && h.kind !== "chips").map(h => ({ kind: h.kind, fi: h.fi, si: h.si, cx: r.left + (h.x + h.w / 2) * ZK, cy: r.top + (h.y - ui.activeFi * FH + h.h / 2) * ZK })); };
  window.__chips = () => { const r = cv.getBoundingClientRect(); return hitList.filter(h => h.kind === "chips").map(h => ({ key: h.key, cx: r.left + (h.x + h.w / 2) * ZK, cy: r.top + (h.y - ui.activeFi * FH + h.h / 2) * ZK })); };
  window.__people = () => { const r = cv.getBoundingClientRect(); return hitList.filter(h => h.kind === "visitor").map(h => ({ id: h.v.id, cx: r.left + (h.x + h.w / 2) * ZK, cy: r.top + (h.y - ui.activeFi * FH + h.h / 2) * ZK })); };
