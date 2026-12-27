// 沿用城务分组。只切换预览中的楼层、技能位，确认时交给原来的操作入口。
function courtOverview({section,entry,G,townView,source}){
  const words=L.courtText;
  let id=entry,fi=floorIndex,skill=0;
  function launch(key){
    townView();
    systems.open(key,null,{fi,skill});
  }
  function card(parent,key,click){
    const b=btn(parent,"",click);
    b.append(systems.paint(key));
    b.dataset.city=key;
    b.setAttribute("aria-label",systems.title(key));
    return b;
  }
  function draw(from){
    section.replaceChildren();
    const s=G.state,f=s.floors[fi];
    const nav=el("nav",section);
    btn(nav,words.all,townView).id="exit";
    el("b",nav,L.play[id]);
    el("span",nav,txt.areas[s.region]);
    const view=el("div",section);view.id="view";
    const article=el("article",view),lead=el("div",article,null,"lead");
    const paper=card(lead,id,townView),info=el("div",lead);
    const current=s.slots[skill];
    const [name,summary]={
      expand:[words.underground+(fi+1)+words.floor,words.mobPlaces+f.mobs.length+"　"+words.itemPlaces+f.items.length+" · "+L.play.magic+" "+host.fmt(s.magic)],
      skills:[words.slot+(skill+1),current?host.skill(current)+" · "+host.skillText(current):L.play.empty],
      chain:[L.play.chain,words.chains],codex:[L.play.codex,words.collection],guide:[L.play.guide,L.play.guideText]
    }[id];
    el("small",info,systems.title(id));
    el("h2",info,name);el("p",info,summary);
    btn(info,words.enter+systems.title(id),()=>launch(id),"enter");
    function choices(label,list,picked,change){
      el("h3",article,label);
      list.forEach((text,i)=>btn(article,text,()=>{change(i);draw()},"choice"+(picked===i?" on":"")));
    }
    if(id==="expand")choices(words.floors,s.floors.map((_,i)=>"B"+(i+1)),fi,i=>fi=i);
    if(id==="skills"){
      choices(words.equipped,s.slots.map(k=>k?host.skill(k):L.play.empty),skill,i=>skill=i);
      el("h3",article,words.library);
      el("p",article,s.skills.map(k=>host.skill(k)).join("　"));
    }
    el("h3",view,words.group);
    const row=el("div",view,null,"row");
    for(const k of cityGroups.find(list=>list.includes(id))){
      if(k===id)continue;
      const b=card(row,k,()=>{
        if(!overviewIds.includes(k)||systems.lock(k))return launch(k);
        id=k;draw(b.getBoundingClientRect());
      });
    }
    if(from&&!reduced){
      const r=paper.getBoundingClientRect();
      CardKit.present.cue(paper,"overview",{x:from.x-r.x,y:from.y-r.y,scale:from.width/r.width});
    }
  }
  draw(source);
  return {get state(){return ["浏览",null]},keydown(e){if(e.key==="Escape")townView()},consume(){},resize(){},dispose(){}};
}
