// 战斗以外的界面：选魔物、招募、培育室（出战、商店、仓库、牌堆）、战利品、结算、规则和图鉴
// 每帧重画；画按钮的同时登记点击区。改局面只走 game.js
import * as B from './battle.js'
import * as GM from './game.js'
import {STOCK} from './run.js'
import {K,ALL,CARDS} from './rules.js'
import {tok,TC,TN,num,text,textW,ic,paper,sheet,plaque,brass,ribbon,wrap} from './art.js'
import {cube} from './cube.js'
import {TZ} from './art.js'
import {itemTip,cardTip,unitTip,rxRows} from './tips.js'
import {INK} from './pal.js'
import {cl,mix} from './sdf.js'
import {spark,shock,puff,disc,ring,rnd,R,line} from './fx.js'
const{G,A}=GM,{MONS,ROUTES,COST,CAT,ADD,SEALS,KIND,BASE,mk,catSpec}=K
const{rich,richH,drawRich,mark,fx,top,OV,UN,P,S,PI,orgIcon,sealI,crystal,kindOf,txW,rw,row,Wd,C,B:Bt,inR,ease}=B
const T=()=>B.T,blink=()=>B.blink()
// 牌的图和底色。没登记的牌按名字找图
const LOOK=new Proxy(B.LOOK,{get:(t,k)=>t[k]||{k:ic['c_'+k]?'c_'+k:'c_trigger',c:['#54487a','#8274ac']}})
// ---------- 点击区 ----------
let hits=[],hov=null,prs=null,drag=null,pt=[0,0],ptr='mouse'
const hit=(id,x,y,w,h,fn,o={})=>{hits.push({id,x,y,w,h,fn,...o})}
// 只管悬停和长按的区域：头像、装备图标这些点了没反应的东西
let zs=[];const zn=(x,y,w,h,f)=>zs.push({x,y,w,h,f})
export function probe(x,y,touch){const p=touch?4:0,q=G.phase==='pick'||G.phase==='recruit'?B.pickN(x,y):null;for(let i=zs.length;i--;){const z=zs[i];if(x>=z.x-p&&x<=z.x+z.w+p&&y>=z.y-p&&y<=z.y+z.h+p){const t=z.f();return t&&{...t,r:[z.x,z.y,z.w,z.h]}}}const h=at(x,y);if(h&&!(q&&h.id.startsWith('un'))){if(!h.tip)return null;const t=h.tip();return t&&{...t,r:[h.x,h.y,h.w,h.h]}}if(G.phase!=='pick'&&G.phase!=='recruit')return null;if(q)return unitTip(q);return null}
const synAll=(tags,sk)=>syn(tags,sk).map(l=>[Bt(l.a),Wd('+'),Bt(l.b),Wd('='),l.o?Bt(l.o):Wd('菌囊','#9be08a'),Wd('配 '+l.n.slice(0,3).join('、'),'#ffe08a')])
// 东西的详情：正文、刻印、和队伍里的什么起反应
const dTip=s=>{const d=desc(s);if(!d)return null;const k=s.k+(s.c||(s.u??'')+'_'+s.i);return d.card?cardTip(d.card,synAll(tagC(d.card)).length?[0,...synAll(tagC(d.card))]:[]):itemTip(d,k,d.sp?synAll(tagsO(d.sp),d.sp):[])}
const spTip=(sp,k,nosyn)=>itemTip({n:mk(sp).n.replace(/〔.*/,''),ty:typeN(sp),tx:K.make(sp.base,sp.out||undefined,[],sp.name).txt,add:sp.add?.[0],draw:(u,x,y)=>orgI(u,sp,x,y)},k,nosyn?[]:synAll(tagsO(sp),sp))
const sealTip=a=>itemTip({n:ADD[a].n,ty:'刻印',tx:ADD[a].txt+(ADD[a].cap?'。仅限有容量的器官':''),draw:(u,x,y)=>sealBig(u,a,x,y)},'s'+a)
const monTip=i=>{const m=MONS[i],ro=ROUTES[m.route],x=rxOf(ro);return{k:'m'+i,n:m.n,ty:ro.n+'路线',img:(u,x,y)=>face(u,kindOf(m.n),x,y),rows:[[Bt('heart',m.life),Wd('器官位 '+m.slots)],...m.add.flatMap(a=>[0,[Wd('固有 '+ADD[a].n,'#ffe08a')],...B.para(ADD[a].txt,232)]),0,[Wd((G.phase==='recruit'?'带来器官 ':'起始器官 ')+(G.phase==='recruit'?ro.join:ro.organs).map(o=>mk(o).n).join('、'))],...(x?rxRows(x[0]).slice(0,1):[]),...(GM.monOpen(i)?[]:[0,[Wd('最高纪录到第 5 波后解锁')]])]}}
const foeU=(a,k)=>{const L=[...new Map(a.organs.filter(Boolean).map(o=>[mk(o).n,mk(o)])).values()];return{k,n:a.name,ty:'冒险者',img:(u,x,y)=>face(u,kindOf(a.name),x,y),rows:[[Bt('heart',a.life)],...L.flatMap(o=>[0,[Wd(o.n,'#ffe08a')],...B.para(o.txt,232)])]}}
const at=(x,y)=>{for(let i=hits.length-1;i>=0;i--){const h=hits[i],p=h.p||0,q=h.py??p;if(x>=h.x-p&&x<=h.x+h.w+p&&y>=h.y-q&&y<=h.y+h.h+q)return h}return null}
// 木按钮 / 铜按钮：价钱写在按钮上，买不起变灰
function btn(u,id,x,y,w,h,s,fn,o={}){const{cost,gold,on=true,pal,sub,two}=o,can=on&&!(cost>G.run?.gold),dn=prs?.id===id&&hov?.id===id?1:0,hv=hov?.id===id&&can,cs=cost!==undefined&&cost!==null?String(cost).length*7+18:0,w0=txW(s)+cs
  if(gold)brass(u,x+4,y,w-8,h,{down:dn*2,...(can?pal||{}:{f:'#5a4a50',hi:'#786468',sh:'#3c3038',g:'#8a6a50',g2:'#b8987a'})});else plaque(u,x,y+dn,w,h,!can?{f:'#55464a',hi:'#6e5c60',sh:'#392e34',g:'#8a7464'}:hv?{f:'#8e5242',hi:'#c07c5e',sh:'#5a2e28'}:pal||{})
  if(two){const Y=Math.round(y+h/2)+dn,X=Math.round(x+w/2-(String(two).length*7+14)/2),c=can?'#fff6e0':'#a89a94';text(u,s,x+w/2,Y-15,c,.5);crystal(u,X,Y+1);num(u,two,X+14,Y+3,can?'#fff':'#b8a8a4',can?'#e0b0ff':'#988890',1,0);hit(id,x,y,w,h,can?fn:null,{p:o.p||0,dead:!can});return}
  const ty=Math.round(y+h/2-6+dn*(gold?2:1)-(sub?7:0)),c=can?'#fff6e0':'#a89a94';text(u,s,Math.round(x+w/2-w0/2),ty,c);if(cs){const X=Math.round(x+w/2-w0/2)+txW(s)+5;crystal(u,X,ty-1);num(u,cost,X+13,ty+1,can?'#fff':'#b8a8a4',can?'#e0b0ff':'#988890',1,0)}
  if(sub)text(u,sub,Math.round(x+w/2),ty+14,can?'#e8c8a0':'#948680',.5);const q=o.p??Math.max(4,Math.ceil((44-h)/2));hit(id,x,y,w,h,can?fn:null,{p:Math.min(q,4),py:q,dead:!can})}
// ---------- 图 ----------
const Rcol=['#a8694e','#4a86d8','#a860e0'],Rname=['普通','稀有','史诗']
const orgI=(u,sp,X,Y,z=38)=>orgIcon(u,mk(sp),X,Y,z)
function cardI(u,a,X,Y,w=36){const l=LOOK[a],r=w/2,im=ic[l.k]||ic['o_'+l.k],iw=im.width>im.height*3?im.height:im.width,q=Math.min((w-2)/Math.max(iw,im.height),.8),z=Math.round(iw*q),zh=Math.round(im.height*q);X=Math.round(X);Y=Math.round(Y);u.fillStyle=INK;u.fillRect(X-r-1,Y-r-1,w+2,w+2);u.fillStyle=l.c[0];u.fillRect(X-r,Y-r,w,w);u.fillStyle=l.c[1];u.fillRect(X-r,Y-r,w,1);u.fillRect(X-r,Y-r,1,w);u.drawImage(im,im.width>iw?iw*2:0,0,iw,im.height,X-(z>>1),Y-(zh>>1),z,zh)
  if(l.t){u.drawImage(cube[l.t]||tok[l.t],X-r-5,Y-r-5);num(u,'+'+l.q,X-r+14,Y-r+2,'#fff','#fff',1,.5)}}
function sealBig(u,a,X,Y){const im=ic['s_'+a]||ic.s_absorb;u.drawImage(im,Math.round(X-im.width/2),Math.round(Y-im.height/2))}
const face=(u,k,X,Y,el)=>{X=Math.round(X);Y=Math.round(Y);u.fillStyle=INK;u.fillRect(X-20,Y-20,40,40);u.fillStyle=el?'#d8a03c':'#8a5a44';u.fillRect(X-19,Y-19,38,38);u.fillStyle='#3a2c3e';u.fillRect(X-18,Y-18,36,36);u.fillStyle='#4a3a4e';u.fillRect(X-18,Y+4,36,14);const im=ic['p_'+k];if(im)u.drawImage(im,X-18,Y-18)}
// 一格：羊皮纸底，选中有亮边
function cell(u,id,x,y,w,h,fn,o={}){const on=o.on,hv=hov?.id===id,b=o.b||'#b08a62';const Y=y-(on?1:0);if(on){u.fillStyle=blink()?'#fff3b0':'#ffc84a';u.fillRect(x-3,Y-3,w+6,h+6)}sheet(u,x,Y,w,h,o.dim?{f:'#a08874',hi:'#b89e88',sh:'#806a58'}:hv||on?{f:'#ecd0a2',hi:'#fff0c8'}:{});u.fillStyle=b;u.fillRect(x+2,Y+2,w-4,2);u.fillRect(x+2,Y+h-4,w-4,2);if(fn!==undefined)hit(id,x,y,w,h,fn,{src:o.src,p:o.p||1,tip:o.tip});return Y}
// 能和队伍里的什么起反应：写成一行小公式，后面是搭配的器官或牌
// 名字带 @ 的生成在自己身体里，不带的会释放给敌方，两种不会相遇
const RX=[['fire','oil','boom'],['ember','oil','boom'],['frost','water','ice'],['pos','neg','volt'],['spore@','food@',null],['spore','food',null],['ember','hit','fire'],['fire','spore','ember'],['water','spore','spore']]
const tagsO=sp=>{const b={bed:'spore@',food:'food@'}[sp.base];return[...(mk(sp).own||[]),...(b?[b]:[])]},tagC=c=>{const t={pour:'oil',kindle:'ember'}[c]||LOOK[c].t;return t?t==='spore'||t==='food'?[t,t+'@']:[t]:[]}
function syn(tags,skip){const r=G.run,L=[];if(!r?.units)return L;for(const[a,b,o]of RX)for(const[x,y]of[[a,b],[b,a]]){if(!tags.includes(x))continue;const n=new Set();r.units.forEach(u=>u.organs.forEach(z=>{if(z&&z!==skip&&tagsO(z).includes(y))n.add(mk(z).n.replace(/〔.*/,''))}));if(!n.size&&r.deck.some(c=>tagC(c).includes(y)))n.add(TN[y.replace('@','')]+'牌');if(n.size)L.push({a:x.replace('@',''),b:y.replace('@',''),o,n:[...n]})}return L}
function synRow(u,L,x,y,w){if(!L.length)return;const l=L[0],c=[Bt(l.a),Wd('+'),Bt(l.b),Wd('='),l.o?Bt(l.o):Wd('身体内长菌囊')];paper(1);row(u,x,y,c);const z=rw(c)+4;let s='';for(const n of l.n){const t=s?s+'、'+n:'配 '+n;if(z+txW(t)>w)break;s=t}text(u,s,x+z,y,'#ffe08a');paper(0)}
const rxOf=ro=>{const t=new Set([...ro.organs.flatMap(o=>tagsO(K.spec(mk(o)))),...ro.deck.flatMap(tagC)]);return RX.find(([a,b])=>t.has(a)&&t.has(b))}
// ---------- 动画：飞行的图标 ----------
const anims=[];const flyI=(draw,a,b,ms=380)=>new Promise(r=>anims.push({draw,a,b,t:0,d:ms/1000,r}));let lastT=0,goldV=0
// ---------- 舞台 ----------
// tab 右栏第几页，sel 选中的东西，look 在看哪支预告（不影响选好的对手），view 战利品阶段在看队伍，F 仓库筛选，fm 展开的筛选项
let prev=null,gp=0,sel=null,tab='go',page=0,pickI=0,conf=0,foeSel=0,look=null,view=false,F={},fm=null,note='',noteT=0,bookOn=false,bookTab='rule',bookY=0,bookMax=0,bookV=0,overT=0
export const isBook=()=>bookOn||!!G.notice
const say=s=>{note=s;noteT=3.2}
const PW=()=>Math.min(390,Math.max(308,B.W-340)),PX=()=>B.W-PW()-6,AW=()=>PX()-10
const fake=cfg=>K.newGame(1,[cfg,{units:[],deck:[],plays:0}])
// 队伍表：每只魔物一行，最多三行，贴着底部的按钮往上排。左边头像、生命，右边按次序排器官位
const tendOn=()=>G.phase==='tend'||G.phase==='drop'&&view
function RG(){const n=G.run.units.length,h=B.H>=385?54:n>2?50:54,w=AW()-4,sw=Math.min(54,Math.floor((w-102)/5)),y=B.H-45-n*(h+3);return{n,h,w,sw,x:6,y,sx:6+w-5*sw}}
const rowY=(g,u)=>g.y+u*(g.h+3),slotR=(u,i)=>{const g=RG();return[g.sx+i*g.sw,rowY(g,u)+2,g.sw-2,g.h-5]},slotC=(u,i)=>{const r=slotR(u,i);return[r[0]+(r[2]>>1),r[1]+18]}
// 地面：培育室里抬到队伍表上沿，别的界面照旧
const floorY=()=>tendOn()?Math.min(B.GY,RG().y-7):B.GY
const fitFloor=()=>{const y=floorY();if(B.v.gy!==y||B.v.W!==B.W||B.v.H!==B.H)B.v.size(B.W,B.H,y)}
const midN=n=>n<2?2.2:n<3?1.9:B.H>=385?1.7:1.45
function layT(){const X={},L=[...G.run.units].reverse(),m=midN(L.length);for(const x of L)UN[x.id].mid=m;const w=L.map(x=>UN[x.id].hw(0)*2),g=Math.max(2,(AW()-w.reduce((a,b)=>a+b,0))/(L.length+1));let a=g+4;L.forEach((x,i)=>{X[x.id]=a+w[i]/2-B.W/2;a+=w[i]+g});return X}
// 按队伍重摆：编号没变的单位沿用
export function restage(now){const r=G.run,s=fake({units:r.units.map(x=>({name:MONS[x.mon].n,life:x.life,organs:x.organs,innate:MONS[x.mon].add})),deck:r.deck});s.sides[0].mons.forEach((m,i)=>m.id=r.units[i].id);B.stage(s,'tend',true);B.setLay(layT);for(const x of r.units)if(B.isO(x.id))B.openU(x.id,0,1);B.lay(now);fitFloor();B.syncAll()}
const orgsOf=(i,rec)=>{const mo=MONS[i],ro=ROUTES[mo.route],L=rec?ro.join:ro.organs;return Array.from({length:mo.slots},(x,k)=>L[k]?K.spec(mk(L[k])):null)}
function showPick(i,first){pickI=i;prev=null;const mo=MONS[i],s=fake({units:[{name:mo.n,life:mo.life,organs:orgsOf(i,G.phase==='recruit'),innate:mo.add}],deck:['go']});s.sides[0].mons[0].id='mP';const had=UN.mP?.kind0!==kindOf(mo.n);B.stage(s,'tend',!had);B.setLay(()=>({mP:(296+B.W)/2+6-B.W/2}));B.openU('mP',1,1);B.lay(1)
  if(had){const U=UN.mP;U.open.x=.2;U.sq.v=-5;if(!first)for(let j=0;j<16;j++)puff(B.bfx,P({x:U.x,y:0,z:0})[0]+rnd(-60,60),B.GY-rnd(0,50),{vx:rnd(-70,70),vy:-rnd(5,50),r:rnd(3,8),life:rnd(.3,.6)})}}
