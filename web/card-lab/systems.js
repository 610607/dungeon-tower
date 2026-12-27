// A system is a reference card. Pinning, grouping and moving only its key
// leaves the game state and ownership of real cards with the session.
const systems=(()=>{
  const art={guide:53,goal:62,expand:128,rune:22,skills:8,team:33,jail:12,chain:28,
    report:38,region:43,hunt:21,codex:5,set:57};
  const ids=()=>Object.keys(art).concat(DATA.regions.map(r=>"map:"+r.id));
  const map=id=>id.startsWith("map:")?id.slice(4):null;
  const title=id=>map(id)?txt.areas[map(id)]:L.play[id];
  const route=id=>map(id)||id==="hunt"?"region":["codex","jail"].includes(id)?"team":id;
  function lock(id){
    if(cityLab)return "";
    if(!host.available(route(id)))return host.need(route(id))||L.play.need;
    if((id==="jail"||id==="hunt")&&!game.captureOpen()||map(id)&&!game.state.open.includes(map(id)))return L.play.need;
    return "";
  }
  function paint(id){
    const canvas=el("canvas"),area=map(id),locked=lock(id);
    const ink=locked?"#9a90a4":area?"#93dabd":"#eaca88";
    const badge=locked?L.play.locked:area===game.state.region?L.play.current:null;
    const cover=area?{scene:id,locked:!!locked}:{art:"treasury",itemAt:art[id]};
    painter(canvas)({kind:"reference",name:title(id),ink,glow:ink,cover,badge,slotsView:[]},"reference",false,{});
    return canvas;
  }
  function finish(r){
    if(!r?.ok){notify(L.play.cost);return false}
    refreshAll();return true;
  }
  function choose(keys,title,text,choices){
    const [first,...others]=choices;
    review(title,keys,text,first?.[0],first?.[1],null,{alternatives:others});
  }
  function launch(id,opt={}){
    const reason=lock(id);
    if(reason){notify(reason);return false}
    // 从确认框跳转时，先让交易机完成本次确认再打开城务牌。
    if(desk.trade.state==="writing"&&["goal","rune","region","report","hunt","spec","dress"].includes(id)){
      queueMicrotask(()=>launch(id,opt));return true;
    }
    if(court.open(id,null,opt))return true;
    if(["rune","region","set"].includes(id))return foldingDeck.open(id);
    return host.open(id==="codex"?"team":id,{floor:floorIndex,...opt});
  }
  function expand(keys,fi=floorIndex){
    const f=game.state.floors[fi],p=L.play,options=[];
    for(const [name,cost,run] of [
      [L.mob,game.mobSlotCost(f),()=>game.buySlot(fi,"mob")],
      [L.item,game.itemSlotCost(f),()=>game.buySlot(fi,"item")],
      [p.dig,game.digCost(),()=>game.dig()]
    ])if(cost!=null)options.push([name+" +1 · "+host.fmt(cost),()=>finish(run())]);
    if(game.digLock())options.push([p.rune,()=>launch("rune")]);
    if(!options.length){notify(p.expand+" B"+(fi+1)+" · "+p.cap);return}
    choose(["ref:floor:"+fi,...keys],p.expand+" B"+(fi+1),p.magic+" "+host.fmt(game.state.magic),options);
  }
  function skills(keys,slot){
    const s=game.state,p=L.play,options=[];
    s.slots.forEach((current,i)=>{
      if(slot!=null&&slot!==i)return;
      for(const id of s.skills)if(!s.slots.includes(id))
        options.push([(i+1)+" · "+host.skill(id),()=>finish(game.setSkill(i,id))]);
    });
    options.push([p.rune,()=>launch("rune")]);
    choose(keys,p.skills,s.slots.map((id,i)=>(i+1)+" · "+(id?host.skill(id)+" "+host.skillText(id):p.empty)).join(" / "),options);
  }
  function grow(key){
    const r=catalog[key];if(!r)return;
    const {uid,kind}=r,p=L.play,s=game.state;
    if(kind==="glyph"&&r.offer)return offers.ask(key,true);
    if(kind==="glyph")return launch("refine",{key:[uid,...(r.owner||[0,0])].join(":")});
    const options=[];
    if(kind==="boss"){
      const b=game.findBoss(uid),cost=game.awCost(b);
      options.push([p.spec,()=>launch("spec",{uid})]);
      if(cost!=null)options.push([p.awaken+" · "+cost+p.souls,()=>finish(game.awaken(uid))]);
    }else{
      const cost=game.ilvlUpCost(game.findGear(uid));
      if(cost)options.push([p.raise+" · "+cost+p.dust,()=>finish(game.raiseIlvl(uid))]);
    }
    options.push([p.more,()=>launch("bag",{unit:{kind,uid}})]);
    if(kind!=="boss"&&host.available("region")){
      const rid=s.region,info=game.huntInfo(rid),target=kind+":"+r.id;
      if(info.options.includes(target)){
        const tracked=info.key===target;
        options.push([tracked?p.untrack:p.track,()=>finish(game.setHunt(rid,tracked?"":target))]);
      }
    }
    if(kind!=="item"&&host.canDress(kind,uid))options.push([p.dress,()=>launch("dress",{kind,uid})]);
    choose([key],p.growth+" · "+txt.names[r.id],p.dust+" "+host.fmt(s.dust||0)+" · "+p.souls+" "+(s.souls||0),options);
  }
  function open(id,node,selection={}){
    if(cityLab)return foldingDeck.open("civic:"+id,node);
    const reason=lock(id);
    if(reason){notify(reason);return}
    if(court.open(id,node))return true;
    const keys=[references.key("city:"+id)],p=L.play;
    if(map(id)||["rune","region","set","hunt"].includes(id))return foldingDeck.open(id,node);
    if(id==="guide")return choose(keys,p.guide,p.guideText,[[p.goal,()=>launch("goal")]]);
    if(id==="expand")return expand(keys,selection.fi);
    if(id==="skills")return skills(keys,selection.skill);
    return launch(id,id==="codex"?{view:"words"}:{});
  }
  return {ids,lock,title,paint,grow,open,art};
})();
