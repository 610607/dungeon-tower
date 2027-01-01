// 手牌的编辑由 Rust 校验，只有成功返回的整棵树能替换当前布局。
const historyMoves=[];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function snapshot(group){
  return {name:label(group),entries:group.children?.length?group.children.map(snapshot):group.keys.slice()};
}
function notify(msg){
  const box=$("#notice");box.textContent=msg;box.hidden=false;
  clearTimeout(notify.timer);notify.timer=setTimeout(()=>box.hidden=true,1450);
}
function commitHand(op){return desk.write(()=>applyHand(op))}
// 只有静态手牌转移所有权。旧存档、预设、快捷上阵优先保留实战位置。
const returnedSeats=new WeakMap();
function reconcileSeats(){
  if(!host?.rail)return;
  const used=new Set(game.state.floors.flatMap(slotKeys));
  if(![...heldKeys()].some(k=>used.has(k)))return;
  function clean(entries){
    return entries.flatMap(e=>{
      if(typeof e==="string")return used.has(e)?[]:[e];
      if(!Array.isArray(e.entries))return [e];
      const rest=clean(e.entries);
      return rest.length<2?rest:[{...e,entries:rest}];
    });
  }
  hand={...hand,entries:clean(hand.entries)};handTree=null;save();
  return true;
}
function applyHand(op){
  const r=moveCards({labels:book.labels,hand,compact:true,...op});
  if(!r.ok){if(!host?.rail||!drag)notify(L[r.err]||L.error);return null}
  if(same(hand,r.hand))return null;
  const leaving=[];
  if(host?.rail){
    const held=heldKeys(r.hand.entries);
    game.state.floors.forEach((floor,fi)=>{
      for(const seat of seats(floor))if(held.has(seat.key))leaving.push({...seat,fi});
    });
    const done=[];
    for(const seat of leaving){
      if(!game.uninstall(seat.kind,catalog[seat.key].uid)?.ok){
        for(const s of done)game.placeCard(s.kind,catalog[s.key].uid,s.i,s.fi);
        return null;
      }
      done.push(seat);
    }
    returnedSeats.set(hand,leaving);
  }
  if(host?.rail)runeUndo.length=0;
  historyMoves.push(hand);
  if(historyMoves.length>32)historyMoves.shift();
  hand=r.hand;handTree=r.tree;
  if(leaving.length){invalidateInventory();renderFormation()}
  if(multi.active&&op.batch){if(!drag)multi.clear()}
  else if(multi.active)multi.reconcile();

  showDock();save();
  return r;
}
function undoHand(){if(tableRail.canUndo())return desk.write(restoreHand)}
function restoreHand(){
  const old=historyMoves.pop();if(!old)return;
  hand=old;handTree=null;
  const seatsBack=returnedSeats.get(old)||[];
  for(const s of seatsBack){
    const floor=game.state.floors[s.fi],card=catalog[s.key];
    if(floor&&card&&!isPlaced(s.key)&&!seats(floor).find(x=>x.seat===s.seat)?.key)
      game.placeCard(s.kind,card.uid,s.i,s.fi);
  }
  if(seatsBack.length){invalidateInventory();renderFormation()}
  if(multi.active)multi.reconcile();
  showDock();save();
}
function add(entry){
  const result=commitHand({entry,to:[]});
  if(result){
    const b=dock.querySelector('[data-entry="'+result.at+'"]');
    b?.scrollIntoView({block:"nearest",inline:"nearest"});
    b?.motion?.travel(0,-58,-.12);
  }
}
function showDock(){
  reconcileSeats();
  if(dock.contains(spread.snapshot()?.base))spread.close();
  if(!handTree&&!project())throw Error(L.error);
  const old=new Map([...dock.children].filter(x=>x.identity).map(b=>[b.identity,centerRect(b.getBoundingClientRect())]));
  const prev=dock.scrollLeft;
  dock.replaceChildren();
  const node=handTree;
  for(const child of node.children){
    const entry=hand.entries[child.index],key=child.keys[0],manual=Array.isArray(entry.entries);
    let b;
    if(key){
      // 层级与封面来自同一份有序引用，显示名称不参与选择实例。
      b=tile(dock,key,child.card?null:child);
    }
    else{
      b=el("button",dock,null,"tile pile vacant");
      el("span",b,child.name);
    }
    b.dataset.entry=child.index;b.identity=JSON.stringify(entry);
    if(manual)b.dataset.accept=child.index;
    if(!manual&&!child.card)b.classList.add("live");
    bind(b,entry,()=>child.card?activateCard(b,node.keys):spread.toggle(b),child.index);
  }
  const gap=el("div",dock,null,"vacant");
  gap.setAttribute("aria-hidden","true");
  dock.scrollLeft=prev;markFocus();
  paintMarks();
  arcHand();
  if(host?.rail&&showDock.last!==hand){
    showDock.last=hand;
    if(!onPlans()&&trail.length)renderStore();
  }
  if(host?.rail)tableRail.draw();
  for(const b of dock.children){
    if(!b.motion)continue;
    const r=centerRect(b.getBoundingClientRect()),start=old.get(b.identity);
    if(r.x>innerWidth+80||r.x< -80)continue;
    if(start)b.motion.travel(start.x-r.x,start.y-r.y);
  }
}
session.registerContainer("socket",{
  childTarget:true,
  resolve(d,over){
    if(!over)return null;
    const hit=socketTarget(d,over);
    if(hit)return hit;
    if(!d.pull)return null;
    if(d.pull&&!runeFan.hidden){
      return runeFan.contains(over)?{type:"release",node:runeFan}:null;
    }
    const store=over.closest("#formation")?null:over.closest("#dock,#shelf");
    const action=decideInput("release",{store:!!store&&!over.closest(".fullCard"),field:!!over.closest("#formation"),card:!!over.closest(".tile,.fullCard")});
    return action==="release"?{type:"release",node:store||shelf}:null;
  },
  preview(d,t){
    previewExchange(d,t);
    if(d.highlight!==t.node)d.highlight?.setPreview?.();
    d.highlight=t.node;
    t.node.setPreview?.(t.index,t.type==="socket"?displayCard(d.entry).card:null);
  },
  leave(d){
    runeMotion.leave(d);
    if(d.runeFlight&&runeMotion.machine.state==="preview")runeMotion.send("leave");
    if(d.exchange){d.exchange="cancel";delete runeFan.dataset.preview}
    if(d.pull)d.pull.node.setOrigin?.(d.pull.index,null);
    d.highlight?.setPreview?.();sockets.show(null);
  },
  commit:(d,t)=>commitSocket(d,t.type==="release"?null:t)
});
session.registerContainer("shelf",{resolve:resolveBookmark,commit:bookmark});
session.registerContainer("formation",{resolve:(d,over)=>formationTarget(d,over),commit:(d,t)=>moveFormation(d,t)});
session.registerContainer("unselect",{
  resolve(d,over){
    if(!over||!d.extract&&!d.batch)return null;
    const background=over.closest("#storeToggle,#trail button:first-child")||
      shelf.contains(over)&&!over.closest("[data-tool],.spreadRow,#formation,input,dialog,.selectionBar");
    const type=decideInput("unselect",{background,single:d.extract,batch:d.batch});
    return type==="pass"?null:{type,node:shelf};
  },
  commit:returnLanding
});
session.registerContainer("return",{resolve:returnTarget,commit:releaseHand});
session.registerContainer("collection",{resolve:collectionTarget,commit:moveReference});
session.registerContainer("work",{
  childTarget:true,resolve:(d,p)=>workTarget(d,p),commit:(d,t)=>workDrop(d,t),
  preview:(d,t)=>hintWork(d,t),leave:()=>clearHint()
});
session.registerContainer("leafSocket",foldingDeck.socket);
session.setRoutes(cardSource,cardRoutes);
function collectionTarget(d,over){
  if(!runeFan.hidden&&runeFan.contains(d.node))return null;
  if(!over||d.field&&(!host?.rail||!dock.contains(over)))return null;
  const other=over.closest("#grid .tile"),b=over.closest("[data-entry]");
  const r=b?.getBoundingClientRect();
  // 停出来的那一堆：member 是里面的一张，gap 是空隙和堆底。
  const opened=d.revealed?spread.snapshot():null,inRow=!!opened&&!!(over.closest(".spreadRow")||over.closest(".tile")===opened.base);
  const inner=inRow?over.closest(".spreadRow>.tile"):null,member=inner!==d.node?inner:null;
  const nested=inRow&&opened.base.dataset.accept!=null&&!opened.branch;
  const type=decideInput("collection",{
    member:!!member,gap:inRow&&!inner,nested,
    rim:socketHit(over.closest(".tile"),d.x,d.pointerY,d.touch),
    other:other&&other!==d.node&&!spread.owns(other),batch:d.batch,path:d.path,chest:d.node.dataset.tool==="pack",
    same:(member||other)&&same((member||other).entry,d.entry),dock:dock.contains(over),
    center:r&&b!==d.node&&Math.abs(d.x-r.left-r.width/2)<r.width*.26&&d.pointerY<r.bottom-17,
    selected:d.batch&&b&&multi.contains(b),single:typeof b?.entry==="string",pile:b?.dataset.accept!=null
  });
  if(type==="pass")return null;
  if(type==="blocked")return {type,node:over.closest(".tile")};
  if(type==="compose")return {type,node:inRow?member||opened.base:other,to:[]};
  if(inRow&&type==="inside"){
    // 按视觉方向确定插入边。
    const peers=[...opened.base.isConnected?opened.row.children:[]],box=member?.getBoundingClientRect();
    return {type,node:member||opened.base,to:[+opened.base.dataset.accept],at:member?peers.indexOf(member)+Number((d.x>box.left+box.width/2)===!!host?.rail):0};
  }
  if(type==="pair")return {type,node:b,to:[],at:+b.dataset.entry,pair:b.getAttribute("aria-label")};
  if(type==="inside")return {type,node:b,to:[+b.dataset.accept],at:0};
  let at=hand.entries.length;
  for(const item of dock.querySelectorAll("[data-entry]")){
    const r=item.getBoundingClientRect();
    if(d.x<r.left+r.width/2){at=+item.dataset.entry;break}
  }
  return {type,to:[],at,node:dock};
}
function markTarget(target){
  const prev=document.querySelector(".receiving");
  if(prev&&prev!==target?.node)prev.classList.remove("receiving");
  target?.node.classList.add("receiving");
  for(const b of dock.children){
    if(!b.motion||b===drag?.node)continue;
    const receiving=["pair","inside","appendPlan","reorder"].includes(target?.type)&&target.node===b;
    const shift=target?.type==="place"?(+b.dataset.entry<target.at?-6:6):0;
    if(b.motion.receiving!==receiving||b.motion.shift!==shift)b.motion.pose({receiving,shift});
  }
  const marker=$("#marker");marker.hidden=target?.type!=="place";
  if(!marker.hidden){
    const b=dock.querySelector('[data-entry="'+target.at+'"]')||dock.querySelector(":scope > .vacant:last-of-type");
    CardKit.present.layout.marker(marker,dock,b);
  }
}
// 预览不写入路径。松手时仍由 session 对实例和落点重新验收。
function tablePose(d,t){
  if(!host?.rail||!t||d.pull||d.snap||d.folio||d.batch||d.runeFlight)return null;
  if(t.type==="deploy"){
    const r=t.node.getBoundingClientRect();
    return {...centerRect(r),w:t.node.offsetWidth,a:0};
  }
  const handTarget=["place","pair","inside","compose"].includes(t.type);
  if(!handTarget&&!["remove","withdraw","swap"].includes(t.type))return null;
  const sample=handTarget?dock.querySelector(":scope>.tile"):grid.querySelector(":scope>.tile");
  const w=sample?.offsetWidth||(handTarget?handMeasure.offsetWidth:d.width);
  if(!w)return null;
  const native=CardKit.present.layout.carry(d,t,w,dock,sample,handTarget);
  if(native)return native;
  const x=d.x+(.5-d.u)*w,y=d.pointerY+(t.type==="swap"?(.5-d.downY)*w*1.36:0)-(d.touch?18:0);
  if(!handTarget)return {x,y,w,a:0};
  const r=dock.getBoundingClientRect();
  const peer=t.type==="place"?null:t.node;
  return {x:peer?centerRect(peer.getBoundingClientRect()).x:sample?clamp(x,r.left+w/2,r.right-w/2):centerRect(r).x,
    y:Math.min(innerHeight-w*.68-6,r.top+w*.68+10),w,a:0};
}
const handMeasure=el("span",$("#bench"));
handMeasure.className="handMeasure";
function previewCarry(d,over){
  const prev=d.target,target=session.preview(d,over);
  d.tablePose=tablePose(d,target);
  if(host?.rail)giveWay(d,target);
  if(target?.node!==prev?.node||target?.at!==prev?.at||target?.type!==prev?.type)markTarget(target);
}
function aim(d){
  if(d!==drag||!d.held)return;
  const bounds=dock.getBoundingClientRect();
  if(d.pointerY>bounds.top&&d.pointerY<bounds.bottom){
    const delta=d.x<bounds.left+24?-1:d.x>bounds.right-24?1:0;
    if(delta)dock.scrollLeft+=delta*7;
  }
  const over=document.elementFromPoint(d.x,d.pointerY);
  revealFormation(d,over);
  dwellPile(d,over);
  previewCarry(d,over);
  // 符文预览在本拍牌身绘制完毕后交接，下一拍同时替换原槽和目标词条。
  if(d.runeFlight)CardKit.present.after(()=>aim(d));
  else CardKit.present.frame(()=>aim(d));
}
// 停在牌堆上多久了，照决策表 dwell。手一挪就重新计时。
function dwell(d,node){
  if(d.overPile!==node||Math.hypot(d.x-d.restX,d.pointerY-d.restY)>6){
    d.overPile=node;d.restX=d.x;d.restY=d.pointerY;d.since=performance.now();
  }
  return decideInput("dwell",{pile:!!node?.group,own:spread.owns(node),rested:performance.now()-d.since>interactionGraph.timing.reveal});
}
// 单张符文在 socketTarget 里查同一张表，这里管其余的牌。
function dwellPile(d,over){
  if(d.pull||d.folio||desk.supports(catalog[d.entry]?.kind,"attach"))return;
  const node=over?.closest(".tile");
  if(!node?.group||node===d.node||node.closest(".spreadRow,#formation,.lootTray,#multi")){d.overPile=null;return}
  if(dwell(d,node)!=="reveal")return;
  if(d.row&&!d.folded){spread.close(true,true);d.folded=true}
  spread.open(node,true);d.revealed=true;
}
// 落位、仓库重排好以后，把刚才抽牌的那一堆重新摊开。
function reopenPile(keys,inDock){
  let tries=0;
  const timer=setInterval(()=>{
    if(++tries<40&&(drag||["input","carry","trade"].some(m=>desk[m].state!=="idle")))return;
    clearInterval(timer);
    if(tries>=40||spread.active||focusCards.length||loot.active)return;
    const node=[...(inDock?dock:grid).querySelectorAll(":scope>.pile")].find(n=>n.group?.keys.some(k=>keys.includes(k)));
    if(node)spread.toggle(node);
  },60);
}
function lift(d){
  const lifted=interactionGraph.take(desk.registry,desk,d.batch||d.extract);
  if(!lifted)return;
  const resumePose=tableFlights.get(d.entry)?.stack.interrupt();
  d.held=true;host?.carrying?.(true);
  const view=spread.snapshot();
  d.prior={pile:view,pileKeys:view?.base.group?.keys.slice()||[],pileDock:!!view?.base.closest("#dock"),choice:chosen,top:shelfRange.position,left:dock.scrollLeft,
    fieldHidden:formation.hidden,faces:[]};
  if(d.folio)d.folio.lift(d);
  if(chosen)paintChoice(null);
  hidePreview();
  if(desk.supports(catalog[d.entry]?.kind,"attach"))for(const card of document.querySelectorAll("#read .fullCard")){
    if(card.back&&card!==d.node&&catalog[card.dataset.key]?.pages){d.prior.faces.push(card);card.flip()}
  }
  sockets.show(null);
  if(desk.supports(catalog[d.entry]?.kind,"attach")){
    if(!runeFan.hidden){
      d.resumeRune=runeMotion.stop(d.entry);runeMotion.send("lift");d.runeFlight=true;
    }
    showReceivers(true);
  }
  if(!d.row&&!d.folio&&!d.full&&!d.pull&&!runeFan.contains(d.node))spread.close();
  dock.classList.add("carrying");
  shelf.classList.toggle("selectingDrop",!!(d.batch||d.extract));
  if(d.batch&&!d.node.selectionPile){
    const proxy=el("div",document.body,null,"tile socketSource"),r=d.node.getBoundingClientRect();
    CardKit.present.layout.origin(proxy,r);
    const keys=[d.node.dataset.key,...d.keys.filter(k=>k!==d.node.dataset.key)];
    proxy.dataset.key=d.node.dataset.key;
    if(d.node.dataset.mark)proxy.dataset.mark=d.node.dataset.mark;
    if(d.node.dataset.pick)proxy.dataset.pick=d.node.dataset.pick;
    d.cargo=new PaperStack(proxy,keys.slice(0,4),true);
    d.cargo.lift(d);proxy.remove();
  }else if(d.pull||d.full||d.folio){
    const source=tile(document.body,d.entry);
    source.classList.add("socketSource");
    const w=d.pull?36:d.node.offsetWidth;
    const r=d.node.getBoundingClientRect();
    CardKit.present.layout.origin(source,r,w,d.pull?{x:d.start,y:d.y}:null);
    d.cargo=source.motion;d.width=d.folio?dock.querySelector(".tile")?.offsetWidth||88:62;
    d.cargo.lift(d);
    if(d.pull){d.cargo.layers[0].blend.t=1;d.pull.node.setOrigin?.(d.pull.index,null)}
    source.remove();
  }else if(d.node.motion)d.node.motion.lift(d);
  else d.node.classList.add("taken");
  if(d.title){
    d.cargo.leaveDetail(d.node);
    if(d.armedFrame!=null)d.cargo.time=d.armedFrame;
    d.field=formation;
    d.seat=formation.querySelector('[data-key="'+d.entry+'"]');
    d.seat?.classList.add("arriving");
    readout.hidden=true;detailNav.hidden=true;
    if(view)view.row.hidden=true;
    host.detail?.(false);
    d.width=d.seat?.offsetWidth||d.width;
  }
  if(resumePose&&d.node.motion)d.node.motion.layers[0].pos=resumePose;
  if(d.resumeRune){
    const layer=(d.cargo||d.node.motion).layers[0];
    Object.assign(layer,d.resumeRune);
  }
  // 抽牌后腾出整桌。保留捕获指针的节点，直到松手。
  if(d.row&&!d.pull&&!d.node.planId){
    spread.close(false,true);d.folded=true;
  }
  if(!d.folio&&runeFan.hidden)showFloatingTools(d);
  aim(d);
}
function moveReference(d,target){
    if(d.batch)return applyHand({batch:d.batch,to:target.to,at:target.at,pair:target.pair});
    const source=d.path?{from:d.path}:{entry:d.entry};
    if(target.type==="compose"){
      const base=target.node.entry;
      source.entry=base.entries?{...base,entries:[d.entry,...base.entries]}:
        {name:target.node.getAttribute("aria-label"),entries:[base,d.entry]};
    }
    return applyHand({...source,to:target.to,at:target.at,pair:target.pair});
}
function settleCarryView(d,outcome){
  const prior=d.prior;
  const view=prior.pile;
  if(d.revealed&&(!outcome||outcome.target?.type==="compose")&&spread.snapshot()?.base!==view?.base)spread.close(true);
  if(!outcome&&prior.fieldHidden&&!formation.hidden)closeFormation();
  const restore=view?.base.isConnected&&(!view.branch?.plan||planById(view.branch.plan.id)===view.branch.plan);
  const selected=prior.choice;
  const selectable=selected?.node.isConnected&&selected.node.dataset.key===selected.key;
  const result=interactionGraph.settleCarry(desk.registry,desk,!!outcome,restore,selectable);
  if(result?.reopen&&decideInput("resumePile",{
    formation:host?.rail&&outcome?.target.container==="formation",
    fromRow:!!d.row,revealed:d.revealed,placed:outcome.target?.type==="place"
  })==="reopen")reopenPile(prior.pileKeys.filter(k=>k!==d.entry),prior.pileDock);
  if(!result||outcome)return;
  shelfRange.position=prior.top;dock.scrollLeft=prior.left;
  if(result.restore)spread.restore(view);
  if(result.selected)paintChoice(selected);
  for(const card of prior.faces)if(card.isConnected&&!card.back)card.flip();
}
function finishDrag(commit=false){
  const d=drag;if(!d)return;
  if(desk.input.state==="armed")d.node.motion?.pose({hover:false});
  clearTimeout(d.contextTimer);
  clearTimeout(d.timer);if(d.held||d.axis)hidePreview();
  if(d.axis==="browse"||d.axis==="track")browse.stop();
  if(d.axis==="fold")d.node.expand(commit===true?d.node.progress>.5:foldGroup.expanded);
  const outcome=commit===true&&d.held?session.commit(d,document.elementFromPoint(d.x,d.pointerY)):null;
  if(!outcome)session.cancel(d);
  if(d.peer)giveWay(d,null);
  if(d.exchange)delete runeFan.dataset.preview;
  d.pull?.node.setOrigin?.();
  d.outcome=outcome;
  const target=outcome?.target;clearFloatingTools();
  sockets.show(null);markTarget(null);drag=null;showReceivers(false);
  dock.classList.remove("carrying");host?.carrying?.(false);
  shelf.classList.remove("selectingDrop");
  if(d.node.hasPointerCapture(d.id))d.node.releasePointerCapture(d.id);
  if(!d.held)return;
  if(host?.rail)queueMicrotask(()=>{
    syncSeats();
    d.landPeer?.();
    if(target?.type==="swap"){
      const home=tableHome(d.entry),stack=tableFlights.get(d.entry)?.stack;
      if(home?.motion&&stack&&home!==stack.destination){
        stack.destination?.classList.remove("arriving");
        stack.destination=home;stack.absorb=!!home.group;
        if(!stack.absorb)home.classList.add("arriving");
      }
    }
  });
  if(commit===true&&(!outcome||target?.type==="blocked"))tableRail.reject(d.node);
  if(d.folio)d.folio.release(d,outcome);else multi.finish(d,outcome);
  let dest=d.node,absorb=false,point=null;
  if(d.folded)d.row.remove();
  if(target?.type==="socket"||target?.type==="release"){
    if(outcome){
      dest=target.type==="socket"?(d.runeFlight?focusCards[0].node:target.node):fanDestination(d.entry)||dock;
      if(target.type==="socket")point=sockets.landing(target);
      absorb=true;
    }
  }else if(outcome?.result?.landing){dest=outcome.result.landing;absorb=true}
  else if(target?.type==="bookmark"){dest=target.node;absorb=true}
  else if(target?.type==="remove"||target?.container==="unselect"){
    ({dest,point=null}=outcome.result);absorb=true;
  }else if(target?.container==="formation"){
    dest=outcome.result;absorb=dest?.dataset.key!==d.entry||!!dest.group;
    if(!absorb)dest.classList.add("arriving");
  }else if(target&&target.type!=="blocked"){
    const result=outcome.result;
    if(result){
      const nested=target.type==="inside";
      const index=nested?result.to.at(-1):result.at;
      dest=dock.querySelector('[data-entry="'+index+'"]')||dock.querySelector(":scope > .vacant:last-of-type");
      absorb=nested||["pair","compose"].includes(target.type);
      dest.scrollIntoView({block:"nearest",inline:"nearest"});
      if(!absorb&&dest.motion)dest.classList.add("arriving");
    }
  }
  if(host?.rail&&["withdraw","swap","remove"].includes(target?.type)&&!d.batch){
    dest=tableHome(d.entry)||$("#storeToggle")||dest;
    point=null;absorb=!dest?.motion||!!dest.group;
    if(!absorb)dest.classList.add("arriving");
  }
  if(d.row&&!d.folded&&target&&target.type!=="blocked")spread.close();
  // A review ticket accepts a proposal, not the underlying mutation.
  const pending=outcome&&desk.gate.afterDecision(ok=>settleCarryView(d,ok?outcome:null));
  if(!pending)settleCarryView(d,outcome);
  if(d.revealed&&outcome)spread.schedule();
  if(d.folded&&dest===d.node){dest=d.home;absorb=true}
  if(d.title){
    d.seat?.classList.remove("arriving");
    readout.hidden=false;detailNav.hidden=false;
    if(d.prior.pile)d.prior.pile.row.hidden=false;
    host.detail?.(true);
    if(outcome&&target.type!=="blocked")dismiss(null,true);
    else{
      const p=d.cargo.layers[0].pos;
      d.cargo.interrupt();
      spread.layout();
      d.node.arrive({left:p.x-p.w/2,top:p.y-p.w*.68,width:p.w,height:p.w*1.36},d.cargo.layers[0].vel,d.cargo.time);
      return;
    }
  }
  if(d.cargo&&d.folio){d.cargo.land(dest,absorb||!outcome);return}
  if(d.runeFlight){
    const stack=d.cargo||d.node.motion;
    if(!outcome){
      runeMotion.send("cancel");
      if(d.pull){dest=d.pull.node;point=sockets.landing(d.pull)}
    }
    if(stack){
      stack.land(dest,true,point);
      if(dest!==d.node||d.pull)runeMotion.land(d.entry,stack,dest);
    }
    return;
  }
  if(host?.rail&&!d.batch&&!d.pull&&(d.node.motion||d.title)&&typeof d.entry==="string"){
    const stack=d.cargo||d.node.motion;
    stack.alignedLanding=!!d.tablePose;
    stack.land(dest,absorb,point);
    trackFlight(d.entry,stack,!!outcome&&target.type!=="blocked");
    return;
  }
  if(d.cargo){dest?.classList.remove("arriving");d.cargo.land(dest,true,point||(!outcome&&d.pull?sockets.landing(d.pull):null));return}
  if(d.node.motion)d.node.motion.land(dest,absorb||!!d.batch,point);
  else d.node.classList.remove("taken");

}
const browse=createCardBrowse({
  stride:row=>clamp(row.firstElementChild.offsetWidth*.85,46,96),
  change:delta=>{
    const c=candidate();
    if(!c)return;
    cycle(c,delta);
  },
  show(node,bounds){
    const a=$("aside");a.classList.add("touchPeek");a.replaceChildren();
    if(!catalog[node.dataset.key])return;
    sheet(a,node.dataset.key);a.hidden=false;
    CardKit.present.layout.preview(a,bounds,true);
  },
  clear:hidePreview
});
function bind(node,entry,click,index=null,folio=null){
  node.entry=entry;
  return session.bind(node,entry,{
    cancel:finishDrag,
    activate(){if(folio)return click();if(tableRail.tap(node,click))return;if(multi.tap(node,{},click))return;if(!cardTap({node,entry,full:!!node.flip},click))click()},
    down(e){
      if(folio&&!folio.allow(e,node))return;
      if(folio&&e.pointerType==="mouse")e.preventDefault();
      const grab=socketHit(node,e.clientX,e.clientY,e.pointerType!=="mouse",null,0,true);
      const full=!!node.flip;
      if(node.turning)return;
      const r=node.getBoundingClientRect(),u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height;
      const pull=grab?.line.rune&&(grab.phrase||!node.slotRows||u<.28)?grab.line.rune:null;
      hidePreview();
      const d=drag=session.begin(node,e,{node,entry,index,folio,full,grab,u,downY:v,progress:node.progress,field:node.dataset.kind&&node.closest("#formation"),start:e.clientX,y:e.clientY,x:e.clientX,pointerY:e.clientY,
        row:node.closest(".spreadRow"),home:node.home,path:handPath(node,index),touch:e.pointerType!=="mouse",width:node.offsetWidth,id:e.pointerId,
        top:shelf.scrollTop,left:dock.scrollLeft});
      if(!d)return;
      d.title=host?.rail&&full&&!pull&&!grab&&!node.back&&v<.19&&focusCards.length===1&&!foldGroup.expanded&&isPlaced(entry);
      // 标题提牌时才创建飞行纸张。沿用按下期间的帧时钟，让主牌与目标从同一帧积分。
      if(d.title)CardKit.present.frame(function track(now){
        if(d!==drag||d.held)return;
        d.armedFrame=now;
        CardKit.present.frame(track);
      });
      d.multiKey=e.ctrlKey||e.metaKey;
      if(!folio)multi.attach(d);
      if(pull){
        d.entry="glyph:"+pull.uid;d.pull=grab;d.index=null;
      }

      const facts={folio:!!folio,touch:d.touch,rim:!!grab,rows:!!node.slotRows,rail:d.row?.classList.contains("rail"),
        full,pull,batch:d.batch,extract:d.extract,temporary:node.selectionPile};
      const hold=decideInput("hold",facts);
      if(decideInput("context",facts)==="menu"){
        d.contextTimer=setTimeout(()=>{
          if(d===drag&&!d.axis)menu.open(node,d.pull,true);
        },interactionGraph.timing.menu);
      }
      if(menu.resume===node){menu.resume=null;d.resume=true;clearTimeout(d.contextTimer);return}
      if(hold==="scrub"){
        d.timer=setTimeout(()=>{
          if(d!==drag)return;
          d.scrub={...grab,x:d.start,current:grab.index,fine:true};
          sockets.show(d.scrub);
        },interactionGraph.timing.scrub);
      }else if(hold==="arm")d.timer=setTimeout(()=>{
        if(d===drag&&desk.input.send("arm"))node.motion?.pose({hover:true});
      },interactionGraph.timing.arm);
    },
    move(e,d){
      const dx=e.clientX-d.start,dy=e.clientY-d.y;
      const timing=interactionGraph.timing;
      const slop=!host?.rail?timing.slop:d.grab||runeFan.contains(node)?timing.runeSlop:
        d.title||lanes[catalog[d.entry]?.kind]?timing.cardSlop:timing.slop;
      if(Math.hypot(dx,dy)<slop&&!d.held&&!d.axis)return;
      clearTimeout(d.contextTimer);
      if(menu.active)menu.close();
      if(d.resume&&!d.held&&!d.axis){d.resume=false;lift(d)}
      if(d.scrub){
        if(Math.abs(dy)<interactionGraph.timing.pull){
          const hit=socketHit(node,e.clientX,d.y,true,d.scrub);
          if(hit){d.grab=hit;sockets.show(hit)}
          return;
        }
        d.scrub=null;sockets.show(null);
        const rune=d.grab.line.rune;
        if(!rune){d.axis="ignore";return}
        d.pull=d.grab;d.entry="glyph:"+rune.uid;d.index=null;
      }
      clearTimeout(d.timer);
      if(!d.axis&&!d.held){
        const row=d.row;
        let intent=decideInput("gesture",{
          title:d.title,folio:!!folio,strip:folio?.strip,armed:desk.input.state==="armed",rim:d.grab,pull:d.pull,full:d.full,rail:row?.classList.contains("rail"),
          horizontal:Math.abs(dx)>Math.abs(dy),bottom:d.downY>.86,body:d.downY<.8,pages:catalog[entry]?.pages,
          back:node.back,field:d.field,temporary:node.selectionPile,row,touch:d.touch,pile:node.group,
          track:!row?.panX||Math.abs(dx)>3*Math.abs(dy),pannable:row?.panX||row?.panY,indexed:index!=null,
          verticalScroll:shelf.scrollHeight>shelf.clientHeight,horizontalScroll:dock.scrollWidth>dock.clientWidth
        });
        if(runeFan.contains(node)){
          intent=decideInput("runeGesture",{touch:d.touch,horizontal:Math.abs(dx)>Math.abs(dy)})==="scroll"?"fan":"lift";
          d.left=runeFan.scrollLeft;
        }
        if(intent==="rail")intent=railGesture(dx,dy);
        if(intent==="pending")return;
        if(intent==="lift"){d.x=e.clientX;d.pointerY=e.clientY;lift(d)}
        else if(desk.input.send("pan")){
          d.axis=intent;
          if(intent==="strip")d.left=folio.strip.scrollLeft;
          if(intent==="rim")sockets.show(d.grab);
          if(intent==="track"||intent==="browse")browse.start(row,d.start,d.y,intent==="browse");
          if(intent==="row"){d.left=row.scrollLeft;d.top=row.scrollTop}
        }
      }
      if(d.axis==="strip")folio.strip.scrollLeft=d.left-dx;
      if(d.axis==="fold")foldGroup.scrub(d.progress+dy/90);
      if(d.axis==="browse"||d.axis==="track")browse.move(e.clientX,e.clientY);
      if(d.axis==="row")d.row.scrollTo(d.row.panX?d.left-dx:0,d.row.panY?d.top-dy:0);
      if(d.axis==="shelf")shelf.scrollTop=d.top-dy;
      if(d.axis==="fan")runeFan.scrollLeft=d.left-dx;
      if(d.axis==="dock")dock.scrollLeft=d.left-dx;
      d.x=e.clientX;d.pointerY=e.clientY;
      // 在本帧纸张积分前同步命中，防止快速跨位时落后一帧。
      if(host?.rail&&d.held&&!d.pull&&!d.runeFlight&&!d.folio&&!d.batch&&lanes[catalog[d.entry]?.kind]){
        previewCarry(d,document.elementFromPoint(d.x,d.pointerY));
      }
    },
    up(e,d){
      d.x=e.clientX;d.pointerY=e.clientY;
      if(desk.actions.state==="pressed"){desk.actions.send("release");finishDrag();return}
      if(d.resume){finishDrag();return}
      const stopped=d.axis==="track"?browse.finish():null;
      finishDrag(true);
      if(folio){if(!d.held&&!d.axis)click();return}
      if(d.held&&!d.outcome&&!d.batch&&!d.pull&&node.dataset.tool){
        const over=document.elementFromPoint(d.x,d.pointerY);
        const act=decideInput("letGo",{self:over?.closest(".tile")===node,near:Math.hypot(d.x-d.start,d.pointerY-d.y)<interactionGraph.timing.pull,
          chest:node.dataset.tool==="pack",shelf:!!over?.closest("#shelf")&&!over.closest("#formation")});
        if(act==="tap")click();
        return;
      }
      if(!d.held&&!d.axis&&d.field&&statusLeaf.tap(node,e))return;
      if(!d.held&&!d.axis&&handRest.peeked&&dock.contains(node))return;
      if(!d.held&&!d.axis&&!d.grab){
        if(tableRail.tap(node,click))return;
        if(multi.tap(node,d,click))return;
      }
      if(stopped&&(!multi.active||stopped.home?.selectionPile))session.activateView(stopped);
      else if(d.axis==="cycle"&&Math.abs(d.x-d.start)>interactionGraph.timing.cycle)cycle(focusCards.find(c=>c.node===node),Math.sign(d.start-d.x));
      else if(!d.held&&!d.axis&&!cardTap(d,click))click();
    }
  });
}

