// A view over reference cards. It owns no inventory and never advances time.
const foldingDeck=(()=>{
  const state=desk.registry.bind("deck"),memory=new Map();
  const ref=id=>references.key(id.startsWith("civic:")&&systems.ids().includes(id.slice(6))?"city:"+id.slice(6):"leaf:"+id);
  const get=id=>deckModels.index().get(id);
  const icons=new Map();
  let returnKey,back,motion;
  const path=[];
  const d=()=>L.decks;
  let dialog,title,tabs,stage,rail,status,origin,selected,hero,content,actions,field,scope,pin,timer,stamp;
  const active=()=>state.state!=="closed";
  function paint(id,big=false){
    const e=get(id),locked=e.locked?.(),ink=locked?"#988eab":e.ink;
    const scene=assets.scenes.tiles[e.art];
    if(!scene&&!icons.has(e.art)){
      const icon=typeof e.art==="string"&&host.icon(e.art);
      icons.set(e.art,icon?{portrait:icon}:{art:"treasury",itemAt:Number.isInteger(e.art)?e.art:19});
    }
    const canvas=el("canvas");
    painter(canvas)({kind:"reference",ink,glow:ink,name:e.name,badge:e.tag?.(),slotsView:[],
      cover:scene?{scene:e.art,locked}:icons.get(e.art)},big?"folio":"reference",false,{});
    return canvas;
  }
  const rect=n=>motion.measure(n);
  function card(parent,id){
    const n=tile(parent,ref(id));
    n.dataset.leaf=id;

    n.onpointerenter=e=>{if(e.pointerType==="mouse")n.motion.pose({hover:true})};
    n.onpointerleave=()=>n.motion.pose({hover:false});
    n.onpointermove=e=>{if(e.pointerType==="mouse")n.motion.point(e.clientX,e.clientY)};
    bind(n,ref(id),()=>select(id,n),null,dragSource(parent));
    return n;
  }
  // Borrow the real hand inside the modal top layer. No duplicate hand model,
  // drop targets or copied event handlers. Never reparent the captured source.
  let restoreHandLayer=null,hideHand;
  function dragSource(strip=null){
    return {strip,
      allow(e,node){
        if(state.state!=="open"||node.inert)return false;
        if(strip)return true;
        const area=e.target.closest(".leafContent");
        return !e.target.closest("button,textarea,.leafActions")&&(!area||area.scrollHeight<=area.clientHeight);
      },
      lift(d){
        state.send("lift");clearTimeout(hideHand);
        if(!restoreHandLayer){
          const marker=$("#marker"),slot=el("div");
          slot.style.height=dock.offsetHeight+"px";
          const left=dock.scrollLeft;
          dock.replaceWith(slot);dialog.append(dock,marker);dock.scrollLeft=left;
          restoreHandLayer=()=>{
            const x=dock.scrollLeft;
            dock.inert=false;slot.replaceWith(dock);document.body.append(marker);dock.scrollLeft=x;
            dialog.classList.remove("showHand");restoreHandLayer=null;
          };
        }
        dock.inert=false;dialog.classList.add("showHand");
        d.flightRoot=dialog;
        d.node.classList.add("folioSource");
        status.textContent=handTree.keys.includes(d.entry)?L.decks.pinned:"";
      },
      release(d,outcome){
        dock.inert=true;state.send("release");d.node.classList.remove("folioSource");
        updatePin();
        if(outcome?.target.container==="collection")status.textContent=L.decks.pinned;
        hideHand=setTimeout(()=>{restoreHandLayer?.();status.textContent=""},reduced?0:outcome?650:240);
      }
    };
  }
  function mount(){
    dialog=el("dialog",document.body);dialog.id="folio";
    const top=el("nav",dialog,null,"deckTop");
    title=el("b",top);scope=el("span",top);
    const closeButton=btn(top,d().back,close);closeButton.autofocus=true;
    back=btn(top,"",()=>{const key=returnKey;returnKey=null;select(key,hero)});
    back.hidden=true;
    tabs=el("nav",dialog,null,"deckTabs");
    stage=el("section",dialog,null,"deckStage");
    motion=createDeckMotion(stage,paint,()=>reduced);
    status=el("output",dialog);status.setAttribute("aria-live","polite");
    rail=el("section",dialog,null,"deckRail");
    for(const n of [tabs,rail])n.onwheel=e=>{
      if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();n.scrollLeft+=e.deltaY}
    };
    dialog.oncancel=e=>{e.preventDefault();if(drag?.folio)finishDrag();else close()};
    // A release after Escape can synthesize a click on the common ancestor.
    // Only a gesture started and completed on the backdrop closes a layer.
    let backdrop=null;
    dialog.onpointerdown=e=>{
      backdrop=e.isPrimary&&!e.button&&[dialog,stage].includes(e.target)?e.target:null;
    };
    dialog.onpointercancel=()=>{backdrop=null};
    dialog.onclick=e=>{
      const own=backdrop===e.target;
      backdrop=null;
      if(own)close();
    };
    dialog.onkeydown=e=>{
      if(e.key==="Escape"&&drag){e.preventDefault();finishDrag();return}
      if(e.target===field||drag)return;
      if(["ArrowLeft","ArrowRight"].includes(e.key)){
        const n=rail.querySelector(".chosen");
        (e.key==="ArrowLeft"?n?.previousElementSibling:n?.nextElementSibling)?.click();e.preventDefault();
      }
    };
  }
  function available(group,focus){
    return group.keys.filter(k=>k===focus||get(k).visible?.()!==false);
  }
  function first(group){
    const list=available(group);
    return list.includes(memory.get(group.section))?memory.get(group.section):list.find(k=>get(k).preferred?.())||list[0];
  }
  function open(id,node){
    if(active())return;
    const root=id==="hunt"||id.startsWith("map:")?"region":get(id)?.root||id;
    if(root!=="civic"&&!host.available(root)){notify(host.need(root));return}
    if(!dialog)mount();
    if(!state.send("open"))return;
    dialog.classList.toggle("civic",root==="civic");
    path.length=0;rail.classList.remove("retract");
    origin=node;returnKey=null;back.hidden=true;hidePreview();
    const groups=[...deckModels.groups.values()].filter(g=>g.root===root);
    const key=get(id)?id:id==="hunt"?first(deckModels.groups.get("region/hunt")):memory.get(root)||first(groups[0]);
    host.deckVisible(true);dialog.showModal();selected=null;
    select(key,node,true);
    timer=setInterval(update,550);
  }
  function close(){
    if(drag?.folio){finishDrag();return}
    const hub=get(selected)?.hub;
    if(hub&&state.state==="open")return select(hub,stage.querySelector(".wing.left .tile"));
    if(!state.send("close"))return;
    clearInterval(timer);clearTimeout(hideHand);restoreHandLayer?.();
    motion.snapshot();
    rail.classList.add("retract");
    for(const w of stage.querySelectorAll(".wing"))w.inert=true;
    motion.move(hero,rect(origin),()=>{
      motion.reset();
      host.deckVisible(false);dialog.close();stage.replaceChildren();rail.replaceChildren();state.send("arrive");
      origin?.focus({preventScroll:true});
    },true);
  }
  function drawGroup(entry,from){
    tabs.replaceChildren();rail.replaceChildren();
    title.textContent=entry.root==="civic"?"城务":L.play[entry.root];
    for(const g of deckModels.groups.values()){
      if(g.root!==entry.root||!available(g,selected).length)continue;
      const b=btn(tabs,g.label,()=>select(first(g)||selected,b),g.section===entry.section?"active":"");
      b.dataset.section=g.section;
    }
    const keys=available(deckModels.groups.get(entry.section),entry.hub||selected);
    for(const id of keys)card(rail,id);
    tabs.querySelector(".active")?.scrollIntoView({block:"nearest",inline:"nearest"});
    for(const n of rail.children){
      const r=rect(n);
      if(r.x>=-r.w&&r.x<innerWidth+r.w)n.motion.travel((from?.x??innerWidth/2)-r.x,-r.w*.8,.08);
    }
  }
  function select(id,node,opening=false){
    if(drag||!opening&&!state.send("choose"))return;
    const prev=get(selected),entry=get(id),from=rect(node);
    if(!entry||id===selected)return;
    status.textContent="";
    back.hidden=!returnKey;
    if(returnKey)back.textContent="↩ "+get(returnKey).name;
    motion.snapshot();
    if(entry.root==="civic")path.length=0;
    else if(node?.closest(".wing")){
      if(path.at(-1)===id)path.pop();
      else path.push(selected);
    }else path.length=0;
    selected=id;memory.set(entry.root,id);memory.set(entry.section,id);
    const groupChanged=prev?.section!==entry.section;
    if(groupChanged)drawGroup(entry,from);
    markSelected(entry.hub||id,groupChanged);
    showCard(id,entry,from);
  }
  function markSelected(id,groupChanged){
    for(const n of rail.children){
      const yes=n.dataset.leaf===id;
      n.classList.toggle("chosen",yes);n.setAttribute("aria-pressed",String(yes));
      n.motion.pose({rise:yes?-11:0});
      if(yes)n.scrollIntoView({block:"nearest",inline:"center",behavior:groupChanged||reduced?"instant":"smooth"});
    }
  }
  function showCard(id,entry,from){
    const old=hero;
    if(old&&old.isConnected){
      old.inert=true;
      field?.removeAttribute("id");
    }
    for(const wing of stage.querySelectorAll(".wing"))wing.remove();
    hero=el("article",stage,null,"deckHero");hero.dataset.id=id;hero.style.setProperty("--ink",entry.ink);
    hero.dataset.key=ref(id);
    bind(hero,ref(id),()=>{},null,dragSource());
    hero.append(paint(id,true));hero.classList.toggle("scenic",!!assets.scenes.tiles[entry.art]);
    el("b",hero,entry.tag?.(),"leafBadge");
    pin=btn(hero,"＋",togglePin,"deckPin");
    content=el("section",hero,null,"leafContent");
    actions=el("nav",hero,null,"leafActions");
    field=null;stamp="";
    const view=update();
    const source=path.at(-1);
    if(source&&![view.left,view.right].some(link=>link?.keys.includes(source))){
      view.left={label:deckModels.groups.get(get(source).section).label,keys:[source,...(view.left?.keys||[])]};
    }
    for(const [side,link] of [["left",view.left],["right",view.right]]){
      const links=link?.keys.filter(k=>get(k));
      if(!links?.length)continue;
      const wing=el("div",stage,null,"wing "+side);
      el("span",wing,link.label);
      const strip=el("div",wing);
      for(const k of links)card(strip,k);
      const returning=[...strip.children].find(n=>n.dataset.leaf===old?.dataset.id);
      if(returning)strip.scrollLeft=returning.offsetLeft-strip.offsetLeft-(strip.clientWidth-returning.offsetWidth)/2;
    }
    motion.move(hero,from,()=>{if(state.state==="opening")state.send("arrive")});
  }
  function togglePin(){
    if(state.state!=="open")return;
    const key=ref(selected),i=hand.entries.indexOf(key);
    if(i>=0)commitHand({from:[i]});else if(!handTree.keys.includes(key))add(key);
    updatePin();
  }
  function updatePin(){
    const held=handTree.keys.includes(ref(selected));
    pin.textContent=held?"✓":"＋";pin.title=held?d().pinned:d().pin;
    pin.setAttribute("aria-label",pin.title);pin.disabled=held&&!hand.entries.includes(ref(selected));
  }
  function update(){
    const e=get(selected);
    const s=game.state;
    if(e.root==="civic")title.textContent=e.subtitle||get(e.hub)?.subtitle||"城务";
    scope.textContent=e.root==="civic"?"试演":e.root==="region"?txt.areas[s.region]+" · "+(game.heatOf(s.region)+1)+"★":L.play.magic+" "+host.fmt(s.magic);
    updatePin();
    if(field)return;
    const view=e.read();
    const sig=JSON.stringify([e.tag?.(),view.lines,view.actions?.map(a=>[a.label,!!a.disabled,a.jump])]);
    if(sig===stamp)return view;
    stamp=sig;
    hero.querySelector(".leafBadge").textContent=e.tag?.()||"";
    content.replaceChildren();actions.replaceChildren();
    for(const line of view.lines||[])if(line)el("div",content,line);
    if(e.slots){
      drawSlots(e.slots);
      el("small",content,e.summary(),"rackSummary");
    }
    if(view.field!==undefined){
      field=el("textarea",content);field.id="save-box";field.spellcheck=false;field.value=view.field;
      field.readOnly=!view.editable;field.placeholder=host.text("save_ph");
      field.setAttribute("aria-label",e.name);
    }
    content.classList.toggle("scrollable",content.scrollHeight>content.clientHeight);
    for(const a of view.actions||[]){
      const b=btn(actions,a.label,()=>operate(a));b.disabled=!!a.disabled;
      if(a.copy)b.dataset.exp="1";
    }
    return view;
  }
  // A deck entry may expose typed sockets. The model tests compatibility
  // again at commit, independently of the previewed target.
  const socket={
    resolve(source,point){
      const node=point.closest("[data-leaf-slot]");
      if(!node||!hero?.contains(node)||state.state!=="carrying")return null;
      const model=get(selected)?.slots,at=+node.dataset.leafSlot;
      const key=source.node.dataset.leaf;
      const ok=model?.accepts(key,at);
      return {type:decideInput("leafSocket",{compatible:ok}),node,id:selected,at,version:model?.current()[at]};
    },
    commit(source,target){
      const model=get(selected)?.slots,key=source.node.dataset.leaf;
      if(selected!==target.id||!hero.contains(target.node)||!model?.accepts(key,target.at))return null;
      model.put(key,target.at);
      stamp="";update();
      return {landing:hero.querySelector('[data-leaf-slot="'+target.at+'"]')};
    }
  };
  function drawSlots(model){
    const slots=el("nav",content,null,"leafSlots");
    model.current().forEach((id,i)=>{
      const b=btn(slots,"",()=>{if(id&&state.state==="open"){model.put(null,i);stamp="";update()}});
      b.dataset.leafSlot=i;
      if(id)b.append(paint(id));
      else el("span",b,model.mark?.(i)||"＋");
      b.setAttribute("aria-label",model.label(i,id));
      b.title=b.getAttribute("aria-label");
    });
  }
  function operate(a){
    if(state.state!=="open"||a.disabled)return;
    if(a.demo){
      a.demo();
      stamp="";update();
      if(!reduced)hero.animate([{filter:"brightness(1.28)"},{filter:"brightness(1)"}],{duration:240});
      return;
    }
    if(a.jump){
      const e=get(a.jump);
      if(e.root!=="civic"&&!host.available(e.root)){status.textContent=host.need(e.root);return}
      if(e.root!==get(selected).root)returnKey=selected;
      return select(a.jump,[...stage.querySelectorAll(".wing .tile")].find(n=>n.dataset.leaf===a.jump)||hero);
    }
    if(a.copy){
      field.focus();field.select();
      navigator.clipboard?.writeText(field.value).then(()=>status.textContent=host.text("save_copied"),()=>{});
      return;
    }
    const raw=field?.value;
    function perform(){
      const r=a.run(raw);
      if(!r?.ok){status.textContent=a.failure||d().noChange;return false}
      host.save();
      if(a.reload)return true;
      if(a.after){close();a.after();return true}
      for(const k of textures.keys())if(k.startsWith("ref:leaf:"))textures.delete(k);
      refreshReferenceViews();
      status.textContent="";
      const entry=get(selected);
      const keys=available(deckModels.groups.get(entry.section),selected);
      if(keys.join()!==[...rail.children].map(n=>n.dataset.leaf).join()||a.regroup){
        drawGroup(entry,rect(hero));markSelected(selected,true);
      }
      hero.querySelector("canvas").replaceWith(paint(selected,true));
      stamp="";update();
      if(!reduced)hero.animate([{filter:"brightness(1.25)"},{filter:"brightness(1)"}],{duration:240});
      return true;
    }
    if(!a.confirm)return desk.write(perform);
    if(!state.send("ask"))return;
    review(get(selected).name,[ref(selected)],a.confirm,d().confirm,()=>{state.send("resolve");return perform()},()=>state.send("resolve"));
  }
  return {socket,open,paint,get state(){return state.state},get active(){return active()}};
})();
