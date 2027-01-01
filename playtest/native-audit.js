// 正式入口的界面巡检。手机、窄窗口、电脑三档，把仓库、预设、城务和它的每一页各开一遍，
// 查点按区横向出界、手机上小于 36 像素、字压窄、没对齐屏幕像素、叠字、页面和脚本报错。与 playtest/native-audit.json 比，哪项变多就失败。
//   node playtest/native-audit.js            检查（先 python3 web/build.py）
//   node playtest/native-audit.js --bless    有意改了界面后重记，合并请求里写明原因
// OUT 填目录时存每一屏的截图。VP=phone 只查一档。
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,".."),base=path.join(__dirname,"native-audit.json");
const bless=process.argv.includes("--bless"),out=process.env.OUT;
const SIZES={phone:[390,844],narrow:[955,624],desktop:[1280,800]};
const late=fs.readFileSync(path.join(root,"web/preview/late.save"),"utf8");

async function view(browser,vp,found){
  const [width,height]=SIZES[vp],phone=vp==="phone",errors=[];
  const p=await browser.newPage({viewport:{width,height},hasTouch:phone});
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error"||/SCRIPT ERROR/.test(m.text()))errors.push(m.text().slice(0,160))});
  await p.route("http://localhost/**",r=>r.fulfill({path:process.env.NATIVE||path.join(root,"dist/index.html"),contentType:"text/html"}));
  await p.addInitScript(raw=>{window.__nativeReview=(g,h)=>{if(!g.loadSave(raw,0))throw Error("late.save");window.hold=()=>h.probe("freeze",true)}},late);
  await p.goto("http://localhost/");
  await p.waitForFunction(()=>window.TowerNative?.frame>2,null,{timeout:60000});
  // 停表后逐拍推进，每次量到的是同一个局面。
  await p.evaluate(()=>hold());
  const tick=n=>p.evaluate(async n=>{
    const h=TowerNative,goal=h.frame+n,limit=performance.now()+30000;
    for(let i=0;i<n;i++)h.probe("step");
    while(h.frame<goal){
      if(performance.now()>limit)throw Error("没有新画面");
      await new Promise(requestAnimationFrame);
    }
    return JSON.parse(h.state);
  },n);
  let s=await tick(8);
  const click=async id=>{
    const r=s.boxes[id];
    assert(r&&r[2]>0&&r[3]>0,`${vp} 找不到 ${id}`);
    await p.mouse.click(r[0]+r[2]/2,r[1]+r[3]/2);
    return s=await tick(24);
  };
  const check=async name=>{
    if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,`${vp}-${name.replace(/\W/g,"-")}.png`)})}
    const wide=[],small=[];
    for(const [id,[x,y,w,h]] of Object.entries(s.boxes)){
      if(w<=0||h<=0||y+h<=0||y>=height)continue;
      if(x<-1||x+w>width+1)wide.push(id);
      // 牌叠着或滚到边上时只露一截，不算小目标；这里只查按钮。
      if(phone&&!id.includes("/")&&(w<36||h<36))small.push(id);
    }
    // 每一行字：压窄、没对齐屏幕像素、同一张牌上两行叠在一起。转动和缩放中的牌不算。
    await p.evaluate(()=>TowerNative.probe("text"));
    s=await tick(1);
    const lines=JSON.parse(await p.evaluate(()=>{TowerNative.probe("lettering");return TowerNative.lettering})).filter(l=>l.flat&&l.text.trim());
    assert(lines.length>10,`${vp}/${name} 没有记到字`);
    // 一张牌一拍里可能画两遍，只留最后一遍。
    const seen=new Map();for(const l of lines)seen.set([l.item,l.text,l.box.slice(0,2).map(Math.round)].join(),l);
    lines.splice(0,lines.length,...seen.values());
    const tag=l=>`${l.owner}“${l.text}”`;
    const narrow=lines.filter(l=>l.squeeze<.97).map(tag),off=lines.filter(l=>l.off>.02).map(tag),over=[];
    for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
      const a=lines[i],b=lines[j];
      if(a.item!==b.item||a.text===b.text&&Math.abs(a.box[0]-b.box[0])<1&&Math.abs(a.box[1]-b.box[1])<1)continue;
      const w=Math.min(a.box[0]+a.box[2],b.box[0]+b.box[2])-Math.max(a.box[0],b.box[0]);
      const h=Math.min(a.box[1]+a.box[3],b.box[1]+b.box[3])-Math.max(a.box[1],b.box[1]);
      if(w>1&&h>2)over.push(tag(a)+" × "+tag(b));
    }
    for(const [kind,list] of [["字压窄",narrow],["字没对齐",off],["叠字",over]])if(list.length)found[`${vp}/${name} ${kind}`]=list;
    if(wide.length)found[`${vp}/${name} 出界`]=wide;
    if(small.length)found[`${vp}/${name} 小目标`]=small;
  };
  await check("store");
  await click("plans");assert.equal(s.tab,"plans");await check("plans");
  await click("store");await click("court");assert.equal(s.tab,"court");await check("court");
  const pages=Object.keys(s.boxes).filter(k=>k.startsWith("town/city:"));
  assert(pages.length>5,"城务页太少");
  let count=3;
  for(const id of pages){
    await click(id);
    if(s.tab==="court"){await p.keyboard.press("Escape");s=await tick(24);continue}
    await check(s.tab);count++;
    // 从城务总览重新进下一页。
    for(let i=0;i<3&&s.tab!=="court";i++)await click(s.boxes.court?"court":"store");
    assert.equal(s.tab,"court",`${vp} ${id} 回不到城务`);
  }
  if(errors.length)found[`${vp} 报错`]=errors;
  await p.close();
  return count;
}

(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader"]});
  const found={};
  let n=0;
  try{
    const list=process.env.VP?process.env.VP.split(","):Object.keys(SIZES);
    for(const c of await Promise.all(list.map(vp=>view(b,vp,found))))n+=c;
  }finally{await b.close()}
  const now=Object.fromEntries(Object.keys(found).sort().map(k=>[k,found[k].length]));
  if(process.env.DUMP)fs.writeFileSync(process.env.DUMP,JSON.stringify(found,null,1));
  if(bless){fs.writeFileSync(base,JSON.stringify(now,null,1)+"\n");console.log("记下基线",now);return}
  const old=fs.existsSync(base)?JSON.parse(fs.readFileSync(base,"utf8")):{};
  const worse=Object.keys(now).filter(k=>now[k]>(old[k]||0));
  for(const k of worse)console.log(`变多 ${k}：${old[k]||0} → ${now[k]}  例：${found[k].slice(0,5).join("、")}`);
  if(worse.length){console.log(`正式入口巡检：${worse.length} 项比基线多`);process.exitCode=1}
  else console.log(`正式入口巡检通过：${n} 个画面`);
})().catch(e=>{console.error(e);process.exitCode=1});
