// 正式牌桌只保存引用，游戏存档归会话所有。
const workText=L.work,book={order:["merge","scrap"],plans:[],labels:{},};
let floorIndex=0,picking=null,working=null;
function loadBook(){
  try{
    if(host){Object.assign(book,JSON.parse(localStorage.getItem(saveKey+".book")||"{}"));return}
    const data=JSON.parse(localStorage.getItem(saveKey+".lab"));
    if(data&&game.loadSave(data.save,data.time))Object.assign(book,data.book);
  }catch{notify(L.error)}
}
function persistBook(){
  const time=Date.now();
  if(host){host.save();try{localStorage.setItem(saveKey+".book",JSON.stringify(book))}catch{notify(L.error)}return}
  try{localStorage.setItem(saveKey+".lab",JSON.stringify({time,book,save:game.exportSave(time)}))}
  catch{notify(L.error)}
}
function refreshAll(){
  const y=shelfRange.position;
  syncReferences();persistBook();syncHealth();project(true);controls();renderStore();showDock();
  favoriteStore?.render();renderFormation();drawPlans();paintMarks();
  if(focusCards.length)details(true);
  shelfRange.position=y;save();
}
function illustration(parent,key){
  const source=face(key),n=el("canvas",parent);
  CardKit.present.face(n,source);
  n.title=references.get(key)?.name||txt.names[catalog[key].id];return n;
}
function review(title,keys,summary,action,apply,cancel,options={}){
  const box=$("#review");
  if(box.open)return;
  let choice=apply;
  const ticket=desk.gate.request(()=>choice(),cancel);
  if(!ticket)return;
  hidePreview();box.replaceChildren();el("h2",box,title);
  const fan=el("section",box,null,"reviewFan");
  for(const k of keys)if(catalog[k]||references.get(k))illustration(fan,k);
  let selected=apply;
  const choices=[];
  function select(node,label,fn){
    choices.push(node);
    node.tabIndex=0;node.setAttribute("role","button");node.setAttribute("aria-label",label);
    node.setAttribute("aria-pressed",String(label===action));
    node.onclick=()=>{
      for(const c of choices)c.setAttribute("aria-pressed",String(c===node));
      selected=fn;line.querySelector(".active").textContent=label;
    };
    node.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();node.click()}};
  }
  options.draw?.(fan,select);
  el("p",box,summary);
  const line=el("nav",box);
  function close(){
    box.removeEventListener("click",guard,true);
    box.close();
  }
  function back(){
    if(!ticket.active)return;
    close();ticket.cancel();
  }
  // A touch release which opens the review can synthesize a click on the
  // newly visible backdrop. Only a fresh press and release may act here.
  let pressed=null;
  box.onpointerdown=e=>{pressed=e.isPrimary&&!e.button?e.target:null};
  box.onpointercancel=()=>{pressed=null};
  box.onclick=e=>{if(e.target===box&&pressed===box)back()};
  box.addEventListener("click",guard,true);
  function guard(e){
    if(e.detail&&pressed!==e.target){e.preventDefault();e.stopImmediatePropagation()}
  }
  box.onclose=()=>{if(!box.open){box.removeEventListener("click",guard,true);ticket.cancel()}};
  box.oncancel=e=>{e.preventDefault();back()};
  btn(line,txt.cancel,back).autofocus=true;
  const offer=(label,fn,cls)=>btn(line,label,()=>{if(ticket.active){choice=fn;close();ticket.confirm()}},cls);
  for(const [label,fn] of options.alternatives||[])offer(label,fn);
  if(action)offer(action,()=>selected(),"active");
  try{box.showModal()}catch(error){ticket.cancel();throw error}
}
function protectedKeys(){
  const keys=new Set(book.plans.flatMap(p=>p.entries.filter(k=>!planRef(k))));
  for(const p of game.state.presets||[])for(const f of p.floors||[])for(const key of slotKeys(f))keys.add(key);
  return [...keys];
}
function materialEligible(key,keep){
  const c=catalog[key];
  return decideInput("material",{supported:desk.supports(c?.kind,"scrap"),locked:c?.locked,
    protected:keep.has(key),stored:c?.location==="bag"})==="eligible";
}
function workPlan(op,input){
  if(input.some(k=>references.get(k)))return {error:L.invalid};
  const keys=[...new Set(input)],protectedList=protectedKeys(),keep=new Set(protectedList);
  const available=keys.filter(k=>materialEligible(k,keep));
  let selected=available;
  if(!selected.length)return {error:workText.protected};
  const {kind,rarity}=catalog[selected[0]];
  if(op==="merge"){
    if(!desk.supports(kind,"merge")||selected.some(k=>catalog[k].rarity!==rarity||catalog[k].kind!==kind))return {error:workText.same};
    const allowed=new Set(game.cubeMergeable(rarity,kind).map(m=>m.uid));
    const need=game.cubeNeed(kind);
    selected=selected.filter(k=>allowed.has(catalog[k].uid));
    if(!allowed.size)return {error:workText.noRecipe};
    if(selected.length<need)return {error:workText.need+(need-selected.length)+L.cards};
    selected=selected.slice(0,Math.floor(selected.length/need)*need);
  }else if(selected.some(k=>(catalog[k].kind==="glyph")!==(kind==="glyph")))return {error:workText.separate};
  const req={op,keys:selected,protected:protectedList};
  const plan=game.cardWork({...req,preview:true});
  if(!plan.ok)return {error:workText.protected};
  const kept=keys.length-selected.length;
  const returned=selected.reduce((n,k)=>n+(catalog[k].pages?.flat().filter(s=>s.rune!=null).length||0),0);
  const title=workText[op]+" · "+selected.length+L.cards;
  let summary=op==="merge"?workText.random+rankName(rarity+1)+" × "+plan.batches+"\n"+plan.odds.map(([id])=>txt.names[id]).filter(Boolean).join(" · "):
    workText.dust+" +"+plan.dust+"   "+workText.magic+" +"+plan.magic;
  if(returned)summary+="\n"+workText.returned+returned;
  if(kept)summary+="\n"+workText.kept+kept+L.cards;
  return {title,summary,req,plan,selected};
}
function pruneRefs(gone){
  function clean(entries){
    return entries.flatMap(e=>{
      if(typeof e==="string")return gone.has(e)?[]:[e];
      if(!e.entries)return [e];
      const items=clean(e.entries);
      return items.length<=1?items:[{...e,entries:items}];
    });
  }
  hand.entries=clean(hand.entries);historyMoves.length=0;
  for(const s of library.list)if(s.cards)s.cards=clean(s.cards);
  library.select(library.active);
  for(const k of gone)delete book.labels[k];
  if(favoriteStore)favoriteStore.store(clean(favoriteStore.entries));
}
function processCards(op,keys){
  const p=workPlan(op,keys);
  if(p.error){multi.resume();notify(p.error);return}
  review(p.title,p.selected,p.summary,workText[op],()=>{
    const result=game.cardWork({...p.req,protected:protectedKeys(),plan:p.plan});
    if(!result.ok){notify(workText.changed);return false}
    if(focusCards.length)dismiss();selectCard(null);spread.close(true);
    pruneRefs(new Set(p.selected));working=null;
    multi.complete(p.selected);
    refreshAll();
    tableRail.settled(result,p.selected.length);
    if(tableRail.state==="result")return;
    if(result.results){
      const start=(host?.rail?$('#tableRail [data-rail="merge"]'):grid.querySelector('[data-tool="merge"]')).getBoundingClientRect();
      for(const r of result.results){
        const key=r.kind+":"+r.uid;
        const dest=[...grid.querySelectorAll(".tile")].find(n=>n.dataset.key===key||n.group?.keys.includes(key));
        if(dest)PaperStack.returnFrom(key,{...centerRect(start),w:start.width},dest);
      }
      notify(result.results.map(r=>rankName(r.rar)+" · "+txt.names[r.id]).join("  "));
    }else notify(p.summary.split("\n")[0]);
  });
}
function startWork(op){
  if(working===op){working=null;renderStore();shelfRange.position=startWork.anchor||0;return}
  if(!working)startWork.anchor=shelfRange.position;
  if(focusCards.length)dismiss();
  if(picking){clearPosition();renderFormation()}working=op;renderStore();shelf.scrollTop=0;
}
function workRows(rows,keys){
  const bar={id:"selection/"+working,selection:true};rows.push(bar);
  const keep=new Set(protectedKeys());
  const scope=keys.filter(k=>materialEligible(k,keep)&&desk.supports(catalog[k].kind,working));
  const tree=projectCards({query:{scope,groups:["kind","rarity"]},hand:{entries:[]}}).store;
  for(const group of tree.children)for(const grade of group.children){
    const pile={...grade,name:L[group.value]+" · "+label(grade)};
    if(working==="merge"&&workPlan(working,pile.keys).error)continue;
    rows.push({id:"work/"+JSON.stringify(pile),key:pile.keys[0],pile});
  }
}
function selectionBar(){
  const bar=el("nav",null,null,"selectionBar");
  btn(bar,"‹ "+L.root,()=>startWork(working));
  el("strong",bar,workText[working]);
  if(working==="scrap"){
    const keys=trail[0].node.keys;
    for(const [name,list] of [[workText.junk,keys.filter(k=>catalog[k].junk)],[workText.filtered,keys.filter(k=>catalog[k].kind!=="glyph")],[L.glyph,keys.filter(k=>catalog[k].kind==="glyph")]]){
      if(list.length)btn(bar,name,()=>processCards("scrap",list));
    }
  }
  return bar;
}
function cargoKeys(d){return d.keys||d.node.group?.keys||[d.entry]}
function acceptSelection(d){
  const keys=cargoKeys(d);
  const slot=picking&&formation.querySelector(".awaiting");
  const intent=decideInput("workTap",{reference:d.node.dataset.tool||keys.some(k=>references.get(k)),
    field:formation.contains(d.node),single:!d.node.group&&keys.length===1,working,
    fits:slot&&desk.supports(catalog[keys[0]]?.kind,lanes[slot.dataset.kind])});
  if(intent==="pass")return false;
  if(intent==="deploy")activatePosition(d.node,keys[0],{type:"deploy",node:slot});
  if(intent==="process")processCards(working,keys);
  return true;
}
function workTarget(d,over){
  if(!over)return null;
  const tile=over.closest(".tile"),parent=planById(d.node.planId);
  const node=over.closest("[data-tool],#tableRail [data-rail=merge],#tableRail [data-rail=scrap]"),ref=references.get(d.entry);
  const id=node?.dataset.tool||node?.dataset.rail,keys=cargoKeys(d),plan=planById(id);
  const peer=parent&&tile?.planId===parent.id;
  const r=plan&&node.getBoundingClientRect();
  const center=r&&Math.abs(d.x-r.left-r.width/2)<r.width*.26&&d.pointerY<r.bottom-12;
  const inDock=dock.contains(over),shelved=shelf.contains(over);
  const facts={
    peer,other:tile!==d.node,parent,back:over.closest("#storeToggle,#trail button:first-child")||shelved&&!over.closest(".spreadRow,[data-tool]"),
    excluded:(inDock&&!center)||over.closest(".favorites,.spreadRow"),ref,battle:over.closest("#formation"),
    create:id==="new",saved:ref?.type==="saved",floor:floorId(ref?.id),live:ref?.type==="live",
    path:d.path,shelf:shelved,target:node,operation:id==="scrap"||id==="merge",
    plan,usable:(id==="new"||plan)&&membersFor(plan,keys).length
  };
  const type=decideInput("work",facts);
  if(type==="pass")return null;
  if(type==="reorder"||type==="extractPlan"){
    return {type,node:peer?tile:($("#storeToggle")||$("#trail button:first-child")),id:parent.id,version:parent.version,
      at:peer?tile.planIndex:null,from:d.node.planIndex};
  }
  if(type==="check"){
    d.workPlans??=new Map();
    if(!d.workPlans.has(id))d.workPlans.set(id,workPlan(id,keys));
    const check=d.workPlans.get(id);
    return {type:check.error?"blocked":"consume",node,id,keys,hint:check.error||check.title};
  }
  return {type,node:node||formation,id:type==="appendPlan"?id:ref?.id||id,fi:floorId(id)?indexOfTool(id):floorIndex,
    keys,version:plan?.version};
}
function workDrop(d,t){
  if(["appendPlan","reorder","extractPlan"].includes(t.type)){
    const p=planById(t.id);
    if(!p||p.version!==t.version)return null;
    const entries=p.entries.slice();
    const processed=t.type==="appendPlan"?membersFor(p,t.keys):null;
    if(processed)entries.push(...processed);
    else{
      if(entries[t.from]!==d.entry)return null;
      const [key]=entries.splice(t.from,1);
      if(t.type==="reorder")entries.splice(t.at,0,key);
    }
    writeMembers(p,entries);
    return {landing:t.type==="reorder"?d.home:t.node,processed};
  }
  const handlers={
    snapshot:()=>saveLive(t.id),visit:()=>locateFloor(indexOfTool(t.id)),
    applyPlan:()=>applyPlan(planById(t.id),t.fi),consume:()=>processCards(t.id,t.keys),
    allocate:()=>allocate(t.keys)
  };
  handlers[t.type]();
  if(interactionGraph.deferred.includes(t.type)&&desk.trade.state!=="confirm"&&!$("#config").open)return null;
  return {landing:t.type==="applyPlan"?d.node:t.node};
}
let hintNode;
function hintWork(d,t){
  if(!t.hint)return clearHint();
  if(hintNode!==t.node){clearHint();hintNode=t.node;hintNode.dataset.hint=t.hint}
}
function clearHint(){if(hintNode)delete hintNode.dataset.hint;hintNode=null}
function showFloatingTools(d){
  if(host?.rail&&!onPlans()&&readout.hidden)return;
  if(d.extract||d.batch||d.node.planId||d.pull||d.field||cargoKeys(d).some(k=>references.get(k))||catalog[d.entry]?.kind==="boss")return;
  const r=(onPlans()?$("#plans [data-tool=new]"):grid.firstElementChild)?.getBoundingClientRect(),s=shelf.getBoundingClientRect();
  if(r&&r.top>=s.top&&r.bottom<=s.bottom&&!d.row&&readout.hidden)return;
  const nav=el("nav",document.body,null,"floatingTools");
  // 战场是独立落区，临时操作卡只能覆盖仓库。
  CardKit.present.layout.tools(nav,s,formation,readout.hidden,d.start);
  for(const id of onPlans()?["new"]:book.order)referenceTile(nav,id);
}
function clearFloatingTools(){$(".floatingTools")?.remove()}
