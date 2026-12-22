// 就地开箱。点宝箱走决策表 packTap，状态走 loot 机，写入照旧走 trade（desk.write）。
// 摊在桌上的牌（holding）还没进仓库：仓库不画它们。收下是一次转换：离开桌面、出现在仓库里自己的位置，同一步发生，
// 飞行只是把同一张牌从旧位置带到新位置。
const loot=(()=>{
  const machine=desk.loot,T=txt.labels.chest,CAP=16,SIDE=340;
  const holding=new Set();
  let tray=null,row=null,bar=null,rest=[],keys=[],auto=[],last=null,lastChest=null,navKey="",flying=0;
  const packs=()=>game?.state?.packs.length||0;
  const keyOf=c=>c.uid!=null&&c.kind!=="soul"&&c.kind!=="scrapped"?c.kind+":"+c.uid:null;
  const alive=k=>!!k&&!!catalog[k];
  const inBag=k=>alive(k)&&(!catalog[k].location||catalog[k].location==="bag");
  // 符文没有未读记号，留到点开宝箱那一批为止。
  const isFresh=k=>inBag(k)&&(catalog[k].kind==="glyph"||unread.has(k));
  const active=()=>machine.state==="revealing"||machine.state==="shown";
  const rar=k=>catalog[k]?.rarity??0;
  const chest=()=>lastChest?.isConnected&&lastChest.offsetWidth?lastChest:lastChest=$('#formation [data-tool="pack"]');
  // 上一批还在仓库里的：手开的记在本局，关掉页面再开也看得到。
  const previous=()=>last?.got.some(c=>inBag(keyOf(c)))?last:{got:(book.drops||[]).filter(inBag).map(k=>({kind:k.split(":")[0],uid:+k.split(":")[1]})),bulk:true};

  function badge(){
    if(!game?.state)return;
    const n=packs(),fresh=auto.map(keyOf).filter(isFresh).length;
    for(const node of document.querySelectorAll('[data-tool="pack"]')){
      if(!node.querySelector(".packCount")){el("b",node,"","packCount");el("i",node,"","packNew")}
      const count=node.querySelector(".packCount"),tag=node.querySelector(".packNew");
      if(count.textContent!=="×"+n)count.textContent="×"+n;
      count.hidden=!n;
      const text=fresh?T.fresh.replace("{n}",fresh):"";
      if(tag.textContent!==text)tag.textContent=text;
      tag.hidden=!fresh;
    }
    nav();
  }
  // 摊着的时候又掉了箱，按钮跟着变。
  function nav(){
    if(!tray)return;
    const n=packs(),key=n>=5?"all"+n:n?"one":"none";
    if(key===navKey)return;
    navKey=key;bar.replaceChildren();
    if(n)btn(bar,T.again,()=>tap());
    if(n>=5)btn(bar,T.all.replace("{n}",n),()=>tap(null,true));
    btn(bar,T.take,()=>collect(),"take");
  }
  function tap(node,all=false){
    if(node)lastChest=node;
    if(machine.state==="stowing")settle();
    if(focusCards.length)dismiss();
    const seen=auto.some(c=>isFresh(keyOf(c)));
    const action=decideInput("packTap",{all,revealing:machine.state==="revealing",shown:machine.state==="shown",
      packs:packs()>0,auto:seen,loot:previous().got.length>0});
    if(action==="settle")return land();
    if(action==="collect")return collect();
    if(action==="open"||action==="next")return open(1);
    if(action==="all")return open(packs());
    if(action==="review"){
      const batch=seen?{got:auto.splice(0),bulk:true}:previous();
      return reveal(batch);
    }
    notify(L.noBox);
  }
  function open(n){
    if(active())collect();
    if(machine.state==="stowing")settle();
    const got=[];let count=0;
    desk.write(()=>{
      for(;count<n;count++){
        const r=game.openPack();
        if(!r.ok)break;
        got.push(...r.got);
        if(host)for(const g of r.got){
          const slots=game.state.slots,i=slots.indexOf(null);
          if(g.kind==="skill"&&i>=0&&!slots.includes(g.id))game.setSkill(i,g.id);
        }
      }
      if(!count)return;
      book.drops=got.map(keyOf).filter(Boolean);
      // 先记下这些牌还在桌上，仓库重排时才不会提前画出来。
      for(const k of book.drops)holding.add(k);
      invalidateInventory();skirmish.refresh(true);
    });
    if(!count)return;
    const skills=host?got.filter(g=>g.kind==="skill").map(g=>host.skill(g.id)):[];
    if(skills.length)notify(skills.join(" · "));
    last={got,bulk:count>1};
    reveal(last);
  }
  function tally(got){
    const sum={scrapped:0,dust:0,magic:0,soul:0},say=n=>host?host.fmt(n):Math.round(n);
    for(const c of got){
      if(c.kind==="scrapped"){sum.scrapped++;sum.dust+=c.dust||0;sum.magic+=c.magic||0}
      else if(c.kind==="dust")sum.dust+=c.n||0;
      else if(c.kind==="magic"||c.kind==="gold")sum.magic+=c.n||0;
      else if(c.kind==="soul")sum.soul+=c.n||1;
    }
    return [sum.scrapped&&T.scrapped.replace("{n}",sum.scrapped),sum.dust&&L.resources.dust+" +"+say(sum.dust),
      sum.magic&&L.resources.magic+" +"+say(sum.magic),sum.soul&&T.soul.replace("{n}",sum.soul)].filter(Boolean);
  }
  function slotFor(k,before=null){
    const slot=el("div",null,null,"lootSlot"+(rar(k)>=3?" bright":""));
    slot.style.setProperty("--ink",ranks[rar(k)]||ranks[0]);
    row.insertBefore(slot,before);
    const b=tile(slot,k);
    bind(b,k,()=>activateCard(b,keys.filter(inBag)));
    return slot;
  }
  // 宝箱右边放得下就放右边，放不下就放在战场下面，盖住仓库开头几行。
  const room=()=>{const c=chest();return c&&!formation.hidden&&innerWidth>520?innerWidth-c.getBoundingClientRect().right-20:0};
  function place(){
    if(!tray)return;
    const field=formation.getBoundingClientRect(),space=room(),below=space<SIDE,s=tray.style;
    const top=formation.hidden?$("#surface").getBoundingClientRect().top+6:field.bottom+2;
    tray.classList.toggle("below",below);
    s.left=s.right=s.top=s.maxWidth=s.maxHeight="";
    if(below){
      const w=Math.min(innerWidth-12,460);
      s.left=(innerWidth-w)/2+"px";s.maxWidth=s.width=w+"px";s.top=top+"px";s.maxHeight=Math.max(150,innerHeight-top-70)+"px";
      return;
    }
    const y=Math.max(4,field.top),open=tray.classList.contains("expanded");
    s.width="";s.left=chest().getBoundingClientRect().right+12+"px";s.top=y+"px";s.maxWidth=space+"px";
    s.maxHeight=Math.max(150,(open?innerHeight-12:field.bottom)-y)+"px";
  }
  function restTile(){
    const b=btn(row,"",()=>{
      tray.classList.add("expanded");
      // 一次摊 40 张，再点再摊。
      for(const k of rest.splice(0,40))if(inBag(k))slotFor(k,b);
      if(rest.length)b.replaceChildren(el("b",null,T.more.replace("{n}",rest.length)));else b.remove();
      place();
    },"lootRest");
    el("b",b,T.restAll.replace("{n}",rest.length));
    const by={};
    for(const k of rest)by[rar(k)]=(by[rar(k)]||0)+1;
    for(const r of Object.keys(by).sort((a,b)=>b-a))el("span",b,rankName(+r)+" "+by[r]).style.color=ranks[r]||ranks[0];
    el("em",b,T.peek);
    return b;
  }
  // idle --open--> revealing：牌离开仓库（如果是重看上一批），摊到桌上。
  function reveal({got,bulk}){
    const cards=[...new Set(got.map(keyOf))].filter(inBag),was=holding.size;
    const from=new Set(holding);
    holding.clear();for(const k of cards)holding.add(k);
    const news=got.filter(c=>c.kind==="mob"&&!c.dup).map(keyOf);
    keys=cards;
    tray=el("section",$("main"),null,"lootTray revealing");
    row=el("div",tray,null,"lootCards");
    if(!machine.send("open"))throw Error("loot open");
    // 全开时史诗以上和头一回掉的部下逐张亮，其余叠成一叠；单开全摆出来。
    const space=room(),below=space<SIDE;
    const cols=Math.floor(((below?Math.min(innerWidth-12,460):space)-20)/(below?68:78));
    const rows=below?1:Math.max(1,Math.floor((formation.offsetHeight-80)/104));
    const fit=clamp(cols*rows-2,1,6);
    const lit=bulk?cards.filter(k=>rar(k)>=3||news.includes(k)).sort((a,b)=>rar(b)-rar(a)).slice(0,fit):cards.slice(0,8);
    if(bulk&&!lit.length&&cards.length<=fit)lit.push(...cards);
    rest=cards.filter(k=>!lit.includes(k)).sort((a,b)=>rar(b)-rar(a));
    const slots=lit.map(k=>slotFor(k));
    if(rest.length)slots.push(restTile());
    const sums=tally(got);
    if(sums.length)el("p",tray,sums.join(" · "),"lootTally");
    bar=el("nav",tray);navKey="";
    place();badge();
    if(!was||cards.some(k=>!from.has(k)))renderStore();
    // 牌从宝箱里卡背朝上抽出来，落到位再翻正；史诗以上多停一拍。
    const c=chest()?.getBoundingClientRect(),token=tray;
    if(reduced||!c||!slots.length)return land();
    const play=(n,frames,options)=>n.animate(frames,options).finished;
    Promise.all(slots.map(async(slot,i)=>{
      const card=slot.classList.contains("lootSlot"),r=slot.getBoundingClientRect(),a=centerRect(c),b=centerRect(r);
      if(card)slot.classList.add("facedown");
      await play(slot,[{transform:"translate("+(a.x-b.x)+"px,"+(a.y-b.y)+"px) scale(.64)",opacity:.1},{opacity:1,offset:.3},{transform:"none",opacity:1}],
        {duration:240,delay:Math.min(i,5)*20,easing:"cubic-bezier(.2,1.1,.4,1)",fill:"backwards"});
      if(!card)return;
      await play(slot,[{transform:"scaleX(1)"},{transform:"scaleX(0)"}],{duration:80,delay:slot.classList.contains("bright")?260:0});
      slot.classList.remove("facedown");
      await play(slot,[{transform:"scaleX(0)"},{transform:"scaleX(1)"}],{duration:110});
    })).catch(()=>{}).then(()=>{if(tray===token)land()});
  }
  // revealing --land--> shown。翻到一半被点就直接落定。
  function land(){
    if(machine.state!=="revealing")return;
    for(const a of tray.getAnimations({subtree:true}))a.cancel();
    for(const n of tray.querySelectorAll(".facedown"))n.classList.remove("facedown");
    tray.classList.remove("revealing");
    machine.send("land");
  }
  // shown --collect--> stowing：桌上清空和仓库里出现是同一步，每张飞到自己的位置。
  function collect(){
    land();
    if(machine.state!=="shown")return;
    if(focusCards.length)dismiss();
    const from=new Map();
    const pile=tray.querySelector(".lootRest")?.getBoundingClientRect();
    for(const n of tray.querySelectorAll(".lootSlot>.tile"))from.set(n.dataset.key,n.getBoundingClientRect());
    if(pile)for(const k of rest.slice(0,CAP))from.set(k,pile);
    const moving=[...from].filter(([k])=>holding.has(k)&&inBag(k)).slice(0,CAP);
    machine.send("collect");quiet=at;
    holding.clear();tray.remove();tray=row=bar=null;rest=[];keys=[];
    renderStore();badge();
    const token=++flying;
    if(reduced||!moving.length)return settle();
    const home=new Map();
    for(const n of grid.children)for(const k of n.group?.keys||(n.dataset.key?[n.dataset.key]:[]))if(!home.has(k))home.set(k,n);
    const view=shelf.getBoundingClientRect();
    for(const [k,r] of moving){
      const n=home.get(k),t=n?.getBoundingClientRect(),origin={...centerRect(r),w:r.width};
      const seen=t&&t.width&&t.bottom>view.top&&t.top<view.bottom;
      if(seen){
        const single=!n.group;
        if(single)n.classList.add("arriving");
        PaperStack.returnFrom(k,origin,n,null,false,!single);
      }else{
        // 位置在视野外（或被筛掉）：飞向仓库那一头的边。
        const y=t?.width&&t.bottom<=view.top?view.top:view.bottom-20;
        PaperStack.returnFrom(k,origin,shelf,{x:t?.width?clamp(t.left+t.width/2,view.left+30,view.right-30):view.left+view.width/2,y,w:64},false);
      }
    }
    setTimeout(()=>{if(token===flying)settle()},340);
  }
  function settle(){if(machine.state==="stowing")machine.send("settle")}
  // 一笔写入完成：桌上的牌可能刚上场、进了合成或被装进孔里，对应的格子撤下。
  function sync(){
    if(!tray)return;
    let gone=false;
    for(const k of holding)if(!inBag(k)){holding.delete(k);gone=true}
    for(const n of tray.querySelectorAll(".lootSlot"))if(!holding.has(n.firstElementChild.dataset.key))n.remove();
    rest=rest.filter(k=>holding.has(k));
    if(gone&&!holding.size)collect();
    badge();
  }
  // 自动开箱开出来的直接进仓库，宝箱上记“新 N”，点开再看。
  function opened(events){
    for(const e of events)if(e.type==="pack_auto")auto=auto.concat(e.got||[]).slice(-200);
  }
  // 摊着时仓库不理会悬停。收下以后牌挪到了指针底下，指针真动了才算，不会自己摊开一堆。
  let at=null,quiet=null;
  addEventListener("pointerdown",e=>{at={x:e.clientX,y:e.clientY}},true);
  function still(e){
    if(active())return true;
    if(quiet&&Math.hypot(e.clientX-quiet.x,e.clientY-quiet.y)>interactionGraph.timing.slop)quiet=null;
    return !!quiet;
  }
  addEventListener("resize",place);
  new MutationObserver(place).observe(formation,{attributes:true,attributeFilter:["hidden"]});
  desk.registry.subscribe(batch=>{if(batch.some(e=>e.name==="trade"&&e.event==="finish"))queueMicrotask(sync)});
  return {tap,collect,still,badge,opened,holds:k=>holding.has(k),owns:n=>!!tray?.contains(n),get active(){return active()},get count(){return holding.size}};
})();
