// 状态和画面的核对（interaction-graph.js 的 views、fleeting）。
// 每次转换以后，下一帧看一眼：状态说有的东西画面上要有，说没有的要没有。对不上就报错，不悄悄带过去。
(()=>{
  const has=s=>!!document.querySelector(s);
  const facts={
    toolsPanel:()=>has("#storeTools:not([hidden])"),
    railPanel:()=>has(".railActions:not([hidden])"),
    sorting:()=>has("main.organizing"),
    receipt:()=>has('#tableRail[data-state="result"]'),
    detail:()=>!$("#read").hidden&&focusCards.length>0,
    pair:()=>focusCards.length===2,
    row:()=>has(".spreadRow:not(.folding):not([hidden])"),
    tray:()=>has(".lootTray"),
    held:()=>loot.count>0,
    leaf:()=>has(".statusLeaf.on"),
    freshMark:()=>has(".tile.unread"),
    freshLeft:()=>unread.size>0,
    lifted:()=>!!drag?.held,
    storePage:()=>!grid.hidden&&!onPlans(),
    plansPage:()=>onPlans()&&!city,
    cityPage:()=>onPlans()&&city,
    asking:()=>$("#review").open||has("dialog[open]"),
    handRaised:()=>$("#bench").dataset.rest==="raised",
    handLow:()=>$("#bench").dataset.rest==="low",
    handAway:()=>$("#bench").dataset.rest==="away"
  };
  const machines={shelfTools:tableRail.shelfTools,rail:tableRail.machine,browse:desk.browse,pile:desk.pile,loot:desk.loot,leaf:desk.leaf,unread:desk.unread,dock:desk.dock,page:desk.page,trade:desk.trade,carry:desk.carry,
    input:desk.input,layout:desk.layout};
  let frame=0;const moved=new Set();
  function check(){
    frame=0;
    const wrong=[];
    for(const name of moved){
      const state=machines[name].state;
      if(interactionGraph.fleeting[name]?.includes(state))wrong.push(name+" 停在过场状态 "+state);
      for(const word of (interactionGraph.views[name]?.[state]||"").split(" ").filter(Boolean)){
        const no=word[0]==="!",key=no?word.slice(1):word;
        if(facts[key]()===no)wrong.push(name+" "+state+" 应当"+(no?"没有 ":"有 ")+key);
      }
    }
    moved.clear();
    if(wrong.length)throw Error("状态和画面不一致："+wrong.join("；"));
  }
  desk.registry.subscribe(batch=>{
    for(const e of batch)if(machines[e.name])moved.add(e.name);
    if(moved.size&&!frame)frame=CardKit.present.after(check);
  });
})();
