// 布局底座（godot/table/base）在正式入口里的回归：三档排布、真点击和触屏拖动、推近和返回、焦点和滚动位置。
//   node playtest/native-stage.js        OUT 填目录时存截图
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,".."),out=process.env.OUT;
const SIZES={phone:[390,844,2,0],narrow:[955,624,1,1],desktop:[1280,800,1,2]};
const late=fs.readFileSync(path.join(root,"web/preview/late.save"),"utf8");

async function run(browser,name){
  const [width,height,dpr,tier]=SIZES[name],phone=tier===0,errors=[];
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:phone});
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error"||/SCRIPT ERROR/.test(m.text()))errors.push(m.text().slice(0,300))});
  await p.route("http://localhost/**",r=>r.fulfill({path:process.env.NATIVE||path.join(root,"dist/index.html"),contentType:"text/html"}));
  await p.addInitScript(raw=>{window.__nativeReview=g=>{if(!g.loadSave(raw,0))throw Error("late.save")}},late);
  await p.goto("http://localhost/");
  await p.waitForFunction(()=>window.TowerNative?.frame>2,null,{timeout:60000});
  const read=()=>p.evaluate(()=>{TowerNative.probe("stage","state");return JSON.parse(TowerNative.stage)});
  // 输入要过一拍才进引擎：隔 100 毫秒两次都停着才算停。
  const rest=async()=>{
    const limit=Date.now()+15000;
    await p.waitForTimeout(100);
    for(let calm=0;;){
      const s=await read();
      calm=s.busy?0:calm+1;
      if(calm>1)return s;
      assert(Date.now()<limit,"切换没停");
      await p.waitForTimeout(100);
    }
  };
  const shot=async n=>{if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,`${name}-${n}.png`)})}};
  const hit=(s,f)=>{const c=s.list.find(f);assert(c,"找不到控件");return [(c.box[0]+c.box[2]/2)/dpr,(c.box[1]+c.box[3]/2)/dpr]};
  const tap=async at=>{if(phone)await p.touchscreen.tap(...at);else await p.mouse.click(...at);return rest()};
  // 露出来的控件：不出界、不叠字、不截字、手机上够大。
  const audit=s=>{
    assert.equal(s.tier,tier);
    const seen=s.list.filter(c=>c.box[1]+c.box[3]>c.clip[1]&&c.box[1]<c.clip[1]+c.clip[3]);
    assert(seen.length>5,"页面太空");
    for(const c of seen){
      const tag=`${name} ${s.title} ${c.kind}“${c.text}”`;
      assert(c.box[0]>=-.5&&c.box[0]+c.box[2]<=width*dpr+.5||c.nav,tag+" 出界");
      assert(!c.cut,tag+" 截字");
      if(phone&&c.kind==="Button")assert(c.box[3]/dpr>=44,tag+" 太小");
      for(const v of c.box.slice(0,2))assert(Math.abs(v-Math.round(v))<.02,tag+" 没对齐屏幕像素");
    }
    for(let i=0;i<seen.length;i++)for(let j=i+1;j<seen.length;j++){
      const [a,b]=[seen[i],seen[j]].map(c=>{const y=Math.max(c.box[1],c.clip[1]),x=Math.max(c.box[0],c.clip[0]);
        return [x,y,Math.min(c.box[0]+c.box[2],c.clip[0]+c.clip[2])-x,Math.min(c.box[1]+c.box[3],c.clip[1]+c.clip[3])-y]});
      const w=Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]),h=Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]);
      assert(!(w>1&&h>1),`${name} ${s.title} 叠在一起：${seen[i].text} × ${seen[j].text}`);
    }
  };
  await p.evaluate(()=>TowerNative.probe("stage","open"));
  let s=await rest();
  assert.equal(s.depth,1);audit(s);await shot("list");
  // 滚一段：手机用手指拖，其余用滚轮。
  const mid=[width*.45,height*.6];
  if(phone){
    const c=await p.context().newCDPSession(p);
    await c.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:mid[0],y:mid[1]}]});
    for(let i=1;i<=8;i++){await c.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:mid[0],y:mid[1]-i*25}]});await p.waitForTimeout(16)}
    await p.waitForTimeout(150);
    await c.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }else{await p.mouse.move(...mid);await p.mouse.wheel(0,200)}
  await p.waitForTimeout(900);
  s=await rest();
  assert.equal(s.depth,1,"拖动不能当成点击");
  assert(s.scroll>40,`${name} 没滚动：${s.scroll}`);
  const kept=s.scroll;audit(s);await shot("scrolled");
  const card=s.list.filter(c=>c.kind==="Button"&&c.clip[3]>height*dpr*.4&&c.box[1]>c.clip[1]&&c.box[1]+c.box[3]<c.clip[1]+c.clip[3]&&c.box[0]>=c.clip[0]&&c.box[0]>100*dpr*(phone?0:1))[3];
  assert(card,"没有能点的牌");
  const at=[(card.box[0]+card.box[2]/2)/dpr,(card.box[1]+card.box[3]/2)/dpr];
  if(phone)await p.touchscreen.tap(...at);else await p.mouse.click(...at);
  await p.waitForTimeout(60);await shot("moving");
  s=await rest();
  assert.equal(s.depth,2,"点牌推近");assert.equal(s.title,card.text);audit(s);await shot("detail");
  await p.keyboard.press("Escape");
  s=await rest();
  assert.deepEqual([s.depth,s.scroll],[1,kept],"返回后滚动位置不变");
  assert.equal(s.list.find(c=>c.focus)?.text,card.text,"焦点回到点过的牌");
  await p.keyboard.press("Enter");s=await rest();assert.equal(s.depth,2,"回车再进同一张");
  s=await tap(hit(s,c=>c.kind==="Button"));assert.equal(s.depth,1,"返回按钮");
  // 平级换页再回来。
  const tabs=s.list.filter(c=>c.nav).sort((a,b)=>a.box[0]-b.box[0]||a.box[1]-b.box[1]);
  const go=t=>tap([(t.box[0]+t.box[2]/2)/dpr,(t.box[1]+t.box[3]/2)/dpr]);
  s=await go(tabs[1]);assert.equal(s.key,"mob");audit(s);
  s=await go(tabs[0]);assert.deepEqual([s.key,s.scroll],["item",kept],"换页回来位置不变");
  // 停下来以后不再重画。
  await p.waitForTimeout(1200);
  assert(!(await read()).awake,`${name} 停着还在重画`);
  // 换一档尺寸，页面留着。
  const other=SIZES[name==="phone"?"desktop":"phone"];
  await p.setViewportSize({width:other[0],height:other[1]});
  await p.waitForTimeout(400);s=await rest();
  assert.equal(s.tier,other[3],"换档");assert.equal(s.depth,1);await shot("resized");
  await p.setViewportSize({width,height});await p.waitForTimeout(300);
  await p.keyboard.press("Escape");s=await rest();assert.equal(s.depth,0,"退回牌桌");
  await p.waitForTimeout(200);await shot("table");
  assert.deepEqual(errors,[]);
  await p.close();
}

(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader"]});
  try{await Promise.all((process.env.VP?process.env.VP.split(","):Object.keys(SIZES)).map(n=>run(b,n)))}finally{await b.close()}
  console.log("布局底座回归通过");
})().catch(e=>{console.error(e);process.exitCode=1});
