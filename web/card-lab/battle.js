// One game clock. The battle cards consume the same core events and stock as the warehouse.
const skirmish=(()=>{
  const clock=desk.registry.bind("battle");
  let last=0,acc=0,painted="",checkpoint=0;
  const surface=desk.registry.bind("surface");
  const running=()=>clock.state==="running";
  // 战场挂件跟着四件事走：在不在牌桌、战场开没开、详情挡没挡住、时钟走没走。返回这次有没有换状态。
  const gauges=desk.gauges;
  function gauge(){
    const reading=desk.browse.state==="single"||desk.browse.state==="pair";
    const want=surface.state!=="table"||formation.hidden||reading?"hidden":running()?"live":"frozen",was=gauges.state;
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
  function paint(id){
    const live=id==="watch";
    const count=game.state.packs.length;
    const canvas=el("canvas");
    const art=live?{art:"portrait",at:assets.skeletonAt}:
      {art:"treasury",itemAt:2};
    const name=live?(running()?L.encounter.pause:L.fight):L.box;
    const ink=live?(running()?"#ff9274":"#83c9fa"):count?"#ffd078":"#b5a3ce";
    const badge=live?(running()?"Ⅱ  "+game.state.kills:"▶"):"";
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
    loot.badge();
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
    return loot.tap(node);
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
    court.consume(events);
    loot.opened(events);
    // 换状态的那一下补刷一次（暂停时停在最新读数，重新露出时对上局面），之后只有 live 才跟着刷。
    const turned=gauge();
    if(gauges.state==="live"||turned&&gauges.state==="frozen")field(events);
    if(events.some(e=>e.type==="capture"||e.type==="jail_full")){
      if(!host)stop();notify(events.some(e=>e.type==="capture")?L.encounter.taken:L.encounter.full);
    }
    refresh();
  }
  let heal;
  function drawHeal(now){
    const {node,t,fi,canvas}=heal,d=Math.max(0,now-t);
    const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height*.55-7*d/320;
    if(d>=320||fi!==floorIndex||!node.isConnected||gauges.state!=="live"||drag||reduced||
       document.elementFromPoint(x,y)?.closest("[data-person]")!==node){
      canvas.remove();heal=null;return;
    }
    const c=canvas.getContext("2d");
    canvas.width=innerWidth;canvas.height=innerHeight;
    const rects=[];
    const dot=(x,y,w,h,col)=>rects.push([Math.round(x),Math.round(y),w,h,col]);
    c.globalAlpha=Math.min(1,Math.min(1,d/64)*(1-d/320)**1.4*1.7);

   for(const [s,col] of [[2,'#12332d'],[0,'#7cffa8']]){
    dot(x-6-s,y-2-s,12+s*2,4+s*2,col);dot(x-2-s,y-6-s,4+s*2,12+s*2,col)
   }
   dot(x-2,y-2,4,4,'#f1fff3')
   for(const side of [-1,1])dot(x+side*10,y+side*3-d/50,2,3,'#8effc6')
    CardKit.present.pixels(c,rects);
    CardKit.present.frame(drawHeal);
  }
  function field(events){
    desk.permit(gauges,["live","frozen"],"战场挂件");
    if(host)campaign.update(events);
    encounters.sync();
    for(const e of events){
      if(e.fi!==floorIndex)continue;
      const station=formation.querySelector('[data-kind][data-key$=":'+e.uid+'"]')?.motion;
      const visitor=encounters.motion(e.vid);
      if(e.type==="vskill"&&e.id==="heal"&&!reduced&&visitor&&gauges.state==="live"&&!drag){
        const node=visitor.node,r=node.getBoundingClientRect();
        if(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest("[data-person]")===node){
          const canvas=heal?.canvas||el("canvas",document.body);
          canvas.classList.add("healLayer");
          heal={node,t:performance.now(),fi:e.fi,canvas};
          CardKit.present.frame(drawHeal);
        }
      }
      if(e.type==="mob_atk"||e.type==="boss_atk"||e.type==="boss_skill")station?.strike(-1);
      if(e.type==="v_atk"){
        visitor?.strike(1);
        station?.impact(1);
      }
      if(e.type==="hit"){visitor?.impact(-1);if(e.src==="item")station?.strike(-1)}
      if(e.type==="react"&&host)campaign.react(e);
    }
    syncHealth();statusLeaf.sync();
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
    desk.registry.subscribe(batch=>{if(batch.some(e=>e.name==="browse"||e.name==="battle"||e.name==="surface")&&gauge()&&gauges.state!=="hidden")queueMicrotask(()=>{if(gauges.state!=="hidden")field([])})});
    new MutationObserver(()=>{if(gauge()&&gauges.state!=="hidden")field([])}).observe(formation,{attributes:true,attributeFilter:["hidden"]});
    gauge();
    if(host){
      syncClock();refresh(true);campaign.mount();
      host.attach({openDeck:foldingDeck.open,surface,consume,locate:locateFloor,blocked:()=>$("#review").open,refresh:campaign.reconcile,busy:()=>court.active||foldingDeck.active||!!drag||desk.trade.state!=="idle"||menu.active});
      return
    }
    setInterval(()=>tick(performance.now()),120);
    addEventListener("pagehide",stop);
  }
  return {mount,init,stop,running,activate,paint,gauge,refresh};
})();
