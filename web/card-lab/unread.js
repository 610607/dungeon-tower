// 未读亮边。只认核心给每张牌记的 isNew，单张的亮边、牌堆的“新 N”、宝箱的“新 N”都从 set 这一张表数。
// 桌上有没有未读是状态机 unread，看没看过走决策表 unread。标记先灭，写回核心等手上的操作收尾。
const unread=(()=>{
  const machine=desk.unread,LISTS=[["mob","mobs"],["item","items"],["boss","bosses"]];
  let set=new Set(),from=null,shown=[],timer=0;
  const waiting=new Set();
  // 牌表重建以后重数一遍。已经上场的算看过。
  function count(){
    if(from===catalog)return;
    from=catalog;
    const next=new Set();
    for(const [kind,list] of LISTS)for(const v of game.state[list]||[]){
      if(!v.isNew||waiting.has(v.uid))continue;
      const k=kind+":"+v.uid;
      if(!catalog[k])continue;
      if(decideInput("unread",{detail:false,spread:false,placed:isPlaced(k)})==="see")queue(v.uid);else next.add(k);
    }
    set=next;
    step(set.size?"arrive":"clear");
  }
  function step(event){if(event!=="clear"||machine.state==="some")machine.send(event)}
  const has=k=>set.has(k);
  function draw(n){
    const keys=n.group?.keys||[n.dataset.key],own=!n.closest("#dock,#formation,.lootTray,#multi");
    const fresh=own?keys.filter(has).length:0;
    if(n.classList.contains("unread")!==!!fresh)n.classList.toggle("unread",!!fresh);
    let tag=n.querySelector(":scope>.freshCount");
    if(!n.group||!fresh){tag?.remove();return}
    tag??=el("i",n,"","freshCount");
    const text=txt.labels.chest.fresh.replace("{n}",fresh);
    if(tag.textContent!==text)tag.textContent=text;
  }
  function paint(){
    count();
    for(const n of document.querySelectorAll("#grid .tile,.spreadRow>.tile,.favorites .tile"))draw(n);
  }
  // 标记和状态同一步变：先从表里去掉，再发事件，再改画面。
  function see(keys,facts){
    const list=keys.filter(has);
    if(!list.length||decideInput("unread",{detail:false,spread:false,placed:false,...facts})!=="see")return;
    for(const k of list){set.delete(k);queue(catalog[k].uid)}
    step(set.size?"see":"clear");
    paint();loot.badge();
  }
  function queue(uid){waiting.add(uid);clearTimeout(timer);timer=setTimeout(flush,400)}
  function flush(){
    if(!waiting.size)return;
    if(desk.input.state!=="idle"||desk.carry.state!=="idle"||desk.trade.state!=="idle"){timer=setTimeout(flush,400);return}
    const list=[...waiting];
    desk.write(()=>{for(const uid of list)game.markSeen(uid)});
    for(const uid of list)waiting.delete(uid);
  }
  // 牌堆摊开过，合上时里面摆出来的都算看过。为比较借来的候选不算。
  function spreadOpen(row){shown=[...row.children].filter(n=>!n.group).map(n=>n.dataset.key)}
  desk.registry.subscribe(batch=>{
    for(const e of batch){
      if(e.name!=="pile")continue;
      if(e.event==="project")shown=[];
      if(e.event==="close"&&shown.length){const keys=shown;shown=[];queueMicrotask(()=>see(keys,{spread:true}))}
    }
  });
  // 有这个标记以前攒下的不算新牌，只清一次。
  function start(){
    if(!host||book.unread)return;
    desk.write(()=>game.markAllSeen());
    book.unread=true;persistBook();from=null;
  }
  return {has,draw,paint,start,spreadOpen,look:k=>see([k],{detail:true}),get size(){return set.size}};
})();
