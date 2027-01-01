// 容器传入实例引用，按引擎的 do / cond / when 顺序提交。
const sockets=createSocketInteraction();
function socketHit(node,x,y,touch,aim,margin=0,press=false){
  // 比较只读，底边交给普通折页手势，避免孔位先截获按下。
  if(host?.rail&&focusCards.length===2&&readout.contains(node))return null;
  const key=node?.dataset.key;
  if(!node||node.selectionPile||node.rimActive===false&&!node.slotRows||node.back||node.turning||!desk.supports(catalog[key]?.kind,"host")||!catalog[key]?.pages?.length)return null;
  const phrase=press?node.phraseAt?.(x,y)??-1:-1;
  const item=displayCard(key);
  const hit=sockets.locate(node,item,x,y,touch,aim,margin);
  if(hit&&phrase>=0){
    hit.index=phrase;hit.line=item.pages[Math.floor(phrase/3)][phrase%3];hit.phrase=true;
  }
  if(!hit)return null;
  if(press&&node.slotRows&&node.flow>.55&&!chosen){
    hit.reading=true;
    if(phrase<0)return null;
  }
  return {...hit,key,gear:catalog[key].uid,pos:hit.line.pos};
}
function socketTarget(d,over){
  // 整堆符文拖到孔上：不装，说一声。
  if(d.node?.group&&!catalog[d.entry]&&catalog[d.node.group.keys[0]]?.kind==="glyph"){
    const n=over.closest(".tile,.fullCard");
    if(!n||n===d.node||!socketHit(n,d.x,d.pointerY,d.touch))return null;
    if(decideInput("socket",{attach:true,pile:true,open:true,same:false})==="blocked"&&!d.pileTold){d.pileTold=true;if(host?.rail)tableRail.reject(n);else notify(L.pileSocket)}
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
  if(!runeFan.hidden){
    runeMotion.send("commit");
    runeMotion.pulse((target||d.pull).index,displayCard(d.entry).card.glow,g,!!target);
  }
  if(host?.rail){
    const to=target?[target.gear,target.pos]:null;
    // 逆向操作也走 transferGlyph。核心重新核对来源和占位，不能覆盖后来的自动操作。
    const reverse=!from&&old!=null?{uid:old,from:null,to,other:g.uid}:
      {uid:g.uid,from:to,to:from||null,other:from&&to?old??null:null};
    runeUndo.push(reverse);
    if(runeUndo.length>32)runeUndo.shift();
  }
  const sourceRect=d.node?.getBoundingClientRect();
  const landing=target&&sockets.landing(target),origin=d.pull&&sockets.landing(d.pull);

  if(old!=null&&runeFan.hidden){
    const key="glyph:"+old;
    const visible=[...document.querySelectorAll('.tile[data-key="'+key+'"]')].find(n=>n.getClientRects().length);
    const out=d.pull?sockets.landing(d.pull):null;
    PaperStack.returnFrom(key,sockets.landing(target),out?d.pull.node:visible||$("#types button:last-child"),out);
  }
  // 保持当前手牌路径、拨牌焦点和仓库滚动位置。已镶嵌的引用仍指向同一实体。
  invalidateInventory(true);
  for(const n of document.querySelectorAll(".tile")){
    if(!n.motion||n.motion.flight||n.motion.destination)continue;
    if(n.motion.layers.some(l=>[target?.gear,from?.[0]].includes(catalog[l.key]?.uid))){
      n.motion.init();n.motion.pose({hover:false});
    }
  }
  const origins=runeFan.hidden?null:fanView.snapshot();
  if(origins&&(!target||old!=null&&!origin)){
    const key=old!=null?"glyph:"+old:d.entry;
    // 只挪归来的那一组，不把玩家横向浏览的位置跳到远处。
    const x=d.x??innerWidth/2,box=runeFan.getBoundingClientRect();
    const width=(runeFan.firstElementChild?.offsetWidth??89)+7;
    const at=clamp(x-box.left,16+width/2,box.width-16-width/2);
    fanPin={key,index:Math.max(0,Math.floor((runeFan.scrollLeft+at-16)/width))};
  }
  if(focusCards.length)details(true);
  if(host?.rail)tableRail.draw();
  if(origins)for(const n of runeFan.children){
    const r=origins.get(n.dataset.key);
    if(r&&n.motion&&!n.motion.flight){
      const dx=r.left-n.getBoundingClientRect().left;
      if(Math.abs(dx)>1)n.motion.travel(dx,0);
    }
  }
  if(!runeFan.hidden){
    const key=old!=null?"glyph:"+old:d.entry;
    const node=focusCards[0].node;
    if(!d.held&&target&&sourceRect)runeMotion.land(d.entry,PaperStack.returnFrom(d.entry,{...centerRect(sourceRect),w:sourceRect.width},node,landing,false),node);
    if((!origin&&old!=null)||!target)prioritizeRune(key);
    const dest=origin&&target?node:fanDestination(key)||runeFan;
    if(old!=null&&d.displaced?.uid===old)Object.assign(landing,d.displaced.pose);
    if(old!=null)runeMotion.land(key,PaperStack.returnFrom(key,landing,dest,origin),dest);
    else if(!target&&!d.held&&origin)runeMotion.land(key,PaperStack.returnFrom(key,origin,dest),dest);
  }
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
      textures.set(k,canvas);CardKit.present.frame(frame);
    }else pulses.delete(k);
    for(const n of document.querySelectorAll(".tile")){
      if(n.dataset.key===k&&!n.motion.flight&&!n.motion.destination)n.motion.pose({});
    }
  }
  CardKit.present.frame(frame);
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
  if(!runeFan.hidden)for(const c of focusCards)c.node.setReady(!!next&&!next.line);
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
  session.activate("socket",{entry,pull:chosen},{type:"release"});selectCard(null);
}
function cardTap(d,click){
  const {node,entry,grab,full}=d;
  if(host?.rail&&full&&focusCards.length===2){
    const y=d.downY??0;
    const intent=decideInput("pairTap",{pages:node.hasSlots,expanded:foldGroup.expanded,
      base:node===focusCards[anchorIndex].node,portrait:y>.19&&y<.58,title:y*node.height<82,bottom:y>.935});
    if(intent==="anchor")anchorCard(node);
    if(intent==="expand"||intent==="collapse")foldGroup.set(intent==="expand");
    return true;
  }
  if(full&&grab?.reading){
    const seal=node.seals[grab.index];
    if(!grab.line.rune||Math.abs(d.u*320-seal.x)>18){editPhrase(true);return true}
  }
  if(!grab&&!full&&acceptSelection(d))return true;
  const detail=decideInput("detail",{full,back:node.back,corner:!host?.rail&&d.u>.77&&d.downY<.2,bottom:d.downY>.935,grab,expanded:node.progress>.1});
  if(host?.rail&&full&&node.hasSlots&&focusCards.length===1&&!grab){
    if(!foldGroup.expanded||d.downY*node.height<82||d.downY>.95)node.expand(!foldGroup.expanded);
    else if(node.flow>.55&&node.slotRows)editPhrase(true);
    return true;
  }
  if(detail==="flip"){node.flip();return true}
  if(detail==="collapse"){node.expand(false);return true}
  if(detail==="expand"){node.expand(true);return true}
  if(decideInput("anchor",{pair:full&&focusCards.length===2,body:d.downY==null||d.downY<.69,grab})==="anchor"){
    anchorCard(node);
    if(host?.rail||!desk.supports(catalog[entry]?.kind,"attach"))return true;
  }
  const hit=grab&&(host?.rail||!node.slotRows||d.u<.28||chosen&&!chosen.line)?grab:null;
  const glyph=!hit&&desk.supports(catalog[entry]?.kind,"attach");
  const next=hit||{node,key:entry};
  const intent=decideInput("socketTap",{hit,glyph,open:hit?.line.open,
    same:chosen&&chosen.key===next.key&&chosen.index===next.index,complement:chosen&&!!chosen.line!==!!next.line});
  if(intent==="normal")return false;
  if(intent==="blocked"){tableRail.reject(node);return true}
  if(intent==="clear"){
    selectCard(null);if(glyph&&!full)dismiss(entry);return true;
  }
  if(intent==="attach"){
    const slot=hit||chosen,source=hit?chosen:next;
    if(!session.activate("socket",{entry:source.key,node:source.node},{...slot,type:"socket"}))notify(L.invalid);
    selectCard(null);return true;
  }
  if(host?.rail&&glyph&&!full&&node.closest(".spreadRow")&&focusCards.length){
    selectCard(null);click();return true;
  }
  if(glyph&&!full&&!runeFan.contains(node)){
    click();
    if(!focusCards.some(c=>c.key===entry)||d.touch||host?.rail&&focusCards.length===1)return true;
  }
  selectCard(next);return true;
}

