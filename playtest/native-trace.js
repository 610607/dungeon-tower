// 仅供单独的诊断轮次注入。同步调用的墙钟时间不等于 GPU 时间。
// 用浏览器相邻动画回调界定样本，不抓图、不等待栅栏。
module.exports=function installTrace(){
  const clock=()=>performance.now();
  let row=null;
  function wrap(target,key,category){
    const fn=target[key];
    if(!fn)return;
    target[key]=function(...args){
      if(!row)return fn.apply(this,args);
      const start=clock();
      try{return fn.apply(this,args)}
      finally{
        row[category]+=clock()-start;
        row[category+"Calls"]++;
      }
    };
  }
  const gl=WebGL2RenderingContext.prototype;
  for(const name of ["texImage2D","texSubImage2D","texImage3D","texSubImage3D"])wrap(gl,name,"upload");
  for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"])wrap(gl,name,"draw");
  for(const name of ["bufferData","bufferSubData"])wrap(gl,name,"buffer");
  for(const name of ["drawImage","putImageData","getImageData"])wrap(CanvasRenderingContext2D.prototype,name,"copy");
  wrap(gl,"readPixels","copy");
  window.__nativeMeasure=(tick,layout,stepUs,layoutUs,actorUs,cacheUs,field,stock,reuse=false)=>{
    if(!row)return;
    row.samples.push({tick,layout,stepUs,layoutUs,actorUs,cacheUs,field,stock,reuse});
  };
  let attached=false;
  const fresh=()=>({samples:[],beforeDecode:0,decode:0,decodedBytes:0,parse:0,drain:0,drainCalls:0,state:0,stateCalls:0,upload:0,uploadCalls:0,draw:0,drawCalls:0,buffer:0,bufferCalls:0,
    copy:0,copyCalls:0,tick:0,tickCalls:0,snapshot:0,snapshotCalls:0});
  window.traceWindow={
    attach(game){
      // step() queues fixed steps. drainFx() flushes these together before live() reads state.
      wrap(game,"drainFx","drain");
      // Measure only the battle view, or the state getter on the old build. No save payload or decoded text is retained.
      let reading=null;
      const decode=TextDecoder.prototype.decode,parse=JSON.parse;
      TextDecoder.prototype.decode=function(...args){
        if(reading===null)return decode.apply(this,args);
        const start=clock();
        row.beforeDecode+=start-reading;
        row.decodedBytes+=args[0].byteLength;
        try{return decode.apply(this,args)}
        finally{row.decode+=clock()-start}
      };
      JSON.parse=function(...args){
        if(reading===null)return parse.apply(this,args);
        const start=clock();
        try{return parse.apply(this,args)}
        finally{row.parse+=clock()-start}
      };
      const measureRead=fn=>function(...args){
        if(!row)return fn.apply(this,args);
        const start=clock();
        reading=start;
        try{return fn.apply(this,args)}
        finally{reading=null;row.state+=clock()-start;row.stateCalls++}
      };
      if(game.battleView)game.battleView=measureRead(game.battleView);
      else{
        const state=Object.getOwnPropertyDescriptor(game,"state");
        if(!state?.get||!state.configurable)throw Error("no game state getter");
        Object.defineProperty(game,"state",{...state,get:measureRead(state.get)});
      }
    },
    begin(){
      if(!attached){
        wrap(window.TowerNative,"tick","tick");
        wrap(window.TowerNative,"snapshot","snapshot");
        attached=true;
      }
      row=fresh();
    },
    sample(){
      const result=row;
      row=fresh();
      return result;
    },
    stop(){row=null}
  };
};

