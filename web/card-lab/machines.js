// 交互图只在初始化时提交。输入和目标共享提交边界，比较与展开保持独立。
const decideInput=compileDecisions(interactionGraph.tables,typeof window!=="undefined"&&window.parent.TowerStage);
const desk=(()=>{
  const registry=createRegistry(graphBinary);
  for(const [name,graph] of Object.entries(interactionGraph.machines))registry.defineMachine(name,graph);
  registry.seal();
  const {bind,dispatch}=registry;
  const input=bind("input"),target=bind("target"),trade=bind("trade");
  const types=new Map();
  function registerCardType(kind,abilities){
    if(types.has(kind))throw Error("duplicate card type");
    types.set(kind,new Set(abilities));
  }
  for(const [kind,abilities] of Object.entries(interactionGraph.capabilities))registerCardType(kind,abilities);
  function supports(kind,ability){return !!types.get(kind)?.has(ability)}
  function expected(t){
    return interactionGraph.targetStates[interactionGraph.deferred.includes(t?.type)?"review":"direct"];
  }
  function feedback(t){
    const event=!t?null:t.type==="blocked"?"reject":expected(t)==="confirm"?"confirm":"accept";
    const steps=target.state==="none"?[]:[[target,"leave"]];
    if(event)steps.push([target,event]);
    if(steps.length)dispatch(...steps);
  }
  function end(){
    if(input.state!=="idle")dispatch([input,"end"],[input,"release"]);
    feedback(null);
  }
  const selection=bind("selection"),browse=bind("browse"),pile=bind("pile");
  const carry=bind("carry"),choice=bind("choice");
  const bindings={selection,trade,browse,pile,input,carry,choice};
  const transact=id=>interactionGraph.transact(registry,bindings,id);
  const gate=createTransactionGate({machine:trade,dispatch,
    ask:()=>selection.state==="carrying"?transact("askReview"):trade.send("ask"),
    cancel:()=>selection.state==="reviewing"?transact("cancelReview"):dispatch([trade,"cancel"],[trade,"ack"]),
    settled:()=>{if(selection.state==="reviewing")selection.send("resume")}
  });
  // 更新许可：不在允许的状态里更新，当场报错。
  function permit(machine,states,what){
    if(!states.includes(machine.state))throw Error("状态外的更新："+what+"（"+machine.name+" "+machine.state+"）");
  }
  function apply(id,source,t,run){
    if(gate.busy||!acceptTarget(id,source,t))return null;
    if(interactionGraph.deferred.includes(t.type))return run();
    return gate.write(run);
  }
  return {registry,input,carry,choice,target,trade,feedback,expected,end,gate,apply,stamp:targetStamp,accept:acceptTarget,write:gate.write,supports,registerCardType,
    selection,actions:bind("actions"),browse,pile,inspect:event=>interactionGraph.inspect(registry,bindings,event),layout:bind("layout"),focus:bind("focus"),
    gauges:bind("gauges"),loot:bind("loot"),leaf:bind("leaf"),unread:bind("unread"),offer:bind("offer"),page:bind("page"),motion:bind("motion"),dock:bind("dock"),permit};
})();

// 保存相对首行的位置。负值表示主动下拉，原生滚动坐标仍供命中和摊牌使用。
function createShelfRange(scroller,field){
  let inset=0;
  const covered=()=>field.hidden?0:inset;
  const fade=parseFloat(getComputedStyle(scroller).getPropertyValue("--hand-fade"))||0;
  function measure(){
    // 收起时保留已拉出的距离，下一次滚动结束只回收已离开视野的余量。
    // 新桌面将战场放在独立行，仓库滚动区始终从零开始。
    const next=host?.rail?0:field.hidden?Math.max(0,inset-scroller.scrollTop):field.offsetHeight+24;
    if(next===inset)return;
    const y=scroller.scrollTop-inset;
    const atStart=inset>0&&scroller.scrollTop===0;
    inset=next;
    CardKit.present.layout.inset(scroller,inset,atStart,y);
  }
  scroller.addEventListener("scrollend",()=>{if(field.hidden)measure()});
  return {measure,fade,get covered(){return covered()},get position(){return scroller.scrollTop-inset},
    set position(y){scroller.scrollTop=inset+Math.max(-covered(),y)}};

}

// 以布局根为单位合并环境变化，屏幕切换不重建牌桌。
function observeTable(){
  const layout=desk.layout;
  let frame=0;
  function flush(){
    frame=0;
    if(!layout.send("measure"))return;
    if(drag&&!drag.node.isConnected)finishDrag();
    sizeFocus();spread.layout();hidePreview();
    layout.send("publish");
  }
  function invalidate(){
    if(layout.state==="hidden")return;
    if(layout.send("invalidate")&&drag?.held){
      drag.geometryGuard={target:drag.target,x:drag.x,y:drag.pointerY};
      drag.socketAim=null;
    }
    if(!frame)frame=CardKit.present.frame(flush);
  }
  function fade(){
    shelf.parentElement.classList.toggle("more",shelf.scrollHeight-shelf.clientHeight-shelf.scrollTop>8);
  }
  const rangeObserver=new ResizeObserver(()=>{shelfRange.measure();spread.layout();fade()});
  rangeObserver.observe(formation);
  const overflow=new ResizeObserver(fade);
  overflow.observe(grid);overflow.observe(shelf);
  shelf.addEventListener("scroll",fade,{passive:true});
  const resize=new ResizeObserver(invalidate);
  resize.observe(shelf);
  for(const host of [window,window.visualViewport])host?.addEventListener("resize",invalidate);
  window.visualViewport?.addEventListener("scroll",invalidate);
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){finishDrag();sockets.show(null);layout.send("hide")}
    else{layout.send("show");invalidate()}
  });
  document.addEventListener("focusin",()=>desk.focus.send("enter"));
  document.addEventListener("focusout",()=>desk.focus.send("leave"));
}
// 牌桌拿到的局面接口：改局面的命令只在交易机“写入中”放行，别处调用当场报错。
// 实验入口的摆场命令（造一批来客、快进养伤）不是玩家操作，列在 lab 里。
function guardGame(raw){
  const lab=new Set(["encounterLab","restLab"]),cache=new Map();
  const check=(name,args)=>{
    // 预览只算不写：cardWork 带 preview 时核心不改局面。
    if(lab.has(name)||args[0]?.preview||desk.trade.state==="writing")return;
    throw Error("交易门外的写入："+name+"（交易机 "+desk.trade.state+"）");
  };
  return new Proxy(raw,{get(target,prop){
    if(prop==="unguarded")return target;
    const value=target[prop];
    if(typeof value!=="function")return value;
    if(!cache.has(prop))cache.set(prop,(...args)=>{
      const before=target.commandGuard;
      target.commandGuard=check;
      try{return value.apply(target,args)}finally{target.commandGuard=before}
    });
    return cache.get(prop);
  }});
}
