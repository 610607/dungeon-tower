// Read the running battle without creating a second clock or moving ownership.
const campaign=(()=>{
  const meters=new Map(),memos=new Map();
  let bar,money,rate,region,report,chest,last=0;
  function meter(v,period,key){
    const down=v.revive>0,walking=v.state==="walk";
    const p=down?0:walking?v.progress:period?1-(v.cd??v.atkT??v.cdT??period)/period:0;
    const out={p:Math.round(40*clamp(p,0,1))/40,ink:walking?"#a8dbfa":"#ffd376"};
    if(down){
      // 复活时间读核心的 unitHealth：{left,total} 是计时，{wait:"lord"} 要等层主。
      const left=healthUnits[key]?.revive;
      return {...out,fall:true,revive:left?.total>0?Math.round(40*clamp(1-left.left/left.total,0,1))/40:0};
    }
    // 卡面只画图标和亮度档，所以跨档、加层、明暗换拍时才重画，不是每变一层都画。
    const id=key||"person:"+v.id,list=statusLeaf.of(v),memo=memos.get(id)||{},now=performance.now();
    if(list.length){
      for(const [k,n] of list)if(memo.counts&&n!==true&&n>(memo.counts[k]||0)){memo.pop=k;memo.until=now+200}
      memo.counts=Object.fromEntries(list);
      out.st=list.map(([k,n])=>[k,statusLeaf.tier(n)]);
      // 冻结保留当前采样的图标姿态。恢复后用绝对截止时间判断，不能重放过期反馈。
      if(!reduced&&now<memo.until)out.pop=memo.pop;
      if(!reduced&&out.st.some(s=>s[1]===2))out.dim=Math.floor(now/600)%2;
    }else memo.counts={};
    memos.set(id,memo);
    return out;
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
        const next=meter(v,c.cooldown||c.stats?.delay||DATA.balance.item_cd_s,key);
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
    if(host?.rail){
      money.title=money.textContent;
      money.textContent=p.magic+" "+host.fmt(s.magic)+"\n"+p.dust+" "+host.fmt(s.dust||0);
    }
    chest.hidden=!formation.hidden||!s.packs.length;
    chest.textContent=txt.labels.chest.bar.replace("{n}",s.packs.length);
    const pack=$("#grid .nextPack");
    if(pack)pack.textContent=s.packs.length?txt.labels.chest.bar.replace("{n}",s.packs.length):p.next+" "+Math.ceil(host.seconds(metrics.packIn))+p.seconds;
    region.textContent=txt.areas[s.region]+"  B"+(floorIndex+1);
    rate.textContent="+"+host.fmt(metrics.magicPerMin*(DATA.balance.time_scale||1))+" "+p.per+"  ·  "+p.rates+" "+Math.round(metrics.stopRate)+"%  ·  "+p.next+" "+Math.ceil(host.seconds(metrics.packIn))+p.seconds;
  }
  function mount(){
    bar=$(".treasury");
    region=btn(bar,"",()=>systems.open("goal"));
    money=el("span",bar,null,"balance");
    rate=el("span",bar,null,"rates");
    // 战场收着时看不到宝箱牌，顶栏给一个入口：展开战场并开箱。
    chest=btn(bar,"",()=>{toggleBattle();loot.tap()},"chestCount");
    bar.append($("#battleToggle"));
    report=btn(bar,L.play.report,()=>systems.open("report"));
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
      for(const k of lost){meters.delete(k);memos.delete(k);health.delete(k)}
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
    // 暂停时换档不会再次经过 live → frozen。新战位重建后只补读一次，不能沿用旧实例的读数。
    if(host?.paused&&!formation.hidden&&desk.gauges.state!=="hidden")update([]);
    multi.reconcile();
  }
  return {mount,update,ledger,react,meters,meter,reconcile,forget:k=>memos.delete(k)};
})();
