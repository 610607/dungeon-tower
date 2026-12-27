// 只保存名册的选人和牢房的待确认指令。焦点、动效与返回由读牌器管理。
function courtRoster(ctx){
  const {G,root,commitAction,townView,memory}=ctx,t=host.text,info=host.roster;
  const title={team:L.play.team},chosen=memory.chosen??={};
  if(G.captureOpen())title.jail=L.play.jail;
  let ask=null,stamp,receipt;
  function cancel(){ask?.ticket.cancel();ask=null}
  const held=()=>G.state.jail||[];
  const signature=mode=>mode==="jail"?[...held().map(v=>v.id),G.state.missed,G.state.jailFilter].join():
    [G.state.mobs.length,G.state.bosses.length,G.state.souls,...G.state.bosses.map(b=>b.lv)].join();
  function leave(route,opt){
    townView();
    if(["spec","dress","crew"].includes(route))court.open(route,null,{...opt,fromRoster:true});
    else if(route==="rune")court.open("tal:"+opt);
    else host.open(route,opt);
  }
  function deploy(key){
    townView();switchPage(false);openFormation(floorIndex);
    if(isPlaced(key))return;
    if(!heldKeys().has(key))commitHand({entry:key,to:[]});
    const index=hand.entries.findIndex(e=>heldKeys([e]).has(key));
    const target=dock.querySelector('[data-entry="'+index+'"]');
    target?.scrollIntoView({block:"nearest",inline:"nearest"});
    target?.focus({preventScroll:true});
  }
  function unit(kind,id,copies){
    const boss=kind==="boss",key=kind+"."+id,def=(boss?G.BOSSES:G.MOBS)[id];
    const u=copies.find(o=>o.uid===chosen[key])||copies[0],cur=!boss&&G.formIdOf({id});
    const name=(u&&info.name(u))||(cur?t("form."+id+"_"+cur):t(key));
    const badge=!u?L.play.locked:boss?t("lv",{n:u.lv}):def.role?t("role."+def.role):def.from?t(key):rankName(u.rar||0);
    const ready=boss?G.awCost(u)!=null&&G.state.souls>=G.awCost(u):!cur&&def.forms?.some(f=>G.formOpen({id},f));
    const art=info.portrait(kind,u||{id});
    const portrait=u&&host.portrait(kind,u.uid)||host.icon(art)||
      (u?.visitorId&&encounters.identity(u,def.from||id,boss?"lord":"guard").portrait)||ctx.icons[key];
    return {id:key,kind,code:id,def,u,copies,name,portrait,art:key,locked:!u,ink:boss?"#ffca7b":ranks[u?.rar||0],
      badge:(ready?"◆ ":"")+badge};
  }
  function mount(mode,tree,group,nav){
    const s=G.state;
    stamp=signature(mode);
    if(mode==="team"){
      const side=nav.querySelector("span");
      side.replaceWith(btn(null,t("cx_words"),()=>leave("team",{view:"words"}),"words"));
      nav.lastChild.dataset.shortcut="words";
      if(!G.captureOpen()&&s.open.includes(DATA.balance.capture_unlock)){
        btn(tree,t("learn_capture"),()=>leave("rune","capture")).dataset.shortcut="capture";
      }
      for(const kind of ["boss","mob"]){
        const boss=kind==="boss",by=new Map();
        for(const o of boss?s.bosses:s.mobs){
          if(!by.has(o.id))by.set(o.id,[]);
          by.get(o.id).push(o);
        }
        const ids=boss?[...by.keys()]:Object.keys(G.MOBS).filter(k=>!G.MOBS[k].from||by.has(k));
        const score=o=>boss?o.lv:o.rar||0;
        group(t("tab_"+kind),ids.map(id=>unit(kind,id,(by.get(id)||[]).sort((a,b)=>score(b)-score(a)))),
          boss?t("souls_pool",{n:s.souls||0}):by.size+" / "+ids.length);
      }
      if(G.captureOpen()){
        const line=tree.querySelector(".line");
        if(line)btn(line,t("crew_title"),()=>leave("crew"),"showcase").dataset.shortcut="crew";
      }
      return;
    }
    const list=held();
    nav.querySelector("span").textContent=list.length+" / "+G.jailCap();
    const bar=el("label",tree,t("v_filter"),"policy"),pick=el("select",bar);
    for(const i of [0,7,6,1,2,3,4,5]){
      const name=i===0?t("v_all"):i===7?t("v_reserve"):i===6?t("v_only"):t("v_min",{r:rankName(i)});
      pick.add(new Option(name,i,false,i===(s.jailFilter||0)));
    }
    pick.onchange=()=>{
      if(!commitAction(()=>G.jailFilter(+pick.value)))pick.value=G.state.jailFilter||0;
      stamp=signature(mode);pick.blur();
    };
    if(receipt){
      const line=el("div",tree,receipt.text,"receipt");
      if(receipt.key)btn(line,t("v_deploy"),()=>deploy(receipt.key)).dataset.shortcut="deploy";
    }
    if(s.missed)el("small",bar,t("v_miss",{n:s.missed}));
    group(t("jail_h",{n:list.length,m:G.jailCap()}),list.map(v=>{
      const look=encounters.identity(v,v.kind,"captive");
      return {id:"guest-"+v.id,v,ransom:G.ransomOf(v.id),name:look.name,portrait:look.portrait,art:v.kind,ink:ranks[v.rar||0],
        badge:txt.kinds[v.kind]+(v.leader?" · "+L.encounter.captain:"")};
    }),L.play.magic+" "+host.fmt(s.magic));
    if(!list.length)el("p",tree,t("jail_empty"),"hint");
    el("p",tree,t("jail_tip"),"hint");
  }
  function spec(x,reader,close){
    const o={...x,acts:[],rows:[]},s=G.state;
    const row=(head,text,run)=>o.rows.push({head,text,run});
    const action=(name,run)=>o.acts.push({name,run});
    function submit(run,op){
      let result;
      const apply=()=>result=run();
      if(!op)return finish(commitAction(apply));
      const ticket=commitAction(apply,true);
      if(!ticket)return;
      ask={ticket,op,confirm:()=>finish(ticket.confirm())};
      reader.redraw();
      function finish(ok){
        ask=null;
        if(!ok){reader.redraw();tableRail.reject(root.querySelector(".flying"));return}
        success(result);
      }
    }
    function success(result){
      if(x.v){
        const name=x.name;
        if(result.kind==="mob"||result.kind==="boss"){
          const key=result.kind+":"+result.uid;
          project(true);
          const added=commitHand({entry:key,to:[]});
          host.save();
          receipt={text:t("recruit_"+result.kind+"_t",{name}),key:added&&key};
        }else receipt={text:result.kind==="soul"?t("recruit_soul_t",{name}):t("ransom_t",{g:host.fmt(x.ransom)})};
      }
      reader.finish();
    }
    if(x.v){
      const v=x.v,id=v.id,cost=G.recruitCost(id),stats=G.recruitStats(id),gold=G.ransomOf(id);
      const hero=v.leader&&G.recruitOpen()&&G.heroOf(v.kind),dup=hero&&s.bosses.some(b=>b.id===hero.id);
      const short=cost!=null&&s.magic<cost;
      function choose(op){
        // 提交前按原编号重查。金钱、收编资格和重复层主均以此时的局面为准。
        submit(()=>{
          const current=held().find(a=>a.id===id&&a.visitorId===v.visitorId);
          if(!current)return false;
          if(op==="release")return G.ransomOf(id)===gold&&G.release(id);
          if(G.recruitCost(id)!==cost||!G.recruitOpen())return false;
          if(op==="recruit")return G.recruit(id);
          return current.leader&&G.heroOf(current.kind)?.id===hero.id&&
            G.state.bosses.some(b=>b.id===hero.id)===dup&&G.convertLeader(id);
        },op==="recruit"?null:op);
      }
      if(ask){
        const release=ask.op==="release";
        row(x.name,release?t("jail_release",{g:host.fmt(gold)}):t(dup?"jail_leader_dup":"jail_leader"));
        action(t("dress_cancel"),()=>{cancel();reader.redraw()});
        action(release?t("v_sure"):t("v_confirm",{n:host.fmt(cost)}),ask.confirm);
      }else{
        if(cost!=null)action(!G.recruitOpen()?t("learn_recruit"):t("jail_recruit",{c:host.fmt(cost)}),
          !G.recruitOpen()?()=>leave("rune","recruit"):short?null:()=>choose("recruit"));
        action(t("jail_release",{g:host.fmt(gold)}),()=>choose("release"));
        if(hero)row(t(dup?"v_stone":"v_convert"),t(dup?"jail_leader_dup":"jail_leader"),short?null:()=>choose("convert"));
        if(short&&G.recruitOpen())row("",t("pc_short",{n:host.fmt(cost-s.magic)}));
      }
      row(rankName(v.rar||0),stats?[t("hp")+" "+host.fmt(stats.hp),t("pc_atk")+" "+host.fmt(stats.atk),t("pc_sec",{s:host.seconds(stats.aspd)})].join("  "):t("jail_ransom_only"));
      if(v.persona)row(t("persona."+v.persona),t("pc_rest"));
      row(t("pc_skill"),info.ability(G.KINDS[v.kind],stats?.atk||0,v.rar,true));
      for(const line of v.lines||[])row("",info.line({...v,atk:stats?.atk},line));
      if(v.legacy)row("",t("v_legacy"));
    }else{
      const {u,kind,code:id,def:d}=x,boss=kind==="boss";
      const source=d.from?t("team_where_jail"):t(boss?"team_where_boss":"team_where",{r:info.where(kind,id).join("、")||"—"});
      if(boss){
        const cost=G.awCost(u),next=d.aw?.[u.aw||0],pow=G.bossMax(u).pow;
        row(t("aw_n",{n:G.awTier(u)}),t("boss_xp",{n:u.xp||0,need:G.bossXpNeed(u)}));
        row(t("team_base"),info.say(d.say,pow));
        for(const [i,a] of (d.aw||[]).entries())row((i<G.awTier(u)?"★ ":"☆ ")+t("aw_lv",{n:a.lv}),info.say(a.say,pow)||(a.pow_x?t("btal.pow")+" ×"+a.pow_x:""));
        if(cost!=null)action(t("awaken_btn",{n:s.souls||0,c:cost}),s.souls>=cost?()=>submit(()=>G.awaken(u.uid)):null);
        else if(next&&G.featOpen("awaken"))row("",t("awaken_at",{n:next.lv}));
        action(t("team_tree"),()=>leave("spec",{uid:u.uid}));
        row("",t("soul_tip"));
      }else if(d.from){
        const k=G.KINDS[d.from];
        const place=G.placeOf(kind,u.uid),floor=s.floors[place?.fi??floorIndex];
        if(place)row(t("crew_active",{n:floor.depth}),"");
        else{
          action(t("v_deploy"),()=>deploy("mob:"+u.uid));
          const cost=G.mobSlotCost(floor);
          if(!floor.mobs.includes(null)&&cost!=null)row(t("slot_buy")+" · "+host.fmt(cost),"",()=>{
            townView();systems.open("expand",null,{fi:floorIndex});
          });
        }
        row(t("form_base"),info.ability(k));
        (k.innate||[]).forEach((a,i)=>{if(a.length)row(rankName(i+1),info.act(a,0,k.elem))});
      }else{
        const cur=G.formIdOf({id});
        for(const f of [{id:null},...d.forms||[]]){
          const n=f.need,on=(cur||null)===f.id,open=!n||G.formOpen({id},f);
          const progress=n?t("rec."+n.key.replace(":","_"))+" "+Math.min(n.n,G.recOf({id},n))+"/"+n.n:"";
          const name=f.id?t("form."+id+"_"+f.id):t("form_base");
          row(name+" · "+(on?t("form_on"):open?t("form_use"):progress),info.say(f.say||d.say),
            !on&&open?()=>submit(()=>G.setForm(id,f.id)):null);
          if(!open&&!o.preview){
            o.preview=host.icon("mob."+id+"."+f.id);
            o.rows.at(-1).picture=o.preview;
          }
        }
        (d.innate||[]).forEach((a,i)=>row(rankName(i+1),info.say(a)));
        if(d.forms?.length)row("",t("team_rec_tip"));
      }
      row(t("team_how"),source);
      if(u&&host.canDress(kind,u.uid)){
        const dress=()=>leave("dress",{kind,uid:u.uid});
        if(o.acts.length===2)o.dress=dress;
        else action(t("dress_open"),dress);
      }
      if(!o.acts.length)action(L.courtText.collapse,close);
    }
    return o;
  }
  function body(card,o,active,reader){
    if(!o.rows){if(card.copy)card.copy.inert=true;return}
    const box=card.copy??=el("div",card.node,null,"copy");
    box.inert=!active;box.replaceChildren();CardKit.present.layout.ink(box,o.ink);
    if(o.copies?.length>1){
      const pick=el("select",box);
      pick.setAttribute("aria-label",t("tab_"+o.kind));
      o.copies.forEach((u,i)=>{
        const fi=G.placeOf(o.kind,u.uid)?.fi;
        pick.add(new Option((info.name(u)||t("dress_unit",{n:i+1}))+" · "+(o.kind==="boss"?t("lv",{n:u.lv}):rankName(u.rar||0))+(fi!=null?" · B"+(fi+1):""),u.uid,false,o.u.uid===u.uid));
      });
      pick.onchange=()=>{
        if(reader.current!==o.id)return;
        chosen[o.id]=+pick.value;
        card.x=unit(o.kind,o.code,o.copies);reader.redraw();
      };
    }
    if(o.dress)btn(box,t("dress_open"),o.dress);
    for(const {head,text,run,picture} of o.rows){
      const line=el("div",box);
      if(picture){picture.title=t("team_next");line.append(picture)}
      if(run)btn(line,head,run);
      else if(head)el("b",line,head+"  ");
      if(text)line.append(text);
    }
    box.scrollTop=0;
    box.onscroll=()=>box.classList.toggle("more",box.scrollTop+box.clientHeight<box.scrollHeight-1);
    box.onscroll();
  }
  return courtLedger(ctx,{mount,title,body,spec,
    reset(card){cancel();if(card?.copy)card.copy.inert=true},
    armed:()=>!!ask,changed:mode=>signature(mode)!==stamp&&!root.activeElement?.matches("select")});
}
