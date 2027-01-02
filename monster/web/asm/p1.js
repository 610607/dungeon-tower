// 战斗画面：舞台、单位、结算演出、预测和手牌。规则只从 rules.js 来，画面不算规则
import {View,shared,NL} from './render.js'
import {Sp} from './models.js'
import {Doll} from './doll.js'
import {Slime,Treant,Eel,Beast} from './beast.js'
import {loadParts} from './paper.js'
import {V,cl,mix} from './sdf.js'
import {run,targets,barred,clone,front,find,rows,stock,frozen,ownT,ALL,SH,CARDS,K} from './rules.js'
import {FX,R,rnd,px,disc,ring,line,poly,puff,spark,shock,boom,slash,bolt,cut,cloud,SMOKE} from './fx.js'
import {tok,TC,TN,num,text,textW,ic,loadIcons,paper,sheet,plaque,brass,ribbon,wrap,TZ,zone} from './art.js'
import {cube,cubeW,cubeL,cubeLW,tum,mi,miW,CC} from './cube.js'
import {INK} from './pal.js'
export const S=Math.sin,PI=Math.PI,cv=document.querySelector('canvas')
export const v=new View(cv);export let k=1,W=640,H=360,GY=250,ROT=false;let table=null
export const isT=()=>W/H<1.5
function resize(){const d=window.devicePixelRatio||1;ROT=innerHeight>innerWidth*1.1;const iw=ROT?innerHeight:innerWidth,ih=ROT?innerWidth:innerHeight,w=Math.round(iw*d),h=Math.round(ih*d);cv.style.transformOrigin='0 0';cv.style.transform=ROT?`translate(${innerWidth}px,0) rotate(90deg)`:'';k=Math.max(1,Math.floor(Math.min(w/640,h/352)+.02));W=Math.ceil(w/k);H=Math.ceil(h/k);GY=Math.round(H*.5+33);cv.width=w;cv.height=h;cv.style.width=iw+'px';cv.style.height=ih+'px';v.r.setSize(w,h,false);v.size(W,H,GY);table=null}
const bg=new Image();bg.src=BG;await Promise.all([bg.decode(),loadIcons(ICONS),loadParts(PARTU,PARTS)]);v.setBg(bg,262+40);resize();addEventListener('resize',()=>{resize();if(st)lay(1)})
export const fx=new FX(),top=new FX(),bfx=new FX()
// ---------- 时间 ----------
export let T=0;let stop=0,slow=0,blast=0;const waits=[]
export const wait=ms=>new Promise(r=>waits.push([T+ms/1000,r]))
export const ease={o:t=>1-Math.pow(1-t,3),i:t=>t*t*t,io:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2}
const tweens=[];export const tw=(o,key,to,ms,e=ease.o)=>new Promise(r=>tweens.push({o,key,a:o[key],b:to,t:0,d:ms/1000,e,r}))
let shakeP=0,shakeD=[1,0];export const shake=(p,d=[1,.6])=>{shakeP=Math.max(shakeP,p);shakeD=d}
const lights=[];export const light=(x,y,o={})=>{const l={x,y,r:150,i:1,c:[1,.62,.25],life:.4,t:0,z:50,...o};lights.push(l);return l}
const yields=[];const nextFrame=()=>new Promise(r=>yields.push(r))
// ---------- 局面 ----------
export let st=null,mode='none';let endCb=null
export const mon=(q,s=st)=>find(s,q),org=(q,i,s=st)=>mon(q,s)?.organs[i],rowM=(s=st)=>rows(s)[0],rowE=(s=st)=>rows(s)[1],FM=()=>front(st,0),FE=()=>front(st,1)
export const left=()=>{let n=0;for(const a of st.sides[0].hand)if(usOf(a))n++;return n}
export const kk=(q,i)=>q+':'+i,isM=q=>q[0]==='m'
// 器官图标的名字：同一种器官按出口分图
const IK={fire:['firegland','fire_'],oil:['oilgland','oil_'],sac:['sack','sac_'],frost1:['frost1','frost1_'],oil2:['oil2','oil2_'],staff:['froststaff',''],anode:['anode',''],cathode:['cathode',''],flask:['oilflask',''],holy:['holywater',''],thornw:['thornw','']}
export const ICON=o=>{if(o.para)return'paracyst';const e=o.out&&o.out!=='foe'?o.out:(o.add||[]).map(s=>K.ADD[s]?.out).find(Boolean);if(o.base==='fire'&&e==='pierce')return'needle';const a=IK[o.base]||[o.base,o.base+'_'],b=e?a[1]+e:'';return b&&ic['o_'+b]?b:ic['o_'+a[0]]?a[0]:'sack'}
const OCT={fire:'#f0743c',ember:'#c86a50',oil:'#eab040',frost:'#7ac8e8',water:'#5ab0c8',ice:'#b4dcf0',hit:'#c8d4e4',pos:'#e8c450',neg:'#58b4dc',spore:'#b088b0',food:'#8cc468',exc:'#e0408e'}
export const OC=o=>({bellow:'#f0743c',cold:'#7ac8e8',shock:'#e8c450',rod:'#e8c450',coil:'#e8c450',crack:'#b4dcf0',tough:'#9db2d0',horn:'#9db2d0',blast:'#b088b0',nerve:'#e0408e',pain:'#e0408e'})[o.base]||OCT[o.own?.[0]]||({shield:'#9db2d0',shell:'#9db2d0',film:'#ff9ab0',thornw:'#a8c890',bed:'#b088b0',food:'#8cc468',heart:'#ff8a90',potion:'#ff8a90',holy:'#9ad0ff',stove:'#e08a50',grease:'#e0a040'})[o.base]||'#c8a8d8'
const mineT=(o,t)=>o.cap&&ownT(o).includes(t)
const nm=o=>o.para?'寄生菌囊':(o.name||o.n.replace(/[+〔].*/,''))+(o.q?'+'+o.q:'')
export {nm}
// 看得见的器官：固有能力不算；菌囊另外摆
export const seats=(q,s=st)=>{const r=[];mon(q,s)?.organs.forEach((o,i)=>{if(o?o.innate||o.temp:mode!=='tend'||!isM(q))return;r.push(i)});return r}
export const cysts=(q,s=st)=>{const r=[];mon(q,s)?.organs.forEach((o,i)=>{if(o?.temp)r.push(i)});return r}
const innate=q=>mon(q).organs.filter(o=>o?.innate).flatMap(o=>o.add)
// ---------- 单位 ----------
const KIND={史莱姆:'slime',石像鬼:'gargoyle',炉魔:'furnace',雪怪:'yeti',水母:'jelly',电鳗:'eel',雷鸟:'thunderbird',菌人:'myconid',树精:'treant',甲虫:'beetle',牛头:'minotaur',骷髅:'skeleton',新兵:'recruit',剑士:'swordsman',盾兵:'knight',盾卫:'bulwark',斥候:'scout',药师:'apothecary',学徒:'apprentice',法师:'mage',冰法师:'icemage',锤兵:'hammerer',刺客:'assassin',雷法师:'stormmage',牧师:'cleric',勇者:'hero'}
export const kindOf=n=>KIND[n.replace(/^精[英锐]/,'')]||'recruit'
export const UN={},OV={},ghost={},hpS={},BIN={};let uids=0
const mkVO=()=>({x:new Sp(0,320,22),y:new Sp(0,320,22),pop:0,glow:0,sq:new Sp(0,260,9),sh:new Sp(0,260,17),brk:0})
const make=(k,u)=>k==='slime'?new Slime(u):k==='treant'?new Treant(u):k==='eel'?new Eel(u):['gargoyle','furnace','yeti','jelly','thunderbird','myconid','beetle','minotaur','skeleton'].includes(k)?new Beast(k,u):new Doll(k,u)
function unload(q){const U=UN[q];v.scene.remove(U.root);if(U.shell)v.shell.remove(U.shell);const g=o=>{o.geometry?.dispose()};U.root.traverse(g);if(U.shell)g(U.shell);for(const o of[OV,ghost,hpS,BIN,UN])delete o[q]}
// 按局面摆好单位：编号和种类没变的沿用，其余重建
export function stage(s,m,keep){st=s;mode=m;const L=s.sides.flatMap(x=>x.mons);for(const q in UN)if(!L.some(a=>a.id===q&&kindOf(a.name)===UN[q].kind0))unload(q)
  for(const a of L){const q=a.id,n=kindOf(a.name);if(!UN[q]){const U=UN[q]=make(n,1+uids++%14);U.kind0=n;v.scene.add(U.root);if(U.shell)v.shell.add(U.shell);OV[q]=[];BIN[q]=[];U.x=U.px=(isM(q)?-1:1)*(W/2+80)}
    const U=UN[q];U.busy=0;U.elite=/^精[英锐]/.test(a.name)||n==='hero';if(!keep){OV[q].forEach(o=>o.brk=0);if(U.lean)U.lean.t=0;ghost[q]=a.body.life}setVis(q,a.alive);ensure(q)}
  for(const q in UN){const U=UN[q];U.pose(isO(q));if(!U.up0){U.up0=1;if(U.w){U.w.x=U.w.t;U.h.x=U.h.t}U.sc.x=U.sc.t}}syncAll()}
