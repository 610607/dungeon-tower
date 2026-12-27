// 层主树只管理节点与草稿，焦点、换牌、归位都交给城务读牌器。
function courtSpec(ctx){
  const {G,options:{uid,fromRoster},root,section,commitAction,memory}=ctx;
  const boss=()=>G.findBoss(uid),b=boss(),t=host.text,name=id=>t("btal."+id);
  const defs=new Map([...G.bossTree(b),...G.BOSSES[b.id].spec||[]].map(n=>[n.id,n]));
  // 图集中目前只有基础强化和死神有专精图标。其余节点借用相应的技能、状态与天赋图标。
  const art={
    bloodfire:"skill.blood_rain",spark:"bolt",pyre:"fire",legacy:"bt.funeral",afterglow:"bt.rise_x",
    gale:"bt.usher",furnace:"t.rx_overburn",cofire:"bt.hellfire",ash:"dust",sear:"bt.chase",
    aegis:"shield",lastfirst:"bt.rise_x",shelter:"t.legion_hp",recite:"skill.echo",rot:"poison",
    stillbreath:"bt.knell",cycle:"bt.revive",riposte:"attack",lastword:"bt.doubt",wake:"bt.funeral",
    foreshadow:"skill.nightmare",reverse:"t.syn_when",reserve:"lock",solo:"bt.skill2",phantom:"bt.reave",
    shadow:"bt.doubt",double:"t.syn_ally",encore:"skill.echo",forgery:"t.auto_merge",focus:"bt.pow"
  };
  const scroll=memory[uid]??={};
  const nodes=new Map(),key="boss."+b.id;
  let draft,points,tools,status,tree,view,ticket,page,level,bonus;
  const item=r=>t("spec_item",{name:name(r.id),lv:r.lv});
  function read(){
    const current=boss();
    draft=G.specDraft(current);level=current.lv;bonus=G.state.bossPtBonus;
    for(const n of draft.nodes){
      const x=nodes.get(n.id)||{id:n.id,name:name(n.id),portrait:host.icon("icon.bt."+n.id)||host.icon("icon."+art[n.id])||ctx.icons[key]};
      Object.assign(x,n,{
        ink:n.cur!==n.lv?"#8cd9ff":n.lv?"#fac26c":!n.why?"#7ce0cd":"#a79aba",
        badge:(n.cur!==n.lv?n.cur+" → ":"")+n.lv+" / "+n.max
      });
      nodes.set(x.id,x);
    }
  }
  function update(){
    points.textContent=t("spec_points",draft);
    const changes=[...nodes.values()].filter(x=>x.cur!==x.lv);
    status.textContent=t(draft.dirty?"spec_edit":"spec_same")+(changes.length?"　"+changes.map(x=>x.name+" "+x.cur+"→"+x.lv).join(" · "):"");
    status.classList.toggle("dirty",draft.dirty);
    for(const [id,disabled] of Object.entries({undo:!draft.undo,clear:!draft.nodes.some(n=>n.lv),cancel:!draft.dirty&&!draft.undo,apply:!draft.dirty,swap:!draft.prev})){
      const button=tools.querySelector('[data-op="'+id+'"]');
      button.disabled=disabled;
      if(id==="undo")button.textContent=t("spec_undo")+(draft.undo?" "+draft.undo:"");
    }
    for(const edge of tree.querySelectorAll("[data-parent]")){
      const parent=nodes.get(edge.dataset.parent);
      edge.classList.toggle("lit",parent.lv>=Number(edge.dataset.lv));
    }
  }
  function refresh(){
    read();page.redraw();update();
  }
  function result(ok,id){
    refresh();
    const target=id?root.querySelector(".flying"):tools;
    if(!ok){tableRail.reject(target);return}
    CardKit.present.cue(id?target.querySelector("canvas"):points,"specialize");
  }
  function run(fn,id){
    if(!page||ticket||page.state[0]!== (id?"详情":"浏览")||id&&page.state[1]!==id)return;
    result(commitAction(()=>boss()&&fn()),id);
  }
  function resolve(yes){
    if(!ticket)return;
    const pending=ticket;ticket=null;
    view.inert=tools.inert=false;
    root.querySelector(".confirm").remove();
    if(yes)result(pending.confirm());
    else pending.cancel();
  }
  function swap(){
    if(!draft.dirty)return run(()=>G.specSwap(uid));
    if(ticket||page.state[0]!=="浏览")return;
    ticket=commitAction(()=>G.specSwap(uid),true);
    if(!ticket)return;
    tools.inert=view.inert=true;
    const box=el("footer",section,null,"confirm");
    el("span",box,t("spec_confirm"));
    btn(box,t("spec_no"),()=>resolve(false)).focus();
    btn(box,t("spec_yes"),()=>resolve(true));
  }
  function mount(mode,container,group,nav){
    tree=container;view=tree.parentNode;
    nav.querySelector("#exit").textContent=fromRoster?L.courtText.back+L.play.team:t("back");
    nav.querySelector("[data-mode]").replaceWith(el("b",null,(host.roster.name(b)||t(key))+" · "+L.play.spec));
    points=nav.querySelector("span");points.setAttribute("aria-live","polite");
    const all=[...nodes.values()],branch=id=>all.filter(n=>defs.get(n.id).branch===id);
    const base=[...branch("act"),...branch("body")].sort((a,b)=>a.req.length-b.req.length);
    const own=branch("own"),special=all.filter(n=>!base.includes(n)&&!own.includes(n));
    function row(label,list,style){
      if(!list.length)return;
      group(label,list);
      const grid=tree.lastChild;
      grid.classList.add(style);
      const anchors=[...grid.children];
      list.forEach((n,i)=>{
        const a=anchors[i];n.anchor=a;
        for(const req of n.req){
          const edge=el("i",a,null,"edge");
          edge.dataset.parent=req.id;edge.dataset.lv=req.lv;
        }
      });
    }
    row(t("spec_base"),base,"base");
    const zoom=el("div",tree.querySelector(".line"),null,"zoom");
    function scale(delta){
      const old=scroll.scale||100;
      scroll.scale=clamp(old+delta,100,150);
      CardKit.present.layout.zoom(tree,scroll.scale);
      minus.disabled=scroll.scale===100;plus.disabled=scroll.scale===150;
      view.scrollLeft=delta?Math.max(0,(view.scrollLeft+view.clientWidth/2)*scroll.scale/old-view.clientWidth/2):scroll.left||0;
    }
    const minus=btn(zoom,"−",()=>scale(-25)),plus=btn(zoom,"＋",()=>scale(25));
    minus.setAttribute("aria-label",t("spec_minus"));plus.setAttribute("aria-label",t("spec_plus"));
    scale(0);
    row(t("btal_branch.own"),own,"own");
    row(t("spec_unique"),special.filter(n=>!n.any.length),"unique");
    row(t("spec_cross"),special.filter(n=>n.any.length),"cross");
    status=el("div",section,null,"draft");
    tools=el("footer",section);
    const actions={undo:G.specUndo,clear:G.specClear,cancel:G.specCancel,swap:G.specSwap,apply:G.specApply};
    for(const [id,cmd] of Object.entries(actions)){
      const button=btn(tools,t("spec_"+id),id==="swap"?swap:()=>run(()=>cmd(uid)));
      button.dataset.op=id;
    }
    update();
  }
  function spec(n){
    const preview=n.lv?G.specSubPreview(boss(),n.id):null;
    const acts=[
      {name:t("spec_sub"),run:preview?.ok?()=>run(()=>G.specSub(uid,n.id),n.id):null},
      {name:n.why==="max"?t("rune_max"):t("spec_add",{n:n.cost}),run:n.why?null:()=>run(()=>G.specAdd(uid,n.id),n.id)}
    ];
    return {...n,preview,acts,detailBadge:t("btal_pts",{n:draft.left})};
  }
  function body(card,n,active){
    if(!n.acts.length){if(card.copy)card.copy.inert=true;return}
    const copy=card.copy??=el("div",card.node,null,"copy");
    copy.replaceChildren();copy.inert=!active;
    CardKit.present.layout.label(el("b",copy,t("spec_levels",n)),n.ink);
    el("div",copy,host.specDescription(boss(),defs.get(n.id)));
    if(n.why==="points")el("small",copy,t("spec_need",{n:n.cost}),"loss");
    if(n.preview?.ok){
      const {refund,dropped}=n.preview;
      el("small",copy,t(dropped.length?"spec_drop":"spec_refund",{n:refund,list:dropped.map(item).join("、")}),dropped.length?"loss":"");
    }
    if(n.req.length)el("small",copy,t("spec_req",{list:n.req.map(item).join("、")}),n.why==="req"?"loss":"");
    if(n.any.length)el("small",copy,t("spec_any",{list:n.any.map(name).join("、")}),n.why==="req"?"loss":"");
    if(n.picks?.length){
      el("small",copy,t("spec_pick_live"));
      for(const tag of n.picks){
        const pick=btn(copy,t("cond."+tag),()=>run(()=>G.specPick(uid,n.id,tag),n.id));
        pick.setAttribute("aria-pressed",String(tag===(n.pick||n.picks[0])));
      }
    }
    copy.scrollTop=0;
    const related=new Set([...n.any,...n.req.map(r=>r.id)]);
    const dropped=new Set(n.preview?.dropped?.map(r=>r.id));
    for(const other of nodes.values()){
      other.anchor.classList.toggle("related",related.has(other.id)||other.any.includes(n.id));
      other.anchor.classList.toggle("dropping",dropped.has(other.id));
    }
  }
  function reset(){for(const n of nodes.values())n.anchor.classList.remove("related","dropping")}
  function back(){
    if(ticket)return resolve(false);
    ctx.townView();
    if(fromRoster)court.open("team",null,{focus:key});
  }
  read();
  page=courtLedger({...ctx,memory:scroll,townView:back},{title:{spec:L.play.spec},mount,spec,body,reset});
  return {
    get state(){return ticket?["待确认","swap"]:page.state},
    keydown(e){if(!ticket)page.keydown(e);else if(e.key==="Escape")resolve(false)},
    dismiss(){if(ticket)resolve(false);else page.dismiss()},
    resize:page.resize,
    consume(){
      const current=boss();
      if(!current){ctx.townView();return}
      if(!ticket&&(current.lv!==level||G.state.bossPtBonus!==bonus))refresh();
    },
    dispose(){scroll.left=view.scrollLeft;resolve(false);page.dispose()}
  };
}
