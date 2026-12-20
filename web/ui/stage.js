  // ---------- 战场：当前层的道具、部下和来袭者 ----------
  const cv = $("cv");
  let ctx = cv.getContext("2d");
  const fxc = $("fxc"), fctx = fxc.getContext("2d");
  let hitList = [], FH = 124, CW = 600, ZK = 1;
  // 和 responsive.css 收掉布置按钮行的宽度一致
  const NO_BAR = matchMedia("(max-width: 760px), (min-width: 981px)");  // 桌面也收了布置按钮行（#260）
  const vpos = {}, ipos = {}, readySeen = {};
  const pops = [], beams = [], bursts = [], crystals = [], chests = [], flashes = [], cpos = {}, sparks = [], banners = [], popGate = {}, ghosts = [], chains = {};
  // 与仓库框和详情共用颜色，只在初始化读取，战斗帧内不查样式。
  const frameStyle = getComputedStyle(document.documentElement);
  const RAR_COL = Array.from({ length: 6 }, (_, i) =>
    frameStyle.getPropertyValue("--r" + i).trim());
  const cardEdge = frameStyle.getPropertyValue("--deep").trim();
  const selectedEdge = frameStyle.getPropertyValue("--selected").trim();
  // 仓库用的 SVG 只栅格化一次，战斗帧内只贴透明纹饰。
  const fittedRims = new Map();
  const rimImages=[];
  const rims = RAR_COL.map((_, i) => {
    const tile = document.createElement("canvas"), img = new Image();
    tile.width = tile.height = 64;
    rimImages.push(img);
    img.onload = () => { tile.ready=true; tile.getContext("2d").drawImage(img, 0, 0); fittedRims.clear(); };
    const url = frameStyle.getPropertyValue("--rim" + i).trim();
    if (url.startsWith('url("')) img.src = url.slice(5, -2);
    return tile;
  });
  function cardRim(x, y, w, h, rank) {
    const source=rims[rank] || rims[0];
    if(h<36) { ctx.drawImage(source,x+1,y+1,w-2,h-2); return; }
    // 固定四角原像素，长边单独适配。下方留两像素给牌的厚度。
    const key=rank+":"+w+":"+h;
    let rim=fittedRims.get(key);
    if(!rim) {
      rim=document.createElement("canvas");
      rim.width=w-2; rim.height=h-3;
      const g=rim.getContext("2d");
      g.imageSmoothingEnabled=false;
      const fit=n=>[[0,8,0,8],[8,48,8,n-16],[56,8,n-8,8]];
      for(const [sx,sw,dx,dw] of fit(rim.width))
        for(const [sy,sh,dy,dh] of fit(rim.height))
          if(sx!==8||sy!==8) g.drawImage(source,sx,sy,sw,sh,dx,dy,dw,dh);
      if(fittedRims.size>=128) fittedRims.clear();
      fittedRims.set(key,rim);
    }
    ctx.drawImage(rim,x+1,y+1);
  }
  const TIER_COL = ["#b0885a", "#d69454", "#9ec4f0", "#ffd559"];
  const SC = 2, BSC = 1;
  const TINT_OF = { village: null, border: null, trade: "rgba(255,200,120,0.10)", outpost: "rgba(80,110,170,0.16)", citadel: null };
  const WH = 40;
  const sfx = [], mpos = {}, tags = [], lastV = {};
  const shownHp = v => (window.__beatHp ? window.__beatHp(v) : v.hp);


  function drawBar(x, y, w, h, ratio, col) {
    ctx.fillStyle = "#09070c"; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = col; ctx.fillRect(x, y, Math.max(0, Math.min(1, ratio)) * w, h);
  }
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
  const CARD = { w: 54, h: 78, gap: 10, face: 48 }, CARD_PHONE = { w: 54, h: 78, gap: 5, face: 48 };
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
  function drawFace(look, libKey, x, y, s, alpha) {
    const flip=portraitFacing(libKey)<0;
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
  // 卡底不随战斗改变。选中描边、受击和品质刻纹仍在各自图层。
  const cardTiles = new Map();
  function cardBase(x, y, w, h, face, edge, hi) {
    const key = w + ":" + h + ":" + face + edge;
    let tile = cardTiles.get(key);
    if (!tile) {
      tile = document.createElement("canvas");
      tile.width = w; tile.height = h + 3;
      const g = tile.getContext("2d");
      const layer = (dx, dy, width, height, color) => {
        g.fillStyle = color;
        // 每角切两级，和仓库像素包角一致。
        g.fillRect(dx + 3, dy, width - 6, height);
        g.fillRect(dx + 1, dy + 1, width - 2, height - 2);
        g.fillRect(dx, dy + 3, width, height - 6);
      };
      layer(0, 3, w, h, "#07060b");
      layer(0, 0, w, h, RAR_COL.includes(edge) ? cardEdge : edge);
      layer(2, 2, w - 4, h - 4, face);

      if (h>=76 && RAR_COL.includes(edge)) {
        // 牌边受光从左上来。暗面、夹层和铭牌压在牌底缓存里。
        layer(0,2,w,h,"#121320");
        layer(0,1,w,h,"#67534b");
        layer(0,0,w,h-1,"#2f2730");
        layer(1,1,w-2,h-3,face);
        g.fillStyle="#77808c"; g.fillRect(4,0,w-8,1); g.fillRect(0,4,1,h-10);
        g.fillStyle="#303543"; g.fillRect(w-2,4,1,h-10);
        g.fillStyle="#060b14"; g.fillRect(3,49,w-6,25);
        g.fillStyle="#4a5665"; g.fillRect(6,62,w-12,1);
        g.fillStyle="#202b39"; g.fillRect(5,63,w-10,10);
        g.fillStyle="#333c49"; g.fillRect(6,73,w-12,1);
        for(const pin of [6,w-8]) {
          g.fillStyle="#070b15"; g.fillRect(pin-1,67,4,4);
          g.fillStyle="#ae9471"; g.fillRect(pin,67,2,2);
          g.fillStyle="#e0cba3"; g.fillRect(pin,67,1,1);
        }
      }
      if (cardTiles.size >= 64) cardTiles.clear();
      cardTiles.set(key, tile);
    }
    ctx.drawImage(tile, x, y);
    if (hi) {
      ctx.fillStyle = hi;
      for (const dx of [-1,1]) for (const dy of [-1,1]) {
        const l=dx>0?x-2:x+w+2, top=dy>0?y-2:y+h+2;
        ctx.fillRect(l,top,dx*11,dy*2);
        ctx.fillRect(l,top,dx*2,dy*11);
      }
    }
  }
  // 生命是嵌入牌身的玻璃槽。受击后短暂保留失去的那段。
  const recentLife = new Map();
  function lifeGauge(x,y,w,key,hp,hostile,now) {
    const k=Math.max(0,Math.min(1,hp)), n=Math.max(1,w-14);
    let prev=recentLife.get(key);
    if (!prev) {
      if (recentLife.size>=128) recentLife.clear();
      prev={hp:k,from:k,at:now}; recentLife.set(key,prev);
    }
    if (k!==prev.hp) {
      prev.from=k<prev.hp ? Math.max(prev.hp,prev.from) : k;
      prev.hp=k; prev.at=now;
    }
    const fade=RM||ui.paused||ui.speed>=10?1:Math.min(1,Math.max(0,(now-prev.at-90)/310));
    if(fade===1) prev.from=k;
    const fill=k>0?Math.max(1,Math.round(n*k)):0;
    const shade=hostile?"#872439":"#14634a", mid=hostile?"#f04d45":"#45c578", lit=hostile?"#ffae78":"#abf495";
    const l=x+7, top=y+52;
    // 两头削角，外沿受光，暗部压入铭牌。
    ctx.fillStyle="#50535c";
    ctx.fillRect(l-1,top+1,n+2,5);
    ctx.fillRect(l-2,top+2,n+4,3);
    ctx.fillStyle="#291e2d";
    ctx.fillRect(l,top+1,n,4);
    ctx.fillRect(l-1,top+2,n+2,2);
    ctx.fillStyle="#ffdf9f";
    ctx.fillRect(l,top+1,Math.round(n*(k+(prev.from-k)*(1-fade))),4);
    if(!fill) return;
    ctx.fillStyle=shade; ctx.fillRect(l,top+1,fill,4);
    ctx.fillStyle=mid; ctx.fillRect(l-1,top+2,fill+1,2);
    ctx.fillStyle=lit; ctx.fillRect(l,top+1,fill,1);
    if (fill>1) ctx.fillRect(l+fill-1,top+2,1,2);
  }
  // 铭牌的上沿随冷却亮起，前端一点高光指示进度。
  function tempoGauge(x,y,w,k,col) {
    const length=Math.round(w*Math.max(0,Math.min(1,k)));
    ctx.fillStyle="#333c49"; ctx.fillRect(x,y,w,1);
    if(!length) return;
    ctx.fillStyle=col; ctx.fillRect(x,y-1,length,2);
    ctx.fillStyle="#fff1c1"; ctx.fillRect(x+length-1,y-2,1,3);
  }
  // 卡名、计数等描边文字复用小位图，限制条数，避免战斗数字长期驻留。
  const battleLabels = new Map();
  // 在离屏画布量字，避免在战场画布上反复设置字体、触发布局。
  const battleMeasure = document.createElement("canvas").getContext("2d");
  function battleLabel(txt, col, size, style = "card") {
    const d = Math.min(2, devicePixelRatio || 1);
    const key = d + ":" + size + ":" + col + ":" + style + ":" + txt;
    const cached = battleLabels.get(key);
    if (cached) return cached;
    const font = (style === "big" ? "900 " : "800 ") + size + "px sans-serif";
    battleMeasure.font = font;
    const width = battleMeasure.measureText(txt).width;
    const tile = document.createElement("canvas");
    tile.width = Math.ceil((Math.ceil(width) + 6) * d);
    tile.height = Math.ceil((size + 10) * d);
    const g = tile.getContext("2d");
    g.scale(d, d); g.font = font; g.fillStyle = col;
    if (style !== "card") {
      if (style !== "plain") {
        g.lineWidth = 3; g.strokeStyle = "#09070c";
        g.strokeText(txt, 3, size + 3);
      }
      g.fillText(txt, 3, size + 3);
    }
    else {
      g.textBaseline = "middle"; g.lineWidth = 2.5; g.strokeStyle = "#07060b";
      g.strokeText(txt, 3, size / 2 + 5); g.fillText(txt, 3, size / 2 + 5);
    }
    const label = { tile, width, baseline:size + 3, w:tile.width / d, h:tile.height / d };
    if (battleLabels.size >= 256) battleLabels.delete(battleLabels.keys().next().value);
    battleLabels.set(key, label);
    return label;
  }
  function paintLabel({ tile, w, h }, x, y, align) {
    const left = align === "left" ? x - 3 : align === "right" ? x - w + 3 : x - w / 2;
    ctx.drawImage(tile, Math.round(left), Math.round(y - h / 2), w, h);
  }
  function paintBaseline(label, x, y, centered = false) {
    const left = x - 3 - (centered ? label.width / 2 : 0);
    ctx.drawImage(label.tile, Math.round(left), Math.round(y - label.baseline), label.w, label.h);
  }
  function cardText(txt, x, y, col, size = 9, align = "center") {
    const label = battleLabel(txt, col, size);
    paintLabel(label, x, y, align);
    return label.width;
  }
  // 筹码层数左对齐，开门倒计时右对齐。共用文字宽度、暗底和内边距。
  function battleBadge(text, x, y, right = false) {
    const label = battleLabel(text, right ? "#ffd36a" : "#fff2e0", 8);
    const width = Math.ceil(label.width) + 4, left = right ? x - width : x;
    ctx.fillStyle = right ? "#0b0912c0" : "#0b0912d0";
    rr(left, y - 5, width, 10, 3); ctx.fill();
    paintLabel(label, left + 2, y, "left");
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
  // 卡牌动效（设计者 12-16“卡牌对战动效也需要加入”）
  // 出手：先往后收一下蓄力，再朝目标那张卡冲过去、放大一点、歪向目标，再弹回原位；
  const easeOut = k => 1 - (1 - k) * (1 - k), easeIO = k => k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
  function cardFx(key,now,unit) {
    const f={key,dx:0,dy:0,rot:0,sc:1,hk:0,lk:0,wake:0,sink:unit?.revive>0?1:0};
    CardSheet.combat(f,unit,now);
    f.dx=Math.round(f.dx);f.dy=Math.round(f.dy);
    return f;
  }
  // 受击在头像边缘打出短促的像素切光，留出下方的血条和名字。
  function flashCard(x,y,w,hk) {
    if (hk<=0 || RM) return;
    ctx.save();
    ctx.globalAlpha=hk*.26;
    ctx.fillStyle=hk>.76?"#fff7d1":"#ff6238";
    ctx.fillRect(x+4,y+4,w-8,47);
    ctx.globalAlpha=hk;
    ctx.fillStyle=hk>.62?"#fff0be":"#ea6548";
    const len=Math.round(hk*15);
    ctx.fillRect(x+4,y+51-len,2,len);
    ctx.fillRect(x+w-6,y+5,2,len);
    ctx.fillRect(x+4,y+49,len,2);
    ctx.fillRect(x+w-4-len,y+5,len,2);
    ctx.restore();
  }
  // 出手留下两束沿冲刺方向收尖的轨迹，原位保留暗影。
  function trailCard(f,x,y,w,h,col) {
    const air=Math.max(f.lk,f.sheet?.deformed ? .25 : 0);
    if (air<.05) return;
    ctx.save();
    ctx.fillStyle="#080914"; ctx.globalAlpha=.6*f.lk;
    ctx.fillRect(x-f.dx+2,y-f.dy+2,w-4,h-4);
    const lift=Math.round(7*air);
    ctx.globalAlpha=.52*air;
    ctx.fillRect(x+lift,y+lift+2,w-3,h-2);
    ctx.fillRect(x+lift-2,y+lift+5,w+1,h-8);
    if (f.lk<.22) {ctx.restore(); return;}
    for(const side of [-1,1]) {
      const ax=x+w/2+side*(w/2-5), ay=y+(f.dy>0?6:h-6);
      for(let i=0;i<10;i++) {
        const u=i/10;
        ctx.fillStyle=i<3?"#fff2c1":col;
        ctx.globalAlpha=(1-u)*f.lk;
        ctx.fillRect(Math.round(ax-u*f.dx),Math.round(ay-u*f.dy),i<4?3:2,4);
      }
    }
    ctx.restore();
  }
  // 命中碎屑：从命中点往外溅几块小方块
  function spawnSparks(x, y, col, n = 7, delay = 0) {
    if (RM || sparks.length > 120) return;
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 50 + Math.random() * 90; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, col, t: performance.now() + delay, life: 260 + Math.random() * 160 }); }
  }
  function riseLight(wake,x,y,w) {
    if(!(wake>.01)) return;
    const top=y+6+Math.round(44*wake);
    ctx.save();
    ctx.globalAlpha=Math.min(1,wake*2);
    ctx.fillStyle="#a1ffdc";
    ctx.fillRect(x+4,top,4,2);
    ctx.fillRect(x+w-8,top,4,2);
    ctx.globalAlpha*=.3;
    ctx.fillRect(x+8,top,w-16,2);
    ctx.restore();
  }
  // 只在显示秒数实际减少时翻一次，切层、读档、暂停或跳秒不补播。
  const glass={uid:null, seconds:0, start:-Infinity};
  function drawGlass(cx,top,unit,now) {
    const seconds=Math.ceil(unit.revive/TS);
    const animate=!RM && !ui.paused && ui.speed<3;
    if (!animate || unit.uid!==glass.uid || seconds!==glass.seconds) {
      glass.start=animate && unit.uid===glass.uid && seconds===glass.seconds-1 ? now : -Infinity;
      glass.uid=unit.uid; glass.seconds=seconds;
    }
    const turn=Math.min(1,(now-glass.start)/320);
    const remaining=Math.min(1,Math.max(0,unit.revive/TS-seconds+1));
    const grains=turn<1?0:Math.ceil(4*remaining);
    ctx.save();
    ctx.translate(cx+.5,top+7.5);
    if(turn<1) ctx.rotate(Math.PI*easeIO(turn));
    ctx.translate(-cx-.5,-top-7.5);
    ctx.fillStyle="#0a101c"; ctx.fillRect(cx-6,top-1,13,17);
    ctx.fillStyle="#db9950"; ctx.fillRect(cx-5,top,11,2); ctx.fillRect(cx-5,top+13,11,2);
    ctx.fillStyle="#ffe19b"; ctx.fillRect(cx-4,top,8,1); ctx.fillRect(cx-4,top+13,8,1);
    for(let i=0;i<5;i++) {
      const dx=4-i;
      ctx.fillStyle="#98bfd0";
      for(const side of [-1,1]) {
        ctx.fillRect(cx+dx*side,top+2+i,1,2);
        ctx.fillRect(cx+dx*side,top+11-i,1,2);
      }
      if(i<4) {
        ctx.fillStyle="#ffca61";
        ctx.fillRect(cx-dx+1,top+(i<4-grains?12-i:2+i),dx*2-1,1);
      }
    }
    if(turn===1) {
      ctx.fillStyle="#fff3ab"; ctx.fillRect(cx,top+7+Math.floor((1-remaining)*4),1,2);
    }
    ctx.restore();
    cardText(t("cards_seconds",{s:seconds}),cx+18,top+11,"#ffe0a0",11);
  }
  // 部下的 revive 是倒下标记，等技能唤回。只有层主有真实倒计时。
  function drawRevive(x,y,w,unit,lord,now) {
    const mid=x+Math.floor(w/2);
    const phase=RM||ui.paused||ui.speed>=10?0:Math.floor(now/170+unit.uid*5)%8;
    ctx.fillStyle="#090f1f65"; ctx.fillRect(x+4,y+4,w-8,45);
    ctx.fillStyle="#0a101c"; ctx.fillRect(x+4,y+49,w-8,13);
    if(lord) {
      drawGlass(mid-11,y+43,unit,now);
    } else {
      const cy=y+43+[0,-1,-2,-2,-1,0,1,1][phase];
      // 等待唤回时，魂火从牌座浮起。保留暗下来的头像和完整卡名。
      ctx.fillStyle="#223f60"; ctx.fillRect(mid-9,y+58,18,2);
      ctx.fillStyle="#72b9db"; ctx.fillRect(mid-5,y+57,10,1);
      ctx.fillStyle="#0c1b36"; ctx.fillRect(mid-5,cy+2,10,9); ctx.fillRect(mid-3,cy,6,12);
      ctx.fillStyle="#3983bd"; ctx.fillRect(mid-4,cy+3,8,7); ctx.fillRect(mid-2,cy+1,5,10);
      ctx.fillStyle="#80e5fa"; ctx.fillRect(mid-3,cy+4,6,5); ctx.fillRect(mid-2,cy+2,4,8);
      ctx.fillRect(mid+(phase<4?0:-2),cy-1,2,4);
      ctx.fillStyle="#e2ffff"; ctx.fillRect(mid-1,cy+5,2,4);
      for(const side of [-1,1]) {
        ctx.fillStyle="#67b9da"; ctx.fillRect(mid+side*8,cy+7-(phase+side+1)%5,1,2);
      }
    }
  }
  function combatDetails(kind,o,x,y,w,visible,hk,now,fi,wake) {
    if(kind==="item") {
      const cd=itemCdOf[o.id]??(itemCdOf[o.id]=G.itemCd(o));
      if(cd>0) tempoGauge(x+4,y+w-4,w-8,1-(o.cdT||0)/cd,"#ffd36a");
      return;
    }
    const lord=kind==="boss", key=kind[0]+o.uid;
    flashCard(x,y,w,hk);
    if(o.revive>0) return drawRevive(x,y,w,o,lord,now);
    if(fi!=null) {
      riseLight(wake,x,y,w);
      stChips(key,o.st,x+8,y+50,o,kind,now,fi);
    }
    const mx=lord?G.bossMax(o):G.mobMax(o);
    lifeGauge(x,y,visible,key,o.hp/mx.hp,false,now);
    if(lord || mx.aspd>0) tempoGauge(x+6,y+62,visible-12,1-(lord?o.cd/mx.cd:(o.atkT||0)/mx.aspd),lord?"#a382f0":"#8fc7e8");
  }
  function drawCards(fi, W, now) {
    const st = S(), fl = st.floors[fi];
    if (!fl) return;
    const y0 = fi * FH, phone = W < 420, C = phone ? CARD_PHONE : CARD;
    // 敌我两排（设计者 12-16）：上排冒险者，下排层主 + 部下；道具缩成小格竖排在左边，
    // 右边那一栏留给以后的冒险者道具（桌面先空着，手机放不下先不留）
    const IT = phone ? 28 : 32, itRows = Math.max(1, Math.floor((FH - 26) / (IT + 4)));
    // 手机、桌面没有布置按钮行（设计者 12-16 照 Fable 推荐；桌面 #260）：能开的格位画成排尾带价钱的空卡，专精点挂在层主卡角上
    const noBar = NO_BAR.matches, lkOk = k => { if (!noBar) return null; const lk = slotLock(k, fl); return lk && !lk[0] ? lk[1] : null; };
    const buyMob = lkOk("mob"), buyItem = lkOk("item");
    const nI = fl.items.length + (buyItem != null ? 1 : 0), itCols = Math.max(1, Math.ceil(nI / itRows));
    const L = 4 + itCols * (IT + 4), R = phone ? 4 : L, mid = (L + W - R) / 2, room = W - L - R;
    const hand=!drag?.on && ui.tab==="here" && ui.pick && ui.pick.auto==null && !ui.slotSel ? ui.pick.kind : null;
    const canDrop=(kind,si)=>drag?.on && Cards.accepts(drag.card,Cards.field(kind,fi,si));
    const pulse = 0.55 + 0.4 * Math.sin(now / 170);
    hitList.push({ kind: "floor", fi, x: 0, y: y0, w: W, h: FH });
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#17132b"; ctx.fillRect(0, y0, W, FH);
    // 保留走廊的光源。下排压暗，卡面和名字共用仓库的深色底。
    ctx.fillStyle = "#0b09127a"; ctx.fillRect(0, y0, W, FH);
    ctx.fillStyle = "#09161e99"; ctx.fillRect(0,y0+106,W,FH-106);
    ctx.fillStyle = cardEdge; ctx.fillRect(0,y0,W,20);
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
      const look = dolls.appearance(v, st.seed);
      hitList.push({ kind: "visitor", fi, v, look, x: bx, y: rowA, w: C.w, h: C.h });
      const f = cardFx("v" + v.id, now,v);
      if (f.lk > 0) lateV.push([v, bx, f, look]); else drawV(v, bx, f, look);
    });
    function drawV(v, bx, f, look) {
      const walk = v.state === "walk" && !v.done, hk = f.hk;
      const x=bx+f.dx, y=rowA+f.dy;
      vpos[v.id] = [x + C.w / 2, y + 62, fi, look, v.rar || 0];
      const edge = RAR_COL[v.rar || 0];
      trailCard(f, x, y, C.w, C.h, edge);
      CardMotion.paint(ctx, f, x, y, C.w, C.h, () => {
        const visible=v===shown[shown.length-1]?C.w:Math.min(C.w,stepA+2);
        const name=(advName(v) || t("kind."+v.kind)).split(" · ")[0];
        const face={kind:"visitor",art:guyKey(v.kind),rank:v.rar||0,name};
        ctx.globalAlpha=walk ? .55 : 1;
        CardFace.paint(ctx,face,x,y,C.w,C.h,{
          battle:1,look,visible,material:f.material,sink:f.sink,color:"#2a1c24",hi:st.watch===v.id?selectedEdge:null,
          inside:()=>{
            flashCard(x, y, C.w, hk);
            if (st.watch === v.id || v.waiting != null) cardText(st.watch === v.id ? "★" : "…", x+4, y+9, "#ffdc75", 11, "left");
            else if (v.isRaid || v.elite || v.target) {
              ctx.fillStyle = "#120e17";
              ctx.fillRect(x + 3, y + 3, 10, 10);
              ctx.fillStyle = v.isRaid ? "#ff594b" : "#ffce54";
              ctx.fillRect(x + 5, y + 5, 6, 4);
              ctx.fillRect(x + 7, y + 9, 2, 2);
            }
            if (v.treasure && v.pile > 0 && stepA >= C.w) cardText(nf(Math.round(v.pile)), x + C.w - 3, y + 8, "#ffd36a", 8, "right");
            if (v.treasure) drawLib(ctx, "chest.2", 0, x + 10, y + 14, 0.3);
            const hp = v.done ? 0 : shownHp(v);
            lifeGauge(x,y,visible,"v"+v.id,hp/v.hpMax,true,now);
            // 门的进度：金线，满了就过门（最底层没有门）
            if (fi < st.floors.length - 1) {
              tempoGauge(x+6,y+62,visible-12, (v.door || 0) / (B.door_need || 10), "#ffd36a");
              // 多久进下一层：按最近开门的速度估（设计者 12-16）
              const eta = walk ? null : doorEta(v, fi);
              if (eta != null && eta <= 5) battleBadge(t("cards_door", { s:eta }), x + Math.min(C.w,stepA) - 3, y + 46, true);
            }
            stChips("v" + v.id, v.st, x + 8, y + 50, v, "visitor", now, fi);
          }
        });
        ctx.globalAlpha = 1;
      });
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
      const hi = selHere || hand==="boss" ? selectedEdge : canDrop("boss",0) ? `rgba(255,212,102,${pulse.toFixed(2)})` : null;
      if (!b) { cardBase(x, rowB, bw, C.h, "#1c1a28", "#3a3550", hi); cardText("+", x + bw / 2, rowB + C.h / 2, "#d4c6e6", 16); }
      else {
        cpos["b" + b.uid] = [x + bw / 2, rowB + C.h / 2];
        const dead = b.revive > 0, f = cardFx("b" + b.uid, now,b), hk = f.hk, cx = x + f.dx, cy = rowB + f.dy;
        mpos[b.uid] = [cx + bw / 2, cy + 30];
        const rank = rarOf("boss", b);
        trailCard(f, cx, cy, bw, C.h, RAR_COL[rank]);
        CardMotion.paint(ctx, f, cx, cy, bw, C.h, () => {
          CardFace.paint(ctx,CardFace.spec("boss",b),cx,cy,bw,C.h,{
            battle:1,hi,material:f.material,sink:f.sink,color:b.exposed && !dead?"#3a1a1c":null,
            inside:()=>combatDetails("boss",b,cx,cy,bw,bw,hk,now,fi,f.wake)
          });
        });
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
      const hi = selHere || hand==="mob" ? selectedEdge : canDrop("mob",si) ? `rgba(255,212,102,${pulse.toFixed(2)})` : null;
      hitList.push({ kind: "mob", fi, si, x, y: rowB, w: C.w, h: C.h });
      if (!m) { cardBase(x, rowB, C.w, C.h, "#1c1a28", "#3a3550", hi); cardText("+", x + C.w / 2, rowB + C.h / 2, "#d4c6e6", 16); x += stepB; return; }
      cpos["m" + uid] = [x + C.w / 2, rowB + C.h / 2];
      const f = cardFx("m" + uid, now,m), hk = f.hk, cx = x + f.dx, cy = rowB + f.dy;
      mpos[uid] = [cx + C.w / 2, cy + 30];
      const rank = rarOf("mob", m), visible=si===nM-1?C.w:Math.min(C.w,stepB+2);
      trailCard(f, cx, cy, C.w, C.h, RAR_COL[rank]);
      CardMotion.paint(ctx, f, cx, cy, C.w, C.h, () => {
        CardFace.paint(ctx,CardFace.spec("mob",m),cx,cy,C.w,C.h,{
          battle:1,hi,visible,material:f.material,sink:f.sink,inside:()=>combatDetails("mob",m,cx,cy,C.w,visible,hk,now,fi,f.wake)
        });
      });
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
      const hi = selHere || hand==="item" ? selectedEdge : canDrop("item",si) ? `rgba(255,212,102,${pulse.toFixed(2)})` : null;
      const ix = 4 + Math.floor(si / itRows) * (IT + 4), iy = y0 + 24 + (si % itRows) * (IT + 4);
      hitList.push({ kind: "item", fi, si, x: ix, y: iy, w: IT, h: IT });
      const pose=it && cardFx("i"+uid,now,it);
      const lk=pose?.lk||0, x0=ix+(pose?.dx||0);
      ipos[fi+":"+si]=[x0+IT/2,iy+IT/2];
      if (!it) { cardBase(ix, iy, IT, IT, "#1c1a28", "#3a3550", hi); cardText("+", ix + IT / 2, iy + IT / 2, "#d4c6e6", 13); return; }
      const px=x0,py=iy+pose.dy;
      CardMotion.paint(ctx,pose,px,py,IT,IT,()=>{
        CardFace.paint(ctx,CardFace.spec("item",it),px,py,IT,IT,{
          battle:1,mini:1,hi,color:lk>.2?"#4a3a20":"#231d2a",
          inside:()=>combatDetails("item",it,px,py,IT,IT,0,now,fi)
        });
      });
      if (lk > 0 && !RM) { ctx.save(); ctx.globalAlpha = lk; ctx.strokeStyle = RAR_COL[it.rar] || "#ffe08a"; ctx.lineWidth = 2; const g = Math.round((1 - lk) * 6); rr(x0 - g, iy - g, IT + 2 * g, IT + 2 * g, 5); ctx.stroke(); ctx.restore(); }
    });
    for (const a of lateV) drawV(...a);
    const loot = Math.round(fl.loot || 0);
    if (loot > 0 && !shown.length) {
      drawFace(null, "icon.sack", W-27, y0+31, 22);
      cardText(t("loot_here", { n: loot }), W - 6, y0 + 26, "#ffe08a", 9, "right");
    }
    void engaged;
  }
  // 头一行：层名；有冒险者时右边换成来袭生命条（像 Balatro 的目标分，随逐个结算一格格往下掉）
  function drawHead(fi, fl, vsHere, W, y0) {
    const boss = fl.boss && G.findBoss(fl.boss), size = PHONE() ? 11 : 12;
    const title = battleLabel(`${t("floor", { n: fl.depth })} · ${boss ? nameOf("boss", boss) : t("lm_none")}`, "#ffe5a3", size, "plain");
    const w1 = title.width, bx = 6, by = y0 + 4;
    if (vsHere.length) {
      let hp = 0, mx = 0, pile = 0;
      for (const v of vsHere) { hp += v.done ? 0 : shownHp(v); mx += v.hpMax; pile += v.pile || 0; }
      const loot = Math.round(fl.loot || 0);
      if (loot > 0) {
        drawFace(null, "icon.sack", W - 46, by - 2, 16);
        cardText(nf(loot), W - 3, by + 7, "#ffe08a", 9, "right");
      }
      const k = mx > 0 ? Math.max(0, Math.min(1, hp / mx)) : 0, gx = bx + w1 + 14, gw = Math.round(Math.max(90, Math.min(300, W - gx - 8 - (loot > 0 ? 46 : 0))));

      paintBaseline(title, bx + 6, by + 11);
      ctx.fillStyle = "#502929"; ctx.fillRect(gx, by+12, gw, 3);
      ctx.fillStyle = "#ed6e59"; ctx.fillRect(gx, by+12, Math.round(gw * k), 3);
      const lab = t("wave_hp", { n: vsHere.length, hp: nf(Math.round(hp)) });
      const labelWidth = cardText(lab, gx, by + 5, "#fff2e0", 10, "left");
      if (pile > 0 && labelWidth + 70 < gw) cardText(t("wave_pile", { g: nf(Math.round(pile)) }), gx + gw - 3, by + 5, "#ffd36a", 9, "right");
    } else {
      // 布置页下方已有完整层况，其余页仍要能看见。
      const [cls, why] = floorWhy(fl);
      const status = ui.tab === "here" || WIDE() ? null :
        battleLabel(why, cls === "ok" ? "#7de89a" : cls === "half" ? "#ffd07a" : "#ff8a7a", size, "plain");
      ctx.fillStyle = "#0b080ed0"; ctx.fillRect(bx, by - 2, w1 + (status ? status.width + 6 : 0) + 12, 17);
      paintBaseline(title, bx + 6, by + 11);
      if (status) paintBaseline(status, bx + 12 + w1, by + 11);
    }
  }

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
        if (s.stage < 1) { s.stage = 1; CardSheet.hit("v"+s.vid,now); }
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
      if (g.fi!==ui.activeFi) continue;
      const taken=g.mode==="capture", run=!taken && g.mode!=="fall", C=CARD;
      if(g.mode==="fall") {
        const f=cardFx(g.key,now,null);
        const x=(g.origin?.[0]??g.x)-C.w/2+f.dx;
        const y=(g.origin?.[1]??(g.y-23))-C.h/2+f.dy;
        f.opacity=Math.max(0,1-Math.max(0,f.dy-3)/34);
        CardMotion.paint(ctx,f,x,y,C.w,C.h,()=>CardFace.paint(ctx,{
          kind:"visitor",art:guyKey(g.kind),rank:g.rank,name:t("end_dead")
        },x,y,C.w,C.h,{battle:1,look:g.look,sink:f.sink,material:f.material,color:"#2a1c24",
          inside:()=>flashCard(x,y,C.w,f.hk)}));
        continue;
      }
      const flip=taken ? Math.cos(Math.PI*easeIO(Math.min(1,Math.max(0,(k-.24)/.50)))) : 1;
      if (taken) {
        const scale=1-.78*easeIO(Math.max(0,(k-.22)/.78));
        ctx.save();
        ctx.translate(g.x,g.y-23+Math.round(36*k*k));
        ctx.scale(scale*Math.max(.04,Math.abs(flip)),scale);
        ctx.translate(-g.x,23-g.y);
      }
      const x = g.x - C.w / 2 - (run ? k * W * (g.mode === "exit" ? -0.2 : 0.2) : 0), y = g.y - 62 + (run ? 0 : Math.round(k * k * 18));
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      if (flip<0) {
        CardMotion.back(ctx,x,y,C.w,C.h,RAR_COL[g.rank]);
        ctx.restore();
        continue;
      }
      cardBase(x, y, C.w, C.h, "#2a1c24", RAR_COL[g.rank],null);
      drawFace(g.look, guyKey(g.kind), x + 3, y + 3, C.face, Math.max(0, 1 - k * k) * (run || taken ? 1 : 0.6));
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      cardRim(x, y, C.w, C.h, g.rank);
      if (taken) {
        ctx.fillStyle="#111426";
        ctx.fillRect(x+3,y+52,C.w-6,22);
        cardText(t("v_lock"),x+C.w/2,y+63,"#ffdc84",10);
        ctx.restore();
      } else cardText(t(g.mode === "exit" ? "end_escaped" : run ? "end_fled" : "end_dead"), x + C.w / 2, y + 62, run ? "#ffe08a" : "#ff8a7a", 10);
      ctx.globalAlpha = 1;
    }
    // 道具出手：一颗光弹从道具卡飞向目标，拖尾，到了溅碎屑
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i], k = (now - b.t) / CardMotion.impact.item;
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
    // 两排卡之间只排一行，优先显示刚发生的动作。层顶留给生命与赏金。
    const rows = [];
    const gapY = ui.activeFi * FH + 104;
    function reserveLabel(x, width) {
      const w = Math.ceil(width) + 4;
      x = Math.round(Math.min(W - w / 2, Math.max(w / 2, x)));
      if (rows.some(([cx, cw]) => Math.abs(cx - x) < (cw + w) / 2)) return null;
      rows.push([x, w]);
      return x;
    }
    for (let i = tags.length - 1; i >= 0; i--) {
      const g = tags[i], k = (now - g.t) / (g.dur || 650), vp = vpos[g.vid];
      if (k < 0) continue;
      if (k >= 1 || !vp) { tags.splice(i, 1); continue; }
      const label = battleLabel(g.txt, g.col, 10);
      const x = reserveLabel(vp[0], label.width);
      if (x == null) continue;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      paintLabel(label, x, gapY, "center");
    }
    ctx.globalAlpha = 1;
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], k = (now - p.t) / (p.big ? 980 : 680);
      if (k < 0) continue;
      if (k >= 1) { pops.splice(i, 1); continue; }
      const sc = p.big && !RM && k < 0.12 ? 1.35 - k * 2.9 : 1;
      ctx.globalAlpha = 1 - k * k;
      const label = battleLabel(p.txt, p.col, Math.round((p.big ? 12 : 10.5) * sc), p.big ? "big" : "pop");
      const x = reserveLabel(p.x, label.width);
      if (x != null) paintBaseline(label, x, gapY + 5 - k * 3, true);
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
      ctx.font = "900 14px sans-serif";
      drawLib(ctx, "icon.gold", 0, b.x - 4 - ctx.measureText("+" + b.txt).width / 2 - 8, b.y - k * 18 + 6, 0.4);
      ctx.lineWidth = 3.5; ctx.strokeStyle = "#09070c";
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
  // 暂停后先让在途动效播完。交互、拖动、筹码展开和收起均保持逐帧响应。
  const transientLayers = [pops, beams, bursts, crystals, chests, flashes, sparks, banners, ghosts, sfx, tags, shows, flyMedals, rxParts];
  let settlingUntil = 0, nextStillFrame = 0, lastInspection = "", wasDragging = false;
  function needsBattleFrame(now) {
    const dragging = !!drag?.on;
    if (!ui.paused || dragging || wasDragging || lastInspection !== inspectStack) {
      settlingUntil = now + 600;
      lastInspection = inspectStack;
      wasDragging = dragging;
    }
    if (dirty || now < settlingUntil || now >= nextStillFrame || transientLayers.some(layer => layer.length)) {
      nextStillFrame = now + 250;
      return true;
    }
    return false;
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
    if (chipFloor !== ui.activeFi) { chipMotion.clear(); chipFloor = ui.activeFi; }
    chipFrame++;
    drawCards(ui.activeFi, W, now);
    CardMotion.finishHover(ctx);
    for (const [key, m] of chipMotion) if (m.frame !== chipFrame) chipMotion.delete(key);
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
  function hitAt(e, visitors = false, slotsOnly = false) {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / ZK, y = (e.clientY - r.top) / ZK + ui.activeFi * FH;
    // Preserve equipment and placement targets where the two rows overlap.
    let person;
    for (let i = hitList.length - 1; i >= 0; i--) {
      const h = hitList[i];
      if (x < h.x || x > h.x+h.w || y < h.y || y > h.y+h.h) continue;
      if (slotsOnly && h.si == null) continue;
      if (h.kind === "visitor") { if (visitors && !person) person = h; continue; }
      return h.kind === "floor" && person ? person : h;
    }
    return person || null;
  }
  const occOf = h => { const fl = S().floors[h.fi]; return h.kind === "item" ? fl.items[h.si] : h.kind === "mob" ? fl.mobs[h.si] : fl.boss; };
  cv.addEventListener("click", e => {
    if (skipClick) { skipClick = false; return; }
    const h = hitAt(e,true);
    // 点空处：放开选中的格位和拿着的那件
    if (musterState()?.mode==="pick" && h?.kind!=="mob") return;
    if (!h || h.kind === "floor") { if (ui.tab === "here" && (ui.slotSel || ui.pick)) { ui.slotSel = null; clearCandidate(); } return; }
    if (h.kind === "chips") { openBp(h, e.pointerType !== "mouse"); return; }
    if (!(e.pointerType === "mouse" && bp && !bpLock)) closeBp();
    if (h.kind === "visitor") {
      const live=S().visitors.find(v=>v.id===h.v.id);
      if (live && !live.done) watchVisitor(live,h.look);
      else if (S().jail?.some(e=>e.visitorId===h.v.id)) { openJail(h.v.id); }
      return;
    }
    if (h.kind === "btree") { openBossTree(h.uid); return; }
    if (h.kind === "buy") { const r = G.buySlot(h.fi, h.k); if (!r.ok) toast(t("need_magic")); else save(); dirty = true; return; }
    selectSlot(h.kind, h.fi, h.si);
  });
  cv.addEventListener("contextmenu", e => {
    e.preventDefault();
    if (quickOff) return;
    const h = hitAt(e);
    if (h && ["mob","item","boss"].includes(h.kind)) removeSlot(h.kind,h.fi,h.si);
  });
  window.__rxShows = () => shows.map(s => s.rid + ":" + s.tier);
  window.__hits = () => { const r = cv.getBoundingClientRect(); return hitList.filter(h => h.kind !== "floor" && h.kind !== "visitor" && h.kind !== "chips").map(h => ({ kind: h.kind, fi: h.fi, si: h.si, cx: r.left + (h.x + h.w / 2) * ZK, cy: r.top + (h.y - ui.activeFi * FH + h.h / 2) * ZK })); };
  window.__chips = () => { const r = cv.getBoundingClientRect(); return hitList.filter(h => h.kind === "chips").map(h => ({ key: h.key, cx: r.left + (h.x + h.w / 2) * ZK, cy: r.top + (h.y - ui.activeFi * FH + h.h / 2) * ZK })); };
  window.__people = () => { const r = cv.getBoundingClientRect(); return hitList.filter(h => h.kind === "visitor").map(h => ({ id: h.v.id, cx: r.left + (h.x + h.w / 2) * ZK, cy: r.top + (h.y - ui.activeFi * FH + h.h / 2) * ZK })); };