export function enter(){back=null;grab=null;anims.length=0;noteT=0;prev=null;sel=null;conf=0;page=0;look=null;view=false;F={};fm=null;drag=prs=hov=null;goldV=G.run?.gold||0;B.clearB();const ph=G.phase,r0=G.run?.wave;if(ph==='pick'||ph==='recruit'){if(!GM.monOpen(pickI)||ph==='recruit'&&!GM.canRecruit(pickI))pickI=MONS.findIndex((m,i)=>ph==='recruit'?GM.canRecruit(i):GM.monOpen(i));showPick(pickI,1)}else if(ph==='tend'){tab=r0>1&&(r0>15?r0%3===1:STOCK.includes(r0))?'shop':'go';foeSel=0;restage(1);if(G.note)say(G.note);else if(G.run.wave===1)say('拖动器官可以换位')}else{if(ph==='drop')restage(1);else B.setMode('over');overT=T()}fitFloor()}
const go=f=>B.swapTo(async()=>{await f();enter()})
export const toFight=i=>{if(!GM.ready()||G.sandbox)return;return B.swapTo(async()=>{const g0=G.run.gold,s=GM.fight(i);B.setGold(g0,G.foe.gold);B.v.size(B.W,B.H,B.GY);B.setLay(null);B.battle(s,onEnd);await B.wait(30)})}
const onEnd=(win,st)=>{if(!G.sandbox)go(()=>{if(win)GM.won(st);else GM.lost()})}
// ---------- 首次释放 ----------
// 没人干预时第几回合第一次释放：容量 ÷ 每回合生成量。0 不释放，-1 要等条件触发
const first=sp=>{const o=mk(sp);if(!o?.cap)return 0;const n=o.lines.filter(l=>l.w==='turn').flatMap(l=>l.acts).reduce((a,c)=>a+(c[0]==='gen'&&c[1]==='self'&&o.own.includes(c[2])?c[3]||0:0),0);return n?Math.ceil(o.cap/n):-1}
const fT=n=>n>0?String(n):n?'条件':'无',fL=n=>n>0?'首次释放 第 '+n+' 回合':n?'条件触发后释放':'不释放'
const cmpC=(a,b)=>b>0&&(a<=0||b<a)?1:a>0&&(b<=0||b>a)?-1:0
// ---------- 拖动 ----------
// 拖着什么、指到哪里、松手会怎样：tgt() 一处算清，高亮、提示、松手共用
let back=null,grab=null
const dp=()=>[pt[0],pt[1]-(ptr==='touch'?26:10)],same=(a,b)=>!!a&&!!b&&a.k===b.k&&a.i===b.i&&a.c===b.c&&a.u===b.u,hid=s=>same(drag?.src,s)||same(back,s)
const onm=o=>o?mk(o).n.replace(/〔.*/,''):'',volt=()=>G.run.units.some(x=>x.organs.some(o=>o&&tagsO(o).some(t=>t==='pos'||t==='neg')))
const can=(s,u,i)=>{const r=G.run,a=r.units[u]?.organs;if(!a||i>=a.length)return false;const t=a[i];if(s.k==='own')return!(s.u===u&&s.i===i);if(s.k==='oseal'){const o=r.units[s.u].organs[s.i];return!!t&&t!==o&&K.sealOk(t,o.add[0])}const p=putSrc(s);return!!p&&costOf(s)<=r.gold&&A.fits(p,u,i)}
const slotable=s=>!!s&&(s.k==='own'||s.k==='oseal'||!!putSrc(s))
const sealK=s=>{const r=G.run;return s.k==='seal'?r.seals[s.i]:s.k==='bseal'?r.shop.seals[s.i]?.k:s.k==='oseal'?r.units[s.u].organs[s.i]?.add?.[0]:null}
const zPanel=()=>[PX(),34,PW(),B.H-40],zDet=()=>[PX()+5,B.H-117,PW()-10,106],zStage=()=>[8,62,AW()-4,B.H-106],zTab=j=>{const w=Math.floor(PW()/4);return[PX()+j*w,2,w,32]}
function slotAt(x,y){const r=G.run,g=RG();if(x<g.sx-4||x>g.x+g.w+6)return null;const u=Math.floor((y-g.y)/(g.h+3)),i=cl(Math.floor((x-g.sx)/g.sw),0,4);return r.units[u]&&i<r.units[u].organs.length?[u,i]:null}
const unitAt=(x,y)=>{const g=RG(),u=Math.floor((y-g.y)/(g.h+3));if(x<g.sx&&x>0&&G.run.units[u]&&y>=g.y)return u;return G.run.units.findIndex(a=>Math.abs(x-P({x:UN[a.id].x,y:0,z:0})[0])<36&&y>g.y-100&&y<g.y)}
// 运动神经超过上限时提示。s 装到 u 的 i 格以后算几件
const isNv=o=>!!o&&mk(o).base==='nerve',NV3='同一次释放最多 '+K.NERVES+' 件运动神经生效',nv3=u=>G.run.units[u]?.organs.filter(isNv).length>K.NERVES
const nvTo=(s,u,i)=>{if(!s||sealK(s))return false;const a=G.run.units[u]?.organs;if(!a)return false;const o=s.k==='own'?G.run.units[s.u].organs[s.i]:desc(s)?.sp;return isNv(o)&&a.filter((x,j)=>j!==i&&!(s.k==='own'&&s.u===u&&s.i===j)&&isNv(x)).length>=K.NERVES}
// 放不下时说明原因；放得下时说明放下以后怎样
function why(s,u,i){const r=G.run,t=r.units[u].organs[i],sl=sealK(s);if(!can(s,u,i))return costOf(s)>r.gold?'魔素不足':!t?'刻印要装在器官上':ADD[sl].n+'不能装在'+onm(t)
  if(nvTo(s,u,i))return NV3
  if(s.k==='own')return(t?'与'+onm(t)+'交换':'移到空位')+(volt()?'，正负电按新次序移动':'');if(sl)return'装到'+onm(t)+(t.add?.length?'，换下'+ADD[t.add[0]].n:'')
  const d=desc(s),a=t?first(t):0,b=first(d.sp);return(s.k==='buy'?'购买，':'')+(t?'替换'+onm(t):'装到空位')+(t&&(a||b)?'，首次释放 '+fT(a)+' → '+fT(b)+(b>0?' 回合':''):'，'+fL(b))}
function tgt(){const s=drag?.src;if(!s||s.k==='mon')return null;const r=G.run,[x,y]=dp(),O=s.k==='own'||s.k==='oseal'?r.units[s.u].organs[s.i]:null
  if(slotable(s)){let p=slotAt(x,y);if(!p){const u=unitAt(x,y);if(u>=0){const i=r.units[u].organs.findIndex((o,i)=>!o&&can(s,u,i));if(i>=0)p=[u,i]}}
    if(p&&!(O&&p[0]===s.u&&p[1]===s.i))return{p,ok:can(s,...p),s:why(s,...p),go(){if(s.k==='own')swapO(s,p,dp());else if(s.k==='oseal')moveS(s,p);else install(...p)}}}
  if(O&&(inR(zPanel(),x,y)||inR(zTab(2),x,y)))return{z:'bag',ok:true,s:s.k==='own'?'卸下'+onm(O)+'，存入仓库':'卸下'+ADD[O.add[0]].n+'，存入仓库',go(){takeOff(s,dp())}}
  if((s.k==='buy'||s.k==='bseal')&&inR(zTab(2),x,y)){const ok=costOf(s)<=r.gold;return{z:'tab',ok,s:ok?'购买，存入仓库':'魔素不足',go(){buyIn(s,dp())}}}
  if(s.k==='bag'&&inR(zDet(),x,y))return{z:'det',ok:true,s:'卖出'+onm(r.bag[s.i])+'，魔素 +'+GM.sellV(r.bag[s.i]),go(){A.sell(s.i);sel=null;after()}}
  if(s.k==='bcard'&&(inR(zStage(),x,y)||inR(zTab(3),x,y))){const ok=costOf(s)<=r.gold;return{z:'deck',ok,s:ok?'购买'+CARDS[r.shop.cards[s.i].k].n+'，加入牌堆':'魔素不足',go(){buyIn(s,dp())}}}
  if(s.k==='card'&&inR(zDet(),x,y)){const ok=GM.cutCost()<=r.gold;return{z:'det',ok,s:ok?'删除'+CARDS[s.c].n:'魔素不足',go(){A.cut(s.c);sel=null;after()}}}
  return null}
