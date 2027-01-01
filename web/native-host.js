async function bootNative([data, loc, assets, portraits, items, people, signs, graph, icons, scenes, costumes, glow, cardLights, courtArt]) {
  const source = "dicheng-table-v1", key = source+".native";
  const bytes = Uint8Array.from(atob(TOWER_WASM_GZ), c => c.charCodeAt(0));
  await TowerEngine.init(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const raw = read(key) ?? read(source);
  const game = TowerEngine.createGame(data, raw, {now:Date.now()});
  let prefs = {};
  try { prefs = JSON.parse(read(key+".cards")??read(source+".cards")) || {}; } catch {}
  let book={plans:[],labels:{},order:["merge","scrap"]};
  try { Object.assign(book,JSON.parse(read(key+".cards.book")??read(source+".cards.book")??"{}")); } catch {}
  let stars=[];
  try { const saved=JSON.parse(read(key+".cards.tray")??read(source+".cards.tray")); if(Array.isArray(saved))stars=saved; } catch {}
  let hand = prefs.hand?.entries || [], rows = {}, pending = 0, elapsed = 0;
  const names = {...loc.boss,...loc.item,...loc.mob,...loc.affix_name,...loc.rare_def};
  for (const [a,w] of Object.entries(loc.wc))
    for (const [b,e] of Object.entries(loc.ec)) names[a+"-"+b] = w+"·"+e;
  const L=loc.warehouseLab;
  const DATA=data, txt={...loc.cardLab,say:loc.say,fx:loc.fx,names,tierStep:data.balance.tier_step,aim:loc.aim_brief,aimFull:loc.aim,
    whenEv:loc.when_ev,line:loc.line,lineText:loc.line,elements:loc.tag,events:loc.ev,brief:loc.brief};
  /* terms */
  function details(k){
    const r=rows[k];
    if(!r)return "{}";
    if(r.kind==="glyph")return JSON.stringify({...r,effects:[r.when,r.aim,r.effect].map((id,i)=>effect(id,r.v,2-i))});
    return JSON.stringify({...r,pages:r.pages?.map(page=>page.map(q=>({...q,
      text:effect(q.id,q.v,q.pos%3,r.kind==="mob"),phrase:effect(q.id,q.v,q.pos%3,r.kind==="mob",true),amount:termAmount(q)})))});
  }
  const workbench=nativeWork(game,data,aimText,()=>rows,book);
  const dolls=await nativeDolls(costumes);
  const city=nativeCity(game,data,loc,names,portraits,items,people,icons,dolls,courtArt);
  function save() {
    if (window.__nativeReview) return true;
    if (raw && !game.loaded) return false;
    try {
      localStorage.setItem(key,game.exportSave());
      localStorage.setItem(key+".cards.tray",JSON.stringify(stars));
      localStorage.setItem(key+".cards.book",JSON.stringify(book));
      localStorage.setItem(key+".cards",JSON.stringify({query:{groups:["id"],sort:"rarity",desc:true,filters:[]},mode:"stacks",kind:"",handFree:true,...prefs,hand:{...prefs.hand,entries:hand}}));
      return true;
    } catch { return false; }
  }
  function live(i,events=[]) {
    const s = game.battleView(i), units = {};
    if(!s)throw new RangeError("floor "+i);
    const status=o=>Object.keys(o.st||{}).filter(k=>o.st[k]);
    // Mirror campaign.meter using the core clock, including items and lord-dependent revivals.
    const meters={},step=n=>Math.round(40*Math.min(1,Math.max(0,n)))/40;
    let health;
    function meter(v,period,key){
      const walk=v.state==="walk",down=v.revive>0;
      const p=down?0:walk?v.progress:period?1-(v.cd??v.atkT??v.cdT??period)/period:0;
      const bar={p:step(p),ink:walk?"#a8dbfa":"#ffd376"};
      if(down){
        health??=game.unitHealth().units;
        const left=health[key]?.revive;
        bar.fall=true;
        bar.revive=left?.total>0?step(1-left.left/left.total):0;
      }
      return bar;
    }
    for(const [k,v] of Object.entries(s.seats)){
      const row=rows[k];
      meters[k]=meter(v,row?.cooldown||row?.stats?.delay||data.balance.item_cd_s,k);
      if(!k.startsWith("item:"))units[k]=[v.hp,v.atkT,v.revive,status(v),v.st?.ice||0,v.st||{}];
    }
    const visitors=[];
    function guest(v,captive){
      const id=captive?v.visitorId:v.id;
      const base=data.kinds.find(k=>k.id===v.kind)?.borrow||v.kind;
      visitors.push({charge:captive?null:meter(v,v.aspd,"visitor:"+id),portrait:dolls.visitor(v,s.seed,captive?"captive":"visitor"),key:"visitor:"+id,uid:id,name:loc.adv_names[v.nm%loc.adv_names.length]||loc.kind[v.kind],kind:"visitor",id:v.kind,
        art:people.indexOf(base)+9*((s.seed%97+id)%3),rarity:v.rar,level:v.ilvl,hp:v.hp,max:v.hpMax,sp:v.sp,limit:v.spMax,
        leader:!!v.leader,persona:loc.persona[v.persona]||"—",
        ability:(v.lines||[]).map(q=>names[q.do?.def]||loc.ev[q.do?.def]).filter(Boolean).join(" · ")||"—",
        ransom:captive?game.ransomOf(v.id):0,prisonId:captive?v.id:null,
        captive,st:status(v),badge:captive?loc.warehouseLab.encounter.prisoner:s.watch===id?loc.warehouseLab.encounter.marked:String(v.ilvl)});
    }
    for(const v of s.jail||[])guest(v,true);
    for(const v of s.visitors)guest(v,false);
    return {units,meters,visitors,chainCut:s.chainCut||0,kills:s.kills,watch:s.watch,capture:game.captureOpen(),leader:game.leaderOpen(),full:(s.jail||[]).length>=game.jailCap(),events:events.filter(e=>e.fi===i).slice(-32),inventory:s.inventory.join("/"),region:loc.region[s.region],magic:s.magic,dust:s.dust,packs:s.packs,
      wins:events.filter(e=>e.type==="contract_won").map(e=>e.kind),
      contract:[s.contract?.active,s.contract?.running,s.contract?.left,s.contract?.attempted,s.jail?.length||0],maps:s.maps,crew:s.contract?.crew||[],log:s.log||[],time:s.time};
  }
  const numberText=(s,n)=>s.replace("{n}",n);
  const title=(_,id)=>L.tagNames[id]||names[id]||loc.ev[id]||loc.tag[id]||loc.cond[id]||id;
  const base={};
  for(const kind of ["mob","item"])for(const def of data[kind+"s"]){
    const r={kind,id:def.id},card={};
    const n=def.say?.[0]?.do[0]?.n;
    if(r.id==="snow_wolf")card.base=[txt.onAttack,txt.attacked,numberText(txt.iceStack,n)];
    if(r.id==="fox")card.base=[txt.onAttack,txt.burning,numberText(txt.burnStack,n)];
    if(r.id==="brazier")card.base=[numberText(txt.every,data.balance.item_cd_s),txt.floorAll,txt.fireHit];
    unitBase(r,card);
    base[r.id]=unitSummary(r,card);
  }
  function snapshot() {
    const v = game.warehouseProjection({query:{groups:["id"],sort:"rarity",desc:true,filters:[]},
      hand:{entries:hand},includeRows:true});
    rows = v.rows;cache.clear();
    const cards = {},fan=new Map(),looks=new Map();
    for(const [kind,units] of [["boss",game.state.bosses],["mob",game.state.mobs]])
      for(const o of units)if(o.costumes)looks.set(kind+":"+o.uid,dolls.equipped(game,o,loc.ui));
    for (const [k,r] of Object.entries(rows)) {
      const {kind,id,level,rarity,location,effect,uid,stats} = r;
      if(kind==="glyph"&&!r.owner){
        const sig=JSON.stringify([id,r.when,r.aim,effect,r.v,rarity,r.talent,r.locked,r.junk]);
        if(!fan.has(sig))fan.set(sig,[]);
        fan.get(sig).push(k);
      }
      cards[k] = {socketHost:r.owner?.[0],look:looks.get(k),starred:stars.includes(k),locked:!!r.locked,junk:!!r.junk,kind,id,level,rarity,location,effect,uid,place:r.place,name:names[id]||id,base:base[id],
        light:cardLights[kind==="glyph"?effect:id==="snow_wolf"?"wolf":id],
        glow:kind==="glyph"?glow[effect]:undefined,
        art:kind==="item"? (items.includes(id)?items.indexOf(id):7) : portraits[id]??0,stats,
        rim:r.pages?.map(page=>page.map(x=>!x.open?-2:x.rune==null?-1:glow[rows["glyph:"+x.rune]?.effect]??0xffd18a))};
    }
    const s = game.state;
    return JSON.stringify({cards,fan:[...fan.values()].sort((a,b)=>cards[b[0]].rarity-cards[a[0]].rarity),groups:v.store.children.map(c=>c.keys),order:v.store.keys,
      hand,plans:book.plans,levels:s.runes,floors:s.floors.map(f=>({mob:f.mobs,item:f.items,boss:[f.boss]}))});
  }
  function command(raw) {
    const [op,...args] = JSON.parse(raw);
    let result;
    switch(op) {
      case "city": result=city.run(args[0]); break;
      case "snapshot": {
        const tool=loc.warehouseLab.rail, whole=args[0]<0, floors=game.state.floors;
        const add=(entries,name)=>{
          const id=crypto.randomUUID();
          book.plans.push({id,entries,name,version:1});
          return "ref:"+id;
        };
        const floor=i=>{
          const f=floors[i];
          return add([...f.mobs.map(n=>n&&"mob:"+n),f.boss&&"boss:"+f.boss,...f.items.map(n=>n&&"item:"+n)].filter(Boolean),
            "B"+(i+1)+" "+loc.warehouseLab.work.plan+" "+(book.plans.length+1));
        };
        if(whole)add(floors.map((_,i)=>floor(i)),tool.scopeTower+" "+(book.plans.length+1));
        else floor(args[0]);
        result={ok:true};break;
      }
      case "hand": hand=args[0]; result={ok:true}; break;
      case "place":
        result=game.placeCard(...args.slice(0,4));
        if(result.ok&&Array.isArray(args[4]))hand=args[4];
        break;
      case "withdraw":
        result=game.uninstall(args[0],args[1]);
        if(result.ok&&Array.isArray(args[2]))hand=args[2];
        break;
      case "glyph": result=game.transferGlyph(args[0]); break;
      case "star":
        if(!rows[args[0]])return '{"ok":false}';
        stars=stars.includes(args[0])?stars.filter(k=>k!==args[0]):[...stars,args[0]];
        result={ok:true};break;
      case "raise": result=game.raiseIlvl(args[0]); break;
      case "awake": result=game.awaken(args[0]); break;
      case "watch": result=game.watchVisitor(args[0]); break;
      case "pack": result=game.openPack(); break;
      case "learn": result=game.buyRune(args[0]); break;
      case "refine": result=game.refine(args[0],...(rows["glyph:"+args[0]]?.owner||[0,0]),args[1]); break;
      case "aim": result=game.takeAim(...args); break;
      case "work": {
        const req=args[0];
        if(["scrap","merge"].includes(req.op))req.protected=[...new Set([...(req.protected||[]),...workbench.reserved()])];
        result=game.cardWork(req);break;
      }
      default: return '{"ok":false}';
    }
    if (result?.ok && !args[0]?.preview) result.saved=save();
    return JSON.stringify(result||{ok:false});
  }
  const cache=new Map();
  function candidates(key){
    if(!cache.has(key)){
      const all=Object.keys(rows).filter(k=>k!==key&&rows[k].kind===rows[key].kind);
      const field=all.filter(k=>rows[k].place);
      const bag=all.filter(k=>!rows[k].place).map(k=>[k,game.power(rows[k].kind,rows[k])])
        .sort((a,b)=>b[1]-a[1]).slice(0,40).map(x=>x[0]);
      cache.set(key,JSON.stringify(rows[key].place?[...bag,...field]:[...field,...bag]));
    }
    return cache.get(key);
  }
  /* stat icons */
  const labels = {elements:loc.tag,emptyTerm:loc.line.empty,chainFull:loc.ui.chain_full.replace("{name}",loc.rune.chain),statPixels,scenes,clips:dolls.clips,clipNames:Object.fromEntries(Object.keys(dolls.clips).map(k=>[k,loc.ui["crew_"+k]])),graph,t:loc.nativeTable,l:loc.warehouseLab,rar:loc.rar,people:loc.kind,
    talents:loc.rune,desc:loc.rune_desc,branches:loc.rune_branch,ev:loc.ev,acts:loc.reaction,aim:loc.aim_brief,names,
    signs:Object.keys(signs),faces:people};
  window.TowerNative = {
    asset:k=>assets[k]||decodeURIComponent(signs[k].split(",").slice(1).join(",")),
    labels:()=>JSON.stringify(labels), snapshot, command,
    portrait:dolls.portrait,pixels:dolls.pixels, city:(route,fi,draft)=>JSON.stringify(city.page(route,fi,JSON.parse(draft))),
    search(query){
      const q=query.trim().toLowerCase();
      return JSON.stringify(Object.keys(rows).filter(k=>{
        const r=rows[k];
        return [names[r.id],r.id,...(r.terms||[]).map(id=>title("tags",id)),...(book.labels[k]||[])]
          .some(t=>String(t).toLowerCase().includes(q));
      }));
    },
    recipe:k=>JSON.stringify(workbench.recipe(k)),
    fill:(op,keys)=>JSON.stringify(workbench.fill(op,JSON.parse(keys))),
    growth(k){
      const r=rows[k], boss=r.kind==="boss", unit=boss?game.findBoss(r.uid):game.findGear(r.uid);
      const result={dress:!!(unit&&dolls.base(game,unit))};
      if(boss&&unit&&game.awCost(unit)!=null)result.awake=game.awCost(unit);
      if(!boss&&unit&&game.ilvlUpCost(unit))result.raise=game.ilvlUpCost(unit);
      result.refine=r.kind==="glyph"&&Object.keys(workbench.recipe(k)).length>0;
      return JSON.stringify(result);
    },
    candidates, compare:(a,b)=>JSON.stringify({...game.compareProjected([rows[a],rows[b]]),power:[a,b].map(k=>Math.round(game.power(rows[k].kind,rows[k])))}),
    details,
    tick(dt,i) {
      pending+=dt; elapsed+=dt;
      while(pending>=.1){game.step(.1);pending-=.1}
      const events=game.drainFx();
      if(elapsed>=10){elapsed=0;this.failed=!save()}
      return JSON.stringify(live(i,events));
    },
    skeleton:portraits.skeleton,boxIndex:items.indexOf("chest"),frame:0,failed:false,ratio:()=>devicePixelRatio, review:!!window.__nativeReview,profile:!!window.__nativeMeasure,measure:window.__nativeMeasure
  };
  if (window.__nativeReview) window.__nativeReview(game, TowerNative, entries=>{hand=entries});
  window.addEventListener("pagehide",save);
  await new Engine({canvas:document.getElementById("game"),executable:"tower",canvasResizePolicy:2,
    focusCanvas:true,persistentPaths:[]}).startGame();
}
