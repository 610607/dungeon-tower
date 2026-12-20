// 同形 Glyph 样本。卡牌的 id 是牌桌内稳定键，只有 glyph.id 用于分堆。
const sampleState={glyphs:[
  {uid:101,id:"ice",v:4,t:4,talent:1},
  {uid:102,id:"ice",v:2,t:2,talent:2},
  {uid:103,id:"ice",v:5,t:5,talent:0},
  {uid:104,id:"ice",v:3,t:3,talent:1},
  {uid:105,id:"ice",v:6,t:6,talent:2},
  {uid:106,id:"ice",v:4,t:4,talent:0},
  {uid:201,id:"burn",v:3,t:3,talent:0},
  {uid:202,id:"burn",v:5,t:5,talent:1},
  {uid:203,id:"burn",v:2,t:2,talent:0},
  {uid:204,id:"burn",v:6,t:6,talent:1},
  {uid:205,id:"burn",v:4,t:4,talent:2},
  {uid:206,id:"burn",v:3,t:3,talent:2}
],mobs:[{uid:11,lines:[{when:{rune:{uid:301,id:"attack",v:3,t:3}}}]}]};
const glyphSamples=readGlyphs(sampleState);
const rankInk=["#c0bdcb","#6bd9a2","#72bcff","#c096ff","#ffc162","#ff8567"];
function glyphView(template,{key,glyph}){
  if(!txt.affixes[glyph.id])return {...template,id:key,glyph};
  const affix=txt.affixes[glyph.id],scale=1+((glyph.v||glyph.t||1)-1)*txt.tierStep;
  const values=[null,Math.round(affix.n*scale*10)/10,Math.round(affix.k*scale*10000)/100];
  const rank=glyph.t-1;
  return {...template,glyph,id:key,values,rank:txt.ranks[rank],ink:rankInk[rank],
    trait:txt.traits[glyph.talent],effects:txt[glyph.id].slice(2).map((s,i)=>numberText(s,values[i]))};
}
const specimen=templates.flatMap(c=>{
  const matches=glyphSamples.filter(entry=>entry.glyph.id===c.id);
  return matches.length?matches.map(entry=>glyphView(c,entry)):[c];
});
function mountSampleGlyphs(table){
  for(const {key,owner} of glyphSamples){
    if(!owner)continue;
    const gear=specimen.find(c=>c.uid===owner.uid);
    if(!gear||!table.commit(table.plan(key,table.place(gear.id,owner.page,owner.slot))))throw Error(key);
  }
}

let spread=null,loose=null;
function arrangeHand(small,widthLimit,limit,by){
  const piles=new Map();
  if(table.places.get(loose)!=="hand")loose=null;
  for(const v of small){
    const key=v.card.id===loose?v.card.id:v.card.glyph?.id||v.card.id;
    if(!piles.has(key))piles.set(key,[]);
    piles.get(key).push(v);
  }
  const fan=piles.get(spread);
  if(!fan||fan.length<2||focused)spread=null;
  titles.get("hand").textContent=spread?fan[0].card.name:txt.hand;
  const n=piles.size,mid=widthLimit/2;
  const width=Math.min(limit,(widthLimit-22)/(n+.28)),height=width*152/112;
  const gap=Math.min(20,(widthLimit-20-n*width)/Math.max(1,n-1));
  let i=0;
  for(const [key,group] of piles){
    const d=i++-(n-1)/2,center=mid+d*(width+gap);
    const open=key===spread;
    const count=group.length;
    const wide=Math.min(131,(widthLimit-24)/(1.25+.68*(count-1)),limit*1.12);
    const pitch=Math.min(wide*.86,(widthLimit-26-wide*1.22)/Math.max(1,count-1));
    group.forEach((v,j)=>{
      const k=j-(count-1)/2;
      v.pile={key,group,j,open};
      v.mode="small";
      if(open){
        const a=k*.065;
        v.z=8+j;
        v.dest=box(mid+k*pitch,by+(widthLimit<690?16:3)+k*k*2.4,wide,wide*152/112,a);
      }else{
        v.dim=!!spread;
        v.z=count-j+1;
        const depth=Math.min(j,4);
        v.dest=box(center+depth*1.7,by+(focused?0:9)+d*d*2-depth*3+(spread?height*.63:0),width,height,d*.045+depth*.018);
      }
    });
  }
}
function pilePose(v,dest){
  const pile=v.pile;
  if(!pile)return dest;
  const {group,j,open}=pile;
  if(!open){
    if(!j||hover!==group[0]||grab)return dest;
    return {...dest,x:dest.x+j*1.3,y:dest.y-j*1.4,a:dest.a+j*.019};
  }
  const picked=grab?.v||hover;
  if(picked?.pile?.group!==group)return dest;
  const diff=j-picked.pile.j;
  if(!diff)return {...dest,y:dest.y-12,a:dest.a*.45};
  const push=Math.sign(diff)/Math.abs(diff);
  return {...dest,x:dest.x+push*dest.w*.08,a:dest.a+push*.044};
}
function foldPile(){
  spread=null;hover=null;refresh();
}
function tapPile(v){
  if(!v.pile||focused)return false;
  if(v.pile.open){
    loose=v.card.id;foldPile();return true;
  }
  if(v.pile.group.length<2)return false;
  spread=v.pile.key;hover=null;refresh();return true;
}
function pileDrop(d){
  if(focused||!d.v.pile)return false;
  if(d.v.pile.open&&destination(d)==="hand"){
    loose=d.v.card.id;foldPile();return true;
  }
  if(d.v.card.id!==loose)return false;
  for(const v of views.values()){
    if(v.pile?.key!==d.v.card.glyph.id)continue;
    const p=v.pos;
    if(Math.abs(d.x-p.x)<p.w*.56&&Math.abs(d.y-p.y)<p.h*.56){
      loose=null;foldPile();return true;
    }
  }
  return false;
}