// 器官交换位置：两件各自飞到对方的格子
function swapO(s,[v,j],from){const r=G.run,o=r.units[s.u].organs[s.i],t=r.units[v].organs[j],a=slotC(s.u,s.i),b=slotC(v,j);if(!A.mv(s.u,s.i,v,j))return;sel=null;after();fall(v,j,o,from||a);if(t)fall(s.u,s.i,t,b)}
function moveS(s,[v,j]){if(!A.mvSeal(s.u,s.i,v,j))return;sel={k:'own',u:v,i:j};after();pop(v,j)}
const tabC=j=>{const z=zTab(j);return[z[0]+z[2]*.55,z[1]+20]}
function takeOff(s,from){const d=desc(s);if(!(s.k==='own'?A.rm(s.u,s.i):A.unseal(s.u,s.i)))return;sel=null;after();flyI((c,X,Y)=>d.draw(c,X,Y),from,tabC(2),280)}
// 买下：器官、刻印进仓库，牌进牌堆
function buyIn(s,from){const d=desc(s);if(!(s.k==='buy'?A.buy(s.i):s.k==='bseal'?A.buyseal(s.i):A.card(s.i)))return;sel=null;after();flyI((c,X,Y)=>d.draw(c,X,Y),from||s.at||pt,tabC(s.k==='bcard'?3:2),280)}
// 正在飞过来的格子先空着，落下时弹一下
const land=new Map()
function fall(u,i,sp,from,ms=260){const k=u+'_'+i,b=slotC(u,i);land.set(k,1);flyI((c,x,y)=>orgI(c,sp,x,y),from,b,ms).then(()=>{land.delete(k);pop(u,i)})}
// 拖魔物：舞台上越过旁边那只的中线、队伍表里移到别的行，就换位，松手存下
const swapU=(i,j)=>{const r=G.run;[r.units[i],r.units[j]]=[r.units[j],r.units[i]];grab.t=T();restage()}
const monX=()=>{const id=grab?.id;if(!id||!UN[id])return;const r=G.run,i=r.units.findIndex(a=>a.id===id);if(Math.abs(T()-grab.t)<.12)return
  if(grab.row){const g=RG(),j=cl(Math.floor((pt[1]-g.y)/(g.h+3)),0,g.n-1);if(j!==i)swapU(i,i+Math.sign(j-i));return}
  const U=UN[id];U.x=U.px=cl(pt[0],30,AW()-20)-B.W/2-grab.dx;const c=pt[0]-B.W/2-grab.dx;for(const[j,f]of[[i-1,1],[i+1,-1]]){const n=r.units[j];if(n&&(c-UN[n.id].home)*f+UN[id].hw(0)/2>0){swapU(i,j);UN[n.id].sq.v-=3;break}}}
function startDrag(src){drag={src};if(src.k==='mon'){const id=G.run.units[src.u].id;grab={id,row:src.row,dx:prs.x0-P({x:UN[id].x,y:0,z:0})[0],was:G.run.units.map(a=>a.id),t:0};UN[id].sq.v+=5;sel=null}else if(src.k!=='oseal')sel={...src}}
function endDrag(ok){const s=drag.src,t=ok?tgt():null;if(s.k==='mon'){if(!ok)A.order(grab.was);const g=grab;grab=null;UN[g.id].sq.v-=5;drag=null;after();return}
  if(t?.ok){t.go();drag=null;return}if(t&&!t.ok)say(t.s);const d=desc(s),a=dp();drag=null;if(d&&s.at){back=s;flyI((c,x,y)=>d.draw(c,x,y),a,s.at,200).then(()=>{back=null})}}
function zoneBox(u,r,s,on,bad){const[x,y,w,h]=r.map(Math.round);u.fillStyle=on?'rgba(40,20,24,.72)':'rgba(40,20,24,.5)';u.fillRect(x,y,w,h);u.fillStyle=bad?'#c05048':on?blink()?'#fff3b0':'#ffc84a':'#b08a62';for(const q of[[x,y,w,2],[x,y+h-2,w,2],[x,y,2,h],[x+w-2,y,2,h]])u.fillRect(...q);if(!s)return;const tw=txW(s)+20,X=Math.round(x+w/2-tw/2);sheet(u,X,y+10,tw,21,{b:bad?'#c05048':'#c8863c'});paper(1);text(u,s,Math.round(x+w/2),y+15,bad?'#ff8a7a':'#fff',.5);paper(0)}
function drawDrag(u){const s=drag?.src;if(!s||s.k==='mon')return;const t=tgt(),r=G.run
  if(s.k==='own'||s.k==='oseal')zoneBox(u,zPanel(),s.k==='own'?'拖到这里卸下':'拖到这里卸下刻印',t?.z==='bag')
  else if(s.k==='bag')zoneBox(u,zDet(),'拖到这里卖出，魔素 +'+GM.sellV(r.bag[s.i]),t?.z==='det')
  else if(s.k==='card')zoneBox(u,zDet(),'拖到这里删除，花费 '+GM.cutCost()+' 魔素',t?.z==='det',GM.cutCost()>r.gold)
  else if(s.k==='bcard')zoneBox(u,zStage(),'拖到这里购买，花费 '+costOf(s)+' 魔素',t?.z==='deck',costOf(s)>r.gold)
  else if(s.k==='buy'||s.k==='bseal')zoneBox(u,zTab(2),'',t?.z==='tab',costOf(s)>r.gold)
  if(t?.p){const[x,y,w,h]=slotR(...t.p),c=t.ok?blink()?'#fff3b0':'#ffc84a':'#e05a4a';u.fillStyle=c;for(const q of[[x-2,y-2,w+4,2],[x-2,y+h,w+4,2],[x-2,y-2,2,h+4],[x+w,y-2,2,h+4]])u.fillRect(...q)}
  const d=desc(s),[x,y]=dp();if(d){u.fillStyle='rgba(10,6,16,.35)';u.fillRect(Math.round(x)-12,Math.round(y)+19,24,3);d.draw(u,Math.round(x),Math.round(y))}}
const after=()=>{GM.save();restage()}
// 放不下的正文截断加省略号，全文在悬停详情里
const fitL=(l,n)=>{if(l.length<=n)return l;const r=l.slice(0,n),z=r[n-1]=[...r[n-1]];for(let k=0;k<2&&z.length&&!z.at(-1).t;k++)z.pop();z.push({c:'…'});return r}
// ---------- 详情 ----------
const catOf=o=>CAT.find(c=>c.base===o.base&&(c.out||'foe')===(o.out||'foe'))||CAT.find(c=>c.base===o.base)
const typeN=o=>KIND[catOf(o)?.kind]||'装备'
// src：点中的东西 → 名字、类别、正文、图
function desc(s){const r=G.run;if(!s)return null
  if(s.k==='own'||s.k==='bag'||s.k==='buy'){const sp=s.k==='own'?r.units[s.u]?.organs[s.i]:s.k==='bag'?r.bag[s.i]:r.shop?.organs[s.i]?.o;if(!sp)return null;const b=K.make(sp.base,sp.out||undefined,[],sp.name),c=catOf(sp);return{n:b.n.replace(/〔.*/,''),ty:typeN(sp)+(c?' '+Rname[c.rar]:''),tx:b.txt,add:sp.add?.[0],sp,draw:(u,x,y)=>orgI(u,sp,x,y)}}
  if(s.k==='seal'||s.k==='bseal'||s.k==='oseal'){const a=sealK(s);return a&&{n:ADD[a].n,ty:K.SEAL_ROUTE[a]?ROUTES[K.SEAL_ROUTE[a]].n+'刻印':'通用刻印',tx:ADD[a].txt+(ADD[a].cap?'。仅限有容量的器官':''),draw:(u,x,y)=>sealBig(u,a,x,y)}}
  if(s.k==='card'||s.k==='bcard'){const a=s.k==='card'?s.c:r.shop?.cards[s.i]?.k;return a&&{n:CARDS[a].n,ty:K.CARD_RANK[a]===2?'特殊牌':'普通牌',tx:CARDS[a].txt,card:a,draw:(u,x,y)=>cardI(u,a,x,y)}}return null}
const putSrc=s=>s&&({bag:{kind:'bag',i:s.i},buy:{kind:'buy',i:s.i},seal:{kind:'seal',i:s.i},bseal:{kind:'buyseal',i:s.i}})[s.k]
const SHOP={buy:'organs',bseal:'seals',bcard:'cards'},goods=s=>G.run.shop?.[SHOP[s.k]]?.[s.i],costOf=s=>goods(s)?.cost||0
// 安装：图标飞进器官位，落下时弹一下
function install(u,i){const s=sel,d=desc(s);if(!putSrc(s)||!can(s,u,i))return;const a=drag?dp():s.at||pt;sel=null;drag=null;if(!A.put(putSrc(s),u,i))return;after();if(d.sp){fall(u,i,d.sp,a,330)}else flyI((c,x,y)=>d.draw(c,x,y),a,slotC(u,i),330).then(()=>pop(u,i))}
const pops=new Map()
function pop(u,i,c=[R.OIL,R.STEEL]){if(!tendOn()||!G.run.units[u])return;const[x,y]=slotC(u,i);pops.set(u+'_'+i,T());shock(fx,x,y,{r:26});for(let j=0;j<12;j++){const a=rnd(6.28);spark(fx,x+Math.cos(a)*14,y+S(a)*14,{vx:Math.cos(a)*rnd(40,130),vy:S(a)*rnd(40,130)-20,life:rnd(.25,.5),c:c[j%c.length],g:180,w:2})}const U=UN[G.run.units[u].id];if(U)U.sq.v-=3}
// ---------- 画 ----------
function bar0(u){const r=G.run,ph=G.phase;let x=6;const pl=(s,c)=>{const w=txW(s)+16;plaque(u,x,6,w,21);text(u,s,x+8,10,c||'#ffe08a');x+=w+6};if(ph==='pick')pl('魔物培育');else pl('第 '+r.wave+' 波'+(r.asc?'　难度 '+r.asc:''))
  btn(u,'rule',x,6,40,21,'规则',()=>openBook());x+=46;if(ph==='tend'||ph==='recruit'){btn(u,'new',x,6,conf?64:40,21,conf?'确认重开':'重开',()=>{if(conf)go(()=>GM.newRun());else conf=3},conf?{pal:{f:'#a8383e',hi:'#d0605a',sh:'#6a1f30'}}:{});x+=conf?70:46}return x}
function goldBox(u,x,y){const g=Math.round(goldV),w=txW('魔素')+String(g).length*7+34;plaque(u,x,y,w,21,{f:'#3a2c4a',hi:'#5c4a74',sh:'#241a30'});crystal(u,x+7,y+3);text(u,'魔素',x+22,y+4,'#e8d0ff');num(u,g,x+26+txW('魔素'),y+6,'#fff','#e0b0ff',1,0);return w}
function units(b,hot){for(const q in UN)if(B.vis(q)){B.bar(b,q)}for(const ph of[0,1])for(const q in UN)if(B.vis(q)&&UN[q].open.x>.3){const ui=G.run?.units?.findIndex(x=>x.id===q)??-1;for(const i of B.seats(q)){const o=OV[q][i];if(o.sh.x>.05)B.drawOrg(b,q,o,ui>=0&&hid({k:'own',u:ui,i})?null:B.org(q,i),i,ph,{tend:1,hot:drag?.src&&slotable(drag.src)?ui>=0&&can(drag.src,ui,i):hot&&ui>=0&&fits(ui,i)&&!(sel.to&&!(sel.to[0]===ui&&sel.to[1]===i))||sel?.k==='own'&&sel.u===ui&&sel.i===i})}}B.nodes(b)}
// 选魔物、招募
function drawPick(u,b){const rec=G.phase==='recruit',mo=MONS[pickI],ro=ROUTES[mo.route],lx=8,tw=68,th=Math.min(84,Math.floor((B.H-54-(!rec&&G.meta.asc?34:8))/3)-6);units(b);bar0(u);const t=rec?'招募魔物':'选择魔物';text(u,t,lx+2,37,'#ffe08a');text(u,rec?'自带器官，加入队伍末位，不加牌':G.meta.best<1?'点器官和牌可以查看效果':'最高纪录 第 '+G.meta.best+' 波'+(G.meta.clears?'，通关 '+G.meta.clears+' 次':''),lx+txW(t)+12,37,'#e8d8c8')
  MONS.forEach((m,i)=>{const x=lx+(i%4)*(tw+4),y=54+(i/4|0)*(th+6),ok=rec?GM.canRecruit(i):GM.monOpen(i),inT=rec&&G.run.units.some(a=>a.mon===i),on=i===pickI;const Y=cell(u,'m'+i,x,y,tw,th,ok?()=>showPick(i):null,{on,dim:!ok,b:ok?'#b08a62':'#806a58',tip:()=>monTip(i)});if(!ok)u.globalAlpha=.45;face(u,kindOf(m.n),x+tw/2,Y+(th>>1)-7);u.globalAlpha=1;paper(1);text(u,ok||inT?m.n:'第 5 波解锁',x+tw/2,Y+(th>>1)+16,ok?'#fff':'#b8b0d0',.5);if(inT){paper(0);text(u,'已在队伍',x+tw/2,Y+22,'#ffe08a',.5,INK)}paper(0)})
  const y2=54+3*(th+6)+2;if(!rec&&G.meta.asc){btn(u,'a-',lx,y2,30,24,'－',()=>{G.asc--},{on:G.asc>0,p:6});text(u,'难度 '+G.asc,lx+68,y2+6,'#ffe08a',.5);btn(u,'a+',lx+106,y2,30,24,'＋',()=>{G.asc++},{on:G.asc<G.meta.asc,p:6});text(u,G.asc?'冒险者生命 +'+G.asc*15+'%':'标准',lx+148,y2+6,'#e8d8c8')}
  const X=302,w=B.W-X-8,y=B.GY+34,h=B.H-y-7;B.seats('mP').forEach(i=>{const o=OV.mP?.[i],g=B.org('mP',i);if(o&&g)hit('po'+i,o.x.x-22,o.y.x-22,44,48,()=>{prev=prev?.i===i?null:{i,sp:K.spec(g)}},{tip:()=>spTip(K.spec(g),'po_'+i,1)})});sheet(u,X,y,w,h);if(prev){const d=prev.c?{n:CARDS[prev.c].n,ty:'牌',tx:CARDS[prev.c].txt,draw:(u,x,y)=>cardI(u,prev.c,x,y)}:{n:mk(prev.sp).n,ty:typeN(prev.sp),tx:mk(prev.sp).txt,draw:(u,x,y)=>orgI(u,prev.sp,x,y)};u.fillStyle=INK;u.fillRect(X+10,y+12,42,42);u.fillStyle='#3a2c3e';u.fillRect(X+11,y+13,40,40);d.draw(u,X+31,y+33);paper(1);text(u,d.n,X+60,y+12,'#fff');text(u,d.ty,X+68+txW(d.n),y+12,'#b8b0d0');drawRich(u,rich(mark(d.tx),w-72),X+60,y+28);paper(0);btn(u,'pback',X+10,B.H-37,70,24,'返回',()=>{prev=null},{p:8});btn(u,'pick',B.W-106,B.H-38,94,26,rec?'招募':'选择',()=>go(()=>GM.pickMon(pickI)),{gold:1,pal:{f:'#a8383e',hi:'#d0605a',sh:'#6a1f30'},p:8});return}ribbon(u,X+14,y-8,txW(ro.n+'路线')+16);text(u,ro.n+'路线',X+22,y-7,'#fff6e0');paper(1);{const q=rxOf(ro);if(q){const c=[C(q[0]),Wd('+'),C(q[1]),Wd('='),q[2]?C(q[2]):Wd('菌囊','#ffe08a')];row(u,X+12,y+h-22,c)}}const fy=y+13;row(u,X+12,fy,[Bt('heart',mo.life),Wd('器官位 '+mo.slots)]);let yy=fy+17;for(const a of mo.add){sealI(u,X+19,yy+7,a);text(u,'固有 '+ADD[a].n,X+30,yy,'#ffe08a');const L=rich(mark(ADD[a].txt),w-24);paper(0);paper(1);drawRich(u,L.slice(0,3),X+12,yy+15);yy+=17+L.length*15}paper(0)
  if(!rec){const c={};ro.deck.forEach(a=>c[a]=(c[a]||0)+1);const ks=Object.keys(c);let cx=X+Math.max(112,rw([Bt('heart',mo.life),Wd('器官位 '+mo.slots)])+24);paper(1);text(u,'牌 '+ro.deck.length,cx,fy,'#b8b0d0');paper(0);cx+=txW('牌 '+ro.deck.length)+16;for(const a of ks){cardS(u,a,cx,fy+6);hit('pc'+a,cx-11,fy-12,30,38,()=>{prev={c:a}},{tip:()=>cardTip(a)});num(u,c[a],cx+11,fy+8,'#fff','#fff',1,0);cx+=28}}else{const L=orgsOf(pickI,1).filter(Boolean);let cx=X+Math.max(112,rw([Bt('heart',mo.life),Wd('器官位 '+mo.slots)])+24);paper(1);text(u,'带来 '+L.map(onm).join('、'),cx,fy,'#1f5c94');paper(0)}
  btn(u,'pick',B.W-106,B.H-38,94,26,rec?'招募':'选择',()=>go(()=>GM.pickMon(pickI)),{gold:1,pal:{f:'#a8383e',hi:'#d0605a',sh:'#6a1f30'},p:8})}
