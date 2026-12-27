// 读牌与手牌共用移动阈值。松手后仅拦截本次手势合成的点击，下一次按下立即生效。
function bindCourtSwipe(main,focus,cycle){
  let down,skip=false;
  const {cardSlop,cycle:distance}=interactionGraph.timing;
  main.addEventListener("pointerdown",e=>{
    skip=false;down=null;
    const id=focus();
    if(!id||!e.isPrimary||e.button||!e.target.closest(".face,.copy")||e.target.closest("select,.copy button"))return;
    down={id,pointer:e.pointerId,x:e.clientX,y:e.clientY};
  });
  main.addEventListener("pointermove",e=>{
    if(down?.pointer===e.pointerId&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>cardSlop)skip=true;
  });
  main.addEventListener("pointercancel",()=>{down=null;skip=true});
  main.addEventListener("pointerup",e=>{
    const p=down;down=null;
    if(!p||p.pointer!==e.pointerId||p.id!==focus())return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(Math.hypot(dx,dy)>cardSlop)skip=true;
    if(Math.abs(dx)>distance&&Math.abs(dx)>Math.abs(dy))cycle(dx<0?1:-1);
  });
  main.addEventListener("click",e=>{
    if(skip&&e.detail){e.stopImmediatePropagation();e.preventDefault()}
  },true);
}
// 全屏 dialog 捕获背景手势。穿过 Shadow DOM 取实际命中对象，避免把卡面和操作当空白。
function bindDetailBackground(dialog,detailId,back){
  let press=null;
  const target=e=>e.composedPath()[0];
  const background=e=>!target(e).closest("button,input,textarea,select,a,.paper,.deckHero,.tile,.lead,#dock");
  function cancel(){press=null}
  dialog.addEventListener("pointerdown",e=>{
    cancel();
    const detail=detailId();
    if(!detail||!e.isPrimary||e.button||drag||!background(e))return;
    press={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,detail};
  },true);
  dialog.addEventListener("pointermove",e=>{
    if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>interactionGraph.timing.slop)cancel();
  },true);
  dialog.addEventListener("pointercancel",cancel,true);
  dialog.addEventListener("pointerup",e=>{
    const p=press;cancel();
    if(!p||p.id!==e.pointerId||detailId()!==p.detail||!background(e))return;
    if(backgroundAction(p,e)==="dismiss")back();
  },true);
  // 归位期间浏览器还可能合成 click，不能再点到下层。
  dialog.addEventListener("click",e=>{
    if(e.detail&&background(e)){e.preventDefault();e.stopImmediatePropagation()}
  },true);
}
// 城务借用牌桌的游戏、时钟和素材。面板只管理选牌、动画和返回位置。
const court=(()=>{
  const pages={overview:courtOverview,talents:courtTalents,route:courtRoute,bounty:courtBounty,ledger:courtLedger,roster:courtRoster,spec:courtSpec,stage:courtStage};
  const memory={},icons={},names={};
  let dialog,page,back,slot;
  function prepare(){
    if(icons.raid)return;
    for(const [key,v] of deckModels.index()){
      if(v.root!=="region")continue;
      names[key]=v.name;
      if(assets.scenes.tiles[key])continue;
      let image=typeof v.art==="string"&&host.icon(v.art);
      if(!image){
        const n=Number.isInteger(v.art)?v.art:19;
        image=el("canvas");image.width=image.height=96;
        const ctx=image.getContext("2d");ctx.imageSmoothingEnabled=false;
        ctx.drawImage(images.treasury,n%12*48,Math.floor(n/12)*48,48,48,0,0,96,96);
      }
      icons[key]=image;
    }
    for(const r of DATA.runes){
      const key=game.statOf(r.id);
      icons[key]=host.icon("icon.t."+key);
    }
    icons.raid=icons.legion_atk;
    for(const k of ["knight","priest","mage","hunter","novice"])icons[k]=host.icon("adv."+k);
    for(const [kind,rows] of [["boss",DATA.bosses],["mob",DATA.mobs]]){
      for(const r of rows){
        const k=kind+"."+r.id;
        icons[k]=host.icon(k+".portrait")||host.icon(k);
      }
    }
  }
  function fit(){
    if(!dialog)return;
    const y=formation.hidden?$(".treasury").getBoundingClientRect().bottom:formation.getBoundingClientRect().bottom+5;
    CardKit.present.layout.battle(dialog,y);
    page?.resize();
  }
  function close(){
    if(!dialog)return;
    page?.dispose();page=null;
    removeEventListener("resize",fit);
    dialog.close();dialog.remove();dialog=null;
    host.deckVisible(foldingDeck.active);host.save();
    campaign.reconcile();
    if(slot!=null)shelfRange.position=slot;
    if(back?.isConnected)back.focus({preventScroll:true});
    back=null;
  }
  // 和牌桌共用交易门。引擎成功后才保存并刷新固定到手牌的引用。
  function commitAction(run,confirm=false){
    const submit=confirm?desk.gate.request:desk.write;
    return submit(()=>{
      const result=run();
      if(!result?.ok)return false;
      host.save();
      for(const k of textures.keys())if(k.startsWith("ref:leaf:"))textures.delete(k);
      refreshReferenceViews();
      return true;
    });
  }
  function open(entry,node,options={}){
    if(!host?.rail||cityLab)return false;
    const leaf=deckModels.index().get(entry);
    const id=entry.startsWith("hunt:")?"hunt":leaf?.root||entry;
    const group=node?.closest("#plans")&&overviewIds.includes(id)?"overview":({rune:"talents",region:"route",hunt:"bounty",goal:"ledger",report:"ledger",team:"roster",jail:"roster",spec:"spec",dress:"stage",crew:"stage"})[id];
    if(!group)return false;
    if(id==="dress"&&!host.canDress(options.kind,options.uid))return true;
    if(group==="spec"&&!game.findBoss(options.uid))return true;
    if(dialog||drag||desk.trade.state!=="idle"||foldingDeck.active&&!node?.closest("#folio"))return true;
    const route=id==="hunt"?"region":id==="jail"?"team":id;
    if(group!=="overview"&&!host.available(route)){notify(host.need(route));return true}
    const source=node?.getBoundingClientRect();
    if(group!=="overview")prepare();
    back=node||document.activeElement;slot=shelfRange.position;
    menu.close();hidePreview();spread.close(true);
    dialog=el("dialog",document.body);dialog.id="court";dialog.dataset.page=group;
    dialog.setAttribute("aria-label",group==="stage"?host.text(id+"_title"):systems.title(id));
    const root=el("div",dialog).attachShadow({mode:"open"});
    CardKit.present.layout.court(root,group,courtStyles);
    const main=el("main",root),section=el("section",main),shade=el("div");
    let pressed=false;
    bindDetailBackground(dialog,()=>group==="overview"?entry:page?.state[1],
      ()=>{pressed=false;if(page?.dismiss)page.dismiss();else page?.keydown({key:"Escape"})});
    dialog.oncancel=e=>{e.preventDefault();drag?finishDrag():page?.keydown({key:"Escape"})};
    dialog.onkeydown=e=>{
      if(e.composedPath()[0]?.matches("select")&&e.key!=="Escape")return;
      if(["ArrowLeft","ArrowRight","Escape"].includes(e.key)){
        e.preventDefault();e.stopPropagation();if(drag){if(e.key==="Escape")finishDrag();return}page?.keydown(e);
      }
    };
    // 指针事件只在本页内处理，避免松手时命中背后的手牌或仓库。
    for(const type of ["pointerdown","pointermove","pointerup","click"])dialog.addEventListener(type,e=>e.stopPropagation());
    // 手牌在 pointerup 时打开城务。触屏随后合成的 click 不能落到新页上。
    dialog.addEventListener("pointerdown",()=>{pressed=true},true);
    dialog.addEventListener("pointercancel",()=>{pressed=false},true);
    dialog.addEventListener("click",e=>{
      if(e.detail&&!pressed){e.preventDefault();e.stopImmediatePropagation()}
      pressed=false;
    },true);
    dialog.showModal();host.deckVisible(true);fit();
    try{
      page=pages[group]({options,source,commitAction,root,main,section,shade,icons,names,kinds:txt.kinds,tiers:DATA.balance.tier_hp.map((_,i)=>host.tierName(i)),G:game,entry,memory:memory[group]??={},townView:close});
      const pin=el("button",shade,null,"pin");
      let lastPin,restore,hideHand;
      // 详情标题可拖进手牌，正文保留左右划牌。小牌仍可上下滚动。
      const carry={
        allow(e,node){
          const r=node.getBoundingClientRect();
          if(page.state[0]!=="详情"||!node.closest(".flying")||e.clientY>r.top+r.height*.23)return false;
          e.stopPropagation();return true;
        },
        lift(d){
          CardKit.present.cancel(hideHand);
          restore??=borrowDeckHand(dialog,()=>restore=null);
          dock.inert=false;dialog.classList.add("showHand");
          d.flightRoot=dialog;d.node.classList.add("folioSource");
        },
        release(d,outcome){
          pressed=false;dock.inert=true;d.node.classList.remove("folioSource");
          updatePin();
          hideHand=CardKit.present.hold(outcome?"handSuccess":"handCancel",()=>restore?.());
        }
      };
      function updatePin(){
        const next=page.state.join("/")+"/"+handTree.keys.join(",");
        if(next===lastPin)return;
        lastPin=next;
        const current=page.state[1];
        const k=group==="talents"?"tal:"+current:group==="bounty"?"hunt:"+current:current;
        pin.hidden=!current||group==="ledger"||group==="roster"||group==="spec"||group==="stage"||!deckModels.index().has(k);
        if(pin.hidden)return;
        const key=references.key("leaf:"+k),held=handTree.keys.includes(key);
        const face=root.querySelector('.flying [aria-expanded="true"]');
        if(face&&!face.entry)bind(face,key,()=>{},null,carry);
        pin.textContent=held?"✓":"＋";
        pin.setAttribute("aria-label",held?L.decks.pinned:L.decks.pin);
        pin.disabled=page.state[0]!=="详情"||held&&!hand.entries.includes(key);
        pin.onclick=e=>{
          e.stopPropagation();
          if(held)commitHand({from:[hand.entries.indexOf(key)]});else add(key);
          updatePin();
        };
      }
      main.addEventListener("focusin",updatePin);
      const observer=new MutationObserver(updatePin);
      observer.observe(shade,{attributes:true,attributeFilter:["inert"]});
      observer.observe(section,{attributes:true,attributeFilter:["inert"]});
      const prev=page.dispose;
      page.dispose=()=>{observer.disconnect();CardKit.present.cancel(hideHand);restore?.();prev()};
      page.updatePin=updatePin;updatePin();
    }catch(err){close();throw err}
    addEventListener("resize",fit);
    return true;
  }
  function consume(events){
    if(!page)return;
    page.consume(events,performance.now());page.updatePin();
  }
  return {open,consume,get active(){return !!dialog},get state(){return page?.state}};
})();
