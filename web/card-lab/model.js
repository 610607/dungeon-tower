// 无页面、坐标和 DOM 依赖。位置只在 places 保存一次，镶入的牌仍有原身份。
class CardTable {
  constructor(cards,containers=[]) {
    this.cards=new Map(cards.map(c=>[c.id,c]));
    this.slots=new Map([["hand",{accepts:"store"}]]);
    for(const {key,accepts,count} of containers)
      for(let i=0;i<count;i++)this.slots.set(key+"/"+i,{key,accepts,index:i});
    this.places=new Map();
    for(const c of cards){
      this.places.set(c.id,"hand");
      if(c.slots)for(let page=0;page<= (c.pages?.length||0);page++){
        for(const slot of c.opened||c.slots)
          this.slots.set(this.place(c.id,page,slot),{owner:c.id,page,slot,accepts:"socket"});
      }
    }
    this.reset();
  }
  reset(){this.source=null;this.target=null}
  at(place){
    if(place==="hand")return null;
    for(const [id,p] of this.places)if(p===place)return id;
    return null;
  }
  accepts(id,to){
    const c=this.cards.get(id),s=this.slots.get(to);
    if(!s||!c?.abilities.includes(s.accepts))return false;
    for(let owner=s.owner;owner;owner=this.slots.get(this.places.get(owner))?.owner)
      if(owner===id)return false;
    return true;
  }
  plan(id,to){
    const from=this.places.get(id),other=this.at(to);
    if(from===to||!this.accepts(id,to)||other&&!this.accepts(other,from))return null;
    return {id,from,to,other};
  }
  commit(plan){
    if(!plan)return false;
    const {id,from,to,other}=plan;
    if(this.places.get(id)!==from||this.at(to)!==other||!this.plan(id,to))return false;
    this.places.set(id,to);
    if(other)this.places.set(other,from);
    this.reset();
    return true;
  }
  pickCard(id){
    if(!this.cards.get(id)?.abilities.includes("socket"))return false;
    if(this.target)return this.commit(this.plan(id,this.target));
    this.source=this.source===id?null:id;
    return false;
  }
  pickSlot(to){
    if(!this.slots.get(to)?.owner)return false;
    if(this.source)return this.commit(this.plan(this.source,to));
    this.target=this.target===to?null:to;
    return false;
  }
  release(to){return !!this.slots.get(to)?.owner&&this.commit(this.plan(this.at(to),"hand"))}
  place(id,page,slot){return [id,...(page?[page]:[]),slot].join("/")}
  line(id,page=0){
    const c=this.cards.get(id);
    const line=page?c.pages[page-1]:c;
    return c.slots.map((slot,i)=>{
      const place=this.place(id,page,slot), rune=this.cards.get(this.at(place));
      return {place,slot,open:this.slots.has(place),rune,text:rune?.effects[i]??line.effects[i]};
    });
  }
}
if(typeof module!=="undefined")module.exports=CardTable;