function cardS(u,a,X,Y){const l=LOOK[a],im=ic[l.k]||ic['o_'+l.k],iw=im.width>im.height*3?im.height:im.width,zh=Math.round(16*Math.min(1,im.height/iw)),zw=Math.round(16*Math.min(1,iw/im.height));u.fillStyle=INK;u.fillRect(X-9,Y-9,18,18);u.fillStyle=l.c[0];u.fillRect(X-8,Y-8,16,16);u.drawImage(im,im.width>iw?iw*2:0,0,iw,im.height,X-(zw>>1),Y-(zh>>1),zw,zh)}
// 培育室：左边舞台和队伍表，右边四页和详情。战利品阶段也用它看队伍和牌堆，那时只能看
const ro=()=>G.phase!=='tend'
function drawTend(u,b){const r=G.run,g=RG();for(const x of r.units){const U=UN[x.id],[X]=P({x:U.x,y:0,z:0}),h=U.ht(0)+(U.w?14*U.mid:U.plume?10:0);text(u,MONS[x.mon].n,X,Math.max(58,B.v.gy-h-20),'#fff',.5);hit('st'+x.id,X-34,Math.max(56,B.v.gy-h-6),68,Math.max(20,Math.min(h,B.v.gy-60)),()=>pickU(r.units.indexOf(x)),{src:!ro()&&r.units.length>1?{k:'mon',u:r.units.indexOf(x)}:null,tip:()=>mineTip(x)})}
  let x=bar0(u);x+=goldBox(u,x,6)+6;r.units.forEach((m,ui)=>drawRow(u,g,m,ui))
  const ok=GM.ready();if(ro())btn(u,'goD',8,B.H-38,AW()-4,30,'返回战利品',()=>{view=false;sel=null},{gold:1,pal:RED,p:8});else btn(u,'goT',8,B.H-38,AW()-4,30,!ok?'有魔物没有器官':tab!=='go'?'选择对手':'迎战',()=>{if(tab!=='go'){tab='go';sel=null;look=null}else toFight(r.offer.length>1?foeSel:0)},{gold:1,on:ok,pal:RED,p:8})
  {const t=tgt(),mi=grab?r.units.findIndex(a=>a.id===grab.id):-1,s=mi>=0?MONS[r.units[mi].mon].n+(mi?'在第 '+(mi+1)+' 位':'在最前，先受到攻击'):t?t.s:drag?.src?'':noteT>0?note:ro()||!slotable(sel)?'':costOf(sel)>r.gold?'魔素不足':sel.k==='own'?'点另一格交换位置':sel.k.includes('seal')?'选择要装刻印的器官':'选择器官位，数字是首次释放的回合',n3=r.units.findIndex((_,i)=>nv3(i));const say1=(s,y,b)=>{const w=txW(s)+20;sheet(u,Math.round(8+AW()/2-w/2),y,w,20,{b});paper(1);text(u,s,Math.round(8+AW()/2),y+4,'#fff',.5);paper(0)};if(s)say1(s,33,t&&!t.ok?'#c05048':t||mi>=0||noteT>0?'#c8863c':'#4a6a9a')
    if(n3>=0&&s!==NV3)say1((r.units.length>1?MONS[r.units[n3].mon].n+'：':'')+NV3,s?55:33,'#c05048')}
  drawPanel(u)}
const RED={f:'#a8383e',hi:'#d0605a',sh:'#6a1f30'},GREY={f:'#55464a',hi:'#6e5c60',sh:'#392e34',g:'#8a7464'}
const pickU=u=>{sel=sel?.k==='mon'&&sel.u===u?null:{k:'mon',u}}
const mineTip=x=>{const m=MONS[x.mon];return{k:'mt'+x.id,n:m.n,ty:ROUTES[m.route].n+'路线',img:(u,a,b)=>face(u,kindOf(m.n),a,b),rows:[[Bt('heart',x.life),Wd('器官位 '+x.organs.length+' / '+COST.maxSlots)],...(nv3(G.run.units.indexOf(x))?B.para(NV3,232,'#a8261e'):[]),...m.add.flatMap(a=>[0,[Wd('固有 '+ADD[a].n,'#ffe08a')],...B.para(ADD[a].txt,232)])]}}
// 一行：前移、头像、生命和加生命、器官位。加器官位的按钮就在下一格的位置上
function drawRow(u,g,m,ui){const r=G.run,y=rowY(g,ui),h=g.h,lw=g.sx-g.x-3,wide=lw>=140,aw=wide?26:15,on=sel?.k==='mon'&&sel.u===ui;plaque(u,g.x,y,g.w,h,{f:on?'#6a4038':'#4a2c2c',hi:on?'#ffc84a':'#8a5a44',sh:'#2c1a1e',g:0})
  if(ui>0&&!ro())btn(u,'fwd'+ui,g.x+2,y+3,aw,h-7,'↑',()=>{A.fwd(ui);if(sel?.k==='mon')sel=null;after()},{p:0});else{text(u,ui?ui+1:'前',g.x+2+aw/2,y+h/2-14,'#c8a890',.5);text(u,ui?'':'排',g.x+2+aw/2,y+h/2,'#c8a890',.5)}
  const fx0=g.x+aw+4,src=!ro()&&r.units.length>1?{k:'mon',u:ui,row:1}:null;face(u,kindOf(MONS[m.mon].n),fx0+20,y+(h>>1)-1);hit('un'+ui,fx0,y,40,h,()=>pickU(ui),{src,tip:()=>mineTip(m)})
  const lx=fx0+43,bw=g.sx-lx-4;if(wide)text(u,MONS[m.mon].n,lx+2,y+5,'#ffe08a');u.drawImage(tok.heart,lx+(wide?44:0),y+(wide?5:6));num(u,m.life,lx+(wide?58:14),y+(wide?7:8),'#fff','#ffb0a0',1,0)
  if(!ro())btn(u,'life'+ui,lx,y+(h>50?24:22),bw,h>50?25:23,(wide?'生命 ':'')+'+'+COST.lifeN,()=>{if(!A.life(ui))return;after();UN[m.id].sq.v-=4;grow(lx+bw/2,y,'+'+COST.lifeN)},{cost:GM.lifeCost(),p:0})
  for(let i=0;i<COST.maxSlots;i++){const[x,sy,w,sh]=slotR(ui,i);if(i<m.organs.length)drawSlot(u,m,ui,i,x,sy,w,sh);else if(i===m.organs.length&&!ro()){const c=K.slotCost(i);btn(u,'slot'+ui,x+1,sy+1,w-2,sh-2,'加格',()=>{if(A.slot(ui)){after();pop(ui,i)}},{two:c,cost:undefined,on:r.gold>=c,p:0})}else{u.fillStyle='rgba(20,10,16,.45)';u.fillRect(x+1,sy+1,w-2,sh-2)}}}
// 格子窄时只写得下名字的前几个字，全名在详情里
const fitN=(s,w)=>{while(s.length>2&&txW(s)>w+2)s=s.slice(0,-1);return s}
function drawSlot(u,m,ui,i,x,y,w,h){const o=m.organs[i],id='o'+ui+'_'+i,me=sel?.k==='own'&&sel.u===ui&&sel.i===i,S0=drag?.src||sel,act=!ro()&&slotable(S0)&&!me,ok=act&&can(S0,ui,i),to=sel?.to&&sel.to[0]===ui&&sel.to[1]===i,hv=hov?.id===id,land1=land.has(ui+'_'+i)
  u.fillStyle=me||to?blink()?'#fff3b0':'#ffc84a':ok?blink()?'#c8a060':'#8a6a44':INK;u.fillRect(x-1,y-1,w+2,h+2);u.fillStyle=hv?'#5a4258':'#3a2c3e';u.fillRect(x,y,w,h)
  const c=x+(w>>1),pt0=T()-(pops.get(ui+'_'+i)??-9),lift=pt0<.25?Math.round(S(pt0/.25*PI)*5):0;if(o){u.fillStyle=Rcol[catOf(o)?.rar||0];u.fillRect(x,y,w,2)}
  if(o&&!land1&&!hid({k:'own',u:ui,i})){orgI(u,o,c,y+18-lift,32);if(o.add?.length)sealI(u,x+9,y+10,o.add[0]);const d=mk(o);if(d.cap)num(u,d.cap,x+w-2,y+3,'#fff','#aef6ff',1,1)}else if(!o&&!land1){u.fillStyle='#6a5468';u.fillRect(c-6,y+17,13,3);u.fillRect(c-1,y+12,3,13)}
  const cand=act&&!['own','oseal','seal','bseal'].includes(S0.k)?desc(S0)?.sp:null;if(cand){const a=o?first(o):0,b=first(cand),q=cmpC(a,b);text(u,o?fT(a)+'→'+fT(b):fT(b),c,y+h-14,q>0?'#9be08a':q<0?'#ff9a8a':'#fff',.5)}else text(u,o?fitN(onm(o),w):'空位',c,y+h-14,o?act&&!ok?'#8a7484':'#fff':'#8a7484',.5)
  hit(id,x,y,w,h,()=>tapSlot(ui,i),{slot:[ui,i],src:!ro()&&o?{k:'own',u:ui,i,at:slotC(ui,i)}:null,tip:()=>o?dTip({k:'own',u:ui,i}):{k:'e_'+ui+'_'+i,n:'空器官位',ty:'',rows:B.para('可以装 1 个器官。',232)}})}
