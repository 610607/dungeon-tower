const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
 const p=await b.newPage({viewport:{width:1240,height:790}});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 await p.goto(process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html?sample=1");await p.waitForSelector("#dock [data-entry='3']");await require("./hand-open")(p);await p.waitForTimeout(530);
 const pos=async i=>p.locator('#dock [data-entry="'+i+'"]').boundingBox();
 const a=await pos(0),t=await pos(1);
 await p.mouse.move(a.x+a.width/2,a.y+38);await p.mouse.down();
 await p.mouse.move(t.x+t.width/2,t.y+t.height-7,{steps:10});await p.waitForTimeout(420);
 assert.equal(await p.evaluate(()=>drag.target?.type),"socket");
 await p.setViewportSize({width:780,height:670});await p.waitForTimeout(500);await p.mouse.up();
 await p.waitForTimeout(650);
 assert.deepEqual(await p.evaluate(()=>[desk.input.state,desk.trade.state,hand.entries.length,catalog[hand.entries[0]].owner]),["idle","idle",4,null]);
 for(const width of [390,960,1200,1500,360]){
  await p.setViewportSize({width,height:width===1500?1200:844});await p.waitForTimeout(480);
  const info=await p.evaluate(()=>[desk.layout.state,document.body.scrollWidth,document.querySelector("#surface").classList.contains("more"),[...grid.children].filter(n=>n.motion&&n.motion.layers.some(l=>l.pos&&Math.abs(l.pos.w-n.offsetWidth)>2)).length]);
  const clipped=await p.evaluate(()=>shelf.scrollHeight>shelf.clientHeight+shelf.scrollTop+8);
  console.log(width,info);assert.deepEqual(info,["stable",width,clipped,0]);
  if(width===1500)assert.equal(clipped,false);
  if(width===360)assert.equal(clipped,true);
 }
 await p.locator(".traySwitch").click();await p.waitForTimeout(450);
 for(let i=0;i<5;i++)await p.locator(".traySwitch").click();
 assert.equal(await p.locator(".favorites").count(),0);
 assert.deepEqual(errors,[]);console.log("preview, resize, repeated disposal OK");
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
