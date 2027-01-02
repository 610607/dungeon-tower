// 材料牌、外壳牌选目标：真的鼠标（桌面）或触屏（宽或高不到 500）点一遍，结算后的局面和直接用 ../logic.js 打出来的逐字节比
// 还查：修复保护中的装备点不中、写原因、到期可投；别的不可选原因各不相同；取消；跳过和正常播放结果一致；悬停不改预告
p.on('pageerror',e=>{console.log('ERR',e.stack.slice(0,300));bad++});let bad=0,n=0;const ok=(s,c,x='')=>{n++;if(!c)bad++;if(!c||process.env.V)console.log(c?'对':'错',s,x)}
const L=process.getBuiltinModule('module').createRequire(process.cwd()+'/')('../logic.js')
const{k,d,rot,iw,touch}=await ev(()=>({k:api.k,d:devicePixelRatio,iw:innerWidth,rot:innerHeight>innerWidth,touch:Math.min(innerWidth,innerHeight)<500}))
const css=([x,y])=>{const z=k/d;return rot?[iw-y*z,x*z]:[x*z,y*z]},st=ms=>ev(ms=>api.step(ms).then(()=>{api.frame()}),ms)
const TY=touch?'触屏':'鼠标',mv=q=>p.mouse.move(...css(q)),hit=async q=>{if(touch)await p.touchscreen.tap(...css(q));else{await mv(q);await st(40);await p.mouse.down();await p.mouse.up()}await st(60)}
const idle=()=>ev(async()=>{let t=0;while(api.busy()&&t<60000){await api.step(50);t+=50}await api.step(400);api.frame();return t})
const S=()=>ev(()=>JSON.stringify(api.st)),I=()=>ev(()=>({sel:api.sel(),busy:api.busy(),h:api.hand().length,hov:api.hovT(),no:api.noT(),why:api.noT()?api.noWhy(api.noT().q,api.noT().i):null,mism:api.mism.length,pv:!!api.pv()}))
const pos=(q,i)=>ev(t=>api.tpos(t),{q,i}),card=i=>ev(i=>api.cardAt(i),i)
// 我方两只、敌方两名；F0 的火把差 1 层存满，头上有预告
const load=(hand,o={})=>ev(async([hand,o])=>{const s=mkS({me:[{mon:0,organs:['oil','fire','prick']},{mon:3,organs:['frost','water',null]}],foe:[{name:'盾卫',organs:['shield','sword','torch']},{name:'法师',organs:['torch','flask',null]}],hand,deck:['go','stim','tap','hold','move','over','chain','shift']});for(const x of s.sides)for(const m of x.mons){m.body.life=80;m.maxLife=80}s.turn=o.turn||2;s.sides[1].mons[0].organs[2].bag.fire=1;if(o.brk)s.sides[1].mons[0].organs[2].brk=1;if(o.f)Function('s',o.f)(s);api.B.load(s);await api.step(800);api.frame()},[hand,o])
const at=(s,q)=>{const t=s.sides.findIndex(x=>x.mons.some(m=>m.id===q));return[t,s.sides[t].mons.findIndex(m=>m.id===q)]}
const want=(s0,c,q,i)=>{const s=JSON.parse(s0),[t,u]=at(s,q),r=L.play(s,L.newCtx(false),0,s.sides[0].hand.indexOf(c),u,i,undefined,t||undefined);return{r,s:JSON.stringify(s)}}
// 点牌、点位置。触屏第一下只看预测；收起的单位先点开
const aim=async(ci,q,i,sh)=>{await hit(await card(ci));let P=sh?await ev(q=>api.unitAt(q),q):await pos(q,i);if(!touch){await mv(P);await st(60);return P}await hit(P);if(!sh&&i>=0&&!(await I()).hov){await st(500);P=await pos(q,i);await hit(P)}return P}
const ALLM=Object.keys(L.CARDS).filter(c=>L.CARDS[c].tg==='mat'),ALLS=Object.keys(L.CARDS).filter(c=>L.CARDS[c].tg==='shell');ok('材料牌 9 张、外壳牌 2 张',ALLM.length===9&&ALLS.length===2,ALLM+' '+ALLS)
const WH=[['我方器官','m1',1],['我方身体','m1',-1],['后排我方身体','m2',-1],['敌方身体','F0',-1],['敌方装备','F0',1],['后排敌方装备','F1',0]]
// 头顶写着的预告：本回合开始时的内容和哪几名头上有
const tell=()=>ev(()=>({f:JSON.stringify(Object.entries(api.foe().base.foe).map(([q,f])=>[q,f.load,f.card])),r:[...api.foe().IR].map(r=>r[4])}))
// 一份跑 9 张材料牌太久，自动检查的机器会超时：PART=1 只跑前 5 张，PART=2 跑后 4 张和其余各项，不写全跑
const PT=process.env.PART;for(const c of PT==='1'?ALLM.slice(0,5):PT==='2'?ALLM.slice(5):ALLM)for(const[w,q,i]of WH){await load([c,'go']);const s0=await S(),E=want(s0,c,q,i);const b0=await tell();const P=await aim(0,q,i);let r=await I();ok(`${TY} ${c} 指到${w}：显示落点`,r.h===2&&r.hov?.q===q&&r.hov?.i===i&&r.pv,JSON.stringify(r));ok(`${TY} ${c} 指到${w}：预告不变`,await tell().then(b=>b.f===b0.f&&b0.r.length>0&&b0.r.every(q=>b.r.includes(q))))
 if(touch)await hit(P);else{await p.mouse.down();await p.mouse.up();await st(60)}await idle();r=await I();ok(`${TY} ${c} → ${w}：局面一致`,E.r!==false&&await S()===E.s&&!r.mism&&r.h>=1,JSON.stringify(r))}
