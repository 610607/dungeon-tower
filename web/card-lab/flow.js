// 手势可能从整牌转成抽取槽内牌，预览与提交均按当前载荷进行路由。
// 手动组内的子项带有来源路径。动态组查询成员只允许复制引用。
const cardRoutes=interactionGraph.routes;
function cardSource(d){
  return decideInput("source",{folio:!!d.folio,pull:d.pull,field:d.field,path:d.path});
}
// The same admission gate protects pointer drops, taps and action menus.
function acceptTarget(id,d,t){
  if(!interactionGraph.accepts[id]?.includes(t.type))return false;
  if(id==="collection"&&d.folio&&handTree.keys.includes(d.entry))return false;
  const src=catalog[d.entry];
  if(id==="socket"){
    if(!desk.supports(src?.kind,"attach"))return false;
    if(t.type==="release")return !!src.owner;
    return decideInput("socket",{attach:true,pile:false,open:t.line?.open,same:t.line?.rune?.uid===src.uid})==="socket";
  }
  if(id==="formation"){
    if(t.type==="deploy")return desk.supports(src?.kind,lanes[t.node.dataset.kind]);
    if(!src||!isPlaced(d.entry))return false;
    if(t.type==="swap")return !t.node.group&&catalog[t.node.dataset.key]?.kind===src.kind;
  }
  return true;
}
function targetStamp(t){
  return JSON.stringify([t.gear,t.pos,t.line?.rune?.uid,t.fi,t.id,t.node?.dataset?.key,
    t.node?.dataset?.pos,t.to,t.at,t.version]);
}
// 手牌拥有路径，仓库拥有实例。目标可以接收引用，即使筛选隐藏了原牌。
function handPath(node,index){
  if(index!=null)return node.source||[index];
  const origin=node.handOrigin;
  return origin?.isConnected&&origin.dataset.key===node.dataset.key?origin.source||[+origin.dataset.entry]:null;
}
function returnTarget(d,over){
  if(!over||d.extract||d.batch)return null;
  const title=over.closest("#storeToggle,#trail button:first-child,#trail button:nth-child(2)");
  const tile=over.closest(".tile");
  const type=decideInput("return",{path:d.path,title,shelf:shelf.contains(over),rim:tile&&socketHit(tile,d.x,d.pointerY,d.touch)});
  return type==="pass"?null:{type,node:type==="blocked"?tile:title||($("#storeToggle")||$("#trail button:first-child"))};
}
function returnLanding(d){
  const key=d.node.dataset.key;
  const area=shelf.getBoundingClientRect();
  for(const b of grid.querySelectorAll(".tile")){
    if(!b.motion||b.dataset.key!==key&&!b.group?.keys.includes(key))continue;
    const r=b.getBoundingClientRect();
    if(r.top>=area.top&&r.bottom<=area.bottom)return {dest:b};
  }
  return {dest:shelf,point:{x:d.x,y:d.pointerY,w:36}};
}
function releaseHand(d){
  const result=applyHand(d.batch?{batch:d.batch}:{from:d.path});
  if(!result)return null;
  if(d.full)dismiss(d.entry);
  return returnLanding(d);
}
