// 工具栏只记实例键和手牌路径。仓库投影、手牌操作和结算仍由同一个核心校验。
const tableRail=(()=>{
  const machine=desk.registry.bind("rail"),text=L.rail;
  const chosen=new Set(),slots=new Map();
  let previousHand,recipe,recipeId;
  let bar,row,hint,apply,undo,fill,cancel,output=[],anchor,limit;
  const state=()=>machine.state;
  const editing=()=>state()==="sort";
  const crafting=()=>state()==="merge"||state()==="scrap";
  const active=()=>!!bar&&state()!=="idle";
  const busy=()=>drag||desk.trade.state!=="idle"||menu.active||focusCards.length||loot.active;
  const selections=()=>[...chosen];
  function owner(key){
    return hand.entries.findIndex(e=>e===key);
  }
  function draw(){
    if(!bar)return;
    if(previousHand!==hand){chosen.clear();previousHand=hand}
    for(const k of chosen)if(typeof k==="string"&&!catalog[k]&&!references.get(k))chosen.delete(k);
    const mode=state(),n=chosen.size;
    bar.dataset.state=mode;
    const town=onPlans()&&city;
    $("main").classList.toggle("inTown",town);
    $("#storeToggle").textContent=town?"‹ "+L.root:onPlans()?text.plans:L.root;
    if(town)$("#townArea").textContent=txt.areas[game.state.region];
    fill.textContent=mode==="scrap"?text.autoJunk:text.auto;
    $("#forgeToggle").setAttribute("aria-expanded",String(active()));
    $("#storeToggle").setAttribute("aria-expanded",String(formation.hidden&&!onPlans()));
    $("#deskUndo").disabled=(!runeUndo.length&&!historyMoves.length)||editing()&&historyMoves.at(-1)===limit;
    $("#storeToggle").classList.toggle("active",!onPlans());
    for(const [k,b] of slots)b.setAttribute("aria-pressed",String(k===mode||k==="plans"&&onPlans()&&!city));
    slots.get("merge").hidden=!game.featOpen("merge");
    row.hidden=!active()||onPlans();
    const sort=editing(),made=mode==="result";
    undo.hidden=!sort;
    undo.disabled=!historyMoves.length||historyMoves.at(-1)===limit;
    fill.hidden=!crafting();cancel.hidden=!n;
    apply.hidden=!n&&!made;
    let msg="",label="";
    if(sort){
      const ids=selections(),first=ids[0],pile=Number.isInteger(first),inHand=owner(first)>=0;
      label=pile?text.split:n>1?L.bundle:inHand?workText.unpin:workText.pin;
      msg=n?text.selected.replace("{n}",n):text.hint;
    }else if(crafting()){
      label=workText[mode];
      msg=n?text.selected.replace("{n}",n)+" · "+selections().slice(0,4).map(k=>txt.names[catalog[k]?.id]).join("、")+(n>4?"…":""):text.pick;
    }else if(made){
      label=workText.pin;
      msg=output.filter(k=>catalog[k]).map(k=>rankName(catalog[k].rarity)+" · "+txt.names[catalog[k].id]).join("、")||text.stored;
    }
    drawRecipe();
    apply.textContent=label;hint.textContent=msg;hint.title=msg;
    for(const node of document.querySelectorAll("#dock>.tile,#grid>.tile,.spreadRow>.tile,#formation .tile[data-kind]")){
      const index=node.dataset.entry;
      const picked=index!=null&&chosen.has(+index)||!node.group&&chosen.has(node.dataset.key);
      node.classList.toggle("railPick",picked);
    }
  }
  // 这里只画复核缩略图。扣料、产物归属和数量仍由核心结算。
  function drawRecipe(){
    const ids=state()==="result"?output:crafting()?selections():[];
    const need=state()==="merge"?game.cubeNeed(catalog[ids[0]]?.kind||"mob"):state()==="scrap"?5:0;
    const stamp=JSON.stringify([state(),ids,need]);
    if(stamp===recipeId)return;
    recipeId=stamp;CardKit.present.rewards.clear(recipe);recipe.replaceChildren();
    recipe.hidden=!need&&!ids.length;
    for(const key of ids){
      if(!catalog[key])continue;
      if(!crafting()){
        const item=el("span",recipe,null,"forgeReceipt");
        CardKit.present.layout.ink(item,ranks[catalog[key].rarity]||ranks[0]);
        illustration(item,key);continue;
      }
      const remove=btn(recipe,"",()=>{if(!busy()){chosen.delete(key);draw()}});
      remove.setAttribute("aria-label",text.remove+" "+txt.names[catalog[key].id]);
      illustration(remove,key);
    }
    for(let i=ids.length;i<need;i++){
      const slot=btn(recipe,"＋",findMaterial,"materialSlot");
      slot.setAttribute("aria-label",text.material);
    }
  }
  function findMaterial(){
    if(busy()||!crafting())return;
    const keep=new Set(protectedKeys()),first=catalog[selections()[0]];
    const eligible=k=>{
      const card=catalog[k];
      if(!card||chosen.has(k)||!materialEligible(k,keep))return false;
      if(state()==="merge")return desk.supports(card.kind,"merge")&&(!first||first.kind===card.kind&&first.rarity===card.rarity);
      return !first||(card.kind==="glyph")===(first.kind==="glyph");
    };
    const target=[...grid.querySelectorAll(":scope>.tile:not(.refCard)")].find(n=>(n.group?.keys||[n.dataset.key]).some(eligible));
    if(!target)return notify(text.none);
    target.scrollIntoView({block:"nearest"});
    if(target.group)spread.open(target);
    else target.focus({preventScroll:true});
  }
  function reset(){chosen.clear();draw()}
  function toggle(next){
    if(!bar||busy())return;
    spread.close(true);hidePreview();
    tools(false);
    if(next==="plans"){
      if(onPlans()&&!city)switchPage(false);
      else{if(active())toggle("idle");switchPage(true)}
      draw();return;
    }
    if(next===state())next="idle";
    if(next==="merge"&&!game.featOpen("merge"))return;
    if(!active()&&next!=="idle"){
      anchor={page:onPlans(),city,working,picking,top:shelfRange.position,field:!formation.hidden,stage};
      if(onPlans())switchPage(false);
      if(working)startWork(working);
      if(picking)clearPosition();
      if(!formation.hidden)closeFormation();
    }
    if(!machine.send(next))return;
    if(next==="sort")limit=historyMoves.at(-1);
    output=[];chosen.clear();selectCard(null);multi.clear();
    $("main").classList.toggle("organizing",editing());
    host.editing(active());handRest.update();draw();
    if(next==="idle"&&anchor){
      const a=anchor;anchor=null;
      if(!a.field&&!formation.hidden)closeFormation();
      if(a.field&&formation.hidden){openFormation(floorIndex);stage=a.stage;renderFormation()}
      if(a.page)switchPage(true,a.city);
      else if(a.working&&!working)startWork(a.working);
      else if(a.picking&&!picking)choosePosition(a.picking.id,a.picking.kind);
      shelfRange.measure();shelfRange.position=a.top;
    }
  }
  function reject(node){
    if(!host?.rail||!node?.isConnected)return;
    CardKit.present.cue(node,"reject");
  }
  function tap(node,open){
    const {tool,entry}=node.dataset;
    const action=decideInput("railTap",{
      active:active()&&!onPlans()&&!focusCards.length&&!multi.active&&(!!node.closest("#grid,#dock,.spreadRow")||editing()&&!!node.closest("#formation .tile[data-kind]")),
      sort:editing(),manual:entry!=null&&Array.isArray(hand.entries[entry]?.entries),
      pile:!!node.group,pinned:entry!=null,work:tool==="merge"||tool==="scrap",
      ref:!!tool||!!references.get(node.dataset.key),receipt:state()==="result"
    });
    if(action==="pass")return false;
    if(busy())return true;
    if(action==="spread"){open();return true}
    if(action==="switch"){toggle(tool);return true}
    if(action==="leave"){toggle("idle");if(!active())open();return true}
    const key=action==="split"?+entry:node.dataset.key;
    if(!key&&key!==0)return false;
    if(crafting()&&!materialEligible(key,new Set(protectedKeys()))){
      reject(node);return true;
    }
    if(chosen.has(key))chosen.delete(key);
    else{
      if(editing()&&(Number.isInteger(key)||selections().some(Number.isInteger)))chosen.clear();
      chosen.add(key);
    }
    spread.close(true);draw();return true;
  }
  function commit(){
    if(busy())return;
    const ids=selections();
    if(state()==="result"){
      const batch=output.filter(k=>catalog[k]&&owner(k)<0).map(entry=>({entry}));
      if(batch.length&&!commitHand({batch,to:[]}))return;
      toggle("idle");
      CardKit.present.rewards.claim(dock.children,new Set(batch.map(x=>x.entry)));
      return;
    }
    if(!ids.length)return;
    if(crafting()){processCards(state(),ids);return}
    if(!editing())return;
    const first=ids[0];
    if(Number.isInteger(first)){
      if(!hand.entries[first]?.entries)return reset();
      desk.write(()=>{
        const next=structuredClone(hand);
        next.entries.splice(first,1,...next.entries[first].entries);
        const result=projectCards({query:params(),labels:book.labels,hand:next});
        if(!result.ok)return notify(L.error);
        historyMoves.push(hand);if(historyMoves.length>32)historyMoves.shift();
        hand=next;handTree=result.hand;showDock();save();
      });
    }else if(ids.length===1){
      const i=owner(first);
      if(i<0)add(first);else commitHand({from:[i]});
    }else{
      const batch=ids.map(entry=>owner(entry)<0?{entry}:{entry,from:[owner(entry)]});
      if(batch.every(p=>p.from))batch.sort((a,b)=>a.from[0]-b.from[0]);
      commitHand({batch,to:[],bundle:L.bundle});
    }
    reset();
  }
  function automatic(){
    if(!crafting()||busy())return;
    const protectedSet=new Set(protectedKeys()),op=state();
    const pool=trail.at(-1).node.keys.filter(k=>materialEligible(k,protectedSet)&&!loot.holds(k));
    let ids=[];
    if(op==="scrap"){
      ids=pool.filter(k=>catalog[k].junk);
      if(!ids.length)return notify(text.noJunk);
      ids=ids.filter(k=>(catalog[k].kind==="glyph")===(catalog[ids[0]].kind==="glyph"));
    }else{
      const groups=new Map();
      for(const k of pool){
        const r=catalog[k];if(!desk.supports(r.kind,"merge"))continue;
        const id=r.kind+"/"+r.rarity;
        if(!groups.has(id))groups.set(id,[]);
        groups.get(id).push(k);
      }
      for(const keys of groups.values()){
        const plan=workPlan(op,keys);
        if(!plan.error){ids=plan.selected.slice(0,game.cubeNeed(catalog[keys[0]].kind));break}
      }
      if(!ids.length)return notify(workText.noRecipe);
    }
    chosen.clear();for(const k of ids)chosen.add(k);draw();
  }
  function settled(result,count){
    if(!crafting())return;
    chosen.clear();
    if(result.results?.length){
      output=result.results.map(r=>r.kind+":"+r.uid);
      if(!machine.send("made"))return;
    }
    draw();
    CardKit.present.rewards.settle(recipe,state(),count);
  }
  function back(){
    if(!active())return;
    if(chosen.size)reset();else toggle("idle");
  }
  const shelfTools=desk.registry.bind("shelfTools");
  const toolsOpen=()=>shelfTools.state==="open";
  function tools(open){
    if(!bar||open===toolsOpen()||drag)return;
    if(!shelfTools.send(open?"open":"close"))return;
    spread.close(true);hidePreview();
    const trailBar=$("#trail");
    if(open)$("#storeTools").prepend(trailBar);
    else $(".treasury").lastElementChild.before(trailBar);
    $("#storeTools").hidden=!open;
    $("#storeMenu").setAttribute("aria-expanded",String(open));
    $("main").classList.toggle("toolsOpen",open);
    $("#storeMenu").textContent=open?text.close:text.manage;
    if(!onPlans()){
      const y=shelfRange.position;
      renderStore();shelfRange.position=y;
    }
  }
  // 分区高度改变时只移动已有节点，结束位置先确定，避免在切换中重建牌面。
  function shiftFrom(top){
    if(!bar||top==null)return;
    const header=$("header"),surface=$("#surface");
    for(const node of [header,surface])CardKit.present.stop(node,"shelf");
    const dy=top-header.getBoundingClientRect().top;
    if(!dy||drag||focusCards.length)return;
    for(const node of [header,surface])CardKit.present.cue(node,"shelfShift",{dy});
  }
  function shelfTop(){return bar?$("header").getBoundingClientRect().top:null}
  function mountDesk(){
    const header=$("header"),main=$("main"),top=$(".treasury");
    header.before($(".fieldAnchor"));
    top.lastElementChild.before($("#trail"));
    const store=btn(header,L.root,()=>{
      if(busy())return;
      tools(false);
      if(onPlans())switchPage(false);
      else if(editing()&&!formation.hidden)closeFormation();
      else if(active())toggle("idle");
      else toggleBattle();
    });
    store.id="storeToggle";header.prepend(store);
    el("b",header,L.play.town,"townTitle");
    el("small",header).id="townArea";
    const menu=btn(header,text.manage,()=>{if(!busy())tools(!toolsOpen())});
    menu.id="storeMenu";menu.setAttribute("aria-expanded","false");
    menu.setAttribute("aria-controls","storeTools");
    const drawer=el("section",null);
    drawer.id="storeTools";drawer.hidden=true;header.after(drawer);
    drawer.append($(".lookup"),$("#layouts"));
    const shortUndo=btn(top,"↶ "+text.undoShort,()=>{if(!busy())runeUndo.length?undoRune():undoHand()});
    shortUndo.id="deskUndo";top.lastElementChild.previousElementSibling.before(shortUndo);
    main.classList.add("railTable");
  }
  function mount(){
    if(!host?.rail)return;
    mountDesk();
    bar=el("section",null);bar.id="tableRail";$("#bench").before(bar);
    const head=el("nav",bar);
    const forge=btn(head,text.title,()=>toggle(active()?"idle":game.featOpen("merge")?"merge":"scrap"));
    forge.id="forgeToggle";
    for(const [id,label] of [["merge",workText.merge],["scrap",workText.scrap],["plans",text.plans],["sort",text.sort]]){
      const b=btn(head,label,()=>toggle(id));b.dataset.rail=id;slots.set(id,b);
    }
    row=el("section",bar);row.className="railActions";
    hint=el("div",row);hint.setAttribute("role","status");
    recipe=el("div",row,null,"railRecipe");
    const work=el("nav",row);
    undo=btn(work,text.undo,()=>{if(!busy()&&!undo.disabled){reset();undoHand();draw()}});
    fill=btn(work,text.auto,automatic);
    cancel=btn(work,text.cancel,reset);
    apply=btn(work,"",commit,"railCommit");
    btn(work,text.done,()=>toggle("idle"),"railDone");
    draw();
  }
  return {shelfTop,shiftFrom,shelfTools,tools,toolsOpen,reject,machine,canUndo:()=>!editing()||!undo.disabled,mount,draw,active,editing,back,tap,settled,toggle,reset,get state(){return state()},get count(){return chosen.size}};
})();
