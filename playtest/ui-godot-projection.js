// 每个纹素携带自身坐标。以同一组位姿穿过逻辑扩容、物理分块和缩回。
const assert=require("node:assert/strict"),{chromium}=require("playwright");
async function samples(browser,path){
 const p=await browser.newPage({viewport:{width:390,height:844}});
 try{
 await p.route("http://localhost/**",r=>r.fulfill({path,contentType:"text/html"}));
 await p.goto("http://localhost/");
 const f=await (await p.waitForSelector("#card-table")).contentFrame();
 await f.waitForSelector("#grid>*");
 return await f.evaluate(async ()=>{
  const rows=[],texture=document.createElement("canvas");
  texture.width=144;texture.height=196;
  const tg=texture.getContext("2d"),d=tg.createImageData(144,196);
  for(const alpha of [false,true]){
    for(let y=0;y<196;y++)for(let x=0;x<144;x++)d.data.set([x,y,(x+y)%2*255,alpha?(x+y)%216+40:255],4*(x+144*y));
    tg.putImageData(d,0,0);
    texture.cardRevision=alpha?2:1;
    const b=CardKit.body({st:{ice:2}}),start=b.time;
    for(const [w,h,r] of [[43.1,58.6,2],[84,113.9,144/84],[144,196,1],[304,140,1],[90,122.1,1.2],[304,140,2],[43,58.5,2]]){
     const target=document.createElement("canvas");
     target.width=Math.ceil((w+20)*r);target.height=Math.ceil((h+20)*r);
     const g=target.getContext("2d");
     b.step(start+(rows.length+1)*16,1,.15,.2,21,5,1,1);
     if(!cardGPU.surface(g,texture,b,10,w,h,r))throw Error(cardGPU.stats.reason);
     const rgba=g.getImageData(0,0,target.width,target.height).data;
     if(!rgba.some((value,i)=>i%4===3&&value))throw Error("投影为空");
     rows.push(crypto.subtle.digest("SHA-256",rgba).then(hash=>({
       alpha,w,h,r,width:target.width,height:target.height,sha256:[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,"0")).join("")
     })));
    }
  }
  const particles=[],g=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
  for(let i=0;i<30;i++){
    g.clearRect(0,0,5,5);g.globalAlpha=(i+.3)/30;
    CardKit.present.pixels(g,[[0,0,3,2,"#ff773b"],[1,0,3,2,"#bd90ff"]]);
    particles.push([...g.getImageData(0,0,4,1).data]);
  }
  // 同一张透明纹理绑定三张不同的实体，连续两批用不同受力方向。
  // 比较整幅 RGBA，包含行间透明区，避免共享画布留下上一批内容。
  const sheets=Array.from({length:3},()=>{
    const c=document.createElement("canvas");
    c.width=328;c.height=164;
    const body=CardKit.body({st:{ice:2}});
    return {body,g:c.getContext("2d"),start:body.time};
  });
  const stage=parent.TowerStage,initial=stage?.counts.batchCopies||0,group=[];
  for(const tick of [1,2]){
    const paint=()=>sheets.forEach(({body,g,start},i)=>{
      body.step(start+tick*16,1,.22+i*.17,.4,12*i-9,tick===1?4:-4,1,1);
      if(!cardGPU.surface(g,texture,body,12,304,140,1))throw Error(cardGPU.stats.reason);
    });
    if(stage)cardGPU.batch(paint);else paint();
    for(const {g} of sheets){
      const data=g.getImageData(0,0,328,164).data;
      group.push(crypto.subtle.digest("SHA-256",data).then(h=>[...new Uint8Array(h)]));
    }
  }
  const copies=(stage?.counts.batchCopies||0)-initial;
  return {rows:await Promise.all(rows),group:await Promise.all(group),copies,particles,mode:cardGPU.stats.mode};
 });
 }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
   assert(process.env.BEFORE,"请设置 BEFORE 指向归档的 PixiJS 单文件");
   const before=await samples(browser,process.env.BEFORE);
   const after=await samples(browser,process.env.TABLE_HTML||"dist/embedded.html");
   assert.equal(before.mode,"pixi");
   assert.equal(after.mode,"godot");
   assert.equal(after.rows.length,14);
   assert.deepEqual(after.rows,before.rows);
   assert.deepEqual(after.particles,before.particles);
   assert.equal(after.copies,2);
   assert.deepEqual(after.group,before.group);
   console.log("透明卡合批 RGBA 一致",after.group.length);
   console.log("折痕与分块投影 RGBA 一致",after.rows.length,"粒子叠色",after.particles.length);
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
