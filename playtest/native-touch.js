// OUT 放截图，隔离存档。二倍屏触摸、新档、理牌、预设和横屏回归。
const assert=require("assert/strict"),fs=require("fs"),{chromium}=require("playwright");
assert(process.env.OUT,"OUT");fs.mkdirSync(process.env.OUT,{recursive:true});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  for(const late of [false,true]){
   const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2});
   const errors=[];
   p.on("pageerror",e=>errors.push(e.message));
   p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,140))});
   await p.route("http://localhost/**",r=>r.fulfill({path:process.env.NATIVE||"dist/index.html",contentType:"text/html"}));
   if(late)await p.addInitScript(raw=>{window.__nativeReview=g=>g.loadSave(raw,0)},fs.readFileSync("web/preview/late.save","utf8"));
   await p.goto("http://localhost/");
   await p.waitForFunction(late?()=>window.TowerNative?.frame>2:()=>window.TowerNative?.snapshot&&document.querySelector('canvas').width===780,null,{timeout:40000});
   await p.waitForTimeout(1600);
   console.log("screen",await p.evaluate(()=>[document.querySelector('canvas').width,document.querySelector('canvas').height,document.querySelectorAll("canvas,iframe").length]));
   const snap=async label=>{await p.waitForTimeout(700);await p.screenshot({path:process.env.OUT+"/"+label+".png",scale:"css"})};
   if(!late){await snap("fresh");assert.deepEqual(errors,[]);await p.close();continue}
   const state=()=>p.evaluate(()=>{TowerNative.probe("state");return JSON.parse(TowerNative.state)});
   // A hand card can still be in flight when the inventory has already changed.
   // Sample the live rectangle, including the final frame after layout stopped.
   const tap=async k=>{
     let s=await state();
     if(k.startsWith("hand/")){
       await p.waitForFunction(key=>{
         TowerNative.probe("state");
         const s=JSON.parse(TowerNative.state),r=s.boxes[key];
         return s.states.input==="idle"&&r&&r[1]>775&&r[2]>60&&r[3]>30;
       },k,{timeout:8000});
       s=await state();
     }
     assert(s.boxes[k],k);
     const [x,y,w,h]=s.boxes[k];
     assert(w>0&&h>0,k);
     await p.touchscreen.tap(x+w/2,y+h/2);
     await p.waitForTimeout(650);
     const next=await state();
     console.log(k,next.tab,next.focus,next.states.input,next.states.actions);
     return next;
   };
   const single=await tap("seat/mob:4366");assert.equal(single.focus.length,1);
   await p.touchscreen.tap(4,530);await p.waitForTimeout(650);assert.equal((await state()).focus.length,0);
   await tap("plans");await tap("snapshot/0");await snap("plans");await tap("plan/0");await tap("plan/0");
   await tap("sort");const key=(await state()).first;
   assert((await tap("grid/"+key)).hand.flat().includes(key));
   assert(!(await tap("hand/"+key)).hand.flat().includes(key));
   await tap("store");
   const cd=await p.context().newCDPSession(p);
   // Queue the whole swipe before waiting for acknowledgements. A busy renderer
   // can take longer than the long-press threshold to acknowledge touchStart.
   const swipe=[["touchStart",600],["touchMove",520],["touchMove",435],["touchMove",348],["touchEnd",0]];
   await Promise.all(swipe.map(([type,y])=>cd.send("Input.dispatchTouchEvent",{type,touchPoints:y?[{x:165,y}]:[]})));
   await p.waitForTimeout(900);console.log("scroll",(await state()).scroll);assert((await state()).scroll>0);
   await p.setViewportSize({width:1024,height:600});await snap("wide");
   console.log(errors.slice(0,5));assert.deepEqual(errors,[]);await p.close();
  }
 }finally{await b.close()}
})();
