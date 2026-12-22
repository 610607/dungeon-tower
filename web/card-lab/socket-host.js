// 容器传入实例引用，按引擎的 do / cond / when 顺序提交。
const sockets=createSocketInteraction();
function socketHit(node,x,y,touch,aim,margin=0){
  const key=node?.dataset.key;
  if(!node||node.selectionPile||node.progress>.04&&!node.slotRows||node.back||node.turning||!desk.supports(catalog[key]?.kind,"host")||!catalog[key]?.pages?.length)return null;
  const hit=sockets.locate(node,displayCard(key),x,y,touch,aim,margin);
  if(!hit)return null;
  return {...hit,key,gear:catalog[key].uid,pos:hit.line.pos};
}
function socketTarget(d,over){
  // 整堆符文拖到孔上：不装，说一声。
  if(d.node?.group&&!catalog[d.entry]&&catalog[d.node.group.keys[0]]?.kind==="glyph"){
    const n=over.closest(".tile,.fullCard");
    if(!n||n===d.node||!socketHit(n,d.x,d.pointerY,d.touch))return null;
    if(decideInput("socket",{attach:true,pile:true,open:true,same:false})==="blocked"&&!d.pileTold){d.pileTold=true;notify(L.pileSocket)}
    return {node:n,type:"blocked"};
  }
  if(!desk.supports(catalog[d.entry]?.kind,"attach"))return null;
  // A rotated edge can sit just outside the hit polygon. Only extend the
  // lower rim into empty space within the same container, never through a card.
  const direct=over.closest(".tile,.fullCard");
  const margin=direct?0:d.touch?12:7;
  const nearby=margin&&document.elementFromPoint(d.x,d.pointerY-margin)?.closest(".tile,.fullCard");
  const node=direct||(nearby&&over.contains(nearby)?nearby:null);
  const hit=socketHit(node,d.x,d.pointerY,d.touch,d.socketAim,margin);
  if(!hit){
    d.socketAim=null;sockets.show(null);
    if(node?.group&&node!==d.node&&!node.closest(".spreadRow")&&catalog[node.dataset.key]?.pages?.length){
      if(dwell(d,node)==="reveal"){
        if(d.row&&!d.folded){spread.close(true,true);d.folded=true;return {node,type:"blocked"}}
        spread.open(node,true);d.revealed=true;
        return {node,type:"blocked"};
      }
    }else d.overPile=null;
    if(!d.path&&d.revealed&&node?.closest(".spreadRow"))return {node,type:"blocked"};
    return null;
  }
  d.overPile=null;
  if(d.touch&&!node.slotRows){
    const a=d.socketAim;
    if(a?.node!==node||!a.fine&&a.index!==hit.index)
      d.socketAim={...hit,current:hit.index,x:d.x,start:performance.now()};
    else if(!a.fine&&performance.now()-a.start>interactionGraph.timing.aim){a.fine=true;a.x=d.x}
  }
  const allowed=decideInput("socket",{attach:true,pile:false,open:hit.line.open,same:hit.line.rune?.uid===catalog[d.entry].uid})==="socket";
  sockets.show(node.slotRows?null:hit,allowed?displayCard(d.entry).card:undefined);
  const point=sockets.landing(hit);
  const snap=CardKit.snap(point,!node.slotRows,allowed);
  return {...hit,type:allowed?"socket":"blocked",snap};
}
function commitSocket(d,target){
  const g=catalog[d.entry],from=g.owner;
  if(d.pull&&!same(from,[d.pull.gear,d.pull.pos]))return false;
  const old=target?.line.rune?.uid;
  if(!game.transferGlyph({uid:g.uid,from:from||null,to:target?[target.gear,target.pos]:null,other:old??null}).ok)return false;
  if(old!=null){
    const key="glyph:"+old;
    const visible=[...document.querySelectorAll('.tile[data-key="'+key+'"]')].find(n=>n.getClientRects().length);
    const out=d.pull?sockets.landing(d.pull):null;
    PaperStack.returnFrom(key,sockets.landing(target),out?d.pull.node:visible||$("#types button:last-child"),out);
  }
  // 保持当前手牌路径、拨牌焦点和仓库滚动位置。已镶嵌的引用仍指向同一实体。
  invalidateInventory();
  for(const n of document.querySelectorAll(".tile")){
    if(!n.motion||n.motion.flight||n.motion.destination)continue;
    if(n.motion.layers.some(l=>[target?.gear,from?.[0]].includes(catalog[l.key]?.uid))){
      n.motion.init();n.motion.pose({hover:false});
    }
  }
  if(focusCards.length)details(true)
  if(target&&!reduced)flashSocket(target,displayCard(d.entry).card.glow);
  return true;
}

