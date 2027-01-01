// 详情和预览共用一份绘制状态。命中区从实际抽出的叶片读取。
function cardDetail({foil=false,allowFoil=()=>true,visual,faceMachine,card,pages,expanded=false,reading=false,diff=[],onToggle}){
  const canvas=document.createElement("canvas"),paint=painter(canvas);
  const glint=foil&&CardKit.present.enabled;
  let angle=null;
  if(glint){
    canvas.addEventListener("pointermove",e=>{
      if(!allowFoil()||reduced||e.buttons||canvas.progress>0)return;
      const r=canvas.getBoundingClientRect();
      angle=clamp((e.clientX-r.left)/r.width,0,1)*.6+.2;CardKit.present.after(updateFoil);
    });
    canvas.addEventListener("pointerleave",()=>{angle=null;CardKit.present.after(updateFoil)});
  }
  const view={card,reading,body:CardKit.body(card),readLine:i=>pages[i],turn:0,spin:0,back:false};
  if(card.slots)view.stack=makeStack(card);
  const fold={t:+(expanded&&!!view.stack)},speed={t:0};
  let ready=false,last=performance.now(),frame=0,lit=-1,rune,manual=null;
  let stats={},slip=0,slipIndex=-1;
  let flow=visual?.editing||visual?.busy()?0:1;
  canvas.phraseAt=(x,y)=>{
    if(!canvas.slotRows||!visual||flow<=.55||view.reading)return -1;
    const r=canvas.getBoundingClientRect(),px=(x-r.left)*W/r.width,py=(y-r.top)*canvas.height/r.height;
    return canvas.seals.findIndex(p=>p&&Math.abs(py-p.y)<18&&px>=p.left-4&&px<=p.left+p.width+4);
  };
  const motion=CardKit.present.detail(canvas,view.body,assets.rail);
  canvas.slide=direction=>{if(motion.slide(direction))wake(false)};
  canvas.arrive=(r,velocity,time)=>{
    if(motion.arrive(r,velocity))last=time;
    wake(false);
  };
  canvas.readingMode=value=>{
    if(!!view.reading===value)return;
    view.reading=value;
    wake();
  };
  canvas.hasSlots=!!view.stack;
  let markStart=null;
  canvas.compare=result=>{
    const signature=JSON.stringify(result);
    if(canvas.compared&&canvas.signature===signature)return;
    canvas.compared=true;canvas.signature=signature;
    diff=result?.diff||[];
    const layout=result?.layout;
    // 方向变化只刷新标记，不能重置叶片的位置、速度或符文轨迹。
    markStart=!reduced&&expanded&&view.layout&&layout&&view.layout.base!==layout.base?performance.now():null;
    view.layout=layout;
    view.ordered=layout&&view.stack?[...view.stack].sort((a,b)=>layout.terms[a.index].row-layout.terms[b.index].row):null;
    canvas.termLayout=layout;
    canvas.setAttribute("aria-label",layout?[canvas.frontLabel,...layout.terms.map(t=>t.label).filter(Boolean)].join(" · "):canvas.frontLabel);
    stats={};
    for(const [key,value] of Object.entries(result?.stats||{})){
      if(value)stats[key]=value>0?"#84edb0":"#ff9987";
    }
    wake();
  };
  let dirty=true;
  function wake(redraw=true){
    dirty ||= redraw;
    if(!frame)frame=CardKit.present.frame(draw);
  }
  canvas.refresh=wake;
  // 只有单牌正面响应指针，收回或切换基准后不补播扫光。
  function updateFoil(){
    if(!allowFoil()||!canvas.isConnected||!CardKit.present.enabled||reduced||expanded||
      canvas.progress>0||manual>0||view.back||canvas.turning||source>=0)angle=null;
    CardKit.present.foil(canvas,angle);
  }
  function draw(now){
    frame=0;
    const folding=fold.t>0&&fold.t<1;
    const dt=clamp((now-last)/1000,.002,assets.rail&&!folding ? .04 : .085);last=now;
    const side=CardKit.present.turn(view,dt,reduced);
    canvas.turning=Math.abs(+view.back-view.turn)>.001||Math.abs(view.spin)>.01;
    motion.paint(now,dt,side);
    if(!dirty&&!canvas.turning){
      if(motion.moving&&canvas.isConnected)wake(false);
      return;
    }
    dirty=false;
    const target=manual??+(!!view.stack&&expanded);
    if(reduced)fold.t=target;
    else view.body.resize(fold,speed,{t:target},dt*(assets.rail ? .58 : .62));
    if(Math.abs(fold.t-target)<.001&&Math.abs(speed.t)<.04){fold.t=target;speed.t=0}
    const t=canvas.progress=clamp(fold.t,0,1);
    if(view.stack)advanceStack(view,t,dt,now);
    canvas.rowRadius=(view.geometry?.step||41)*.47;
    const {phase,landed}=view.geometry?.reveal??runePresentation(t);
    canvas.rimActive=target===0&&phase==="rim";
    const settled=()=>view.stack.every((leaf,i)=>{
      const goal=leafRestY(view.layout?.count??view.stack.length,view.layout?.terms[i].row??i,view.reading);
      return Math.abs(leaf.pos.y-goal)<spacing/4;
    });
    const canSocket=phase==="leaf"&&target===1&&!canvas.turning&&!view.back&&(landed??settled());
    canvas.slotRows=canSocket?view.geometry.centers.map(y=>y/view.geometry.height):null;
    const echo=canvas.isConnected?visual?.echo(now):null;
    const goal=visual&&!view.reading&&!visual.editing&&!ready&&lit<0&&!echo&&!visual.busy()?1:0;
    flow=!visual||reduced?goal:flow+clamp(goal-flow,-dt*5,dt*5);
    canvas.flow=flow;
    const shown=source<0?pages:pages.map((page,i)=>page.map((line,j)=>
      3*i+j!==source?line:{...line,rune:null,text:returning?line.text:"…"}));
    const displaced=rune&&visual&&pages[Math.floor(lit/3)]?.[lit%3]?.rune;
    if(!displaced||slipIndex!==lit)slip=0;
    slipIndex=lit;
    if(displaced)slip=reduced?1:Math.min(1,slip+dt*8);
    canvas.drawnRunes=[];
    const markStep=markStart==null?8:Math.round(8*clamp((now-markStart)/165,0,1));
    if(markStep===8)markStart=null;
    paint(card,"open",side<0,{visual,slip,echo,markStep,layout:view.layout,flow:Math.round(flow*40)/40,returnIndex:returning?source:-1,returnCard:returning,pages:shown,source,unfold:t,lit,peek:lit,ready,preview:rune?lit:-1,rune,insetArt:!assets.rail,reading:view.reading,diff,stats},view);
    if(glint)CardKit.present.after(updateFoil);
    CardKit.present.layout.shape(canvas);
    if(visual&&view.stack){
      canvas.seals=view.stack.flatMap((leaf,i)=>(leaf.texture.seals||[null,null,null]).map(p=>p&&({...p,y:p.y+view.geometry.leaves[i].y})));
      visual.fold?.(canvas,t);
    }
    const painting=markStart!=null||displaced&&slip<1||flow!==goal||!!echo||!!view.geometry?.moving||fold.t!==target||canvas.turning;
    if(canvas.isConnected&&(motion.moving||painting))wake(painting);
  }
  canvas.resume=()=>{
    last=performance.now();motion.reset();
    CardKit.present.layout.stack.offset(canvas);
    canvas.setPreview();wake();
  };
  let source=-1,returning=null;
  canvas.setOrigin=(index=-1,r=null)=>{
    if(source!==index||returning!==r){source=index;returning=r;wake()}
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
  canvas.toggle=()=>assets.rail&&!view.stack?undefined:view.back||!view.stack?canvas.flip():canvas.expand(!expanded);
  if(onToggle){canvas.tabIndex=0;canvas.setAttribute("role","button")}
  if(view.stack&&expanded)for(const leaf of view.stack)leaf.pos.y=leafRestY(view.stack.length,leaf.index,reading);
  draw(last);
  if(view.stack&&expanded)wake();
  return canvas;
}
