// 每个牌桌一个会话。容器提供规则，不取得指针捕获或写入动画状态。
function createCardSession(runtime=null){
  const activations=new WeakMap(),views=new WeakMap(),containers=new Map();
  let active=null,landing=null;
  // 换位造成的 pointerenter 并不表示鼠标移向了新牌。
  function canHover(e){
    if(active||e.pointerType!=="mouse")return false;
    if(landing&&Math.hypot(e.clientX-landing.x,e.clientY-landing.y)<3)return false;
    landing=null;
    return true;
  }
  function registerView(node,ref){
    views.set(node,ref);
    return ()=>{views.delete(node);if(active?.node===node)cancel(active)};
  }
  // 每张交互牌只绑定一次。浏览、触控取消与键盘激活共用会话边界。
  function bind(node,ref,{down,move,up,cancel,activate}){
    const dispose=registerView(node,ref);activations.set(node,activate);
    const owns=e=>active?.node===node&&e.pointerId===active.id;
    const hover=node.onpointermove;
    node.oncontextmenu=e=>e.preventDefault();
    node.onclick=e=>{if(!e.detail&&!active)activate()};
    if(node.tagName==="CANVAS")node.onkeydown=e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();node.click()}
    };
    node.onpointerdown=e=>{if(!active&&e.isPrimary&&!e.button)down(e)};
    node.onpointermove=e=>{if(owns(e))move(e,active);else if(!active)hover?.(e)};
    node.onpointerup=e=>{if(owns(e))up(e,active)};
    node.onlostpointercapture=node.onpointercancel=e=>{if(owns(e))cancel()};
    return dispose;
  }
  function registerContainer(id,adapter){
    if(containers.has(id))throw Error("duplicate container "+id);
    containers.set(id,adapter);
    return ()=>{if(containers.get(id)===adapter)containers.delete(id)};
  }
  function begin(node,e,data){
    if(active||!views.has(node)||e.button||!e.isPrimary)return null;
    if(runtime&&(runtime.gate?.busy||!runtime.input.send("press")))return null;
    node.setPointerCapture(e.pointerId);
    landing=null;
    active={...data,node,id:e.pointerId,ref:views.get(node)};
    return active;
  }
  // 容器注册顺序不决定业务优先级。表内来源必须显式声明允许的目标。
  let routes=null;
  const extensions=new Map();
  // 新容器只在自己声明的独立区域生效，底边子目标始终在前。
  function extend(id,root,sources,adapter){
    if(active||[...extensions.values()].some(x=>root.contains(x.root)||x.root.contains(root)))
      throw Error("conflicting container");
    const dispose=registerContainer(id,adapter);
    const record={root,sources:new Set(sources)};
    extensions.set(id,record);
    return ()=>{
      if(extensions.get(id)!==record)return;
      if(active)throw Error("active gesture");
      extensions.delete(id);dispose();
    };
  }
  function setRoutes(classify,table){
    const plans=new Map();
    for(const [source,ids] of Object.entries(table)){
      if(ids.some(id=>!containers.has(id))||new Set(ids).size!==ids.length)
        throw Error("invalid container route "+source);
      plans.set(source,[...ids]);
    }
    routes=(d,point)=>{
      const source=classify(d),base=plans.get(source)||[];
      for(const [id,ext] of extensions){
        if(ext.root.contains(point))return [...base.filter(k=>containers.get(k)?.childTarget),
          ...(ext.sources.has(source)?[id]:[])];
      }
      for(const [id,ext] of extensions){
        if(ext.root.contains(d.node)&&ext.sources.has(source)&&containers.get(id).returns?.(point))
          return [...base.filter(k=>containers.get(k)?.childTarget),id];
      }
      return base;
    };
  }
  function resolve(d,point){
    if(!d||d!==active)return null;
    if(!point&&routes)return null;
    for(const id of routes?routes(d,point):containers.keys()){
      const target=containers.get(id)?.resolve(d,point);
      if(!target)continue;
      if(runtime?.accept&&target.type!=="blocked"&&!runtime.accept(id,d,target))
        return {type:"blocked",node:target.node,container:id};
      return {...target,container:id,stamp:runtime?.stamp?.(target)};
    }
    return null;
  }
  function equalTarget(a,b){
    return a?.node===b?.node&&a?.type===b?.type&&a?.container===b?.container&&
      a?.stamp===b?.stamp&&a?.at===b?.at;
  }
  function preview(d,point){
    if(!d||d!==active)return null;
    if(runtime?.layout.state && runtime.layout.state!=="stable")return d.target;
    let target=resolve(d,point);
    if(d.geometryGuard){
      const g=d.geometryGuard;
      if(Math.hypot(d.x-g.x,d.pointerY-g.y)>4)delete d.geometryGuard;
      else if(!equalTarget(g.target,target))target=null;
    }
    if(!equalTarget(d.target,target))runtime?.feedback(target);
    if(d.target?.container!==target?.container)containers.get(d.target?.container)?.leave?.(d);
    d.target=target;
    d.snap=target?.snap||null;
    containers.get(target?.container)?.preview?.(d,target);
    return target;
  }
  function settle(d){
    if(d!==active||!d)return;
    if(d.held&&!d.touch)landing={x:d.x,y:d.pointerY};
    active=null;runtime?.end();clearTimeout(d.timer);clearTimeout(d.peekTimer);
    containers.get(d.target?.container)?.leave?.(d);
    if(d.node.hasPointerCapture(d.id))d.node.releasePointerCapture(d.id);
  }
  function cancel(d){if(d&&active===d){settle(d);d.restore?.()}}
  function commit(d,point){
    if(!d||d!==active)return null;
    const t=resolve(d,point);
    if(runtime&&(runtime.layout.state!=="stable"||runtime.target.state!==(runtime.expected?.(t)||"ready")||
      !equalTarget(t,d.target)||!d.node.isConnected)){settle(d);return null}
    settle(d);
    if(!t||t.type==="blocked")return null;
    const result=apply(t.container,d,t);
    return result?{target:t,result}:null;
  }
  function apply(id,source,target){
    const run=()=>containers.get(id)?.commit(source,target);
    if(runtime?.apply)return runtime.apply(id,source,target,run);
    return runtime?runtime.write(run):run();
  }
  function activate(id,source,target){
    if(active||target?.type==="blocked")return null;
    return apply(id,source,target);
  }
  return Object.freeze({extend,bind,activate,activateView(node){if(!active&&views.has(node))activations.get(node)?.()},canHover,registerView,registerContainer,setRoutes,begin,resolve,preview,commit,cancel,settle,
    view:n=>views.get(n),get active(){return active}});
}
