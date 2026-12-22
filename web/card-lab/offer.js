// 符文提升稀有度后新出的目标。核心在符文上记 offer，这里只管什么时候问（决策表 offer）和问完写回。
const offers=(()=>{
  const machine=desk.offer,asked=new Map();
  let from=null,timer=0;
  const list=()=>Object.keys(catalog).filter(k=>catalog[k].offer);
  // 牌表重建以后重数。状态和核心的记录同一步变。
  function count(){
    if(from===catalog)return;
    from=catalog;
    const keys=list();
    for(const k of asked.keys())if(catalog[k]?.offer!==asked.get(k))asked.delete(k);
    if(keys.some(k=>!asked.has(k)))machine.send("roll");
    else if(!keys.length&&machine.state==="waiting")machine.send("settle");
    if(keys.length)next();
  }
  function ask(key,again=false){
    const r=catalog[key],choice=decideInput("offer",{waiting:machine.state==="waiting"&&!!r?.offer,
      busy:desk.trade.state!=="idle"||desk.input.state!=="idle"||desk.carry.state!=="idle"||!!document.querySelector("dialog[open]"),
      asked:asked.get(key)===r?.offer,again});
    if(choice==="wait"){clearTimeout(timer);timer=setTimeout(next,300)}
    if(choice!=="ask")return choice;
    asked.set(key,r.offer);
    const settle=yes=>{
      if(!game.takeAim(r.uid,yes).ok){notify(L.invalid);return false}
      refreshAll();return true;
    };
    review(L.aim.title+" · "+txt.names[r.id],[key],L.aim.old+aimText(r.aim)+"\n"+L.aim.new+aimText(r.offer),
      L.aim.take,()=>settle(true),null,{alternatives:[[L.aim.keep,()=>settle(false)]]});
    return choice;
  }
  function next(){
    clearTimeout(timer);timer=0;
    const key=list().find(k=>asked.get(k)!==catalog[k].offer);
    if(key)ask(key);
  }
  return {count,ask};
})();
