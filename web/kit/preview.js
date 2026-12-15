  // ---------- 部件预览页（地址后加 ?kit）和对照检查 ----------
  // 每个部件和它的几种样子摆在一页上，用当前存档里的真东西。改部件先在这里看。

  // 拿当前存档里每一类、每档稀有度各一件做样本
  function kitSamples() {
    const st = S(), pick = (kind, list) => {
      const seen = new Map();
      for (const o of list) { const r = rarOf(kind, o); if (!seen.has(r)) seen.set(r, o); }
      return [...seen.values()].sort((a, b) => rarOf(kind, a) - rarOf(kind, b));
    };
    return { item: pick("item", st.items), mob: pick("mob", st.mobs), boss: st.bosses.slice(0, 3), glyph: glyphs().slice(0, 4) };
  }
  const CELL_OPTS = [{}, { sel: true }, { dim: true }, { mark: "up" }, { mark: "down" }, { mark: "new" }, { mark: "use" }, { tag: "B2" }, { sock: true }, { count: 3 }, { nodrag: true }];

  function KitPreview() {
    const sm = kitSamples(), [tab, setTab] = useState("store"), [tier, setTier] = useState(1), [tog, setTog] = useState(false);
    const box = (title, body) => html`<${Section} cls="milestones kit-sec" title=${title}>${body}</${Section}>`;
    return html`<div class="kit-page">
      <h2>部件预览（web/kit）</h2>
      ${box("Cell：一件东西的格子", ["item", "mob", "boss"].map(k => html`<div class="dk-grid kit-row">${sm[k].map(o => html`<${Cell} kind=${k} o=${o} nodrag />`)}</div>`))}
      ${box("Cell 的样子：选中、压暗、↑↓、新、要用、层签、符文孔、叠放", html`<div class="dk-grid kit-row">${sm.item[0] ? CELL_OPTS.map(op => html`<${Cell} kind="item" o=${sm.item[sm.item.length - 1]} ...${op} />`) : null}</div>`)}
      ${box("GlyphCell：符文", html`<div class="dk-grid kit-row">${sm.glyph.map((gl, i) => html`<${GlyphCell} gl=${gl} sel=${i === 0} star=${i === 1} count=${i === 2 ? 2 : 1} />`)}</div>`)}
      ${box("Btn：按钮", html`<div class="row-btns kit-row"><${Btn}>一般</${Btn}><${Btn} tone="sm">小</${Btn}><${Btn} tone="gold">金色</${Btn}><${Btn} tone="sm gold">小金色</${Btn}><${Btn} tone="main gold">大按钮</${Btn}><${Btn} disabled>不能点</${Btn}></div>`)}
      ${box("Tabs：分页签", html`<${Tabs} items=${[{ id: "store", label: t("wk_tab_store") }, { id: "cube", label: t("wk_tab_cube"), dot: true }, { id: "scrap", label: t("wk_tab_scrap") }]} value=${tab} attr="data-kit-tab" onClick=${e => e.target.dataset.kitTab && setTab(e.target.dataset.kitTab)} />`)}
      ${box("Tier：档位、Toggle：开关", html`<div class="cb-tiers kit-row" onClick=${e => e.target.dataset.kitTier && setTier(+e.target.dataset.kitTier)}>${[0, 1, 2].map(r => html`<${Tier} on=${tier === r} ready=${r === 2} data-kit-tier=${r}>${LOC.rar[r]}</${Tier}>`)}</div><div class="kit-row"><${Toggle} on=${tog} onClick=${() => setTog(!tog)}>${t("wk_unl")}</${Toggle}></div>`)}
      ${box("Chip：稀有度牌", html`<div class="kit-row">${LOC.rar.map((n, r) => html`<${Chip} rar=${r}>${n}</${Chip}>`)}</div>`)}
      ${box("Meter、Milestone：进度、目标页一行", html`<${Milestone} icon="chest.3" text="没有进度的一行" /><${Milestone} icon="chest.3" text="有进度的一行" value=${3} max=${8} /><${Milestone} icon="icon.t.dig_b2" text="点了去别页" value=${8} max=${8} data-goto="region" />`)}
      ${box("Empty：空", html`<${Empty}>${t("dk_none")}</${Empty}>`)}
    </div>`;
  }
  function openKit() {
    ui.paused = true;
    const host = document.createElement("div"); host.id = "kit"; document.body.appendChild(host);
    mount(html`<${KitPreview} />`, host);
  }

  // 对照：部件画出来的和老的拼字符串函数画出来的，比 DOM（属性不论先后，style 按浏览器读出来的比）
  function sameDom(a, b) {
    if (a.nodeType !== b.nodeType) return "节点类型";
    // 文字按显示比：连续空白算一个，首尾空白不算（htm 会去掉模板里的换行缩进）
    const ws = x => x.replace(/\s+/g, " ").trim();
    if (a.nodeType === 3) return ws(a.data) === ws(b.data) ? "" : `文字 “${a.data}” ≠ “${b.data}”`;
    if (a.tagName !== b.tagName) return `标签 ${a.tagName} ≠ ${b.tagName}`;
    const names = el => [...el.attributes].map(x => x.name).filter(n => n !== "style").sort().join(",");
    if (names(a) !== names(b)) return `${a.tagName} 属性 ${names(a)} ≠ ${names(b)}`;
    for (const x of a.attributes) if (x.name !== "style" && x.value !== b.getAttribute(x.name)) return `${a.tagName} ${x.name}=“${x.value}” ≠ “${b.getAttribute(x.name)}”`;
    if ((a.style?.cssText || "") !== (b.style?.cssText || "")) return `${a.tagName} style ${a.style.cssText} ≠ ${b.style.cssText}`;
    const ca = [...a.childNodes].filter(n => n.nodeType !== 3 || n.data.trim()), cb = [...b.childNodes].filter(n => n.nodeType !== 3 || n.data.trim());
    if (ca.length !== cb.length) return `${a.tagName}.${a.className} 子节点 ${ca.length} ≠ ${cb.length}`;
    for (let i = 0; i < ca.length; i++) { const d = sameDom(ca[i], cb[i]); if (d) return d; }
    return "";
  }
  function kitCheck() {
    const sm = kitSamples(), bad = [];
    let n = 0;
    const cmp = (label, vnode, str) => {
      const a = document.createElement("div"), b = document.createElement("div");
      mount(vnode, a); b.innerHTML = str; a.normalize(); b.normalize(); n++;  // 相邻文字并成一段再比
      const d = sameDom(a, b); if (d) bad.push(label + "：" + d);
    };
    for (const [k, s] of [["chest.3", 32], ["icon.t.dig_b2", 18], ["chest.1", 48]]) cmp("Sprite " + k, html`<${Sprite} k=${k} size=${s} />`, sprite(k, s));
    for (const [v, m] of [[0, 0], [3, 8], [9, 8], [-1, 5]]) cmp(`Meter ${v}/${m}`, html`<${Meter} value=${v} max=${m} />`, meter(v, m));
    for (const k of ["item", "mob", "boss"]) for (const o of sm[k]) for (const op of CELL_OPTS.concat([{ slot: `${k}:0:0`, sel: false }, { slot: `${k}:0:1`, sel: true }])) {
      cmp(`Cell ${k} ${o.uid} ${JSON.stringify(op)}`, html`<${Cell} kind=${k} o=${o} ...${op} />`, cellHtml(k, o, op));
    }
    for (const gl of sm.glyph) for (const op of [{}, { sel: true }, { gi: 2 }, { star: true }, { count: 3 }]) cmp(`GlyphCell ${gl.uid} ${JSON.stringify(op)}`, html`<${GlyphCell} gl=${gl} ...${op} />`, glyphCell(gl, op));
    for (const [on, ready] of [[false, false], [true, false], [false, true], [true, true]]) cmp(`Tier ${on} ${ready}`, html`<${Tier} on=${on} ready=${ready} data-sr="1">x</${Tier}>`, tierBtn(on, 'data-sr="1"', "x", ready));
    for (const [v, m, go] of [[0, 0, ""], [3, 8, ""], [8, 8, 'data-goto="region"']]) {
      const at = go ? { "data-goto": "region" } : {};
      const progress = m ? `<strong>${nf(v)} / ${nf(m)}</strong>${meter(v, m)}` : "";
      cmp(`Milestone ${v}/${m} ${go}`, html`<${Milestone} icon="chest.3" text="行" value=${v} max=${m} ...${at} />`, `<div class="milestone${go ? " go" : ""}" ${go}>${sprite("chest.3", 32)}<span>行</span>${progress}</div>`);
    }
    // 左栏（#139 第 4 步）：每层、选中层主、选中第一个部下槽各比一次
    const keep = { fi: ui.activeFi, slotSel: ui.slotSel, pick: ui.pick };
    S().floors.forEach((_, fi) => {
      for (const sel of [null, { kind: "boss", fi, si: 0 }, { kind: "mob", fi, si: 0 }]) {
        ui.activeFi = fi; ui.slotSel = sel; ui.pick = null;
        const f = floorPrep();
        cmp(`FloorPane ${fi} ${sel ? sel.kind : "-"}`, html`<${FloorPane} fi=${f} />`, hereHtml("floor"));
      }
    });
    // 本层页（第 5 步）：每层；不选、选层主、选部下槽、挑了仓库里一件；仓库各分类；手机开着详情
    const keepH = { kind: ui.dkKind, detail: ui.dkDetail, better: ui.onlyBetter };
    const here = () => hereHtml(WIDE() ? "side" : null);
    S().floors.forEach((_, fi) => {
      for (const kind of ["mob", "item", "boss", "hunt"]) for (const sel of [null, { kind: "boss", fi, si: 0 }, { kind: "mob", fi, si: 0 }]) {
        ui.activeFi = fi; ui.slotSel = sel; ui.pick = null; ui.dkKind = kind; ui.dkDetail = false;
        cmp(`HerePage ${fi} ${kind} ${sel ? sel.kind : "-"}`, html`<${HerePage} />`, here());
      }
      ui.activeFi = fi; ui.slotSel = { kind: "mob", fi, si: 0 }; ui.dkKind = "mob";
      const sh = G.shelf(fi, "mob", 0, false), u = sh.list[0] && sh.list[0].uid;
      if (u) { ui.pick = { kind: "mob", uid: u }; ui.dkDetail = true; cmp(`HerePage ${fi} pick`, html`<${HerePage} />`, here()); ui.slotSel = null; cmp(`HerePage ${fi} pick only`, html`<${HerePage} />`, here()); }
    });
    Object.assign(ui, { dkKind: keepH.kind, dkDetail: keepH.detail, onlyBetter: keepH.better });
    Object.assign(ui, { activeFi: keep.fi, slotSel: keep.slotSel, pick: keep.pick });
    // 目标页（第 5 步）：每层当当前层各比一次
    S().floors.forEach((_, fi) => { ui.activeFi = fi; cmp(`GoalPage ${fi}`, html`<${GoalPage} />`, pageGoal()); });
    ui.activeFi = keep.fi;
    cmp("RegionPage", html`<${RegionPage} />`, pageRegion());
    // 连锁页：每层当前层各比一次（当前层有高亮）
    S().floors.forEach((_, fi) => { ui.activeFi = fi; cmp(`ChainPage ${fi}`, html`<${ChainPage} />`, pageChain()); });
    ui.activeFi = keep.fi;
    // 天赋页：默认选中的一个，再挑几个状态不同的节点各比一次
    const keepR = ui.runeSel;
    cmp("RunePage", html`<${RunePage} />`, pageRune());
    for (const r of (DATA.runes || []).filter(r => G.runeOpen(r.id)).filter((_, i) => i % 7 === 0)) { ui.runeSel = r.id; cmp(`RunePage ${r.id}`, html`<${RunePage} />`, pageRune()); }
    ui.runeSel = keepR;
    // 合成页：仓库各分类、选中第一格；合成各种类各档；分解各档；看一眼的小卡
    const keepB = { tab: ui.wkTab, kind: ui.bagKind, sel: ui.sel, peek: ui.peek, ck: cubeKind, cr: cubeRar, sr: scrapRar };
    ui.wkTab = "store";
    for (const k of ["all", "item", "mob", "boss", "glyph"]) { ui.bagKind = k; ui.sel = null; cmp(`BagPage store ${k}`, html`<${BagPage} />`, pageBag()); const e = wkList()[0]; if (e) { ui.sel = { kind: e.k, uid: e.o.uid }; cmp(`BagPage store ${k} sel`, html`<${BagPage} />`, pageBag()); } }
    ui.wkTab = "cube"; ui.sel = null;
    for (const ck of ["item", "mob", "glyph"]) for (const cr of [0, 1, 2]) { cubeKind = ck; cubeRar = cr; cmp(`BagPage cube ${ck} ${cr}`, html`<${BagPage} />`, pageBag()); }
    const pk = S().items[0]; if (pk) { cubeKind = "item"; ui.peek = { kind: "item", uid: pk.uid }; cmp("BagPage cube peek", html`<${BagPage} />`, pageBag()); ui.peek = null;
      const keepL = cubeLast; cubeLast = { kind: "item", uid: pk.uid, eaten: ["甲", "乙"] }; cmp("BagPage cube last", html`<${BagPage} />`, pageBag()); cubeLast = keepL; }
    ui.wkTab = "scrap";
    for (const sr of [0, 1, 2]) { scrapRar = sr; cmp(`BagPage scrap ${sr}`, html`<${BagPage} />`, pageBag()); }
    Object.assign(ui, { wkTab: keepB.tab, bagKind: keepB.kind, sel: keepB.sel, peek: keepB.peek }); cubeKind = keepB.ck; cubeRar = keepB.cr; scrapRar = keepB.sr;
    // 图鉴页：词条页；每个层主、每种部下选中各比一次；牢房收着、开着各一次
    const keepT = { v: ui.teamView, sel: ui.teamSel, jail: jailOpen };
    ui.teamView = "words"; cmp("TeamPage words", html`<${TeamPage} />`, pageTeam());
    ui.teamView = "unit";
    const tsel = [...new Set(S().bosses.map(b => ({ kind: "boss", id: b.id })).map(JSON.stringify))].map(JSON.parse).concat(Object.keys(G.MOBS).map(id => ({ kind: "mob", id })));
    for (const s of tsel) for (const j of [false, true]) { ui.teamSel = s; jailOpen = j; cmp(`TeamPage ${s.kind} ${s.id} ${j}`, html`<${TeamPage} />`, (companyPreview || G.captureOpen() ? crewControls() : "") + pageTeam()); }
    Object.assign(ui, { teamView: keepT.v, teamSel: keepT.sel }); jailOpen = keepT.jail;
    return { n, bad };
  }
  window.__kitCheck = kitCheck;
