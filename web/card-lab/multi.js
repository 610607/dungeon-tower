// Selection survives navigation. Only the adapter knows how to resolve a hand path.
const multi=(()=>{
  const model=createCardSelection(desk.selection),bar=$("#multi");
  let pile;
  const eligible=n=>!!n?.matches(".tile[data-key]")&&!!n.closest("#shelf,#dock,.favorites,.spreadRow")&&!n.closest("#formation");
  const address=n=>handPath(n,n.source?.at(-1)??(n.dataset.entry==null?null:+n.dataset.entry));
  const keysOf=n=>n.group?.keys||[n.dataset.key];
  const contains=n=>eligible(n)&&model.count(keysOf(n))===keysOf(n).length;
  // Reordering an existing top-level reference must not insert it twice.
  const forHand=()=>model.batch().map(p=>{
    const i=hand.entries.indexOf(p.entry);
    return !p.from&&i>=0?{...p,from:[i]}:p;
  });
  const allHand=()=>model.batch().every(p=>p.from);
  function describe(n){
    const entry=n.entry,from=address(n),leaves=[];
    function visit(value,path){
      if(typeof value==="string")leaves.push({entry:value,from:path});
      else value?.entries?.forEach((v,i)=>visit(v,path?.concat(i)??null));
    }
    visit(entry,from);
    const keys=keysOf(n);
    if(leaves.length!==keys.length||modelMismatch(leaves,keys))
      return {entry,from,leaves:keys.map(entry=>({entry,from:null}))};
    return {entry,from,leaves};
  }
  function modelMismatch(leaves,keys){return leaves.some((l,i)=>l.entry!==keys[i])}
  function mark(n){
    if(n.selectionPile)return String(model.size);
    if(!model.size||!eligible(n))return "";
    if(!n.group)return String(model.get(n.dataset.key)?.index||"");
    const count=model.count(n.group.keys);
    return count===n.group.keys.length?"all":count?"some":"none";
  }
  function animate(key,source,dest){
    if(!source||!dest?.isConnected||!source.width)return;
    PaperStack.returnFrom(key,{...centerRect(source),w:source.width},dest,null,false);
  }
  function render(){
    const reopen=pile&&spread.owns(pile)&&!drag;
    if(reopen)spread.close(true);
    bar.replaceChildren();bar.hidden=!model.size;pile=null;
    if(model.size){
      const keys=model.keys(),group={keys,name:L.multi};
      pile=tile(bar,keys[0],group);
      pile.selectionPile=true;
      pile.setAttribute("aria-label",L.multi+" "+keys.length);
      pile.querySelector("span").remove();
      bind(pile,{name:L.multi,entries:keys},()=>spread.toggle(pile));
      const actions=el("div",bar,null,"pickActions");
      if(keys.length>1)btn(actions,L.bundle,()=>apply({to:[],bundle:L.bundle}));
      btn(actions,allHand()?workText.unpin:workText.pin,()=>apply(allHand()?{}:{to:[]}));
      btn(bar,"×",()=>clear(true),"pickCancel").setAttribute("aria-label",txt.cancel);
      if(reopen)spread.toggle(pile);
    }
    paintMarks();requestArc();
  }
  function clear(animateBack=false){
    if(!model.size)return;
    const origin=pile?.getBoundingClientRect();
    if(animateBack)for(const key of model.keys().slice(0,6)){
      const dest=[...document.querySelectorAll("#grid .tile,#plans .tile,#dock>.tile")].find(n=>keysOf(n).includes(key)&&n.offsetWidth);
      if(dest)animate(key,origin,dest);
    }
    model.clear();render();
  }
  function apply(extra){
    if(!model.size||drag)return;
    const origin=pile.getBoundingClientRect(),key=model.keys()[0];
    const result=commitHand({batch:extra.to?forHand():model.batch(),...extra});
    if(!result||!extra.to)return;
    const n=dock.querySelector('[data-entry="'+result.at+'"]');
    n?.scrollIntoView({block:"nearest",inline:"nearest"});animate(key,origin,n);
  }
  function toggle(n){
    if(!eligible(n))return;
    const removing=contains(n),origin=(removing?pile:n).getBoundingClientRect();
    const key=n.dataset.key;
    if(!model.toggle(describe(n)))return;
    if(model.size){hidePreview();selectCard(null);spread.pin(n)}
    render();
    animate(key,origin,removing?n:pile);
  }
  function tap(n,d,open){
    const route=interactionGraph.onTap({
      socket:!!d.grab,temporary:n.selectionPile,member:n.home?.selectionPile,outside:!eligible(n),shortcut:d.multiKey,
      idle:!model.size,corner:n.group&&d.u>.64&&d.downY<.3,pile:!!n.group
    });
    if(route==="normal")return false;
    if(route==="open")open();else toggle(n);
    return true;
  }
  function attach(d){
    if(!model.size||d.grab)return;
    if(d.node.home?.selectionPile){d.extract=true;d.path=model.get(d.entry)?.from||null;return}
    if(!d.node.selectionPile)return;
    d.batch=forHand();d.keys=model.keys();
    d.entry={name:L.bundle,entries:d.batch.map(p=>p.entry)};
    d.path=allHand()?d.batch[0].from:null;
  }
  function finish(d,outcome){
    if(!d.batch&&!d.extract)return;
    if(!model.size)return;
    switch(interactionGraph.onDrop(outcome?.target.type,d.extract,outcome?.result?.processed)){
      case "resume":return resume();
      case "ask":return; // Request already entered review atomically with trade.
      case "complete":return complete(outcome.result.processed);
      case "remove":model.remove([d.entry]);return render();
      case "clear":return clear();
    }
  }
  function complete(keys){
    if(!model.size)return;
    model.remove(keys);
    reconcile();render();
  }
  function resume(){
    if(["carrying","reviewing"].includes(model.state))desk.selection.send("resume");
  }
  function reconcile(){
    if(!model.size)return;
    const paths=new Map();
    function walk(entries,parent=[]){
      entries.forEach((entry,i)=>{
        const path=parent.concat(i);
        paths.set(entry,paths.has(entry)?null:path);
        if(entry.entries)walk(entry.entries,path);
      });
    }
    walk(hand.entries);
    model.rebase((entry,path)=>path.reduce((v,i)=>v?.entries?.[i],hand)===entry?path:paths.get(entry)||null);
    const missing=model.keys().filter(k=>!catalog[k]&&!references.get(k));
    if(missing.length){model.remove(missing);render()}
  }
  session.extend("selection",bar,interactionGraph.extensions.selection,{
    resolve(d,over){
      const type=decideInput("selection",{available:pile&&bar.contains(over),batch:d.batch,extract:d.extract,
        eligible:eligible(d.node),selected:contains(d.node)});
      return type==="pass"?null:{type,node:pile};
    },
    commit(d){
      if(!model.toggle(describe(d.node)))return null;
      render();return {landing:pile};
    }
  });
  return {eligible,contains,mark,tap,toggle,clear,attach,finish,resume,complete,reconcile,
    get active(){return !!model.size},get keys(){return model.keys()}};
})();
// Fit a single shallow arc to the visible span, including scrolled hands.
function arcHand(){
  const nodes=[...dock.querySelectorAll(":scope > [data-entry]")];
  if(!nodes.length||!dock.clientWidth)return;
  const centers=nodes.map(n=>n.offsetLeft+n.offsetWidth/2-dock.scrollLeft);
  const left=Math.max(0,centers[0]),right=Math.min(dock.clientWidth,centers.at(-1));
  const mid=(left+right)/2,half=Math.max(1,(right-left)/2);
  const drop=Math.min(nodes[0].offsetWidth*.14,half*.063);
  nodes.forEach((n,i)=>{
    const x=clamp((centers[i]-mid)/half,-1,1);
    n.style.setProperty("--bow",(drop*(x*x-.38)).toFixed(2)+"px");
    n.style.setProperty("--angle",Math.atan(2*drop*x/half).toFixed(4)+"rad");
  });
}
let arcFrame;
function requestArc(){
  if(!arcFrame)arcFrame=requestAnimationFrame(()=>{arcFrame=0;arcHand()});
}
dock.addEventListener("scroll",requestArc,{passive:true});
new ResizeObserver(requestArc).observe(dock);
