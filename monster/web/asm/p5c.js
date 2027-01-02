// ---------- 选目标 ----------
// 材料牌（mat）能选双方的身体、我方器官、敌方装备；护甲、覆膜（shell）落在双方外壳上；别的牌只能选我方
// 四种位置的样子都不同：我方器官是圆圈，敌方装备是方角，身体是盘子边框加标签，外壳是罩子加标签。我方金色，敌方红色
const tgOf=()=>sel>=0&&!busy&&hand[sel]?CARDS[hand[sel].a].tg:null,isMat=()=>tgOf()==='mat',isSh=()=>tgOf()==='shell'
const SIDEC=q=>isM(q)?['#ffe08a','#d8923a','#8a4a24']:['#ff9a7a','#d8402e','#7a2420'],SW=q=>isM(q)?'我方':'敌方'
const partW=(q,i,sh)=>SW(q)+(sh?'外壳':i<0?'身体':isM(q)?'器官':'装备')
// 选中的牌点不了的位置：写明原因。empty 和 dead 在战斗里没有格子可点，留着给调试场
const keepT=o=>o.brk+K.GUARD,kept=(q,i,s=st)=>!isM(q)&&K.guarded(s,1,org(q,i,s))
const noWhy=(q,i)=>{const k=barred(st,q,i),o=i>=0&&org(q,i);return k&&({guard:['修复保护 · 第 '+(o?keepT(o):0)+' 回合可投料','仍会受到攻击和反应影响'],off:['停用中，恢复后可选'],para:['寄生菌囊不可选'],innate:['固有能力不可选'],empty:['空位，没有器官'],dead:['已倒下']})[k]}
let noT=null
function barAt(x,y){const g=tgOf();if(!g||bodyOnly(hand[sel].a))return null;const ok=q=>isM(q)||g==='mat',o=pickO(x,y),b=!o&&ptr!=='touch'&&pickBd(x,y,0),z=o||b&&{q:b[0],i:b[1]};if(z)return ok(z.q)&&barred(st,z.q,z.i)?z:null
  const n=pickN(x,y);return n&&ok(n)&&innate(n).length?{q:n,i:mon(n).organs.findIndex(o=>o?.innate)}:null}
// 敌方装备的方角框
const corners=(x,X,Y,r,c,w=2)=>{for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]])for(const[g,f]of[[1,INK],[0,c]]){x.fillStyle=f;const px0=X+a*r,py0=Y+b*r,l=9;x.fillRect((a<0?px0:px0-l+1)-g,(b<0?py0:py0-w+1)-g,l+g*2,w+g*2);x.fillRect((a<0?px0:px0-w+1)-g,(b<0?py0:py0-l+1)-g,w+g*2,l+g*2)}for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]]){x.fillStyle=c;const px0=X+a*r,py0=Y+b*r,l=9;x.fillRect(a<0?px0:px0-l+1,b<0?py0:py0-w+1,l,w);x.fillRect(a<0?px0:px0-w+1,b<0?py0:py0-l+1,w,l)}}
const tagL2=(x,X,Y,s,q,on)=>{const[c0,c1,c2]=SIDEC(q),w=txW(s)+6,L=Math.round(cl(X-w/2,2,W-w-2));Y=Math.round(Y);x.fillStyle=INK;x.fillRect(L-1,Y-1,w+2,15);x.fillStyle=on?'#ffffff':c0;x.fillRect(L,Y,w,13);x.fillStyle=on?c0:'#fff6e0';x.fillRect(L,Y,w,1);x.fillStyle=c1;x.fillRect(L,Y+12,w,1);text(x,s,L+3,Y,c2,0,null)}
// 身体盘的标签：展开的写在血条左端，收起的写在盘子下沿
function drawBodyTags(x){if(!isMat()||hovT)return;for(const q in UN){if(!vis(q)||!chips.has(kk(q,-1)))continue;const s=partW(q,-1);if(isO(q))tagL2(x,sx(q)-trayW(q)/2+txW(s)/2+2,HPY()-2,s,q);else tagL2(x,sx(q),TRY()+TH-5,s,q)}}
// 外壳：罩子轮廓加标签
const shellAt=q=>{const[a,b]=shellR(q);return[sx(q)+fd(q)*(isO(q)?a*.55:4),GY-b*.5]}
function drawShells(x){if(!isSh())return;const X=(q,on)=>{const[a,b]=shellR(q),[c0]=SIDEC(q),cx=sx(q),p=i=>[cx+Math.cos(i/36*PI)*a,GY-S(i/36*PI)*b];for(const[c,w]of[[INK,4],[on?'#ffffff':blink()?c0:isM(q)?'#8fc4e8':'#e0604a',2]])for(let i=0;i<36;i++)if(on||c===INK||i%3<2)line(x,...p(i),...p(i+1),c,w);const[lx,ly]=shellAt(q);tagL2(x,lx,ly-7,partW(q,-1,1),q,on)}
  for(const q in UN)if(vis(q)&&chips.has(kk(q,-1))){const on=hovT?.q===q;if(!hovT||on)X(q,on)}}
