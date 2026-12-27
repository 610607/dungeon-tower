// Logical references are explicit hand members, never implicit inventory rows.
function createReferenceDeck(){
  const prefix="ref:";
  let definitions=new Map();
  function refresh(floors,saved,tower,order){
    const next=new Map();
    const register=(id,name,type,layouts=[])=>next.set(prefix+id,{id,name,type,layouts});
    for(const id of [...order,"new"])register(id,workText[id],"action");
    if(host)for(const [id,entry] of deckModels.index())register("leaf:"+id,entry.name,"leaf");
    if(host)for(const id of systems.ids())register("city:"+id,systems.title(id),"system");
    register("watch",L.fight,"battle");register("pack",L.box,"battle");
    register("live",workText.tower,"live",floors);
    floors.forEach((f,i)=>register("floor:"+i,"B"+(i+1),"live",[f]));
    for(const p of saved)register(p.id,p.name,"saved",planGroups(p));
    definitions=next;
  }
  return {
    refresh,get:key=>definitions.get(key),key:id=>prefix+id,
    keys:()=>[...definitions.keys()],
    page:()=>[...definitions.values()].filter(c=>c.type==="live").concat(definitions.get("ref:new"),
      [...definitions.values()].filter(c=>c.type==="saved"||c.type==="tower")),
    request:spec=>({...spec,labels:book.labels,refs:[...definitions.keys()]})
  };
}
const references=createReferenceDeck();
function syncReferences(){
  references.refresh(game.state.floors,book.plans,game.state.presets||[],book.order);
  for(const k of textures.keys())if(k.startsWith("ref:"))textures.delete(k);
}
const projectCards=req=>game.warehouseProjection(references.request(req));
const moveCards=req=>game.moveHand(references.request(req));
function migrateRefs(entries,ids){
  for(const id of ids||[]){
    const key=references.key(id);
    if(references.get(key)&&!entries.includes(key))entries.push(key);
  }
}
function activateCard(n,keys){
  const key=n.dataset.key,ref=references.get(key);
  if(ref)return activateTool(ref.id,n);
  focusCard(n,keys.filter(k=>catalog[k]));
}
// The same texture is used at rest, in flight, in a pile and after landing.
function referenceFace(ref){
  if(ref.type==="leaf")return foldingDeck.paint(ref.id.slice(5));
  if(ref.type==="system")return systems.paint(ref.id.slice(5));
  if(ref.type==="battle")return skirmish.paint(ref.id);
  const canvas=el("canvas"),g=canvas.getContext("2d");
  canvas.width=112;canvas.height=152;g.imageSmoothingEnabled=false;
  const {type,id,name,layouts}=ref,live=type==="live";
  const tower=id==="live"||towerPlan(planById(id));
  const ink=tower?"#a9afff":type==="action"?(id==="scrap"?"#bba1d2":"#e5b973"):live?"#80d5c1":"#ffc572";
  if(type==="action"&&host?.rail){
    painter(canvas)({kind:"reference",name,ink,glow:ink,action:id==="new"?1:id==="merge"?2:3,slotsView:[]},"reference",false,{});
    return canvas;
  }
  if(type!=="action"){
    const keys=type==="saved"?layouts.flat():layouts.flatMap(slotKeys);
    const cover=keys.find(k=>catalog[k]);
    const card=cover?displayCard(cover).card:null;
    const badge=host?.rail?(tower?L.rail.scopeTower:L.rail.scopeFloor):tower?workText.tower:null;
    const slotsView=layouts.map(f=>Array.isArray(f)?f.map(Boolean):seats(f).map(s=>!!s.key));
    painter(canvas)({kind:"reference",name,ink,glow:ink,cover:card,live,badge,slotsView},"reference",false,{});
    return canvas;
  }
  g.fillStyle=id==="scrap"?"#87699c":"#9f7955";
  for(const x of [0,110])for(let y=8;y<144;y+=10)g.fillRect(x,y,2,6);
  for(const y of [0,150])for(let x=8;x<104;x+=10)g.fillRect(x,y,6,2);
  g.fillStyle=ink;
  for(const x of [2,105])for(const y of [2,145])g.fillRect(x,y,5,5);
  function gem(x,y,r,solid){
    for(let j=-r;j<=r;j++){
      const d=r-Math.abs(j);
      if(solid||d<3)g.fillRect(x-d,y+j,2*d+1,1);
      else for(const i of [-d,d-2])g.fillRect(x+i,y+j,3,1);
    }
  }
  if(id==="new"){g.fillRect(51,40,10,48);g.fillRect(32,59,48,10)}
  else{
    gem(56,62,12,id==="merge");
    for(const [x,y] of [[56,32],[56,92],[26,62],[86,62]])gem(x,y,id==="merge"?8:6,id==="scrap");
  }
  g.font="20px pixel";g.textAlign="center";g.fillText(name,56,124,98);
  return canvas;
}
function referenceTile(parent,id,click){
  const key=references.key(id),n=tile(parent,key);
  bind(n,key,click||(()=>activateTool(id,n)));
  return n;
}
