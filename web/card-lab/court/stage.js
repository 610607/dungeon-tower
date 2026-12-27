// 演武与试衣只替换牌上的角色图层。动作时钟不推进战斗，也不生成装备实体。
function courtStage(ctx){
  const {G,root,section,options:{kind,uid,fromRoster},townView,commitAction}=ctx;
  const t=host.text,crew=ctx.entry==="crew",model=crew?null:host.wardrobeModel(kind,uid);
  const cast=crew?host.cast():null;
  const title=crew?{crew:t("crew_title")}:Object.fromEntries(model.categories.map(c=>[c,t("dress_"+c)]));
  const spans={idle:1060,walk:690,attack:1050,hurt:980,down:1220,cheer:1060};
  const still={idle:0,walk:200,attack:310,hurt:100,down:420,cheer:330};
  const colors=["#ffbc75","#7cdcbc","#8bc5ff","#c7a0ff","#ff9991","#ead793"];
  const blank=el("canvas"),actors=new Map();
  let page,view,category,timer,disposed=false,solo=null,ensemble={clip:"idle",start:performance.now()};
  function paint(card,action,now){
    const clip=action?.clip||"idle";
    const time=reduced?still[clip]:action?(now-action.start)%spans[clip]:0;
    const swatch=!crew&&!card.full;
    const look=swatch&&category==="outfit"?{...card.x.look,gear:"none",cape:"none"}:card.x.look;
    host.previewActor(card.actor,look,clip,time,swatch&&(category==="hair"||category==="hat"));
  }
  function frame(){
    CardKit.present.cancel(timer);
    if(disposed)return;
    const now=performance.now();
    if(solo)paint(actors.get(solo.id),solo,now);
    else if(crew)for(const card of actors.values())paint(card,ensemble,now);
    if(!reduced&&(crew||solo)){
      const sample=t=>{
        if(disposed)return;
        if(t-now>=60)frame();else timer=CardKit.present.next(sample);
      };
      timer=CardKit.present.next(sample);
    }
  }
  function choose(clip,id){
    if(id)solo={clip,id,start:performance.now()};
    else ensemble={clip,start:performance.now()};
    const bar=id?actors.get(id).copy:section;
    for(const b of bar.querySelectorAll("[data-pose]"))b.setAttribute("aria-pressed",String(b.dataset.pose===clip));
    frame();
  }
  function poses(parent,id){
    const bar=el("div",parent,null,"poses");
    for(const clip of Object.keys(spans)){
      const button=btn(bar,t("crew_"+clip),()=>choose(clip,id));
      button.dataset.pose=clip;
      button.setAttribute("aria-pressed",String(clip===(solo||ensemble).clip));
    }
  }
  function leave(){
    townView();
    if(fromRoster)court.open("team",null,{focus:crew?null:kind+"."+model.id});
  }
  function wear(look){
    if(disposed||!["浏览","详情"].includes(page.state[0]))return;
    const ok=commitAction(()=>{
      const unit=kind==="boss"?G.findBoss(uid):G.findMob(uid);
      if(!unit||unit.id!==model.id||host.wardrobeModel(kind,uid)?.key!==model.key)return false;
      const saved={...unit.costumes};
      if(model.categories.every(c=>look[c]===model.base[c]))delete saved[model.key];
      else saved[model.key]=Object.fromEntries(model.categories.map(c=>[c,look[c]]));
      return G.setCostumes(kind,uid,Object.keys(saved).length?saved:null);
    });
    if(ok)leave();
    else tableRail.reject(root.querySelector(".flying")||section.querySelector("footer"));
  }
  function option(value){
    const look={...model.draft,[category]:category==="outfit"&&value==="own"?model.base.outfit:value};
    const selected=model.draft[category]===value||
      category==="outfit"&&value==="own"&&model.draft.outfit===model.ownId;
    return {id:category+"-"+value,value,look,name:model.label(category,value),portrait:blank,
      ink:selected?"#ffcb79":"#abacca",badge:selected?"◆ "+t("dress_current"):title[category]};
  }
  function fitting(nav,tree,group){
    const {draft,categories,looks,label,base}=model;
    const tabs=el("div",null,null,"tabs");
    tabs.append(...nav.querySelectorAll("[data-mode]"));
    nav.after(tabs);
    nav.querySelector("span").remove();
    el("b",nav,t("dress_title"));
    el("span",nav,model.title);
    const header=el("div",null,null,"wearing");
    const head=el("canvas",header);head.width=head.height=48;
    host.previewActor(head,draft,"idle",0,true);
    el("span",header,categories.map(c=>label(c,draft[c])).join(" · ")).setAttribute("aria-live","polite");
    tabs.after(header);
    group(title[category],looks[category].map(option),t("dress_look"));
    const tools=el("footer",section);
    btn(tools,t("dress_reset"),()=>{
      if(page.state[0]!=="浏览")return;
      Object.assign(draft,base);page.remount();
    }).dataset.restore="";
    btn(tools,t("dress_cancel"),leave);
    btn(tools,t("dress_apply"),()=>wear(draft)).dataset.wear="";
  }
  function mount(mode,tree,group,nav){
    category=mode;view=tree.parentNode;actors.clear();
    nav.querySelector("#exit").textContent=fromRoster?L.courtText.back+L.play.team:t("back");
    if(crew){
      nav.querySelector("[data-mode]").replaceWith(el("b",null,t("crew_title")));
      nav.querySelector("span").textContent="";
      poses(section);
      view.before(section.lastChild);
      const people=cast.map((actor,i)=>({id:"actor-"+i,look:actor.look,name:actor.name,
        badge:actor.job,info:actor,ink:colors[i%colors.length],portrait:blank}));
      for(let i=0;i<people.length;i+=6){
        group(t("crew_title"),people.slice(i,i+6),(i+1)+" – "+Math.min(i+6,people.length));
      }
      el("p",tree,t("crew_note"),"hint");
    }else fitting(nav,tree,group);
    frame();
  }
  function spec(x,reader,close){
    if(crew)return {...x,acts:[
      {name:t("dress_motion"),run:()=>choose(solo.clip==="idle"?"attack":solo.clip,x.id)},
      {name:L.courtText.collapse,run:close}
    ]};
    return {...x,acts:[
      {name:t("dress_try"),run:()=>{model.draft[category]=x.look[category];reader.finish()}},
      {name:t("dress_apply"),run:()=>wear(x.look)}
    ]};
  }
  function body(card,o,active){
    if(!card.actor){
      const a=card.actor=el("canvas",card.face,null,"actor");
      a.width=48;a.height=54;
      actors.set(o.id,card);paint(card,crew?ensemble:null,performance.now());
    }
    if(!o.acts.length){if(card.copy)card.copy.inert=true;return}
    const copy=card.copy??=el("div",card.node,null,"copy");
    copy.inert=!active;copy.replaceChildren();
    if(!solo){
      const clip=crew?ensemble.clip:category==="gear"?"attack":"idle";
      solo={id:o.id,clip,start:performance.now()};
      frame();
    }
    if(crew){
      el("div",copy,o.info.hair+" · "+o.info.dress);
      el("small",copy,t("crew_note"));
    }else{
      el("div",copy,model.title+" · "+title[category]);
      el("small",copy,model.categories.map(c=>model.label(c,o.look[c])).join(" · "));
    }
    poses(copy,o.id);
  }
  function pose(card,f){
    if(!crew&&card.full!==(f>=.55)){
      card.full=f>=.55;
      paint(card,card.full?solo:null,performance.now());
    }
    CardKit.present.layout.actor(card.actor,f);
  }
  function reset(card){
    if(card?.copy)card.copy.inert=true;
    if(!solo)return;
    solo=null;
    if(card&&!crew&&!card.full)paint(card,null,0);
    frame();
  }
  page=courtLedger({...ctx,entry:crew?"crew":"outfit",memory:{},townView:leave},{title,mount,spec,body,pose,reset});
  return {...page,get state(){return page.state},dispose(){
    disposed=true;CardKit.present.cancel(timer);page.dispose();actors.clear();
  }};
}
