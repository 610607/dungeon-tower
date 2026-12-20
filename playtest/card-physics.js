// 固定输入轨迹，不依赖浏览器帧率、存档或场上角色。
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const assert=require("node:assert/strict");
const source=readFileSync(require.resolve("../web/ui/card-physics.js"),"utf8");
const {Body}=runInNewContext(source+"\nCardPhysics");
function run(ice,fps) {
  const sheet=new Body({st:{ice}},0);
  const dt=1000/fps;
  let peak=0,x=0;
  for(let i=1;i<=fps*2;i++) {
    const t=i*dt;
    const next=80*Math.sin(Math.PI*Math.min(1,t/360));
    sheet.step(t,1,.25,.22,next-x,(x-next)*.7,0,1);
    x=next;
    const pts=sheet.profile(68);
    for(let j=1;j<pts.length;j++) assert(pts[j].x>pts[j-1].x);
    peak=Math.max(peak,...pts.map(p=>Math.abs(p.y)));
  }
  assert(!sheet.deformed);
  assert(Math.abs(sheet.tilt)<.001);
  sheet.load({st:{ice:0}});
  const initial=sheet.material.rigidity;
  sheet.step(2000+dt,1,.25,.22,0,0,1);
  if(ice) assert(sheet.material.rigidity>1 && sheet.material.rigidity<initial);
  for(let j=2;j<=fps;j++) sheet.step(2000+j*dt,1,.25,.22,0,0,1);
  assert(Math.abs(sheet.curl-1)<.002);
  return peak;
}
for(const fps of [30,60,120]) {
  const peaks=[0,1,3,5].map(n=>run(n,fps));
  assert(peaks.every((x,i)=>!i||x<peaks[i-1]));
  console.log(fps,peaks.map(n=>n.toFixed(2)));
}

// 接触时刻前不换姿态。连续命中的冲量累加，材料同时约束战斗和抓取。
for(const fps of [30,60,120]) {
  const dt=1000/fps;
  function sample(layers,hits) {
    const body=new Body({st:{ice:layers}},0);
    for(let i=0;i<hits;i++) body.hit(100,1,0);
    let peak=0;
    for(let j=1;j<=fps;j++) {
      body.step(j*dt,0,.5,.5);
      if(j*dt<99) assert.equal(body.motion.x,0);
      peak=Math.max(peak,body.motion.x);
    }
    return peak;
  }
  assert(sample(0,2)>sample(0,1));
  assert(sample(4,1)<sample(0,1));
  const body=new Body({},0);
  body.attack(0,120,0,-1,12);
  let y=0;
  for(let j=1;j<=fps/2;j++) {
    body.step(j*dt,0,.5,.5);
    y=Math.min(y,body.motion.y);
  }
  assert(y< -2);
  body.hit(630,0,1);
  body.life(true,500);
  body.step(550,0,.5,.5);
  assert.equal(body.motion.rest,0);
  for(let j=1;j<=fps;j++) body.step(550+j*dt,0,.5,.5);
  assert(body.motion.sink>.99);
  const before={...body.motion};
  body.life(false,1550);
  assert.deepEqual({...body.motion},before);
  body.step(1550+dt,0,.5,.5);
  assert(body.motion.vy<0 && body.motion.wake>0);
  for(let j=2;j<=fps;j++) body.step(1550+j*dt,0,.5,.5);
  assert(Math.abs(body.motion.sink)<.01 && Math.abs(body.motion.y)<.01);
}
