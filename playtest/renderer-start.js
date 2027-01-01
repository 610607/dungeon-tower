// 本机 HTTP 单文件启动。绕过 Playwright 的大文件协议传输，缓存文件字节但每轮重建浏览器上下文。
// 阶段按 Performance 时间原点计时。并行加载会重叠，不能把列直接相加。
const assert=require("node:assert/strict");
const fs=require("node:fs"),http=require("node:http"),crypto=require("node:crypto");
const path=require("node:path");
const {chromium}=require("playwright");

async function measure(browser,url,build,round){
  const p=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  p.on("pageerror",error=>errors.push(String(error)));
  try{
    await p.addInitScript(()=>{
      if(window!==top)return;
      const marks=window.startMarks={};
      if(WebAssembly.instantiateStreaming){
        const stream=WebAssembly.instantiateStreaming;
        WebAssembly.instantiateStreaming=(...args)=>{
          const first=marks.begin===undefined;
          if(first)marks.begin=performance.now();
          return stream(...args).then(result=>{
            if(first)marks.end=performance.now();
            return result;
          });
        };
      }
      const observer=new MutationObserver(()=>{
        if(!document.querySelector("#card-table"))return;
        marks.table=performance.now();
        observer.disconnect();
      });
      observer.observe(document,{childList:true,subtree:true});
    });
    await p.goto(url,{waitUntil:"domcontentloaded"});
    const frame=await(await p.waitForSelector("#card-table")).contentFrame();
    await frame.waitForSelector("#grid>*");
    const marks=await p.evaluate(()=>({...window.startMarks,ready:performance.now(),
      response:performance.getEntriesByType("navigation")[0].responseEnd}));
    const mode=await frame.evaluate(()=>cardGPU.stats.mode);
    assert.equal(mode,build.mode);
    assert.deepEqual(errors,[]);
    if(mode==="godot")assert(marks.end>=marks.begin);
    const ms=n=>n==null?"":n.toFixed(1);
    return [build.name,round,mode,build.bytes.length,ms(marks.response),ms(marks.begin),
      ms(marks.end),ms(marks.end-marks.begin||null),ms(marks.table),ms(marks.ready),build.hash];
  }finally{await p.close()}
}

async function main(){
  const [dir,previous]=process.argv.slice(2);
  assert(dir,"需要验收目录");
  const candidates=[["PixiJS","pixi",path.join(dir,"before.html")],
    ...(previous?[["上版 Godot","godot",previous]]:[]),["当前 Godot","godot",path.join(dir,"godot.html")]];
  const builds=candidates.map(([name,mode,file])=>{
    const bytes=fs.readFileSync(file);
    return {name,mode,bytes,hash:crypto.createHash("sha256").update(bytes).digest("hex")};
  });
  const inputs=JSON.parse(fs.readFileSync(path.join(dir,"inputs.json"),"utf8"));
  assert.equal(builds[0].hash,inputs["before.html"]);
  assert.equal(builds.at(-1).hash,inputs["godot.html"]);
  const server=http.createServer((req,res)=>{
    const build=builds.find((_,i)=>req.url==="/"+i);
    if(!build||req.method!=="GET"){res.writeHead(404);res.end();return}
    res.writeHead(200,{"content-type":"text/html; charset=utf-8","cache-control":"no-store",
      "content-length":build.bytes.length});
    res.end(build.bytes);
  });
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    await new Promise((resolve,reject)=>server.once("error",reject).listen(0,"127.0.0.1",resolve));
    const origin="http://127.0.0.1:"+server.address().port;
    const rows=[["版本","轮次","后端","文件字节","响应结束 ms","引擎编译开始 ms","引擎编译结束 ms",
      "流式实例化 ms","牌桌挂载 ms","检测到仓库 ms","单文件 SHA-256"]];
    const rounds=Number(process.env.ROUNDS||2);
    assert(Number.isInteger(rounds)&&rounds>0);
    for(let i=0;i<rounds;i++){
      const order=[...builds.keys()];
      if(i%2)order.reverse();
      for(const index of order){
        const row=await measure(browser,origin+"/"+index,builds[index],i+1);
        console.log(row.slice(0,-1).join(" "));
        rows.push(row);
      }
    }
    fs.writeFileSync(path.join(dir,"startup.csv"),"\ufeff"+rows.map(r=>r.join(",")).join("\n")+"\n");
  }finally{server.close();await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
