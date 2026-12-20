  // 状态筹码（设计者 12-16：一层一枚）：筹码侧着叠成一摞立在卡左边，每沾上一层就往顶上放一枚，
  // 少一层从最早那枚拿掉，所以颜色从下到上就是沾上的先后。同一种满 5 层换一枚金边大面值；一摞最多画 6 枚，再多压在底下，
  // 有大面值或压住了就在筹码正上方写总层数。
  // 悬停（手机点按）看详情。先后由界面记（核心只给每种状态的层数）
  const chipCache = {}, STACK_MAX = 60, STACK_SHOW = 6, CHIP_BIG = 5;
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
  const chipIds = ["burn", "poison", "fear", "ice", "laden", "oil", "hurt"];
  let inspectStack = "";
  // 只记当前战场。首帧和切层直接摆好，之后按真实增量落筹码。
  const chipMotion = new Map();
  let chipFloor = -1, chipFrame = 0;
  function stChips(key, st, x, yBottom, unit, kind, now, fi) {
    let motion = chipMotion.get(key);
    const first = !motion;
    if (first) {
      motion = { at: -Infinity, frame: 0, count: 0, gold: false, counts: {}, stack: [], shown: [], order: [], spread: 0, last: now };
      chipMotion.set(key, motion);
    }
    motion.frame = chipFrame;
    const animate = !RM && !ui.paused && ui.speed < 3;
    let gained = 0, lost = 0, gold = false;
    const stack = motion.stack;
    let total = 0;
    for (const id of chipIds) {
      const v = st && st[id], cur = Math.min(STACK_MAX, v === true ? 1 : v ? Math.max(1, Math.round(v)) : 0);
      if (v) total += v === true ? 1 : Math.round(v);
      const prev = motion.counts[id] || 0;
      if (cur === prev) continue;
      motion.counts[id] = cur;
      gained += Math.max(0, cur - prev);
      lost += Math.max(0, prev - cur);
      if (Math.floor(cur / CHIP_BIG) > Math.floor(prev / CHIP_BIG)) gold = true;
      for (let k = prev; k > cur; k--) stack.splice(stack.indexOf(id), 1);
      for (let k = prev; k < cur; k++) stack.push(id);
    }
    if (!animate || !stack.length) motion.at = -Infinity;
    else if (!first && (gained || lost)) {
      motion.at = now;
      motion.count = gained;
      motion.gold = gold;
    }
    if (!stack.length) return;
    // 相性变了（层主倒下、换人）也要重画整摞
    const aff = affTags(kind, unit, fi), affKey = [...aff].join();
    if (affKey !== motion.affKey) { motion.affKey = affKey; motion.pileDirty = true; }
    // 只在层数变化时重排，详情和画布共用同一份顺序。
    if (gained || lost) {
      const seen = {}, chips = [];
      for (const id of stack) {
        const k = seen[id] = (seen[id] || 0) + 1;
        if (k > Math.floor(motion.counts[id] / CHIP_BIG) * CHIP_BIG) chips.push([id, false]);
        else if (k % CHIP_BIG === 0) chips.push([id, true]);
      }
      motion.shown = chips.slice(-STACK_SHOW);
      motion.pileDirty = true;
      motion.order = [...new Set(stack.slice().reverse())];
    }
    const shown = motion.shown, top = yBottom - 5 - (shown.length - 1) * 3;
    const target = inspectStack === key ? 1 : 0;
    const step = Math.min(40, Math.max(0, now - motion.last)) / 145;
    motion.last = now;
    motion.spread = RM ? target : motion.spread + Math.max(-step, Math.min(step, target - motion.spread));
    const fan = motion.spread * (2 - motion.spread);
    // 小幅错开新筹码，整批最多多等 36ms。五合一亮一下金边，消耗时余摞轻颤。
    const age = now - motion.at;
    // 落定后整摞只画一次。悬停和增减层数时仍逐枚播放原动效。
    if (!fan && age >= 250 && shown.length > 1) {
      if (!motion.pile) motion.pile = document.createElement("canvas");
      const pile = motion.pile;
      if (motion.pileDirty) {
        if (pile.width !== 14) pile.width = 14;
        const height = 7 + (shown.length - 1) * 3;
        if (pile.height !== height) pile.height = height;
        const g = pile.getContext("2d");
        g.clearRect(0, 0, 14, height);
        shown.forEach(([id, big], i) => g.drawImage(chipImg(id, big, aff.has(id)), 0, height - 7 - i * 3));
        motion.pileDirty = false;
      }
      ctx.drawImage(pile, Math.round(x) - 7, Math.round(yBottom) - pile.height);
    } else {
      shown.forEach(([id, big], i) => {
        let dy = 0;
        const depth = shown.length - 1 - i;
        if (age >= 0 && age < 250) {
          if (depth < motion.count) {
            const t = Math.max(0, age - Math.min(2, depth) * 18);
            if (t < 95) dy = -8 * (1 - (t / 95) ** 2);
            else if (t < 205) dy = -2 * Math.sin((t - 95) / 110 * Math.PI);
          } else if (!motion.count && age < 130) dy = Math.sin(age / 130 * Math.PI);
        }
        // 向卡内扇开，热区始终覆盖原摞，避免展开后反复收起。
        const lift = fan * (i + 1) / shown.length;
        const px = Math.round(x + 9 * lift) - 7, py = Math.round(yBottom - 7 - i * 3 + dy - 6 * lift);
        ctx.drawImage(chipImg(id, big, aff.has(id)), px, py);
        if (big && depth < motion.count && motion.gold && age >= 95 && age < 210) {
          ctx.fillStyle = "#fff4ad";
          ctx.fillRect(px + Math.floor((age - 95) / 12) + 1, py + 1, 3, 1);
        }
      });
    }
    // 合并后的总层数沿筹码中线向上排，给脸让出中间的位置。
    const counted = total > shown.length;
    const badgeY = Math.round(top - 8 - 6 * fan);
    if (counted) {
      const label = battleLabel(String(total), "#fff2e0", 9);
      const center = Math.round(x + 9 * fan);
      ctx.fillStyle = "#0b0912da";
      ctx.fillRect(center - Math.ceil(label.width/2) - 2, badgeY - 5, Math.ceil(label.width) + 4, 11);
      paintLabel(label, center, badgeY, "center");
    }
    const hitY = counted ? badgeY - 6 : top - 7;
    hitList.push({ kind:"chips", key, unit, ukind:kind, fi, st, x:x - 9, y:hitY,
      w:19 + Math.round(fan * 8), h:yBottom - hitY + 3 });
  }

  // 详情中的筹码使用战场同一像素图，仅在首次查看时生成 CSS 图片。
  const chipStyles = new Map();
  function stackStyle(id) {
    if (!chipStyles.has(id)) {
      const url = big => "url(" + chipImg(id, big).toDataURL() + ")";
      chipStyles.set(id, "--c:" + COIN[id] + ";--coin-pic:" + url(false) + ";--coin-big:" + url(true));
    }
    return chipStyles.get(id);
  }