// 点一格：手上有东西就放进去，没有就选中；选中器官后点另一格直接交换
function tapSlot(u,i){const r=G.run,o=r.units[u].organs[i];if(ro()){sel=o?{k:'own',u,i}:null;return}
  if(slotable(sel)&&!(sel.k==='own'&&sel.u===u&&sel.i===i)){if(!can(sel,u,i)){say(why(sel,u,i));return}if(sel.k==='own')swapO(sel,[u,i]);else if(sel.k==='oseal')moveS(sel,[u,i]);else if(SHOP[sel.k]&&!(sel.to&&sel.to[0]===u&&sel.to[1]===i))sel={...sel,to:[u,i]};else install(u,i);return}
  if(o){sel=sel?.k==='own'?null:{k:'own',u,i,at:slotC(u,i)};return}
  tab=r.bag.length?'bag':'shop';page=0;sel=null;say('选择要装进去的器官')}
const grow=(x,y,s)=>{for(let i=0;i<10;i++)spark(fx,x+rnd(-20,20),y+20,{vx:rnd(-20,20),vy:-rnd(30,110),life:rnd(.3,.6),c:R.LEAF,g:60,w:2});anims.push({draw:(c,x,y)=>{c.drawImage(tok.heart,x-18,y-6);num(c,s,x+8,y-6,'#fff','#9be08a',2,.5)},a:[x,y],b:[x,y-40],t:0,d:.8,r(){},hold:1})}
const TABS=[['go','出战'],['shop','商店'],['bag','仓库'],['deck','牌堆']]
function drawPanel(u){const r=G.run,X=PX(),w=PW(),y0=34,h=B.H-y0-6,tw=Math.floor(w/4);if(ro()&&tab!=='bag'&&tab!=='deck')tab='deck';TABS.forEach(([k,s],j)=>{const on=tab===k,x=X+j*tw,off=ro()&&j<2,cnt=k==='bag'?r.bag.length+r.seals.length:k==='deck'?r.deck.length:0;plaque(u,x+1,on?8:10,tw-3,on?28:24,on?{f:'#dcb98c',hi:'#f2dab0',sh:'#b08a62',g:0}:off?GREY:{});const ty=on?16:17,w0=txW(s)+(cnt?txW(String(cnt))+5:0);if(on)paper(1);text(u,s,Math.round(x+tw/2-w0/2),ty,on?'#ffe08a':off?'#a89a94':'#fff6e0');if(cnt)text(u,cnt,Math.round(x+tw/2-w0/2)+txW(s)+5,ty,on?'#b8b0d0':'#e8c8a0');paper(0);hit('t'+k,x,2,tw,32,off?null:()=>{if(tab!==k)page=0;tab=k;sel=null;look=null;fm=null;noteT=0})})
  plaque(u,X,y0,w,h,{f:'#4a2c2c',hi:'#dcb98c',sh:'#2c1a1e',g:0});const dh=106,ch=h-dh-8;({go:panGo,shop:panShop,bag:panBag,deck:panDeck})[tab](u,X+6,y0+7,w-12,ch-6);drawDetail(u,X+5,y0+h-dh-5,w-10,dh)}
// 一件东西的牌子。买不起的整块变暗，照样能点开看
const tile=(u,s,x,y,w,h,o={})=>{const on=same(sel,s),d=desc(s);if(!d)return;const ctr=[x+w/2,y+24],id=s.k+(s.c||s.i),poor=o.cost>G.run.gold;const Y=cell(u,id,x,y,w,h,()=>{sel=on?null:{...s,at:ctr}},{on,dim:poor,b:o.b,src:ro()?null:{...s,at:ctr},tip:()=>dTip(s)});if(hid(s)&&!(s.k==='card'&&o.n>1))return;if(poor)u.globalAlpha=.55;d.draw(u,ctr[0],Y+23);u.globalAlpha=1;if(d.add)sealI(u,ctr[0]+17,Y+36,d.add);paper(1);text(u,d.n,ctr[0],Y+44,'#fff',.5);paper(0);if(o.cost!==undefined){const cw=String(o.cost).length*7+14,cx=ctr[0];crystal(u,Math.round(cx-cw/2),Y+h-17);num(u,o.cost,cx-cw/2+14,Y+h-14,poor?'#ff9a8a':'#fff',poor?'#e05a4a':'#e0b0ff',1,0)}if(o.n>1)num(u,o.n,x+w-10,Y+6,'#fff','#ffe08a',1,.5);if(o.lock){u.fillStyle='#a8261e';u.fillRect(x+w-17,Y+3,14,14);text(u,'锁',x+w-16,Y+4,'#fff6e0')}}
function empty(u,x,y,w,s){text(u,s,x+w/2,y,'#c8a890',.5)}
function panShop(u,x,y,w,h){const s=G.run.shop,cw=Math.floor((w-16)/5),hh=Math.min(84,Math.floor((h-36)/2)),X=i=>x+i*(cw+4),y2=y+hh+5;s.organs.forEach((o,i)=>tile(u,{k:'buy',i},X(i),y,cw,hh,{cost:o.cost,b:Rcol[o.rar],lock:o.lock}));s.seals.forEach((c,i)=>tile(u,{k:'bseal',i},X(i),y2,cw,hh,{cost:c.cost,b:'#c8863c',lock:c.lock}));s.cards.forEach((c,i)=>tile(u,{k:'bcard',i},X(2+i),y2,cw,hh,{cost:c.cost,lock:c.lock}))
  const by=y+h-25;btn(u,'re',x+w-92,by,92,24,'刷新',()=>{if(A.reroll()){sel=null;after()}},{cost:GM.rollCost()});text(u,'第 '+GM.nextStock()+' 波战前换货',x+2,by+6,'#e8c8a0')}
const pages=(u,x,y,w,n,per)=>{const m=Math.max(1,Math.ceil(n/per));page=Math.min(page,m-1);if(m>1){btn(u,'p-',x,y,48,22,'上页',()=>page--,{on:page>0});text(u,page+1+' / '+m,x+w/2,y+5,'#e8c8a0',.5);btn(u,'p+',x+w-48,y,48,22,'下页',()=>page++,{on:page<m-1})}}
// 仓库筛选：产物、触发、出口。选项只列仓库里有的
const TRIG={turn:'每回合',release:'器官释放时',strike:'器官释放时',cyst:'菌囊释放时',ouch:'失去生命时',hurt:'失去生命时',block:'护甲抵消时',guard:'护甲抵消时',zap:'放电时',boom:'爆炸时',rx:'爆炸时',freeze:'结冰时',foeshaken:'击破时',shaken:'击破时',in:'标签移入时'},OUTN={foe:'敌方前排',pierce:'穿透外壳',mine:'囊泡',back:'敌方后排',all:'敌方全体',hand:'后一名队友',pipe:'右侧器官'}
const FX={p:['产物',sp=>{const o=mk(sp);return[...new Set([...o.own,...o.lines.flatMap(l=>l.acts.filter(c=>c[0]==='gen'&&c[1]!=='self').map(c=>c[2]))])].map(t=>K.T[t])}],w:['触发',sp=>{const L=[...new Set(mk(sp).lines.map(l=>TRIG[l.w]).filter(Boolean))];return L.length?L:['常驻']}],o:['出口',sp=>{const o=mk(sp);if(!o.cap)return['不释放'];const a=(sp.add||[]).map(k=>ADD[k].out).find(Boolean)||sp.out||'foe';return[OUTN[a]]}]}
function panBag(u,x,y,w,h){const r=G.run;if(!r.bag.length&&!r.seals.length){empty(u,x,y+60,w,'暂无器官和刻印');return}
  const keep=i=>Object.keys(FX).every(k=>!F[k]||FX[k][1](r.bag[i]).includes(F[k])),on=Object.keys(FX).some(k=>F[k]),L=[...r.bag.map((o,i)=>({k:'bag',i})).filter(s=>keep(s.i)),...(on?[]:r.seals.map((o,i)=>({k:'seal',i})))],fw=Math.floor((w-8)/3)
  Object.keys(FX).forEach((k,j)=>btn(u,'fl'+k,x+j*(fw+4),y,fw,23,F[k]||FX[k][0],()=>{fm=fm===k?null:k},{pal:fm===k||F[k]?{f:'#8e5242',hi:'#ffc84a',sh:'#5a2e28'}:{},p:2}));const gy=y+28
  if(fm){const all=[...new Set(r.bag.flatMap(FX[fm][1]))],cw=Math.floor((w-8)/3);[null,...all].forEach((v,i)=>btn(u,'fo'+i,x+(i%3)*(cw+4),gy+(i/3|0)*28,cw,25,v||'全部',()=>{F[fm]=v;fm=null;page=0;sel=null},{pal:F[fm]===v?{f:'#8e5242',hi:'#ffc84a',sh:'#5a2e28'}:{},p:1}));return}
  const cw=Math.floor((w-16)/5),hh=Math.min(70,Math.floor((h-28-29)/2));if(!L.length)empty(u,x,gy+50,w,'没有符合筛选的器官');pages(u,x,y+h-23,w,L.length,10);L.slice(page*10,page*10+10).forEach((s,j)=>tile(u,s,x+(j%5)*(cw+4),gy+(j/5|0)*(hh+5),cw,hh,{b:s.k==='bag'?Rcol[catOf(r.bag[s.i])?.rar||0]:'#c8863c'}))}
function panDeck(u,x,y,w,h){const r=G.run,c={};r.deck.forEach(a=>c[a]=(c[a]||0)+1);const ks=Object.keys(c),cw=Math.floor((w-16)/5),hh=Math.min(70,Math.floor((h-36)/2));if(!ks.length)empty(u,x,y+60,w,'暂无牌');pages(u,x,y+h-23,w,ks.length,10);ks.slice(page*10,page*10+10).forEach((a,j)=>tile(u,{k:'card',c:a},x+(j%5)*(cw+4),y+(j/5|0)*(hh+5),cw,hh,{n:c[a]}))}
// 对手：打法、等级、人数、装备，第几回合开始有威胁，打赢得什么
const RANK={vet:'精锐',elite:'精英',hero:'勇者'},om=new WeakMap()
// 同一回合同一人的几次释放合在一起，只算对我方有害的标签
const omen=f=>{let o=om.get(f);if(!o){const M=new Map();for(const e of K.omen(f,3))for(const t in e.load)if(e.load[t]>0&&TN[t]&&t!=='life'&&t!=='food'){const k=e.turn+'_'+e.u,a=M.get(k)||{turn:e.turn,u:e.u,d:{}};a.d[t]=(a.d[t]||0)+e.load[t];M.set(k,a)}o=[...M.values()].map(a=>({...a,L:Object.entries(a.d)}));om.set(f,o)}return o}
const rewards=f=>'器官 '+(f.elite?'5 选 2':f.rank==='vet'?'4 选 2':'3 选 1')
const gearOf=f=>f.units.flatMap(a=>a.organs).filter(Boolean)
const face2=(u,a,X,Y,w=32,h=28,el=1)=>{X=Math.round(X);u.fillStyle=INK;u.fillRect(X-1,Y-1,w+2,h+2);u.fillStyle=el?'#d8a03c':'#8a5a44';u.fillRect(X,Y,w,h);u.fillStyle='#3a2c3e';u.fillRect(X+1,Y+1,w-2,h-2);const im=ic['p_'+kindOf(a.name)];if(im)u.drawImage(im,(im.width-w)/2+1,1,w-2,h-2,X+1,Y+1,w-2,h-2)}
function team(u,f,id,x,y,w,h,on,fn){const el=!!RANK[f.rank],Y=cell(u,id,x,y,w,h,fn,{on,b:f.rank==='normal'?'#a8342c':'#d8a03c'}),g=String(f.gold);paper(1);let tx=x+8;if(el)tx+=text(u,RANK[f.rank],tx,Y+8,'#ffe08a')+4;tx+=text(u,f.title,tx,Y+8,'#fff')+6;text(u,f.units.length+' 人',tx,Y+8,'#b8b0d0');paper(0);crystal(u,x+w-20-g.length*7,Y+6);num(u,g,x+w-7-g.length*7,Y+9,'#fff','#e0b0ff',1,0)
  const n=f.units.length,cw=Math.min(50,(w-12)/n);f.units.forEach((a,i)=>{const X=x+6+cw*i+cw/2;face(u,kindOf(a.name),X,Y+43,el);zn(X-20,Y+23,40,54,()=>foeU(a,id+'u'+i));const s=String(a.life),hw=s.length*7+14;u.drawImage(tok.heart,Math.round(X-hw/2),Y+62);num(u,s,X-hw/2+13,Y+64,'#fff','#ffb0a0',1,0)})
  const all=gearOf(f),gs=[...new Set(all.map(o=>o.base))],gp0=Math.min(23,Math.floor((w-14)/gs.length));gs.forEach((g,i)=>{const X=x+17+i*gp0,nn=all.filter(a=>a.base===g).length;u.fillStyle=INK;u.fillRect(X-9,Y+78,18,18);u.fillStyle='#3a2c3e';u.fillRect(X-8,Y+79,16,16);orgIcon(u,mk({base:g}),X,Y+87,16);zn(X-10,Y+77,21,22,()=>spTip({base:g},id+'g_'+i,1));if(nn>1)num(u,nn,X+10,Y+89,'#fff','#ffe08a',1,.5)})
  paper(1);const e=omen(f)[0];if(e)row(u,x+8,Y+101,[Wd('第 '+e.turn+' 回合释放'),Bt(...e.L[0])]);else text(u,'前 3 回合不释放',x+8,Y+101,'#b8b0d0');text(u,rewards(f)+(f.elite&&w>200?'，刻印 3 选 1':''),x+8,Y+117,'#fff');if(f.gift){text(u,'刻印 '+ADD[f.gift].n,x+8,Y+131,'#ffe08a');zn(x+6,Y+129,w-12,16,()=>sealTip(f.gift))}paper(0)}
