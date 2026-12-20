// One game clock. The battle cards consume the same core events and stock as the warehouse.
const skirmish=(()=>{
  const clock=desk.registry.bind("battle");
  let last=0,acc=0,painted="",checkpoint=0;
  const surface=desk.registry.bind("surface");
  const running=()=>clock.state==="running";
  // 战场挂件跟着三件事走：在不在牌桌、战场开没开、时钟走没走。返回这次有没有换状态。
  const gauges=desk.gauges;
  function gauge(){
    const want=surface.state!=="table"||formation.hidden?"hidden":running()?"live":"frozen",was=gauges.state;
    if(was===want)return false;
    if(want==="hidden")gauges.send("hide");
    else{
      if(was==="hidden")gauges.send("show");
      if(want==="live")gauges.send("resume");
      else if(was==="live")gauges.send("freeze");
    }
    return true;
  }
  function syncClock(){
    if(host&&running()===host.paused)clock.send(host.paused?"stop":"start");
  }
  const drops=()=>book.drops?.filter(k=>catalog[k])||[];
  function paint(id){
    const live=id==="watch";
    const count=game.state.packs.length;
    const canvas=el("canvas");
    const art=live?{art:"portrait",at:assets.skeletonAt}:
      {art:"treasury",itemAt:count?62:2};
    const name=live?(running()?L.encounter.pause:L.fight):count?L.openBox:drops().length?L.loot:L.box;
    const ink=live?(running()?"#ff9274":"#83c9fa"):count?"#ffd078":"#b5a3ce";
    const badge=live?(running()?"Ⅱ  "+game.state.kills:"▶"):"× "+count;
    painter(canvas)({kind:"reference",name,ink,glow:ink,cover:art,badge,slotsView:[],
      ratio:null},"reference",false,{});
    return canvas;
  }
  function refresh(force=false){
    const s=game.state;
    const sig=[running(),s.kills,s.packs.length,book.drops?.length].join("/");
    if(!force&&painted===sig)return;
    painted=sig;
    for(const id of ["watch","pack"]){
      textures.delete(references.key(id));
      for(const node of document.querySelectorAll('[data-tool="'+id+'"]'))node.motion?.refreshFace();
    }
  }
  function stop(){
    if(!running())return;
    clock.send("stop");persistBook();refresh(true);
  }
  function activate(id,node){
    if(id==="watch"){
      if(host){host.pause(!host.paused);syncClock();refresh(true);return}
      if(running())return stop();
      if(formation.hidden)locateFloor(floorIndex);
      game.drainFx();last=checkpoint=performance.now();acc=0;
      clock.send("start");refresh(true);return;
    }
    const opened=game.state.packs.length>0;
    if(opened){
      desk.write(()=>{
        const result=game.openPack();
        if(!result.ok)return;
        if(host)for(const g of result.got){
          const slots=game.state.slots,i=slots.indexOf(null);
          if(g.kind==="skill"&&i>=0&&!slots.includes(g.id))game.setSkill(i,g.id);
        }
        book.drops=result.got.filter(c=>c.uid!=null).map(c=>c.kind+":"+c.uid);
        invalidateInventory();refresh(true);
        const extra=result.got.filter(c=>c.n&&L.resources[c.kind]).map(c=>L.resources[c.kind]+" +"+c.n);
        if(host)extra.push(...result.got.filter(g=>g.kind==="skill").map(g=>host.skill(g.id)));
        if(extra.length)notify(extra.join(" · "));
      });
    }
    const keys=drops();
    if(!keys.length)return opened?undefined:notify(L.noBox);
    // The inventory projection can change in the same transaction as the draw.
    queueMicrotask(()=>{
      if(node?.isConnected)spread.toggle(node,{group:{keys},entry:{}});
    });
  }
  function tick(now){
    if(!running())return;
    acc+=Math.min(.5,(now-last)/1000);last=now;
    if(document.hidden||desk.trade.state!=="idle"||document.querySelector("dialog[open]")){acc=0;return}
    const steps=Math.floor(acc*10);
    if(!steps)return;
    acc-=steps/10;
    const events=[];
    for(let i=0;i<steps;i++){
      game.step(.1);
      events.push(...game.drainFx());
      if(events.some(e=>e.type==="capture"||e.type==="jail_full"))break;
    }
    consume(events);
    if(now-checkpoint>5000){persistBook();checkpoint=now}
  }
  function consume(events){
    if(host){syncClock();campaign.ledger()}
    // 换状态的那一下补刷一次（暂停时停在最新读数，重新露出时对上局面），之后只有 live 才跟着刷。
    const turned=gauge();
    if(gauges.state==="live"||turned&&gauges.state==="frozen")field(events);
    if(events.some(e=>e.type==="capture"||e.type==="jail_full")){
      if(!host)stop();notify(events.some(e=>e.type==="capture")?L.encounter.taken:L.encounter.full);
    }
    refresh();
  }
  function field(events){
    desk.permit(gauges,["live","frozen"],"战场挂件");
    if(host)campaign.update(events);
    encounters.sync();
    for(const e of events){
      if(e.fi!==floorIndex)continue;
      const station=formation.querySelector('[data-kind][data-key$=":'+e.uid+'"]')?.motion;
      const visitor=encounters.motion(e.vid);
      if(e.type==="mob_atk"||e.type==="boss_atk"||e.type==="boss_skill")station?.strike(-1);
      if(e.type==="v_atk"){
        visitor?.strike(1);
        station?.impact(1);
      }
      if(e.type==="hit"){visitor?.impact(-1);if(e.src==="item")station?.strike(-1)}
      if(e.type==="react"&&host)campaign.react(e);
    }
    syncHealth();
  }
  function mount(){
    const row=el("div",formation,null,"battleCards");
    referenceTile(row,"watch");
    el("div",formation,null,"encounters");
    referenceTile(row,"pack");
    encounters.sync();
    refresh(true);
  }
  function init(){
    // 时钟、画面、战场开合任何一个变了，挂件状态跟着变。
    desk.registry.subscribe(batch=>{if(batch.some(e=>e.name==="battle"||e.name==="surface"))gauge()});
    new MutationObserver(()=>{if(gauge()&&gauges.state!=="hidden")field([])}).observe(formation,{attributes:true,attributeFilter:["hidden"]});
    gauge();
    if(host){
      syncClock();refresh(true);campaign.mount();
      host.attach({openDeck:foldingDeck.open,surface,consume,locate:locateFloor,blocked:()=>$("#review").open,refresh:campaign.reconcile,busy:()=>foldingDeck.active||!!drag||desk.trade.state!=="idle"||menu.active});
      return
    }
    setInterval(()=>tick(performance.now()),120);
    addEventListener("pagehide",stop);
  }
  return {mount,init,stop,running,activate,paint,gauge};
})();