const ensure=q=>{const n=mon(q).organs.length,L=OV[q];while(L.length<n)L.push(mkVO());if(L.length>n)L.length=n}
export const isO=q=>UN[q].open.t>.5,vis=q=>!!UN[q]?.root.visible
let darkT=0
export const P=w=>v.px(w),sx=q=>P(V(UN[q].x,0,0))[0]
const CY=[[-.97,.72],[.97,.72],[-.97,.34],[.97,.34],[-.5,1.1]],DS=[[],[[.87,.3]],[[.12,.3],[.87,.3]],[[.12,.36],[.87,.02],[.87,.68]],[[.12,.02],[.12,.68],[.87,.02],[.87,.68]]]
// 器官位：左右就是次序，高低错开只为摆得下
export function slotXY(U,j,n){const[lo,hi]=U.org,sp=n<2?0:n===2?44:Math.min(44,U.rx*2/(n-1));return[(j-(n-1)/2)*sp,n<3?(lo+hi)/2-2:j%2?lo:hi]}
const orgW=(q,i)=>{const U=UN[q],o=org(q,i),f=Math.min(1,U.open.x);if(o?.temp){const c=CY[cysts(q).indexOf(i)%5];return U.cell?P(V(U.x+c[0]*70,c[1]*110,2)):P(V(U.x+c[0]*U.hw(1),U.y+c[1]*U.ht(1)*.97,.2))}
  const L=seats(q),j=Math.max(0,L.indexOf(i)),n=Math.max(1,L.length);if(U.cell){const d=DS[Math.min(4,n)][j%4],w=P(U.root.localToWorld(U.cell(...d)));w[1]=Math.min(w[1],GY-(d[1]<.1?86:d[1]<.33?48:36));return w}
  const[x,y]=slotXY(U,j,n),s=U.sq.x;return P(V(U.x+x*mix(.5,1,f)+U.bx.x*y/110,U.y+y*s,.2))}
