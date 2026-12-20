  // 一次挂载桌面。各区域独立更新，切页不重建画布或打断指针捕获。
  htmPreact.render(htmPreact.html`
  <div id="hud">
    <span class="pill res" id="magic-pill"><span id="magic-num">0</span><span id="mps-num"></span></span>
    <button class="chip2" id="heat-chip"></button>
    <button class="chip2" id="pack-chip"></button>
    <span class="spacer"></span>
    <span class="pill" id="dust-pill" title=""></span>
    <div class="seg" id="spd" title=""><button data-s="1" class="on">×1</button><button data-s="3">×3</button><button data-s="10">×10</button></div>
    <button class="pill" id="pause"></button>
    <button class="pill" id="set-btn" title=""></button>
  </div>
  <div id="stage" data-zone="battle">
    <div id="ltabs"></div>
    <div id="tower"><canvas id="cv"></canvas></div><div id="stage-tools">
      <div id="skillbar"></div>
      <button id="floor-log" data-floorlog="1" class="sm"></button>
    </div>
    <div id="toast"></div>
  </div>
  <div id="pagewrap" data-zone="workspace">
    <div id="page-body"></div>
    <div id="coach"></div>
    <div id="hint"></div>
  </div>
  <nav id="page-nav"></nav>
  <div id="floorpane"></div>
  <div id="stash" data-zone="shelf"></div>
  <div id="roster"></div>
  `, document.getElementById("app"));

  // 页面声明同时决定顺序、开放条件和内容。组件在首次绘制时解析。
  const routes = {
    here:   { label:"tab_dungeon", view:()=>h(HerePage), fixed:true },
    goal:   { label:"tab_goal", view:()=>h(GoalPage) },
    chain:  { label:"tab_chain", view:()=>h(ChainPage) },
    team:   { label:"tab_team", view:()=>h(TeamPage), feature:"tab_team" },
    bag:    { label:"tab_store", view:()=>h(BagPage), feature:"tab_bag", fixed:true },
    rune:   { label:"tab_rune", view:()=>h(RunePage), feature:"tab_rune" },
    region: { label:"tab_region", view:()=>h(RegionPage), feature:"tab_region" },
    set:    { label:"tab_set", view:()=>h(SettingsPage), utility:true }
  };
  function TableNav({active, alerts}) {
    return Object.entries(routes).filter(([,r])=>!r.utility).map(([id,r])=>{
      const locked=r.feature && !G.featOpen(r.feature);
      const badge=newTabs.has(id) ? h("span",{class:"bd"},t("tab_new"))
        : alerts[id] ? h("span",{class:id==="rune"?"bd g dot":"bd dot"}) : null;
      return h("button",{key:id,"data-w":id,"aria-current":active===id?"page":null,
        class:"tab"+(active===id?" on":"")+(locked?" locked":"")},t(r.label),badge);
    });
  }

  // 牌库只接收实体引用。布置、整理共用选中、驻层标记、拖放能力和空态。
  function StockGrid({scope,entries,list}) {
    const reserve=scope==="reserve", id=reserve?"dk-grid":"wk-grid";
    const current=ui.selection?.scope===scope ? ui.selection.card : null;
    const cards=entries.length ? entries.map(({k,o,n=1,mark,selIn})=>{
      const selected=current?.kind===k && (current.uid===o.uid || !!selIn);
      const loc=k==="glyph"?null:G.placeOf(k,o.uid);
      return stockCell(k,o,n,selected,loc?.fi,{mark,sock:true});
    }) : html`<div class="dk-none">${t("dk_none")}${S().packs.length ? html`<button class="sm gold" data-td="pack">${t("cap_open",{n:S().packs.length})}</button>` : null}</div>`;
    return h(CardGrid,{id,class:id,"data-shelf":scope,"data-list":list,cards});
  }

  function tableView() {
    const wide=WIDE(), focus=musterState(), route=routes[ui.tab];
    const fi=floorPrep();
    return {
      floor:wide?h(FloorPane,{fi}):null,
      stock:wide&&!focus?h(Stash,{fi}):null,
      roster:wide&&focus?h(DutyRoster,focus):null,
      mode:focus?.mode||"",fixed:!!route.fixed,
      content:focus?()=>h(MusterPage):route.view
    };
  }
