// 隔离局面。扩充相同构筑的符文以测投影、可视挂载和首尾滚动，不改玩家存档。
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
      const p=await b.newPage({viewport,isMobile:viewport.width<500,hasTouch:viewport.width<500});
      const errors=[];p.on("pageerror",e=>errors.push(e.message));
      await p.goto(process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html?sample=1");
      await p.waitForSelector("#grid .tile");await p.waitForTimeout(800);
      for(const size of [500,1000,5000]){
        const result=await p.evaluate(async size=>{
          const count=Object.keys(catalog).length;
          game.edit(s=>{
            const pool=s.glyphs.slice(0,90);
            for(let i=count;i<size;i++)s.glyphs.push({...pool[i%pool.length],uid:10000+i});
          });
          mode="grid";kind="";query=defaults();catalog=null;
          const t=performance.now();refreshStore();
          const js=Math.round(performance.now()-t);
          await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
          const paint=Math.round(performance.now()-t);
          const keys=trail[0].node.keys;
          for(const node of [grid.lastElementChild,grid.firstElementChild]){
            node.scrollIntoView({block:"nearest"});
            await new Promise(r=>setTimeout(r,500));
            if(!node.motion||!node.querySelector("canvas"))throw Error("missing card after scroll");
          }
          return {size,js,paint,count:keys.length,tiles:grid.children.length,canvases:grid.querySelectorAll("canvas").length,cache:textures.size};
        },size);
        console.log(viewport.width,JSON.stringify(result));
        assert.equal(result.count,size);assert.equal(result.tiles,size);assert(result.canvases<100);
        assert.deepEqual(errors,[]);
      }
      await p.close();
    }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
