// 仅诊断慢帧。将 V8 的单调时钟与牌桌时间原点对齐。不要将采样时间并入实战统计。
const fs=require("node:fs");
async function start(session,frame){
  await session.send("Profiler.enable");
  await session.send("Profiler.setSamplingInterval",{interval:1000});
  async function stamp(){
    const {metrics}=await session.send("Performance.getMetrics");
    return metrics.find(x=>x.name==="Timestamp").value*1000;
  }
  let offset,uncertainty=Infinity;
  for(let i=0;i<5;i++){
    const a=await stamp(),t=await frame.evaluate(()=>performance.now()),b=await stamp();
    if((b-a)/2<uncertainty){
      uncertainty=(b-a)/2;
      offset=(a+b)/2-t;
    }
  }
  await session.send("Profiler.start");
  return async (dir,round,trace)=>{
    const {profile}=await session.send("Profiler.stop");
    await session.send("Profiler.disable");
    fs.writeFileSync(dir+"/sample"+round+".cpuprofile",JSON.stringify(profile));
    const nodes=new Map(profile.nodes.map(n=>[n.id,n]));
    const parents=new Map();
    for(const n of profile.nodes)for(const child of n.children||[])parents.set(child,n.id);
    function describe(id){
      const {functionName:name,url,lineNumber}=nodes.get(id).callFrame;
      if(url.startsWith("wasm:"))return "Wasm";
      return name||("匿名函数@"+(lineNumber+1));
    }
    function label(id){
      const stack=[];
      for(let key=id;key&&stack.length<9;key=parents.get(key)){
        const entry=describe(key);
        if(entry!==stack.at(-1))stack.push(entry);
      }
      return stack.join(" ← ");
    }
    const rows=[];
    let ts=profile.startTime,idx=0;
    const samples=profile.samples.map((id,i)=>{
      ts+=profile.timeDeltas[i];
      return {at:ts/1000-offset,id};
    }).sort((a,b)=>a.at-b.at);
    for(const [frameIndex,f] of trace.entries()){
      if(f.dt<=50.5)continue;
      while(idx<samples.length&&samples[idx].at<f.at)idx++;
      const counts=new Map();
      let total=0;
      while(idx<samples.length&&samples[idx].at<f.at+f.dt){
        const name=label(samples[idx++].id);
        counts.set(name,(counts.get(name)||0)+1);total++;
      }
      const hot=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,12);
      rows.push({frameIndex,state:f.state,interval:f.dt,total,hot});
    }
    fs.writeFileSync(dir+"/slow"+round+".json",JSON.stringify({offset,uncertainty,rows},null,2));
  };
}
module.exports=start;
