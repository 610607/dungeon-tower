// UI 状态图是唯一输入。检查原解释器与 Godot 对整张判定表的返回值和短路错误。
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const p=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await require("./open-table")(p);
    const f=await (await p.waitForSelector("#card-table")).contentFrame();
    await f.waitForSelector("#grid>*");
    const result=await f.evaluate(()=>{
      const tables=interactionGraph.tables,ref=compileDecisions(tables);
      let tested=0;
      const start=parent.TowerStage.counts.decide;
      const run=(fn,name,facts)=>{
        try{return JSON.stringify([fn(name,facts)])}catch(e){return "error "+e.message}
      };
      for(const [name,rows] of Object.entries(tables)){
        const keys=[...new Set(rows.flatMap(([s])=>s==="*"?[]:s.split(" ").map(k=>k.replace(/^!/,""))))];
        const inputs=[{},...keys.map(k=>({[k]:true}))];
        const full=Object.fromEntries(keys.map(k=>[k,false]));
        for(const [s] of rows){
          const test={...full};
          if(s!=="*")for(const k of s.split(" "))test[k.replace(/^!/,"")]=!k.startsWith("!");
          inputs.push(test);
        }
        for(let n=0;n<Math.min(2**keys.length,512);n++){
          const bits=keys.length>9?Math.imul(0x9e3779b9,n):n;
          inputs.push(Object.fromEntries(keys.map((k,i)=>[k,!!(bits&(1<<i))])));
        }
        for(const facts of inputs){
          const want=run(ref,name,facts),got=run(decideInput,name,facts);
          if(got!==want)throw Error(JSON.stringify({name,facts,want,got}));
          tested++;
        }
      }
      return {tables:Object.keys(tables).length,tested,calls:parent.TowerStage.counts.decide-start};
    });
    assert.equal(result.calls,result.tested);
    assert.deepEqual(errors,[]);
    console.log(result);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
