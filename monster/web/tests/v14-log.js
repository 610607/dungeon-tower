// 出牌后的完整反应和战斗记录：预测的步骤和打出后一致，面板留在顶上，演出中点屏幕加速也留，记录能翻页、关闭，换一场清空。点击用真的鼠标或触屏（手机尺寸）
let bad=0;p.on('pageerror',e=>{console.log('ERR',e.stack.slice(0,300));bad++});const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'对':'错',n,x)}
const phone=(await ev(()=>Math.min(innerWidth,innerHeight)))<500,draw=()=>ev(async()=>{await api.step(50);api.frame();api.frame()})
// 画面坐标换成屏幕坐标：竖屏时画面转了 90 度
const tap=async r=>{const q=await ev(r=>{const d=devicePixelRatio,x=(r[0]+r[2]/2)*api.k/d,y=(r[1]+r[3]/2)*api.k/d;return innerHeight>innerWidth*1.1?[innerWidth-y,x]:[x,y]},r);if(phone)await p.touchscreen.tap(...q);else await p.mouse.click(...q);await draw()}
const load=hand=>ev(async hand=>{const s=mkS({me:[{mon:0,organs:['oil','fire','prick']}],foe:[{name:'盾卫',organs:['shield','sword','torch']},{name:'剑士',organs:['sword']}],hand,deck:['stim','fire','oil','go']});for(const S of s.sides)for(const m of S.mons){m.body.life=300;m.life=300}await api.B.load(s);await api.step(1200);api.frame()},hand)
const S='l=>l.s.map(c=>[c.w,c.t,c.n])',idle=()=>ev(async()=>{for(let t=0;api.busy()&&t<900;t++)await api.step(50);await api.step(300);api.frame();api.frame()})
await load(['fire','oil','stim','go','fire','hit','oil']);ok('开场没有记录按钮',await ev(()=>!api.logB()&&!api.logs().length))
let same=0,n=0;for(const[i,q,o]of[[0,'m1',0],[0,'F0',-1],[2,'F0',2],[2,'F0',1]]){await ev(([i,q,o])=>{const t=api.targets(api.st,api.hand()[i].a).find(t=>t.q===q&&t.i===o);window._t=t;api.ui({sel:i,hovT:t})},[i,q,o]);await draw()
 const a=await ev(`JSON.stringify(api.pv().st.map(${S}))`);await ev(i=>{api.play(i,window._t)},i);if(n===1)await tap([280,90,40,20]);await idle();const b=await ev(`JSON.stringify(api.logs().at(-1).r.map(${S}))`);n++;if(a===b&&b.length>10)same++;else console.log(a,b)}
ok('预测和打出后的步骤一致',same===n,same+'/'+n);ok('每张牌一组',await ev(()=>api.logs().length)===n)
// 新反应的提示先出现，点掉以后面板还在
for(let i=0;i<8&&!await ev(()=>!!api.lastR());i++)await tap([320,40,1,1])
await ev(()=>{api.play(0,api.targets(api.st,api.hand()[0].a)[0])});await idle();for(let i=0;i<8&&!await ev(()=>!!api.lastR());i++)await tap([320,40,1,1])
const r=await ev(()=>api.lastR());ok('出牌后面板留着',!!r&&r[1]>=0&&r[0]>=0,JSON.stringify(r));await draw();ok('过一会儿还在',await ev(async()=>{await api.step(4000);api.frame();return!!api.lastR()}))
if(r){await tap([r[0]+4,r[1]+r[3]-14,8,8]);ok('点面板打开记录',typeof await ev(()=>api.isOver())==='number')}
const nav=d=>ev(d=>api.nav().find(z=>z[4]===d),d);await tap(await nav(0));ok('关闭',await ev(()=>api.isOver())===null)
await ev(()=>{api.ui({sel:0})});await draw();ok('选下一张牌时让开',await ev(()=>!api.lastR()));await ev(()=>api.ui({sel:-1}))
for(let t=0;t<3;t++){await ev(()=>{api.endTurn()});await idle()}
const g=await ev(()=>api.logs().map(e=>e.turn+e.n));ok('敌方回合、回合开始各一组',g.some(x=>x==='1敌方回合')&&g.some(x=>x==='2回合开始'),g.join())
for(let i=0;i<8&&await ev(()=>api.isOver())===null;i++)await tap(await ev(()=>api.logB()));const pg=await ev(()=>api.isOver());ok('“记录”按钮打开最后一页',pg>0,pg)
const prev=await nav(-1);if(prev){await tap(prev);ok('上一页',await ev(()=>api.isOver())===pg-1);await tap(await nav(1));ok('下一页',await ev(()=>api.isOver())===pg)}else ok('有上一页',false)
await tap(await nav(0));ok('再关闭',await ev(()=>api.isOver())===null);await load(['fire']);ok('换一场清空',await ev(()=>!api.logs().length));console.log('出错',bad)
