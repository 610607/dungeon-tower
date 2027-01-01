// Pure sprite source. Godot owns playback time, filtering, placement and composition.
async function nativeDolls([packed,roster,atlases]){
  function unpack(value){
    const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")));
  }
  const lib=await unpack(packed).json();
  const party=createParty48(roster,...await Promise.all(atlases.map(async s=>new Uint8Array(await unpack(s).arrayBuffer()))));
  function visitor(unit,seed,role){
    const look=party.identity(unit,seed);
    if(look)return party.uniform(look,role)||look;
  }
  const rig=companyRig({},roster,lib,Skeleton48.solve,paint48,null);
  const cast=lib.cast.filter(x=>x.group!=="court"),guards=lib.cast.filter(x=>x.group==="court");
  const member=(i,gear)=>({company:i,hair:cast[i].id,outfit:cast[i].id,gear,cape:"none",hat:"none",role:"visitor"});
  function base(g,o){
    const from=g.BOSSES[o.id]?.from;
    if(from)return member(((o.visitorId||o.uid)-1)%cast.length,from);
    if(rig.defenders.includes(o.id)&&(g.BOSSES[o.id]||o.id==="skeleton"||g.formOf(o)?.human))return rig.defender(o.id);
    return null;
  }
  function wardrobe(g,o,changes,u){
    const start=base(g,o);
    if(!start)return null;
    const kind=g.BOSSES[o.id]?"boss":"mob",key=kind==="mob"&&g.formIdOf(o)||"base";
    const side=guards.some(x=>x.id===start.hair)?guards:cast;
    const choices={
      outfit:side.map(x=>[x.id,x.dress]),hair:side.map(x=>[x.id,x.hair]),
      hat:["none","pin","cap"].map(x=>[x,x==="none"?u.dress_none:u["hat_"+x]]),
      cape:["none","court","moon","sun","dusk","pine"].map(x=>[x,u["cape_"+x]]),
      gear:[["none",u.dress_none],...roster.map(([id,,name])=>[id,name])]
    };
    if(!choices.gear.some(([v])=>v===start.gear))choices.gear.unshift([start.gear,u.dress_own]);
    const look={...start};
    for(const [k,options] of Object.entries(choices)){
      const value=changes[k]??o.costumes?.[key]?.[k];
      if(options.some(([v])=>v===value))look[k]=value;
    }
    function apply(reset){
      const unit=kind==="boss"?g.findBoss(o.uid):g.findMob(o.uid);
      if(!unit||unit.id!==o.id||(kind==="mob"&&g.formIdOf(unit)||"base")!==key)return {ok:false};
      const saved={...unit.costumes};
      const keys=Object.keys(choices);
      if(reset||keys.every(k=>look[k]===start[k]))delete saved[key];
      else saved[key]=Object.fromEntries(keys.map(k=>[k,look[k]]));
      return g.setCostumes(kind,o.uid,Object.keys(saved).length?saved:null);
    }
    return {choices,look,apply};
  }
  function equipped(g,o,u){
    if(!o.costumes)return;
    const key=g.BOSSES[o.id]?"base":g.formIdOf(o)||"base";
    if(o.costumes[key])return wardrobe(g,o,{},u)?.look;
  }
  return {base,visitor,portrait:look=>new Uint8Array(party.portrait(JSON.parse(look)).buffer),wardrobe,equipped,clips:lib.clips,
    crew:cast.map((x,i)=>({...x,look:member(i,["novice","priest","hunter","mage","knight","bounty"][i%6])})),
    pixels:(look,clip,frame)=>new Uint8Array(rig.render(JSON.parse(look),clip,frame).pixels.buffer)};
}
