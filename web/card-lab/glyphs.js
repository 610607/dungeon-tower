// 只读 Rust 序列化局面。手牌与孔位共用实例键，显示顺序不进入存档。
function readGlyphs({glyphs=[],mobs=[],items=[]}){
  const seen=new Set(),cards=[];
  function add(glyph,owner=null){
    if(!glyph)return;
    const key="glyph-"+glyph.uid;
    if(!glyph.uid||seen.has(key))throw Error(key);
    seen.add(key);
    cards.push({key,glyph,owner});
  }
  for(const g of glyphs)add(g);
  for(const gear of [...mobs,...items]){
    for(const [page,line] of (gear.lines||[]).entries()){
      for(const [i,slot] of ["effect","target","when"].entries()){
        const part=[line.do,line.cond,line.when][i];
        add(part?.rune,{uid:gear.uid,page,slot,pos:3*page+i});
      }
    }
  }
  return cards;
}
if(typeof module!=="undefined")module.exports=readGlyphs;
