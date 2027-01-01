// Workbench candidates are derived from inventory every time. Prices and
// eligibility are checked again by the Rust command when the player confirms.
function nativeWork(game,data,aimText,getRows,book) {
  function reserved(){
    const keys=new Set(book.plans.flatMap(p=>p.entries.filter(k=>!k.startsWith("ref:"))));
    for(const p of game.state.presets||[])for(const f of p?.floors||[]){
      for(const n of f.mobs||[])keys.add("mob:"+n);
      for(const n of f.items||[])keys.add("item:"+n);
      keys.add("boss:"+f.boss);
    }
    return keys;
  }
  function recipe(key){
    const row=getRows()[key];
    if(!row||row.kind!=="glyph")return {};
    if(row.offer)return {offer:aimText(row.offer,false),old:aimText(row.aim,false)};
    const [host,pos]=row.owner||[];
    const target=row.owner?game.findGear(host)?.lines?.[Math.floor(pos/3)]?.[["do","cond","when"][pos%3]]?.rune:game.findGlyph(row.uid);
    if(!target||target.uid!==row.uid||target.t>=game.tierMax())return {};
    const keep=reserved(),picks=[];
    for(const g of game.state.glyphs){
      if(g.uid===target.uid||g.lock||keep.has("glyph:"+g.uid)||![0,1].includes(target.t-g.t))continue;
      if(game.state.presets?.some(p=>p?.runes?.some(r=>r.glyph==null?r.id===g.id&&r.t===g.t:r.glyph===g.uid)))continue;
      picks.push({uid:g.uid,key:"glyph:"+g.uid,points:2-target.t+g.t+Number(g.id===target.id)});
    }
    picks.sort((a,b)=>b.points-a.points||a.uid-b.uid);
    return {picks,cost:data.balance.glyph_dust*target.t**2,need:data.balance.glyph_points};
  }
  function fill(op,candidates){
    const rows=getRows(),keep=reserved();
    const keys=candidates.filter(k=>rows[k]?.location==="bag"&&!keep.has(k)&&!rows[k].locked);
    if(op==="scrap"){
      const junk=keys.filter(k=>rows[k].junk&&rows[k].kind!=="boss");
      return junk.filter(k=>(rows[k].kind==="glyph")===(rows[junk[0]].kind==="glyph"));
    }
    for(const kind of ["mob","item"]){
      const need=game.cubeNeed(kind);
      for(let i=0;i<6;i++){
        const ids=new Set(game.cubeMergeable(i,kind).map(x=>x.uid));
        const match=keys.filter(k=>rows[k].kind===kind&&ids.has(rows[k].uid));
        if(need>0&&match.length>=need)return match.slice(0,need);
      }
    }
    return [];
  }
  return {recipe,fill,reserved};
}
