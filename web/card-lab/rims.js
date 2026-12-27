let peek=null,peekPanel;
function showPeek(view,index,rune,fine=false){
  if(index<0||!view){if(peek){peek=null;wake()}return}
  if(peek?.view===view&&peek.index===index&&peek.rune===rune&&peek.fine===fine)return;
  peek={view,index,rune,fine};wake();
}
function prepareRims(){
  const paper=element("canvas","peek"),texture=document.createElement("canvas");
  paper.hidden=true;
  peekPanel={paper,texture,paint:painter(texture),body:CardKit.body({}),pos:{t:0},speed:{t:0}};
  const controls=element("nav","rim-controls");
  const gallery=element("dialog","rim-gallery");
  const button=(parent,key,action)=>{
    const btn=document.createElement("button");
    btn.textContent=txt[key];btn.dataset.rim=key;
    btn.onclick=action;parent.append(btn);
    return btn;
  };
  button(controls,"compare",()=>gallery.showModal());
  gallery.addEventListener("cancel",e=>e.stopPropagation());
  {
    const title=document.createElement("h3");title.textContent=txt.compare;gallery.append(title);
    const grid=document.createElement("section");gallery.append(grid);
    const unit=table.cards.get("wolf");
    const colors=rankInk;
    for(const [r,rank] of txt.ranks.entries()){
      const sample={...unit,ink:colors[r],opened:unlockOrder.slice(0,assets.opened[r]),
        pages:unit.pages.slice(0,assets.groups[r]-1)};
      const rune=table.cards.get("glyph-101");
      const demo=new CardTable([sample,rune]);
      if(sample.opened.length)demo.commit(demo.plan(rune.id,demo.place(sample.id,0,"effect")));
      const pages=Array.from({length:assets.groups[r]},(_,i)=>demo.line(sample.id,i));
      const figure=document.createElement("figure"),canvas=document.createElement("canvas");
      const label=document.createElement("figcaption");
      label.textContent=rank;CardKit.present.layout.label(label,sample.ink);
      figure.append(canvas,label);grid.append(figure);
      painter(canvas)(sample,"station",false,{height:195,pages});
    }
  }
  button(gallery,"return",()=>gallery.close());
}
// 预览沿可用方向抽出。目标行变化只重绘纹理，不重置牌的速度。
function drawPeek(now,dt){
  return renderSocketPeek(now,dt,peek,peekPanel,board,(v,i)=>table.line(v.card.id,i));
}

// 刻线与展开后的词条指向同一孔位。固定词条可预览，但不接受符文。
function rimSlot(view,index){
  const c=view.card;
  return table.place(c.id,Math.floor(index/3),c.slots[index%3]);
}
function rimBox(view,index){
  const p=view.pos,scale=p.w/(view.mode==="open"?W/2:144);
  const x=rimX(Math.floor(index/3),view.stack.length,index%3);
  return box(p.x+x*scale,p.y+p.h/2-4*scale,7*scale,5*scale);
}
function directRim(d){
  for(const view of views.values()){
    if(!view.stack||view.dim)continue;
    const p=view.pos,bottom=p.y+p.h/2;
    if(Math.abs(d.x-p.x)>p.w/2||d.y>bottom+(d.touch?18:9))continue;
    const index=rimIndex(view,local(view,{clientX:d.x,clientY:d.y}),d.touch);
    if(index>=0)return {view,index,place:rimSlot(view,index)};
  }
}

// 初次落点保持与刻线一致。停稳后相对滑动，每次跨槽都留出回差。
function rimAt(d){
  const hit=directRim(d);
  if(!d.touch)return hit;
  const aim=d.aim;
  if(aim?.fine){
    const {view}=aim,p=view.pos;
    const dy=d.y-p.y-p.h/2;
    const available=d.x<aim.x?aim.index:view.stack.length*3-1-aim.index;
    const within=Math.abs(d.x-aim.x)<=25*(available+1);
    if(within&&dy>=-34&&dy<=30&&(!hit||hit.view===view)){
      fineSlot(aim,d.x,board);
      return {view,index:aim.current,place:rimSlot(view,aim.current)};
    }
  }
  if(!hit||aim?.fine||hit.view!==aim?.view||hit.index!==aim.index){
    d.aim=null;
    if(hit){
      const candidate=d.aim={...hit,current:hit.index,x:d.x};
      setTimeout(()=>{
        if(grab!==d||d.aim!==candidate)return;
        candidate.x=d.x;candidate.fine=true;wake();
      },155);
    }
  }
  return hit;
}