if(PT!=='1'){
for(const c of ALLS)for(const[w,q]of[['我方外壳','m1'],['后排我方外壳','m2'],['敌方外壳','F0'],['后排敌方外壳','F1']]){await load([c,'go']);const E=want(await S(),c,q,-1),P=await aim(0,q,-1,1);ok(`${TY} ${c} 指到${w}`,(await I()).hov?.q===q);if(touch)await hit(P);else{await p.mouse.down();await p.mouse.up();await st(60)}await idle();const s=await S();ok(`${TY} ${c} → ${w}：局面一致`,s===E.s&&JSON.parse(s).sides[at(JSON.parse(s),q)[0]].mons[at(JSON.parse(s),q)[1]].wall[c]>0)}
// 修复保护：第 2、3 回合点不中，第 4 回合可投
for(const t of[2,3]){await load(['fire','go'],{turn:t,brk:1});const s0=await S(),P=await aim(0,'F0',2);await hit(P);if(touch)await hit(P);const r=await I();ok(`${TY} 修复保护第 ${t} 回合点不中`,await S()===s0&&!r.busy&&r.sel===0&&!r.hov,JSON.stringify(r));ok(`${TY} 修复保护写原因`,r.why?.[0]==='修复保护 · 第 4 回合可投料'&&/仍会受到/.test(r.why[1]),JSON.stringify(r.why))}
{await load(['fire','go'],{turn:4,brk:1});const E=want(await S(),'fire','F0',2),P=await aim(0,'F0',2);if(touch)await hit(P);else{await p.mouse.down();await p.mouse.up();await st(60)}await idle();ok(`${TY} 第 4 回合可投`,E.r!==false&&await S()===E.s)}
// 别的原因各有各的文字
{const W=new Set();for(const[w,f,q,i]of[['停用','s.sides[1].mons[0].organs[1].off=1','F0',1],['我方停用','s.sides[0].mons[0].organs[1].off=1','m1',1]]){await load(['fire','go'],{f});const s0=await S(),P=await aim(0,q,i);await hit(P);const r=await I();ok(`${TY} ${w}点不中`,await S()===s0&&r.sel===0,JSON.stringify(r));ok(`${TY} ${w}写原因`,/停用/.test(r.why?.[0]),JSON.stringify(r));W.add(r.why?.[0])}
 const ws=await ev(()=>{const s=mkS({me:[{mon:0,organs:['oil',null]}],foe:[{name:'盾卫',organs:['sword']}],hand:['fire']}),o=s.sides[0].mons[0].organs,i=o.findIndex(o=>o?.innate);o.push({...JSON.parse(JSON.stringify(o[0])),para:1,temp:1});api.B.load(s);return{innate:i<0?null:api.noWhy('m1',i),empty:api.noWhy('m1',1),para:api.noWhy('m1',o.length-1)}});ok('固有、空位、寄生各写各的',ws.innate&&ws.empty&&ws.para&&new Set([ws.innate[0],ws.empty[0],ws.para[0],'停用中，恢复后可选']).size===4,JSON.stringify(ws))}
// 别的牌不会点到敌方
{await load(['go','stim','hold','over']);const r=await ev(()=>{const o=[];for(const c of new Set(api.st.sides[0].hand))for(const t of api.targets(api.st,c))if(t.q[0]==='F')o.push(c);return o});ok('催动等牌不能选敌方',!r.length,r.join());const s0=await S(),P=await aim(0,'F0',1);await hit(P);await hit(P);ok(`${TY} 催动点敌方装备没有打出`,await S()===s0)}
// 敌方装备能点中的范围，按 CSS 像素算
if(touch){await load(['fire','go']);await hit(await card(0));const w=await ev(([k,d])=>{const[a,b]=api.tpos({q:'F0',i:0}),z=k/d;let x0=0,x1=0,y0=0,y1=0;const f=(x,y)=>{const t=api.pickT(x,y);return t&&t.q==='F0'&&t.i===0};while(f(a-x0-1,b))x0++;while(f(a+x1+1,b))x1++;while(f(a,b-y0-1))y0++;while(f(a,b+y1+1))y1++;return[(x0+x1+1)*z,(y0+y1+1)*z]},[k,d]);ok('触屏 敌方装备点击范围不少于 40 像素',w[0]>=40&&w[1]>=40,w.map(v=>v.toFixed(0)).join('×'))}
// 取消：再点一次牌、点空处
{await load(['fire','go']);const s0=await S();await aim(0,'F0',1);await hit(await card(0));let r=await I();ok(`${TY} 再点牌取消`,r.sel<0&&!r.hov&&await S()===s0,JSON.stringify(r));await aim(0,'F0',1);await hit([await ev(()=>api.B.W/2),100]);r=await I();ok(`${TY} 点空处取消`,r.sel<0&&!r.hov&&r.h===2&&await S()===s0,JSON.stringify(r))}
// 拖到敌方装备；拖到保护中的装备松手不打出
for(const[w,i,o]of[['敌方装备',1,{}],['保护中的装备',2,{brk:1}]]){await load(['fire','go'],o);const s0=await S(),E=want(s0,'fire','F0',i),a=css(await card(0)),b0=await pos('F0',i),b=css([b0[0],b0[1]+10]);const x=await ev(async([a,b,ty])=>{const e=(t,q)=>dispatchEvent(new PointerEvent(t,{clientX:q[0],clientY:q[1],pointerType:ty,bubbles:true}));e('pointerdown',a);for(let i=1;i<=8;i++){e('pointermove',[a[0]+(b[0]-a[0])*i/8,a[1]+(b[1]-a[1])*i/8]);await api.step(30)}api.frame();const h=api.hovT(),n=api.noT();e('pointerup',b);await api.step(60);return[h,n]},[a,b,touch?'touch':'mouse']);await idle();ok(`${TY} 拖到${w}`,i===1?x[0]?.q==='F0'&&x[0].i===1&&await S()===E.s:!x[0]&&x[1]?.i===2&&await S()===s0,JSON.stringify(x))}
// 长连锁：正常播完、点“跳过”、播放中接着打下一张，结果一样
{const f='const a=s.sides[0].mons[0],b=s.sides[1].mons;a.organs[0].bag.oil=1;b[0].body.oil=6;b[1].body.oil=5;b[0].organs[1].bag.oil=2',go=async()=>{const P=await aim(0,'F0',-1);if(touch)await hit(P);else{await p.mouse.down();await p.mouse.up();await st(60)}}
 await load(['fire','oil'],{f});const E=want(await S(),'fire','F0',-1);await go();ok(`${TY} 演出中`,(await I()).busy);const t1=await idle(),A=await S();ok(`${TY} 正常播完一致`,A===E.s)
 await load(['fire','oil'],{f});await go();await st(300);const r=await ev(()=>api.skr());ok(`${TY} 有跳过按钮`,!!r);if(r)await hit([r[0]+r[2]/2,r[1]+r[3]/2]);const t2=await idle();ok(`${TY} 跳过后局面一致，更快`,await S()===A&&t2<t1,`播完 ${t1} 跳过 ${t2}`)
 await load(['fire','oil'],{f});await go();await st(200);await hit(await card(await ev(()=>api.hand().findIndex(c=>!c.on))));await idle();const q=await I();ok(`${TY} 播放中点下一张牌，接着能打`,q.sel>=0&&!q.busy,JSON.stringify(q));const E2=want(A,'oil','F1',-1),P=await pos('F1',-1);await hit(P);if(touch)await hit(P);await idle();ok(`${TY} 接着打出一致`,await S()===E2.s)}
}
console.log('共',n,'出错',bad)
