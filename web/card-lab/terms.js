// 一行读成短话：pos 0 效果、1 目标、2 时机。mob 不给就是符文本身，不知道会镶在谁身上。
function effectScale(v){
  const scale=1+((v||1)-1)*txt.tierStep;
  return {times:n=>Math.round(n*scale*10)/10,layers:n=>Math.max(1,Math.round(n*scale))};
}
function effect(id,v,pos,mob,full=false){
  if(!id||id==="pulse")return pos!==2?txt.lineText.empty:txt.lineText[mob==null?"when_pulse":mob?"when_none_mob":"when_none_item"];
  if(pos===1)return aimText(id,true);
  const a=DATA.affixes.find(x=>x.id===id),scale=effectScale(v);
  const times=n=>scale.times(n)+"×",layers=scale.layers;
  if(!a){
    const r=DATA.rare_defs.find(x=>x.id===id);
    return (txt.lineText["rare_"+id]||id).replace("{n}",r?.nth||(r?.elem?times(r.n||1):layers(r?.n||1)));
  }
  const event=a.fam==="event";
  const which=pos===2?(event?"when_event":"when_state"):
    event?"do_event":a.elem==="gold"?"do_gold":a.elem?"do_hit":"do_tag";
  return (full&&txt.line?.[which]||txt.brief[which]).replace("{ev}",pos===2?txt.whenEv[id]:txt.events[id])
    .replace("{tag}",txt.names[id]).replace("{elem}",txt.elements[a.elem])
    .replace("{n}",a.elem?times(a.n||1):layers(a.n||1));
}
// 只比较文字实际采用的倍率或层数。固定次数和舍入后相同的效果不显示差额。
function termAmount(slot){
  const def=DATA.affixes.find(x=>x.id===slot.id)||DATA.rare_defs.find(x=>x.id===slot.id);
  if(!def||def.nth||def.fam==="event")return null;
  const amount=effectScale(slot.v);
  return def.elem?amount.times(def.n||1):amount.layers(def.n||1);
}
function aimText(id,brief){
  const a=DATA.aims.find(x=>x.id===id);
  return ((brief?txt.aim:txt.aimFull)[id]||txt.lineText.empty).replace("{foe}",txt.lineText.foe_adv).replace("{n}",a?.n||1);
}
// 牌面与展开标题共用，定稿版和整桌版都从同一份本地化规则取词。
function unitBase(r,card){
    if(!["skeleton","fox","snow_wolf","brazier","spikes"].includes(r.id)){
      const def=DATA[r.kind+"s"].find(o=>o.id===r.id);
      const say=def?.say?.[0],ops=say?.do||def?.fx||[];
      const when=txt.say["at_"+say?.at+(say?.self?"_self":"")]||txt.events[say?.at]||numberText(txt.every,def?.cd||DATA.balance.item_cd_s);
      const target=(say?.who==="self"?ops.some(o=>o.raise)?L.fallenMob:L.self:txt.say["who_"+say?.who]??txt.floorAll)+(say?.if?" · "+title("tags",say.if):"");
      const describe=o=>o.tag?txt.brief.do_tag.replace("{tag}",txt.names[o.tag]).replace("{n}",o.n||1):
        o.hit?txt.fx.hit.replace("{tag}",txt.elements[o.hit]).replace(o.n==null?"{n} ":"{n}",o.n??""):o.if?txt.fx.if.replace("{cond}",title("tags",o.if))+o.then.map(describe).join(" · "):
        o.emit?txt.brief.do_event.replace("{ev}",txt.events[o.emit]):o.stun?numberText(txt.fx.stun,o.stun):o.base_x?numberText(txt.fx.base_x,o.base_x):
        o.eat?numberText(txt.brief.eat,o.n).replace("{tag}",txt.names[o.eat]):
        o.raise?numberText(txt.fx.raise,o.raise):o.sac?numberText(txt.fx.sac,o.sac):"";
      card.base=[when.replace(/，$/,""),target,ops.map(describe).filter(Boolean).join(" · ")||"—"];
    }
    if(r.id==="skeleton")card.base=[L.down,L.killer,numberText(L.blade,DATA.mobs.find(m=>m.id===r.id).say[0].do[0].n)];
    if(r.id==="spikes")card.base=[numberText(txt.every,DATA.balance.item_cd_s),txt.floorAll,numberText(L.blade,DATA.items.find(m=>m.id===r.id).fx[0].n)];
    return card.base;
}
function unitSummary(r,card){
    const [when,who,value]=card.base;
    const fmt=L.rail;
    let first=fmt.sentence.replace("{when}",when).replace("{who}",who.replace(/^对/,""));
    let second=value;
    if(r.id==="snow_wolf")first=fmt.wolfAttack;
    if(r.id==="fox"){first=fmt.foxAttack;second=fmt.again.replace("{value}",value)}
    if(r.id==="ghoul"||r.id==="altar")first=fmt.eventPart.replace("{when}",when);
    if(r.id==="skeleton"||r.id==="spikes")second=fmt.damage.replace("{value}",value);
    const parts=who.split(" · ");
    if(parts.length===2)first=r.kind==="mob"?fmt.hitWhen.replace("{condition}",parts[1]):
      fmt.eventPart.replace("{when}",when)+parts[1]+"，";
    card.summary=[first,fmt.resultPart.replace("{value}",second.replace(/。$/,""))];
    return card.summary;
}