// 展开的底栏是现有符文的视图。仅合并词条、品质和保护状态都相同的实例。
// 交易完成不等于纸张已落位。每个 UID 只能由一张飞行画布或一个静态位置绘制。
const runeMotion=(()=>{
  const machine=desk.registry.bind("runeMotion"),flights=new Map();
  let until=0,feedback=null,lastSample=0,elapsed=0;
  function pulse(index,color,glyph,inward){
    lastSample=performance.now();elapsed=0;
    if(!reduced)feedback={cue:runeVfx.cue(glyph,inward),time:lastSample,group:Math.floor(index/3),slot:index%3,color};
  }
  function echo(now){
    if(!feedback)return;
    // 提交后的清点可能占用整帧。消散每帧最多跨两个采样点，不阻塞交易或落位。
    elapsed+=Math.min(50,Math.max(0,now-lastSample));
    lastSample=Math.max(lastSample,now);
    const step=Math.floor(elapsed/25);
    // 先完成最后一帧反馈，下一帧再回到整句。
    const sample={...feedback,step:Math.min(step,24)};
    if(step>=24)feedback=null;
    return sample;
  }
  function tick(now){
    if(!["landing","returning"].includes(machine.state))return;
    if(now>=until&&!flights.size){
      machine.send("settle");for(const c of focusCards)c.node?.refresh();
    }
    else CardKit.present.frame(tick);
  }
  function send(event){
    if(!machine.send(event))return;
    if(event==="lift"||event==="cancel")feedback=null;
    if(event==="commit"||event==="cancel"){
      until=performance.now()+(reduced?0:430);
      CardKit.present.frame(tick);
    }
  }
  let aside=null;
  function displace(node,uid,at,progress){
    if(!node.isConnected||!drag?.runeFlight)return;
    if(aside?.uid!==uid){
      aside?.paper.remove();
      const paper=el("canvas",document.body);
      CardKit.present.face(paper,mini("glyph:"+uid));
      paper.className="runeAside";
      aside={paper,uid};
    }
    aside.pose=CardKit.present.layout.aside(aside.paper,node,at,progress);
  }
  function leave(d){
    if(!aside)return;
    d.displaced=aside;
    aside.paper.remove();aside=null;
    d.highlight?.refresh?.();
  }
  function stop(key){
    const flight=flights.get(key);
    if(!flight)return;
    const layer=flight.layers[0],pose={pos:{...layer.pos},blend:{...layer.blend}};
    flight.finishRune();
    return pose;
  }
  function land(key,stack,target){
    if(!stack||reduced||!target)return;
    stop(key);
    flights.set(key,stack);
    const tile=target.closest(".tile");
    tile?.classList.add("runeLanding");
    if(!tile)target.refresh?.();
    stack.runeDone=()=>{
      flights.delete(key);
      tile?.classList.remove("runeLanding");
      for(const c of focusCards)c.node?.refresh();
    };
  }
  return {machine,send,stop,land,flights,displace,leave,pulse,echo,clearEcho:()=>{feedback=null},editing:false,busy:()=>machine.state!=="idle",hidden:uid=>flights.has("glyph:"+uid)};
})();
const runeUndo=[];
const runeFan=$("#runeFan"),detailNav=$("#detailNav");
const fanView=createCardViewport({host:runeFan,root:runeFan,
  mount:n=>new PaperStack(n,[n.dataset.key]),protectedView:n=>drag?.node===n});