// 修复保护的标记：小盾牌，写着第几回合可以再选
function guardI(x,X,Y,n,sm){X=Math.round(X);Y=Math.round(Y);const r=sm?4:7,sh=(d,c)=>{x.fillStyle=c;for(let j=-r-d;j<=r+2+d;j++){const w=j<1?r+d:Math.round((r+d)*(1-(j/(r+3+d))**2));if(w>0)x.fillRect(X-w,Y+j,w*2+1,1)}};sh(1,INK);sh(0,'#cfe0f4');sh(-1,'#44699c');if(sm){x.fillStyle='#ffffff';x.fillRect(X-2,Y,5,2);x.fillRect(X,Y-2,1,6);return}num(x,n,X+1,Y-4,'#fff','#fff',1,.5)}
// 落点一行：哪一方、谁、哪件、加几层，后面写结果
function landRow(){const t=pv.act,sh=CARDS[t.c].tg==='shell',c=SIDEC(t.q)&&(isM(t.q)?'#ffe08a':'#ff8a7a'),g=CARDS[t.c].acts[0],r=[Wd(partW(t.q,t.i,sh),c),...un(t.q,t.i<0?undefined:t.i)];if(sh){const a=mon(t.q).wall[g[2]],b=mon(t.q,pv.s).wall[g[2]];return[...r,C(g[2],'+'+(b-a)),Wd(b-a<g[3]?'已达上限 '+K.CAPS[g[2]]:b+' / '+K.CAPS[g[2]],'#b8b0d0')]}
  return[...r,C(g[2],'+'+g[3]),...(pv.ev.some(e=>e.k==='emit'&&e.q===t.q&&e.i===t.i)?[Wd('存满，释放','#ffe08a')]:pv.ep.length?[]:putNote(pv.ev.find(e=>e.k==='put'&&e.q===t.q&&e.i===t.i)))]}
function putNote(e){const a=e&&e.i>=0?org(e.q,e.i,pv.s):null,l=Object.keys(e?.load||{});return!a?[]:a.cap&&l.some(t=>ownT(a).includes(t))?[Wd(stock(a)+' / '+a.cap,'#ffe08a')]:e.load.ice?[Wd(frozen(a)?'冻结，不释放':'存入冰','#1f5c94')]:frozen(a)?[Wd('冻结，不释放','#1f5c94')]:[Wd(l.some(t=>t==='spore'||t==='food')?'在身体里才长菌囊':(isM(e.q)?'此器官':'此装备')+'不释放该标签','#ff8a7a')]}
// 顶上的说明框放在哪：尽量不盖住冒险者头顶的预告；放不下时预告往下让
let topB=null,topP=null;const inTop=(X,Y,w)=>topP&&X<topP[0]+topP[2]&&X+w>topP[0]&&Y<topP[1]+topP[3];const topX=(w,h,want)=>{let R=W-58;for(const r of IR)if(r[1]-(r[5]?18:0)<h+10)R=Math.min(R,r[0]-4);const lo=(BR?BR[0]+46:150),X=Math.round(R-w>=lo?cl(want,lo,R-w):cl(want,W-58-w<lo?6:lo,Math.max(6,W-58-w)));topB=[X,6,w,h];return X}
// 点了选不了的位置：写原因
function drawNo(x){if(!noT||!tgOf()||pv)return false;const q=noT.q,i=noT.i,L=vis(q)&&(i<0||org(q,i))&&noWhy(q,i);if(!L)return false;const o=org(q,i),h=[Wd(partW(q,i),isM(q)?'#ffe08a':'#ff8a7a'),Wd(MN(q)),...(o&&!o.innate?[Wd(nm(o))]:[Wd(ON(q,i))])],w=Math.max(rw(h),...L.map(txW))+22,hh=12+(L.length+1)*16,X=topX(w,hh,W/2-w/2);sheet(x,X,6,w,hh,{b:'#a8342c'});paper(1);row(x,X+10,13,h);L.forEach((s,j)=>text(x,s,X+10,29+j*16,j?'#b8b0d0':'#ff8a7a'));paper(0);return true}
// 选中后的图例
function legend(x,X,Y,sh){const it=sh?[['m',1,'我方外壳'],['F',1,'敌方外壳']]:[['m',0,'我方器官'],['F',0,'敌方装备'],['m',2,'我方身体'],['F',2,'敌方身体']];let a=X;for(const[q,k,s]of it){const c=isM(q)?'#8a4a14':'#c02a1e';if(k===1){for(let j=0;j<12;j++)line(x,a+5+Math.cos(j/12*PI)*5,Y+10-S(j/12*PI)*9,a+5+Math.cos((j+1)/12*PI)*5,Y+10-S((j+1)/12*PI)*9,c,2)}else if(k===2){x.fillStyle=c;x.fillRect(a,Y+2,11,8);x.fillStyle='#dcb98c';x.fillRect(a+2,Y+4,7,4)}else if(isM(q))ring(x,a+5,Y+6,5,5,c,2);else{x.fillStyle=c;for(const[u,v,w,h]of[[0,1,4,2],[0,1,2,4],[7,1,4,2],[9,1,2,4],[0,10,4,2],[0,8,2,4],[7,10,4,2],[9,8,2,4]])x.fillRect(a+u,Y+v,w,h)}text(x,s,a+14,Y,isM(q)?'#ffe08a':'#ff8a7a');a+=14+txW(s)+10}}
const legendW=sh=>(sh?2:4)*(24+txW('我方外壳'))-10
