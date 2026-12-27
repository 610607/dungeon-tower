// Definitions are immutable card identities. Only the selected card reads
// detailed projections. Callbacks commit through the same Rust game instance.
const deckModels=(()=>{
  const entries=new Map(),groups=new Map(),colors=["#f5bd68","#9ad6fa","#b49afa","#7adcb4","#ff9278"];
  const action=(label,run,disabled=false,confirm=null)=>({label,run,disabled,confirm});
  const jump=(label,key)=>({label,jump:key});
  const t=(key,args)=>host.text(key,args);
  function register(root,group,label,id,name,art,read,options={}){
    const section=root+"/"+group;
    if(!groups.has(section))groups.set(section,{root,section,label,keys:[]});
    const parent=groups.get(section);
    parent.keys.push(id);
    entries.set(id,{root,section,id,name,art,read,ink:colors[([...groups.keys()].indexOf(section))%colors.length],...options});
  }
  function talents(d,p){
    for(const r of DATA.runes){
      const stat=game.statOf(r.id),key="tal:"+r.id;
      const previous=Object.keys(r.req||{}),next=DATA.runes.filter(n=>n.req?.[r.id]).map(n=>n.id);
      const tag=()=>game.nodeLv(r.id)+"/"+r.max;
      const ready=()=>game.runeOpen(r.id)&&game.runeReqOk(r.id);
      register("rune",r.branch,t("rune_branch."+r.branch),key,host.runeName(r.id),"icon.t."+stat,()=>{
        const value=game.statSum(stat),lv=game.nodeLv(r.id),cost=game.runeCost(r.id);
        const lines=[t("rune_desc."+stat,{p:Math.round((r.step||0)*100),n:r.step||1,k:+(1+value).toFixed(2),s:Math.round(value*100)})];
        if(!game.runeOpen(r.id))lines.push(t("rune_open_need",{name:txt.areas[r.open]}));
        else if(!ready())lines.push(...previous.filter(k=>game.nodeLv(k)<r.req[k]).map(k=>t("rune_req",{name:host.runeName(k),n:r.req[k]})));
        else if(game.statMax(stat)>r.max)lines.push(t("rune_stat_tot",{n:game.runeLv(stat),m:game.statMax(stat)}));
        const links=(label,arr)=>({label,keys:arr.map(k=>"tal:"+k)});
        return {lines,left:links(d.prev,previous),right:links(d.next,next),
          actions:[action(lv>=r.max?d.full:d.buy+" · "+host.fmt(cost)+" "+p.magic,()=>game.buyRune(r.id),!game.canBuyRune(r.id))]};
      },{tag,locked:()=>!ready(),visible:()=>game.runeOpen(r.id),preferred:()=>game.canBuyRune(r.id)});
    }
  }
  function settings(d,p){
    const autos=["auto_open","auto_scrap",...game.AUTO_FEATS];
    for(const id of autos){
      const open=id==="auto_open",scrap=id==="auto_scrap";
      const locked=()=>open?!game.runeLv(id):scrap?game.autoScrapCap()<0:!game.unlocked(id);
      const enabled=()=>open?game.state.autoOpenOn:scrap?game.state.autoScrapOn:game.autoOn(id);
      const target=DATA.runes.find(n=>game.statOf(n.id)===id);
      register("set","auto",d.auto,id,t("rune."+id),"icon.t."+id,()=>{
        const actions=[],lines=[t("rune_desc."+id)],s=game.state;
        if(locked()){
          if(target)actions.push(jump(d.link,"tal:"+target.id));
        }else{
          if(open)lines[0]=t(game.runeLv(id)>=2?"auto_open_lv2":"auto_open_lv1");
          if(scrap){
            const cap=game.autoScrapCap(),level=Math.min(s.autoScrapRar??cap,cap);
            lines[0]=t("set_upto",{r:txt.ranks[level]});
            for(let i=0;i<=cap;i++)actions.push(action(txt.ranks[i],()=>game.setAutoScrap(s.autoScrapOn,i),i===level));
          }
          const was=enabled();
          actions.push(action(was?d.stop:d.start,()=>open?game.setAutoOpen(!was):scrap?game.setAutoScrap(!was):game.setAutoFeat(id,!was)));
        }
        return {lines,actions};
      },{locked,tag:()=>locked()?d.lock:enabled()?d.on:d.off});
    }
    for(const id of ["motion","quick"]){
      const motion=id==="motion",on=()=>motion?host.quiet:host.quick;
      register("set","prefs",d.prefs,id,motion?t("set_rm"):d.quick,motion?14:21,()=>{
        const fixed=motion&&host.systemQuiet;
        return {lines:[fixed?t("set_rm_sys"):motion?d.motion:d.quickTip],actions:[action(on()?d.stop:d.start,()=>{
          const r=host.preference(id);reduced=host.quiet;CardKit.present.setQuiet(()=>reduced);PaperStack.reduce(reduced);return r;
        },fixed)]};
      },{tag:()=>on()?d.on:d.off});
    }
    for(const [id,art] of [["save_export",2],["save_import",13],["log_export",5],["reset",16]]){
      register("set","saves",d.saves,id,t(id),art,()=>{
        if(id==="reset")return {lines:[d.reset,d.unsafe],actions:[{...action(t(id),host.restart,false,d.reset),reload:true}]};
        const input=id==="save_import";
        return {lines:[],field:input?"":id==="log_export"?JSON.stringify(game.logGet()):host.exportData(),
          editable:input,actions:input?[{...action(t(id),raw=>({ok:host.importData(raw.trim())}),false,d.replace),reload:true,failure:t("save_bad")}]:[{label:d.copy,copy:true}]};
      });
    }
  }
  function expedition(d,p){
    const rid=()=>game.state.region,ts=DATA.balance.time_scale||1;
    const group=(section,id,name,art,read,opts)=>register("region",section,d[section],id,name,art,read,opts);
    const live=()=>game.state.raid||game.state.contract?.active;
    DATA.regions.forEach(r=>{
      const open=()=>game.state.open.includes(r.id),here=()=>r.id===rid();
      group("area","map:"+r.id,txt.areas[r.id],"map:"+r.id,()=>{
        const lines=[t("heat_h",{t:host.tierName(game.state.tier||0),s:(game.heatOf(r.id)+1)+"★"})];
        if(!open())lines.push(d.prev+" · "+txt.areas[r.unlock]);
        else lines.push([...new Set(game.regionInfo(r.id).kinds)].map(k=>txt.kinds[k]).join(" · "));
        const actions=here()?[jump(d.heat,"heat"),jump(d.raid,"raid")]:[{...action(d.visit,()=>game.setRegion(r.id),!open()||live()),regroup:true}];
        return {lines,actions,left:{label:d.camp,keys:(r.camps||[]).map(c=>"camp:"+c.id)},right:{label:d.loot,keys:game.huntInfo(r.id).options.map(k=>"loot:"+k)}};
      },{tag:()=>here()?d.active:open()?game.heatOf(r.id)+1+"★":d.lock,locked:()=>!open(),preferred:here});
    });
    group("heat","heat",d.star,21,()=>{
      const area=rid(),h=game.heatOf(area),max=game.heatMaxOf(area),s=game.state;
      const cap=game.heatCapOf(area);
      const lines=[t(Number.isFinite(cap)?"heat_cap":"heat_nocap",{m:max+1,c:cap+1})];
      if(h===max&&h<game.heatCapOf(area))lines.push(t("heat_up_why",{n:max+2,k:DATA.balance.heat_auto_run,c:s.heatRun||0}));
      return {lines,actions:[action("− 1 ★",()=>game.setHeat(h-1),!h||live()),action("+ 1 ★",()=>game.setHeat(h+1),h>=max||live())],
        right:{label:d.preview,keys:["forecast"]}};
    },{tag:()=>game.heatOf(rid())+1+"★"});
    group("heat","forecast",d.preview,17,()=>{
      const area=rid(),h=game.heatOf(area),lines=[];
      for(const n of [h-1,h,h+1])if(n>=0&&n<=game.heatMaxOf(area)){
        const r=host.forecast(area,n);lines.push(t("heat_try_lv",{n:n+1,r:r.rate,g:host.fmt(r.magicPerMin*ts)})+(r.bossDown?t("heat_try_down"):""));
      }
      return {lines,actions:[jump(d.adjust,"heat")]};
    });
    (DATA.balance.tier_hp||[1]).forEach((_,i)=>{
      const current=()=>i===(game.state.tier||0),locked=()=>i>(game.state.tierMax||0);
      group("heat","tier:"+i,host.tierName(i),[0,14,18][i],()=>({
        lines:[d.tier+" · "+host.tierName(game.state.tier||0),locked()?t("tier_lock",{name:host.tierName(i),region:txt.areas[DATA.regions.at(-1).id]}):txt.areas[rid()]],
        actions:[action(d.switch,()=>game.setTier(i),current()||locked()||live(),d.switch+" · "+host.tierName(i)+"？")]
      }),{tag:()=>current()?d.active:locked()?d.lock:"",locked});
    });
    for(const r of DATA.regions)for(const c of r.camps||[]){
      const current=()=>r.id===rid()&&(game.campOf(r.id)||r.camps[0].id)===c.id;
      const locked=()=>!game.campOpen(r.id,c.id);
      const pool=(c.pool?.length?c.pool:r.pool).filter(([k])=>["mob","item"].includes(k));
      group("camp","camp:"+c.id,t("camp."+c.id),"camp:"+c.id,()=>({
        lines:[txt.areas[r.id]+" · "+[...new Set(c.kinds?.length?c.kinds:r.kinds)].map(k=>txt.kinds[k]).join("、"),
          locked()?(c.open+1)+" ★ "+d.unlock:pool.map(([,id])=>txt.names[id]).join(" · ")],
        right:{label:d.loot,keys:pool.map(([k,id])=>"loot:"+k+":"+id)},
        actions:r.id!==rid()?[jump(txt.areas[r.id],"map:"+r.id)]:[action(current()?d.active:d.select,()=>game.setCamp(c.id),current()||locked()||live())]
      }),{tag:()=>current()?d.active:locked()?(c.open+1)+"★":"",locked,preferred:current,visible:()=>r.id===rid()});
    }
    for(const k of ["item","mob"])for(const o of DATA[k+"s"]){
      const ref=k+":"+o.id,tracked=()=>game.huntInfo(rid()).key===ref;
      const visible=()=>game.huntInfo(rid()).options.includes(ref);
      group("loot","loot:"+ref,txt.names[o.id],ref.replace(":","."),()=>{
        const area=rid(),info=game.huntInfo(area),on=tracked();
        const lines=[txt.areas[area]+" · "+(on?d.track:!visible()?d.lock:d.loot)];
        if(on)lines.push(info.sources.map(x=>txt.kinds[x]).join(" · "),d.progress+" × "+info.count);
        return {lines,actions:[action(on?p.untrack:p.track,()=>game.setHunt(area,on?"":ref),!visible())]};
      },{visible,preferred:tracked,tag:()=>tracked()?"★":""});
    }
    group("raid","raid",d.raid,15,()=>{
      const r=rid(),gate=DATA.balance.raid_gate,need=game.raidNeed(r),cd=game.state.raidCd[r]||0;
      const lines=[t("need_heat",{n:gate+1,m:game.heatMaxOf(r)+1}),t("need_stops",{n:game.stopsIn(r),m:need})];
      if(cd>0)lines.push(d.wait+" "+host.seconds(cd)+p.seconds);
      return {lines,actions:[{...action(game.state.raid?t("raid_live"):p.raid,host.raid,!game.raidReady()),after:()=>locateFloor(0)}]};
    });
    group("raid","eff",d.eff,2,()=>{
      const m=game.metrics();
      return {lines:[p.magic+" "+host.fmt(m.magicPerMin*ts)+" / "+d.per,p.packs+" "+(m.packsPerMin*ts).toFixed(2),d.rate+" "+m.stopRate+"%"],actions:[jump(d.adjust,"heat")]};
    });
    group("raid","goals",d.goal,6,()=>{
      const r=rid(),s=game.state;
      return {lines:[...new Set(game.regionInfo(r).kinds)].map(k=>t("goal_row",{region:txt.areas[r],kind:txt.kinds[k],n:s.goals[r]?.[k]||0,next:DATA.balance.goal_tiers[game.goalTier(r,k)]??"—"}))};
    });
    for(const [i,k] of ["knight","priest","mage"].entries()){
      group("hunt","hunt:"+k,txt.kinds[k],[21,19,22][i],()=>{
        const s=game.state,c=s.contract,lines=[p.ticket+" × "+(s.maps||0)],actions=[];
        const attempt=(label,op,n=1,confirm)=>actions.push(action(label,()=>game.contract(op,n),false,confirm));
        if(!game.captureOpen())actions.push(jump(d.link,"tal:capture"));
        else if(!s.mapOpen)lines.push(t("v_map_tip"));
        else if(c){
          lines.push(txt.kinds[c.crew[0].kind]+" × "+c.left);
          if(!c.active){attempt(t(c.attempted?"v_again":"v_contract"),"retry");attempt(t("v_abandon"),"abandon",1,d.clear)}
          else if(!c.running)attempt(t("v_cancel"),"cancel");
          else if(c.left>1)attempt(t("v_stop"),"stop");
        }else for(const n of [1,3,5])actions.push(action(d.run+" ×"+n,()=>game.contract(k,n),s.maps<n||!!s.raid||!!s.presetWait));
        return {lines,actions};
      },{preferred:()=>game.state.contract?.crew[0].kind===k,tag:()=>game.state.contract?.crew[0].kind===k?d.active:""});
    }
  }
  function index(){
    if(!entries.size){
      if(cityLab)registerCity(register);
      for(const init of [talents,expedition,settings])init(L.decks,L.play);
    }
    return entries;
  }
  return {index,groups};
})();
