// Rust 返回树形投影。浏览状态只保存路径和编号，不复制实例。
const L=txt.labels, $=s=>document.querySelector(s), clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const ranks=["#c0bdcb","#6bd9a2","#72bcff","#c096ff","#ffc162","#ff8567","#f3dbad"];

let fields=[];
const defaults=()=>({groups:["id"],sort:"rarity",desc:true,filters:[]});
let game,catalog,query=defaults(),mode="stacks",kind="",trail=[],hand={entries:[]},handTree;
let drag=null,saveKey=host?.key||"tower.card-lab.collections.1";
const PaperStack=createCardStack({material:paperState,face,mini,extended,reduced,decorate:markedFace,form:cardForm,tab,tabRatio,gate:{
  wake(){if(desk.motion.state==="rest")desk.motion.send("wake")},
  check(){desk.permit(desk.motion,["moving"],"卡牌物理")},
  settle(){desk.motion.send("settle")}}});
const centerRect=r=>({x:r.left+r.width/2,y:r.top+r.height/2});
const textures=new Map(),shelf=$("#shelf"),grid=$("#grid"),dock=$("#dock");
const shelfRange=createShelfRange(shelf,$("#formation"));
function el(tag,parent,text,cls){
  const n=document.createElement(tag);if(cls)n.className=cls;
  if(text!=null)n.textContent=text;
  if(parent)parent.append(n);
  return n;
}
function btn(parent,label,action,cls){
  const b=el("button",parent,label,cls);b.onclick=action;return b;
}
function title(f,v){
  if(v==null)return L.none;
  switch(f){
    case "rarity":return rankName(v)||String(v);
    case "talent":return txt.traits[v]||L.none;
    case "kind":case "location":return L[v];
    case "id":case "tags":return L.tagNames[v]||txt.names[v]||txt.events[v]||txt.elements[v]||txt.lineText["rare_"+v]||txt.cond[v]||String(v);
    case "labels":return v;
    case "junk":return L.junk;
    case "locked":return v?L.yes:L.no;
    default:return L[f]+" "+v;
  }
}
function label(n){return n.name||title(n.field,n.value)}
function params(){
  const filters=[...query.filters,...searchFilters(searchText)];
  if(visibleKind())filters.push({field:"kind",op:"eq",value:visibleKind()});
  return {...query,scope:library.active?.cards,filters,groups:mode==="grid"?[]:query.groups};
}
function save(){
  try{localStorage.setItem(saveKey,JSON.stringify({query,mode,kind,hand,searchText,handFree:true}))}catch{}
}
// 业务变更只读取一个一致的投影。普通查询保留已缓存的实例和纹理。
function project(includeRows=false){
  const spec=params(),r=projectCards({query:spec,hand,includeRows,labels:book.labels});
  if(!r.ok)return false;
  if(r.rows){host?.projected();for(const sheet of recentSheets.values())sheet.disposeFace();recentSheets.clear();facets=null;catalog=r.rows;displayCards.clear();textures.clear()}
  fields=r.fields.filter(k=>k!=="terms");
  handTree=r.hand;
  trail=[{node:r.store,spec,name:L.root,top:shelfRange.position}];
  return true;
}
function invalidateInventory(){
  persistBook();syncHealth();syncReferences();
  queueMicrotask(refreshReferenceViews);
  const prior=trail[0].node,oldHand=handTree;
  if(!project(true))throw Error(L.error);
  // 只在集合成员或顺序实际变化时替换节点。不能在指针捕获期间重建来源。
  const storeChanged=!same(prior,trail[0].node),handChanged=!same(oldHand,handTree);
  if(storeChanged||handChanged){
    queueMicrotask(()=>{
      if(storeChanged)renderStore();
      if(handChanged)showDock();
    });
  }
}
const displayCards=new Map();
// 符文比装备多一档“远古”。
function rankName(r){return txt.ranks[r]??txt.runeAncient}
function displayCard(k){
  if(displayCards.has(k))return displayCards.get(k);
  const r=catalog[k],unit=r.kind!=="glyph";
  if(r.kind==="boss"){
    const def=DATA.bosses.find(b=>b.id===r.id),cast=r.cast;
    const effects=(cast?.effects||[]).map(op=>op.tag?txt.names[op.tag]+" "+op.n:L.ward+" "+Math.round(op.ward*100)+"%");
    const card={id:r.id,uid:r.uid,kind:r.kind,art:"portrait",at:assets.bossArt[r.id],ink:ranks[r.rarity],
      glow:def.color,rank:txt.ranks[r.rarity],name:txt.names[r.id],level:r.level,...r.stats,pages:[],
      domain:txt.domains[r.id],base:[numberText(txt.every,+r.cooldown.toFixed(1)),
        cast?.who==="mob_low"?L.lowMob:L.visitors,effects.join(" · ")]};
    if(r.currentHp<card.hp)card.condition={life:Math.ceil(r.currentHp)+"/"+card.hp,ratio:r.currentHp/card.hp,label:""};
    encounters.dress(card,r,def.from);
    const item={card,pages:[]};displayCards.set(k,item);return item;
  }
  // 符文的图案按效果画，名字按时机类·效果类。
  const t=templates.find(t=>t.id===(r.id==="snow_wolf"?"wolf":r.effect||r.id))||
    (unit?templates.find(t=>t.id===(r.kind==="mob"?"wolf":"brazier")):
      {...templates.find(t=>t.kind==="rune"),id:r.effect,art:r.effect,glow:assets.runeGlow[r.effect]});
  const card={...t,condition:health.get(k),uid:r.uid,ink:ranks[r.rarity],name:txt.names[r.id],rank:rankName(r.rarity),level:r.level};
  if(r.kind==="mob"){card.at=assets.mobArt[r.id]??card.at;encounters.dress(card,r,r.id)}
  if(r.kind==="item"&&assets.itemArt.includes(r.id))card.itemAt=assets.itemArt.indexOf(r.id);
  const pages=(r.pages||[]).map(page=>page.map(slot=>({
    open:slot.open,pos:slot.pos,rune:slot.rune==null?null:displayCard("glyph:"+slot.rune).card,
    text:effect(slot.id,slot.v,slot.pos%3,r.kind==="mob")
  })));
  if(unit){
    card.pages=pages.slice(1);
    card.hp=r.stats?.hp;card.atk=r.stats?.atk;card.delay=r.stats?.delay;
    if(!["skeleton","fox","snow_wolf","brazier","spikes"].includes(r.id)){
      const def=DATA[r.kind+"s"].find(o=>o.id===r.id);
      const say=def?.say?.[0],ops=say?.do||def?.fx||[];
      const when=txt.say["at_"+say?.at+(say?.self?"_self":"")]||txt.events[say?.at]||numberText(txt.every,def?.cd||DATA.balance.item_cd_s);
      const target=(say?.who==="self"?ops.some(o=>o.raise)?L.fallenMob:L.self:txt.say["who_"+say?.who]??txt.floorAll)+(say?.if?" · "+title("tags",say.if):"");
      const describe=o=>o.tag?txt.brief.do_tag.replace("{tag}",txt.names[o.tag]).replace("{n}",o.n||1):
        o.hit?txt.fx.hit.replace("{tag}",txt.elements[o.hit]).replace(o.n==null?"{n} ":"{n}",o.n??""):o.if?txt.fx.if.replace("{cond}",title("tags",o.if))+o.then.map(describe).join(" · "):
        o.emit?txt.brief.do_event.replace("{ev}",txt.events[o.emit]):o.stun?numberText(txt.fx.stun,o.stun):o.base_x?numberText(txt.fx.base_x,o.base_x):
        o.eat?numberText(txt.brief.eat,o.n).replace("{tag}",txt.names[o.eat]):
        o.raise?numberText(txt.fx.raise,o.raise):o.sac?numberText(txt.fx.sac,o.sac):"";
      card.base=[when.replace(/，$/,""),target,ops.map(describe).filter(Boolean).join(" · ")||"—"];
    }
    if(r.id==="skeleton")card.base=[L.down,L.killer,numberText(L.blade,DATA.mobs.find(m=>m.id===r.id).say[0].do[0].n)];
    if(r.id==="spikes")card.base=[numberText(txt.every,DATA.balance.item_cd_s),txt.floorAll,numberText(L.blade,DATA.items.find(m=>m.id===r.id).fx[0].n)];
  }else{
    card.trait=txt.traits[r.talent];
    card.effects=[r.when,r.aim,r.effect].map((id,i)=>effect(id,r.v,2-i));
  }
  const item={card,pages};displayCards.set(k,item);return item;
}
function mini(k){
  const id="mini/"+k;
  if(!textures.has(id)){
    const canvas=el("canvas");
    painter(canvas)(displayCard(k).card,"mini",false,{});
    textures.set(id,canvas);
  }
  return textures.get(id);
}
let ready=false;
function showReceivers(next){
  if(ready===next)return;
  ready=next;
  for(const n of document.querySelectorAll(".tile,.fullCard")){
    const key=n.dataset.key;
    if(!catalog[key]?.pages)continue;
    textures.delete(key);textures.delete("long/"+key);
    n.setReady?.(next);
    if(n.motion&&!n.motion.flight)n.motion.pose({});
  }

}
// 牌现在用整张还是名签，照决策表 form。拿起来的永远是整张。
function cardForm(node,lifted){
  return decideInput("form",{lifted,hand:node.parentNode===dock,low:desk.dock.state==="low"});
}
// 名签和它长成整张的中途。牌堆的名签写牌堆的名字；压在下面的几层只露边，中途不另画。
function tab(k,node,layer,grow=0){
  return tabFace(face(k),layer.depth?Math.round(grow):grow,node.group&&!layer.depth?label(node.group):null);
}
function extended(k){
  if(references.get(k))return face(k);
  const key="long/"+k;
  if(!textures.has(key)){
    const {card,pages}=displayCard(k),canvas=el("canvas");
    painter(canvas)(card,"station",false,{meter:campaign.meters.get(k),pages,height:220,battle:true,formation:true,ready});
    textures.set(key,canvas);
  }
  return textures.get(key);
}
function face(k){
  if(encounters.has(k))return encounters.face(k);
  if(textures.has(k))return textures.get(k);
  if(references.get(k)){const tex=referenceFace(references.get(k));textures.set(k,tex);return tex}
  const {card,pages}=displayCard(k),canvas=el("canvas");
  painter(canvas)(card,card.slots||card.kind==="boss"?"station":"small",false,{pages,height:195,ready});
  textures.set(k,canvas);return canvas;
}
// 一行读成短话：pos 0 效果、1 目标、2 时机。mob 不给就是符文本身，不知道会镶在谁身上。
function effect(id,v,pos,mob){
  if(!id||id==="pulse")return pos!==2?txt.lineText.empty:txt.lineText[mob==null?"when_pulse":mob?"when_none_mob":"when_none_item"];
  if(pos===1)return aimText(id,true);
  const a=DATA.affixes.find(x=>x.id===id),scale=1+((v||1)-1)*txt.tierStep;
  const times=n=>Math.round(n*scale*10)/10+"×",layers=n=>Math.max(1,Math.round(n*scale));
  if(!a){
    const r=DATA.rare_defs.find(x=>x.id===id);
    return (txt.lineText["rare_"+id]||id).replace("{n}",r?.nth||(r?.elem?times(r.n||1):layers(r?.n||1)));
  }
  const event=a.fam==="event";
  const which=pos===2?(event?"when_event":"when_state"):
    event?"do_event":a.elem==="gold"?"do_gold":a.elem?"do_hit":"do_tag";
  return txt.brief[which].replace("{ev}",pos===2?txt.whenEv[id]:txt.events[id])
    .replace("{tag}",txt.names[id]).replace("{elem}",txt.elements[a.elem])
    .replace("{n}",a.elem?times(a.n||1):layers(a.n||1));
}
function aimText(id,brief){
  const a=DATA.aims.find(x=>x.id===id);
  return ((brief?txt.aim:txt.aimFull)[id]||txt.lineText.empty).replace("{foe}",txt.lineText.foe_adv).replace("{n}",a?.n||1);
}
const foldGroup=createFoldGroup(desk.registry.bind("fold")),focusCards=[],readout=$("#read");
// 只复用本次比较内的详情，随库存投影、退出比较或翻面失效。
const recentSheets=new Map();
function sheet(parent,k){
  const item=displayCard(k);
  const lines=item.card.slots?item.pages.flat().map(s=>s.text):item.card.base||item.card.effects;
  const reading=parent===readout&&focusCards.length===2&&readout.clientWidth<530&&readout.clientHeight>readout.clientWidth*1.25;
  const n=cardDetail({faceMachine:parent===readout?desk.registry.bind("face"):null,...item,reading,expanded:parent===readout&&foldGroup.expanded,onToggle:parent===readout?foldGroup.set:null});
  n.className="fullCard";n.dataset.key=k;
  n.frontLabel=[item.card.name,item.card.level,...lines].filter(Boolean).join(" · ");
  n.setAttribute("aria-label",n.frontLabel);
  if(parent===readout)bind(n,k,n.toggle);
  parent.append(n);
  return n;
}
let anchorIndex=0;
const candidate=()=>focusCards[focusCards.length===2?1-anchorIndex:0];
function anchorCard(node){
  const index=focusCards.findIndex(c=>c.node===node);
  if(index<0||!desk.browse.send("anchor"))return;
  anchorIndex=index;details();
}
function enterDetail(projection=null){
  const project=projection?.base.isConnected&&!focusCards.length;
  const event=project?"project":["pin","compare","replace"][focusCards.length];
  if(!desk.inspect(event))return false;
  if(project)spread.present(projection.base,projection.branch);
  return true;
}
// 换装候选：同类、没上场的，战力高的在前，最多 40 张。
const powerOf=k=>game.power(catalog[k].kind,catalog[k]);
function candidates(k){
  const {kind}=catalog[k];
  if(!lanes[kind])return [];
  return Object.keys(catalog).filter(x=>x!==k&&catalog[x].kind===kind&&!isPlaced(x)&&!loot.holds(x))
    .map(x=>[x,powerOf(x)]).sort((a,b)=>b[1]-a[1]).slice(0,40).map(x=>x[0]);
}
// “换上”：能不能换看决策表 exchange，换的时候走拖上去那条路（formation 的 deploy）。
function exchange([placed,next]){
  const act=decideInput("exchange",{pair:!!next,placed:isPlaced(placed.key),stored:!!next&&!isPlaced(next.key)&&!loot.holds(next.key),
    kind:!!next&&!!lanes[catalog[placed.key].kind]&&catalog[placed.key].kind===catalog[next.key].kind});
  if(act!=="deploy")return null;
  return ()=>{
    const old=placed.key,{key}=next,fi=catalog[old].place[0];
    dismiss();
    if(formation.hidden||fi!==floorIndex)locateFloor(fi);
    const slot=formation.querySelector('[data-key="'+old+'"]');
    if(slot)activatePosition(slot,key,{type:"deploy",node:slot});
  };
}
function focusCard(node,keys=[node.dataset.key]){
  let projection=null;
  const k=node.dataset.key;
  if(!focusCards.length&&(formation.contains(node)||node.parentNode===grid||loot.owns(node))){
    // 看战场上的牌，候选是能换上的；看战利品，先列这一批，再列能换上的。
    const pool=loot.owns(node)?keys.concat(candidates(k)):formation.contains(node)?candidates(k):keys;
    if(pool.some(x=>x!==k)){
      keys=[...new Set([k,...pool])];
      projection={base:node,branch:{group:{keys},entry:{}}};
    }
  }
  if(focusCards.some(c=>c.key===k)){dismiss(k);return}
  const from=node.getBoundingClientRect();
  if(!enterDetail(projection))return;
  spread.pin(node);
  if(focusCards.length<2)anchorIndex=0;
  const index=focusCards.length===2?1-anchorIndex:focusCards.length;
  if(chosen&&focusCards[index]?.key===chosen.key)selectCard(null);
  focusCards[index]={key:k,keys,from,origin:node};
  details();
}
function dismiss(k){
  if(k&&!focusCards.some(c=>c.key===k))return;
  if(focusCards.length&&!desk.inspect(k?"remove":"clear"))return;
  spread.reconcile();
  if(!k)focusCards.length=0;
  else {
    const i=focusCards.findIndex(c=>c.key===k);
    if(i<0)return;
    focusCards.splice(i,1);
  }
  anchorIndex=0;
  if(!k||chosen?.key===k)selectCard(null);
  details();
}
function cycle(c,step){
  if(focusCards.length===2)c=candidate();
  if(!c)return;
  const key=browseKey(c.keys,c.key,step,focusCards.map(item=>item.key));
  if(!key||key===c.key)return;
  if(chosen?.key===c.key)selectCard(null);
  c.key=key;details();
  c.node.slide(Math.sign(step));
}
let detailOrigin=null;
function details(refresh=false){
  if(focusCards.length&&readout.hidden)detailOrigin=shelfRange.position;
  hidePreview();
  updateMore();
  const prior=focusCards.map(c=>c.node?.isConnected?c.node.getBoundingClientRect():null);
  const order=anchorIndex?focusCards.slice().reverse():focusCards;
  const comparison=focusCards.length===2?game.compareProjected(order.map(c=>catalog[c.key])):null;
  const info=$("#difference");info.replaceChildren();
  for(const [field,val] of Object.entries(comparison?.deltas||{})){
    const n=+val.toFixed(2),sign=comparison.cards[1].stats[field];
    if(!n)continue;
    el("span",info,({hp:L.diffHp,atk:L.diffAtk,delay:L.diffTime})[field]+" "+(n>0?"+":"")+n+(field==="delay"?L.sec:""),sign>0?"better":"worse");
  }
  if(comparison&&order.every(c=>lanes[catalog[c.key].kind])&&catalog[order[0].key].kind===catalog[order[1].key].kind){
    // 战力差放最前。道具没有生命和攻击，只看这一项。
    const gap=Math.round(powerOf(order[1].key))-Math.round(powerOf(order[0].key)),n=Math.abs(gap);
    info.prepend(el("span",null,L.power+" "+(gap>0?"+":gap<0?"−":"")+(host?host.fmt(n):n),gap<0?"worse":gap?"better":""));
    const run=exchange(order);
    if(run)btn(info,L.swapIn,run,"swapIn");
  }
  info.hidden=!info.children.length;
  readout.hidden=!focusCards.length;
  if(readout.hidden&&detailOrigin!==null){
    shelfRange.position=detailOrigin;
    detailOrigin=null;
  }
  for(const n of [...readout.children]){
    if(refresh||!focusCards.some(c=>c.key===n.dataset.key)){
      n.remove();
      if(!refresh&&focusCards.length&&!n.back&&!n.turning&&!ready){
        recentSheets.set(n.dataset.key,n);
        if(recentSheets.size>8){recentSheets.values().next().value.disposeFace();recentSheets.delete(recentSheets.keys().next().value)}
      }else{n.disposeFace();
      }
    }
  }
  for(const c of focusCards){

    const old=c.node;
    if(!old?.isConnected||old.dataset.key!==c.key){
      const cached=recentSheets.get(c.key);
      if(cached){
        recentSheets.delete(c.key);
        c.node=cached;readout.append(cached);cached.resume();
        cached.handOrigin=null;
      }else c.node=sheet(readout,c.key);
      const origin=c.origin;
      if(origin?.dataset.key===c.key&&(origin.source||origin.dataset.entry!=null))c.node.handOrigin=origin;

    }
    if(readout.children[0]!==c.node&&c===focusCards[0])readout.prepend(c.node);
    const pinned=order.length===2&&c===order[0];
    c.node.classList.toggle("baseline",pinned);
    c.node.setAttribute("aria-pressed",String(pinned));
    c.node.compare(comparison?.cards[order.indexOf(c)]);
  }
  for(const c of focusCards)unread.look(c.key);
  foldGroup.attach(focusCards.map(c=>c.node));
  markFocus();sizeFocus();spread.layout();
  for(const [i,c] of focusCards.entries()){
    const origin=c.from||prior[i];
    if(origin&&!reduced&&Math.abs(c.node.getBoundingClientRect().left-origin.left)>1)c.node.arrive(origin);
    c.from=null;
  }
}
function sizeFocus(){
  if(readout.hidden)return;
  const info=$("#difference");
  readout.classList.toggle("withDelta",!info.hidden);
  const box=shelf.getBoundingClientRect();
  const rail=Math.min(box.height,clamp(innerHeight*.16,96,142));
  shelf.style.setProperty("--rail",rail+"px");
  readout.style.height=Math.max(120,box.bottom-rail-readout.getBoundingClientRect().top-6)+"px";
  const narrow=focusCards.length===2&&readout.clientWidth<530&&readout.clientHeight>readout.clientWidth*1.25;
  for(const c of focusCards)c.node.readingMode(narrow);
}
function markFocus(){
  for(const n of document.querySelectorAll(".tile")){
    n.classList.toggle("foremost",!n.group&&candidate()?.key===n.dataset.key);
    n.classList.toggle("selected",!n.group&&focusCards.some(c=>c.key===n.dataset.key));
  }
}
function preview(e,k){
  if(multi.active||!catalog[k]||drag||focusCards.length||e.pointerType!=="mouse"||innerWidth<721)return;
  if(desk.browse.state!=="peek"&&!desk.browse.send("peek"))return;
  const a=$("aside");a.classList.remove("touchPeek");a.replaceChildren();sheet(a,k);a.hidden=false;
  const r=e.currentTarget.getBoundingClientRect();
  const left=r.left>326&&(e.currentTarget===e.currentTarget.parentElement.firstElementChild||r.right+331>=innerWidth);
  a.style.left=clamp(left?r.left-324:r.right+10,4,innerWidth-318)+"px";
  a.style.top=clamp(r.top,5,innerHeight-Math.min(548,innerHeight*.72)-6)+"px";
}
function hidePreview(){if(desk.browse.state==="peek")desk.browse.send("leave");$("aside").hidden=true}
function tile(parent,k,pile){
  const ref=references.get(k);
  const node=el("button",parent,null,"tile"+(catalog[k]?.kind==="glyph"?"":" unit")+(pile?" pile":""));
  node.dataset.key=k;node.setAttribute("aria-label",ref?.name??(catalog[k].visitorId?displayCard(k).card.name:txt.names[catalog[k].id]));
  if(ref&&!pile){node.dataset.tool=ref.id;node.classList.add("refCard")}
  if(pile){el("span",node,(label(pile).length>4?"×":label(pile)+" · ")+pile.keys.length);node.dataset.count="×"+pile.keys.length}
  node.group=pile;node.extended=!!parent.extended;
  if(parent!==grid)new PaperStack(node,pile?pile.keys.slice(0,4):[k],!!pile);
  {
    function hover(e){
      if((focusCards.length||loot.still(e))&&parent===grid)return;
      if(menu.active||!session.canHover(e)||!node.motion)return;
      const row=parent.classList.contains("spreadRow");
      if((row||multi.active)&&e.type==="pointerenter")return;
      if(!node.motion.hover){
        node.motion.point(e.clientX,e.clientY);node.motion.pose({hover:true});
        node.style.zIndex=row?parent.children.length+10:20;
      }else if(!pile)node.motion.point(e.clientX,e.clientY);
      const hit=socketHit(node,e.clientX,e.clientY,false);
      const intent=decideInput("hover",{gauge:statusLeaf.over(node,e),row,rim:hit,temporary:node.selectionPile,pile});
      if(intent==="status"){spread.cancelHover();hidePreview();return}
      if(intent==="socket"){
        node.overRim=true;spread.cancelHover();hidePreview();sockets.show(hit);return;
      }
      const leftRim=node.overRim;
      if(leftRim){node.overRim=false;sockets.show(null)}
      if(intent==="warm")spread.hover(node);
      if(intent==="preview"&&(leftRim||$("aside").hidden))preview(e,k);
      const r=node.getBoundingClientRect();
      const open=!!node.motion.hover&&e.clientY>r.bottom-22;
      const detail=$("aside .fullCard");
      if(detail&&detail.opened!==open){detail.opened=open;detail.expand(open)}
    };
    node.onpointerenter=node.onpointermove=hover;
    node.onpointerleave=e=>{
      hidePreview();node.style.zIndex="";
      if(node.overRim&&!drag)sockets.show(null);
      node.overRim=false;
      if(e.pointerType==="mouse"&&pile&&!parent.classList.contains("spreadRow"))spread.schedule();
      if(node.motion&&!node.motion.flight)node.motion.pose({hover:false});
    };
  }
  return node;
}
function refreshStore(){
  if(focusCards.length)dismiss();
  if(!project(!catalog)){notify(L.error);return}
  trail[0].top=-shelfRange.covered;
  controls();renderStore();save();
}
const viewport=createCardViewport({
  root:shelf,host:grid,
  mount:n=>new PaperStack(n,n.group?n.group.keys.slice(0,4):[n.dataset.key],!!n.group),
  protectedView:n=>spread.owns(n)||drag?.node===n||n.classList.contains("arriving")
});
// 还摊在桌上的战利品不算进仓库，收下那一刻才出现。
function stored(node){
  if(!node.keys.some(loot.holds))return node;
  return {...node,keys:node.keys.filter(k=>!loot.holds(k)),children:(node.children||[]).map(stored).filter(c=>c.keys.length)};
}
function renderStore(){
  if(grid.contains(spread.snapshot()?.base))spread.close(true);
  hidePreview();crumbs();
  const old=viewport.snapshot();
  const here=trail.at(-1),held=stored(here.node),rows=[...book.order,"new"].filter(id=>!host||id!=="merge"||game.featOpen("merge")).map(tool=>({id:tool,tool,key:references.key(tool)}));
  const heading=text=>rows.push({id:"title/"+text,text});
  function list(node,prefix){
    if(node.children.length){
      for(const child of node.children){
        if(mode==="sections")list(child,prefix.concat(label(child)));
        else if(child.keys.length===1&&!child.children?.length){
          // 分组仅剩一张时保留单卡的点选、拖放和比较路径。
          const key=child.keys[0];
          rows.push({id:key,key,keys:child.keys});
        }else rows.push({id:JSON.stringify(child),key:child.keys[0],pile:child});
      }
    }else{
      if(prefix.length)heading(prefix.join("  ›  ")+"   "+node.keys.length);
      for(const key of node.keys)rows.push({id:key,key,keys:node.keys});
    }
  }
  if(working){workRows(rows,held.keys);if(rows.length===3)heading(L.nodata)}
  else if(!held.keys.length)heading(L.nodata);
  else list(held,[]);
  grid.className=working?"stacks":mode;
  viewport.reconcile(rows,({key,pile,text,tool,selection})=>{
    if(selection)return selectionBar();
    if(tool)return referenceTile(grid,tool);
    if(!key)return el("h3",null,text);
    const b=tile(grid,key,pile);
    bind(b,pile?snapshot(pile):key,()=>pile?spread.toggle(b):focusCard(b,b.candidates));
    return b;
  },(b,r)=>b.candidates=r.keys);
  markFocus();shelfRange.position=here.top;
  paintMarks();unread.paint();offers.count();
  if(layoutAnchor){
    const b=[...grid.children].find(n=>n.dataset.key===layoutAnchor.key||n.group?.keys.includes(layoutAnchor.key));
    if(b)shelf.scrollTop+=centerRect(b.getBoundingClientRect()).y-layoutAnchor.y;
  }
  viewport.layout(old,{left:innerWidth/2,top:innerHeight});
}
async function startWarehouse(){
  PaperStack.observe($("main"));
  await Promise.all([host||TowerEngine.init(Uint8Array.fromBase64?Uint8Array.fromBase64(binary):Uint8Array.from(atob(binary),x=>x.charCodeAt(0))),
    document.fonts.load("16px pixel"),...Object.entries(assets).filter(([,s])=>typeof s==="string").map(async([k,s])=>{
      const img=images[k]=new Image();img.src=s;await img.decode();
    })]);
  const toggle=btn($(".treasury"),txt.field,toggleBattle);
  toggle.id="battleToggle";toggle.setAttribute("aria-controls","formation");
  encounters.init();
  game=guardGame(host?.game||TowerEngine.createGame(DATA,null,{seed:45,cardLab:true}));
  if(host){
    formation.hidden=false;
  }
  if(!host&&new URLSearchParams(location.search).has("sample")){
    saveKey+=".sample";
    const groups=projectCards({query:params(),hand}).store.children;
    const keys=id=>groups.find(n=>n.value===id).keys;
    hand={entries:[keys("sense-frost")[0],keys("fox")[0],{name:txt.names["sense-flame"],entries:keys("sense-flame").slice(0,5)},keys("brazier")[0]]};
  }
  if(!host&&new URLSearchParams(location.search).has("battle")){
    saveKey+=".battle";formation.hidden=false;kind="boss";mode="grid";
  }
  if(!host&&new URLSearchParams(location.search).has("rescue")){
    saveKey+=".rescue";game.encounterLab();formation.hidden=false;
  }
  loadBook();migratePlans();syncReferences();library.load();
  try{
    const saved=JSON.parse(localStorage.getItem(saveKey));
    if(saved&&projectCards({query:saved.query,hand:saved.hand}).ok)
      {
      ({query,mode,kind,hand,searchText=""}=saved);
      // 老存档手牌里默认放着的六张城务牌拿掉一次。之后自己放进去的不动。
      if(host&&!saved.handFree){
        const old=cityLinks.map(id=>references.key("city:"+id));
        if(old.every(k=>hand.entries.includes(k)))hand.entries=hand.entries.filter(e=>!old.includes(e));
      }
    }
  }catch{}
  unread.start();
  const migrating=book.pins||book.stars;
  migrateRefs(hand.entries,book.pins);delete book.pins;
  const search=$("#search");
  search.placeholder=L.searchHint;search.setAttribute("aria-label",L.search);
  search.value=searchText;
  let pending;
  search.oninput=()=>{clearTimeout(pending);pending=setTimeout(()=>{
    searchText=search.value;if(focusCards.length)dismiss();refreshStore();
  },135)};
  search.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter")search.blur()};
  refreshStore();showDock();renderFormation();
  shelfRange.measure();shelf.scrollTop=0;
  startHealth();
  skirmish.init();observeTable();mountFavorites();mountWorkbench();
  if(cityLab){closeFormation();switchPage(true,true)}
  if(migrating){save();persistBook()}
  for(const area of [shelf,dock])area.addEventListener("scroll",()=>{hidePreview();if(!drag){if(spread.locked)spread.layout();else spread.close(true)}});
  // Claim a backdrop tap only on release. The original press must never reach a dimmed card.
  let press;
  const cancelPress=()=>{press=null};
  addEventListener("pointerdown",e=>{
    cancelPress();
    if(drag||menu.active||e.button||!e.isPrimary||e.target.closest(".fullCard,#choice,dialog,.actLayer,.inspectMore,.lootTray"))return;
    const tile=e.target.closest(".tile");
    // 战利品摊着时仓库是背景：点它只收下，不会顺手打开底下那张。
    const dim=e.target.closest(focusCards.length?"#grid,#plans,#formation":loot.active?"#grid,#plans":".none");
    if(!dim&&e.target.closest("button,input,select,.tile,.spreadRow")){
      if(!focusCards.length&&!e.target.closest(".spreadRow")&&!spread.owns(tile)&&!spread.warms(tile))spread.close();
      return;
    }
    if(!focusCards.length&&!spread.active&&!loot.active)return;
    if(dim){e.preventDefault();e.stopPropagation()}
    press={time:e.timeStamp,id:e.pointerId,x:e.clientX,y:e.clientY,detail:!!focusCards.length,loot:loot.active,pile:spread.active};
  },true);
  addEventListener("pointermove",e=>{
    if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>interactionGraph.timing.slop)cancelPress();
  },true);
  addEventListener("pointerup",e=>{
    const p=press;cancelPress();
    if(!p||p.id!==e.pointerId)return;
    const action=decideInput("background",{...p,cancelled:drag||menu.active||e.timeStamp-p.time>=interactionGraph.timing.menu||Math.hypot(e.clientX-p.x,e.clientY-p.y)>interactionGraph.timing.slop});
    if(action==="dismiss")dismiss();
    if(action==="collect")loot.collect();
    if(action==="back")spread.back();
  },true);
  for(const event of ["pointercancel","lostpointercapture","resize"])addEventListener(event,cancelPress,true);
  addEventListener("blur",()=>{cancelPress();finishDrag();selectCard(null);sockets.show(null)});
  addEventListener("keydown",e=>{
    if(e.target.matches("input,select")||document.querySelector("dialog[open]")||drag&&e.key!=="Escape")return;
    if(e.key==="f"&&focusCards.length&&!drag){
      const n=e.target.closest(".fullCard")||$("#read .fullCard:last-child");
      n?.flip();return;
    }
    if(e.key==="Delete"&&chosen?.line?.rune){releaseChosen();return}
    if(e.key==="Escape"){
      backOneLevel();
    }else if((e.ctrlKey||e.metaKey)&&e.key==="z")undoHand();
    else if(["ArrowLeft","ArrowRight"].includes(e.key))cycle(focusCards.at(-1),e.key==="ArrowLeft"?-1:1);
  });
}
queueMicrotask(()=>startWarehouse().catch(e=>{grid.textContent=L.error;console.error(e)}));