function panGo(u,x,y,w,h){const r=G.run,two=r.offer.length>1,cw=two?(w-6)>>1:w,hh=Math.min(150,h-51);r.offer.forEach((f,i)=>team(u,f,'f'+i,x+i*(cw+6),y,cw,hh,!look&&(!two||foeSel===i),()=>{foeSel=i;look=null;sel=null;gp=0}))
  const L=[['elite',r.elite],['boss',r.boss]].filter(([k,f])=>f&&f!==r.offer[0]&&!(k==='elite'&&f.wave===r.boss.wave)&&f.wave>=r.wave),bw=(w-6*(L.length-1))/Math.max(1,L.length),yy=y+hh+5;L.forEach(([k,f],i)=>{const X=x+i*(bw+6),on=look===k,Y=cell(u,k,X,yy,bw,46,()=>{look=on?null:k;gp=0;sel=null},{on,b:'#d8a03c'});paper(1);text(u,'第 '+f.wave+' 波',X+7,Y+9,'#b8b0d0');text(u,RANK[f.rank],X+7,Y+25,'#ffe08a');paper(0);const n=f.units.length;f.units.forEach((a,j)=>{const fw=Math.min(34,Math.floor((bw-64)/n)),fx=X+bw-5-(n-j)*fw;face2(u,a,fx,Y+9,fw-2);zn(fx,Y+8,fw,30,()=>foeU(a,k+j))})})}
function drawDetail(u,x,y,w,h){const r=G.run,D=ro();sheet(u,x,y,w,h);paper(1)
  const head=d=>{u.fillStyle=INK;u.fillRect(x+7,y+8,42,42);u.fillStyle='#3a2c3e';u.fillRect(x+8,y+9,40,40);paper(0);d.draw(u,x+28,y+29);paper(1);text(u,d.n,x+56,y+8,'#fff');text(u,d.ty,x+64+txW(d.n),y+8,'#b8b0d0');const L=rich(mark(d.tx),w-64);let yy=drawRich(u,fitL(L,d.add?2:3),x+56,y+23);if(d.add){paper(0);sealI(u,x+28,y+62,d.add);if(sel.k==='own'&&!D&&r.units[sel.u].organs[sel.i].base!=='holy'){const s={k:'oseal',u:sel.u,i:sel.i,at:[x+28,y+62]};hit('os',x+8,y+52,40,22,()=>{sel=s},{p:5,src:s,tip:()=>sealTip(d.add)})}paper(1);drawRich(u,fitL(rich('*'+ADD[d.add].n+'*：'+mark(ADD[d.add].txt),w-64),L.length>1?1:2),x+56,yy)}paper(0);if(!d.add&&L.length<3&&(d.card||d.sp))synRow(u,syn(d.card?tagC(d.card):tagsO(d.sp),d.sp),x+56,y+h-50,w-64)},by=y+h-29,lab=(s,c='#b8b0d0',dy=6)=>{paper(1);text(u,s,x+10,by+dy,c);paper(0)},bR=(id,s,w0,fn,o,k=0)=>btn(u,id,x+w-8-w0-k,by,w0,24,s,fn,o)
  const s=sel
  if(s?.k==='mon'&&r.units[s.u]){const a=r.units[s.u],m=MONS[a.mon];paper(0);face(u,kindOf(m.n),x+28,y+29);paper(1);text(u,m.n,x+56,y+8,'#fff');text(u,ROUTES[m.route].n+'路线　'+(s.u?'第 '+(s.u+1)+' 位':'前排'),x+64+txW(m.n),y+8,'#b8b0d0');let yy=y+23;for(const k of m.add){text(u,'固有 '+ADD[k].n,x+56,yy,'#ffe08a');yy=drawRich(u,fitL(rich(mark(ADD[k].txt),w-64),3),x+56,yy+15)}paper(0);if(!D&&s.u>0)bR('fwd','前移',60,()=>{A.fwd(s.u);sel={k:'mon',u:s.u-1};after()});return}
  if(tab==='go'&&!desc(s)){const f=look?r[look]:r.offer[foeSel]||r.offer[0],O=omen(f),os=gearOf(f).map(o=>mk(o)).filter((o,k,a)=>a.findIndex(z=>z.n===o.n)===k),L=[...(O.length?O.slice(0,3).map(e=>rich('第 '+e.turn+' 回合 '+f.units[e.u].name+'释放 '+e.L.map(([t,n])=>n+' {'+t+'}').join(' '),w-16)).flat():rich('前 3 回合不释放',w-16)),...(f.gift?rich('*刻印 '+ADD[f.gift].n+'*：'+mark(ADD[f.gift].txt),w-16):[]),...os.flatMap(o=>rich('*'+o.n+'*：'+mark(o.txt),w-16)),...f.units.flatMap(a=>(a.innate||[]).map(k=>'*'+a.name+' 固有 '+ADD[k].n+'*：'+mark(ADD[k].txt))).flatMap(t=>rich(t,w-16))],mx=L.length>6?5:6,np=Math.ceil(L.length/mx);if(np>1)gp%=np;else gp=0;drawRich(u,L.slice(gp*mx,gp*mx+mx),x+8,y+8);if(np>1){text(u,'下一页 '+(gp+1)+' / '+np,x+w-8,y+h-16,'#ffe08a',1);hit('gp',x,y,w,h,()=>{gp++})}paper(0);return}
  const d=desc(s);if(!d){sel=null;const t={shop:'点选商品查看效果，拖到左侧购买',bag:'点选器官，再点左侧的器官位安装',deck:'每回合抽 '+K.HAND+' 张牌，抽空后弃牌堆洗回',go:''}[tab];text(u,t,x+w/2,y+46,'#b8b0d0',.5);paper(0);return}
  paper(0);head(d);if(D){if(d.sp)lab(fL(first(d.sp)));return}
  const lock=k=>{const g=goods(s);bR('lock',g.lock?'解锁':'锁定',48,()=>{A.lock(SHOP[s.k],s.i)},{},k)}
  if(s.k==='own'){const o=r.units[s.u].organs[s.i];lab(fL(first(o)));bR('rm','卸下',50,()=>takeOff(s,slotC(s.u,s.i)));if(o.add?.length&&o.base!=='holy')bR('us','卸刻印',58,()=>{if(A.unseal(s.u,s.i)){after();say('刻印存入仓库')}},{},56)}
  else if(s.k==='oseal')lab('点另一个器官，移动刻印','#ffe08a')
  else if(s.k==='bag'){lab(fL(first(d.sp)));bR('sell','卖出 +'+GM.sellV(r.bag[s.i])+' 魔素',100,()=>{A.sell(s.i);sel=null;after()})}
  else if(s.k==='seal')lab('点器官安装','#ffe08a')
  else if(s.to&&r.units[s.to[0]]){const old=r.units[s.to[0]].organs[s.to[1]];bR('buyok','购买并安装',112,()=>install(...s.to),{cost:costOf(s),pal:RED});const a=old?first(old):0;if(s.k==='buy'){lab(old?'替换 '+onm(old):'装入空位','#ffe08a',-1);lab('首次释放 '+(old?fT(a)+' → ':'')+fT(first(d.sp))+(first(d.sp)>0?' 回合':''),'#fff',12)}else{lab('装到 '+onm(old),'#ffe08a',old.add?.length?-1:6);if(old.add?.length)lab('换下 '+ADD[old.add[0]].n,'#fff',12)}}
  else if(SHOP[s.k]){bR('bc','购买',76,()=>buyIn(s),{cost:costOf(s),pal:RED});lock(82);if(d.sp)lab(fL(first(d.sp)))}
  else if(s.k==='card')bR('dc','删除',90,()=>{if(A.cut(s.c)){if(!r.deck.includes(s.c))sel=null;after()}},{cost:GM.cutCost()})}
// 战利品。指着哪件，详情就写在下面，不挡旁边的。选择存在 run.drop.pick 里，去看队伍再回来还在
let dLast='';
function drawDrop(u){let dSel=null;const r=G.run,d=r.drop,f=r.foe,rows=[['organ','器官',d.organ],['card','牌',d.card],...(d.seal.length?[['seal','刻印',d.seal]]:[])],nc=Math.max(...rows.map(a=>a[2].length)),w=Math.min(B.W-16,nc>3?800:620),X=Math.round(B.W/2-w/2),e=cl((T()-overT)/.35,0,1);u.fillStyle='rgba(14,6,16,'+.55*e+')';u.fillRect(0,0,B.W,B.H);const DH=rows.length>2?62:66,rh=Math.min(100,Math.floor((B.H-88-DH)/rows.length)-4),h=30+rows.length*(rh+4)+36,Y=Math.round(mix(B.H,Math.max(11,(B.H-h-DH-6)/2+4),ease.o(e)));plaque(u,X,Y,w,h,{f:'#4a2c2c',hi:'#a8684e',sh:'#2c1a1e'});const t='击退'+f.name;ribbon(u,B.W/2-(txW(t)+30)/2,Y-8,txW(t)+30);text(u,t,B.W/2,Y-7,'#fff6e0',.5)
  {let x=X+12;if(f.gift){const s='精锐刻印 '+ADD[f.gift].n+'　已获得';text(u,s,x,Y+13,'#ffe08a');zn(x,Y+10,txW(s),18,()=>sealTip(f.gift));x+=txW(s)+14}const gb=r.grab||[];if(gb.length)x+=text(u,gb.slice(0,2).map(([n,o])=>'夺取'+n.replace(/〔.*/,'')+(o?'，替换'+o.replace(/〔.*/,''):'，装入空位')).join('；'),x,Y+13,'#9be08a')+14;if(x===X+12)text(u,'未选择的不获得',x,Y+13,'#e8c8a0');const g='+'+f.gold,gx=X+w-16-g.length*7-16;crystal(u,gx,Y+10);num(u,g,gx+15,Y+12,'#fff','#e0b0ff',1,0)}
  rows.forEach(([k,n,L],ri)=>{const y=Y+30+ri*(rh+4),lw=48,N=L.length,cw=Math.floor((w-lw-20-(N-1)*4)/N),slim=cw<150,pk=d.pick[k],skip=k==='organ'?COST.skipOrgan:k==='card'?COST.skipCard:0;const cy=y+rh/2-(skip?21:13);text(u,n,X+8+lw/2-2,cy,'#ffe08a',.5);text(u,N+' 选 '+d.max[k],X+8+lw/2-2,cy+15,'#e8d8c8',.5);if(skip)text(u,'不选 +'+skip,X+8+lw/2-2,cy+30,pk.length?'#9a7a70':'#e0b0ff',.5)
    L.forEach((o,i)=>{const on=pk.includes(i),x=X+lw+10+i*(cw+4),e2=cl((T()-overT-.25-ri*.1-i*.05)/.3,0,1);if(e2<=0)return;const c=k==='organ',nm=c?o.name:k==='card'?CARDS[o].n:ADD[o].n,tx=c?mk(o).txt:k==='card'?CARDS[o].txt:ADD[o].txt,id='d'+k+i;const Yc=cell(u,id,x,y+Math.round((1-ease.o(e2))*20),cw,rh,()=>{dLast=k+i;GM.takeDrop(k,i)},{on,b:c?Rcol[o.rar]:k==='seal'?'#c8863c':0});if(hov?.id===id||!hov&&dLast===k+i)dSel={k,o};if(hov?.id===id)dLast=k+i;const wx=slim?6:0;u.fillStyle=INK;if(c){u.fillRect(x+6-wx/2,Yc+8,40,40);u.fillStyle='#3a2c3e';u.fillRect(x+7-wx/2,Yc+9,38,38);orgI(u,o,x+26-wx/2,Yc+28,36)}else if(k==='card')cardI(u,o,x+27,Yc+29,34);else sealBig(u,o,x+26,Yc+28);paper(1);const s2=c?Rname[o.rar]:k==='card'?K.CARD_RANK[o]===2?'特殊':'':ADD[o].cap?'限有容量的器官':'',s2c=c?['#b8b0d0','#aef6ff','#c8a0ff'][o.rar]:'#b8b0d0',tx0=x+51-wx;text(u,nm,tx0,Yc+8,'#fff')
      if(slim){text(u,s2,tx0,Yc+23,s2c);const fl=c?first(o):0;if(fl>0)text(u,fl+' 回合',tx0,Yc+38,'#fff');if(rh>90)drawRich(u,fitL(rich(mark(tx),cw-10),Math.floor((rh-56)/15)),x+7,Yc+52,'#b8b0d0')}else{if(s2)text(u,s2,x+cw-7,Yc+8,s2c,1);const RL=rich(mark(tx),cw-57);drawRich(u,fitL(RL,Math.floor((rh-26)/15)),tx0,Yc+22,'#b8b0d0');synRow(u,k==='seal'||RL.length*15+22>rh-19?[]:syn(c?tagsO(o):tagC(o)),x+8,Yc+rh-19,cw-28)}paper(0);if(on){const q=[x+cw-10,Yc+rh-11];disc(u,...q,7,INK);disc(u,...q,6,'#5a8a3a');line(u,q[0]-3,q[1],q[0]-1,q[1]+2,'#fff');line(u,q[0]-1,q[1]+2,q[0]+3,q[1]-3,'#fff')}})})
  {const y=Y+h+6,a=dSel;sheet(u,X,y,w,DH);if(!a){paper(1);text(u,ptr==='touch'?'点选物品，在这里查看效果':'指向物品，在这里查看效果',B.W/2,y+DH/2-6,'#b8b0d0',.5);paper(0)}else{const c=a.k==='organ',sp=c&&a.o,n=c?a.o.name:a.k==='card'?CARDS[a.o].n:ADD[a.o].n,ty=c?typeN(sp)+' '+Rname[a.o.rar]+'　'+fL(first(sp)):a.k==='card'?'牌':'刻印'+(ADD[a.o].cap?'，仅限有容量的器官':''),tx=c?mk(sp).txt:a.k==='card'?CARDS[a.o].txt:ADD[a.o].txt;u.fillStyle=INK;u.fillRect(X+10,y+10,42,42);u.fillStyle='#3a2c3e';u.fillRect(X+11,y+11,40,40);c?orgI(u,sp,X+31,y+31):a.k==='card'?cardI(u,a.o,X+31,y+31,38):sealBig(u,a.o,X+31,y+31);paper(1);text(u,n,X+62,y+8,'#fff');text(u,ty,X+70+txW(n),y+8,'#b8b0d0');const S2=a.k==='seal'?[]:synAll(c?tagsO(sp):tagC(a.o),sp||0).slice(0,2),sw=S2.length?Math.max(...S2.map(rw))+14:0;drawRich(u,fitL(rich(mark(tx),w-76-sw),3),X+62,y+23);S2.forEach((l,i)=>row(u,X+w-sw,y+9+i*18,l));paper(0)}}
  const by=Y+h-32,no=!d.pick.organ.length&&!d.pick.card.length&&!d.pick.seal.length,plus=(d.pick.organ.length?0:COST.skipOrgan)+(d.pick.card.length?0:COST.skipCard);btn(u,'redrop',X+12,by,76,24,'重抽',()=>{if(GM.redrop()){overT=T()-.3;dLast=''}},{cost:COST.redrop,p:7});btn(u,'look',X+96,by,92,24,'队伍和牌堆',()=>{view=true;tab='deck';sel=null;page=0;fitFloor()},{p:7});text(u,'持有 '+r.gold+' 魔素',X+198,by+6,'#e8d0ff');btn(u,'dropok',X+w-170,by-2,156,27,(no?'全部跳过':'领取')+(plus?'，魔素 +'+plus:''),()=>go(()=>GM.doneDrop()),{gold:1,pal:RED,p:8})}
