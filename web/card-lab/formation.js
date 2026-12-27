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
  skirmish.mount();syncSeats();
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
// 与定稿的 positions、cellAt 共用比例。实战状态栏使牌面略窄，战位纵向保留整格热区。
function battleGeometry(){
  const w=innerWidth,h=innerHeight,span=w-2*clamp(Math.round(w*.016),6,36);
  const room=Math.min(span*.45,h*.204,186);
  return {width:Math.min(room*.32,span/7.55),y:(w>=750&&w/h>.94?48:40)+room*.745};
}
function battleSlot(d,over){
  const direct=over.closest("#formation .tile[data-kind]");
  if(direct||!host?.rail||!over.closest(".fieldAnchor")||over.closest("button,.tile")||formation.hidden)return direct;
  const normal=battleGeometry().width;
  let best=null,distance=Infinity;
  for(const node of formation.querySelectorAll(".tile[data-kind]")){
    const r=node.getBoundingClientRect(),p=centerRect(r),tool=node.dataset.kind==="item";
    const x=Math.abs(d.x-p.x),y=Math.abs(d.pointerY-p.y);
    if(!r.width||x>(tool?Math.max(22,r.width*.54):r.width*.54)||
      y>.54*Math.max(r.height,normal*1.36*(tool?.81:1)))continue;
    if(x*x+y*y<distance){best=node;distance=x*x+y*y}
  }
  return best;
}
function formationTarget(d,over){
  if(!over||d.pull)return null;
  const slot=battleSlot(d,over),src=catalog[d.entry];
  const bag=over.closest("#storeToggle,#trail button:first-child"),peer=over.closest(".tile");
  const type=decideInput("formation",{slot:slot&&slot!==d.node,fits:!d.node.group&&!d.keys&&desk.supports(src?.kind,lanes[slot?.dataset.kind]),
    field:d.field,bag,shelf:over.closest("#shelf"),peer,same:peer?.dataset.key===d.entry,
    compatible:peer&&!peer.group&&catalog[peer.dataset.key]?.kind===src?.kind});
  return type==="pass"?null:{type,node:slot||bag||peer||shelf,fi:floorIndex};
}
// 目标命中仍按静止的战位。偏移只作用在让位的纸张上。
function giveWay(d,t){
  const node=["deploy","swap"].includes(t?.type)&&t.node.dataset.key!==d.entry?t.node:null;
  const peer=node?.motion;
  if(d.peer!==peer){
    d.peer?.pose({yieldPose:null});
    d.peer=null;
  }
  if(!peer||peer.pile||reduced||tableFlights.has(node.dataset.key))return;
  const r=node.getBoundingClientRect(),end=centerRect(r);
  const from=d.seat||d.home||d.node;
  const start=d.path?{x:end.x+r.width*1.4,y:end.y+r.height*.5}:centerRect(from.getBoundingClientRect());
  const dx=start.x-end.x,dy=start.y-end.y;
  // 两张牌共用上一帧的积分起点，避免事件到帧回调之间的零头延迟让位。
  if(!d.peer)peer.time=(d.cargo||d.node.motion)?.time??performance.now();
  d.peer=peer;
  peer.pose({hover:false,yieldPose:{x:.23*dx-.12*dy,y:.23*dy+.12*dx,a:Math.sign(dy||dx)*.055}});
}
// 仅在规则层确认换位后接手让位牌。重建战位和仓库投影时保留它的速度。
function releasePeer(d,t){
  const peer=d.peer;
  if(!peer||peer!==t.node.motion)return;
  const key=t.node.dataset.key,layer=peer.layers[0],p=layer.pos;
  const r=t.node.getBoundingClientRect(),center=centerRect(r);
  const origin={x:center.x+(p?.x||0),y:center.y+(p?.y||0),w:p?.w||r.width,a:p?.a||0};
  const speed={...layer.vel};
  if(!d.path){
    const from=centerRect((d.seat||d.home||d.node).getBoundingClientRect());
    speed.x-=4*(from.y-origin.y);speed.y+=4*(from.x-origin.x);
  }
  d.landPeer=()=>{
    const dest=tableHome(key)||$("#storeToggle");
    const absorb=!dest.motion||!!dest.group;
    const stack=PaperStack.returnFrom(key,origin,dest,null,false,absorb);
    if(!stack)return;
    const back=stack.layers[0];
    stack.time=peer.time;
    back.vel=speed;back.pos.a=origin.a;
    back.body=layer.body;
    back.blend.long=layer.blend.long;
    if(!absorb)dest.classList.add("arriving");
    trackFlight(key,stack,true);
  };
}
function moveFormation(d,t){
  const src=catalog[d.entry],other=t.node.dataset.key;
  const card=t.type==="swap"?catalog[other]:src;
  const pos=+(t.type==="swap"?(d.seat||d.node):t.node).dataset.pos;
  const withdraw=t.type==="withdraw";
  const r=withdraw?game.uninstall(src.kind,src.uid):game.placeCard(card.kind,card.uid,pos,floorIndex);
  if(!r?.ok)return null;
  if(host?.rail&&(d.held||d.comparison)&&other&&other!==d.entry){
    if(d.held)releasePeer(d,t);
    const stock=t.type==="swap"?t.node:d.node;
    if(mode==="grid"&&stock.parentNode===grid&&!stock.group&&!working){
      const incoming=t.type==="swap"?d.entry:other;
      exchangeOrder=[...grid.children].filter(n=>catalog[n.dataset.key])
        .map(n=>n===stock?incoming:n.dataset.key);
    }
    // 静态手牌（含手动组）按原路径接回被换下的牌；查询组不改写。
    if(t.type==="deploy"&&(d.path||d.comparison)&&heldKeys().has(d.entry)&&!isPlaced(d.entry)){
      const swap=entries=>entries.map(e=>e===d.entry?other:
        Array.isArray(e.entries)?{...e,entries:swap(e.entries)}:e);
      hand={...hand,entries:swap(hand.entries)};save();
    }
  }
  clearPosition();invalidateInventory();renderFormation();
  const slot=formation.querySelector('[data-kind="'+card.kind+'"][data-pos="'+pos+'"]');
  const dest=t.type==="deploy"?slot:(!shelf.hidden&&grid.querySelector('[data-key="'+d.entry+'"]'))||t.node;
  const back=t.type==="swap"?slot:t.type==="deploy"&&other&&
    (formation.querySelector('[data-key="'+other+'"]')||grid.querySelector('[data-key="'+other+'"]'));
  if(back?.motion&&!d.landPeer&&!d.comparison){
    const end=centerRect(back.getBoundingClientRect());
    back.motion.travel(d.x-end.x,d.pointerY-end.y);
  }
  return dest;
}
