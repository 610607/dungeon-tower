// 单层按顺序引用实体，整塔按顺序引用单层。战位仅用于读取实战和确认应用。
const planById=id=>book.plans.find(p=>p.id===id);
const seatName=(kind,i)=>kind+":"+i;
function seats(f){
  return ["mob","boss","item"].flatMap(kind=>(kind==="boss"?[f.boss]:f[kind+"s"]).map((uid,i)=>({
    kind,i,seat:seatName(kind,i),key:uid==null?null:kind+":"+uid
  })));
}
const slotKeys=f=>seats(f).map(s=>s.key).filter(Boolean);
function snapshotFloor(fi=floorIndex,empty=false){
  const f=game.state.floors[fi];
  return {boss:empty?null:f.boss??null,mobs:f.mobs.map(u=>empty?null:u??null),items:f.items.map(u=>empty?null:u??null)};
}
// A plan stores ordered references only. The first member sets the allowed depth.
const edits=new Map();
const planRef=k=>typeof k==="string"&&k.startsWith("ref:")?planById(k.slice(4)):null;
const towerPlan=p=>!!p?.entries[0]?.startsWith("ref:");
const parentPlans=p=>book.plans.filter(q=>q.entries.includes(references.key(p.id)));
function planGroups(p){
  return towerPlan(p)?p.entries.map(k=>planRef(k).entries):[p.entries];
}
function makePlan(entries,name=workText.plan+" "+(book.plans.length+1),id=crypto.randomUUID()){
  const p={id,entries,name,version:1};
  book.plans.push(p);return p;
}
function snapshotTower(floors,name,id){
  return makePlan(floors.map((f,i)=>references.key(makePlan(slotKeys(f),name+" B"+(i+1)).id)),name,id);
}
function migratePlans(){
  for(const p of book.plans)if(!p.entries){p.entries=slotKeys(p.slots);delete p.slots}
  if(!book.imported){
    (game.state.presets||[]).forEach((t,i)=>{
      if(t?.saved)snapshotTower(t.floors,t.name||workText.tower+" "+(i+1),"tower:"+i);
    });
    book.imported=true;persistBook();
  }
}
function pinPlan(p){
  savePlans();switchPage(false);
  const result=applyHand({entry:references.key(p.id),to:[]});
  const b=result&&dock.querySelector('[data-entry="'+result.at+'"]');
  if(b){b.scrollIntoView({block:"nearest",inline:"nearest"});b.motion.travel(0,-58,-.12)}
  return b;
}
function newPlan(keys=[]){
  if(keys.length)return allocate(keys);
  desk.write(()=>pinPlan(makePlan([])));
}
function membersFor(p,keys){
  const fresh=[...new Set(keys)].filter(k=>!p?.entries.includes(k));
  const isLayer=k=>{
    const child=planRef(k);
    return child&&child!==p&&!towerPlan(child);
  };
  const layers=p?.entries.length?towerPlan(p):fresh.some(isLayer);
  if(layers&&p&&parentPlans(p).length)return [];
  return fresh.filter(k=>layers?isLayer(k):!!lanes[catalog[k]?.kind]);
}
function writeMembers(p,entries,remember=true){
  if(same(p.entries,entries))return;
  if(remember)edits.set(p.id,[...(edits.get(p.id)||[]),p.entries].slice(-24));
  p.entries=entries;p.version++;savePlans();
}
function allocate(keys){
  const added=membersFor(null,keys);
  if(!added.length){multi.resume();return notify(L.invalid)}
  review(workText.new,added,workText.assigned+added.length+" · "+workText.kept+(keys.length-added.length),L.apply,()=>{
    if(!same(added,membersFor(null,keys))){notify(workText.changed);return false}
    if(desk.selection.state==="reviewing")multi.complete(added);
    pinPlan(makePlan(added));
  });
}
function locatePlan(p){
  if(focusCards.length)dismiss();
  const find=parent=>[...parent.querySelectorAll("[data-tool]")].find(n=>n.dataset.tool===p.id);
  const pinned=find(dock);
  if(!pinned)switchPage(true);
  const card=pinned||find($("#plans"));
  card?.scrollIntoView({block:"nearest",inline:"nearest"});
  openPlan(p,card);
}
function openPlan(p,node){
  if(!p.entries.length)return notify(workText.emptyPile);
  const base=node?.home||node;
  if(!base?.isConnected)return;
  spread.toggle(base,{group:{keys:p.entries},entry:{},plan:p});
}
function applyPlan(p,fi=floorIndex){
  const tower=towerPlan(p),start=tower?0:fi;
  const req={op:"lineup",fi:start,groups:planGroups(p)},version=p.version;
  const preview=game.cardWork({...req,preview:true});
  if(!preview.ok)return notify(req.groups.flat().length?workText.missing:workText.blank);
  const {plan}=preview,keys=plan.layouts.flatMap(slotKeys);
  const old=game.state.floors.map((_,i)=>snapshotFloor(i));
  const name=k=>catalog[k]?txt.names[catalog[k].id]+" "+(catalog[k].level??""):"—";
  const changes=plan.layouts.flatMap((layout,index)=>{
    const i=start+index,prior=seats(old[i]);
    const diff=seats(layout).flatMap(({key,kind,i:pos},n)=>{
      if(prior[n].key===key)return [];
      const from=catalog[key]?.place;
      return [L[kind]+(pos+1)+"   "+name(prior[n].key)+" → "+name(key)+(from&&from[0]!==i?"   B"+(from[0]+1)+" "+workText.vacate:"")];
    });
    return ["B"+(i+1)+" · "+(tower?planRef(p.entries[index]).name:p.name),...(diff.length?diff:[workText.identical])];
  });
  if(plan.reserve.length)changes.push(workText.reserve+" · "+plan.reserve.map(r=>"B"+(r.fi+1)+" "+name(r.key)).join("、"));
  review(p.name+" → "+(tower?workText.tower:"B"+(fi+1)),keys,changes.join("\n"),workText.apply,()=>{
    if(planById(p.id)!==p||p.version!==version||!same(req.groups,planGroups(p))||
      !same(old,game.state.floors.map((_,i)=>snapshotFloor(i)))||!game.cardWork({...req,plan}).ok){
      notify(workText.changed);return false;
    }
    locateFloor(start);refreshAll();
  });
}
function removePlan(p){
  if(parentPlans(p).length)return notify(workText.inTower);
  review(workText.remove+" · "+p.name,planGroups(p).flat(),workText.noLoss,workText.remove,()=>{
    spread.close(true);
    book.plans=book.plans.filter(x=>x!==p);edits.delete(p.id);
    pruneRefs(new Set([references.key(p.id)]));handTree=null;showDock();save();
    delete book.labels[p.id];savePlans();
  });
}
function nameDialog(title,value,apply){
  const dlg=$("#config");dlg.replaceChildren();
  el("h2",dlg,title);const input=el("input",dlg,null,"shelfName");
  input.maxLength=18;input.value=value;
  const line=el("nav",dlg);
  btn(line,txt.cancel,()=>dlg.close());
  const ok=btn(line,L.saveShelf,()=>{if(input.value.trim()){dlg.close();desk.write(()=>{apply(input.value.trim());savePlans()})}},"active");
  input.onkeydown=e=>{if(e.key==="Enter")ok.click()};
  dlg.showModal();input.select();
}
const floorId=id=>id?.startsWith("floor:");
const indexOfTool=id=>Number(id.split(":")[1]);
const onPlans=()=>!$("#plans").hidden;
const scrollPositions=new Map();
let city=false;
function switchPage(next,town=false){
  if(next&&tableRail.active()){
    tableRail.toggle("idle");
    if(tableRail.active())return;
  }
  if(next===onPlans()&&town===city)return;
  tableRail.tools(false);
  scrollPositions.set(city?"city":onPlans()?"plans":"store",shelfRange.position);
  city=town;
  if(focusCards.length)dismiss();
  menu.close();spread.close(true);hidePreview();selectCard(null);
  desk.page.send(town?"city":next?"plans":"store");
  $("#plans").hidden=!next;grid.hidden=next;
  $("main").classList.toggle("planPage",next);
  if(next){
    working=null;clearPosition();renderFormation();
    drawPlans();
  }else renderStore();
  controls();crumbs();paintMarks();tableRail.draw();shelfRange.position=scrollPositions.get(town?"city":next?"plans":"store")??-shelfRange.covered;
}
function togglePlans(){switchPage(true)}
const cityGroups=["region hunt goal report","expand rune skills team jail","chain codex guide set"].map(s=>s.split(" "));
const overviewIds=["expand","skills","chain","codex","guide"];
function drawPlans(){
  const panel=$("#plans");
  if(panel.hidden)return;
  panel.replaceChildren();
  panel.classList.toggle("cityGroups",!!(city&&host?.rail));
  if(city&&host?.rail){
    for(const [i,ids] of cityGroups.entries()){
      el("div",panel,L.courtGroups[i],"cityGroup");
      for(const id of ids)referenceTile(panel,"city:"+id);
    }
    return;
  }
  if(city){for(const id of systems.ids())referenceTile(panel,"city:"+id);return}
  for(const ref of references.page())referenceTile(panel,ref.id);
  if(game.presets().wait!=null)btn(panel,workText.stopWait,()=>desk.write(()=>{game.presetCancel();savePlans()}));
}
function refreshReferenceViews(){
  for(const n of document.querySelectorAll(".tile")){
    if(!n.motion||n.motion.flight||n.motion.destination)continue;
    if(n.motion.layers.some(l=>references.get(l.key))){
      n.motion.init();n.motion.pose({});
    }
  }
}
function savePlans(){
  syncReferences();multi.reconcile();persistBook();drawPlans();renderFormation();favoriteStore?.render();refreshReferenceViews();
}
function saveLive(id){
  const tower=id==="live",name=references.get(references.key(id)).name;
  const floors=tower?game.state.floors.map((_,i)=>snapshotFloor(i)):[snapshotFloor(indexOfTool(id))];
  review(name,floors.flatMap(slotKeys),workText.snapshot,L.saveShelf,()=>{
    pinPlan(tower?snapshotTower(floors,name):makePlan(slotKeys(floors[0]),name));
  });
}
function activateTool(id,node){
  if(id.startsWith("leaf:"))return foldingDeck.open(id.slice(5),node);
  if(id.startsWith("city:"))return systems.open(id.slice(5),node);
  if(id==="watch"||id==="pack")return skirmish.activate(id,node);
  const p=planById(id);
  if(p)return openPlan(p,node);
  if(id==="new")return newPlan();
  if(id==="live"||floorId(id))return saveLive(id);

  if(host?.rail){tableRail.toggle(id);return}
  switchPage(false);startWork(id);
}
function tokenActions(id,node){
  const p=planById(id),i=indexOfTool(id),key=references.key(id);
  const path=handPath(node,node.dataset.entry==null?null:+node.dataset.entry);
  const pin=path?[workText.unpin,()=>commitHand({from:path})]:[workText.pin,()=>add(key)];
  const starIndex=favoriteStore?.entries.indexOf(key)??-1;
  const star=favoriteStore&&[starIndex<0?workText.star:workText.unstar,()=>{
    const entries=favoriteStore.entries.slice();
    if(starIndex<0)entries.push(key);else entries.splice(starIndex,1);
    desk.write(()=>favoriteStore.store(entries));
  }];
  if(id.startsWith("leaf:")||id.startsWith("city:")||id==="watch"||id==="pack")return [[[references.get(key).name,()=>activateTool(id,node)],pin,...(star?[star]:[])]];
  const tags=[workText.tags,()=>nameDialog(workText.tags,(book.labels[id]||[]).join(" "),v=>book.labels[id]=v.split(/\s+/))];
  const marks=[star,tags].filter(Boolean);
  if(p){
    const extra=[[workText.duplicate,()=>desk.write(()=>pinPlan(makePlan(p.entries.slice(),p.name+" "+workText.copy)))],
      [workText.remove,()=>removePlan(p)]];
    const undo=edits.get(id);
    if(undo?.length)extra.push([workText.undo,()=>desk.write(()=>{
      const previous=undo.at(-1);
      if(!same(previous,membersFor({id,entries:[]},previous)))return notify(workText.changed);
      writeMembers(p,undo.pop(),false);
    })]);
    return [[...marks,[workText.rename,()=>nameDialog(workText.rename,p.name,v=>{p.name=v;p.version++})]],
      [[L.edit,()=>openPlan(p,node)],[workText.apply,()=>applyPlan(p)],pin],extra];
  }
  if(id==="live"||floorId(id))return [marks,[[workText.go,()=>locateFloor(id==="live"?floorIndex:i)],[workText.snapshot,()=>saveLive(id)],pin]];
  return [[[workText[id],()=>activateTool(id)],pin,...(id==="new"?[]:[[workText.reorder,()=>desk.write(()=>{book.order.reverse();savePlans();renderStore()})]])]];
}
let stage=0;
function openFormation(i,keepDetail=false){
  if(!keepDetail&&focusCards.length)dismiss();
  const top=tableRail.shelfTop();
  clearPosition();stage=0;
  floorIndex=clamp(i,0,game.state.floors.length-1);formation.hidden=false;
  renderFormation();controls();tableRail.shiftFrom(top);
}
function closeFormation(){
  const top=tableRail.shelfTop();
  if(!host)skirmish.stop();
  clearPosition();stage=0;formation.hidden=true;formation.replaceChildren();syncSeats();controls();tableRail.shiftFrom(top);
}
function locateFloor(i){openFormation(i)}
function toggleBattle(){
  if(tableRail.state==="sort"){
    if(formation.hidden)locateFloor(floorIndex);else closeFormation();
    tableRail.draw();return;
  }
  if(tableRail.active()){
    tableRail.toggle("idle");
    if(tableRail.active()||!formation.hidden)return;
  }
  if(formation.hidden)locateFloor(floorIndex);
  else closeFormation();
}
function drawFloors(){
  formation.dataset.stage=stage;
  const nav=el("nav",formation,null,"floors");
  btn(nav,"B"+(floorIndex+1)+(stage===2?" ‹":" ›"),()=>{stage=(stage+1)%3;renderFormation()});
  if(stage)for(let i=0;i<game.state.floors.length;i++)referenceTile(nav,"floor:"+i,()=>locateFloor(i));
  if(stage===2){
    const strip=el("nav",formation,null,"planStrip");
    referenceTile(strip,"new");for(const p of book.plans)referenceTile(strip,p.id);
  }
}
function mountWorkbench(){
  mountActions();drawPlans();
  formation.onpointerdown=e=>{
    if(e.button||!e.isPrimary||e.target.closest(".tile,.token"))return;
    const x=e.clientX,y=e.clientY;
    formation.onpointercancel=()=>{formation.onpointerup=null};
    formation.onpointerup=m=>{
      if(m.pointerId!==e.pointerId)return;
      formation.onpointerup=null;
      const dx=m.clientX-x,dy=m.clientY-y;
      const intent=decideInput("floorSwipe",{short:Math.max(Math.abs(dx),Math.abs(dy))<interactionGraph.timing.floorSwipe,
        vertical:Math.abs(dy)>Math.abs(dx)});
      if(intent==="floor")locateFloor(floorIndex-Math.sign(dy));
      if(intent==="stage"){stage=clamp(stage+Math.sign(dx),0,2);renderFormation()}
    };
    if(e.target===formation)formation.setPointerCapture(e.pointerId);
  };

}
