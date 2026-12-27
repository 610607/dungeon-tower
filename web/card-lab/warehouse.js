// Rust 返回树形投影。浏览状态只保存路径和编号，不复制实例。
const L=txt.labels, $=s=>document.querySelector(s), clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const ranks=["#c0bdcb","#6bd9a2","#72bcff","#c096ff","#ffc162","#ff8567","#f3dbad"];

let fields=[];
const defaults=()=>({groups:["id"],sort:"rarity",desc:true,filters:[]});
let game,catalog,query=defaults(),mode="stacks",kind="",trail=[],hand={entries:[]},handTree;
let drag=null,saveKey=host?.key||"tower.card-lab.collections.1";
const fieldHeight=host?.rail?196:220;
const PaperStack=createCardStack({fieldHeight,runeTransit,runeProfile:key=>runeVfx.resolve(catalog[key]),material:paperState,face,mini,extended,reduced,decorate:markedFace,form:cardForm,tab,tabRatio,gate:{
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
  reconcileSeats();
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
    // 投影给出结算后的层数和护盾。其余动作沿用技能定义的顺序。
    const resolved=[...(cast?.effects||[])];
    const ops=def.say?.find(s=>s.at==="cast")?.do||[];
    const effects=ops.map(op=>{
      if(op.hit)return txt.fx.hit.replace("{tag}",txt.elements[op.hit]).replace("{n}",op.n);
      if(op.items_again)return L.rail.triggerTools;
      if(op.raise)return numberText(txt.fx.raise,op.raise);
      const effect=resolved.shift()||op;
      return effect.tag?txt.brief.do_tag.replace("{tag}",txt.names[effect.tag]).replace("{n}",effect.n):
        L.ward+" "+Math.round((effect.ward??op.pct)*100)+"%";
    });
    const target=cast?.who==="mob_low"?L.lowMob:txt.say["who_"+cast?.who]||L.visitors;
    const card={id:r.id,uid:r.uid,kind:r.kind,art:"portrait",at:assets.bossArt[r.id],ink:ranks[r.rarity],
      glow:def.color,rank:txt.ranks[r.rarity],name:txt.names[r.id],level:r.level,...r.stats,pages:[],
      domain:txt.domains[r.id],base:[numberText(txt.every,+r.cooldown.toFixed(1)),
        target,effects.join(" · ")]};
    if(host?.rail)card.summary=[ops.some(o=>o.items_again||o.raise)?card.base[0]+"，":
      L.rail.sentence.replace("{when}",card.base[0]).replace("{who}",target.replace(/^对/,"")),L.rail.resultPart.replace("{value}",card.base[2])];
    if(r.currentHp<card.hp)card.condition={life:Math.ceil(r.currentHp)+"/"+card.hp,ratio:r.currentHp/card.hp,label:""};
    encounters.dress(card,r,def.from);
    const item={card,pages:[]};displayCards.set(k,item);return item;
  }
  // 符文的图案按效果画，名字按时机类·效果类。
  const t=templates.find(t=>t.id===(r.id==="snow_wolf"?"wolf":r.effect||r.id))||
    (unit?templates.find(t=>t.id===(r.kind==="mob"?"wolf":"brazier")):
      {...templates.find(t=>t.kind==="rune"),id:r.effect,art:r.effect,glow:assets.runeGlow[r.effect]});
  const card={...t,condition:health.get(k),uid:r.uid,ink:ranks[r.rarity],name:txt.names[r.id],rank:rankName(r.rarity),level:r.level};
  if(unit&&host?.rail){
    card.id=r.id==="snow_wolf"?"wolf":r.id;
    if(card.id!==t.id)card.glow=card.ink;
  }
  if(r.kind==="mob"){card.at=assets.mobArt[r.id]??card.at;encounters.dress(card,r,r.id)}
  if(r.kind==="item"&&assets.itemArt.includes(r.id))card.itemAt=assets.itemArt.indexOf(r.id);
  const pages=(r.pages||[]).map(page=>page.map(slot=>({
    open:slot.open,pos:slot.pos,rune:slot.rune==null?null:displayCard("glyph:"+slot.rune).card,
    text:effect(slot.id,slot.v,slot.pos%3,r.kind==="mob"),
    phrase:effect(slot.id,slot.v,slot.pos%3,r.kind==="mob",true)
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
  if(unit&&host?.rail){
    const [when,who,value]=card.base;
    const fmt=L.rail;
    let first=fmt.sentence.replace("{when}",when).replace("{who}",who.replace(/^对/,""));
    let second=value;
    if(r.id==="snow_wolf")first=fmt.wolfAttack;
    if(r.id==="fox"){first=fmt.foxAttack;second=fmt.again.replace("{value}",value)}
    if(r.id==="ghoul"||r.id==="altar")first=fmt.eventPart.replace("{when}",when);
    if(r.id==="skeleton"||r.id==="spikes")second=fmt.damage.replace("{value}",value);
    const parts=who.split(" · ");
    if(parts.length===2)first=r.kind==="mob"?fmt.hitWhen.replace("{condition}",parts[1]):
      fmt.eventPart.replace("{when}",when)+parts[1]+"，";
    card.summary=[first,fmt.resultPart.replace("{value}",second.replace(/。$/,""))];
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
let ready=false,localReceiver=null;
function showReceivers(next){
  // 详情内只让当前宿主亮孔。返回时按提起时的宿主撤销，不能依赖此时的焦点。
  if(localReceiver){
    localReceiver.setReady(false);
    localReceiver=null;
  }
  if(next&&drag?.runeFlight&&focusCards.length===1&&!runeFan.hidden){
    localReceiver=focusCards[0].node;
    localReceiver.setReady(true);
    return;
  }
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
  return decideInput("form",{lifted,hand:node.parentNode===dock,low:!host?.rail&&desk.dock.state==="low"});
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
    painter(canvas)(card,"station",false,{meter:campaign.meters.get(k),pages,height:fieldHeight,battle:true,formation:true,ready});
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
function effectScale(v){
  const scale=1+((v||1)-1)*txt.tierStep;
  return {times:n=>Math.round(n*scale*10)/10,layers:n=>Math.max(1,Math.round(n*scale))};
}
function effect(id,v,pos,mob,full=false){
  if(!id||id==="pulse")return pos!==2?txt.lineText.empty:txt.lineText[mob==null?"when_pulse":mob?"when_none_mob":"when_none_item"];
  if(pos===1)return aimText(id,true);
  const a=DATA.affixes.find(x=>x.id===id),scale=effectScale(v);
  const times=n=>scale.times(n)+"×",layers=scale.layers;
  if(!a){
    const r=DATA.rare_defs.find(x=>x.id===id);
    return (txt.lineText["rare_"+id]||id).replace("{n}",r?.nth||(r?.elem?times(r.n||1):layers(r?.n||1)));
  }
  const event=a.fam==="event";
  const which=pos===2?(event?"when_event":"when_state"):
    event?"do_event":a.elem==="gold"?"do_gold":a.elem?"do_hit":"do_tag";
  return (full&&txt.line?.[which]||txt.brief[which]).replace("{ev}",pos===2?txt.whenEv[id]:txt.events[id])
    .replace("{tag}",txt.names[id]).replace("{elem}",txt.elements[a.elem])
    .replace("{n}",a.elem?times(a.n||1):layers(a.n||1));
}
// 只比较文字实际采用的倍率或层数。固定次数和舍入后相同的效果不显示差额。
function termAmount(slot){
  const def=DATA.affixes.find(x=>x.id===slot.id)||DATA.rare_defs.find(x=>x.id===slot.id);
  if(!def||def.nth||def.fam==="event")return null;
  const amount=effectScale(slot.v);
  return def.elem?amount.times(def.n||1):amount.layers(def.n||1);
}
function compareTerms(comparison,order,baseIndex){
  const pages=order.map(c=>catalog[c.key].pages);
  if(!pages.every(p=>p?.length))return;
  const fixed=pages[0].length===pages[1].length?baseIndex:Number(pages[1].length>pages[0].length);
  const count=pages[fixed].length;
  const free=new Set(pages[fixed].keys());
  for(const pair of comparison.pairs)free.delete(pair[fixed]);
  const rest=free.values();
  pages.forEach((lines,side)=>{
    const terms=lines.map((_,i)=>{
      const match=comparison.pairs.find(pair=>pair[side]===i);
      const row=side===fixed?i:match?match[fixed]:rest.next().value;
      if(!match)return {row,label:side?L.termAdded:L.termLost,sign:side?1:-1};
      const [base,next]=order.map((card,k)=>displayCard(card.key).pages[match[k]]);
      const changed=base.map((slot,k)=>slot.text!==next[k].text);
      const term={row,changed};
      if(changed[2]){
        const [a,b]=pages.map((p,k)=>termAmount(p[match[k]][2]));
        if(a!=null&&b!=null&&a!==b){
          const n=side?Math.round((b-a)*10)/10:a;
          const value=(side&&n>0?"+":"")+n;
          term.label=base[2].text.includes("×")?value+"×":L.termLayers.replace("{n}",value);
          term.sign=side?Math.sign(n):0;
        }
      }
      return term;
    });
    comparison.cards[side].layout={count,terms,base:side===0};
  });
}
function aimText(id,brief){
  const a=DATA.aims.find(x=>x.id===id);
  return ((brief?txt.aim:txt.aimFull)[id]||txt.lineText.empty).replace("{foe}",txt.lineText.foe_adv).replace("{n}",a?.n||1);
}
const foldGroup=createFoldGroup(desk.registry.bind("fold"),syncDetail),focusCards=[],readout=$("#read");
// 只复用本次比较内的详情，随库存投影、退出比较或翻面失效。
const recentSheets=new Map();
function sheet(parent,k){
  const item=displayCard(k);
  const lines=item.card.slots?[...(item.card.summary||[]),...item.pages.flat().map(s=>s.text)]:item.card.base||item.card.effects;
  const reading=!host?.rail&&parent===readout&&focusCards.length===2&&readout.clientWidth<530&&readout.clientHeight>readout.clientWidth*1.25;
  const n=cardDetail({foil:parent===readout&&catalog[k].rarity>=3,allowFoil:()=>desk.browse.state==="single",visual:parent===readout&&host?.rail?runeMotion:null,faceMachine:parent===readout?desk.registry.bind("face"):null,...item,reading,expanded:parent===readout&&foldGroup.expanded,onToggle:parent===readout?foldGroup.set:null});
  n.className="fullCard";n.dataset.key=k;
  n.frontLabel=[item.card.name,item.card.level,...lines].filter(Boolean).join(" · ");
  n.setAttribute("aria-label",n.frontLabel);
  if(parent===readout)bind(n,k,n.toggle);
  parent.append(n);
  return n;
}
let anchorIndex=0;
const candidate=()=>focusCards[focusCards.length===2?1-anchorIndex:0];
// 基准签不跟着差值重建，快速反向时金线从当前位置接续。
const pairRoles=el("div",readout.parentNode,null,"pairRoles");
pairRoles.hidden=true;
const roleButtons=[0,1].map(i=>btn(pairRoles,"",()=>anchorCard(focusCards[i]?.node)));
function updateRoles(){
  pairRoles.hidden=!host?.rail||focusCards.length!==2;
  if(pairRoles.hidden)return;
  pairRoles.classList.toggle("rightBase",anchorIndex===1);
  for(const [i,b] of roleButtons.entries()){
    b.textContent=i===anchorIndex?"◆ "+L.baseCard:L.makeBase;
    b.setAttribute("aria-pressed",String(i===anchorIndex));
    b.setAttribute("aria-label",focusCards[i].node.frontLabel.split(" · ")[0]+" "+b.textContent);
  }
}
function anchorCard(node){
  const index=focusCards.findIndex(c=>c.node===node);
  if(index<0||index===anchorIndex||!desk.browse.send("anchor"))return;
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
    if(focusCards.length!==2||focusCards[anchorIndex]!==placed||candidate()!==next)return;
    const old=placed.key,{key}=next,fi=catalog[old]?.place?.[0];
    if(fi==null||!catalog[key]||isPlaced(key)||loot.holds(key)){tableRail.reject(next.node);return}
    const origins=host?.rail?[placed,next].map(detailPose):null;
    if(formation.hidden||fi!==floorIndex)openFormation(fi,true);
    const slot=formation.querySelector('[data-key="'+old+'"]');
    const ok=slot&&session.activate("formation",{node:slot,entry:key,comparison:true},{type:"deploy",node:slot});
    if(!ok){tableRail.reject(next.node);return}
    dismiss(null,true);
    // 等库存与手牌按新归属重排后再取真实落点。
    if(origins)queueMicrotask(()=>{
      flyHome(old,origins[0],true);
      flyHome(key,origins[1],true);
    });
  };
}
// 比较沿用同一条候选排。借来的牌堆只临时换视图，退出时归还滚动位置。
let borrowedRow=null;
function comparable(key,other){
  const r=catalog[other];
  return key!==other&&!r?.owner&&r?.kind===catalog[key].kind&&(!r.place||r.place[0]===floorIndex)&&!loot.holds(other);
}
function compareCards(){
  if(focusCards.length!==1||foldGroup.expanded||drag)return;
  const card=focusCards[0],key=card.key;
  const field=Object.keys(catalog).filter(k=>isPlaced(k)&&comparable(key,k));
  const stored=catalog[key].kind==="glyph"
    ?Object.keys(catalog).filter(k=>comparable(key,k)).sort((a,b)=>catalog[b].rarity-catalog[a].rarity).slice(0,40)
    :candidates(key);
  const keys=[key,...(isPlaced(key)?stored.concat(field):field.concat(stored))];
  const view=spread.snapshot(),base=view?.base||card.origin;
  if(!keys[1]||!base?.isConnected||!desk.inspect(view?"compare":"compareRow"))return;
  if(chosen)selectCard(null);
  if(desk.pile.state==="borrowed")borrowedRow??=view;
  spread.present(base,{comparison:true,group:{keys},entry:{}});
  const origin=spread.snapshot().row.children[1];
  anchorIndex=Number(!isPlaced(key)&&isPlaced(keys[1]));
  card.keys=keys;
  focusCards.push({key:keys[1],keys,origin,from:origin.getBoundingClientRect()});
  details();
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
  const pose=tableFlights.get(k)?.stack.interrupt();
  const from=pose?{left:pose.x-pose.w/2,top:pose.y-pose.w*.68,width:pose.w,height:pose.w*1.36}:node.getBoundingClientRect();
  if(!enterDetail(projection))return;
  spread.pin(node);
  if(focusCards.length<2)anchorIndex=0;
  const index=focusCards.length===2?1-anchorIndex:focusCards.length;
  if(chosen&&focusCards[index]?.key===chosen.key)selectCard(null);
  focusCards[index]={key:k,keys,from,origin:node};
  details();
}
// 视觉事务可以重叠。只允许当前实例的画布交还自己的落点。
const tableFlights=new Map();
function trackFlight(key,stack,commit){
  if(!host?.rail||!stack?.destination)return;
  tableFlights.get(key)?.stack.interrupt();
  const machine=desk.registry.bind("tableFlight");
  machine.send(commit?"commit":"cancel");
  tableFlights.set(key,{machine,stack});
  stack.onLanding=event=>{
    if(event==="settle"&&stack.exchangeSide===1&&stack.destination?.isConnected)
      CardKit.present.cue(stack.destination,"land");
    machine.send(event);machine.dispose();
    tableFlights.delete(key);stack.onLanding=null;
  };
}
function detailPose(c){
  const r=c.node.getBoundingClientRect();
  return {...centerRect(r),w:r.width,sheet:c.node};
}
function flyHome(key,r,commit=false){
  if(!r?.w||!catalog[key]||reduced)return;
  const dest=tableHome(key)||$("#storeToggle");
  if(!dest?.offsetWidth)return;
  const absorb=!dest.motion||!!dest.group;
  const stack=PaperStack.returnFrom(key,r,dest,null,false,absorb);
  stack.leaveDetail(r.sheet);
  if(commit)stack.exchange(formation.contains(dest));
  trackFlight(key,stack,commit);
  if(!absorb)dest.classList.add("arriving");
}
function tableHome(key){
  for(const area of [formation,dock,grid]){
    const n=[...area.querySelectorAll(area===formation?".tile":":scope>.tile")].find(b=>b.dataset.key===key||b.group?.keys.includes(key));
    if(!n?.offsetWidth)continue;
    const r=n.getBoundingClientRect(),bounds=(area===grid?shelf:area).getBoundingClientRect();
    if(r.bottom>bounds.top&&r.top<bounds.bottom&&r.right>bounds.left&&r.left<bounds.right)return n;
  }
  return null;
}
// 普通详情、城务详情和折页用相同的移动阈值、长按时限和背景决策。
function backgroundAction(p,e){
  return decideInput("background",{...p,cancelled:drag||menu.active||e.timeStamp-p.time>=interactionGraph.timing.menu||Math.hypot(e.clientX-p.x,e.clientY-p.y)>interactionGraph.timing.slop});
}
function dismiss(k,skipFlight=false){
  const leaving=host?.rail&&!skipFlight&&!drag?.held?focusCards.filter(c=>(!k||k===c.key)&&c.node?.isConnected)
    .map(c=>[c.key,detailPose(c)]):[];
  if(k&&!focusCards.some(c=>c.key===k))return;
  if(focusCards.length&&!desk.inspect(k?"remove":"clear"))return;
  if(borrowedRow&&desk.browse.state==="idle"){
    if(borrowedRow.base.isConnected)spread.restore(borrowedRow);
    borrowedRow=null;
  }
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
  for(const [key,r] of leaving)flyHome(key,r);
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
  if(comparison&&host?.rail)compareTerms(comparison,order,anchorIndex);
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
  updateRoles();
  for(const c of focusCards)unread.look(c.key);
  foldGroup.attach(focusCards.map(c=>c.node));
  markFocus();sizeFocus();spread.layout();
  for(const [i,c] of focusCards.entries()){
    const origin=c.from||prior[i];
    if(origin&&!reduced&&(c.from||Math.abs(c.node.getBoundingClientRect().left-origin.left)>1))c.node.arrive(origin);
    c.from=null;
  }
}
function sizeFocus(){
  if(readout.hidden)return;
  CardKit.present.layout.detail({
    readout,info:$("#difference"),shelf,runeFan,pairRoles,formation,
    railTable:!!host?.rail,seatY:()=>battleGeometry().y,
    cards:focusCards.map(c=>({node:c.node,pages:catalog[c.key]?.pages?.length||0}))
  });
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
  CardKit.present.layout.preview(a,e.currentTarget);
}
function hidePreview(){if(desk.browse.state==="peek")desk.browse.send("leave");$("aside").hidden=true}
function tile(parent,k,pile,lazy=false){
  const ref=references.get(k);
  const node=el("button",parent,null,"tile"+(catalog[k]?.kind==="glyph"?"":" unit")+(pile?" pile":""));
  node.dataset.key=k;node.setAttribute("aria-label",ref?.name??(catalog[k].visitorId?displayCard(k).card.name:txt.names[catalog[k].id]));
  if(ref&&!pile){node.dataset.tool=ref.id;node.classList.add("refCard")}
  if(pile){el("span",node,(label(pile).length>4?"×":label(pile)+" · ")+pile.keys.length);node.dataset.count=(host?.rail?"":"×")+pile.keys.length}
  node.group=pile;node.extended=!!parent.extended;
  if(!lazy&&parent!==grid)new PaperStack(node,pile?pile.keys.slice(0,4):[k],!!pile);
  {
    function hover(e){
      if((focusCards.length||loot.still(e))&&parent===grid)return;
      if(menu.active||!session.canHover(e)||!node.motion)return;
      const row=parent.classList.contains("spreadRow");
      if((row||multi.active)&&e.type==="pointerenter")return;
      if(!node.motion.hover){
        node.motion.point(e.clientX,e.clientY);node.motion.pose({hover:true});
        CardKit.present.layout.hover(node,parent,row);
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
      hidePreview();CardKit.present.layout.hover(node);
      if(node.overRim&&!drag)sockets.show(null);
      node.overRim=false;
      if(e.pointerType==="mouse"&&pile&&!parent.classList.contains("spreadRow"))spread.schedule();
      if(node.motion&&!node.motion.flight)node.motion.pose({hover:false});
    };
  }
  return node;
}
// 只维持本次单张交换的格位顺序。换筛选或重新排序时沿用规则层投影。
let exchangeOrder=null;
function refreshStore(){
  exchangeOrder=null;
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
// 静态手牌占用卡位。动态查询和阵容只引用实例，不改变仓库归属。
function heldKeys(entries=hand.entries,set=new Set()){
  for(const e of entries){
    if(typeof e==="string")set.add(e);
    else if(Array.isArray(e.entries))heldKeys(e.entries,set);
  }
  return set;
}
// 战场只占用当前看得到的战位。拖动中不能替换指针捕获节点。
let visibleSeats=new Set();
function syncSeats(){
  if(!host?.rail||drag||!trail.length)return;
  const next=new Set(formation.hidden?[]:slotKeys(activeLayout()));
  if(next.size===visibleSeats.size&&[...next].every(k=>visibleSeats.has(k)))return;
  visibleSeats=next;
  if(!onPlans()){
    const y=shelfRange.position;
    renderStore();shelfRange.position=y;
  }
  for(const n of dock.children)n.motion?.pose({});
}
function stored(node,keys=host?.rail?heldKeys():new Set()){
  const hidden=k=>loot.holds(k)||keys.has(k)||visibleSeats.has(k);
  if(!node.keys.some(hidden))return node;
  return {...node,keys:node.keys.filter(k=>!hidden(k)),children:(node.children||[]).map(c=>stored(c,keys)).filter(c=>c.keys.length)};
}
function renderStore(){
  if(grid.contains(spread.snapshot()?.base))spread.close(true);
  hidePreview();crumbs();
  const old=viewport.snapshot();
  const here=trail.at(-1),held=stored(here.node);
  const tools=host?.rail&&!working&&!tableRail.toolsOpen()?[]:[...book.order,"new"];
  const rows=tools.filter(id=>!host||id!=="merge"||game.featOpen("merge")).map(tool=>({id:tool,tool,key:references.key(tool)}));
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
  else if(!held.keys.length&&host?.rail&&visibleSeats.size&&!visibleKind()&&!searchText&&!tableRail.toolsOpen()&&!library.active)
    rows.push({id:"emptyShelf",empty:true});
  else if(!held.keys.length)heading(here.node.keys.some(k=>visibleSeats.has(k))?L.rail.onField:L.nodata);
  else if(exchangeOrder&&mode==="grid"&&!held.children.length){
    const available=new Set(held.keys);
    const keys=exchangeOrder.filter(k=>available.delete(k));
    list({...held,keys:keys.concat([...available])},[]);
  }else list(held,[]);
  grid.className=working?"stacks":mode;
  viewport.reconcile(rows,({key,pile,text,tool,selection,empty})=>{
    if(empty){
      const entry=btn(grid,"",toggleBattle,"emptyShelf");
      el("span",entry,L.rail.waitPack);
      el("strong",entry,"","nextPack");
      el("span",entry,L.rail.viewField+"  ›");
      return entry;
    }
    if(selection)return selectionBar();
    if(tool)return referenceTile(grid,tool);
    if(!key)return el("h3",null,text);
    const b=tile(grid,key,pile);
    bind(b,pile?snapshot(pile):key,()=>pile?spread.toggle(b):focusCard(b,b.candidates));
    return b;
  },(b,r)=>b.candidates=r.keys);
  markFocus();shelfRange.position=here.top;
  paintMarks();unread.paint();offers.count();
  if(tableRail.active())tableRail.draw();
  if(layoutAnchor){
    const b=[...grid.children].find(n=>n.dataset.key===layoutAnchor.key||n.group?.keys.includes(layoutAnchor.key));
    if(b)shelf.scrollTop+=centerRect(b.getBoundingClientRect()).y-layoutAnchor.y;
  }
  viewport.layout(old,{left:innerWidth/2,top:innerHeight});
}
async function startWarehouse(){
  await CardKit.present.init();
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
  skirmish.init();observeTable();mountFavorites();mountWorkbench();tableRail.mount();
  if(cityLab){closeFormation();switchPage(true,true)}
  if(migrating){save();persistBook()}
  for(const area of [shelf,dock])area.addEventListener("scroll",()=>{hidePreview();if(!drag){if(spread.locked)spread.layout();else spread.close(true)}});
  // Claim a backdrop tap only on release. The original press must never reach a dimmed card.
  let press;
  const cancelPress=()=>{press=null};
  addEventListener("pointerdown",e=>{
    cancelPress();
    if(drag||menu.active||e.button||!e.isPrimary||e.target.closest(".fullCard,#runeFan,#detailNav,#difference,.pairRoles,#choice,dialog,.actLayer,.inspectMore,.lootTray"))return;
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
    const action=backgroundAction(p,e);
    if(action==="dismiss")dismiss();
    if(action==="collect")loot.collect();
    if(action==="back")spread.back();
  },true);
  for(const event of ["pointercancel","lostpointercapture","resize"])addEventListener(event,cancelPress,true);
  addEventListener("blur",()=>{cancelPress();finishDrag();selectCard(null);sockets.show(null)});
  addEventListener("keydown",e=>{
    if(e.target.matches("input,select")||document.querySelector("dialog[open]")||drag&&e.key!=="Escape")return;
    if(!host?.rail&&e.key==="f"&&focusCards.length&&!drag){
      const n=e.target.closest(".fullCard")||$("#read .fullCard:last-child");
      n?.flip();return;
    }
    if(e.key==="Delete"&&chosen?.line?.rune){releaseChosen();return}
    if(e.key==="Escape"){
      backOneLevel();
    }else if((e.ctrlKey||e.metaKey)&&e.key==="z")runeUndo.length&&!tableRail.active()?undoRune():undoHand();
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
  shelfTools:[()=>tableRail.toolsOpen(),()=>tableRail.tools(false)],
  rail:[()=>tableRail.active(),()=>tableRail.back()],
  seat:[()=>position.state==="awaiting",()=>{clearPosition();renderFormation()}],
  work:[()=>working,()=>startWork(working)],
  plans:[()=>onPlans(),()=>switchPage(false)],
  battle:[()=>!formation.hidden&&stage>0,()=>{stage--;renderFormation()}],
  favorites:[()=>$(".favorites"),()=>favoriteStore.toggle()],
  branch:[()=>trail.length>1,()=>{trail.pop();renderStore()}],
  collection:[()=>library.active,()=>openShelf(null)],
  selection:[()=>multi.active,()=>multi.clear(true)]
});