// 读档通知：旧存档改成新规则以后退了什么，或者存档读不懂
function drawNotice(u){hits=[];zs=[];TZ.length=0;const n=G.notice,L=n.bad?['读不懂存档，已重新开局。','原存档已备份，最高纪录和解锁保留。']:['规则已更新，旧存档转为新规则。',...(n.back?['退回 '+n.back+' 魔素：'+[n.lv?'器官强化 '+n.lv+' 级':'',n.plays?'每回合出牌 +'+n.plays:'',n.fuse?'手牌反应':''].filter(Boolean).join('、')+'。']:[]),...(n.gone?['移除已取消的牌 '+n.gone+' 张。']:[]),...(n.owed?['补招魔物 '+n.owed+' 只。']:[]),'器官、刻印、牌堆保留，对手和商店重新生成。','旧存档已备份。'],w=Math.min(B.W-24,Math.max(...L.map(txW))+48),LL=L.flatMap(s=>wrap(s,w-36)),h=LL.length*18+74,X=Math.round(B.W/2-w/2),Y=Math.round(B.H/2-h/2);u.fillStyle='rgba(14,6,16,.66)';u.fillRect(0,0,B.W,B.H);hit('nbg',0,0,B.W,B.H,null);sheet(u,X,Y,w,h);const t=n.bad?'存档无法读取':'存档更新';ribbon(u,B.W/2-(txW(t)+30)/2,Y-8,txW(t)+30);text(u,t,B.W/2,Y-7,'#fff6e0',.5);paper(1);LL.forEach((s,i)=>text(u,s,X+18,Y+20+i*18,i?'#fff':'#ffe08a'));paper(0);btn(u,'nok',B.W/2-60,Y+h-40,120,28,'知道了',()=>GM.seen(),{gold:1,pal:RED,p:8})}
// 结算：最后一击、受了哪些伤害、怎么防
const WHY={hit:'护甲能抵消打击，棘刺能反击。',fire:'护甲能抵消火焰。',boom:'清除身体和器官内的油脂，可以减少爆炸。',ember:'刻印“净化”每回合清除余烬和油脂。',spore:'孢子每 2 层失去 1 生命，越早击败对手越好。',drain:'寄生的菌囊每回合使宿主失去生命。',ice:'器官内寒气遇水分会结冰，用解冻或火焰化开。',tired:'战斗拖得太久，需要更高的伤害。'}
function drawOver(u){const r=G.run,m=G.meta,w=Math.min(B.W-16,Math.max(380,150+62*Math.max(...r.units.map(a=>a.organs.filter(Boolean).length)))),X=Math.round(B.W/2-w/2),e=cl((T()-overT)/.4,0,1),un=[];if((m.from??m.best)<5&&m.best>=5)un.push('炉魔');const n=r.units.length,F=B.fin,h=Math.min(B.H-16,138+n*44+(un.length?18:0)+(F?54:0)),Y=Math.round(mix(-h,(B.H-h)/2+6,ease.o(e)));u.fillStyle='rgba(14,6,16,'+.55*e+')';u.fillRect(0,0,B.W,B.H);sheet(u,X,Y,w,h);ribbon(u,B.W/2-50,Y-8,100);text(u,r.wave>15?'已通关':'全员倒下',B.W/2,Y-7,'#fff6e0',.5)
  paper(1);const st=[['止步','第 '+r.wave+' 波'],['击退',r.kills+' 人'],['最高纪录','第 '+m.best+' 波'],...(B.fin?.left?[['敌方剩余',B.fin.left]]:[])];let x=X+16;st.forEach(([a,b])=>{text(u,a,x,Y+16,'#b8b0d0');text(u,b,x+txW(a)+6,Y+16,'#fff');x+=txW(a)+txW(b)+26});let y=Y+36;if(un.length){text(u,'解锁：'+un.join('、'),X+16,y,'#ffe08a');y+=18}paper(0)
  r.units.forEach(a=>{face(u,kindOf(MONS[a.mon].n),X+34,y+20);zn(X+14,y,40,40,()=>monTip(a.mon));paper(1);text(u,MONS[a.mon].n,X+60,y+6,'#fff');paper(0);u.drawImage(tok.heart,X+60,y+21);num(u,a.life,X+74,y+23,'#fff','#ffb0a0',1,0);a.organs.filter(Boolean).forEach((o,i)=>{const ox=X+140+i*62;u.fillStyle=INK;u.fillRect(ox-14,y+2,28,24);orgI(u,o,ox,y+13,24);zn(ox-15,y,34,40,()=>spTip(o,a.mon+'v_'+i,1));if(o.add?.length)sealI(u,ox+14,y+20,o.add[0]);paper(1);text(u,mk(o).n.replace(/〔.*/,''),ox,y+28,'#b8b0d0',.5);paper(0)});y+=44})
  {const c={};r.deck.forEach(a=>c[a]=(c[a]||0)+1);paper(1);text(u,'牌堆',X+16,y+6,'#b8b0d0');paper(0);let cx=X+56;for(const a in c){if(cx>X+w-30)break;cardS(u,a,cx,y+12);zn(cx-10,y+2,26,22,()=>cardTip(a));num(u,c[a],cx+11,y+14,'#fff','#fff',1,0);cx+=30}}
  y+=28;if(F){u.fillStyle='#b08a62';u.fillRect(X+12,y,w-24,1);paper(1);text(u,'最后一击',X+16,y+7,'#b8b0d0');row(u,X+70,y+7,F.row);const tot=F.dmg.reduce((a,b)=>a+b[1],0);text(u,'受到伤害',X+16,y+25,'#b8b0d0');row(u,X+70,y+25,F.dmg.slice(0,4).map(([t,n])=>TN[t]?C(t,n):Wd((t==='drain'?'寄生 ':'力竭 ')+n)));const t=WHY[F.dmg[0]?.[0]];if(t)text(u,t,X+16,y+43,'#ffe08a');paper(0);y+=54}
  btn(u,'again',B.W/2-64,Y+h-34,128,28,'再来一局',()=>go(()=>GM.newRun()),{gold:1,pal:{f:'#a8383e',hi:'#d0605a',sh:'#6a1f30'},p:8});btn(u,'rule2',X+10,Y+h-31,50,22,'图鉴',()=>openBook('org'),{p:7})}
