// 独立收藏仅保存视图规则或有序引用。成员解析和插入校验交给规则层。
function createLibrary({read,write,edit}){
  let entries=[],active=null;
  function load(){
    const data=read();
    entries=Array.isArray(data?.entries)?data.entries.filter(e=>typeof e?.name==="string"&&e.id&&(e.view||Array.isArray(e.cards))):[];
    active=entries.find(e=>e.id===data?.active)||null;
  }
  function persist(){write({entries,active:active?.id})}
  function put(name,content,original){
    const entry={id:original?.id||crypto.randomUUID(),name,...structuredClone(content)};
    if(original)entries[entries.indexOf(original)]=entry;
    else entries.push(entry);
    active=entry;persist();return entry;
  }
  function insert(entry,ref){
    if(!entry.cards)return false;
    const result=edit({hand:{entries:entry.cards},entry:ref,to:[]});
    if(!result.ok)return false;
    entry.cards=result.hand.entries;persist();return true;
  }
  return {load,put,insert,get list(){return entries},get active(){return active},
    select(entry){active=entry;persist()},
    remove(entry){entries=entries.filter(e=>e!==entry);if(active===entry)active=null;persist()}};
}
const library=createLibrary({
  read(){try{return JSON.parse(localStorage.getItem(saveKey+".shelves"))}catch{return null}},
  write(data){try{localStorage.setItem(saveKey+".shelves",JSON.stringify(data))}catch{notify(L.error)}},
  edit:req=>moveCards(req)
});
let searchText="",facets;
const facetData=()=>facets??=game.warehouseFacets();
const currentView=()=>structuredClone({query,kind,mode,searchText});
function openShelf(entry){
  if(picking){clearPosition();renderFormation()}
  switchPage(false);
  library.select(entry);
  const view=entry?.view;
  query=structuredClone(view?.query||defaults());if(entry?.cards)query.sort="";kind=view?.kind||"";
  searchText=view?.searchText||"";mode=view?.mode||(entry?.cards?"grid":"stacks");
  $("#search").value=searchText;
  if(focusCards.length)dismiss();
  refreshStore();
}
function shelfDialog(original=null){
  const dlg=$("#config");dlg.replaceChildren();
  el("h2",dlg,original?L.editShelf:L.newShelf);
  const name=el("input",dlg);name.className="shelfName";name.maxLength=16;
  name.placeholder=L.newName;name.value=original?.name||"";
  const types=el("nav",dlg,null,"saveTypes");
  const body=el("div",dlg);
  let source=original?.cards?"manual":"live";
  const current=trail[0].node.keys;
  let cards=original?.cards?.slice()||current.slice();
  function draw(){
    types.replaceChildren();body.replaceChildren();
    for(const [type,label] of [["live",L.live],["manual",L.static],["hand",L.hand]]){
      btn(types,label,()=>{source=type;if(type==="hand")cards=handTree.keys.filter(k=>catalog[k]);else if(type==="manual")cards=original?.cards?.slice()||current.slice();draw()},source===type?"active":"");
    }
    if(source==="live"){
      el("p",body,[L[kind||"all"],searchText,...query.filters.map(filterLabel),...query.groups.map(x=>L[x])].filter(Boolean).join(" · "));
    }else{
      const list=el("div",body,null,"editCards");
      for(const key of cards){
        if(!catalog[key])continue;
        const b=el("button",list);b.title=L.removeRef;
        b.setAttribute("aria-label",L.removeRef+" "+title("id",catalog[key].id));
        const c=el("canvas",b),tex=face(key);c.width=tex.width;c.height=tex.height;c.getContext("2d").drawImage(tex,0,0);
        b.onclick=()=>{cards=cards.filter(x=>x!==key);b.remove()};
      }
      if(!cards.length)el("p",body,L.emptyShelf);
    }
  }
  draw();
  const tools=el("div",dlg,null,"tools");
  if(original)btn(tools,L.deleteShelf,()=>desk.write(()=>{library.remove(original);dlg.close();openShelf(null)}),"danger");
  btn(tools,txt.cancel,()=>dlg.close());
  const save=()=>{if(!name.value.trim()){name.focus();return}
    const entry=desk.write(()=>library.put(name.value.trim(),source==="live"?{view:currentView()}:{cards},original));
    if(!entry)return;
    dlg.close();openShelf(entry)};
  btn(tools,L.saveShelf,save,"active");
  name.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)save()};
  dlg.showModal();name.focus();
}
function resolveBookmark(d,over){
  const target=over?.closest("[data-shelf]");
  if(!target||d.pull||d.field)return null;
  const entry=library.list.find(e=>e.id===target.dataset.shelf);
  return {node:target,type:decideInput("shelf",{manual:entry?.cards,entity:catalog[d.entry],duplicate:entry?.cards?.includes(d.entry)}),entry};
}
function bookmark(d,target){
  if(!library.insert(target.entry,d.entry)){notify(L.duplicate);return false}
  notify(target.entry.name+"  +1");
  if(target.entry===library.active)queueMicrotask(refreshStore);
  return true;
}