const pileMotion=host?.rail?desk.registry.bind("pileMotion"):null;
const spread=createSpread({
  pileMotion,
  machine:desk.pile,
  topInset:()=>readout.hidden?shelfRange.covered:0,
  bottomInset:base=>readout.hidden&&!dock.contains(base)?shelfRange.fade:0,
  hostFor:(parent,single,branch)=>branch?.comparison?shelf:host?.rail&&parent===dock?document.body:parent.id==="multi"||formation.contains(parent)||loot.owns(parent)?shelf:single?parent:parent.parentElement,
  singleRow:(parent,branch)=>!branch?.comparison&&(parent===dock||parent.dataset.row==="single"),inset:()=>readout.hidden?0:Math.max(1,readout.getBoundingClientRect().bottom-shelf.getBoundingClientRect().top),
  blocked:()=>!!drag||menu.active,hidePreview,
  render(row,base,branch){
    const group=branch?.group||base.group,items=(branch?.entry||base.entry).entries;
    const source=branch?.source||(dock.contains(base)&&items?[+base.dataset.entry]:null);
    const children=group.children?.length?group.children:
      group.keys.map((card,index)=>({card,keys:[card],index}));
    const visualKeys=group.keys.slice().reverse();
    for(const [offset,child] of children.entries()){
      const key=child.keys[0];if(!key)continue;
      const i=child.index??offset,entry=items?.[i]??child.card??snapshot(child);
      const b=tile(row,key,child.card?null:child);
      b.home=base;
      if(branch?.plan){
        b.planId=branch.plan.id;b.planIndex=i;
        if(towerPlan(branch.plan)){
          b.dataset.floor="B"+(i+1);
          b.setAttribute("aria-label",b.dataset.floor+" "+b.getAttribute("aria-label"));
          b.motion.refreshFace();
        }
      }
      if(source&&items)b.source=source.concat(i);
      bind(b,entry,()=>{
        if(child.card)activateCard(b,visualKeys);
        else spread.toggle(base,{group:child,entry,source:b.source});
      },b.source?i:null);
      unread.draw(b);
    }
    if(!row.classList.contains("rail")&&!focusCards.length)unread.spreadOpen(row);
    markFocus();
  }
});
