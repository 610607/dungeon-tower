function rimIndex(v,uv,touch=false){
  if(!v.stack||v.back||v.dim||v.fold.t>.04||v.open||v.turn>.04)return -1;
  const ratio=v.mode==="open"?W/2:144;
  const x=(uv.u-.5)*ratio;
  const bottom=(1-uv.v)*v.pos.h;
  if(bottom>(touch?21:Math.max(13,v.pos.w/13)))return -1;
  const count=v.stack.length;
  for(let i=0;i<count;i++){
    const dx=x-rimX(i,count,1);
    if(Math.abs(dx)<= (touch?18:14.5))return i*3+clamp(1+Math.round(dx/markGap),0,2);
  }
  return -1;
}

function renderSocketPeek(now,dt,peek,peekPanel,board,line){
  const panel=peekPanel,{body,pos,speed,paper,texture}=panel;
  if(peek)panel.last=peek;
  if(!panel.last)return false;
  const {view,index}=panel.last;
  const group=Math.floor(index/3),p=view.pos;
  const w=Math.min(leafWidth,board.clientWidth-16),h=w*leafHeight/leafWidth;
  const right=p.x+p.w/2+12,left=p.x-p.w/2-12;
  const side=right+w<board.clientWidth-6?1:left-w>6?-1:0;
  const below=!side&&p.y-p.h/2<h+14&&p.y+p.h/2+h+40<board.clientHeight;
  const x=side>0?right:side<0?left-w:clamp(p.x-w/2,8,board.clientWidth-w-8);
  const y=side?clamp(p.y+p.h/2-h,6,board.clientHeight-h-8):
    below?p.y+p.h/2+10:Math.max(8,p.y-p.h/2-h-10);
  const target=peek?1:0,old=pos.t;
  if(reduced)pos.t=target;
  else{
    body.target=view.body.target;
    body.resize(pos,speed,{t:target},dt*.8);
    const travel=(pos.t-old)*70;
    body.step(now,0,.5,.5,side*travel,side?0:(below?1:-1)*travel);
  }
  const progress=clamp(pos.t,0,1);
  if(!peek&&progress<.006){paper.hidden=true;panel.last=null;return false}
  if(panel.key!==panel.last){
    const pages=view.stack.map((_,i)=>line(view,i));
    panel.paint(view.card,"leaf",false,{index:group,pages,inspect:true,fine:panel.last.fine,lit:index,rune:panel.last.rune,preview:panel.last.rune?index:-1});
    panel.key=panel.last;
  }
  const offset=(progress-1)*48;
  paper.hidden=false;
  const pad=12;
  CardKit.present.layout.socket(paper,w,h,pad,progress,x,y,side,offset,below,body.tilt);
  CardKit.present.draw(paper.getContext("2d"),texture,body,pad,w,h,Math.ceil(w+2*pad)*2,Math.ceil(h+2*pad)*2,false);
  return Math.abs(target-pos.t)>.002||body.deformed||Math.abs(body.angle)>.002;
}

function fineSlot(aim,x,board){
  const last=aim.view.stack.length*3-1;
  const left=x<aim.x;
  const room=left?aim.x-6:board.clientWidth-6-aim.x;
  const steps=left?aim.index:last-aim.index;
  const pitch=clamp(room/Math.max(1,steps),11,25);
  const cursor=aim.index+(x-aim.x)/pitch;
  if(Math.abs(cursor-aim.current)>.62)aim.current=clamp(Math.round(cursor),0,last);
  return aim.current;
}

// 调用者只提供当前指针下的牌和实际可用孔位。孔位序号始终按卡面顺序。
function createSocketInteraction(){
  const paper=document.createElement("canvas"),texture=document.createElement("canvas");
  paper.className="socketLeaf";paper.hidden=true;document.body.append(paper);
  const panel={paper,texture,paint:painter(texture),body:CardKit.body({}),pos:{t:0},speed:{t:0}};
  const screen=document.documentElement;
  let peek,frame,last=0;
  function draw(now){
    frame=0;
    const more=renderSocketPeek(now,clamp((now-last)/1000,.002,.036),peek,panel,screen,(v,i)=>v.stack[i]);
    last=now;
    if(more)frame=CardKit.present.frame(draw);
  }
  function show(hit,rune){
    if(!hit&&!peek)return;
    if(hit&&peek&&peek.node===hit.node&&peek.index===hit.index&&peek.rune===rune&&peek.fine===hit.fine)return;
    peek=hit?{...hit,rune}:null;
    if(!frame)frame=CardKit.present.frame(draw);
  }
  function locate(node,item,x,y,touch,aim,margin=0){
    const r=node.getBoundingClientRect();
    const pos={x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};
    const view={pos,card:item.card,stack:item.pages,body:node.motion?.layers[0].body||panel.body,
      mode:node.motion?"station":"open",fold:{t:0}};
    const uv={u:(x-r.left)/r.width,v:(y-r.top)/r.height};
    // 容器和底边使用相同的 CSS 像素格。旋转回正时，指针与 DOMRect 可能在同一格内相差小数。
    if(Math.floor(y)>Math.floor(r.bottom+margin)&&!aim?.fine)return null;
    let index;
    const stage=CardPhysics.stage;
    if(stage){
      const fine=aim?.node===node&&aim.fine&&Math.abs(y-r.bottom)<32;
      const ratio=view.mode==="open"?W/2:144;
      [index]=stage.solve(0,"hit",[x,y,(uv.u-.5)*ratio,r.bottom,item.pages.length,+!!touch,
        uv.v,node.slotRows?(node.rowRadius||19)/itemHeight(node):0,+!!fine,aim?.x||0,aim?.index||0,
        aim?.current||0,screen.clientWidth,r.width,...(node.slotRows||[])]);
      if(fine)aim.current=index;
    }else{
      index=node.slotRows?node.slotRows.findIndex(row=>Math.abs(uv.v-row)<(node.rowRadius||19)/itemHeight(node)):
      rimIndex(view,uv,touch);
      if(aim?.node===node&&aim.fine&&Math.abs(y-r.bottom)<32)index=fineSlot(aim,x,screen);
    }
    if(index<0)return null;
    const line=item.pages[Math.floor(index/3)][index%3];
    return {node,index,view,line,fine:!!aim?.fine};
  }
  const itemHeight=n=>W*n.height/n.width;
  function landing(hit){
    const {pos:p,stack,mode}=hit.view,i=hit.index;
    const rows=hit.node.slotRows;
    if(rows)return {x:p.x-p.w*.36,y:p.y+(rows[i]-.5)*p.h,w:p.w*.106,socket:true};
    const scale=p.w/(mode==="open"?W/2:144);
    return {x:p.x+scale*rimX(Math.floor(i/3),stack.length,i%3),y:p.y+p.h/2-3*scale,w:7*scale,socket:true};
  }
  return {locate,show,landing};
}