function fanDestination(key){
  return runeFan.hidden?null:[...runeFan.children].find(n=>n.members.includes(key));
}
function prioritizeRune(key){
  let n=fanDestination(key);
  if(n&&n.dataset.key!==key){renderRunes(key);n=fanDestination(key)}
  if(n&&fanPin?.key!==key)n.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
}
let fanPin=null;
function renderRunes(preferred=fanPin?.key){
  const groups=new Map();
  for(const [key,g] of Object.entries(catalog)){
    if(g.kind!=="glyph"||g.owner||loot.holds(key))continue;
    const id=JSON.stringify([g.id,g.when,g.aim,g.effect,g.v,g.rarity,g.talent,g.locked,g.junk]);
    if(!groups.has(id))groups.set(id,{id,key,keys:[]});
    groups.get(id).keys.push(key);
    if(key===preferred)groups.get(id).key=key;
  }
  // 代表牌更换后按新编号重新绑定手势。
  const rows=[...groups.values()].sort((a,b)=>catalog[b.key].rarity-catalog[a.key].rarity);
  if(fanPin){
    const i=rows.findIndex(r=>r.keys.includes(fanPin.key));
    if(i>=0)rows.splice(fanPin.index,0,rows.splice(i,1)[0]);
    else fanPin=null;
  }
  for(const r of rows)r.id=r.key;
  fanView.reconcile(rows,({key})=>{
    const n=tile(runeFan,key,null,true);
    bind(n,key,()=>{});return n;
  },(n,r)=>{
    n.members=r.keys;
    n.dataset.count=r.keys.length;
    n.classList.toggle("bundle",r.keys.length>1);
  });
}
function editPhrase(edit){
  runeMotion.editing=edit;
  selectCard(null);
  for(const c of focusCards)c.node.refresh();
  syncDetail(foldGroup.expanded);
}
// 只用宿主的折叠进度驱动牌栏，反向拖动不另起计时器。
runeMotion.fold=(node,t)=>{
  if(node!==focusCards[0]?.node||focusCards.length!==1)return;
  const mix=t*t*(3-2*t);
  CardKit.present.layout.fold(mix);
  if(!t&&runeFan.hidden)finishFan();
};
function finishFan(){
  document.body.classList.remove("morphFan");
  if(runeFan.childElementCount)fanView.reconcile([],()=>{},()=>{});
  fanPin=null;
}
function syncDetail(open){
  if(!host?.rail)return;
  const one=focusCards.length===1&&focusCards[0].node?.hasSlots;
  const show=one&&open;
  const change=show!==!runeFan.hidden;
  game.setSocketEditing(!!show);
  document.body.classList.toggle("socketEditing",!!show);
  host.detail?.(!!focusCards.length);
  if(change&&chosen)selectCard(null);
  detailNav.replaceChildren();detailNav.hidden=!focusCards.length;
  if(focusCards.length){
    btn(detailNav,"‹ "+L.rail.back,()=>dismiss());
    if(one&&!open)btn(detailNav,L.rail.expand,()=>foldGroup.set(true));
    const key=focusCards[0].key;
    if(!open&&focusCards.length===1&&(lanes[catalog[key]?.kind]||catalog[key]?.kind==="glyph")&&Object.keys(catalog).some(k=>comparable(key,k)))
      btn(detailNav,L.compareCards,compareCards,"compareCards");
    if(focusCards.length===2){
      if(focusCards.some(c=>c.node.hasSlots))btn(detailNav,open?L.pairClose:L.rail.expand,()=>foldGroup.set(!open),"pairFold");
      btn(detailNav,L.endCompare,()=>dismiss(focusCards[1].key),"endCompare");
    }
  }
  if(!show){
    runeMotion.editing=false;
    runeMotion.clearEcho();
    for(const key of [...runeMotion.flights.keys()])runeMotion.stop(key);
  }
  if(show)btn(detailNav,runeMotion.editing?L.rail.readPhrase:L.rail.editPhrase,()=>editPhrase(!runeMotion.editing));
  if(show&&runeUndo.length)btn(detailNav,L.rail.undoShort,undoRune,"undoRune");
  runeFan.hidden=!show;
  runeFan.inert=!show;
  if(show){
    document.body.classList.add("morphFan");
    renderRunes();
  }
  if(one)runeMotion.fold(focusCards[0].node,focusCards[0].node.progress);
  else finishFan();
  if(change){sizeFocus();spread.layout()}
}
function undoRune(){
  if(drag||menu.active||!runeUndo.length||desk.trade.state!=="idle")return;
  const op=runeUndo.at(-1);
  desk.write(()=>{
    const accepted=game.transferGlyph(op).ok;
    if(!accepted){runeUndo.length=0;tableRail.reject(detailNav)}
    else runeUndo.pop();
    selectCard(null);invalidateInventory(accepted);details(true);tableRail.draw();
    if(!op.to)prioritizeRune("glyph:"+op.uid);
  });
}
function previewExchange(d,t){
  const phase=decideInput("runeDrop",{invalid:t.type==="blocked",pull:!!d.pull,release:t.type==="release",occupied:!!t.line?.rune});
  if(d.runeFlight&&t.line?.rune?.uid!==d.lastAside){
    runeMotion.leave(d);
    d.lastAside=t.line?.rune?.uid;
  }
  if(d.pull)d.pull.node.setOrigin?.(d.pull.index,phase==="swap"?t.line.rune:null);
  if(d.runeFlight){
    if(runeMotion.machine.state==="held"&&phase!=="cancel")runeMotion.send("aim");
    if(runeMotion.machine.state==="preview"&&phase==="cancel")runeMotion.send("leave");
  }
  if(d.exchange!==phase){
    d.exchange=phase;
    runeFan.dataset.preview=phase;
  }
}
