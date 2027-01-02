// 出牌前的完整预测和顶上的下拉日志：预测写全这张牌、结束回合、敌方回合，和真打出来的逐条一致；滚轮、点击、手指拖动都能拉开和滚动。点击用真的鼠标或触屏（手机尺寸）
let bad=0;p.on('pageerror',e=>{console.log('ERR',e.stack.slice(0,300));bad++});const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'对':'错',n,x)}
const phone=(await ev(()=>Math.min(innerWidth,innerHeight)))<500,draw=()=>ev(async()=>{await api.step(50);api.frame();api.frame()})
// 画面坐标换成屏幕坐标：竖屏时画面转了 90 度
const scr=q=>ev(([a,b])=>{const d=devicePixelRatio,x=a*api.k/d,y=b*api.k/d;return innerHeight>innerWidth*1.1?[innerWidth-y,x]:[x,y]},q)
const tap=async q=>{const s=await scr(q);if(phone)await p.touchscreen.tap(...s);else await p.mouse.click(...s);await draw()}
// 滚轮事件送到页面要时间，慢机器上不止几十毫秒：等页面收到再往下
const wheel=async d=>{await ev(()=>{window._wh=0;addEventListener('wheel',()=>{window._wh=1},{once:true})});await p.mouse.wheel(0,d);await p.waitForFunction('window._wh',null,{timeout:20000})}
const load=hand=>ev(async hand=>{const s=mkS({me:[{mon:0,organs:['oil','fire','prick']}],foe:[{name:'盾卫',organs:['shield','sword','torch']},{name:'剑士',organs:['sword']}],hand,deck:['stim','fire','oil','go']});for(const S of s.sides)for(const m of S.mons){m.body.life=300;m.life=300}await api.B.load(s);await api.step(1200);api.frame()},hand)
const idle=()=>ev(async()=>{for(let t=0;api.busy()&&t<900;t++)await api.step(50);await api.step(300);api.frame();api.frame()})
const txt='r=>JSON.stringify(r.s.map(c=>[c.w,c.t,c.n]))',dl=()=>ev(()=>{const d=api.dl(),r=api.face().PR;return{on:d.on,pv:d.pv,y:d.y,n:d.n,N:d.rows.length,r:r&&[...r]}})
// 新反应的提示先出现，点掉才露出日志条
const settle=async()=>{for(let i=0;i<10&&!(await dl()).r;i++)await tap([320,40])}
// 预测里的各组：结束回合、敌方回合、回合开始，去掉“预测”两个字
const fore=()=>ev(`api.dl().rows.filter(r=>r.f).map(r=>r.h?r.e.n:(${txt})(r))`),real=k=>ev(`api.logs().slice(-${k}).flatMap(e=>[e.n,...e.r.map((l,i)=>(${txt})({s:[{w:i+1+''},...l.s]}))])`),norm=L=>JSON.stringify(L.map(x=>x.replace(/null/g,'').replace(/,+\]/g,']')))
await load(['fire','oil','stim','go','fire','hit','oil']);await settle();let d=await dl();ok('开场就有日志条，收起',!!d.r&&!d.on&&d.r[3]<32,JSON.stringify(d))
let same=0,n=0;for(const[i,q,o]of[[0,'m1',0],[0,'F0',-1],[2,'F0',2],[2,'F0',1]]){await ev(([i,q,o])=>{const t=api.targets(api.st,api.hand()[i].a).find(t=>t.q===q&&t.i===o);window._t=t;api.ui({sel:i,hovT:t})},[i,q,o]);await ev(async()=>{await api.step(20)})
 const S='L=>JSON.stringify(L.map(l=>l.s.map(c=>[c.w,c.t,c.n])))',a=await ev(`(${S})(api.pv().st)`),f=await ev(()=>{api.frame();return api.dl().rows.some(r=>r.h&&r.f&&r.e.n==='敌方回合')});await ev(i=>{api.play(i,window._t)},i);if(n===1)await tap([280,130]);await idle();const b=await ev(`(${S})(api.logs().at(-1).r)`);n++;if(a===b&&f)same++;else console.log(f,a,b)}
ok('出牌前的预测和打出后一致，带敌方回合',same===n,same+'/'+n)
// 拉开、滚动、收起
await settle();d=await dl();ok('出牌后仍是一条',d.r?.[3]<32);await tap([d.r[0]+d.r[2]-14,d.r[1]+10]);d=await dl();ok('点开',d.on&&d.n>5&&d.N>d.n,JSON.stringify(d))
const mid=[d.r[0]+40,d.r[1]+d.r[3]-30];if(phone)await ev(async([x,y])=>{const I=api.B.input;I.down(x,y,'touch');for(let k=1;k<=8;k++)I.move(x,y-k*12,'touch');I.up(x,y-96)},mid);else{await p.mouse.move(...await scr(mid));await wheel(200)}await draw();let e=await dl();ok('往下滚',e.on&&e.y>2,e.y)
await tap([d.r[0]+d.r[2]-14,d.r[1]+10]);ok('收起',!(await dl()).on)
// 预测整回合，再真的结束回合
let eq=0;for(let t=0;t<4;t++){await settle();const a=await fore();await ev(async()=>{window._n=api.logs().length;api.endTurn()});await idle();const k=await ev(()=>api.logs().length-window._n),b=await real(k);if(norm(a)===norm(b)&&k>1)eq++;else console.log(norm(a)+'\n'+norm(b))}
ok('预测的结束回合、敌方回合、回合开始和真打的一致',eq===4,eq+'/4')
// 指着位置时，滚轮或点一下拉开，鼠标留在位置上
await settle();const aim=await ev(()=>{const i=api.hand().findIndex(c=>api.K_?0:['fire','oil'].includes(c.a));if(i<0)return null;api.ui({sel:i});api.frame();return{i,p:api.tpos({q:'m1',i:0}),c:api.cardAt(i)}})
if(aim){if(phone)await tap(aim.p);else{await p.mouse.move(...await scr(aim.p));await draw()}d=await dl();ok('指着位置有预测',await ev(()=>!!api.pv()));if(phone)await tap([d.r[0]+d.r[2]-14,d.r[1]+d.r[3]-8]);else await wheel(40);await draw();d=await dl();ok('拉开完整预测',d.pv&&d.n>5&&await ev(()=>!!api.pv()),JSON.stringify(d))
 if(!phone){await wheel(120);await draw();ok('接着滚',(await dl()).y>0);await ev(()=>api.step(1500));await draw();ok('鼠标不动，预测不消失',(await dl()).pv)}
 await ev(()=>{api.ui({hovT:null,sel:-1})});await draw();ok('离开位置就收起',!(await dl()).pv)}else ok('手里有材料牌',false)
await load(['fire']);ok('换一场清空',await ev(()=>!api.logs().length));console.log('出错',bad)
