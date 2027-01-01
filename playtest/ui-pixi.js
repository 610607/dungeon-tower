// 用正式版后期档确认实际使用网格，不能让静默降级掩盖测试失败。
const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
const backend=process.argv.includes("--godot")?"godot":"pixi";
async function exercise(browser,mode){
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:mode==="quiet"?"reduce":"no-preference"});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(/INVALID_OPERATION|shader error|shader failed/i.test(m.text()))errors.push(m.text())});
  if(mode==="canvas")await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...args){
      return name.startsWith("webgl")?null:get.call(this,name,...args);
    };
  });
  await require("./open-table")(p);
  const f=await (await p.waitForSelector("#card-table")).contentFrame();
  await f.waitForSelector("#grid>*");
  assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
  const field=f.locator('#formation [data-kind=mob][data-pos="0"]');
  await f.waitForFunction(()=>cardGPU.stats.mode!=="starting");
  await field.waitFor();
  await p.waitForTimeout(800);
  assert.equal(await f.evaluate(()=>cardGPU.stats.mode),mode==="canvas"?"canvas":backend);
  if(mode===backend){
    // 同一纹理先复用，再变更内容。检查缓存失效、半透明粒子和局部裁切。
    assert(await f.evaluate(()=>{
      const make=()=>Object.assign(document.createElement("canvas"),{width:24,height:24});
      const tex=make(),target=make(),g=tex.getContext("2d"),dst=target.getContext("2d");
      const read=(x,y)=>Array.from(dst.getImageData(x,y,1,1).data).join();
      g.fillStyle="#ff0000";g.fillRect(0,0,24,24);
      const {hits,uploads,faces,direct,inPlace}=cardGPU.stats;
      CardKit.present.painted(tex,"open");
      CardKit.present.face(target,tex);
      if(read(3,3)!=="255,0,0,255"||cardGPU.stats.direct!==direct+1||
        cardGPU.stats.inPlace!==inPlace+1||cardGPU.stats.uploads!==uploads||cardGPU.stats.faces!==faces)return false;
      // 缩略牌清空边距，保留宿主的画布状态。
      const body=CardKit.body({}),blits=cardGPU.stats.blits;
      dst.globalAlpha=.5;
      if(!cardGPU.surface(dst,tex,body,2,8,8,2)||cardGPU.stats.blits!==blits+1||
         read(3,3)!=="0,0,0,0"||read(4,4)!=="255,0,0,255"||dst.globalAlpha!==.5)return false;
      dst.globalAlpha=1;
      // 独立纹理的网格输出。同尺寸重复采样命中缓存，更新纹理版本后应立即失效。
      const scaled=()=>cardGPU.surface(dst,tex,null,0,16,16);
      if(!scaled()||read(3,3)!=="255,0,0,255"||read(20,20)!=="0,0,0,0")return false;
      if(!scaled()||cardGPU.stats.hits!==hits+1||read(3,3)!=="255,0,0,255")return false;
      g.fillStyle="#0000ff";g.fillRect(0,0,24,24);CardKit.present.painted(tex,"station");
      if(!scaled()||read(3,3)!=="0,0,255,255")return false;
      CardKit.present.face(target,tex);
      if(read(20,20)!=="0,0,255,255")return false;
      dst.clearRect(0,0,24,24);dst.beginPath();dst.rect(0,0,10,10);dst.clip();dst.globalAlpha=.5;
      CardKit.present.pixels(dst,[[8,8,6,6,"#ffffff"]]);
      return Math.abs(dst.getImageData(9,9,1,1).data[3]-128)<=1&&read(11,11)==="0,0,0,0"&&cardGPU.stats.particles>0;
    }));
    const before=await field.getAttribute("data-key");
    await field.hover();await p.mouse.down();
    await p.mouse.move(178,420,{steps:10});
    await f.waitForFunction(()=>cardGPU.stats.meshes>0&&document.querySelector(".pixiOwner,.godotOwner")&&cardGPU.count>0);
    await p.keyboard.press("Escape");await p.mouse.up();
    await f.waitForFunction(()=>!cardGPU.count&&!document.querySelector(".pixiOwner,.godotOwner"));
    assert.equal(await field.getAttribute("data-key"),before);
  }
  await field.click();
  const face=f.locator("#read canvas").first();
  if(mode===backend){
    await f.waitForFunction(()=>desk.browse.state==="single"&&desk.motion.state==="rest");
    assert.equal(await f.evaluate(()=>cardGPU.stats.foils),0);
    await f.locator(".compareCards").click();
    await f.waitForFunction(()=>desk.browse.state==="pair"&&desk.motion.state==="rest");
    await face.hover();
    await f.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    assert.equal(await f.evaluate(()=>cardGPU.stats.foils),0);
    await p.mouse.click(5,500);
    await face.waitFor({state:"hidden"});
    await field.click();
  }
  await face.hover();
  if(mode===backend){
    await f.waitForFunction(()=>cardGPU.stats.foils>0&&cardGPU.count>0);
    await p.mouse.move(5,500);
    await f.waitForFunction(()=>!cardGPU.count);
    await face.hover();
    await f.waitForFunction(()=>cardGPU.count>0);
    await f.evaluate(()=>{
      const c=document.querySelector("#pixiCards")||parent.document.querySelector("#godot-stage");
      (c.getContext("webgl2")||c.getContext("webgl")).getExtension("WEBGL_lose_context").loseContext();
    });
    await f.waitForFunction(()=>cardGPU.stats.mode==="canvas"&&!cardGPU.count);
  }else assert.equal(await f.evaluate(()=>cardGPU.stats.foils),0);
  await p.mouse.click(5,500);
  await face.waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  await p.close();
  console.log("通过",mode);
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const mode of [backend,"quiet","canvas"])await exercise(browser,mode)}
  finally{await browser.close()}
})();
