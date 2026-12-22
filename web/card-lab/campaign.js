// Read the running battle without creating a second clock or moving ownership.
const campaign=(()=>{
  const meters=new Map();
  let bar,money,rate,region,report,chest,last=0;
  function meter(v,period){
    const down=v.revive>0,walking=v.state==="walk";
    const tags=Object.entries(v.st||{}).filter(([k,n])=>n>0&&k!=="hurt"&&txt.elements[k]).slice(0,2);
    const label=down?(v.cd==null?L.play.fallen:L.play.rise+" "+Math.ceil(v.revive/(DATA.balance.time_scale||1))):
      tags.map(([k,n])=>txt.elements[k]+(typeof n==="number"?Math.ceil(n):"")).join(" ");
    const p=down?0:walking?v.progress:period?1-(v.cd??v.atkT??v.cdT??period)/period:0;
    return {label,p:Math.round(40*clamp(p,0,1))/40,ink:down?"#aba0cc":walking?"#a8dbfa":"#ffd376"};
  }
  function react(e){
    if(!report||formation.hidden)return;
    const name=txt.reaction[e.rid];if(!name)return;
    report.textContent=name;clearTimeout(react.timer);
    react.timer=setTimeout(()=>report.textContent=L.play.report,1200);
  }
  function update(events){
    const s=game.state;
    if(!formation.hidden){
      for(const n of formation.querySelectorAll("[data-kind][data-key]")){
        const key=n.dataset.key,c=catalog[key];if(!c)continue;
        const v=game.findMob(c.uid)||game.findBoss(c.uid)||game.findItem(c.uid);
        if(!v)continue;
        const next=meter(v,c.cooldown||c.stats?.delay||DATA.balance.item_cd_s);
        if(same(meters.get(key),next))continue;
        meters.set(key,next);textures.delete("long/"+key);n.motion?.refreshFace();
      }
    }
  }
  // 顶栏账面（金币、收益、下一箱）：在牌桌上就走，自己限到 0.4 秒一次。
  function ledger(){
    if(performance.now()-last<400)return;
    last=performance.now();
    const s=game.state,metrics=game.metrics(),p=L.play;
    money.textContent=p.magic+" "+host.fmt(s.magic)+"  ·  "+p.dust+" "+host.fmt(s.dust||0);
    chest.hidden=!formation.hidden||!s.packs.length;
    chest.textContent=txt.labels.chest.bar.replace("{n}",s.packs.length);
    region.textContent=txt.areas[s.region]+"  B"+(floorIndex+1);
    rate.textContent="+"+host.fmt(metrics.magicPerMin*(DATA.balance.time_scale||1))+" "+p.per+"  ·  "+p.rates+" "+Math.round(metrics.stopRate)+"%  ·  "+p.next+" "+Math.ceil(host.seconds(metrics.packIn))+p.seconds;
  }
  function mount(){
    bar=$(".treasury");
    region=btn(bar,"",()=>host.open("goal",{floor:floorIndex}));
    money=el("span",bar);
    rate=el("span",bar,null,"rates");
    // 战场收着时看不到宝箱牌，顶栏给一个入口：展开战场并开箱。
    chest=btn(bar,"",()=>{toggleBattle();loot.tap()},"chestCount");
    bar.append($("#battleToggle"));
    report=btn(bar,L.play.report,()=>host.open("report",{floor:floorIndex}));
    update([]);ledger();
  }
  function reconcile(){
    // 外部消费先剔除失效引用，再更新手牌、详情与集合。
    const old=Object.keys(catalog),y=shelfRange.position;
    syncReferences();
    if(!project(true)){
      const live=projectCards({query:defaults(),hand:{entries:[]},includeRows:true}).rows;
      pruneRefs(new Set(old.filter(k=>!live[k])));
      if(!project(true))return notify(L.error);
    }
    const lost=new Set(old.filter(k=>!catalog[k]));
    if(lost.size){
      for(const k of lost){meters.delete(k);health.delete(k)}
      if(focusCards.some(c=>lost.has(c.key)))dismiss();
      pruneRefs(lost);
      for(const p of book.plans)p.entries=p.entries.filter(k=>!lost.has(k));
    }
    if(floorIndex>=game.state.floors.length)floorIndex=0;
    if(lost.size){refreshAll()}else{
      syncHealth();controls();renderStore();showDock();renderFormation();drawPlans();
      favoriteStore?.render();paintMarks();
      if(focusCards.length)details(true);
      shelfRange.position=y;
    }
    multi.reconcile();
  }
  return {mount,update,ledger,react,meters,meter,reconcile};
})();
