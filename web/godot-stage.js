// Godot 拥有表现帧。牌桌 iframe 和宿主共享同一个实例，规则时钟保持独立。
const TowerStage=window.TowerStage=(()=>{
  let accept,fail,serial=0,dispatch;
  const ready=new Promise((yes,no)=>{accept=yes;fail=no});
  const pending=new Set();
  const release=new FinalizationRegistry(id=>dispatch(id,"drop"));
  const counts={step:0,turn:0,resize:0,inertia:0,frames:0};
  const stage={
    counts,ready,marks:0,active:false,waiting:false,result:null,
    connectStage(fn,theme){stage.cardTheme=JSON.parse(theme);dispatch=fn;stage.active=true;accept()},
    request(fn){pending.add(fn);stage.waiting=true},
    frame(){
      stage.waiting=false;
      counts.frames++;
      const jobs=[...pending];pending.clear();
      const now=performance.now();
      for(const fn of jobs)fn(now);
    },
    body(owner){
      const id=++serial;
      release.register(owner,id);
      return id;
    },
    texture(){return ++serial},
    // 只编译一份交互图。传入的位集分别表示条件存在及条件为真。
    policy(programs){
      const table=new Map();
      for(const [name,rows] of programs){
        const keys=[...new Set(rows.flatMap(row=>row.terms.map(([key])=>key)))];
        if(keys.length>30)throw Error("Too many input facts "+name);
        const id=++serial,code=[];
        for(const row of rows){
          for(const [key,yes] of row.terms)code.push((keys.indexOf(key)+1)*(yes?1:-1));
          code.push(0);
        }
        stage.render(id,"policy",code);
        table.set(name,{keys,id,rows,cache:new Map()});
      }
      return (name,facts)=>{
        const program=table.get(name);
        if(!program)throw Error("Unknown decision "+name);
        const {keys,id,rows,cache}=program;
        let present=0,truth=0;
        for(let i=0;i<keys.length;i++){
          if(!Object.hasOwn(facts,keys[i]))continue;
          present|=1<<i;
          if(facts[keys[i]])truth|=1<<i;
        }
        counts.decide=(counts.decide||0)+1;
        // 仅缓存条件齐备的纯决策。保留缺失条件的短路报错。
        const complete=present===(1<<keys.length)-1;
        if(complete&&cache.has(truth)){
          counts.policyHits=(counts.policyHits||0)+1;
          return cache.get(truth);
        }
        stage.result=null;
        dispatch(id,"decide",present,truth);
        const row=stage.result;
        if(row<0)throw Error(name+" missing "+keys[-row-1]);
        if(!Number.isInteger(row)||row>=rows.length)throw Error("Invalid decision "+name);
        if(complete&&cache.size<256)cache.set(truth,rows[row].result);
        return rows[row].result;
      };
    },
    evict(id){dispatch(id,"evict")},
    render(id,op,data,pixels){
      counts[op]=(counts[op]||0)+1;
      stage.result=null;
      if(pixels)dispatch(id,op,new Float64Array(data),pixels);
      else dispatch(id,op,new Float64Array(data));
      if(stage.result!==true)throw Error("Godot 绘制失败 "+op);
      return canvas;
    },
    solve(id,op,args,events){
      counts[op]=(counts[op]||0)+1;
      stage.result=null;
      // 冲量恰在帧边界时，时间戳经 JSON 十进制往返可能晚一个子步。
      if(events?.length){
        for(const e of events)args.push(e.at,e.x,e.y,e.spin);
        dispatch(id,op,new Float64Array(args),JSON.stringify(events.map(e=>e.kind)));
      }else dispatch(id,op,new Float64Array(args));
      if(op==="inertia")return;
      if(stage.result===null)throw Error("Godot 未返回卡牌姿态 "+op);
      const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(stage.result)
        :Uint8Array.from(atob(stage.result),c=>c.charCodeAt(0));
      return new Float64Array(bytes.buffer);
    }
  };
  const canvas=document.getElementById("godot-stage");
  // 无 WebGL2 的设备保留 Canvas 和原始求解器，不在半程换引擎。
  if(!Engine.isWebGLAvailable(2)){
    stage.reason="WebGL2 unavailable";
    accept();
    return stage;
  }
  const engine=new Engine({canvas,executable:"tower",canvasResizePolicy:0,focusCanvas:false,persistentPaths:[]});
  engine.startGame().catch(fail);
  ready.catch(error=>{canvas.after(document.createTextNode(String(error)))});
  return stage;
})();
