// 详情和预览共用一份绘制状态。命中区从实际抽出的叶片读取。
function cardDetail({faceMachine,card,pages,expanded=false,reading=false,diff=[],onToggle}){
  const canvas=document.createElement("canvas"),paint=painter(canvas);
  const view={card,reading,body:CardKit.body(card),readLine:i=>pages[i],turn:0,spin:0,back:false};
  if(card.slots)view.stack=makeStack(card);
  const fold={t:+(expanded&&!!view.stack)},speed={t:0};
  let ready=false,last=performance.now(),frame=0,lit=-1,rune,manual=null;
  let stats={},travel=null;
  const speedIn={x:0,y:0,s:0},rest={x:0,y:0,s:1};
  canvas.slide=direction=>{
    if(reduced)return;
    travel={x:direction*canvas.offsetWidth*.24,y:0,s:.95};
    wake(false);
  };
  canvas.arrive=r=>{
    const dest=canvas.getBoundingClientRect();
    travel={x:r.left+r.width/2-dest.left-dest.width/2,y:r.top+r.height/2-dest.top-dest.height/2,s:r.width/dest.width};
    wake(false);
  };
  canvas.readingMode=value=>{
    if(!!view.reading===value)return;
    view.reading=value;
    wake();
  };
  canvas.hasSlots=!!view.stack;
  canvas.compare=result=>{
    const signature=JSON.stringify(result);
    if(canvas.compared&&canvas.signature===signature)return;
    canvas.compared=true;canvas.signature=signature;
    diff=result?.diff||[];
    stats={};
    for(const [key,value] of Object.entries(result?.stats||{})){
      if(value)stats[key]=value>0?"#84edb0":"#ff9987";
    }
    wake();
  };
  let dirty=true;
  function wake(redraw=true){
    dirty ||= redraw;
    if(!frame)frame=CardKit.frame(draw);
  }
  canvas.refresh=wake;
  function draw(now){
    frame=0;
    const dt=clamp((now-last)/1000,.002,.085);last=now;
    const side=CardKit.turn(view,dt,reduced);
    canvas.turning=Math.abs(+view.back-view.turn)>.001||Math.abs(view.spin)>.01;
    if(travel){
      view.body.resize(travel,speedIn,rest,dt*.75);
      if(Math.hypot(travel.x,travel.y,(1-travel.s)*100)<.15&&Math.hypot(speedIn.x,speedIn.y)<4)travel=null;
    }
    canvas.style.transform=(travel?"translate("+travel.x+"px,"+travel.y+"px) scale("+travel.s+") ":"")+"scaleX("+Math.abs(side)+")";
    if(!dirty&&!canvas.turning){
      if(travel&&canvas.isConnected)wake(false);
      return;
    }
    dirty=false;
    const target=manual??+(!!view.stack&&expanded);
    if(reduced)fold.t=target;
    else view.body.resize(fold,speed,{t:target},dt*.62);
    if(Math.abs(fold.t-target)<.002&&Math.abs(speed.t)<.05){fold.t=target;speed.t=0}
    const t=canvas.progress=clamp(fold.t,0,1);
    if(view.stack)advanceStack(view,t,dt,now);
    canvas.rowRadius=(view.geometry?.step||41)*.47;
    canvas.slotRows=t>.95&&!canvas.turning&&!view.back?view.geometry.centers.map(y=>y/view.geometry.height):null;
    paint(card,"open",side<0,{pages,unfold:t,lit,peek:lit,ready,preview:rune?lit:-1,rune,insetArt:true,reading:view.reading,diff,stats},view);
    canvas.style.setProperty("--shape",canvas.width/canvas.height);
    const painting=!!view.geometry?.moving||fold.t!==target||canvas.turning;
    if(canvas.isConnected&&(travel||painting))wake(painting);
  }
  canvas.resume=()=>{
    last=performance.now();travel=null;Object.assign(speedIn,{x:0,y:0,s:0});
    canvas.style.transform="";
    canvas.setPreview();wake();
  };
  canvas.setReady=value=>{ready=value;wake()};
  canvas.setPreview=(i=-1,g)=>{if(i!==lit||rune!==g){lit=i;rune=g;wake()}};
  canvas.disposeFace=()=>faceMachine?.dispose();
  canvas.flip=()=>{
    if(faceMachine&&!faceMachine.send("flip"))return;
    canvas.back=view.back=faceMachine?faceMachine.state==="back":!view.back;
    canvas.setAttribute("aria-label",view.back?card.name+" · "+txt.back:canvas.frontLabel);
    canvas.setPreview();wake();
  };
  canvas.foldTo=t=>{manual=clamp(t,0,1);wake()};
  canvas.setFold=next=>{if(manual==null&&expanded===next)return;manual=null;expanded=next;wake()};
  canvas.expand=next=>onToggle&&view.stack?onToggle(next):canvas.setFold(next);
  canvas.toggle=()=>view.back||!view.stack?canvas.flip():canvas.expand(!expanded);
  if(onToggle){canvas.tabIndex=0;canvas.setAttribute("role","button")}
  if(view.stack&&expanded)for(const leaf of view.stack)leaf.pos.y=leafRestY(view.stack.length,leaf.index,reading);
  draw(last);
  if(view.stack&&expanded)wake();
  return canvas;
}