if(require.main===module){
  const assert=require("node:assert/strict");
  const results=JSON.parse(require("node:fs").readFileSync(process.argv[2],"utf8"));
  const mean=(group,key)=>group.reduce((a,x)=>a+x[key],0)/group.length;
  console.log("|操作|本帧出现的调用|样本|超过 50 毫秒|平均帧间隔|纹理上传|绘制提交|缓冲上传|规则步与快照|画布回写或读回|");
  console.log("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|");
  for(const phase of ["idle","drag"]){
    const rows=results.flatMap(r=>{
      assert.equal(r.version,"native");
      const s=r[phase];
      assert.equal(s.trace.length,s.frames);
      return s.trace.map((row,i)=>({...row,ms:s.times[i],rules:row.tick+row.snapshot}));
    });
    assert(rows.some(r=>r.tickCalls)&&rows.some(r=>r.drawCalls),"未观测到规则步或绘制");
    assert(!rows.some(r=>r.copyCalls),"发生画布读回或回写");
    for(const [label,group] of [["全部",rows],["规则步",rows.filter(x=>x.tickCalls)],
      ["绘制且无规则步",rows.filter(x=>!x.tickCalls&&x.drawCalls)],
      ["无绘制且无规则步",rows.filter(x=>!x.tickCalls&&!x.drawCalls)],
      ["纹理上传",rows.filter(x=>x.uploadCalls)],["慢帧",rows.filter(x=>x.ms>50)]]){
      if(!group.length)continue;
      const values=["ms","upload","draw","buffer","rules","copy"].map(k=>mean(group,k).toFixed(3));
      console.log(["",phase==="drag"?"拖动":"静置",label,group.length,group.filter(x=>x.ms>50).length,...values,""].join("|"));
    }
  }

  // Godot may process zero or multiple updates between browser callbacks.
  if(results.some(r=>r.idle.trace.some(t=>t.samples?.length))){
    console.log("\n### Godot 更新耗时（毫秒）及缓存请求次数\n");
    console.log("|操作|更新类型|次数|规则步至数据更新|重新布局或移动|卡牌推进|请求缓存耗时|战场请求|仓库请求|");
    console.log("|---|---|---:|---:|---:|---:|---:|---:|---:|");
    for(const phase of ["idle","drag"]){
      const samples=results.flatMap(r=>r[phase].trace.flatMap(t=>t.samples));
      assert(samples.some(t=>t.tick),"未测到 Godot 规则步");
      for(const [label,tick,layout] of [["规则步重排",true,true],["规则步复用",true,false],
        ["其他重排",false,true],["其他更新",false,false]]){
        const group=samples.filter(t=>t.tick===tick&&t.layout===layout);
        if(!group.length)continue;
        const values=["stepUs","layoutUs","actorUs","cacheUs"].map(k=>(mean(group,k)/1000).toFixed(3));
        console.log(["",phase==="idle"?"静置":"拖动",label,group.length,...values,
          group.filter(t=>t.field).length,group.filter(t=>t.stock).length,""].join("|"));
      }
    }
  }

  if(results.some(r=>r.idle.trace.some(t=>t.drainCalls))){
    console.log("\n### 浏览器端规则步分项（毫秒）\n");
    console.log("|操作|样本|推进与事件均值|读取局面均值|规则步均值|最慢规则步|同帧推进与事件|同帧读取局面|");
    console.log("|---|---:|---:|---:|---:|---:|---:|---:|");
    for(const phase of ["idle","drag"]){
      const group=results.flatMap(r=>r[phase].trace.filter(t=>t.tickCalls));
      assert(group.every(t=>t.drainCalls===t.tickCalls&&t.stateCalls===t.tickCalls));
      const peak=group.reduce((a,b)=>a.tick>b.tick?a:b);
      const values=["drain","state","tick"].map(k=>mean(group,k));
      values.push(peak.tick,peak.drain,peak.state);
      console.log(["",phase==="idle"?"静置":"拖动",group.length,...values.map(v=>v.toFixed(3)),""].join("|"));
    }
  }

  if(results.some(r=>r.idle.trace.some(t=>t.decodedBytes))){
    console.log("\n### 读取局面细分（毫秒）\n");
    console.log("|操作|样本|返回字节均值|解码前|解码|解析|其余合并等|");
    console.log("|---|---:|---:|---:|---:|---:|---:|");
    for(const phase of ["idle","drag"]){
      const group=results.flatMap(r=>r[phase].trace.filter(t=>t.stateCalls));
      assert(group.every(t=>t.decodedBytes>0&&t.stateCalls===1));
      const values=["beforeDecode","decode","parse"].map(k=>mean(group,k));
      values.push(mean(group,"state")-values.reduce((a,b)=>a+b,0));
      console.log(["",phase==="idle"?"静置":"拖动",group.length,Math.round(mean(group,"decodedBytes")),...values.map(v=>v.toFixed(3)),""].join("|"));
    }
  }
}
