// 战场和牢房共享来源编号。只有完成招募的实体才进入仓库投影。
const encounters=(()=>{
  let rig;
  const rows=new Map(),T=()=>L.encounter;
  function init(){
    function pixels(img){
      const c=el("canvas");c.width=img.width;c.height=img.height;
      const g=c.getContext("2d");g.drawImage(img,0,0);
      return g.getImageData(0,0,c.width,c.height).data;
    }
    rig=createParty48(assets.roster,pixels(images.party),pixels(images.faces),pixels(images.court));
  }
  function identity(v,kind,role){
    const name=txt.people[v.nm%txt.people.length]||txt.kinds[kind];
    const base=rig.identity({...v,kind,leader:role==="lord"||v.leader},game.state.seed);
    if(!base)return {name,art:"portrait",at:assets.mobArt[kind]??assets.skeletonAt};
    const portrait=el("canvas");portrait.width=portrait.height=48;
    portrait.getContext("2d").putImageData(new ImageData(rig.portrait(rig.uniform(base,role)||base),48,48),0,0);
    return {portrait,name,art:"portrait"};
  }
  function dress(card,r,kind){
    const portrait=host?.portrait(r.kind,r.uid);
    if(portrait)card.portrait=portrait;
    if(!r.visitorId)return;
    const v=game.state[r.kind==="mob"?"mobs":"bosses"].find(o=>o.uid===r.uid);
    if(v)Object.assign(card,identity(v,kind,r.kind==="boss"?"lord":"guard"));
    if(portrait)card.portrait=portrait;
  }
  function resolve(id){
    const v=game.state.jail?.find(v=>v.visitorId===id);
    if(v)return {v,role:"captive"};
    const live=game.state.visitors.find(o=>o.id===id&&!o.done&&o.fi===floorIndex&&o.progress>=0);
    return live?{v:live,role:"visitor"}:null;
  }
  function cardOf(row){
    const {v,role,look}=row,live=role==="visitor",ink=ranks[v.rar]||ranks[0];
    const life=live?Math.ceil(v.hp)+"/"+Math.ceil(v.hpMax):null;
    const badge=!live?T().prisoner:game.state.watch===v.id?T().marked:v.ilvl;
    return {...look,ink,glow:ink,kind:"visitor",captain:v.leader,rank:txt.ranks[v.rar],level:v.ilvl,badge,pages:[],
      condition:live?{ratio:clamp(v.hp/v.hpMax,0,1),life}:null,sp:live?clamp(v.sp/v.spMax,0,1):null};
  }
  function face(k){
    const row=rows.get(k);
    if(!row.texture){
      row.texture=el("canvas");
      painter(row.texture)(cardOf(row),"station",false,{height:195,meter:row.meter});
    }
    return row.texture;
  }
  function sync(){
    const rail=formation.querySelector(".encounters");
    if(!rail)return;
    const keep=new Set();
    function place(v,role,id){
      const key="person:"+id;
      keep.add(key);
      let row=rows.get(key);
      if(!row||row.node.parentNode!==rail){
        const node=btn(rail,"",e=>{if(!statusLeaf.tap(node,e))inspect(id)},"tile unit person");
        node.dataset.person=id;
        row={node};rows.set(key,row);
        node.onpointerenter=e=>{if(e.pointerType==="mouse")node.motion.pose({hover:true})};
        node.onpointermove=e=>{if(e.pointerType==="mouse")node.motion.point(e.clientX,e.clientY)};
        node.onpointerleave=()=>node.motion?.pose({hover:false});
      }
      const n=row.node,changed=row.role!==role;
      if(changed){
        row.look=identity(v,v.kind,role);n.dataset.role=role;
        n.setAttribute("aria-label",row.look.name+" · "+txt.kinds[v.kind]+" · "+(role==="visitor"?T().title:T().inmate));
      }
      row.role=role;row.v=v;
      const status=JSON.stringify(v.st);
      row.meter=role==="visitor"?campaign.meter(v,v.aspd):null;
      const sig=[role,status,v.hp,v.sp,game.state.watch===id,JSON.stringify(row.meter)].join("/");
      if(row.sig===sig)return;
      row.sig=sig;row.texture=null;
      n.dataset.state=v.state||role;
      const materialChanged=status!==row.status;row.status=status;
      if(!n.motion){new PaperStack(n,[key]);n.motion.travel(0,-24,.04)}
      else if(changed){n.motion.refreshFace();n.motion.travel(0,-22,-.1);n.scrollIntoView({block:"nearest",inline:"nearest"})}
      else n.motion.refreshFace();
      if(materialChanged)n.motion.refreshState();
      if(!reduced){
        const distance=role==="visitor"&&v.state==="walk"?1-clamp(v.progress,0,1):0;
        n.motion.pose({shift:-distance*6,rise:-distance*4});
      }
    }
    for(const v of game.state.jail||[])place(v,"captive",v.visitorId);
    for(const v of game.state.visitors)if(!v.done&&v.progress>=0&&v.fi===floorIndex)place(v,"visitor",v.id);
    for(const [k,row] of rows)if(!keep.has(k)){row.node.remove();rows.delete(k);campaign.forget(k)}
    follow();more(rail);
  }
  // 状态机 captive：盯防的那位和每个在押的各一台。盯的人离场又没进牢是 lose，说一声；自己取消是 unmark。
  const guests=new Map();let watched=0;
  function follow(){
    const s=game.state,now=s.watch||0,jail=new Set((s.jail||[]).map(v=>v.visitorId));
    const step=(id,event)=>{
      if(!guests.has(id))guests.set(id,desk.registry.bind("captive"));
      const m=guests.get(id);m.send(event);
      if(m.state==="free"){m.dispose();guests.delete(id)}
    };
    if(watched&&now!==watched&&!jail.has(watched)){
      const here=s.visitors.some(v=>v.id===watched&&!v.done);
      step(watched,here?"unmark":"lose");
      if(!here)notify(T().lost);
    }
    if(now&&now!==watched&&!jail.has(now))step(now,"mark");
    for(const id of jail)if(guests.get(id)?.state!=="held")step(id,"seize");
    for(const [id,m] of [...guests])if(m.state==="held"&&!jail.has(id))step(id,"leave");
    watched=now;
  }
  // 冒险者一行装不下时，行尾角标写还有几人，点它往后看。人数、滚动、宽度变了才量。
  let chip=null,measured="";
  function more(rail){
    const sig=[rail.childElementCount,Math.round(rail.scrollLeft),rail.clientWidth,innerWidth,rail.offsetTop].join();
    if(sig===measured&&(!chip||chip.isConnected))return;
    measured=sig;
    const box=rail.getBoundingClientRect(),n=[...rail.children].filter(c=>{const r=c.getBoundingClientRect();return r.left+r.width/2>box.right}).length;
    if(!n||!box.width){chip?.remove();chip=null;return}
    if(!chip?.isConnected){chip=btn(formation,"",()=>rail.scrollBy({left:rail.clientWidth*.8,behavior:"smooth"}),"railMore")}
    const text="+"+n;
    if(chip.textContent!==text){chip.textContent=text;chip.title=T().more.replace("{n}",n);chip.setAttribute("aria-label",chip.title)}
    const f=formation.getBoundingClientRect();
    chip.style.left=box.right-f.left-chip.offsetWidth*.7+"px";chip.style.top=box.top-f.top+formation.scrollTop+(box.height-chip.offsetHeight)/2+"px";
    if(!rail.onscroll)rail.onscroll=()=>more(rail);
  }
  function quote({v,role}){
    const s=game.state,live=desk.supports(role,"mark"),hero=game.heroOf(v.kind);
    const cost=live?null:game.recruitCost(v.id),full=(s.jail?.length||0)>=game.jailCap();
    const action=decideInput("encounter",{live,marked:s.watch===v.id&&live,open:game.captureOpen(),
      allowed:!v.leader||game.leaderOpen(),full,
      priced:cost!=null,unlocked:game.recruitOpen(),enough:s.magic>=cost,leader:v.leader&&hero,
      duplicate:hero&&s.bosses.some(b=>b.id===hero.id)});
    return {action,cost,ransom:live?null:game.ransomOf(v.id)};
  }
  function inspect(id){
    const current=resolve(id);if(!current||drag)return;
    const {v,role}=current,{action,cost,ransom}=quote(current);
    const live=role==="visitor",row=rows.get("person:"+id),t=T(),card=cardOf(row);
    const origin=row.node.getBoundingClientRect(),s=game.state;
    const stats=live?v:game.recruitStats(v.id);
    const job=txt.kinds[v.kind]+(v.leader?" · "+t.captain:"");
    const spirit=live?Math.ceil(v.sp)+"/"+Math.ceil(v.spMax):"";
    Object.assign(card,{hp:stats?.hp??"—",atk:stats?.atk??"—",delay:stats?.aspd??"—",
      labels:[t.job,t.nature,live?t.sp:t.ability],base:[job,txt.persona[v.persona],live?spirit:
        (v.lines||[]).map(l=>txt.names[l.do?.def]||txt.events[l.do?.def]).filter(Boolean).join(" · ")||"—"]});
    // 牢满、领队不能降服：一句提示就够，不弹只有“取消”的对话框。
    if(live&&game.captureOpen()&&(action==="full"||action==="closed")){
      notify(t.jail+" "+(s.jail?.length||0)+"/"+game.jailCap()+" · "+t[action]);return;
    }
    const summary=[],money=n=>host?host.fmt(n):Math.floor(n);
    if(live&&game.captureOpen()){
      summary.push(t.jail+" "+(s.jail?.length||0)+"/"+game.jailCap()+" · "+t.rule);
    }
    if(!live){
      summary.push(t.magic+" "+money(s.magic)+(cost==null?"":" · "+t.fee+" "+money(cost))+" · "+t.reward+" "+money(ransom));
      if(["locked","poor"].includes(action))summary.push(t[action]);
    }
    function commit(op){
      const fresh=resolve(id);
      if(fresh?.role!==role||fresh.v.id!==v.id||!same(quote(fresh),{action,cost,ransom})){
        notify(t.expired);return false;
      }
      if(live){
        const result=game.watchVisitor(op==="mark"?v.id:0);
        if(!result.ok)return false;
        sync();persistBook();
        if(op==="mark"&&!skirmish.running())skirmish.activate("watch");
        return true;
      }
      const result=op==="release"?game.release(v.id):op==="mob"?game.recruit(v.id):game.convertLeader(v.id);
      if(!result.ok){notify(L.error);return false}
      refreshAll();
      if(result.kind==="soul")notify(t.soulDone);
      if(result.kind==="mob"||result.kind==="boss"){
        const key=result.kind+":"+result.uid;
        const entry=applyHand({entry:key,to:[]});
        const target=entry&&dock.querySelector('[data-entry="'+entry.at+'"]');
        if(target){
          target.scrollIntoView({block:"nearest",inline:"nearest"});
          PaperStack.returnFrom(key,{...centerRect(origin),w:origin.width},target,null,false);
        }
      }
      return true;
    }
    const lord=action==="boss"?game.leaderStats(v.id):null;
    const options=live?["mark","unmark"].filter(op=>op===action):
      ["release",...(action==="boss"||action==="soul"?["mob",action]:action==="mob"?["mob"]:[])];
    const primary=options.pop();
    if(lord)options.pop();
    review(live?t.title:t.inmate,[],summary.join("\n"),primary&&t[primary],()=>commit(primary),null,{
      alternatives:options.map(op=>[t[op],()=>commit(op)]),
      draw:(fan,select)=>{
        fan.classList.add("personReview");
        const draw=(c,op)=>{
          const canvas=el("canvas",fan);
          painter(canvas)(c,"open",false,{noFlip:true,unfold:0,reading:!!lord&&innerWidth<600});
          if(op)select(canvas,t[op],()=>commit(op));
        };
        if(!lord){draw(card);return}
        fan.classList.add("paths");
        draw({...card,...identity(v,v.kind,"guard"),captain:false,rank:L.mob},"mob");
        draw({...card,...identity(v,v.kind,"lord"),kind:"boss",level:lord.level,rank:L.boss,
          hp:lord.hp,atk:lord.atk,delay:lord.aspd,labels:[t.job,L.domain,L.tag||t.ability],
          base:[txt.names[lord.id],txt.domains[lord.id]?.split(/[，。]/)[0]||"—",txt.elements[game.heroOf(v.kind).elem]||"—"]},"boss");
      }
    });
  }
  return {init,sync,dress,face,material:key=>rows.get(key)?.v,has:key=>rows.has(key),motion:id=>rows.get("person:"+id)?.node.motion};
})();
