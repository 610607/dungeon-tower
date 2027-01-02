// ================= 界面 =================
if (typeof document !== 'undefined') (function () {
  let run, st, phase, view = null, hl = [], sel = -1, pv = null, busy = false, log = [], showRules = false, showDex = false, info = '', shopSel = null, note = '';
  const $ = id => document.getElementById(id);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const has = (tgs, u, oi) => tgs.some(t => t[0] === u && t[1] === oi);
  let meta = { best: 0, clears: 0, asc: 0 };
  try { meta = Object.assign(meta, JSON.parse(localStorage.getItem('ml-meta') || '{}')); } catch (e) {}
  const saveMeta = () => { try { localStorage.setItem('ml-meta', JSON.stringify(meta)); } catch (e) {} };
  const lifeCost = () => COST.life + (run.lifeBuys || 0);
  const monOpen = i => i !== 2 || meta.best >= 5;
  let asc = 0, foe = null;
  function newRun() { run = { wave: 1 }; phase = 'pick'; asc = Math.min(asc, meta.asc); render(); }
  const newUnit = (i, organs) => { const mo = MONS[i]; return { mon: i, life: mo.life, organs: Array.from({ length: mo.slots }, (x, k) => organs[k] ? spec(mk(organs[k])) : null) }; };
  function offers() {                 // 下一波能打的队伍：精英波只有一队，其余二选一
    const w = run.wave;
    if (isElite(w)) { run.offer = [run.elite]; return; }
    const a = genTeam(w, Math.random, run.asc); let b = genTeam(w, Math.random, run.asc);
    for (let i = 0; i < 6 && b.drop === a.drop; i++) b = genTeam(w, Math.random, run.asc);
    run.offer = [a, b];
  }
  const nextElite = () => { let w = run.wave; while (!isElite(w)) w++; return w; };
  function pickMon(i) {
    if (phase === 'recruit') { run.units.push(newUnit(i, ROUTES[MONS[i].route].organs.slice(0, 1))); note = MONS[i].n + '加入队伍末位。'; toTend(); return; }
    run = { wave: 1, asc, gold: 0, kills: 0, units: [newUnit(i, ROUTES[MONS[i].route].organs)], plays: START.plays, fuse: false, deck: ROUTES[MONS[i].route].deck.slice(), bag: [], seals: [], shop: null, cutCost: COST.cut, log: [] };
    run.elite = genTeam(5, Math.random, run.asc); offers(); phase = 'tend'; note = ''; shopSel = null; saveRun(); render();
  }
  const innTxt = add => add && add.length ? add.map(a => '「' + ADD[a].n + '」' + ADD[a].txt).join('；') : '';
  function fight() {
    const f = foe;
    st = newGame((Math.random() * 1e9) | 0, [{ units: run.units.map(x => ({ name: MONS[x.mon].n, life: x.life, organs: x.organs, innate: MONS[x.mon].add })), deck: run.deck, plays: run.plays, fuse: run.fuse }, f]);
    phase = 'fight'; sel = -1; pv = null; view = null; hl = []; info = '';
    log = ['第 ' + run.wave + ' 波，敌方为' + f.name + '。选择牌，再选择目标。']; startTurn(st, newCtx(false), 0); render();
  }
  const solo = () => run.units.length < 2 ? CAT.filter(c => c.out === 'hand').map(c => c.name) : [], sealPool = () => SEALS.filter(x => run.units.length > 1 || x !== 'feed');
  const anyCard = skip => { for (;;) { const c = pick(PRIZE_CARD); if (!(skip || []).includes(c)) return c; } };
  function rollDrop() {                 // 器官三选一、牌三选一，各选一件；精英另掉刻印三选一
    const w = run.wave, os = [], cs = [], ss = [];
    const mr = mainRoute(run), inR = c => routeOf(c) === mr;      // 第一件主路线，第二件按这队冒险者，第三件随机
    while (os.length < 3) os.push(rollCat(Math.random, os.length === 0 ? inR : os.length === 1 ? (foe.drop !== 'seal' ? foe.drop : inR) : null, w, meta.best, solo().concat(os.map(c => c.name))));
    cs.push(routeCard(Math.random, mr, cs, false, true) || anyCard(cs)); cs.push(routeCard(Math.random, mr, cs, true, true) || anyCard(cs)); cs.push(anyCard(cs));
    if (foe.elite) { const pool = sealPool(); while (ss.length < Math.min(3, pool.length)) { const x = pick(pool); if (!ss.includes(x)) ss.push(x); } }
    run.drop = { organ: os, card: cs, seal: ss, pick: {} };
  }
  function stockShop() {
    const w = run.wave, os = [], mr = mainRoute(run); while (os.length < 4) { const c = rollCat(Math.random, os.length < 2 ? x => routeOf(x) === mr : null, w, meta.best, solo().concat(os.map(x => x.c.name))); os.push({ c, cost: make(c.base, c.out).cost + c.rar }); }
    os[0].cost = Math.max(1, Math.ceil(os[0].cost / 2)); os[0].sale = true;
    const cs = new Set([routeCard(Math.random, mr, []), routeCard(Math.random, mr, [], true)].filter(Boolean)); while (cs.size < 3) cs.add(pick(PRIZE_CARD));
    run.shop = { organs: os, cards: [...cs], seal: pick(SEALS) };
  }
  const saveRun = () => { try { localStorage.setItem('ml-run2', JSON.stringify(run)); } catch (e) {} }, dropRun = () => { try { localStorage.removeItem('ml-run2'); } catch (e) {} };
  function toTend() { phase = 'tend'; shopSel = null; offers(); saveRun(); render(); }
  function afterDrop() {
    const w = run.wave; run.wave++; run.shop = null; if (w % 3 === 0 || isElite(run.wave)) stockShop();
    if (isElite(w)) run.elite = genTeam(nextElite(), Math.random, run.asc);
    note = w === 15 ? '击退勇者小队，通关。进入无尽模式，冒险者逐波增强。' : '';
    if ((w === 5 || w === 10) && run.units.length < 3 && MONS.some((m, i) => monOpen(i) && !run.units.some(x => x.mon === i))) { phase = 'recruit'; render(); return; }
    toTend();
  }
  function won() {
    restore(st, 0);
    run.units.forEach((x, u) => { const now = st.sides[0].mons[u].organs.filter(o => !o || !o.innate); x.organs = x.organs.map((old, i) => now[i] && !now[i].temp ? spec(now[i]) : old); });
    run.gold += foe.gold; run.kills += foe.units.length; run.log.push(foe.name);
    if (run.wave === 15) { meta.clears++; meta.asc = Math.max(meta.asc, run.asc + 1); }
    run.best0 = run.best0 === undefined ? meta.best : run.best0; meta.best = Math.max(meta.best, run.wave); saveMeta();
    rollDrop(); phase = 'drop'; render();
  }
  function lost() { if (run.best0 === undefined) run.best0 = meta.best; dropRun(); phase = 'over'; render(); }
  function takeDrop(g, i) { const k = run.drop.pick; k[g] = k[g] === i ? undefined : i; render(); }
  function doneDrop() {
    const d = run.drop, k = d.pick;
    if (k.organ !== undefined) run.bag.push(catSpec(d.organ[k.organ]));
    if (k.card !== undefined) run.deck.push(d.card[k.card]);
    if (k.seal !== undefined) run.seals.push(d.seal[k.seal]);
    afterDrop();
  }
  const dropGroup = (g, title) => { const d = run.drop; if (!d[g].length) return ''; return '<div class="panel"><h4>' + title + '</h4></div>' + d[g].map((x, i) => { const t = dropTxt(g === 'organ' ? { t: g, c: x } : { t: g, id: x }); return '<button class="opt' + (d.pick[g] === i ? ' sel' : '') + '" data-a="take" data-g="' + g + '" data-i="' + i + '"><b>' + t[0] + '</b><span>' + t[1] + '</span></button>'; }).join(''); };
  const dropTxt = d => d.t === 'organ' ? ['器官　' + d.c.name + '（' + RAR[d.c.rar] + '）', mk(catSpec(d.c)).txt + '存入仓库。'] : d.t === 'seal' ? ['刻印　' + ADD[d.id].n, ADD[d.id].txt + '。安装于器官。'] : d.t === 'card' ? ['牌　' + cardName(d.id), CARDS[d.id].txt + '。加入牌堆。'] : ['魔素 +' + d.n, ''];
  const pips = (b, ks) => ks.filter(t => b[t]).map(t => '<span class="pip ' + t + '">' + T[t] + b[t] + '</span>').join('');
  function monHtml(s, u, m, tgs, name, picked, inn, tag) {
    const cls = oi => (has(tgs, u, oi) ? ' tg' : '') + (hl.includes(key(s, u, oi)) ? ' hl' : '') + (picked === oi ? ' hl' : '');
    const at = oi => 'data-s="' + s + '" data-u="' + u + '" data-oi="' + oi + '"';
    const orgs = m.organs.map((o, oi) => {
      if (o && o.innate) return '';
      if (!o) return '<div class="org none' + cls(oi) + '" ' + at(oi) + '>空位</div>';
      return '<div class="org' + cls(oi) + (o.off ? ' off' : '') + '" ' + at(oi) + '><b>' + o.n + '</b>' +
        (phase === 'fight' && o.off ? '<i>停用中</i>' : '') + (phase === 'fight' && frozen(o) ? '<i>冻结</i>' : '') + (phase === 'fight' && BASE[o.base].mark ? '<i>' + BASE[o.base].mark + '</i>' : '') +
        (phase === 'fight' && o.cap ? '<i>' + sum(o.bag) + '/' + o.cap + '</i><div class="pips">' + pips(o.bag, ALL) + '</div>' : '<i>' + o.txt + '</i>' + (phase === 'fight' && o.bag && sum(o.bag) ? '<div class="pips">' + pips(o.bag, ALL) + '</div>' : '')) + '</div>';
    }).join('');
    const wall = (pips(m.wall, ['armor', 'grease', 'film', 'thorn', 'ice']) + (m.wall.held && sum(m.wall.held) ? '<span>拦下</span>' + pips(m.wall.held, ALL) : '')) || '<span>无</span>';
    const mines = (m.body.mines || []).map(x => '<span class="pip mine">囊泡 ' + fmt(x.load) + '，' + x.t + ' 回合</span>').join('');
    return '<div class="mon' + (m.alive === false ? ' dead' : '') + '"><div class="wall"><b>' + name + '</b>' + (tag ? '<em class="pos">' + tag + '</em>' : '') + (m.alive === false ? '<span>已倒下</span>' : '<span>外壳：</span>' + wall) + '</div>' + (inn ? '<div class="wall">固有' + inn + '</div>' : '') +
      (m.alive === false ? '' : '<div class="bodybox' + cls(-1) + '" ' + at(-1) + '><span class="lab">身体</span><span class="pip life">' + T.life + m.body.life + '</span>' + pips(m.body, ALL) + mines + '</div><div class="orgs">' + orgs + '</div>') + '</div>';
  }
  function rulesHtml() {
    const g = t => '<span class="pip ' + t + '">' + T[t] + '</span>', row = (a, b) => '<tr><td>' + a + '</td><td>' + b + '</td></tr>', tb = rows => '<table class="rx">' + rows.join('') + '</table>';
    let h = '<div class="panel"><h4>玩法</h4><p>每回合抽 ' + HAND + ' 张牌，可打出数张。牌的目标只能是我方魔物。</p><p>选择一张牌，再选择目标，预览结果后确认。</p><p>器官每回合生成标签，存满时<b>释放</b>。</p><p>敌方全员倒下则胜利，我方全员倒下则本局结束。</p>';
    h += '<h4>共同规则</h4><p>器官只<b>释放</b>自己生成的那种标签，其他标签留在器官内。储囊和菌囊释放全部标签。</p>';
    h += '<h4>跨路线反应</h4><p>不同路线的标签在同一个容器内相遇时反应，双方都适用。</p>' + tb([
      row('引燃', g('ember') + ' + ' + g('hit') + '　每对转化为 2 层' + g('fire') + '，余烬保留，每次结算只反应一轮'),
      row('焚菌', g('fire') + ' + ' + g('spore') + '　每对转化为 2 层' + g('ember')),
      row('滋长', g('water') + ' + ' + g('spore') + '　每对转化为 3 层' + g('spore')),
      row('碎冰', g('hit') + '击中外壳的' + g('ice') + '，每消耗 1 层冰，打击 +' + SHATTER),
      row('扩散', '身体内有' + g('spore') + '时受到' + g('hit') + '，一名队友获得等量孢子，最多为孢子层数'),
      row('余电', '每次放电对敌方前排施加 ' + JOLT + ' 层余电，不留存。每层：使 1 层' + g('oil') + '生成 1 层' + g('fire') + '；使 1 层' + g('spore') + '翻倍；有' + g('water') + g('frost') + g('ice') + '时造成 2 层' + g('hit'))]);
    h += '<h4>物理</h4>' + tb([
      row(g('hit'), '进入身体，每层失去 1 ' + g('life')),
      row(g('armor'), '在外壳上抵消' + g('hit') + g('fire') + g('boom') + '，每层抵消 1 层')]);
    h += '<h4>燃烧</h4>' + tb([
      row(g('fire'), '进入身体，每层失去 1 ' + g('life')),
      row(g('fire') + ' + ' + g('oil'), '每对转化为 2 层' + g('boom')),
      row(g('boom'), '身体内每层失去 1 ' + g('life') + '；器官内<b>击破</b>该器官'),
      row('蔓延', '一处发生爆炸后，相邻容器内有' + g('oil') + '的各获得 1 层' + g('fire') + '。器官与所在身体相邻，身体与前后队友的身体相邻'),
      row(g('ember'), '身体内回合结束时每层失去 1 ' + g('life') + '，随后层数减半。遇' + g('oil') + '每对转化为 2 层' + g('boom') + '，余烬保留，每次结算只反应一轮'),
      row(g('grease'), '外壳上的油脂。抵消' + g('hit') + '并向敌方前排施加等量' + g('oil') + '；遇' + g('fire') + '每对转化为 2 层' + g('boom'))]);
    h += '<h4>冻结</h4>' + tb([
      row(g('frost'), '所在器官每回合少生成 1 层（不按层数叠加）。器官内生成' + g('ice') + '时，每层失去 1 ' + g('life')),
      row(g('water'), '单独无效果'),
      row(g('frost') + ' + ' + g('water'), '每对转化为 1 层' + g('ice')),
      row(g('ice') + ' 器官内', '<b>冻结</b>：不生成，不释放，器官内不反应'),
      row(g('ice') + ' 外壳上', '外壳无效，受到的标签直接进入身体'),
      row(g('ice') + ' + ' + g('fire'), '器官内每对转化为 1 层' + g('water')),
      row('进入身体', g('frost') + g('water') + '移入层数最多的器官。器官都为空时留在身体内，生成的' + g('ice') + '移到外壳'),
      row('回合结束', g('frost') + g('water') + '各减少 1 层，' + g('ice') + '减少一半。器官自己生成的不减少')]);
    h += '<h4>传导</h4>' + tb([
      row(g('pos'), '回合结束时移入右侧器官，最右侧时移入前一名队友'),
      row(g('neg'), '回合结束时移入左侧器官，最左侧时移入后一名队友'),
      row(g('pos') + ' + ' + g('neg'), '<b>放电</b>：所在器官立即释放一半存量（向上取整），存量不减少，相遇的正电和负电消耗。空器官内不放电，电荷继续移动')]);
    h += '<h4>增殖</h4>' + tb([
      row(g('spore'), '身体内回合结束时每 2 层失去 1 ' + g('life') + '，随后减少一半（向上取整）'),
      row(g('food'), '身体内回合结束时每层回复 1 ' + g('life')),
      row(g('spore') + ' + ' + g('food'), '身体内每 1 层孢子和 1 层养分长出 1 个<b>菌囊</b>，最多 ' + CYST_MAX + ' 个'),
      row('寄生', '敌方释放来的' + g('food') + '长成的菌囊，或移植来的菌囊，寄生在宿主身上：每回合使宿主失去 2 ' + g('life') + '，存满时释放给宿主的后一名队友，没有队友时移入宿主身体')]);
    h += '<h4>甲壳</h4>' + tb([
      row(g('film'), '外壳上每层<b>拦下</b> 1 层受到的任意标签，拦下的标签留在外壳上'),
      row(g('thorn'), '回合开始时每层将 1 层拦下的标签反弹给敌方前排。没有拦下的标签时，受到' + g('hit') + '则反击等量打击，最多为棘刺层数，棘刺不消耗')]);
    h += '<h4>术语</h4><p><b>释放</b>　将器官内自己生成的标签施加给敌方前排。存满时自动释放，每回合 1 次。</p><p><b>击破</b>　器官内的全部标签移入身体，该器官下回合停用。身体内产生爆炸时，击破层数最多的器官。</p><p><b>菌囊</b>　临时器官，每回合 +1 孢子，存满 3 层时释放。战斗结束消失。</p><p><b>囊泡</b>　封存标签，留在身体内，到时破裂。</p><p><b>刻印</b>　为器官附加一项能力。每个器官 1 个，可卸下。器官停用或冻结时，刻印无效。</p><p><b>固有</b>　魔物自带的能力，效果与同名刻印相同，不会失效。</p><p><b>消耗</b>　打出后，本场战斗内移除。</p><p><b>穿透</b>　不经过外壳，也不触发“受到某标签时”的能力。</p>';
    h += '<h4>其他</h4><p>魔物倒下时，体内的标签移入后一名队友。</p><p>外壳上限：' + CAPS.armor + ' 护甲，' + CAPS.grease + ' 油甲，' + CAPS.film + ' 黏膜，' + CAPS.thorn + ' 棘刺。</p><p>久战力竭：第 ' + TIRED + ' 回合起，双方前排每回合失去生命，逐回合增加，我方先结算。</p><p>结算顺序：回合开始时器官从左到右生效，回合结束时结算余烬。</p><p>战斗胜利后，被敌方夺取的器官归还，调换过的器官回到原位。</p><p>只增加标签的牌在开局牌堆和商店获得，战斗后不掉落。</p>';
    return h + '<div class="bt"><button data-a="dex">' + (showDex ? '收起图鉴' : '图鉴') + '</button></div>' + (showDex ? dexHtml() : '') + '</div>';
  }
  function dexHtml() {
    const p = x => '<p>' + x + '</p>';
    let h = '<h4>器官</h4>';
    CAT.forEach(c => { h += p('<b>' + c.name + '</b>　' + mk(catSpec(c)).txt + (c.lock && meta.best < c.lock ? '<em>到达第 ' + c.lock + ' 波后解锁</em>' : '')); });
    h += '<h4>刻印</h4>' + SEALS.map(a => p('<b>' + ADD[a].n + '</b>　' + ADD[a].txt + (ADD[a].cap ? '。仅限有容量的器官' : ''))).join('');
    h += '<h4>牌</h4>' + Object.values(CARDS).map(c => p('<b>' + c.n + '</b>　' + c.txt)).join('');
    return h + p('手牌反应：回合结束时，手牌中每对火焰牌和油脂牌转化为 1 张爆炸牌。');
  }
  const posTag = (n, u) => n < 2 ? '' : u === 0 ? '前' : u === n - 1 ? '后' : '中';
  const unitLine = x => x.name + '：生命 ' + x.life + '，' + (x.organs.filter(Boolean).map(o => mk(o).n).join('、') || '无装备') + (x.innate && x.innate.length ? '。固有' + innTxt(x.innate) : '');
  function teamHtml(f, i) {
    let h = '<div class="panel">' + (i >= 0 ? '' : '<h4>第 ' + f.wave + ' 波精英（预告）</h4>') + f.units.map((x, k) => '<p>' + (f.units.length > 1 ? posTag(f.units.length, k) + '　' : '') + unitLine(x) + '</p>').join('') +
      '<p>' + (f.plays ? '每回合出 ' + f.plays + ' 张' : '不出牌') + '　掉落：' + (f.drop === 'seal' ? '器官' : KIND[f.drop]) + '、牌' + (f.elite ? '、刻印' : '') + '　魔素 ' + f.gold + '</p>';
    if (i >= 0) h += f.units.flatMap(x => x.organs).filter(Boolean).map(mk).filter((o, k, a) => a.findIndex(x => x.n === o.n) === k).map(o => '<p>　' + o.n + '：' + o.txt + '</p>').join('') + '<button class="opt main" data-a="start" data-i="' + i + '"><b>迎战</b></button>';
    return h + '</div>';
  }
  function shopHtml() {
    const btn = (a, attrs, title, sub, cost, on) => '<button class="opt' + (on ? ' sel' : '') + '" data-a="' + a + '" ' + attrs + (cost > run.gold ? ' disabled' : '') + '><b>' + title + (cost ? '　' + cost + ' 魔素' : '') + '</b><span>' + sub + '</span></button>';
    const S = shopSel || {}, placing = S.kind === 'buy' || S.kind === 'bag', sealing = S.kind === 'seal' || S.kind === 'buyseal';
    let h = '<div class="panel"><h4>培育室　魔素 ' + run.gold + '</h4>' + (note ? '<p><em>' + note + '</em></p>' : '') + (placing ? '<p><em>选择器官位安装。原有器官存入仓库</em></p>' : sealing ? '<p><em>选择器官安装刻印。原有刻印卸下</em></p>' : '') + '</div>';
    run.units.forEach((x, u) => {
      const m = { wall: { armor: 0, grease: 0, thorn: 0, film: 0, ice: 0, held: bag0() }, body: Object.assign(bag0(), { life: x.life, mines: [] }), organs: x.organs.map(mkOrgan) };
      const tg = placing ? x.organs.map((o, i) => [u, i]) : sealing ? x.organs.map((o, i) => o && sealOk(o, S.kind === 'seal' ? run.seals[S.i] : run.shop.seal) ? [u, i] : null).filter(Boolean) : [];
      h += monHtml(0, u, m, tg, MONS[x.mon].n, S.kind === 'own' && S.u === u ? S.oi : -9, innTxt(MONS[x.mon].add), posTag(run.units.length, u)) +
        '<div class="bt">' + (u > 0 ? '<button data-a="fwd" data-u="' + u + '">前移</button>' : '') + '<button data-a="life" data-u="' + u + '"' + (run.gold < lifeCost() ? ' disabled' : '') + '>生命 +' + COST.lifeN + '　' + lifeCost() + ' 魔素</button>' +
        (x.organs.length < COST.maxSlots ? '<button data-a="slot" data-u="' + u + '"' + (run.gold < COST.slot ? ' disabled' : '') + '>器官位 +1　' + COST.slot + ' 魔素</button>' : '') + '</div>';
    });
    if (S.kind === 'own') {
      const o = run.units[S.u].organs[S.oi], d = mk(o), base = canUp(o.base);
      h += '<div class="panel"><h4>' + d.n + '</h4>' + (!base.gen && !base.cap ? '' : (o.lv || 0) < COST.maxLv ? btn('up', '', '强化', (base.gen ? '生成 +1' : '') + (base.gen && base.cap ? '，' : '') + (base.cap ? '容量 +2' : ''), COST.up) : '<p>已强化到最高</p>') +
        (o.add && o.add.length ? btn('unseal', '', '卸下刻印', ADD[o.add[0]].n, 0) : '') + btn('rm', '', '卸下', '存入仓库', 0) + '</div>';
    }
    h += '<div class="panel"><h4>仓库</h4>' + (run.bag.length || run.seals.length ? '' : '<p>空</p>');
    run.bag.forEach((o, i) => h += btn('bi', 'data-i="' + i + '"', mk(o).n, mk(o).txt, 0, S.kind === 'bag' && S.i === i));
    run.seals.forEach((a, i) => h += btn('si', 'data-i="' + i + '"', '刻印　' + ADD[a].n, ADD[a].txt, 0, S.kind === 'seal' && S.i === i));
    if (S.kind === 'bag' && run.shop) { const v = Math.max(1, Math.floor(mk(run.bag[S.i]).cost / 2)); h += '<div class="bt"><button data-a="sell">卖出　+' + v + ' 魔素</button></div>'; }
    h += '<h4>队伍</h4>' + (run.plays < COST.maxPlays ? btn('plays', '', '每回合出牌 +1', '现在 ' + run.plays + ' 张', COST.plays) : '') +
      (run.fuse ? '<p>已习得手牌反应</p>' : btn('fuse', '', '手牌反应', '回合结束时，手牌中每对火焰牌和油脂牌转化为 1 张爆炸牌，保留至下回合', COST.fuse));
    const c = {}; run.deck.forEach(x => c[x] = (c[x] || 0) + 1);
    h += '<h4>牌堆　' + run.deck.length + ' 张</h4><p>' + Object.keys(c).map(x => cardName(x) + ' ×' + c[x]).join('　') + '</p></div>';
    if (run.shop) {
      h += '<div class="panel"><h4>商店</h4>';
      run.shop.organs.forEach((o, i) => h += btn('bo', 'data-i="' + i + '"', o.c.name + '（' + RAR[o.c.rar] + '）' + (o.sale ? '　半价' : ''), mk(catSpec(o.c)).txt, o.cost, S.kind === 'buy' && S.i === i));
      if (run.shop.seal) h += btn('bs', '', '刻印　' + ADD[run.shop.seal].n, ADD[run.shop.seal].txt, sealCost(run.shop.seal), S.kind === 'buyseal');
      run.shop.cards.forEach((id, i) => h += btn('bc', 'data-i="' + i + '"', '牌　' + cardName(id), CARDS[id].txt, CARD_COST[id]));
      h += '<p>移除一张牌 ' + run.cutCost + ' 魔素，每次价格 +1。牌堆至少 ' + COST.minDeck + ' 张</p><div class="bt" style="flex-wrap:wrap">' + Object.keys(c).map(x => '<button data-a="dc" data-c="' + x + '"' + (run.gold < run.cutCost || run.deck.length <= COST.minDeck ? ' disabled' : '') + ' style="flex:0 0 auto">移除 ' + cardName(x) + '</button>').join('') + '</div>' +
        btn('reroll', '', '刷新货架', '刷新全部商品', COST.reroll) + '</div>';
    } else h += '<div class="panel"><p>商店每 3 波开放一次，精英战前额外开放一次。</p></div>';
    h += '<div class="panel"><h4>第 ' + run.wave + ' 波' + (run.offer.length > 1 ? '　二选一' : run.wave === 15 ? '　勇者小队' : '　精英队') + '</h4></div>' + run.offer.map(teamHtml).join('');
    if (run.offer[0] !== run.elite) h += teamHtml(run.elite, -1);
    return h;
  }
  const monBtn = (mo, i) => '<button class="opt" data-a="mon" data-i="' + i + '"><b>' + mo.n + '</b><span>' + ROUTES[mo.route].n + '路线。生命 ' + mo.life + '，器官位 ' + mo.slots + '。固有' + innTxt(mo.add) + '</span></button>';
  function render() {
    const fightOn = phase === 'fight';
    let h = '<div class="top"><b>' + (phase === 'pick' ? '魔物培育' : '第 ' + run.wave + ' 波' + (run.asc ? '　难度 ' + run.asc : '')) + '</b><span class="grow">' + (fightOn ? '第 ' + st.turn + ' 回合，还能出 ' + (st.sides[0].maxPlays - st.sides[0].plays) + ' 张' : '') + '</span><button data-a="rules">规则</button><button data-a="new">重开</button>' +
      (fightOn ? '<button class="main" data-a="end"' + (busy || st.over ? ' disabled' : '') + '>结束回合</button>' : '') + '</div>';
    if (showRules) h += rulesHtml();
    if (phase === 'pick') h += '<div class="panel"><h4>选择魔物</h4><p>最高纪录：第 ' + meta.best + ' 波' + (meta.clears ? '，通关 ' + meta.clears + ' 次' : '') + '</p>' +
      (meta.asc ? '<div class="bt">' + Array.from({ length: meta.asc + 1 }, (x, i) => '<button data-a="asc" data-i="' + i + '"' + (i === asc ? ' class="main"' : '') + '>难度 ' + i + '</button>').join('') + '</div><p>每级难度，冒险者生命 +15%</p>' : '') + '</div>' +
      MONS.map((mo, i) => monOpen(i) ? monBtn(mo, i) : '<button class="opt" disabled><b>' + mo.n + '</b><span>到达第 5 波后解锁</span></button>').join('');
    else if (phase === 'recruit') h += '<div class="panel"><h4>招募魔物</h4><p>自带一个本路线的器官，加入队伍末位。</p></div>' + MONS.map((mo, i) => run.units.some(x => x.mon === i) || !monOpen(i) ? '' : monBtn(mo, i)).join('');
    else if (phase === 'tend') h += shopHtml();
    else if (phase === 'drop') h += '<div class="panel"><h4>击退' + foe.name + '　魔素 +' + foe.gold + '</h4><p>器官和牌各选择一件' + (run.drop.seal.length ? '，精英掉落刻印' : '') + '。</p></div>' + dropGroup('organ', '器官') + dropGroup('card', '牌') + dropGroup('seal', '刻印') +
      '<button class="opt" data-a="dropok"><b>继续</b><span>未选择的一类不获得</span></button>' +
      '<button class="opt" data-a="redrop"' + (run.gold < COST.reroll + 1 ? ' disabled' : '') + '><b>刷新　' + (COST.reroll + 1) + ' 魔素</b><span></span></button>';
    else if (phase === 'over') {
      const un = []; if (run.best0 < 5 && meta.best >= 5) un.push('炉魔'); if (run.best0 < 10 && meta.best >= 10) un.push('火炮、火雾、炭雾、油炮、油雾、雾囊');
      h += '<div class="end">全员倒下</div><div class="panel"><h4>结算</h4><p>止步第 ' + run.wave + ' 波，击退 ' + run.kills + ' 人' + (run.wave > 15 ? '，已通关' : '') + '</p><p>最高纪录：第 ' + meta.best + ' 波</p>' + (un.length ? '<p><em>解锁：' + un.join('、') + '</em></p>' : '') +
        '<h4>最终阵容</h4>' + run.units.map(x => '<p>' + MONS[x.mon].n + '（生命 ' + x.life + '）：' + (x.organs.filter(Boolean).map(o => mk(o).n).join('、') || '无') + '</p>').join('') +
        '<p>牌堆：' + Object.entries(run.deck.reduce((c, x) => (c[cardName(x)] = (c[cardName(x)] || 0) + 1, c), {})).map(e => e[0] + ' ×' + e[1]).join('　') + '</p>' +
        '<p>敌方：' + foe.name + '</p></div><button class="opt main" data-a="new"><b>再来一局</b></button>';
    }
    else {
      const mons = view || st.sides.map(s => s.mons), f = foe;
      const card = (!busy && !pv && sel >= 0) ? st.sides[0].hand[sel] : null, tgs = card ? targets(st, 0, card) : [];
      const eh = st.sides[1].hand, ef = mons[1].findIndex(m => m.alive), aim = tgs.some(t => t[1] === -2), tag = (a, u) => posTag(a.length, u);
      for (let u = mons[1].length - 1; u >= 0; u--) h += monHtml(1, u, mons[1][u], aim && u === ef ? [[u, -1]] : [], mons[1][u].name, -9, innTxt(f.units[u].innate), tag(mons[1], u));
      h += '<div class="ehand">' + (eh.length ? '敌方手牌（每回合出 ' + st.sides[1].maxPlays + ' 张）：' + eh.map(c => '<span>' + cardName(c, 1) + '</span>').join('') : '敌方不出牌') + '</div>' +
        '<div class="field">↑ 敌方　　我方 ↓' + (st.sides[0].flow ? '　' + cardName('flow') + '生效中' : '') + '</div>';
      mons[0].forEach((m, u) => h += monHtml(0, u, m, tgs.filter(t => t[1] > -2), m.name, -9, innTxt(MONS[run.units[u].mon].add), tag(mons[0], u)));
      if (st.over && !busy) h += st.over === 'win' ? '<button class="opt main" data-a="next"><b>胜利，获得 ' + f.gold + ' 魔素</b></button>' : '<button class="opt main" data-a="lost"><b>全员倒下，查看结算</b></button>';
    }
    $('app').innerHTML = h;
    $('pvbox').innerHTML = pv ? '<div id="pv">' + pv.lines.join('<br>') + '<div class="bt"><button data-a="no">取消</button><button class="main" data-a="ok">确认</button></div></div>' : '';
    $('log').innerHTML = !fightOn ? '' : (info ? ['<div class="cur">' + info + '</div>'] : log.slice(-40).map((t, i, a) => '<div' + (i === a.length - 1 ? ' class="cur"' : '') + '>' + t + '</div>')).join('');
    $('log').scrollTop = 1e6;
    $('hand').innerHTML = !fightOn ? '' : st.sides[0].hand.map((c, i) => '<button class="card' + (i === sel ? ' sel' : '') + '" data-h="' + i + '"' + (busy || st.over || st.sides[0].plays >= st.sides[0].maxPlays ? ' disabled' : '') + '><b>' + cardName(c) + '</b><span>' + CARDS[c].txt + '</span></button>').join('');
    $('dock').style.display = fightOn ? '' : 'none';
    $('app').style.paddingBottom = fightOn ? '' : '30px';
  }
  function playback(steps) {
    busy = true; let i = 0;
    (function next() {
      if (i >= steps.length) { busy = false; view = null; hl = []; render(); return; }
      const sp = steps[i++]; view = JSON.parse(sp.snap); hl = sp.hl; log.push(sp.t); render();
      setTimeout(next, window.__fast ? 0 : 500);
    })();
  }
  function preview(u, oi) {
    const c = clone(st), ctx = newCtx(true); play(c, ctx, 0, sel, u, oi);
    const lines = ctx.steps.slice(0, 9).map(s => s.t); if (ctx.steps.length > 9) lines.push('……');
    const diff = [];
    [0, 1].forEach(s => st.sides[s].mons.forEach((m, k) => { const n = c.sides[s].mons[k]; if (n.body.life !== m.body.life || n.alive !== m.alive) diff.push(SIDE[s] + m.name + '生命 ' + m.body.life + ' → ' + n.body.life + (n.alive ? '' : '，倒下')); }));
    lines.push('<b>' + (diff.length ? diff.join('；') : '生命无变化') + '</b>');
    pv = { u, oi, lines };
  }
  function shopAct(k, d) {
    const pay = n => { if (run.gold < n) return false; run.gold -= n; return true; };
    const S = shopSel || {}, tog = (kind, i) => { shopSel = S.kind === kind && S.i === i ? null : { kind, i }; };
    note = '';
    if (k === 'bo') tog('buy', +d.i);
    else if (k === 'bs') tog('buyseal', 0);
    else if (k === 'bi') tog('bag', +d.i);
    else if (k === 'si') tog('seal', +d.i);
    else if (k === 'up') { const o = run.units[S.u].organs[S.oi]; if ((o.lv || 0) < COST.maxLv && pay(COST.up)) o.lv = (o.lv || 0) + 1; }
    else if (k === 'rm') { const a = run.units[S.u].organs; run.bag.push(a[S.oi]); a[S.oi] = null; shopSel = null; }
    else if (k === 'unseal') { const o = run.units[S.u].organs[S.oi]; run.seals.push(o.add[0]); o.add = []; }
    else if (k === 'sell') { const o = run.bag.splice(S.i, 1)[0]; run.gold += Math.max(1, Math.floor(mk(o).cost / 2)); if (o.add && o.add.length) run.seals.push(o.add[0]); shopSel = null; }
    else if (k === 'reroll') { if (pay(COST.reroll)) { shopSel = null; stockShop(); } }
    else if (k === 'fwd') { const u = +d.u; [run.units[u - 1], run.units[u]] = [run.units[u], run.units[u - 1]]; shopSel = null; }
    else if (k === 'fuse') { if (!run.fuse && pay(COST.fuse)) run.fuse = true; }
    else if (k === 'life') { if (pay(lifeCost())) { run.units[+d.u].life += COST.lifeN; run.lifeBuys = (run.lifeBuys || 0) + 1; } }
    else if (k === 'slot') { const a = run.units[+d.u].organs; if (a.length < COST.maxSlots && pay(COST.slot)) a.push(null); }
    else if (k === 'plays') { if (run.plays < COST.maxPlays && pay(COST.plays)) run.plays++; }
    else if (k === 'bc') { const i = +d.i; if (pay(CARD_COST[run.shop.cards[i]])) { run.deck.push(run.shop.cards[i]); run.shop.cards.splice(i, 1); } }
    else if (k === 'dc') { const i = run.deck.indexOf(d.c); if (i >= 0 && run.deck.length > COST.minDeck && pay(run.cutCost)) { run.deck.splice(i, 1); run.cutCost++; } }
    else if (k === 'start') { if (run.units.some(x => !x.organs.some(Boolean))) { note = '每只魔物至少保留 1 个器官'; window.scrollTo(0, 0); } else { foe = run.offer[+d.i]; fight(); return; } }
    if (phase === 'tend') saveRun(); render();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'), hbtn = e.target.closest('[data-h]'), cell = e.target.closest('[data-oi]');
    if (a) {
      const k = a.dataset.a;
      if (k === 'rules') { showRules = !showRules; render(); }
      else if (k === 'dex') { showDex = !showDex; render(); }
      else if (k === 'new') { if (!busy) { dropRun(); newRun(); } }
      else if (k === 'mon') pickMon(+a.dataset.i);
      else if (k === 'asc') { asc = +a.dataset.i; render(); }
      else if (phase === 'tend') shopAct(k, a.dataset);
      else if (k === 'take') takeDrop(a.dataset.g, +a.dataset.i);
      else if (k === 'dropok') doneDrop();
      else if (k === 'redrop') { if (run.gold >= COST.reroll + 1) { run.gold -= COST.reroll + 1; rollDrop(); render(); } }
      else if (k === 'lost' && !busy) lost();
      else if (k === 'next' && !busy) won();
      else if (k === 'no') { pv = null; render(); }
      else if (k === 'ok' && pv && !busy) { const ctx = newCtx(true), p = pv, hi = sel; pv = null; sel = -1; info = ''; play(st, ctx, 0, hi, p.u, p.oi); playback(ctx.steps); }
      else if (k === 'end' && !busy && !st.over) {
        pv = null; sel = -1; info = ''; const ctx = newCtx(true), fresh = () => { ctx.fired = new Set(); ctx.spilt = new Set(); ctx.n = 0; };
        endTurn(st, ctx, 0); fresh(); aiTurn(st, ctx, 1, foe.ai); if (!st.over) { st.turn++; fresh(); startTurn(st, ctx, 0); }
        playback(ctx.steps);
      }
      return;
    }
    if (phase === 'tend') {
      if (!cell || +cell.dataset.oi < 0) return; const oi = +cell.dataset.oi, u = +cell.dataset.u, arr = run.units[u].organs, S = shopSel || {}; note = '';
      const old = arr[oi], setSeal = a => { if (old.add && old.add.length) run.seals.push(old.add[0]); old.add = [a]; };
      if (S.kind === 'buy') {
        const o = run.shop.organs[S.i];
        if (run.gold >= o.cost) { run.gold -= o.cost; arr[oi] = catSpec(o.c); run.shop.organs.splice(S.i, 1); if (old) run.bag.push(old); }
        shopSel = null;
      } else if (S.kind === 'bag') { arr[oi] = run.bag.splice(S.i, 1)[0]; if (old) run.bag.push(old); shopSel = null; }
      else if (S.kind === 'seal') { if (old && sealOk(old, run.seals[S.i])) { const a = run.seals.splice(S.i, 1)[0]; setSeal(a); shopSel = null; } else note = '该刻印仅限有容量的器官'; }
      else if (S.kind === 'buyseal') { const a = run.shop.seal; if (old && sealOk(old, a) && run.gold >= sealCost(a)) { run.gold -= sealCost(a); setSeal(a); run.shop.seal = null; shopSel = null; } }
      else shopSel = arr[oi] ? (S.kind === 'own' && S.oi === oi && S.u === u ? null : { kind: 'own', u, oi }) : null;
      render(); return;
    }
    if (phase !== 'fight' || busy || st.over) return;
    if (hbtn) { const i = +hbtn.dataset.h; sel = sel === i ? -1 : i; pv = null; info = ''; render(); return; }
    if (!cell || pv) return;
    const s = +cell.dataset.s, u = +cell.dataset.u, oi = +cell.dataset.oi, tg = sel >= 0 ? targets(st, 0, st.sides[0].hand[sel]) : [];
    if (s === 0 && has(tg, u, oi)) { info = ''; preview(u, oi); render(); return; }
    if (s === 1 && oi === -1 && tg.some(t => t[1] === -2) && u === front(st, 1)) { info = ''; preview(0, -2); render(); return; }
    if (oi >= 0) { const o = st.sides[s].mons[u].organs[oi]; info = o ? o.n + '：' + o.txt : '空位。可在培育室安装器官。'; render(); }
    else { info = '身体：穿透外壳的标签进入此处。'; render(); }
  });
  window.__lab = { get st() { return st; }, get busy() { return busy; }, get phase() { return phase; }, get run() { return run; }, get foe() { return foe; }, get meta() { return meta; } };
  newRun();
  try { const r = JSON.parse(localStorage.getItem('ml-run2') || 'null'); if (r && r.units && r.offer) { const ok = c => CARDS[c]; r.deck = r.deck.filter(ok); if (r.shop) r.shop.cards = r.shop.cards.filter(ok); run = r; phase = 'tend'; note = '已恢复上次的进度。'; render(); } } catch (e) {}
})();
