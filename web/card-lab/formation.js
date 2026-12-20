const formation=$("#formation");
formation.extended=true;
const lanes=interactionGraph.lanes;
const position=desk.registry.bind("position");
const visibleKind=()=>picking?.kind??kind;
function clearPosition(){
  if(!picking||!position.send("clear"))return;
  const top=picking.top;
  picking=null;refreshStore();shelfRange.position=top;
}
function choosePosition(id,kind){
  if(picking?.id===id)clearPosition();
  else if(position.send("choose")){
    if(onPlans())switchPage(false);
    if(working)startWork(working);
    picking={id,kind,top:picking?.top??shelfRange.position};
    refreshStore();shelf.scrollTop=0;
  }
  renderFormation();
}
const activeLayout=()=>game.state.floors[floorIndex];
const isPlaced=key=>!!catalog[key]?.place;
function activatePosition(node,entry,target){
  const p=centerRect(node.getBoundingClientRect());
  if(!session.activate("formation",{node,entry,x:p.x,pointerY:p.y},target))notify(L.invalid);
}
function renderFormation(){
  if(formation.hidden)return;
  formation.replaceChildren();formation.dataset.stage=stage;
  drawFloors();
  const floor=activeLayout();
  const items=el("div",formation,null,"fieldItems");
  const units=el("div",formation,null,"defenders");
  items.extended=units.extended=true;
  items.classList.toggle("double",floor.items.length>2);
  for(const kind of Object.keys(lanes)){
    const lane=kind==="item"?items:units;
    const slots=kind==="boss"?[floor.boss]:floor[kind+"s"];
    slots.forEach((uid,i)=>{
      const k=kind+":"+uid;
      const b=catalog[k]?tile(lane,k):el("button",lane,"＋","tile empty");
      b.dataset.kind=kind;b.dataset.pos=i;
      if(catalog[k])bind(b,k,()=>focusCard(b));
      else {
        const id=seatName(kind,i);
        b.setAttribute("aria-label",L[kind]+" "+(i+1));
        b.classList.toggle("awaiting",picking?.id===id);
        b.onclick=()=>choosePosition(id,kind);
      }
    });
  }
  skirmish.mount();
}

// A covered first row can be picked up with the field closed, then carried
// through the global toggle. Only expose the destination, never commit here.
function revealFormation(d,over){
  if(!formation.hidden||!over?.closest("#battleToggle")||d.pull||d.keys||d.node.group||!readout.hidden)return;
  const kind=catalog[d.entry]?.kind;
  if(!kind||!lanes[kind]||!desk.supports(kind,lanes[kind]))return;
  openFormation(floorIndex);
  clearFloatingTools();
}
function formationTarget(d,over){
  if(!over||d.pull)return null;
  const slot=over.closest("#formation .tile[data-kind]"),src=catalog[d.entry];
  const bag=over.closest("#trail button:first-child"),peer=over.closest(".tile");
  const type=decideInput("formation",{slot:slot&&slot!==d.node,fits:!d.node.group&&!d.keys&&desk.supports(src?.kind,lanes[slot?.dataset.kind]),
    field:d.field,bag,shelf:over.closest("#shelf"),peer,same:peer?.dataset.key===d.entry,
    compatible:peer&&!peer.group&&catalog[peer.dataset.key]?.kind===src?.kind});
  return type==="pass"?null:{type,node:slot||bag||peer||shelf,fi:floorIndex};
}
function moveFormation(d,t){
  const src=catalog[d.entry],other=t.node.dataset.key;
  const card=t.type==="swap"?catalog[other]:src;
  const pos=+(t.type==="swap"?d.node:t.node).dataset.pos;
  const withdraw=t.type==="withdraw";
  const r=withdraw?game.uninstall(src.kind,src.uid):game.placeCard(card.kind,card.uid,pos,floorIndex);
  if(!r?.ok)return null;
  clearPosition();invalidateInventory();renderFormation();
  const slot=formation.querySelector('[data-kind="'+card.kind+'"][data-pos="'+pos+'"]');
  const dest=t.type==="deploy"?slot:(!shelf.hidden&&grid.querySelector('[data-key="'+d.entry+'"]'))||t.node;
  const back=t.type==="swap"?slot:t.type==="deploy"&&other&&
    (formation.querySelector('[data-key="'+other+'"]')||grid.querySelector('[data-key="'+other+'"]'));
  if(back?.motion){
    const end=centerRect(back.getBoundingClientRect());
    back.motion.travel(d.x-end.x,d.pointerY-end.y);
  }
  return dest;
}
