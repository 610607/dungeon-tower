// 每个阵位和仓位是独立接收位置。下层符文仍用所属实例的编号寻址。
const lanes=[{key:"field",accepts:"deploy",count:2},{key:"bag",accepts:"store",count:3}];
const cells=new Map(),titles=new Map();
function prepareBoard(){
  for(const lane of [...lanes,{key:"hand",count:0}]){
    const label=element("h2","lane");label.textContent=txt[lane.key];
    titles.set(lane.key,label);
    for(let i=0;i<lane.count;i++){
      const id=lane.key+"/"+i,node=element("div","cell");
      node.dataset.place=id;
      cells.set(id,{node});
    }
  }
  board.querySelector("h1").textContent=txt.title;
  const exit=element("button","exit");
  exit.textContent="‹ "+txt.backToBoard;
  exit.onclick=closeFocus;
  board.onpointerdown=e=>{
    if(!grab&&e.target===board){
      if(spread)foldPile();
      else if(focused)closeFocus();
    }
  };
}
function positions(w,h){
  const unit=Math.min(1.35,(h-60)/755,(w-22)/476);
  const top=(h-unit*755)/2;
  const compact=w<690;
  const x=w/2;
  const fieldY=top+unit*155,bagY=top+unit*405;
  const handY=top+unit*654;
  board.classList.toggle("focused",focused);
  board.querySelector("h1").hidden=focused;
  board.querySelector("h1").style.top=Math.max(5,top/2-15)+"px";
  for(const [key,y] of [["field",fieldY-130*unit],["bag",bagY-125*unit],["hand",handY-93*unit]]){
    titles.get(key).style.top=(y-12)+"px";
  }
  for(const [key,cell] of cells){
    const s=table.slots.get(key),field=s.key==="field";
    const pos=cell.pos=box(x+(s.index-(field?.5:1))*unit*164,field?fieldY:bagY,144*unit,144*unit*152/112);
    Object.assign(cell.node.style,{left:pos.x-pos.w/2+"px",top:pos.y-pos.h/2+"px",width:pos.w+"px",height:pos.h+"px"});
    cell.node.classList.toggle("filled",!!table.at(key));
  }
  return {handY,unit,compact};
}
function cellAt(x,y){
  for(const [key,{pos:p}] of cells)
    if(Math.abs(x-p.x)<=p.w*.55&&Math.abs(y-p.y)<=p.h*.55)return key;
  return null;
}
function highlight(plan){
  for(const [place,{node}] of cells){
    node.classList.toggle("aim",plan?.to===place);
    node.classList.toggle("origin",plan?.from===place);
  }
}
