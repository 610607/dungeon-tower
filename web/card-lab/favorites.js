let trayToggle,favoriteStore;
function mountFavorites(){
  if(new URLSearchParams(location.search).has("noTray"))return;
  const storage=saveKey+".tray";
  let entries=[],tray=null,dispose=null;
  try{
    const saved=JSON.parse(localStorage.getItem(storage));
    if(Array.isArray(saved)&&projectCards({query:params(),labels:book.labels,hand:{entries:saved}}).ok)entries=saved;
  }catch{}
  migrateRefs(entries,book.stars);delete book.stars;
  function render(){
    trayToggle.textContent="★ "+L.tray+(entries.length?" "+(entries.length):"");
    if(!tray)return;
    const {hand:tree}=projectCards({query:params(),labels:book.labels,hand:{entries}});
    if(!tree)return;
    tray.replaceChildren();
    for(const child of tree.children){
      const key=child.keys[0];
      if(!key)continue;
      const n=tile(tray,key,child.card?null:child);
      n.dataset.favorite=child.index;n.title=L.trayRemove;
      bind(n,entries[child.index],()=>child.card?activateCard(n,tree.keys):spread.toggle(n));
    }
    trayToggle.textContent="★ "+L.tray+(entries.length?" "+(entries.length):"");
    markFocus();paintMarks();
  }
  function store(next){
    entries=next;
    try{localStorage.setItem(storage,JSON.stringify(entries))}catch{}
    render();
  }
  function toggle(){
    if(drag)return;
    if(tray){
      spread.close(true);dispose();tray.remove();tray=null;
      trayToggle.title=L.tray;trayToggle.classList.remove("active");trayToggle.setAttribute("aria-expanded","false");
      return;
    }
    tray=el("section",null,null,"favorites");tray.dataset.row="single";
    $("header").after(tray);
    dispose=session.extend("favorites",tray,interactionGraph.extensions.favorites,{
      returns:over=>shelf.contains(over)||over?.closest("#trail button:first-child"),
      resolve(d,over){
        const tile=over.closest(".tile"),inside=tray.contains(over);
        const b=over.closest("[data-favorite]"),from=d.node.dataset.favorite;
        const type=decideInput("favorites",{batch:d.batch,inside,origin:from!=null,
          rim:!inside&&tile&&socketHit(tile,d.x,d.pointerY,d.touch),
          duplicate:from==null&&entries.some(x=>same(x,d.entry))});
        if(type==="pass")return null;
        return {type,at:b?+b.dataset.favorite:entries.length,node:inside?b||tray:tile||shelf};
      },
      commit(d,t){
        const from=d.node.dataset.favorite;
        if(t.type==="unfavorite"){
          const result=moveCards({labels:book.labels,hand:{entries},from:[+from],compact:true});
          if(!result.ok)return null;
          store(result.hand.entries);
          return {landing:returnLanding(d).dest};
        }
        if(from!=null&&+from===t.at)return null;
        const op=from==null?{entry:d.entry}:{from:[+from]};
        const result=moveCards({labels:book.labels,hand:{entries},...op,to:[],at:t.at,compact:true});
        if(!result.ok)return null;
        store(result.hand.entries);
        const landing=tray.querySelector('[data-favorite="'+result.at+'"]')||tray;
        landing.scrollIntoView({block:"nearest",inline:"nearest"});
        return {landing};
      }
    });
    trayToggle.title=L.trayClose;trayToggle.classList.add("active");trayToggle.setAttribute("aria-expanded","true");
    render();
  }
  trayToggle=btn(null,"★ "+L.tray,toggle,"traySwitch");
  trayToggle.setAttribute("aria-expanded","false");
  favoriteStore={get entries(){return entries},store,render,toggle};
  $("#trail button:nth-child(2)").after(trayToggle);store(entries);
}
