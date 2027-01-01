// Data only. Each projection issues a fresh set of capabilities. A stale click
// cannot be replayed against a different prisoner, floor or draft.
function nativeCity(g,data,l,names,portraits,items,people,icons,dolls,courtArt=[]) {
  const p=l.warehouseLab.play,c=l.warehouseLab.courtText,u=l.ui,d=l.warehouseLab.decks;
  const art={tree:22,hunt:21,report:38,region:43,goal:62,expand:128,skills:8,team:33,jail:12,chain:28,codex:5,guide:53,set:57};
  const titles={...p,form:p.path,tree:c.tree,crew:u.crew_title,dress:u.dress_title};
  const format=(str,args={})=>(str||"").replace(/\{(\w+)\}/g,(_,k)=>args[k]??"—");
  const itemArt=id=>items.indexOf(data.items.find(x=>x.id===id)?.borrow||id);
  const actions=new Map();
  let seq=0,talents;
  function page(route,fi,draft={}){
    actions.clear();
    const s=g.state,f=s.floors[fi], [root,key]=route.split("/"),cards=[];
    const act=(label,run,confirm=false)=>{
      const token=++seq;
      actions.set(token,run);
      return {label,token,confirm};
    };
    const jump=(label,to)=>({label,to});
    function add(id,name,icon,badge="",desc="",buttons=[],extra={}){
      cards.push({id:String(id),name,kind:"city",art:icon??5,badge:String(badge),desc,buttons,rarity:2,...extra});
    }
    function unit(o,buttons=[],desc="",id=o.id){
      const item=itemArt(o.id)>=0;
      add(id,names[o.id]||o.id,item?itemArt(o.id):portraits[o.id],o.lv??o.ilvl??"",desc,buttons,
        {look:item?undefined:dolls.equipped(g,o,u),sheet:item?"treasury":"portraits",rarity:o.rar??1});
    }
    if(root==="tree"){
      const fmt=n=>n>=1e9?+(n/1e9).toFixed(3)+"B":n>=1e6?+(n/1e6).toFixed(2)+"M":n.toLocaleString("en-US");
      if(!talents){
        const roman=["","I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"];
        talents=Object.fromEntries(data.runes.map(r=>{
          const stat=g.statOf(r.id),n=r.stat?+r.id.slice(stat.length+1):0,name=l.rune[stat];
          const label=n?format(u.rune_seg,{name,n:roman[n]||n}):name;
          return [r.id,{stat,label,icon:courtArt.indexOf("icon.t."+stat)}];
        }));
      }
      const sums=new Map();
      for(const r of data.runes){
        const {id,branch,max,req={}}=r,{stat,label,icon}=talents[id],lv=g.nodeLv(id);
        if(!sums.has(stat))sums.set(stat,g.statSum(stat));
        const value=sums.get(stat);
        const need=Object.keys(req).filter(k=>g.nodeLv(k)<req[k]),ok=g.canBuyRune(id),cost=g.runeCost(id);
        const note=ok?(lv?c.upgrade:c.learn):lv>=max?c.max:!g.runeOpen(id)?format(u.rune_open_need,{name:l.region[r.open]}):
          need.length?c.need+need.map(k=>talents[k].label+" "+req[k]+c.level).join("、"):c.short+fmt(cost-s.magic)+c.goldUnit;
        const desc=format(l.rune_desc[stat],{p:Math.round((r.step||0)*100),n:r.step||1,k:+(1+value).toFixed(2),s:Math.round(value*100)});
        add(id,label,icon,lv+" / "+max,desc,[{label:note,disabled:!ok}],
          {kind:"tree",branch,lv,req,sheet:"court",cost:ok?fmt(cost):"",edge:need.length?"#9088a1":lv?"#fac26c":ok?"#7ce0cd":"#afabce"});
      }
      return {cards,title:c.tree,money:fmt(s.magic)};
    }
    if(root==="court")for(const [id,a] of Object.entries(art))add(id,id==="tree"?p.rune:titles[id],a,"","",[],{kind:"link",rarity:4});
    if(root==="goal")for(const [i,r] of g.goals(key==null?fi:Number(key),key!=null).entries()){
      const text=format(u[r.key],{...r.args,s:Math.ceil(r.args?.rev||0)});
      if(key==null){add("goal"+i,p.goal,62,"B"+(fi+1),text);continue}
      const boss=g.findBoss(s.floors[Number(key)].boss)?.id;
      const title=names[boss]||c.boss, a=r.args, points=r.key==="lm_pt";
      const badge=points?a.n+c.points:r.key==="goal_aw"?r.v+" / "+r.max:c.revive+(+a.rev?.toFixed(1)||0)+c.seconds;
      const lines=["B"+(Number(key)+1)+" · "+title];
      if(points)lines.push(c.still+a.n+c.pointsFree,c.allocate);
      else if(r.key==="goal_aw")lines.push(c.awaken+r.max);
      else lines.push(r.key==="dk_sum_boss_dead"?c.fallen:text);
      add("goal"+i,title,courtArt.indexOf("boss."+boss),badge,text,[{label:c.toReport,close:true}],
        {sheet:"court",kind:"floorGoal",edge:"#89d5ff",front:{badge,lines}});
    }
    if(root==="hunt"){
      const contract=s.contract,leader=contract?.crew[0].kind;
      const order=(label,op,n=1)=>({...act(label,()=>g.contract(op,n),op==="abandon"),op,n});
      const face=(id,at,edge,lines)=>({sheet:"court",art:courtArt.indexOf(id),edge,at,lines});
      const where=l.region[s.region]+" · "+(g.heatOf(s.region)+1)+"★";
      const same=contract&&contract.region===s.region&&contract.tier===(s.tier||0)&&contract.heat===g.heatOf(s.region);
      const disabled=label=>({label,disabled:true});
      const targets=["knight","priest","mage"],rewards=["tower_shield","censer","prism"];
      for(const [i,id] of targets.entries()){
        const reward=rewards[i],buttons=[];
        const lines=[where,c.companions,c.reward+names[reward]+c.withChest];
        let badge=c.chief;
        if(!contract){
          if(!g.captureOpen())buttons.push(disabled(c.capture));
          else if(!s.mapOpen||!s.maps)buttons.push(disabled(s.mapOpen?c.noToken:c.recruit));
          else for(const n of [1,3,5])buttons.push(s.maps>=n&&!s.raid&&!s.presetWait?order(n+c.rounds,id,n):disabled(n+c.rounds));
        }else if(leader===id){
          badge=contract.active?(contract.running?c.challenging:c.queued):(contract.attempted?c.escaped:c.paused);
          if(contract.active){
            if(!contract.running)buttons.push(order(contract.attempted?c.pause:c.refund,"cancel"));
            else if(contract.left>1)buttons.push(order(c.stop,"stop"));
            else buttons.push(disabled(c.challenging));
          }else{
            lines.push(same?(contract.attempted?c.freeRetry:c.refunded):c.restore);
            const label=contract.attempted?c.retry:c.challenge;
            buttons.push(same&&(contract.attempted||s.maps>0)?order(label,"retry"):disabled(label),
              order(c.abandon,"abandon"));
          }
        }else buttons.push({label:c.view+l.kind[leader]+c.hunt,focus:leader});
        if(leader!==id)lines.push(c.selectRounds);
        add(id,l.kind[id],people.indexOf(id),badge,
          "",
          buttons,{...face(id,i*12,leader===id?"#ffbd6a":["#89b8ee","#f1c87e","#ba9bff"][i],lines),kind:"visitor",rarity:leader===id?4:i+1});
        add("loot:item:"+reward,names[reward],itemArt(reward),c.bountyGear,
          "",[{label:c.view+l.kind[id],focus:id}],face(reward,i*12+6,"#c6a0fa",
            [c.from+l.kind[id]+c.exclusive,[c.cover,c.heal,c.cast][i],[c.wound,c.poison,c.frost][i]]));
      }
      for(const [i,id] of ["hunter","novice"].entries()){
        const member=contract?.crew.find(v=>v.kind===id);
        const fmt=n=>Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1}).format(n);
        const lines=member?[l.kind[leader]+c.follower,c.hp+fmt(member.hp)+c.atk+fmt(member.atk),c.depends]:[c.ended];
        add(id,l.kind[id],people.indexOf(id),c.companion,"",[{label:c.collapse,close:true}],{kind:"visitor",...face(id,36+6*i,"#99b7c7",lines)});
      }
      return {title:c.hunt,cards,capacity:g.jailCap()};
    }
    if(root==="report"){
      const groups=[],colors=["#f6bd73","#89d5ff","#b39bfb","#8ddcb2"];
      const compact=n=>Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1}).format(Math.round(n));
      const pc=x=>x==null?c.settling:+(100*x).toFixed(1)+"%";
      const endNames={dead:c.dead,dual:c.duel,fled:c.flee,escaped:c.exit,pass:c.descend,captured:c.captured};
      for(const [i,floor] of s.floors.entries()){
        const {now,prev}=g.floorReport(i),boss=g.findBoss(floor.boss)?.id,goals=g.goals(i,true);
        const count=now?.n||prev?.n?4:1;
        groups.push({title:"B"+(i+1)+" · "+(names[boss]||c.vacant),count,
          tip:now?.n?c.recent+now.n+c.people+(prev?.n?c.reversible:""):prev?.n?c.emptyFlip:""});
        for(let j=0;j<count;j++){
          const id=["summary","gold","rx","tag"][j]+i;
          const key=["boss."+boss,"item.chest","icon.t.rx_echo","icon.t.syn_when"][j];
          const buttons=[];
          if(prev?.n)buttons.push({label:c.previous,back:c.now,flip:true});
          if(goals.length)buttons.push({label:c.floorGoals,goal:i});
          if(!buttons.length)buttons.push({label:c.collapse,close:true});
          const face=(v,o,back)=>{
            const head="B"+(i+1)+" · "+(back?c.before:c.current);
            if(!v?.n)return {badge:c.none,lines:[head,c.awaitVisitors]};
            const badge=[c.retained+pc(v.stay),compact(v.gain),v.rx.length?l.reaction[v.rx[0].id]+" ×"+v.rx[0].n:c.inactive,c.enterExit][j];
            if(j)return {badge,lines:[],head,data:v};
            const lines=[head+"　"+v.n+c.visitors,c.retained+v.held+" / "+(v.n-v.here)+"　"+pc(v.stay),c.staying+v.here+c.people];
            if(o?.stay!=null&&v.stay!=null)lines[2]+="　"+(back?c.current:c.before)+" "+pc(o.stay);
            const ends=Object.entries(v.ends).filter(([,n])=>n).map(([k,n])=>endNames[k]+" "+n);
            for(let k=0;k<ends.length;k+=3)lines.push(ends.slice(k,k+3).join("　"));
            return {badge,lines};
          };
          const front=face(now,prev,false);
          add(id,[names[boss]||c.guard,c.bounty,c.reaction,c.status][j],courtArt.indexOf(key),front.badge,"",buttons,
            {kind:"report",sheet:"court",edge:colors[j],column:j,floor:i,front,back:face(prev,now,true)});
        }
      }
      return {title:c.report,cards,groups,reactions:l.reaction,status:l.cond};
    }
    if(root==="region"){
      for(const r of data.regions){
        const here=r.id===s.region;
        add("map:"+r.id,l.region[r.id],43,here?p.current:g.regionInfo(r.id).open?p.go:p.locked,c.leaveVisitors,
          here?[]:[act(p.go,()=>g.setRegion(r.id),true)]);
        if(!here)continue;
        for(const camp of r.camps||[])add("camp:"+camp.id,l.camp[camp.id],33,(1+(camp.open||0))+"★",l.region[r.id],[act(c.camp,()=>g.setCamp(camp.id))]);
      }
      const h=g.heatOf(s.region),max=g.heatMaxOf(s.region);
      add("heat",p.heat,21,(h+1)+"★",c.localStars,[act("−",()=>g.setHeat(h-1)),act("+",()=>g.setHeat(h+1))].filter((_,i)=>i?h<max:h>0));
      for(const [i,t] of l.tier_name.entries())add("tier"+i,t,22,p.heat,c.tierProgress,[act(c.switchTier,()=>g.setTier(i),true)]);
      add("raid",p.raid,15,l.region[s.region],c.unlockNext,[act(p.raid,()=>g.startRaid(),true)]);
      const info=g.huntInfo(s.region);
      for(const ref of info.options){
        const id=ref.split(":")[1],on=info.key===ref;
        unit({id,lv:on?c.tracking:p.track},[act(on?p.untrack:p.track,()=>g.setHunt(s.region,on?"":ref))],c.oneDrop,ref);
      }
    }
    if(root==="expand"){
      for(const [id,name,cost,run] of [["dig",p.dig,g.digCost(),()=>g.dig()],["mob",c.mobPlaces,g.mobSlotCost(f),()=>g.buySlot(fi,"mob")],["item",c.itemPlaces,g.itemSlotCost(f),()=>g.buySlot(fi,"item")]])
        add(id,name,art.expand,cost??p.cap,"B"+(fi+1)+" · "+p.magic+" "+Math.floor(s.magic),cost==null?[]:[act(name,run)]);
    }
    if(root==="skills"){
      add("buySlot",c.slot,8,s.slots.length,c.library,[act(p.expand,()=>g.buySkillSlot())]);
      for(const id of s.skills)add("skill:"+id,l.skill[id],8,s.slots.includes(id)?c.equipped:c.library,
        s.slots.map((x,i)=>(i+1)+" · "+(l.skill[x]||p.empty)).join("  "),s.slots.map((_,i)=>act(c.slot+(i+1),()=>g.setSkill(i,id))));
    }
    if(root==="crew")for(const actor of dolls.crew)
      add("actor:"+actor.id,actor.name,0,actor.job,u.crew_note,[],{look:actor.look});
    if(root==="dress"){
      const o=g.findBoss(+key)||g.findMob(+key);
      const model=o&&dolls.wardrobe(g,o,draft,u);
      if(model){
        const {choices,look,apply}=model;
        add("fitting",names[o.id],0,u.dress_current,u.dress_look,
          [act(u.dress_apply,()=>apply(false)),act(u.dress_reset,()=>apply(true),true)],{look,rarity:4});
        for(const [category,options] of Object.entries(choices))for(const [value,label] of options)
          add(category+":"+value,label,0,u["dress_"+category],u.dress_look,
            [{label:u.dress_try,category,value}],{look:{...look,[category]:value},rarity:look[category]===value?4:1});
      }
    }
    if(root==="team"){
      add("crew",u.crew_title,21,"","",[],{kind:"link"});
      for(const o of [...s.bosses,...s.mobs]){
        const boss=s.bosses.includes(o),cost=boss?g.awCost(o):null,buttons=[];
        if(boss)buttons.push(jump(p.spec,"spec/"+o.uid));
        if(cost!=null)buttons.push(act(p.awaken+" "+cost,()=>g.awaken(o.uid),true));
        if(!boss&&g.MOBS[o.id].forms?.length)buttons.push(jump(p.path,"form/"+o.uid));
        if(dolls.base(g,o))buttons.push(jump(p.dress,"dress/"+o.uid));
        unit(o,buttons,p.souls+" "+s.souls+" · #"+o.uid,"unit:"+o.uid);
      }
    }
    if(root==="form"){
      const o=s.mobs.find(o=>o.uid===+key);
      if(o)for(const form of [{id:null},...g.MOBS[o.id].forms]){
        const id=form.id;
        unit({...o,lv:id?l.form[o.id+"_"+id]:u.form_base},[act(p.choose,()=>g.setForm(o.id,form.id))],names[o.id],"form:"+id);
      }
    }
    if(root==="jail"&&!g.captureOpen())add("learnCapture",p.jail,12,p.locked,u.learn_capture,[jump(u.learn_capture,"tree")]);
    if(root==="jail"&&g.captureOpen())for(const v of s.jail||[]){
      const id=v.id,buttons=[act(format(u.jail_release,{g:g.ransomOf(id)}),()=>g.release(id),true),
        g.recruitOpen()?act(format(u.jail_recruit,{c:g.recruitCost(id)}),()=>g.recruit(id),true):jump(u.learn_recruit,"tree")];
      if(v.leader&&g.recruitOpen()&&g.heroOf(v.kind))buttons.push(act(u.v_convert,()=>g.convertLeader(id),true));
      add("jail:"+id,l.kind[v.kind],Math.max(0,people.indexOf(v.kind)),v.ilvl,l.region[v.region]+" · "+l.rar[v.rar],buttons,{kind:"visitor",rarity:v.rar});
    }
    if(root==="spec"){
      const uid=+key,b=g.findBoss(uid),draft=g.specDraft(b);
      if(draft){
        const buttons=draft.dirty?[act(u.spec_apply,()=>g.specApply(uid),true),act(u.spec_cancel,()=>g.specCancel(uid))]:[];
        if(draft.undo)buttons.push(act(u.spec_undo,()=>g.specUndo(uid)));
        if(draft.prev&&!draft.dirty)buttons.push(act(u.spec_swap,()=>g.specSwap(uid),true));
        buttons.push(act(u.spec_clear,()=>g.specClear(uid),true));
        unit({...b,lv:draft.left+" / "+draft.total},buttons,p.spec,"spec:"+uid);
        for(const n of draft.nodes){
          const def=data.boss_tree.find(t=>t.id===n.id)||data.boss_own[n.id],step=def?.step||0;
          const acts=[act(format(u.spec_add,{n:n.cost}),()=>g.specAdd(uid,n.id)),act(u.spec_sub,()=>g.specSub(uid,n.id))];
          for(const tag of n.picks||[])acts.push(act(l.cond[tag]||tag,()=>g.specPick(uid,n.id,tag)));
          add("node:"+n.id,l.btal[n.id]||n.id,icons[n.id],n.lv+" / "+n.max,format(l.btal_desc[n.id],{n:step,p:Math.round(step*100)}),acts,
            {rarity:n.lv?4:0,req:Object.fromEntries(n.req.map(r=>["node:"+r.id,r.lv])),depth:1+n.req.reduce((max,r)=>Math.max(max,cards.find(x=>x.id==="node:"+r.id)?.depth||0),0)});
        }
      }
    }
    if(root==="guide")add("intro",p.guide,53,p.town,p.guideText);
    if(root==="codex")for(const o of [...data.bosses,...data.mobs,...data.items])unit(o,[],l.mob_skill[o.id]||l.boss_skill[o.id]||names[o.id]);
    if(root==="chain")for(const [id,label] of Object.entries(l.reaction))add("rx:"+id,label,28,p.chain,l.reaction_desc[id]||c.chains);
    if(root==="set")for(const id of ["auto_open","auto_scrap",...g.AUTO_FEATS]){
      const open=id==="auto_open",scrap=id==="auto_scrap",on=open?s.autoOpenOn:scrap?s.autoScrapOn:g.autoOn(id);
      add(id,l.rune[id],icons[id],on?d.on:d.off,l.rune_desc[id],[act(on?d.stop:d.start,()=>open?g.setAutoOpen(!on):scrap?g.setAutoScrap(!on):g.setAutoFeat(id,!on))]);
    }
    return {title:titles[root],cards};
  }
  return {page,run(token){
    const run=actions.get(token);
    actions.delete(token);
    return run?.()||{ok:false};
  }};
}