// 两指捏合与桌面双击牌间空隙共用同一个布局变更，保持抓住的牌在视口中。
let layoutAnchor=null;
function layoutAt(style,x,y){
  if(mode===style||drag?.held)return;
  if(drag)finishDrag();
  const nearest=[...grid.querySelectorAll(".tile")].map(node=>{
    const r=centerRect(node.getBoundingClientRect());
    return {key:node.dataset.key,y:r.y,d:Math.hypot(r.x-x,r.y-y)};
  }).sort((a,b)=>a.d-b.d)[0];
  layoutAnchor=nearest;
  mode=style;refreshStore();layoutAnchor=null;
}
shelf.ondblclick=e=>{
  if(!e.target.closest(".tile"))layoutAt(mode==="stacks"?"grid":"stacks",e.clientX,e.clientY);
};
let pinch;
const distance=([a,b])=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
shelf.addEventListener("touchstart",e=>{
  if(e.touches.length!==2||drag?.held)return;
  e.preventDefault();finishDrag();spread.close(true);
  pinch=distance(e.touches);
},{passive:false});
shelf.addEventListener("touchmove",e=>{
  if(!pinch||e.touches.length!==2)return;
  e.preventDefault();
  const delta=distance(e.touches)-pinch;
  const intent=decideInput("layoutGesture",{held:drag?.held,small:Math.abs(delta)<interactionGraph.timing.pinch,apart:delta>0});
  if(intent==="pending"||intent==="ignore")return;
  pinch=null;
  const [a,b]=e.touches;
  layoutAt(intent,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
},{passive:false});
for(const type of ["touchend","touchcancel"])shelf.addEventListener(type,()=>{pinch=null});

// First handler that owns the current level consumes Back. Dialog and menu
// capture take precedence over this table. Page changes never end selection.
const backOneLevel=interactionGraph.registerBack({
  drag:[()=>drag,()=>finishDrag()],
  socket:[()=>desk.choice.state==="selected",()=>selectCard(null)],
  face:[()=>focusCards.some(c=>c.node?.back),()=>focusCards.findLast(c=>c.node?.back)?.node.flip()],
  fold:[()=>foldGroup.expanded,()=>foldGroup.set(false)],
  detail:[()=>["single","pair"].includes(desk.browse.state),()=>dismiss(focusCards.at(-1).key)],
  loot:[()=>loot.active,()=>loot.collect()],
  spread:[()=>spread.active,()=>spread.back()],
  seat:[()=>position.state==="awaiting",()=>{clearPosition();renderFormation()}],
  work:[()=>working,()=>startWork(working)],
  plans:[()=>onPlans(),()=>switchPage(false)],
  battle:[()=>!formation.hidden&&stage>0,()=>{stage--;renderFormation()}],
  favorites:[()=>$(".favorites"),()=>favoriteStore.toggle()],
  branch:[()=>trail.length>1,()=>{trail.pop();renderStore()}],
  collection:[()=>library.active,()=>openShelf(null)],
  selection:[()=>multi.active,()=>multi.clear(true)]
});