export const halfW=q=>UN[q].hw(isO(q)),tall=q=>UN[q].ht(isO(q)),head=q=>GY-tall(q)-(isM(q)&&UN[q].w?24:UN[q].plume?10:0)
const chest=q=>P(V(UN[q].x,tall(q)*.5,0))
// 站位：按次序从左排到右，展开的占宽位，其余收窄；展开、收起都不改次序
export const wid=q=>isO(q)?UN[q].cell?170:Math.max(164,UN[q].hw(1)*2+2):Math.max(UN[q].mid>1?84:nerv(q)?74:56,UN[q].hw(0)*2)
function place(rM=rowM(),rE=rowE()){const X={};for(const[row,d]of[[[...rM].reverse(),-1],[rE,1]]){const w=row.map(wid),sum=w.reduce((a,b)=>a+b,0),free=Math.max(0,W/2-sum-4),g=Math.min(30,free*.3),m=Math.min(30,(free-g)/3);let a=Math.max(4,g);row.forEach((q,i)=>{X[q]=d*(a+w[i]/2);a+=w[i]+m})}return X}
// 培育室、选魔物时由界面给位置
export let layF=null;export const setLay=f=>{layF=f}
export function lay(now){const two=mode==='fight'&&rowM().length===2&&W/2>=300;for(const q in UN)UN[q].mid=two&&isM(q)?1.5:1;const X=layF?layF():place();for(const q in UN){const U=UN[q];if(X[q]!==undefined)U.home=X[q];U.pose(isO(q));if(now&&X[q]!==undefined)U.x=U.px=X[q]}}
// 原地展开 / 收起；一侧同时只展开一个
export function openU(q,o,quiet){if(!UN[q])return;const row=isM(q)?rowM():rowE();for(const r of row){const U=UN[r],to=r===q?(o?1:0):o?0:U.open.t;if(U.open.t===to)continue;U.open.t=to;U.sq.v+=to?(isM(r)?-7:-5):4;if(U.kind0==='treant')U.lv.forEach(l=>l.s[1].v+=to?70:-40);if(U.kind0!=='slime'&&!U.cell&&!quiet)for(let i=0;i<7;i++){const c=sx(r);puff(bfx,c+rnd(-50,50),GY-rnd(0,70),{vx:rnd(-60,60),vy:-rnd(5,40),r:rnd(3,7),life:rnd(.25,.45),c:['#d8c8b8','#a89488','#786860','#4a3c40']})}OV[r].forEach((c,i)=>{c.dl=to?.14+i*.05:0;c.sh.t=to});if(to)U.z=0}lay()}
// ---------- 木桌和身体盘 ----------
export const TY=()=>GY+9,HPY=()=>GY+15,TRY=()=>GY+28,TH=28,big=q=>isO(q)||UN[q].mid>1
// 有神经类器官的魔物一直显示兴奋，收起时盘子加宽
const nerv=q=>mode==='fight'&&!!mon(q)?.organs.some(o=>o?.lines?.some(l=>l.acts.some(c=>c[0]==='gen'&&c[1]==='body'&&c[2]==='exc')))
const trayW=q=>isO(q)?156:UN[q].mid>1?80:nerv(q)?70:50,CW_=q=>isO(q)?22:14,trayC=q=>[Math.round(sx(q)),TRY()+14]
// 外壳：一列筹码，立在身前
const shells=(q,s=st)=>{const w=mon(q,s)?.wall;return w?SH.filter(t=>w[t]>0):[]}
const fd=q=>isM(q)?1:-1
function shP(q,t='armor'){const L=shells(q),i=L.indexOf(t),n=i<0?L.length:i;return[Math.round(sx(q)+fd(q)*(halfW(q)-(isO(q)?2:-2))),GY-8-n*18]}
// 盘里的方块：每层标签一块，有自己的位置和弹跳
function sync(q){const b=mon(q).body,L=BIN[q];for(const t of ALL){if(!cube[t])continue;const n=t==='boom'||t==='exc'?0:b[t]||0,h=L.filter(i=>i.t===t);for(let i=h.length;i>n;i--)L.splice(L.indexOf(h[i-1]),1);for(let i=h.length;i<n;i++)L.push({t,x:null,y:-14,vy:30,f:.12})}L.sort((a,b)=>ALL.indexOf(a.t)-ALL.indexOf(b.t))}
export const syncAll=()=>{for(const q in UN)sync(q)}
const mineN=q=>mon(q).body.mines?.length||0
// 兴奋：身体盘右端，上面写 当前/4，下面四格，满四格抽一张牌
const excN=q=>mon(q).body.exc||0,excW=q=>nerv(q)||excN(q)||pv&&mon(q,pv.s)?.body.exc?isO(q)?33:25:0,excP=q=>[sx(q)+trayW(q)/2-(isO(q)?17:13),TRY()+13],mineX=q=>sx(q)+trayW(q)/2-10-excW(q)
// 排得下就一块一块排，排不下每种只放一块、写层数
function binL(q){const B=BIN[q],w=trayW(q)-8-Math.min(2,mineN(q))*(isO(q)?30:20)-excW(q),n=B.length,ks=[...new Set(B.map(b=>b.t))],each=n*(CW_(q)+1)<=w&&!ks.some(t=>B.filter(b=>b.t===t).length>3);return{w,n,ks,each,s:each?n>1?Math.min(CW_(q)+2,(w-CW_(q))/(n-1)):0:ks.length>1?Math.min(CW_(q)+12,(w-CW_(q)-2)/(ks.length-1)):0}}
const binX=(q,i,n,L=binL(q))=>{const b=BIN[q][i],j=L.each||!b?Math.min(i,L.n):L.ks.indexOf(b.t);return sx(q)-trayW(q)/2+4+j*L.s}
function take(q,i,t,n){if(i<0&&t==='exc')return Array.from({length:n},()=>excP(q));if(i<0){const r=[];for(let j=BIN[q].length;j--&&r.length<n;)if(BIN[q][j].t===t){const o=BIN[q].splice(j,1)[0];r.push([sx(q)+(o.x??0)+CW_(q)/2,TRY()+13])}while(r.length<n)r.push([sx(q),TRY()+13]);return r}const[a,b]=wireP(q,i);return Array.from({length:n},(_,j)=>[a+(j%3-1)*6,b+6])}
// ---------- 飞行的方块、飘字 ----------
const fly=[];const ICEC=['#ffffff','#dcf2fa','#a8d4e8','#6a98b8','#34506c'],WAT=['#ffffff','#b8f0f4','#58b8cc','#2a7490','#123e54'],SPO=['#fff0ff','#e0b8e0','#a878a8','#6a4a72','#33243e']
const RC=t=>({exc:['#ffffff','#ffc0e0','#ff62b4','#b01a6a','#4a0830'],fire:R.FIRE,boom:R.FIRE,ember:R.FIRE,oil:R.OIL,grease:R.OIL,pos:R.OIL,frost:ICEC,ice:ICEC,water:WAT,neg:R.VOLT,mana:R.JELLY,spore:SPO,food:R.LEAF,thorn:R.LEAF,film:['#ffffff','#ffd0dc','#ff9ab0','#b85a78','#5a2a40'],heart:['#ffffff','#ffd0c8','#ff8a80','#c8404a','#5a1a2a']})[t]||R.STEEL
export const flyTok=(t,a,b,o={})=>new Promise(r=>{const{ms=380,h=40,trail=true}=o;fly.push({t,a,b,d:ms/1000,h,trail,T:0,r,x:a[0],y:a[1],sp:0,ro:rnd(16),rv:rnd(22,34)*(b[0]<a[0]?-1:1)})})
let hold=[] // 悬在身前、马上要炸开的方块
const floats=[];export const float=(s,x,y,o={})=>{for(const f of floats)if(o.big&&f.big&&Math.abs(f.x-x)<40)f.y-=26;return floats.push({s,x,y,t:0,life:.95,c1:'#ffffff',c2:'#ffd24a',sc:1,vy:-46,...o})}
const eqs=[];const showEq=(x,y,s,life=1.1)=>{for(const e of eqs)if(Math.abs(e.x-x)<90&&Math.abs(e.y-y)<20)e.t=1e9;eqs.push({x,y,s,t:0,life})}
const labels=[];export const label=(s,x,y,c='#ffe45a')=>{for(const l of labels)if(Math.abs(l.x-x)<Math.max(40,(txW(l.s)+txW(s))/2+8)&&Math.abs(l.y-y)<15)y=l.y-16;labels.push({s,x,y,t:0,c})}
const SKN={slime:R.JELLY,jelly:R.JELLY,treant:R.LEAF,eel:R.VOLT,knight:R.STEEL,hammerer:R.STEEL,stormmage:R.VOLT,assassin:R.JELLY,mage:R.JELLY,beetle:R.LEAF,gargoyle:R.STEEL,yeti:ICEC,icemage:ICEC,skeleton:WAT,cleric:['#ffffff','#fff6e0','#e8d8c8','#b0a0b8','#6a5a80']},SKIN=q=>SKN[UN[q].kind0]||['#ffe8d0','#d8a080','#a06050','#683840','#38202c']
