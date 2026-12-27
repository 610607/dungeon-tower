// 本地化文本只解析为字段候选。组合筛选、排序和分组在 Rust 执行。
function searchFilters(text){
  if(!text.trim())return [];
  const terms=facetData().terms.values;
  const names=new Map([...game.state.mobs,...game.state.bosses].filter(v=>v.visitorId)
    .map(v=>["person:"+v.visitorId,txt.people[v.nm%txt.people.length]]));
  return text.trim().toLowerCase().split(/\s+/).slice(0,6).map(word=>({
    field:"terms",op:"in",value:terms.filter(t=>[t,title("tags",t),txt.elements[t],names.get(t)].filter(Boolean).some(v=>String(v).toLowerCase().includes(word)))
  }));
}
function filterLabel(f){
  return (f.op==="min"||f.op==="max"?L[f.op]:"")+title(f.field,f.value);
}
function controls(){
  tableRail.draw();
  const types=$("#types"),layouts=$("#layouts");
  types.replaceChildren();layouts.replaceChildren();
  for(const type of host?.rail?["","mob","boss","item","glyph"]:["","mob","item","glyph","boss"]){
    const b=btn(types,L[type||"all"],()=>{if(picking){clearPosition();renderFormation()}kind=type;refreshStore()},visibleKind()===type?"active":"");
    b.dataset.type=type;
    const k=Object.keys(catalog).find(k=>catalog[k].kind===type);
    if(k){
      const tex=face(k),icon=document.createElement("canvas");icon.width=icon.height=28;
      const g=icon.getContext("2d");g.imageSmoothingEnabled=false;
      const w=tex.width;g.drawImage(tex,w*.14,w*.24,w*.72,w*.72,0,0,28,28);b.prepend(icon);
    }
  }
  const next={grid:"sections",sections:"stacks",stacks:"grid"};
  const view=btn(layouts,L[mode],()=>layoutAt(next[mode],innerWidth/2,innerHeight/2),"view");
  view.dataset.mode=mode;view.title=L[next[mode]];
  btn(layouts,L.filter+(query.filters.length?" "+query.filters.length:""),settings,"filter");
  const toggle=$("#battleToggle");
  toggle.classList.toggle("active",!formation.hidden);
  toggle.setAttribute("aria-expanded",String(!formation.hidden));
}
const cityLinks=["guide","goal","expand","rune","region","set"];
function crumbs(){
  const bar=$("#trail");bar.replaceChildren();
  btn(bar,L.root,()=>{if(focusCards.length){dismiss();return}if(working){startWork(working);return}if(onPlans()){switchPage(false);return}openShelf(null)},library.active||onPlans()?"":"active");
  if(host)btn(bar,L.play.town,()=>switchPage(true,true),city?"active":"").classList.add("townLink");
  btn(bar,workText.plan,togglePlans,onPlans()&&!city?"active":"");
  if(trayToggle)bar.append(trayToggle);
  for(const entry of library.list){
    const b=btn(bar,entry.name,()=>openShelf(entry),entry===library.active&&!onPlans()?"active":"");
    b.dataset.shelf=entry.id;b.classList.add(entry.cards?"manual":"dynamic");
  }
  // 城务六项不再占手牌：“入门”一直在这一行，其余窗口够宽才列出，窄的从“城务”进。
  if(host)cityLinks.forEach((id,i)=>btn(bar,systems.title(id),e=>systems.open(id,e.currentTarget),i?"cityQuick wideOnly":"cityQuick"));
  if(onPlans())return;
  if(library.active)btn(bar,L.edit,()=>shelfDialog(library.active));
  btn(bar,"＋ "+L.favourite,()=>shelfDialog(),"newShelf");
  el("span",bar,String(trail[0].node.keys.length)+" "+L.cards,"total");
  btn(bar,L.add,()=>{const spec=trail[0].spec;add({...spec,name:library.active?.name||searchText||L[kind||"all"]})},"addHand");
  const chips=$("#filters");chips.replaceChildren();
  for(const [i,f] of query.filters.entries())btn(chips,filterLabel(f)+" ×",()=>{query.filters.splice(i,1);refreshStore()});
  chips.hidden=!chips.children.length;
  const selected=bar.querySelector(".active");
  if(selected)bar.scrollLeft=Math.max(0,selected.offsetLeft-bar.offsetLeft-80);
}
function settings(){
  const data=facetData(),dlg=$("#config");dlg.replaceChildren();
  const draft=structuredClone(query);let style=mode;
  el("h2",dlg,L.config);
  function options(label,items,selected,change,container=dlg){
    const line=el("div",container,null,"options");el("strong",line,label);
    for(const [value,text] of items){
      btn(line,text,()=>{change(value);for(const b of line.querySelectorAll("button"))b.classList.toggle("active",selected(b.value))}).value=value;
    }
    for(const b of line.querySelectorAll("button"))b.classList.toggle("active",selected(b.value));
  }
  const tags=[...new Set(Object.values(book.labels).flat())];
  const more=el("details",dlg);
  el("summary",more,L.moreFilters);
  more.open=draft.filters.some(f=>["level","empty","attack"].includes(f.field));
  options(L.layout,["grid","sections","stacks"].map(x=>[x,L[x]]),x=>style===x,x=>style=x,more);
  const group=el("div",more,null,"levels");
  function levels(){
    group.replaceChildren();el("strong",group,L.group);
    for(let i=0;i<Math.min(3,draft.groups.length+1);i++){
      const pick=el("select",group);pick.setAttribute("aria-label",L.group+(i+1));
      for(const field of ["",...fields.filter(x=>x===draft.groups[i]||!draft.groups.includes(x))]){
        const option=el("option",pick,field?L[field]:L.none);option.value=field;
      }
      pick.value=draft.groups[i]||"";
      pick.onchange=()=>{if(pick.value)draft.groups[i]=pick.value;else draft.groups.splice(i,1);levels()};
    }
  }
  levels();
  const sort=el("div",more,null,"levels");el("strong",sort,L.sort);
  const sortBy=el("select",sort);sortBy.setAttribute("aria-label",L.sort);
  for(const f of ["",...fields])el("option",sortBy,L[f]||L.order).value=f;
  sortBy.value=draft.sort;sortBy.onchange=()=>draft.sort=sortBy.value;
  const dir=btn(sort,L[draft.desc?"desc":"asc"],()=>{draft.desc=!draft.desc;dir.textContent=L[draft.desc?"desc":"asc"]});
  const toggle=(field,value,op="eq")=>{
    const idx=draft.filters.findIndex(f=>f.field===field&&f.value===value&&f.op===op);
    if(idx>=0)draft.filters.splice(idx,1);
    else{
      if(!["tags","labels"].includes(field))draft.filters=draft.filters.filter(f=>f.field!==field);
      draft.filters.push({field,value,op});
    }
  };
  if(tags.length)options(L.labels,tags.map(t=>[t,t]),t=>draft.filters.some(f=>f.field==="labels"&&f.value===t),t=>toggle("labels",t,"has"));
  options(L.junk,[["yes",L.yes]],()=>draft.filters.some(f=>f.field==="junk"),()=>toggle("junk",true));
  for(const field of ["rarity","location","locked","tags"]){
    const list=data[field].values;
    options(field==="tags"?L.allTags:L[field],list.map((v,i)=>[String(i),title(field,v)]),
      i=>draft.filters.some(f=>f.field===field&&f.value===list[i]),
      i=>toggle(field,list[i],field==="tags"?"has":"eq"));
  }
  dlg.append(more);
  for(const field of ["level","empty","attack"]){
    const line=el("div",more,null,"levels");el("strong",line,L[field]);
    const op=el("select",line),value=el("input",line);value.type="number";value.min=0;value.placeholder=L.all;
    value.setAttribute("aria-label",L[field]);
    for(const t of ["min","max","eq"])el("option",op,L[t]).value=t;
    const old=draft.filters.find(f=>f.field===field);
    if(old){op.value=old.op;value.value=old.value}
    op.onchange=value.oninput=()=>{draft.filters=draft.filters.filter(f=>f.field!==field);if(value.value!=="")draft.filters.push({field,op:op.value,value:+value.value})};
  }
  const tools=el("div",dlg,null,"tools");
  btn(tools,L.reset,()=>{dlg.close();openShelf(null)});
  btn(tools,txt.cancel,()=>dlg.close());
  btn(tools,L.apply,()=>{
    if(draft.filters.length>16){notify(L.tooManyFilters);return}
    query=draft;mode=style;dlg.close();refreshStore();
  },"active");
  dlg.showModal();
}
