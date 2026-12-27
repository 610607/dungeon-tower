// The deck owns its DOM and gesture scope. Only the outer game advances time,
// consumes events and persists game state, including during offline replay.
const cardBridge=(()=>{
  const key=SAVE_KEY+".cards",frame=document.createElement("iframe");
  const back=document.createElement("button");
  let client,events=[],next=0,changed=false,inventory="",opening=false;
  const active=()=>client?client.surface.state==="table":!frame.hidden;
  function switchSurface(event){
    if(!client?.surface.send(event))return false;
    frame.hidden=!active();back.hidden=active();
    document.body.classList.toggle("in-system",!active());
    return true;
  }
  function signature(){
    const s=S();
    return [s.items.length,s.mobs.length,s.bosses.length,s.glyphs.length,s.floors.length,s.region,s.open.length].join("/");
  }
  function sync(){
    changed=true;
    if(!client||client.busy()||catching||!active())return;
    changed=false;
    client.refresh();
  }
  function resume(){
    if(client){if(!switchSurface("back"))return}
    else{frame.hidden=false;back.hidden=true;document.body.classList.remove("in-system")}
    sync();frame.focus();save();
  }
  function open(route,opt={}){
    if(TAB_FEAT[route]&&!G.featOpen(TAB_FEAT[route]))return false;
    setFloor(opt.floor??ui.activeFi);
    if(route==="report"){$("floor-log").click();return true}
    if(route==="spec"){openBossTree(opt.uid);return true}
    if(route==="refine"){refineDialog(opt.key);return true}
    if(route==="dress"){openWardrobe(opt.kind,opt.uid);return true}
    if(route!=="jail"&&!routes[route])return false;
    if(active()&&!switchSurface("open"))return false;
    if(route==="team"){jailOpen=false;ui.teamView=opt.view||"unit"}
    if(route==="jail")openJail(opt.vid);else goTab(route);
    if(opt.unit){ui.bagKind=opt.unit.kind;setSel(opt.unit)}
    dirty=true;back.focus();
    return true;
  }
  function plain(markup){
    const fragment=document.createElement("template");
    fragment.innerHTML=markup.replace(/<br\s*\/?>/gi," ");
    return fragment.content.textContent;
  }
  const api={
    carrying:on=>document.body.classList.toggle("table-carry",on),
    detail:on=>document.body.classList.toggle("table-detail",on),
    editing:on=>document.body.classList.toggle('rail-editing',on),
    rail:!new URLSearchParams(location.search).has("legacyTable"),game:G,key,save,open,fmt:nf,seconds:rt,
    need:route=>TAB_FEAT[route]?featNeedText(TAB_FEAT[route]):"",
    canDress:(kind,uid)=>!!defaultLook(kind,findAny(kind,uid)),
    portrait(kind,uid){
      const o=findAny(kind,uid);
      if(!o?.costumes)return;
      const look=costumeLook(kind,o);
      if(!look)return;
      const canvas=document.createElement("canvas");canvas.width=canvas.height=48;
      dolls.preview(canvas,look,"idle",0,true);
      return canvas;
    },
    runeName,tierName,forecast:heatTry,
    icon(key){
      const src=LIBM[key]?.[0];if(!src||!LIBI.naturalWidth)return;
      const [x,y,w,h]=src,canvas=document.createElement("canvas");
      canvas.width=w;canvas.height=h;canvas.getContext("2d").drawImage(LIBI,x,y,w,h,0,0,w,h);
      return canvas;
    },
    get quick(){return !quickOff},get systemQuiet(){return RM_SYS},
    preference(id){
      if(id==="quick")quickOff=!quickOff;
      if(id==="motion"&&!RM_SYS){rmUser=!rmUser;RM=RM_SYS||rmUser;document.documentElement.classList.toggle("still",RM)}
      saveUi();return {ok:true};
    },
    exportData:()=>window.__export(),importData:raw=>window.__import(raw),
    restart:()=>window.__reset(),
    raid(){
      const r=G.startRaid();
      if(r.ok){raidSpeed=ui.speed;setSpeed(1);setFloor(0)}
      return r;
    },
    text:t,skill:id=>t("skill."+id),
    // 牌桌与图鉴共用效果句、掉落来源、人物外观。只跨窗口传纯文字。
    wardrobeModel,previewActor:dolls.preview,
    cast(){
      const kinds=["novice","priest","hunter","mage","knight","bounty"];
      return dolls.company.map(({name,job,hair,dress},i)=>({
        name,job,hair,dress,look:dolls.appearance({id:i+1,kind:kinds[i%kinds.length]},S().seed)
      }));
    },
    specDescription,
    roster:{
      where:whereFrom,portrait:portraitOf,name:advName,
      say:(...args)=>plain(sayText(...args)),
      ability:(...args)=>plain(kindAbility(...args)),
      act:(...args)=>plain(actText(...args)),
      line:(o,line)=>[2,1,0].map(p=>plain(posText(p,slotEff(slotOf(line,p),p),o,true))).join(" · ")
    },
    skillText(id){
      // 技能说明的关键词原本带有悬浮提示，牌桌和确认框只接收可读文字。
      return plain(skillText(id));
    },
    get paused(){return ui.paused},pause(value){ui.paused=value;dirty=true},
    get speed(){return ui.speed},speedTo:setSpeed,
    available:route=>!TAB_FEAT[route]||G.featOpen(TAB_FEAT[route]),
    projected(){inventory=signature()},
    attach(view){
      client=view;
      if(frame.hidden)client.surface.send("open");
      next=0;inventory=signature();
    },
    deckVisible(value){document.body.classList.toggle("reading-deck",value)},
    get quiet(){return RM}
  };
  // Only the save packet crosses devices. Local layout changes never re-save
  // the simulation, and importing starts a fresh gesture/selection scope.
  const parts=["",".book",".shelves",".tray"];
  function backup(){
    const views=parts.map(suffix=>localStorage.getItem(key+suffix));
    return JSON.stringify({format:"tower-table-1",game:G.exportSave(),views});
  }
  function restore(raw,now){
    let packet;
    try{packet=typeof raw==="string"?JSON.parse(raw):raw}catch{return false}
    if(packet?.format!=="tower-table-1"){
      if(!G.loadSave(raw,now))return false;
      G.markAllSeen();
      changed=true;
      return true;
    }
    const {game,views}=packet;
    if(typeof game!=="string"||!Array.isArray(views)||views.length!==parts.length)return false;
    try{
      const [layout,book,shelves,tray]=views.map(v=>v===null?null:JSON.parse(v));
      if(layout&&(!Array.isArray(layout.hand?.entries)||!Array.isArray(layout.query?.filters)))return false;
      if(book&&(!Array.isArray(book.plans)||!Array.isArray(book.order)||!book.labels||
          book.plans.some(p=>typeof p.id!=="string"||!Array.isArray(p.entries)||p.entries.some(k=>typeof k!=="string"||
            k.startsWith("ref:")&&!book.plans.some(q=>q.id===k.slice(4))))))return false;
      if(shelves&&!Array.isArray(shelves.entries)||tray&&!Array.isArray(tray))return false;
    }catch{return false}
    if(!G.loadSave(game,now))return false;
    parts.forEach((suffix,i)=>{
      if(views[i]===null)localStorage.removeItem(key+suffix);
      else localStorage.setItem(key+suffix,views[i]);
    });
    client=null;events=[];changed=false;
    start();
    return true;
  }
  function mount(){
    window.cardHost=api;
    document.body.classList.add("cards-live");
    frame.id="card-table";frame.title=LOC.warehouseLab.title;
    back.id="return-table";back.hidden=true;back.textContent=LOC.warehouseLab.returnTable;
    back.onclick=resume;
    document.body.append(frame,back);
    document.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&!active()&&!document.querySelector("dialog[open],.modal.on,#sheet.on,#offer.on"))resume();
    });
    const observer=new MutationObserver(()=>{if(!document.querySelector("dialog[open],.modal.on"))changed=true});
    observer.observe($("modal"),{attributes:true,attributeFilter:["class"]});
    document.addEventListener("close",()=>{changed=true},true);
    if(!catching)start();
  }
  function start(){
    api.deckVisible(false);opening=true;frame.srcdoc=tableSource;
  }
  function tick(now){
    if(catching)return;
    if(!opening)start();
    if(!client)return;
    if(!active()&&ui.tab==="here"){resume();client.locate(ui.activeFi)}
    if(now<next)return;
    next=now+100;
    const sig=signature();
    if(sig!==inventory){if(inventory)changed=true;inventory=sig}
    if(changed&&active()&&!client.busy())sync();
    const batch=events;events=[];
    if(active())client.consume(batch);
  }
  function route(tab,id){
    if(!client||!["region","set","rune"].includes(tab))return false;
    if(!active())resume();
    client.openDeck(tab==="rune"&&id&&DATA.runes.some(r=>r.id===id)?"tal:"+id:tab);
    return true;
  }
  return {route,backup,restore,get active(){return active()},mount,tick,events(batch){
    if(client&&active()&&!catching)events.push(...batch);
    if(batch.some(f=>["pack_auto","preset","spec","merge","feat"].includes(f.type)))changed=true;
  },get blocked(){return active()&&client?.blocked()},reset(){
    for(const suffix of parts)localStorage.removeItem(key+suffix);
  }};
})();