const pulses=new Map();
function flashSocket(hit,color){
  const start=performance.now(),k=hit.key;
  pulses.set(k,start);
  function frame(now){
    if(pulses.get(k)!==start)return;
    const step=Math.floor((now-start)/24);
    textures.delete(k);
    if(step<17){
      const {card,pages}=displayCard(k),canvas=el("canvas");
      const pulse={step,color,group:Math.floor(hit.index/3),slot:hit.index%3};
      painter(canvas)(card,"station",false,{pages,height:195,pulse});
      textures.set(k,canvas);requestAnimationFrame(frame);
    }else pulses.delete(k);
    for(const n of document.querySelectorAll(".tile")){
      if(n.dataset.key===k&&!n.motion.flight&&!n.motion.destination)n.motion.pose({});
    }
  }
  requestAnimationFrame(frame);
}

let chosen=null;
function selectCard(next){
  if(!next&&desk.choice.state==="idle"&&!chosen)return;
  if(!desk.choice.send(next?"select":"clear"))return;
  paintChoice(next);
}
function paintChoice(next){
  chosen?.node.setPreview?.();
  chosen?.node.classList.remove("chosen");
  chosen=next;
  const bar=$("#choice");bar.replaceChildren();bar.hidden=!next;
  if(!next)return;
  next.node.classList.add("chosen");
  next.node.setPreview?.(next.index);
  el("small",bar,displayCard(next.key).card.name+(next.line?" · "+[L.when,L.target,L.effect][next.index%3]:""));
  if(next.line?.rune)btn(bar,txt.out,releaseChosen);
  btn(bar,txt.cancel,()=>selectCard(null));
}
function releaseChosen(){
  const entry="glyph:"+chosen.line.rune.uid;
  session.activate("socket",{entry},{type:"release"});selectCard(null);
}
function cardTap(d,click){
  const {node,entry,grab,full}=d;
  if(!grab&&!full&&acceptSelection(d))return true;
  const detail=decideInput("detail",{full,back:node.back,corner:d.u>.77&&d.downY<.2,bottom:d.downY>.935,grab,expanded:node.progress>.1});
  if(detail==="flip"){node.flip();return true}
  if(detail==="collapse"){node.expand(false);return true}
  if(detail==="expand"){node.expand(true);return true}
  if(decideInput("anchor",{pair:full&&focusCards.length===2,body:d.downY==null||d.downY<.69,grab})==="anchor"){
    anchorCard(node);
    if(!desk.supports(catalog[entry]?.kind,"attach"))return true;
  }
  const hit=grab&&(!node.slotRows||d.u<.28||chosen&&!chosen.line)?grab:null;
  const glyph=!hit&&desk.supports(catalog[entry]?.kind,"attach");
  const next=hit||{node,key:entry};
  const intent=decideInput("socketTap",{hit,glyph,open:hit?.line.open,
    same:chosen&&chosen.key===next.key&&chosen.index===next.index,complement:chosen&&!!chosen.line!==!!next.line});
  if(intent==="normal")return false;
  if(intent==="blocked")return true;
  if(intent==="clear"){
    selectCard(null);if(glyph&&!full)dismiss(entry);return true;
  }
  if(intent==="attach"){
    const slot=hit||chosen,source=hit?chosen:next;
    if(!session.activate("socket",{entry:source.key},{...slot,type:"socket"}))notify(L.invalid);
    selectCard(null);return true;
  }
  if(glyph&&!full){
    click();
    if(!focusCards.some(c=>c.key===entry)||d.touch)return true;
  }
  selectCard(next);return true;
}
