// 一个逻辑桌面拥有一个引擎实例。名称仅在注册边界映射，运行时按整数分派。
function createRegistry(binary){
  const bytes=Uint8Array.from(atob(binary),c=>c.charCodeAt(0));
  const wasm=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  const definitions=new Map(), listeners=new Set();
  let next=0,sealed=false;
  function defineMachine(name,graph){
    if(sealed||definitions.has(name))throw Error("duplicate or sealed: "+name);
    const states=Object.keys(graph),events=new Map(),key=definitions.size;
    if(!wasm.define(key,states.length))throw Error(name);
    for(const [from,row] of Object.entries(graph)){
      for(const [event,to] of Object.entries(row)){
        if(!events.has(event))events.set(event,events.size);
        if(!wasm.edge(key,states.indexOf(from),events.get(event),states.indexOf(to)))throw Error(name+"."+event);
      }
    }
    definitions.set(name,{states,events,key});
  }
  function seal(){
    if(!wasm.seal())throw Error("Invalid state graph");
    sealed=true;
  }
  function bind(name){
    const def=definitions.get(name),id=++next;
    if(!def||!wasm.bind(def.key,id))throw Error("Invalid machine "+name);
    return Object.freeze({id,name,get state(){return def.states[wasm.state(id)]},
      send(event){return dispatch([this,event])},dispose(){return wasm.dispose(id)}});
  }
  function dispatch(...batch){
    const ops=batch.map(([m,event])=>[m,definitions.get(m.name)?.events.get(event)]);
    if(ops.some(([m,e])=>e==null||!m.state))return false;
    for(const [m,e] of ops)wasm.stage(m.id,e);
    if(!wasm.dispatch())return false;
    if(listeners.size)for(const fn of listeners)fn(batch.map(([m,event])=>({name:m.name,id:m.id,event,state:m.state})));
    return true;
  }
  return {defineMachine,seal,bind,dispatch,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}};
}
