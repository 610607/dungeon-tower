// 同一次命中只保留实例、来源路径和冻结后的成员列表。所有入口共用 M10。
const menu=(()=>{
  const A=L.actions,machine=desk.actions;
  const selector=".tile[data-key],#read .fullCard,.token[data-tool]";
  let current=null,layer,spot,rows=[],resume=null,anchor=null;
  const names=keys=>[...new Set(keys)].filter(k=>catalog[k]);
  const pathOf=n=>handPath(n,n.source?.at(-1)??(n.dataset.entry!=null?+n.dataset.entry:null));
  function context(node,hit){
    if(node.dataset.tool)return {node,tool:node.dataset.tool};
    const key=hit?"glyph:"+hit.line.rune.uid:node.dataset.key;
    const card=catalog[key]||references.get(key);if(!card)return;
    const group=!hit&&node.group,keys=names(group?group.keys:[key]);
    const path=hit?null:pathOf(node),entry=group?node.entry:key;
    return {node,key,card,group,entry,path,keys,hit,manual:path&&Array.isArray(entry?.entries)};
  }
  function position(){
    if(!current)return;
    const n=current.node,r=n.getBoundingClientRect(),w=innerWidth,h=innerHeight;
    if(!n.isConnected||!r.width||r.right<0||r.left>w||r.top>h||r.bottom<0){close();return}
    const box=(node,x,y)=>{node.style.left=x+"px";node.style.top=y+"px"};
    box(spot,r.left-3,r.top-3);
    spot.style.width=r.width+6+"px";spot.style.height=r.height+6+"px";
    const x=r.left+r.width/2,above=r.top-8,below=h-r.bottom-8;
    const heights=rows.map(b=>b.offsetHeight),sum=heights.reduce((a,b)=>a+b+6,0);
    const split=above>heights[0]+6&&below>(heights[1]||0)+6;
    let top=above>=sum?above-sum:r.bottom+8;
    if(!split&&Math.max(above,below)<sum)top=clamp((h-sum)/2,6,h-sum-6);
    for(const [i,b] of rows.entries()){
      const width=b.offsetWidth;
      let left=clamp(x-width/2,6,w-width-6),y=split?(i?r.bottom+9:r.top-heights[i]-9):top;
      if(!split&&Math.max(above,below)<sum){
        if(r.left>width+16)left=r.left-width-9;
        else if(w-r.right>width+16)left=r.right+9;
        else y=i?h-heights[i]-7:7;
      }
      box(b,left,y);top+=heights[i]+6;
    }
    const glyph=layer.querySelector(".actGlyph");
    if(glyph)box(glyph,clamp(x-32,5,w-69),clamp(r.top+(r.height-glyph.offsetHeight)/2,5,h-glyph.offsetHeight-5));
  }
  // 与摊牌和符文页共用时钟与阻尼。收栏只保留失去命中能力的最后几帧。
  function slide(bar,opening){
    if(reduced){if(!opening)bar.remove();return}
    const pos=bar.pose??={y:bar.dir};
    const velocity=bar.velocity??={y:0};
    const target={y:opening?0:bar.dir};
    const spring=CardKit.body();
    let last=performance.now();
    bar.goal=target;
    function tick(now){
      if(!bar.isConnected||bar.goal!==target)return;
      spring.resize(pos,velocity,target,clamp((now-last)/1000,.004,.08));
      last=now;
      bar.style.translate="0 "+pos.y+"px";
      bar.style.opacity=clamp(1-pos.y/bar.dir,0,1);
      if(Math.abs(pos.y-target.y)>.2||Math.abs(velocity.y)>8)CardKit.frame(tick);
      else if(!opening)bar.remove();
      else{bar.style.translate="";bar.style.opacity=""}
    }
    tick(last);
  }
  // run：点了一项并执行；close：没选就关。
  function close(event){
    if(!current)return;
    const n=current.node;
    current=null;machine.send(event==="run"?"run":"close");n.classList.remove("actSource");
    const restore=layer.contains(document.activeElement);
    for(const b of rows){
      b.inert=true;b.classList.add("departing");document.body.append(b);slide(b,false);
    }
    layer.remove();rows=[];
    if(restore)(n.isConnected?n:$("#trail button"))?.focus({preventScroll:true});
    if(!drag&&!spread.locked&&spread.owns(n)&&!n.matches(":hover"))spread.schedule();
  }
  function command(id,fn,text=A[id],keep=false){return {id,text,fn,keep}}
  const follow=(id,fn,text)=>command(id,fn,text,true);
  function render(groups){
    for(const b of rows)b.remove();
    rows=[];
    for(const group of groups){
      const items=group.filter(Boolean);if(!items.length)continue;
      const bar=el("div",layer,null,"actStrip");
      rows.push(bar);
      if(items.length>4||items.some(a=>a.wrap))bar.classList.add("wrapped");
      for(const action of items){
        if(action.nodeType){bar.append(action);continue}
        const {id,text,fn,keep}=action;
        const b=btn(bar,text,()=>{
          if(!current||machine.state==="pressed"||drag||!current.node.isConnected)return;
          const c=current;
          if(!keep)close("run");
          fn(c);
        });
        b.dataset.id=id;b.title=text;b.setAttribute("role","menuitem");
      }
    }
    position();
    if(!current)return;
    for(const b of rows){
      b.dir=current.node.getBoundingClientRect().top>b.offsetTop?24:-24;
      b.style.setProperty("--accent",layer.style.getPropertyValue("--accent")||"#ffc56f");
      slide(b,true);
    }
    if(machine.state!=="pressed")layer.querySelector("input,button")?.focus({preventScroll:true});
  }
  function back(){
    if(machine.send("back"))main(current);
    else close();
  }
  function choose(body,actions){
    if(machine.state!=="choosing"&&!machine.send("choose"))return;
    render([body,[...actions,follow("back",back)]]);
  }
  function field(label,value,done,type="text",max){
    const input=el("input");
    input.type=type;input.placeholder=label;input.value=value;input.maxLength=16;
    input.setAttribute("aria-label",label);
    if(type==="number"){input.min=1;input.max=max}
    const submit=()=>{
      const v=input.value.trim();
      if(!v||!input.reportValidity())return;
      close();done(v);
    };
    input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();submit()}};
    choose([input,follow("save",submit)],[]);
    input.focus({preventScroll:true});input.select();
  }
  function mark(c,op){
    const {keys}=c,prop=op==="lock"?"locked":"junk",conflict=op==="lock"?"junk":"locked";
    const supported=keys.filter(k=>desk.supports(catalog[k]?.kind,op));
    if(!supported.length)return;
    const set=supported.filter(k=>catalog[k][prop]);
    const off=supported.filter(k=>!catalog[k][prop]&&!catalog[k][conflict]);
    const skipped=keys.length-set.length-off.length;
    const run=(batch,value)=>desk.write(()=>{
      const owners=Object.fromEntries(batch.map(k=>[catalog[k].uid,catalog[k].owner]));
      const r=game.cardWork({op,keys:batch,set:value,owners});
      if(!r.ok){notify(A.inactive);return false}
      invalidateInventory();paintMarks();
      notify(A[value?op:op==="lock"?"unlock":"clean"]+" · "+batch.length+L.cards);
    });
    const undo=op==="lock"?"unlock":"clean";
    if(!c.group){
      if(skipped)return command(op,()=>notify(A[op+"Conflict"]));
      return command(set.length?undo:op,()=>run(supported,!set.length));
    }
    const count=n=>n+L.cards;
    return follow(op,()=>choose([el("small",null,A[op]+" "+set.length+"/"+keys.length+
      (skipped?" · "+A.omitted+" "+count(skipped):""))],[
      off.length&&command(op,()=>run(off,true),A[op]+" "+count(off.length)),
      set.length&&command(undo,()=>run(set,false),A[undo]+" "+count(set.length))
    ]),A[op]+" "+set.length+"/"+keys.length);
  }
  function editLabels(c){
    const {keys}=c;
    const change=(tag,on)=>desk.write(()=>{
      for(const k of keys){
        const s=new Set(book.labels[k]||[]);
        if(on)s.add(tag);else s.delete(tag);
        if(s.size)book.labels[k]=[...s];else delete book.labels[k];
      }
      persistBook();invalidateInventory();paintMarks();notify((on?"＋ ":"− ")+tag);
    });
    const tags=[...new Set(Object.values(book.labels).flat())];
    const list=tags.map(tag=>{
      const n=keys.filter(k=>book.labels[k]?.includes(tag)).length;
      const caption=(n===keys.length?"✓ ":"")+tag+(keys.length>1?" "+n+"/"+keys.length:"");
      if(n&&n!==keys.length)return follow("label",()=>choose([el("small",null,caption)],[
        command("allOn",()=>change(tag,true)),command("allOff",()=>change(tag,false))
      ]),caption);
      return command("label",()=>change(tag,n!==keys.length),caption);
    });
    const input=el("input");input.maxLength=16;input.placeholder=A.labelNew;input.setAttribute("aria-label",A.labelNew);
    const submit=()=>{const v=input.value.trim();if(v){close();change(v,true)}};
    input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();submit()}};
    choose([input,follow("save",submit)],list);
  }
  function star(c){
    if(!favoriteStore)return;
    const {entries,store}=favoriteStore;
    const i=entries.findIndex(v=>same(v,c.entry));
    return command(i>=0?"unstar":c.group?"starPile":"star",()=>desk.write(()=>{
      const op=i>=0?{from:[i]}:{entry:c.entry,to:[]};
      const r=moveCards({labels:book.labels,hand:{entries},compact:true,...op});
      if(!r.ok)return notify(L[r.err]||L.error);
      store(r.hand.entries);paintMarks();
      if(!c.node.isConnected)trayToggle.focus({preventScroll:true});
    }));
  }
  function editPile(c,replace){return desk.write(()=>applyPile(c,replace))}
  function applyPile(c,replace){
    const next=structuredClone(hand),path=c.path.slice(),i=path.pop();
    const list=path.reduce((parent,index)=>parent?.entries[index],next)?.entries;
    if(!list||!same(list[i],c.entry))return notify(A.inactive);
    list.splice(i,1,...replace(list[i]));
    const result=projectCards({query:params(),labels:book.labels,hand:next});
    if(!result.ok)return notify(L.error);
    historyMoves.push(hand);hand=next;handTree=result.hand;multi.reconcile();showDock();save();
  }
  function split(c){
    const source=c.manual?c.entry.entries:c.keys;
    field(A.split,Math.floor(source.length/2),v=>{
      const entry={name:label(c.group),entries:source};
      const halves=[source.slice(0,+v),source.slice(+v)].map(part=>part.length===1?part[0]:{...entry,entries:part});
      if(c.manual)editPile(c,()=>halves);
      else add({name:entry.name,entries:halves});
    },"number",source.length-1);
  }
  function sort(c,group=false){
    if(c.group.keys.some(k=>references.get(k))){
      const name=k=>references.get(k)?.name||txt.names[catalog[k]?.id]||k?.name||"";
      const sorted=[...c.entry.entries].sort((a,b)=>name(a).localeCompare(name(b),"zh"));
      close();editPile(c,p=>[{...p,entries:sorted}]);return;
    }
    const fields=group?["kind","id","rarity"]:["level","rarity","id"];
    choose(fields.map(f=>command(f,()=>{
      const spec={scope:c.keys,groups:group?[f]:[],sort:f,desc:true};
      const result=projectCards({query:spec,hand,labels:book.labels});
      if(!result.ok)return notify(L.error);
      const pile={name:label(c.group),entries:group?result.store.children.map(snapshot):result.store.keys};
      if(c.manual)editPile(c,()=>[pile]);else add(pile);
    },L[f])),[]);
  }
  // 借用同一个摊牌容器。临时封面没有仓库位置，也不写入筛选、手牌或集合。
  function inspect(c,similar=false,host=null){
    const key=host||c.key,r=catalog[key];
    if(!r)return notify(A.inactive);
    const from=c.node.getBoundingClientRect();
    const keys=similar?Object.keys(catalog).filter(k=>catalog[k].kind===r.kind&&catalog[k].id===r.id):[key];
    if(!anchor)anchor={cards:focusCards.map(({key,keys,origin})=>({key,keys,origin})),
      base:$(".spreadBase"),projection:desk.pile.state==="projected"?spread.snapshot():null,top:shelfRange.position,expanded:foldGroup.expanded};
    if(focusCards.length)dismiss();
    if(anchor.holder){spread.close(true);anchor.holder.remove();anchor.holder=null}
    let projection=null;
    if(keys.length>1){
      const holder=anchor.holder=el("div",shelf,null,"actAnchor");
      holder.style.top=shelf.scrollTop+shelf.clientHeight/2+"px";
      const group={keys:keys.slice().reverse(),name:txt.names[r.id]};
      const base=tile(holder,key,group);base.entry=snapshot(group);
      base.tabIndex=-1;projection={base,branch:{group,entry:base.entry}};
    }
    const push=(key,keys)=>{
      if(!enterDetail(projection))return;
      focusCards.push({key,keys,from,origin:c.node});
    };
    push(key,[key]);
    if(keys.length>1)push(keys.find(k=>k!==key),keys);
    details();
    if(host){
      foldGroup.set(true);
      const pos=c.card.owner[1];
      const i=displayCard(host).pages.slice(1).flat().findIndex(s=>s.pos===pos);
      if(i>=0)focusCards[0].node.setPreview?.(i);
    }
  }
  function restore(){
    if(!anchor)return;
    const prior=anchor;anchor=null;
    if(prior.holder){spread.close(true);prior.holder.remove()}
    if(focusCards.length)dismiss();
    if(!prior.projection&&prior.base?.isConnected&&prior.base.motion&&!spread.owns(prior.base))spread.toggle(prior.base);
    for(const item of prior.cards){
      if(!catalog[item.key])continue;
      if(enterDetail(prior.projection))focusCards.push(item);
    }
    details();foldGroup.set(prior.expanded);shelfRange.position=prior.top;
  }
  function settleInspect(){
    if(!focusCards.length&&anchor)queueMicrotask(()=>{if(anchor&&!focusCards.length)restore()});
  }
  function applyFloor(c,target){
    if(focusCards.length)dismiss();
    activatePosition(c.node,c.key,target);
  }
  function deploy(c){
    const slots=activeLayout(),k=c.card.kind;
    const lane=k==="boss"?[slots.boss]:slots[k+"s"];
    function place(i){
      locateFloor(floorIndex);
      const b=formation.querySelector('[data-kind="'+k+'"][data-pos="'+i+'"]');
      if(b)applyFloor(c,{type:"deploy",node:b});
    }
    const empty=lane.findIndex(u=>!u);
    if(host?.quick&&k!=="boss"&&!c.card.place&&empty>=0)return place(empty);
    choose([el("small",null,("B"+(floorIndex+1))+" · "+A.pick)],lane.map((u,i)=>{
      const old=catalog[k+":"+u];
      return command("deploy",()=>place(i),(i+1)+" "+(old?A.replace+txt.names[old.id]:A.blank));
    }));
  }
  function put(c){
    const options=library.list.filter(e=>e.cards).map(e=>command("put",()=>desk.write(()=>{
      const cards=[...new Set([...e.cards,...c.keys])];
      if(cards.length===e.cards.length)return notify(L.duplicate);
      if(!projectCards({query:{scope:cards},hand}).ok)return notify(L.invalid);
      e.cards=cards;library.select(library.active);refreshAll();notify(e.name);
    }),e.name));
    choose(options,[follow("freeze",()=>field(A.freeze,c.group?label(c.group):txt.names[c.card.id],name=>{
      const old=library.active;
      desk.write(()=>{library.put(name,{cards:c.keys});library.select(old);crumbs();notify(name)});
    }))]);
  }
  function extra(c){
    if(!machine.send("more"))return;
    const {entry,keys,key,card:r,group,manual}=c;
    const mixed=group&&group.keys.some(k=>references.get(k));
    const m=mixed?[]:[follow("put",put)];
    if(group){
      if(manual)m.push(follow("rename",()=>field(A.rename,entry.name||label(group),name=>editPile(c,p=>[{...p,name}]))),
        command("ungroup",()=>editPile(c,p=>p.entries)),follow("group",()=>sort(c,true)));
      else m.push(command("sort",settings,L.config));
    }else{
      if(r.place)m.push(command("find",()=>{if(focusCards.length)dismiss();locateFloor(r.place[0])},"B"+(r.place[0]+1)+" "+A.find));
      if(isPlaced(key))m.push(command("withdraw",()=>applyFloor(c,{node:shelf,type:"withdraw"})));
      else if(r.kind in lanes)m.push(follow("deploy",deploy));
      if(desk.supports(r.kind,"attach")&&!r.owner)m.push(command("equip",()=>selectCard({node:c.node,key})));
      const plans=book.plans.filter(p=>p.entries.includes(key));
      if(plans.length)m.push(follow("use",()=>choose(plans.map(p=>command("view",()=>locatePlan(p),p.name)),[]),A.use+" "+plans.length));
    }
    if(!mixed&&keys.some(k=>catalog[k].kind in lanes))m.push(command("makePlan",()=>newPlan(keys)));
    if(!mixed&&keys.some(k=>desk.supports(catalog[k].kind,"merge")))m.push(command("merge",()=>processCards("merge",keys)));
    if(!mixed&&keys.some(k=>desk.supports(catalog[k].kind,"scrap")))m.push(command("scrap",()=>processCards("scrap",keys)));
    render([m.slice(0,4),[...m.slice(4),follow("back",back)]]);
  }
  function main(c){
    if(c.tool){
      const groups=tokenActions(c.tool,c.node).map(row=>row.map(([text,fn])=>command("tool",fn,text)));
      if(!groups.some(row=>row.length))return close();
      if(groups.length>2){
        const extra=groups.splice(2).flat();
        groups[1].push(follow("more",()=>{if(machine.send("more"))render([extra,[follow("back",back)]])}));
      }
      if(multi.eligible(c.node))groups[0].push(command("multi",()=>multi.toggle(c.node),L.multi));
      render(groups);return;
    }
    const {group,card:r,path,entry,keys}=c;
    const first=[star(c),mark(c,"lock"),keys.length&&follow("label",editLabels),mark(c,"junk")];
    if(host&&!group&&r)first.unshift(command("growth",()=>systems.grow(r.kind+":"+r.uid),L.play.growth));
    if(!c.hit&&multi.eligible(c.node))first.push(command("multi",()=>multi.toggle(c.node),L.multi));
    const handAction=path?command("drop",()=>{if(commitHand({from:path})&&c.node.flip)dismiss(c.key)}):command("take",()=>add(entry));
    const more=follow("more",extra);
    if(group){
      const n=c.manual?entry.entries.length:keys.length;
      render([first,[n>1&&follow("split",split),follow("sort",()=>sort(c)),handAction,more]]);
    }else if(r.owner){
      const host=Object.keys(catalog).find(k=>catalog[k].uid===r.owner[0]);
      render([first,[command("owner",()=>inspect(c,false,host)),command("free",()=>{
        if(!session.activate("socket",{entry:c.key,pull:c.hit},{type:"release"}))notify(L.invalid);
        selectCard(null);
      }),command("similar",()=>inspect(c,true)),more]]);
    }else render([first,[command("pin",()=>inspect(c)),command("similar",()=>inspect(c,true)),handAction,more]]);
  }
  function open(node,hit=null,held=false){
    if(!node?.isConnected||drag&&!held||hit&&!hit.line?.rune||document.querySelector("dialog[open]"))return;
    const c=context(node,hit);if(!c)return;
    close();
    if(!machine.send(held?"hold":"open"))return;
    current=c;hidePreview();spread.cancelHover();sockets.show(null);
    node.classList.add("actSource");
    layer=el("section",document.body,null,"actLayer");
    layer.setAttribute("role","menu");layer.setAttribute("aria-label",A.title);
    spot=el("div",layer,null,"actSpot");
    if(c.card)layer.style.setProperty("--accent",ranks[c.card.rarity]);
    if(hit)illustration(layer,c.key).className="actGlyph";
    main(c);
  }
  function keydown(e){
    if(e.key==="ContextMenu"||e.key==="F10"&&e.shiftKey){
      const n=e.target.closest(selector);if(!n)return;
      e.preventDefault();e.stopImmediatePropagation();open(n);return;
    }
    if(!current){
      if(e.key==="Escape"&&anchor&&!drag&&!chosen&&!document.querySelector("dialog[open]")){
        e.preventDefault();e.stopImmediatePropagation();restore();
      }
      return;
    }
    e.stopImmediatePropagation();
    if(e.key==="Escape"){e.preventDefault();if(drag)finishDrag();back();return}
    if(e.target.matches("input")){
      if(e.key==="Enter"&&!e.isComposing){e.preventDefault();layer.querySelector('[data-id="save"]')?.click()}
      if(e.key!=="Tab")return;
    }
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1,Tab:e.shiftKey?-1:1}[e.key];
    if(!delta||machine.state==="pressed")return;
    e.preventDefault();
    const buttons=[...layer.querySelectorAll("input,button")];
    const i=buttons.indexOf(document.activeElement);
    buttons[(i+buttons.length+delta)%buttons.length].focus();
  }
  function mount(){
    addEventListener("contextmenu",e=>{
      const n=e.target.closest(selector);
      if(!n)return;
      e.preventDefault();
      if(e.pointerType==="touch"||drag)return;
      open(n,n.dataset.key?socketHit(n,e.clientX,e.clientY,false):null);
    },true);
    let swallow=false;
    addEventListener("click",e=>{
      if(!swallow||!e.detail)return;
      swallow=false;e.preventDefault();e.stopImmediatePropagation();
    },true);
    addEventListener("pointerdown",e=>{
      if(!e.isPrimary)return;
      swallow=false;resume=null;
      if(!current||layer.contains(e.target)||!e.isPrimary||e.button)return;
      const n=current.node;
      const sameCard=n.contains(e.target)&&!current.tool;
      close();
      if(sameCard){resume=n;return}
      swallow=true;
      e.preventDefault();e.stopImmediatePropagation();
    },true);
    addEventListener("keydown",keydown,true);
    addEventListener("blur",close);
    addEventListener("pointercancel",e=>{if(e.isPrimary)close()},true);
    addEventListener("resize",position);
    addEventListener("scroll",position,true);
    new MutationObserver(changes=>{
      if(current&&!current.node.isConnected)close();
      if(changes.some(c=>c.target.classList?.contains("spreadRow")&&c.addedNodes.length))paintMarks();
    }).observe($("main"),{childList:true,subtree:true});
    paintMarks();
  }
  return {mount,open,close,settleInspect,get active(){return !!current},get resume(){return resume},set resume(v){resume=v}};
})();
function mountActions(){menu.mount()}
function updateMore(){
  menu.settleInspect();
  document.querySelectorAll(".inspectMore").forEach(n=>n.remove());
  focusCards.forEach((c,i)=>{
    const label=L.actions.more+(focusCards.length>1?" "+(i+1):"");
    const b=btn($("main"),label,()=>menu.open(c.node),"inspectMore");
    b.setAttribute("aria-label",txt.names[catalog[c.key].id]+" "+label);
  });
}
function paintMarks(){
  const favorites=new Set(favoriteStore?.entries.filter(k=>typeof k==="string"));
  for(const n of document.querySelectorAll(".tile[data-key]")){
    const k=n.dataset.key,r=catalog[k],pick=multi.mark(n);
    const mark=n.group?"":[favorites.has(k)?"★":"",r?.locked?"lock":r?.junk?"×":"",book.labels[k]?.length?"#":""].filter(Boolean).join(",");
    const stamp=mark+"/"+pick;
    if(stamp===n.stamp)continue;
    n.stamp=stamp;
    if(mark)n.dataset.mark=mark;else delete n.dataset.mark;
    if(pick){
      n.dataset.pick=pick;n.setAttribute("aria-pressed",pick==="some"?"mixed":String(pick!=="none"));
    }else{delete n.dataset.pick;n.removeAttribute("aria-pressed")}
    n.motion?.refreshFace();
  }
}
// Composite before mesh deformation. Never mutate the shared entity texture.
function markedFace(tex,node,layer){
  const {mark,pick,floor}=node.dataset;
  if(layer.depth||!mark&&!pick&&!floor)return tex;
  if(layer.original===tex&&layer.stamp===node.stamp)return layer.marked;
  const canvas=el("canvas");canvas.width=tex.width;canvas.height=tex.height;
  const g=canvas.getContext("2d");
  g.drawImage(tex,0,0);g.scale(tex.width/112,tex.height<tex.width*1.3?tex.width/112:tex.height/152);
  g.textAlign="center";g.textBaseline="middle";g.font="bold 14px pixel";
  const ink="#23172f",gold="#ffdb87";
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  if(floor){
    rect(7,7,28,20,ink);rect(10,25,22,2,gold);
    g.fillStyle=gold;g.fillText(floor,21,16,24);
  }
  // Overlapping fans expose the left edge below the level.
  const edge=node.closest(".spreadRow")&&!node.group;
  if(edge)g.translate(-78,20);
  let y=6;
  if(pick){
    const color=pick==="none"?"#b9abbe":gold;
    rect(84,8,23,16,ink);rect(87,5,17,22,ink);
    rect(86,9,19,14,color);rect(89,7,13,18,color);
    if(pick==="none"||pick==="some")rect(89,9,13,pick==="some"?7:14,ink);
    else if(pick==="all"){
      for(const [x,t] of [[89,15],[92,18],[95,15],[98,12]])rect(x,t,4,4,ink);
    }else{g.fillStyle=ink;g.fillText(pick,95,17,18)}
    y=30;
  }
  for(const icon of mark?.split(",")||[]){
    if(icon==="lock"){
      rect(94,y,9,2,gold);rect(92,y+2,3,6,gold);rect(102,y+2,3,6,gold);
      rect(91,y+7,15,10,gold);rect(91,y+15,15,2,"#bd753e");
      rect(97,y+9,3,5,ink);
    }else{g.fillStyle=gold;g.fillText(icon,98,y+9)}
    y+=19;
  }
  layer.original=tex;layer.stamp=node.stamp;layer.marked=canvas;
  return canvas;
}