// ---------- 规则和图鉴 ----------
const{CAPS,CYST_MAX,TIRED,HAND}=K
const RULE=[['玩法',['每回合抽 '+HAND+' 张牌，出牌张数不限。起手牌堆 8 张，由路线决定。','*材料牌*写明标签和层数，可以加在我方器官、敌方装备或双方的身体，直接进入，不经过外壳。','护甲、覆膜可以加在双方的外壳上。其他牌只能用在我方，效果写明敌方的除外。','抽牌堆抽空后，弃牌堆立即洗回，包括本回合刚打出的牌。','共 15 波，击败勇者小队通关。第 3、6 波后各招募 1 只魔物，最多 3 只。第 5、10 波是精英。','器官每回合生成标签，存满时*释放*，施加给敌方前排。','敌方全员倒下则胜利，我方全员倒下则本局结束。','器官只释放自己生成的那种标签，其他标签留在器官内。储囊和菌囊释放全部标签。','器官的容量和生成量固定。每只魔物最多 '+COST.maxSlots+' 个器官位。','培育室里换器官、移刻印、换站位都不花魔素。','精锐生命更高、装备更多，器官掉落 4 选 2。','商店在第 '+STOCK.slice(1).join('、')+' 波战前换货。可以锁定 1 件，换货和刷新时保留。','战利品不选牌 +'+COST.skipCard+' 魔素，不选器官 +'+COST.skipOrgan+' 魔素。']],
['跨路线反应',['不同路线的标签在同一处相遇时反应，双方都适用。',['引燃','{ember}＋{hit}，每对转化为 2 层{fire}，余烬保留，每次结算只反应一轮'],['焚菌','{fire}＋{spore}，每对转化为 2 层{ember}'],['滋长','{water}＋{spore}，每对转化为 3 层{spore}'],['碎冰','{hit}击中外壳上的{ice}，每消耗 1 层冰，打击 +'+K.SHATTER],['扩散','身体内有{spore}时受到{hit}，一名队友获得等量孢子，最多为孢子层数'],['余电','每次放电影响敌方前排最多 '+K.JOLT+' 层标签，不留存：{oil}生成等量{fire}，{spore}翻倍，{water}{frost}{ice}每层造成 2 层{hit}']]],
['物理',[['{hit}','进入身体，每层失去 1 {life}'],['{armor}','在外壳上抵消{hit}{fire}{boom}，每层抵消 1 层']]],
['燃烧',[['{fire}','进入身体，每层失去 1 {life}'],['{fire}＋{oil}','每对转化为 2 层{boom}'],['{boom}','身体内每层失去 1 {life}；器官内*击破*该器官'],['*蔓延*','一处爆炸后，相邻容器内有{oil}的各获得 1 层{fire}。器官与所在身体相邻，身体与前后队友的身体相邻'],['{ember}','身体内回合结束时每层失去 1 {life}，随后层数减半。遇{oil}每对转化为 2 层{boom}，余烬保留'],['{grease}','抵消{hit}，并向敌方前排施加等量{oil}；遇{fire}每对转化为 2 层{boom}']]],
['冻结',[['{frost}','所在器官每回合少生成 1 层'],['{frost}＋{water}','每对转化为 1 层{ice}。器官内生成时，每层失去 1 {life}'],['{ice} 器官内','*冻结*：不生成，不释放，器官内不反应'],['{ice} 外壳上','外壳无效，受到的标签直接进入身体'],['{ice}＋{fire}','器官内每对转化为 1 层{water}'],['进入身体','{frost}{water}移入层数最多的器官。器官都为空时留在身体内，生成的{ice}移到外壳'],['回合结束','{frost}{water}各减少 1 层，{ice}减少一半。器官自己生成的不减少']]],
['传导',[['{pos}','回合结束时移入右侧器官，最右侧时移入前一名队友'],['{neg}','回合结束时移入左侧器官，最左侧时移入后一名队友'],['{pos}＋{neg}','*放电*：所在器官立即释放一半存量（向上取整），存量不减少。空器官内不放电，电荷继续移动']]],
['增殖',[['{spore}','身体内回合结束时每 2 层失去 1 {life}，随后减少一半（向上取整）'],['{food}','身体内回合结束时每层回复 1 {life}'],['{spore}＋{food}','身体内每对长出 1 个*菌囊*，最多 '+CYST_MAX+' 个。菌囊每回合 +1 孢子，存满 3 层时释放，战斗结束消失'],['*寄生*','敌方释放来的{food}长成的菌囊，或移植来的菌囊：每回合使宿主失去 2 {life}，存满时释放给宿主的后一名队友，没有队友时移入宿主身体']]],
['神经',[['兴奋','留在身体内。每满 '+K.EXC+' 层，抽 1 张牌，余量保留'],['运动神经','本体其他器官每次释放时，身体 +1 {exc}。同一次释放最多 '+K.NERVES+' 件运动神经生效'],['痛觉腺','本体每次失去 {life} 时，身体 +1 {exc}'],['感知','刻印。此器官释放时，身体 +1 {exc}']]],
['甲壳',[['{film}','外壳上每层*拦下* 1 层受到的任意标签，留在外壳上'],['{thorn}','回合开始时每层将 1 层拦下的标签反弹给敌方前排。没有拦下的标签时，受到{hit}则反击等量打击']]],
['术语',[['*释放*','将器官内自己生成的标签施加给敌方前排。存满时自动释放，每次结算最多 1 次，放电除外'],['*击破*','器官内的标签全部移入身体，该器官下回合停用。身体内产生爆炸时，击破层数最多的器官'],['*修复保护*','敌方装备被击破后 '+K.GUARD+' 个回合内，包括击破的那一回合，不能用材料牌选中，仍会受到攻击和反应影响。再次被击破时重新计算'],['{mine}','封存标签，留在身体内，到时破裂'],['*刻印*','为器官附加一项能力。每个器官 1 个，可卸下。器官停用或冻结时无效'],['*固有*','魔物自带的能力，不会失效'],['*消耗*','打出后，本场战斗内移除'],['*穿透*','不经过外壳']]],
['其他',['魔物倒下时，体内的标签移入后一名队友。','外壳上限：'+CAPS.armor+' 护甲，'+CAPS.grease+' 油甲，'+CAPS.film+' 黏膜，'+CAPS.thorn+' 棘刺。','第 '+TIRED+' 回合起，双方前排每回合失去生命，逐回合增加。','战斗胜利后，被敌方夺取的器官归还，调换过的器官复原。']]]
const BT=[['rule','规则'],['org','器官'],['seal','刻印'],['card','牌'],['mon','魔物']]
export const openBook=(t='rule')=>{bookOn=true;bookTab=t;bookY=bookV=0;BK=null;openR=new Set()};let BK=null,openR=new Set(),gR=0
const book=(w)=>{if(BK&&BK.w===w&&BK.t===bookTab)return BK;const L=[];let y=0;const add=(h,draw)=>{L.push({y,h,draw});y+=h};const t=bookTab
  if(t==='rule'){const sn=B.RXS.filter(r=>B.seen.has(r.k)),no=B.RXS.length-sn.length;add(22,(u,x,Y)=>{u.fillStyle='#b08a62';u.fillRect(x,Y+17,w,1);text(u,'见过的反应',x,Y+3,'#ffe08a');text(u,sn.length+' / '+B.RXS.length,x+w-2,Y+3,'#b8b0d0',1)});for(const r of sn){const l=rich(r.tx,w-130);add(richH(l)+5,(u,x,Y)=>{row(u,x+4,Y+2,r.eq.map(c=>c.t?Bt(c.t):c));drawRich(u,l,x+126,Y+2)})}if(no)add(20,(u,x,Y)=>text(u,sn.length?'还有 '+no+' 种没有见过':'战斗中第一次出现的反应会记录在这里',x+6,Y+3,'#b8b0d0'));add(6,()=>{})}
  if(t==='rule')for(const[n,R0]of RULE){const op=n==='玩法'||openR.has(n);add(op?22:26,(u,x,Y)=>{u.fillStyle='#b08a62';u.fillRect(x,Y+17,w,1);text(u,n,x,Y+3,'#ffe08a');text(u,n==='玩法'?gR?'下次第 1 波会显示引导':'重看引导':op?'收起':'展开',x+w-2,Y+3,'#1f5c94',1)});L.at(-1).tg=n;if(!op)continue;for(const r of R0){if(typeof r==='string'){const l=rich(r,w-8);add(richH(l)+4,(u,x,Y)=>drawRich(u,l,x+6,Y+2))}else{const a=rich(r[0],120),l=rich(r[1],w-130);add(Math.max(richH(a),richH(l))+5,(u,x,Y)=>{drawRich(u,a,x+6,Y+2);drawRich(u,l,x+126,Y+2)})}}add(6,()=>{})}
  else{const ent=(img,n,ty,tx,c,lock)=>{const l=rich(mark(tx),w-62);add(Math.max(48,richH(l)+24),(u,x,Y)=>{u.fillStyle='rgba(122,84,56,.25)';u.fillRect(x,Y+Math.max(48,richH(l)+24)-3,w,1);paper(0);u.fillStyle=INK;u.fillRect(x+2,Y+2,42,42);u.fillStyle='#3a2c3e';u.fillRect(x+3,Y+3,40,40);if(lock)u.globalAlpha=.4;img(u,x+23,Y+23);u.globalAlpha=1;paper(1);text(u,n,x+54,Y+4,'#fff');text(u,ty,x+62+txW(n),Y+4,c||'#b8b0d0');drawRich(u,l,x+54,Y+20)})}
    if(t==='org')CAT.forEach(c=>{const s=catSpec(c),lk=c.lock&&G.meta.best<c.lock;ent((u,x,y)=>orgI(u,s,x,y),c.name,Rname[c.rar]+(lk?' 第 '+c.lock+' 波后解锁':''),mk(s).txt,['#b8b0d0','#aef6ff','#c8a0ff'][c.rar],lk)})
    if(t==='seal')SEALS.forEach(a=>ent((u,x,y)=>sealBig(u,a,x,y),ADD[a].n,(K.SEAL_ROUTE[a]?ROUTES[K.SEAL_ROUTE[a]].n+'路线':'通用')+(ADD[a].cap?'　仅限有容量的器官':''),ADD[a].txt))
    if(t==='card'){for(const a in CARDS)if(['mat','shell'].includes(CARDS[a].tg)&&!K.PRIZE_CARD.includes(a))ent((u,x,y)=>cardI(u,a,x,y),CARDS[a].n,Object.values(ROUTES).some(r=>r.deck.includes(a))?'起手　'+Object.values(ROUTES).filter(r=>r.deck.includes(a)).map(r=>r.n).join('、')+'路线':'',CARDS[a].txt);K.PRIZE_CARD.forEach(a=>ent((u,x,y)=>cardI(u,a,x,y),CARDS[a].n,(K.CARD_RANK[a]===2?'特殊':'普通')+'　价格 '+K.cardCost(a)+(Object.values(ROUTES).some(r=>r.deck.includes(a))?'　起手':''),CARDS[a].txt))}
    if(t==='mon')MONS.forEach((m,i)=>{const lk=!GM.monOpen(i);ent((u,x,y)=>face(u,kindOf(m.n),x,y),m.n,ROUTES[m.route].n+'路线　生命 '+m.life+'　器官位 '+m.slots+(lk?'　第 5 波后解锁':''),m.add.map(a=>'固有*'+ADD[a].n+'*：'+ADD[a].txt).join('\n'),0,lk)})}
  return BK={w,t,L,h:y}}
function drawBook(u){hits=[];zs=[];TZ.length=0;const w=Math.min(B.W-20,560),X=Math.round(B.W/2-w/2),Y=36,h=B.H-Y-8;u.fillStyle='rgba(14,6,16,.72)';u.fillRect(0,0,B.W,B.H);hit('bk',0,0,B.W,B.H,()=>{bookOn=false});sheet(u,X,Y,w,h);hit('bk0',X,Y,w,h,()=>{const y=pt[1]-Y-10+bookY,l=BK?.L.find(l=>l.tg&&y>=l.y-4&&y<l.y+l.h+4);if(l?.tg==='玩法'){B.resetGuide();gR=1}else if(l){openR.has(l.tg)?openR.delete(l.tg):openR.add(l.tg);BK=null}},{scroll:1});const tw=Math.floor((w-50)/5);BT.forEach(([k,s],i)=>{const on=bookTab===k,x=X+4+i*tw;plaque(u,x,on?8:11,tw-4,on?29:24,on?{f:'#dcb98c',hi:'#f2dab0',sh:'#b08a62',g:0}:{});if(on)paper(1);text(u,s,x+tw/2-2,on?16:18,on?'#ffe08a':'#fff6e0',.5);paper(0);hit('b'+k,x,2,tw,33,()=>{openBook(k)})});btn(u,'bx',X+w-38,9,36,25,'关闭',()=>{bookOn=false},{p:6})
  const iw=w-34,bk=book(iw),vh=h-16;bookMax=Math.max(0,bk.h-vh);bookY=cl(bookY,0,bookMax);u.save();u.beginPath();u.rect(X+6,Y+8,w-12,vh);u.clip();paper(1);for(const l of bk.L){const y=Math.round(Y+10+l.y-bookY);if(y>Y+h||y+l.h<Y)continue;paper(1);l.draw(u,X+14,y)}paper(0);u.restore();for(let i=TZ.length;i--;){const z=TZ[i];if(z.y>34&&(z.y<Y+6||z.y+10>Y+h-8))TZ.splice(i,1)}if(bookMax>0){const bh=Math.max(20,vh*vh/bk.h),by=Y+8+(vh-bh)*bookY/bookMax;u.fillStyle='#b08a62';u.fillRect(X+w-10,Y+8,4,vh);u.fillStyle='#7a4436';u.fillRect(X+w-10,Math.round(by),4,Math.round(bh))}}
// ---------- 每帧 ----------
export function draw(u,b){const t=T(),dt=Math.min(.5,Math.max(0,t-lastT));lastT=t;hits=[];zs=[];if(conf>0)conf=Math.max(0,conf-dt);if(noteT>0)noteT-=dt;if(G.run?.gold!==undefined)goldV=Math.abs(goldV-G.run.gold)<.6?G.run.gold:mix(goldV,G.run.gold,1-Math.exp(-dt*16))
  const ph=G.phase;if(B.mode!=='fight'){fitFloor();if(ph==='pick'||ph==='recruit')drawPick(u,b);else if(ph==='tend')drawTend(u,b);else if(ph==='drop'){if(view)drawTend(u,b);else drawDrop(u)}else if(ph==='over')drawOver(u)}
  for(let i=anims.length;i--;){const a=anims[i];a.t+=dt/a.d;if(a.t>=1){anims.splice(i,1);a.r();continue}const q=ease.io(a.t);a.draw(u,Math.round(mix(a.a[0],a.b[0],q)),Math.round(mix(a.a[1],a.b[1],q)-(a.hold?0:S(q*PI)*34)))}
  if(drag?.src){if(G.phase!=='tend')drag=null;else drawDrag(u)}
  if(bookOn){if(Math.abs(bookV)>2&&!prs){bookY=cl(bookY-bookV*dt,0,bookMax);bookV*=Math.exp(-dt*4)}drawBook(u)}if(G.notice)drawNotice(u)}
export const isDrag=()=>!!drag?.src,
input={
  move(x,y,type){const o=pt;pt=[x,y];ptr=type;if(prs?.scroll&&bookOn){bookY=cl(bookY-(y-o[1]),0,bookMax);bookV=(y-o[1])*50;if(Math.abs(y-prs.y0)>6)prs.moved=1;return}hov=at(x,y);if(prs&&!drag&&prs.src&&Math.hypot(x-prs.x0,y-prs.y0)>9)startDrag(prs.src);if(grab)monX();B.cv.style.cursor=drag?'grabbing':hov?.src?'grab':hov?.fn?'pointer':'default'},
  down(x,y,type){pt=[x,y];ptr=type;if(B.busy2)return;const h=at(x,y);hov=h;prs=h?{...h,x0:x,y0:y}:null;if(bookOn&&h&&(h.id==='bk0'))prs.scroll=1;bookV=0},
  up(x,y){pt=[x,y];const p=prs;prs=null;if(B.busy2){if(drag)endDrag(0);return}if(drag){endDrag(1);return}if(!p||p.moved)return;const h=at(x,y);if(h?.id===p.id)h.fn?.();else if(!h&&!isBook())sel=null;if(ptr==='touch')hov=null},
  cancel(){if(drag)endDrag(0);prs=null},wheel(d){if(bookOn)bookY=cl(bookY+d,0,bookMax)}}
export const dbg={hits:()=>hits,ui:o=>{if('tab'in o)tab=o.tab;if('sel'in o)sel=o.sel;if('foe'in o)foeSel=o.foe;if('look'in o)look=o.look;if('view'in o){view=o.view;fitFloor()}if('bookY'in o)bookY=o.bookY},sel:()=>sel,enter,toFight,go}
