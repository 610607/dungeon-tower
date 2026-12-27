// 横牌使用宿主局部坐标；整体拖动、弯曲和翻面由外层一起投影。
const leafWidth=304,leafHeight=140,spacing=41;
const readingLayout={height:704,leaf:248,spacing:76};
function stackHeight(count,t){
  return H+Math.max(0,count*150+94-H)*t;
}
function makeStack(card){
  return Array.from({length:card.pages.length+1},(_,i)=>{
    const texture=document.createElement("canvas"),paper=document.createElement("canvas");
    return {body:CardKit.body(card),pos:{y:232,a:0},speed:{y:0,a:0},
      texture,paint:painter(texture),paper,index:i};
  });
}
function leafRestY(count,index,reading=false){
  return reading?(count===1?268:80)+readingLayout.leaf/2+(readingLayout.leaf+10)*index:
    count===1?352:150+150*index;
}
function advanceStack(v,t,dt,now){
  const count=v.layout?.count??v.stack.length;
  const lh=v.reading?readingLayout.leaf:leafHeight,step=v.reading?readingLayout.spacing:spacing;
  const base=v.reading?readingLayout.height:H;
  const height=v.reading?base+((count===1?276:84)+count*(lh+10)-base)*t:stackHeight(count,t);
  const cover=base+((count===1?262:74)-base)*t;
  let moving=false;
  const centers=[],leaves=[];
  // 折页按展示行排布，几何和符文仍以原下标寻址。
  let front;
  for(const leaf of v.ordered||v.stack){
    const {pos,speed,body,index}=leaf;
    const row=v.layout?.terms[index].row??index;
    const end=leafRestY(count,row,v.reading);
    const target={y:232+(end-232)*t,a:(index%2?1:-1)*.042*4*t*(1-t)};
    const old=pos.y;
    const mounted=v.readLine(index).map(row=>row.rune?.id);
    if(!reduced&&leaf.mounted&&t>.9){
      const slot=mounted.findIndex((id,j)=>id&&id!==leaf.mounted[j]);
      if(slot>=0)body.inertia(0,-95,.12,(slot+1)/4);
    }
    leaf.mounted=mounted;
    body.target=v.body.target;
    if(reduced)Object.assign(pos,target);
    else{
      body.resize(pos,speed,target,dt*(.95-row*.14));
      body.step(now,0,index%2?.66:.34,.3,0,pos.y-old);
    }
    const active=Math.abs(speed.y)>.1||Math.abs(pos.y-target.y)>.01||
      Math.abs(speed.a)>.001||Math.abs(pos.a-target.a)>.0002||body.deformed||Math.abs(body.angle)>.001;
    moving ||= active;
    const y=active?pos.y:target.y,a=active?pos.a+body.tilt:0;
    const nodes=body.profile(leafWidth),k=(43-8)/leafWidth*(nodes.length-1);
    const j=Math.floor(k),bend=nodes[j].y+(nodes[j+1].y-nodes[j].y)*(k-j);
    const edge=front?Math.max(cover,front.y+lh/2-117*Math.sin(front.a)+front.bend):cover;
    front=leaves[index]={y,a,bend:active?bend:0,active,edge};
    for(let j=-1;j<=1;j++)centers[index*3+1+j]=y+j*step;
  }
  v.geometry={lh,step,base,height,cover,leaves,centers,moving};
}
function drawStack(g,v,state){
  const geo=v.geometry,leafHeight=geo.lh;
  // 主卡已绘制。依次把每张牌压在上一张背面，遮挡由不透明牌面决定。
  g.save();
  g.globalCompositeOperation="destination-over";
  for(const leaf of v.ordered||v.stack){
    const {index,texture,paper,body}=leaf;
    const {y,a,active}=geo.leaves[index];
    if(y+leafHeight/2+12<geo.cover)continue;
    const room=y+leafHeight/2-geo.leaves[index].edge;
    const reveal=clamp(Math.min((room-85)/42,(state.unfold-.56)/.30),0,1);
    const inkStep=Math.round(16*reveal*reveal*(3-2*reveal));
    const key=JSON.stringify([state.layout?.terms[index],state.layout?.terms[index].label?state.markStep:0,inkStep,state.flow,state.returnCard?.uid,state.echo,leafHeight,state.source,state.pages[index],state.ready,state.preview,state.lit,state.rune?.id,state.rune?.uid,state.insetArt,state.diff]);
    if(leaf.key!==key){
      leaf.paint(v.card,"leaf",false,{...state,index,inkStep,reading:v.reading});
      leaf.key=key;
    }
    let source=texture,pad=0;
    if(active&&body.deformed){
      pad=12;
      // 子卡本身就是像素纹理。按最终显示密度分配中间画布。
      const density=g.canvas.clientWidth*devicePixelRatio>W?2:1;
      CardKit.present.draw(paper.getContext("2d"),texture,body,pad,leafWidth,leafHeight,
        density*(leafWidth+2*pad),density*(leafHeight+2*pad),false,density);
      source=paper;
    }
    g.save();
    g.translate(W/2,y);g.rotate(a);
    g.drawImage(source,-leafWidth/2-pad,-leafHeight/2-pad,leafWidth+2*pad,leafHeight+2*pad);
    g.fillStyle="#06041999";g.fillRect(-leafWidth/2+5,-leafHeight/2+6,leafWidth-10,leafHeight-1);
    g.restore();
  }
  g.restore();
}
