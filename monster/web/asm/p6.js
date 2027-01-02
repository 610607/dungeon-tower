// 预测画在战场上：抛物线、扣多少生命
// 转移牌的小选单：点一种标签
let MR=[];function drawMenu(x){MR=[];if(!menu||busy||sel<0||!hand[sel])return;const c=hand[sel],t=menu,L=tagL(c,t);if(L.length<2){menu=null;return}const[a,b]=wireP(t.q,t.i),iw=34,w=L.length*iw+6,h=44,X=Math.round(cl(a-w/2,4,W-w-4)),Y=Math.round(Math.max(64,b-78)),cur=tagP||tagD(c,t);sheet(x,X,Y,w,h,{b:'#c8863c'});paper(1);text(x,'移走哪种',X+w/2,Y+3,'#fff',.5);paper(0);L.forEach((g,i)=>{const r=[X+3+i*iw,Y+16,iw,26],on=g===cur;MR.push([...r,g]);x.fillStyle=on?blink()?'#ffffff':'#ffc84a':'#8a6a4a';x.fillRect(r[0]+2,r[1],iw-4,24);x.fillStyle=on?'#8a4a24':'#4a2e26';x.fillRect(r[0]+3,r[1]+1,iw-6,22);x.drawImage(cube[g],r[0]+6,r[1]+4);num(x,org(t.q,t.i).bag[g],r[0]+26,r[1]+8,'#fff','#fff',1,.5)})}
function drawPv(x){if(!pv)return;const end=pv.act.c==='end',arc=(a,b,h,t)=>{const c=TC[t]||'#fff';for(let i=0;i<14;i++){const q=((i+T*5)%14)/14;disc(x,mix(a[0],b[0],q),mix(a[1],b[1],q)-S(q*PI)*h,2,INK);px(x,mix(a[0],b[0],q)-1,mix(a[1],b[1],q)-S(q*PI)*h-1,c,3,3)}}
  const cd=hand[sel],cp=cd&&[cd.x.x,cd.y.x-36],hN={};if(!end&&cp){const t=pv.act,sh=isSh();arc(cp,sh?shellAt(t.q):wireP(t.q,t.i),16,cd.t||'neg');if(!sh&&isMat()){if(t.i<0){if(isO(t.q))tagL2(x,sx(t.q)-trayW(t.q)/2+28,HPY()-2,partW(t.q,-1),t.q,1);else tagL2(x,sx(t.q),TRY()+TH-5,partW(t.q,-1),t.q,1)}else{const[a,b]=wireP(t.q,t.i);if(isO(t.q)&&!org(t.q,t.i)?.temp)tagL2(x,a,b-(rack(t.q,t.i).ex.length?55:41),partW(t.q,t.i),t.q,1)}}}
  for(const e of pv.ev){if(e.k==='send'&&!end)arc(e.i<0?hitP(e.q):wireP(e.q,e.i),[sx(e.to),TRY()],44,Object.keys(e.load)[0]);else if(e.k==='hurt')hN[e.q]=(hN[e.q]||0)+e.n}
  for(const q in hN){if(!vis(q))continue;const m=isM(q),dead=pv.s&&!mon(q,pv.s)?.alive,w=(String(hN[q]).length+1)*14+28+(dead?30:0),nw=txW(MN(q))/2+innate(q).length*8,X=isO(q)?cl(sx(q)-fd(q)*(nw+w/2+8),w/2+4,W-w/2-4):sx(q),y0=isO(q)?Math.max(21,Math.max(26,head(q)-15)-5):IR.some(r=>r[4]===q)?GY-tall(q)*.62:Math.max(28,GY-tall(q)-30),y=inTop(X-w/2,y0,w)?topP[1]+topP[3]+4:y0;sheet(x,X-w/2,y,w,25,m?{f:'#a8342c',hi:'#e07a60',sh:'#6a1c26',b:'#d8685a'}:{f:'#e8a83a',hi:'#ffe08a',sh:'#8a5418',b:'#fff0b0'});x.drawImage(tok.heart,Math.round(X-w/2)+6,Math.round(y)+7);num(x,'-'+hN[q],X-w/2+22+(String(hN[q]).length+1)*7,y+4,'#fff3d0','#ffe8c0',2,.5,'#3a0a14');if(dead)text(x,'倒下',X+w/2-29,y+7,'#fff6e0',0,INK)}
}
// 选中牌以后，能放的位置都亮着；只在会造成伤害、会伤到自己的位置写数
function drawRings(x){if(busy||sel<0||!hand[sel])return;for(const[key,c]of chipsOf()){const{q,i}=c.t,on=tKey(hovT)===key,cyst=i>=0&&org(q,i)?.temp;if(i>=0&&isO(q)){const[a,b]=wireP(q,i),r=(cyst?14:21)+(blink()?1:0);if(!hovT||on){if(isM(q)){ring(x,Math.round(a),Math.round(b),r+1,r+1,INK,3);ring(x,Math.round(a),Math.round(b),r,r,on?'#ffffff':'#ffe08a',on?2:1)}else corners(x,Math.round(a),Math.round(b),r+1,on?'#ffffff':SIDEC(q)[blink()?0:1],on?3:2)}}}}
function drawTargets(x){if(busy||sel<0||!hand[sel]||hovT)return;const M=chipsOf(),put=[],ob=[];for(const{t}of M.values())if(t.i>=0&&isO(t.q)){const[a,b]=wireP(t.q,t.i);ob.push([a-19,b-19,38,42]);if(rack(t.q,t.i).ex.length)ob.push([a-16,b-38,32,19])}
  const ov=(r,o)=>Math.max(0,Math.min(r[0]+r[2],o[0]+o[2])-Math.max(r[0],o[0]))*Math.max(0,Math.min(r[1]+r[3],o[1]+o[3])-Math.max(r[1],o[1]))
  for(const[key,c]of M){const{q,i}=c.t;if(!(c.d||c.m||c.b||c.eb||c.x)||isSh())continue;if(i>=0&&!isO(q))continue;const s=[...(c.x?[{...B(c.x.t,c.x.n),tip:c.x.tip}]:[]),...(c.d?[Wd('敌'),B('heart','-'+c.d)]:c.b?[Wd('击破','#ff8a7a')]:c.eb?[Wd('击破','#ffe08a')]:c.m?[Wd('自损 '+c.m,'#ff8a7a')]:[])],w=rw(s)+5,[a,b]=i<0?[sx(q),TRY()-2]:wireP(q,i);const nb=i<0?BIN[q].length:0,low=i<0&&nb&&binX(q,nb-1,nb)+CW_(q)+w+6>a+trayW(q)/2;let X=i<0?excW(q)&&!isO(q)&&!low?a-trayW(q)/2+3:a+trayW(q)/2-w-3:0,Y=Math.round(i<0?low?HPY()-3:b+9:0);if(i>=0){let bs=1e9;for(const[p,z,e]of[[a-w/2,b-37,0],[a-w+14,b-37,20],[a-14,b-37,20],[a+20,b-8,40],[a-w-20,b-8,40],[a-w/2,b-54,90],[a-w/2,b+34,90]]){const r=[cl(p,3,W-w-3),z,w,15],s0=e+ob.reduce((m,o)=>m+ov(r,o),0)+put.reduce((m,o)=>m+ov(r,o)*9,0);if(s0<bs){bs=s0;X=r[0];Y=z}}X=Math.round(X);Y=Math.round(Y);put.push([X-2,Y-2,w+4,19]);if(Y<b-40)for(let j=Y+15;j<b-18;j+=2)px(x,Math.round(a),j,'#ffe08a',1,1)}
    sheet(x,X,Y,w,15,c.d||c.eb&&!c.b?{f:'#f0d8a0',hi:'#fff6d0'}:c.m||c.b?{f:'#d8a090',hi:'#f0c0b0',sh:'#a86a60'}:{});paper(1);row(x,Math.round(X)+4,Y+1,s);paper(0)}}
const dmgC=(w,n,bad)=>[Wd(w),{...B('heart',n?'-'+n:'0'),bad}]
let PR=null
// 没有反应时写存到哪里、存了多少
function putRow(){const t=pv.act,V=pv.ev,ofc=(q,i)=>{const o=i>=0&&org(q,i,pv.s);return o?.cap&&!K.BASE[o.base].hold?[Wd(stock(o)+' / '+o.cap,'#ffe08a')]:[]},mv=V.find(e=>e.k==='mv'&&!e.con&&e.a[1]>=0);if(t.c==='move'&&mv)return[[...un(...mv.a),B(mv.t,mv.n),Wd('>'),...un(...mv.b),...(ownT(org(...mv.b)).includes(mv.t)?ofc(...mv.b):[])]];if(t.c==='hold')return[[...un(t.q,t.i),Wd('存满时不自动释放')]];if(t.c==='polar')return[[Wd(MN(t.q)),Wd('各器官内'),B('pos'),Wd('和'),B('neg'),Wd('互换')]]
  if(t.c==='stim'||t.c==='squeeze'){const R=V.filter(e=>e.k==='put'&&e.w!=='soak'||e.k==='wall'||e.k==='heal').slice(0,2).map(e=>[...un(e.q,e.by??e.i),...(e.k==='wall'?[Wd('外壳'),C(e.t,'+'+e.n)]:e.k==='heal'?[B('heart','+'+e.n)]:[...(e.i<0?[Wd('身体')]:[]),...Object.entries(e.load).map(([g,n])=>C(g,'+'+n)),...ofc(e.q,e.i)])]);if(R.length)return R}const e=pv.ev.find(e=>(e.k==='put'||e.k==='wall')&&e.q===t.q);if(!e)return[[Wd('没有反应','#b8b0d0')]];if(e.k==='wall')return[[Wd(MN(e.q)),Wd('外壳'),C(e.t,e.n,{})]];return[[...un(e.q,e.i),Wd('存入'),...loadC(e.load||{}),...putNote(e)]]}
// 出牌的预测：和打出后记录的步骤一样。第一步“加进哪里”已经写在落点那行，不重复
function stepRows(){const t=pv.act,ld=['mat','shell'].includes(CARDS[t.c].tg),L=pv.st.map(l=>({s:l.s,mine:l.mine,v:l.hp||l.hot?1:0})),a=pv.st[0],f=a?.evs[0];if(ld&&f&&['put','wall'].includes(f.k)&&f.q===t.q&&(f.k==='wall'||f.i===t.i)&&!a.s.some(c=>c.at||c.w==='='))L.shift();else if(!ld&&L.length===1&&!L[0].v)L.length=0;return[...L,...pv.ep.filter(r=>r.s.some(c=>c.w?.startsWith('先于油脂')))]}
// 预测最多列几步：不盖住展开单位的器官，至少两步
function stepMax(n){let y=1e9;for(const q in UN)if(vis(q)&&isO(q))for(const i of[...seats(q),...cysts(q)])if(VO(q,i).sh.x>.5)y=Math.min(y,wireP(q,i)[1]-20);return cl(Math.floor((y-18)/16)-n,2,5)}
// ---------- 顶上的下拉日志 ----------
// 从上到下：预测（指着的牌、结束回合、敌方回合），然后是已经发生的，新的在前。收起时只露一条；指着位置时露出这张牌的步骤
// on 平时拉开，pv 看预测时拉开，y 从第几行开始
const DL={on:false,pv:false,y:0,w:0,key:'',rows:[],n0:0,N:0,n:0}
const sumOf=e=>[...(e.E?dmgC('敌',e.E):[]),...(e.M?dmgC('我',e.M,1):[]),...(e.d?[Wd('抽 '+e.d+' 张牌','#ff62b4')]:[])]
// 推算的结束回合：名字按出牌以后的局面写
const foreSec=(F,s)=>{if(!F?.ev)return[];if(!F.sec){const o=st;st=s;F.sec=splitEnd(s.turn,cells(F.ev));st=o}return F.sec}
const secRows=(e,f)=>[{h:1,f,e,s:[...(f?[Wd('预测','#1f5c94')]:[Wd('第 '+e.turn+' 回合','#b8b0d0')]),Wd(e.n,'#ffe08a'),...sumOf(e)]},...e.r.map((l,i)=>({f,hp:l.hp,mine:l.mine,s:[Wd(i+1+'','#b8b0d0'),...l.s]}))]
function dlRows(){const end=pv?.act.c==='end',key=pvKey+'/'+logs.length+'/'+(pv?1:0);if(DL.key===key&&DL.st===st)return;if(DL.key!==key)DL.y=0;DL.key=key;DL.st=st;fc??=foreOf(st)
  const own=pv&&!end?stepRows().map(l=>({f:1,hp:l.v,mine:l.mine,s:l.s})):[];if(pv&&!end&&!own.length&&!['mat','shell'].includes(CARDS[pv.act.c].tg))own.push(...putRow().map(s=>({f:1,s})))
  DL.n0=own.length;DL.rows=[...own,...foreSec(pv&&!end?pv.fo:fc,pv&&!end?pv.s:st).flatMap(e=>secRows(e,1)),...[...logs].reverse().flatMap(e=>secRows(e,0))]}
// 看过去某一回合：拉开，滚到那一回合
const openLog=t=>{DL.on=true;DL.pv=false;pv=null;dlRows();const i=DL.rows.findIndex(r=>r.h&&!r.f&&r.e.turn===t);DL.y=Math.max(0,i)}
const dlOpen=()=>pv?DL.pv:DL.on
function drawDL(x,late){if(!late)PR=null;if(busy||over!==null)return;if(!pv)DL.pv=false;if(!pv&&(sel>=0||rxQ.length||guide&&guideP))return;const open=dlOpen();if(open!==!!late)return;dlRows()
  const end=pv?.act.c==='end',mat=pv&&!end&&['mat','shell'].includes(CARDS[pv.act.c].tg),e=logs.at(-1),head=pv?end?null:mat?landRow():[Wd(CARDS[pv.act.c].n,'#ffe08a'),...(pv.act.q?[Wd('>'),...un(pv.act.q,pv.act.i<0?undefined:pv.act.i)]:[])]:[Wd('战斗日志','#ffe08a'),...(e&&!open?[Wd(e.n),...sumOf(e)]:[])],foot=pv?pvTot():null,pin=(head?1:0)+(foot?1:0),R=DL.rows
  const n=Math.min(R.length,open?Math.floor((H-108-pin*16)/16):pv?end?stepMax(1):Math.min(DL.n0,stepMax(2)):0);DL.n=n;DL.y=cl(DL.y,0,R.length-n);const V=R.slice(DL.y,DL.y+n),rest=R.slice(n).filter(r=>!r.h&&(!pv||r.f)).length
  const ht=open?'收起':pv?rest?(ptr==='touch'?'点开':'滚轮')+'看全部':'':'展开',hw=ht?txW(ht)+24:0,w=Math.min(W-20,Math.max(150,(head?rw(head)+20:0)+(foot?0:hw),foot?rw(foot)+20+hw:0,...(open?R:V).map(r=>rw(r.s)+(r.h||!r.f?20:20)+(open?10:0)))),h=12+(n+pin)*16,X=topX(w,h,W/2-w/2),Y=6;if(late)topB=null
  for(let i=TZ.length-1;i>=0;i--){const z=TZ[i];if(z.x<X+w&&z.x+z.w>X&&z.y<Y+h&&z.y+z.h>Y)TZ.splice(i,1)}
  sheet(x,X,Y,w,h,{b:pv?'#4a6a9a':'#c8863c'});PR=[X,Y,w,h];paper(1);let y=Y+6;const handle=y=>{if(!ht)return;text(x,ht,X+w-22,y,'#1f5c94',1);x.fillStyle='#1f5c94';for(let j=0;j<5;j++){const q=open?j:4-j;x.fillRect(X+w-15-q+0,y+5+j,q*2+1,1)}}
  if(head){row(x,X+10,y+1,head);if(!foot)handle(y+1);y+=16}
  for(const r of V){if(r.h){x.fillStyle=r.f?'#b8c8dc':'#c89c68';x.fillRect(X+4,y,w-8,15)}else if(r.hp){x.fillStyle=r.mine?'#d8a890':'#ecc888';x.fillRect(X+4,y,w-8,15)}row(x,X+10,y+1,r.s);y+=16}
  if(open&&R.length>n){const t=Y+6+(head?16:0),H2=n*16-2,b=Math.max(10,Math.round(H2*n/R.length));x.fillStyle='#b08a62';x.fillRect(X+w-7,t,3,H2);x.fillStyle='#6a4a34';x.fillRect(X+w-7,t+Math.round((H2-b)*DL.y/(R.length-n)),3,b)}
  if(foot){x.fillStyle='#b08a62';x.fillRect(X+8,y,w-16,1);row(x,X+10,y+2,foot);handle(y+2)}paper(0)}
const dlTap=()=>{if(pv)DL.pv=!DL.pv;else DL.on=!DL.on;DL.y=0}
function drawChain(x){PR=null;if(busy){if(chainA<.03||!chain.length)return;const l=chain[chainOn];if(!l||l.grow&&chainOn<1)return
    // 结算时只写当前这一步，放大；连着起反应时在上面计数。整回合的记录结束后再看
    const c=l.s.filter(c=>(c.at||0)<=chainS),w0=rw(c),z=w0*2+40<=(foeT?W-24:W-300)?2:1,w=w0*z+36,h=z>1?40:26,X=foeT?Math.round(cl(W/2-w/2,Math.min(140,W-6-w),W-6-w)):topX(w,h+18,W/2-w/2),Y=foeT?TRY()+TH+16:20,age=T-comboT;sheet(x,X,Y,w,h,{b:l.mine?'#c05048':l.hot?'#e0a030':'#8a6a50'});x.save();x.translate(Math.round(X+w/2-w0*z/2),Y+(z>1?8:6));x.scale(z,z);const n0=TZ.length;paper(1);row(x,0,0,c);paper(0);TZ.length=n0;x.restore()
    if(combo>1){const s='连锁',pz=age<.12?3:2,cw=txW(s)+String(combo).length*14+46;const cx=X+w/2;ribbon(x,cx-cw/2,Y-13,cw,combo>4?{f:'#c8502c',hi:'#ffa050',sh:'#7a241c'}:{});text(x,s,Math.round(cx-cw/2)+10,Y-11,'#fff6e0');num(x,'x'+combo,Math.round(cx+cw/2)-9-(String(combo).length+1)*7,Y-13-(pz-2)*4,'#fff','#ffe08a',pz,.5)}
    return}
  drawDL(x)}
// 合计：这次操作，加上结束回合后的变化
function pvTot(){const end=pv.act.c==='end',dw=pv.draw?[C('exc',pv.draw*K.EXC),Wd('>'),Wd((end?'额外抽 ':'抽 ')+pv.draw+' 张牌','#ff62b4')]:[]
  const tot=[];if(end)tot.push(...dmgC('合计 敌',pv.E),...dmgC('我',pv.M,1),...(pv.H?[Wd('回复'),B('heart','+'+pv.H)]:[]),...dw);else{tot.push(...dw);if(pv.E||pv.M)tot.push(...(pv.E?dmgC('本次 敌',pv.E):[]),...(pv.M?dmgC(pv.E?'我':'本次 我',pv.M,1):[]));if(pv.H)tot.push(Wd('回复'),B('heart','+'+pv.H));const a=fc,b=pv.fo;if(pv.s.over)tot.push(Wd(pv.s.over==='win'?'敌方全员倒下':'我方全员倒下','#ffe08a'));else if(a&&b){if(a.E!==b.E)tot.push(Wd('回合结束 敌'),{...B('heart',a.E?'-'+a.E:'0')},Wd('>'),B('heart',b.E?'-'+b.E:'0'));if(a.M!==b.M)tot.push(Wd(a.E!==b.E?'我':'回合结束 我'),{...B('heart',a.M?'-'+a.M:'0'),bad:1},Wd('>'),{...B('heart',b.M?'-'+b.M:'0'),bad:1})}}
  return tot.length?tot:[Wd(end?'没有反应':'本次无伤害','#b8b0d0')]}
// 结束回合会怎样：只算结束回合以后的，已经打出的不算在内
function drawFore(x){if(busy||pv?.act.c==='end')return;fc??=foreOf(st);const b=pv?.fo,f=b||fc,hint2=sel>=0?(hovT?drag?.card?'松手打出':ptr==='touch'?'再点一次打出':'点击打出':noT&&noWhy(noT.q,noT.i)?'这里不可选':chipsOf().size?'选一个位置':'这张牌打不出'):noPlay()?hand.length?'没有能打的牌':'手牌已打完':st.sides[0].flow?'增流生效中':'',s=[...dmgC('敌',f.E),...dmgC('我',f.M,1)],w=Math.max(104,rw(s)+14),h=34,X=W-w-12,y=H-37-h-4;sheet(x,X,y,w,h,{b:hint2?'#c8863c':0});paper(1);text(x,hint2||'结束回合后',X+w/2,y+4,hint2?'#ffe08a':'#a8a4c0',.5)
  row(x,Math.round(X+w/2-rw(s)/2),y+18,s);paper(0)}
// 敌方这回合要打出什么，写在各自头顶。第一行一直是本回合开始时的预告；玩家的操作改变了结果时，在上面另写一行
let IR=[];
const foeS=(F,q,s=st)=>{const M=F.row??={};if(M[q]!==undefined)return M[q];const f=F.foe[q];if(!f||!Object.keys(f.load).length&&!f.card)return M[q]=null;const ld=Object.entries(f.load),fr=front(s,0),odd=f.to.size>1?'全体':f.to.size&&!f.to.has(fr)?'后排':'';return M[q]=[...ld.slice(0,3).map(([t,n])=>B(t,n)),...(f.card&&f.card!=='go'?[Wd(FC(f.card),'#ff8a7a')]:f.card&&!ld.length?[Wd('挥砍','#ff8a7a')]:[]),...(odd?[Wd('>'),Wd(odd)]:[])]}
function drawFoe(x){const L=[],T2=topP=topB;topB=null;if(busy&&foeT||!fc0){IR=[];return}let pR=-1e9,pY=0;const now=pv&&pv.act.c!=='end'&&!pv.s.over?pv:null,F=now?pv.fo:busy?fc0:fc||fc0;for(const q of rowE()){if(!vis(q)||UN[q].busy)continue;const a=foeS(fc0,q),b=foeS(F,q,now?pv.s:st),dead=now&&!mon(q,pv.s).alive,ch=dead||JSON.stringify(a)!==JSON.stringify(b);if(!a&&!ch)continue;const s=a||[Wd('不行动','#b8b0d0')],s2=ch?[Wd(now?'将变为':'变为','#b8b0d0'),...(dead?[Wd('倒下','#ff8a7a')]:b||[Wd('不行动')])]:null
    const w=rw(s)+9,w2=s2?rw(s2)+9:0,ww=Math.max(w,w2),X=Math.round(cl(sx(q)-ww/2,W/2-20,W-ww-4)),Y0=Math.max(s2?47:30,Math.round(head(q)-37));let Y=X<pR+2&&Math.abs(Y0-pY)<(s2?38:19)?Math.max(30,pY-(s2?22:20)):Y0;if(T2&&X<T2[0]+T2[2]+3&&X+ww>T2[0]-3&&Y-(s2?18:0)<T2[1]+T2[3]+3)Y=T2[1]+T2[3]+4+(s2?18:0);const p=Math.round(sx(q));pR=X+ww;pY=Y-(s2?18:0);const r=[X,Y,w,18,q,!!s2];L.push(r);sheet(x,X,Y,w,18,{b:'#a8342c'});for(let j=0;j<4;j++){x.fillStyle=INK;x.fillRect(p-5+j,Y+17+j,11-j*2,1);x.fillStyle='#dcb98c';if(j<3)x.fillRect(p-4+j,Y+17+j,9-j*2,1)}paper(1);row(x,X+5,Y+3,s);paper(0);if(s2){sheet(x,X,Y-18,w2,16,{b:'#4a6a9a',f:'#c4d4e4',hi:'#e8f2fa',sh:'#8aa4bc'});paper(1);row(x,X+5,Y-16,s2);paper(0)}}IR=L}
// 选中一张牌，还没指位置：写它的效果
export const TGT={mat:'选我方器官、敌方装备或双方的身体',shell:'选一名单位的外壳',organ:'选一个器官',stock:'选一个有存量的器官',frozen:'选一个冻结的器官',hasfire:'选一个有火焰的器官',none:'选一只魔物',armor:'选一只有护甲的魔物',charged:'选一只魔物',cyst:'选一个菌囊',maker:'选一个每回合生成标签的器官',bagged:'选一个有标签、右侧有器官的器官',holdable:'选一个器官',snap:'选一个要击破的器官',polar:'选一只有正电或负电的魔物',held:'选一只黏膜拦下标签的魔物',aim:'选敌方前排，或者自己的身体'}
function drawUse(x){if(busy||pv||sel<0||!hand[sel]||gOn())return;if(drawNo(x))return;const c=hand[sel],D=CARDS[c.a],lg=['mat','shell'].includes(D.tg),sh=D.tg==='shell',s=D.txt,t=chipsOf().size?TGT[D.tg]:'现在打不出：'+whyNot(c.a),P0=para(s,400)[0],w=Math.max(rw(P0),lg?legendW(sh):txW(t))+28,X=topX(w,51,W/2-w/2),M=X+w/2,n=txW(c.n)+16;sheet(x,X,12,w,45);ribbon(x,M-n/2,3,n,{f:'#2f5686',hi:'#4f7fb4',sh:'#1a3256'});text(x,c.n,M,4,'#fff6e0',.5);paper(1);row(x,Math.round(M-rw(P0)/2),23,P0);if(lg)legend(x,Math.round(M-legendW(sh)/2),40,sh);else text(x,t,M,39,chipsOf().size?'#b8b0d0':'#ff8a7a',.5);paper(0)}
// 引导：牌和位置上方各有一个箭头，一次只亮一个
let GX=null;const gOn=()=>guide&&guideP&&!busy&&!rxQ.length&&(sel<0||hand[sel]?.a===guideP.a)
const bigArr=(x,X,Y,up)=>{const y=Math.round(Y+Math.abs(S(T*4.5))*-5);for(const[o,c]of[[1,INK],[0,blink()?'#fff3b0':'#ffc84a']]){x.fillStyle=c;x.fillRect(X-4-o,y-16-o,9+o*2,8+o*2);for(let j=-o;j<9+o;j++){const w=Math.max(0,9-j+o);x.fillRect(X-w,y-8+j,w*2+1,1)}}}
function drawGuide(x){GX=null;if(!guide||!guideP||busy||rxQ.length)return;const p=guideP,ci=p.end?-1:hand.findIndex(c=>c.a===p.a);if(!p.end&&ci<0)return
  if(p.end){if(sel<0)bigArr(x,W-64,H-84)}else if(sel<0||hand[sel].a!==p.a)bigArr(x,Math.round(hand[ci].x.x),Math.round(hand[ci].y.x)-46);else if(!hovT||tKey(hovT)!==tKey(p.t)){const[a,b]=CARDS[p.a].tg==='shell'?[sx(p.t.q),GY-tall(p.t.q)+8]:p.t.i<0?[sx(p.t.q),TRY()+2]:wireP(p.t.q,p.t.i);bigArr(x,Math.round(a),Math.round(b)-(p.t.i<0?4:isO(p.t.q)?26:22))}
  if(pv||sel>=0&&hand[sel].a!==p.a)return;const nT=p.end?'':p.t.i<0?MN(p.t.q)+'的身体':MN(p.t.q)+'的'+ON(p.t.q,p.t.i),l1=p.end?'点击“结束回合”':sel<0?'选择手牌“'+CARDS[p.a].n+'”':CARDS[p.a].tg==='shell'?'加在'+MN(p.t.q)+'的外壳上':bodyOnly(p.a)?'对'+MN(p.t.q)+'使用':(CARDS[p.a].acts.some(a=>a[0]==='gen')?'放进':'用在')+nT,L=p.why.filter(Boolean),w=Math.max(170,txW('第 '+(guide.n+1)+' 步')+txW(l1)+30,...L.map(l=>txW(l)+26)),h=30+L.length*15,X=Math.round(W/2-w/2),Y=10;sheet(x,X,Y,w,h,{b:'#c8863c'});paper(1);text(x,'第 '+(guide.n+1)+' 步',X+10,Y+7,'#b8b0d0');text(x,l1,X+18+txW('第 '+(guide.n+1)+' 步'),Y+7,'#ffe08a');L.forEach((l,i)=>text(x,l,X+10,Y+24+i*15,'#fff'));paper(0)
  const sw=txW('跳过引导')+14;GX=[X+w+5,Y,sw,20];plaque(x,...GX);text(x,'跳过引导',GX[0]+7,Y+4,'#e8c8a0')}
// 第一次见到的反应
let RXR=null
function drawRx(x){RXR=null;if(!rxQ.length||busy||pv||sel>=0||over!==null)return;const r=RXS.find(r=>r.k===rxQ[0]),L=rich(r.tx,300),w=330,h=52+L.length*15,X=Math.round(W/2-w/2),Y=14;RXR=[X,Y,w,h];sheet(x,X,Y,w,h,{b:'#c8863c'});const t=(r.h||'新反应：')+r.n,tw3=txW(t)+26;ribbon(x,W/2-tw3/2,Y-8,tw3);text(x,t,W/2,Y-7,'#fff6e0',.5);paper(1);row(x,Math.round(W/2-rw(r.eq)/2),Y+14,r.eq);drawRich(x,L,X+15,Y+32);text(x,'知道了',X+w-10,Y+h-16,'#1f5c94',1);paper(0)}
// 复盘：上回合打了多少，最高能打多少；点开看出法
let over=null,RR=null
const rvS=()=>{const b=review.d<review.best.d;return[Wd('上回合 敌'),B('heart',review.d?'-'+review.d:'0'),Wd('我'),{...B('heart',review.m?'-'+review.m:'0'),bad:1},Wd(b||review.tips.length?'看提示':'看记录',b||review.tips.length?'#ff8a7a':'#a8d8ff')]}
function drawReview(x){RR=null;if(!review||busy||pv||sel>=0||rxQ.length||guide&&guideP)return;const b=review.d<review.best.d||review.tips.length,w=rw(rvS())+12;RR=[6,tiredN()?54:32,w,20];sheet(x,...RR,{b:b?'#c8863c':'#6a9a4a'});paper(1);row(x,13,RR[1]+4,rvS());paper(0)}
// 久战力竭：第 8 回合起倒数
const tiredN=()=>mode==='fight'&&st.turn>=K.TIRED-2?st.turn:0;let TR=null
function drawTired(x){TR=null;const t=tiredN();if(!t)return;const s=t<K.TIRED?'还有 '+(K.TIRED-t)+' 回合开始力竭':'力竭：本回合双方前排各失去 '+(t-K.TIRED+1)+' 生命',w=txW(s)+18;TR=[6,31,w,20];plaque(x,...TR,{f:t<K.TIRED?'#7a4a24':blink()?'#a8342c':'#8a2a28',hi:'#d8835a',sh:'#4a1c1c'});text(x,s,15,35,'#ffe6c0')}
let HR_=null,LR=null
function drawOver(x){HR_=LR=null;if(over===null)return;x.fillStyle='rgba(14,6,16,.6)';x.fillRect(0,0,W,H);let t,R
  if(over==='tip'){const b=review.d<review.best.d;t=b?'上回合伤害 '+review.d+'，可以打出 '+review.best.d:'上回合';R=review.tips.flatMap((p,i)=>[...(i?[0]:[]),p[0],[Wd('>'),...p[1].map(c=>({...c,c:'#ffe08a'}))]]);if(!R.length)R=[[Wd('没有浪费标签')]];if(b)R.push(0,[Wd('看伤害最高的出法','#a8d8ff')]);R.push([Wd('看完整结算记录','#a8d8ff')])}
  else{t='上回合伤害最高的出法';const q=review?.best.q||[];R=q.map((a,i)=>{const c=LOOK[a.a];return[Wd(i+1+'','#ffe08a'),...(c.t?[C(c.t,c.q)]:[Wd(CARDS[a.a].n)]),Wd('>'),...(un(a.t.q,a.t.i)),...(a.d?[B('heart','-'+a.d)]:[])]});R.push([Wd('结束回合，共造成伤害'),Wd(''+(review?.best.d||0),'#ffe08a')])}
  const w=Math.min(W-12,Math.max(240,...R.map(r=>r?rw(r)+30:0))),h=38+R.length*19,X=Math.round(W/2-w/2),Y=Math.round(H/2-h/2)+4;sheet(x,X,Y,w,h);const tw2=txW(t)+24;ribbon(x,W/2-tw2/2,Y-7,tw2);text(x,t,W/2,Y-6,'#fff6e0',.5);paper(1);R.forEach((r,i)=>{const y=Y+22+i*19;if(!r){x.fillStyle='#b08a62';x.fillRect(X+12,y+6,w-24,1);return}if(over==='tip'&&r.length===1&&r[0].c==='#a8d8ff'){const z=[X,y-4,w,19];if(r[0].w[1]==='伤')HR_=z;else LR=z;row(x,Math.round(X+w/2-rw(r)/2),y,r)}else row(x,X+15,y,r)});paper(0)}
// 详情：点器官或装备打开，鼠标悬停也显示
let info=null,infoP=null,infoA=0
export const typeOf=o=>K.KIND[K.CAT.find(c=>c.base===o.base)?.kind]||(o.temp?'临时器官':'装备')
function pickO(x,y){let b=null,bd=26;for(const q in UN)if(isO(q)&&!UN[q].busy&&vis(q))for(const i of[...seats(q),...cysts(q)]){const o=OV[q][i],g=org(q,i);if(!o||!g||o.sh.x<.5)continue;const d=Math.hypot(x-o.x.x,y-o.y.x-4)*(g.temp?1.18:1);if(d<bd){bd=d;b={q,i}}}return b}
const pickN=(x,y)=>{for(const q in UN)if(vis(q)&&!UN[q].busy&&Math.abs(x-sx(q))<34&&Math.abs(y-Math.max(26,head(q)-15)-6)<13)return q;return null}
// 带标签图标的文字：{fire} 画成方块加名字
const TK=new Set([...ALL,'armor','grease','thorn','film','mine','life'])
export function rich(s,w){const L=[[]];let n=0,b=0;const push=(c,z,tail)=>{if(n+z>w&&!tail&&L.at(-1).length){L.push([]);n=0}L.at(-1).push(c);n+=z};for(let i=0;i<s.length;i++){const ch=s[i];if(ch==='\n'){L.push([]);n=0;continue}if(ch==='*'){b^=1;continue}if(ch==='{'){const e=s.indexOf('}',i),k=s.slice(i+1,e);i=e;const t=k==='life'?'heart':k;push({t},15+txW(TN[t])+3);continue}{const p='，。、；：！？）”'.includes(ch);push({c:ch,b,p},txW(ch),p)}}return L}
export const richH=s=>s.length*15
const KR=/修复保护|材料牌|引燃|焚菌|滋长|碎冰|扩散|余电|寄生|放电|击破|冻结|蔓延|菌囊|穿透|释放|刻印|固有|停用|外壳|消耗|破裂|压住/g
export function drawRich(u,L,x,y,col='#fff'){for(const l of L){let X=x,lt=0;const xs=[];let str='';for(const c of l)if(c.t){lt=1;const t=tok[c.t];zone(X,y-1,14+txW(TN[c.t]),14,{t:c.t});u.drawImage(t,X,y-(t.height>13?1:0));text(u,TN[c.t],X+14,y,TC[c.t]);X+=17+txW(TN[c.t]);str+=' ';xs.push(X)}else{if(c.p&&lt)X-=3;text(u,c.c,X,y,c.b?'#ffe08a':col);xs.push(X);str+=c.c;X+=txW(c.c);lt=0}for(const m of str.matchAll(KR))zone(xs[m.index],y,txW(m[0]),13,{s:m[0]});y+=15}return y}
// 正文里的标签名换成图标加名字，读起来和战斗里一致
const NT=Object.entries({火焰:'fire',油脂:'oil',打击:'hit',余烬:'ember',爆炸:'boom',寒气:'frost',水分:'water',正电:'pos',负电:'neg',孢子:'spore',养分:'food',护甲:'armor',油甲:'grease',棘刺:'thorn',黏膜:'film',囊泡:'mine',兴奋:'exc'})
export const mark=s=>{for(const[n,t]of NT)s=s.split(n).join('{'+t+'}');return s}
// 详情里的正文：标签名换成图标加名字，连着的字并成一格
export const para=(s,w,c)=>rich(mark(s),w-4).map(l=>{const r=[];for(const e of l)if(e.t)r.push({t:e.t});else if(r.length&&r.at(-1).w!==undefined)r.at(-1).w+=e.c;else r.push(Wd(e.c,c));return r})
export function infoRows(q,i,w){if(i===-9){const m=mon(q),r=[[B('heart',m.body.life+'/'+m.maxLife)]],a=innate(q);for(const s of a){r.push(0,[Wd('固有 '+K.ADD[s].n,'#ffe08a')],...para(K.ADD[s].txt,w))}const W9=m.wall;if(W9.ice)r.push(0,...para('外壳结冰，结冰期间外壳无效',w,'#aef6ff'));if(W9.grease)r.push([C('grease'),Wd('挡打击，溅出油脂')],[Wd('遇火焰会爆炸')]);if(W9.thorn)r.push([C('thorn'),Wd('受到打击时反击')]);if(W9.film)r.push([C('film'),Wd('拦下受到的标签')]);if(!isM(q)&&fc?.foe[q]?.card&&fc.foe[q].card!=='go')r.push(0,[Wd('本回合打出 '+FC(fc.foe[q].card),'#ff8a7a')],...para(CARDS[fc.foe[q].card].txt,w));for(const b of(m.body.mines||[]).slice(0,3))r.push([C('mine'),...loadB(b.load),Wd(b.t+' 回合后破裂')]);return r}
  const o=org(q,i),r=[];if(!o)return r;if(kept(q,i))r.push([Wd('修复保护 · 第 '+keepT(o)+' 回合可投料','#1f5c94')],[Wd('仍会受到攻击和反应影响','#b8b0d0')]);if(o.off)r.push([Wd('停用中','#ff8a7a')]);if(o.pin)r.push([Wd('压住：存满时不自动释放','#8e3c10')]);if(isM(q)&&fc?.brk?.has(kk(q,i)))r.push([Wd('敌方回合将被击破','#ff8a7a')]);if(frozen(o))r.push(...para('冻结：有冰时不生成，也不释放',w,'#1f5c94'));const base=K.make(o.base,o.out||undefined,[],o.name).txt;r.push(...para(o.para?o.txt:o.temp?'临时器官。每回合 +1 孢子，存满 3 层时释放，战斗结束消失。':base.replace(/^临时器官。/,''),w));for(const s of o.add||[])r.push(0,[Wd((o.base==='holy'?'':'刻印 ')+K.ADD[s].n,'#ffe08a')],...para(K.ADD[s].txt,w))
  if(isM(q)&&o.cap&&stock(o)&&!o.off&&!frozen(o)){const s=clone(st);s.sides[0].hand.push('go');const ev=run(s,{c:'go',q,i}).ev,D=hp(ev,false),l=ev.find(e=>e.k==='send');if(l)r.push(0,[Wd('现在催动','#b8b0d0'),...loadB(l.load),Wd('>'),Wd(MN(l.to)),...(D?[B('heart','-'+D)]:[])])}return r}
function drawInfo(x){const on=!busy&&sel<0&&!drag&&!endArm&&!endHover?info:null;if(info&&(!vis(info.q)||info.i!==-9&&!isO(info.q)))info=null;if(on&&UN[on.q])infoP=on;{const t=T,z=Math.max(0,Math.min(.1,t-(drawInfo.t||0)));drawInfo.t=t;infoA=cl(infoA+(on?z:-z)/.1,0,1)}if(infoA<.06||!infoP||!UN[infoP.q])return;const{q,i}=infoP,un9=i===-9,d=un9?null:org(q,i);if(!un9&&!d)return;const o=un9?null:VO(q,i),tw0=160,R=infoRows(q,i,tw0),own=isM(q),nn=un9?MN(q):nm(d),ty=un9?(own?'魔物':'冒险者'):typeOf(d),ct=un9?[]:ALL.filter(t=>d.bag[t]),w=Math.max(150,62+txW(ty),62+txW(nn),...R.map(a=>a?rw(a)+20:0)),h=(un9?34:56)+R.reduce((a,r)=>a+(r?16:6),0)
  const X=Math.round(cl(own?sx(q)+halfW(q)+12:sx(q)-halfW(q)-12-w,6,W-w-6)),Y=Math.round(cl((o?o.y.x:GY-60)-h*.45,30,H-96-h));if(o){const a=Math.round(o.x.x),b=Math.round(o.y.x);ring(x,a,b,22,22,INK,3);ring(x,a,b,21,21,'#ffffff',1)}
  x.globalAlpha=infoA<.5?.5:1;sheet(x,X,Y,w,h);let y;if(un9){paper(1);text(x,nn,X+10,Y+9,'#fff');text(x,ty,X+w-10,Y+9,'#b8b0d0',1);paper(0);y=Y+28}else{x.fillStyle=INK;x.fillRect(X+6,Y+7,42,42);x.fillStyle='#3a2c3e';x.fillRect(X+7,Y+8,40,40);orgIcon(x,d,X+27,Y+28,40);paper(1);text(x,nn,X+54,Y+8,'#fff');text(x,ty,X+54,Y+21,'#b8b0d0');paper(0);let p=X+54;for(const t of ct.slice(0,3)){const s=d.bag[t]+(mineT(d,t)?'/'+d.cap:'');x.drawImage(mi[t],p,Y+37);num(x,s,p+11,Y+37,'#fff','#fff',1,0);p+=14+s.length*7}if(!ct.length){paper(1);text(x,'空',X+54,Y+35,'#8f8aa8');paper(0)}y=Y+54}
  paper(1);for(const r of R){if(!r){x.fillStyle='#b08a62';x.fillRect(X+8,y+1,w-16,1);y+=6;continue}row(x,X+9,y,r);y+=16}paper(0);x.globalAlpha=1}
let hovO=null,hovU=null
let ER=null,SR=null,SKR=null,BR=null,CR=null
export function crystal(u,x,y){if(!CR){CR=document.createElement('canvas');CR.width=12;CR.height=15;const q=CR.getContext('2d');poly(q,[[6,0],[12,5],[6,15],[0,5]],INK);poly(q,[[6,1],[11,5],[6,13.5],[1,5]],'#a040e8');poly(q,[[6,1],[6,13.5],[1,5]],'#e0a0ff');poly(q,[[6,1],[8,5],[6,13],[4,5]],'#c86aff')}u.drawImage(CR,x,y)}
// 界面层：别的界面（screens.js）在这里接着画
export let tipF=null;export const setTip=f=>{tipF=f};export let uiF=null;export const setUi=f=>{uiF=f};export let bookF=null;export const setBook=f=>{bookF=f}
export function frame(){
  const a=v.inner.x,b=v.fx.x,u=v.ui.x,bk=v.back.x;TZ.length=0;for(const x of[a,b,u,bk])x.clearRect(0,0,W,H)
  for(const s of[-1,1]){const x=Math.round(W/2+s*288),y=GY-128;bk.fillStyle=INK;bk.fillRect(x-7,y-1,14,7);bk.fillRect(x-4,y+5,8,16);bk.fillStyle='#8a4a34';bk.fillRect(x-6,y,12,5);bk.fillStyle='#c87a42';bk.fillRect(x-6,y,12,1);bk.fillStyle='#5a2b3e';bk.fillRect(x-3,y+5,6,14);bk.fillStyle='#88483e';bk.fillRect(x-3,y+5,2,14)}
  bfx.draw(bk);drawTable(bk)
  for(const o of bubs){const U=UN[o.q];if(!U||U.open.x<.4){o.t=9;continue}o.t+=1/60;o.v+=(.10+o.r*.03)/60;if(o.v>.62)o.t=9;const p=P(V(U.x+(o.u*(1-o.v*.3)+S(T*2+o.s)*.03)*U.hw(1)*.85,U.y+o.v*U.ht(1),0));ring(b,p[0],p[1],o.r,o.r,o.q&&U.kind0==='jelly'?'#8a5a78':'#7d65b4');if(o.r>2.4)px(b,p[0]-1,p[1]-1,'#a48fd2')}for(let i=bubs.length;i--;)if(bubs[i].t>8)bubs.splice(i,1)
  for(const q in UN){const U=UN[q];if(U.kind0==='eel'&&U.open.x>.5&&vis(q)){const m=Math.min(1,U.open.x)*U.sc.x,c=P(V(U.x+U.bx.x*.5,72*U.sc.x,0));for(let j=-50;j<=50;j++){const w=Math.round(Math.sqrt(Math.max(0,1-j*j/2500))*66*m);bk.fillStyle='rgba(18,40,84,.62)';bk.fillRect(Math.round(c[0]-w),Math.round(c[1]+j*m),w*2,1)}}}
  const fight=mode==='fight'
  if(fight){if(sel>=0&&!busy)chipsOf();fc??=busy?null:foreOf(st);if(!busy)fc0??=fc;for(const q in UN)tray(b,q);for(const q in UN)bar(b,q);wire(b)}
  if(fight)for(const ph of[0,1]){if(ph)drawRings(b);for(const q in UN)if(vis(q)&&(UN[q].open.x>.3||UN[q].open.t))for(const i of[...seats(q),...cysts(q)]){const o=OV[q][i],d=org(q,i);if(o&&d&&o.sh.x>.05)drawOrg(b,q,o,d,i,ph)}}
  if(fight){nodes(b);drawShells(b);drawBodyTags(b);drawTargets(b);drawPv(b);drawMenu(b)}
  hold.forEach((h,i)=>{if(h.x===undefined)return;const n=Math.max(1,h.n||1),A=i/n*6.28+T*5,r=n>1?8+Math.min(n,14):0;b.drawImage(h.hot&&(T*16|0)%2?cubeW[h.t]:cube[h.t],Math.round(h.x+Math.cos(A)*r-7),Math.round(h.y+S(A)*r*.6-8))})
  for(const f of fly){if(tum[f.t]){const t=tum[f.t][((f.ro|0)%16+16)%16];b.drawImage(t,Math.round(f.x-10),Math.round(f.y-10))}else if(f.t==='mana')crystal(b,Math.round(f.x-6),Math.round(f.y-7));else if(f.t==='armor')b.drawImage(ic.c_armor,Math.round(f.x-9),Math.round(f.y-10),18,19);else if(tok[f.t]){disc(b,f.x,f.y,8,INK);b.drawImage(tok[f.t],Math.round(f.x-6),Math.round(f.y-6))}}
  for(const f of bub2){const t=f.T/f.d;bubble(b,mix(f.a[0],f.b[0],t),mix(f.a[1],f.b[1],t)-S(t*PI)*50,f.load,f.t,{r:10})}
  fx.draw(b)
  for(const e of eqs)eqBox(b,e.x,e.y,e.s,Math.max(0,1-e.t*6))
  for(const f of labels)tag(b,f.x,Math.round(f.y),f.s,f.c)
  for(const f of floats){num(b,f.s,f.x,f.y,f.t<.06?'#fff':f.c1,f.t<.06?'#fff':f.c2,f.sc+(f.t<.1&&f.big?1:0),.5,f.big?'#3a0a24':INK);if(f.ic)b.drawImage(tok[f.ic],Math.round(f.x-24),Math.round(f.y-2))}
  if(fcard){const c=fcard,l=LOOK[c.a],X=Math.round(c.x),Y=Math.round(c.y);b.fillStyle=INK;b.fillRect(X-23,Y-31,46,62);b.fillStyle='#8a3038';b.fillRect(X-22,Y-30,44,60);b.fillStyle='#d0605a';b.fillRect(X-22,Y-30,44,1);b.fillStyle=INK;b.fillRect(X-19,Y-27,38,38);b.fillStyle=l.c[0];b.fillRect(X-18,Y-26,36,36);const im=ic[l.k]||ic['o_'+l.k],w=im.width>im.height*3?im.height:im.width;b.drawImage(im,im.width>w?w*2:0,0,w,im.height,Math.round(X-w*.4),Math.round(Y-8-im.height*.4),Math.round(w*.8),Math.round(im.height*.8));text(b,FC(c.a),X,Y+14,'#fff6e0',.5)}
  if(fight){const w0=txW('第 '+st.wave+' 波'),w1=txW('回合 '+st.turn);plaque(u,6,6,w0+w1+26,21);text(u,'第 '+st.wave+' 波',14,10,'#ffe08a');text(u,'回合 '+st.turn,22+w0,10,'#fff6e0');BR=[w0+w1+38,6,40,21];plaque(u,...BR);text(u,'规则',BR[0]+20,10,'#ffe08a',.5);SR=[W-46,6,40,21];plaque(u,...SR,speed>1?{f:'#a8622c',hi:'#d8924a',sh:'#6a3a1c'}:{});text(u,speed>1?'2倍速':'1倍速',W-26,10,'#fff6e0',.5)
  const dy=H-44,sh=T-piles.sh<1.1;for(let i=Math.min(3,piles.deck-1);i>=0;i--)u.drawImage(ic.cardback,18+i*2,dy-i*2);num(u,piles.deck,60,dy+16,'#fff','#ffd88a',1,0);text(u,sh?'洗回':'牌堆',60,dy,sh&&blink()?'#ffffff':'#e8c8a0');num(u,piles.disc,96,dy+16,'#fff','#c8b8a8',1,0);text(u,'弃牌',96,dy,'#c8a888')
  drawChain(u)
  hand.forEach((c,i)=>{if((hover!==i&&sel!==i||busy)&&!c.on)drawCard(u,c,i)});hand.forEach((c,i)=>{if(!((hover===i||sel===i)&&!busy||c.on))return;if(drag?.card&&sel===i&&pt[1]<H-84)dragTok(u,c);else drawCard(u,c,i)})
  {const L=hLay(),n=hand.length;HA=[];if(n>L.m&&!(busy&&foeT))for(const[k,x,d]of[[h0,HL-36,-1],[n-h0-L.m,HR()+13,1]])if(k>0){const y=H-58;HA.push([x-8,y-10,26,40,d]);plaque(u,x-4,y-4,18,28);for(let j=0;j<6;j++){u.fillStyle='#ffe08a';u.fillRect(d>0?x+2+j:x+7-j,y+j,2,12-j*2)}num(u,k,x+5,y+13,'#fff','#ffe08a',1,.5)}}
  {const w=104,h=24,x=W-w-12,y=H-h-9;ER=[x-6,y-10,w+18,h+19];const al=endArm||!busy&&T>hint&&((T*3|0)%2);brass(u,x,y,w,h,{down:Math.round(Math.max(0,endP.x)),...(busy&&foeT?{f:'#5a4a50',hi:'#786468',sh:'#3c3038',g:'#8a6a50',g2:'#b8987a'}:al?{f:'#c8762a',hi:'#f0a848',sh:'#8a4a1c'}:{f:'#a8383e',hi:'#d0605a',sh:'#6a1f30'})});text(u,busy&&foeT?skip?'跳过中':'跳过':endArm?'再点确认':'结束回合',x+w/2,y+6+Math.round(Math.max(0,endP.x)),busy&&foeT?'#e8d8c8':'#fff6e0',.5)}
  SKR=null;if(busy&&!foeT&&chain.length&&!st.over){SKR=[W-46,31,40,21];plaque(u,...SKR,{f:'#5a4a50',hi:'#8a747c',sh:'#3c3038'});text(u,skip?'跳过中':'跳过',W-26,35,'#fff6e0',.5)}
  if(gold.on){const r=GR(),b=gold.p;gold.p=Math.max(0,gold.p-.08);plaque(u,...r,{b:'#8a5ab0'});crystal(u,r[0]+8,Math.round(r[1]+4-b*2));num(u,gold.n,r[0]+26,r[1]+7-Math.round(b*2),'#fff',b?'#ffffff':'#e0b0ff',1,0);num(u,'+'+gold.add,r[0]+r[2]-8,r[1]+7,'#fff','#ffe08a',1,1)}
  drawTired(u);drawFore(u);drawFoe(u);drawUse(u);drawGuide(u);drawRx(u);drawReview(u);drawDL(u,1);drawInfo(u)}
  uiF?.(u,b)
  top.draw(u);
  if(turnT&&turnT.t>-.7){const w=txW(turnT.s)+60,y=Math.round(GY-112);ribbon(u,W/2-w/2,y,w,turnT.foe?{}:{f:'#2f5686',hi:'#4f7fb4',sh:'#1a3256'});text(u,turnT.s,W/2,y+1,'#fff6e0',.5)}
  if(fight){if(over!==null)TZ.length=0;drawOver(u)}unstick();tipF?.(u);if(cover>0){u.fillStyle='#140a18';const n=Math.round(W/2*Math.min(1,cover));u.fillRect(0,0,n,H);u.fillRect(W-n,0,n,H)}
  const sl=[];if(mode!=='none')for(const s of[-1,1]){const f=.62+.1*S(T*9+s)+.06*S(T*23+s*2);sl.push({x:W/2+s*288,y:GY-138,r:120,i:f*.5*(1-v.darken*.4),c:[1,.55,.22]})}
  const L=lights.map(l=>({...l,q:l.i*Math.pow(1-l.t/l.life,1.3)})).sort((a,b)=>b.q-a.q);for(const l of L.slice(0,4))sl.push({x:l.x,y:l.y,r:l.r,i:l.q,c:l.c})
  v.pointShadow=-1;const src=[...L.slice(0,3)]
  for(let i=0;i<NL;i++){const l=src[i];if(l){shared.lp.value[i].set(l.x-W/2,(GY-l.y)+l.z*.3,l.z);shared.lc.value[i].set(...l.c);shared.lr.value[i]=l.r;shared.li.value[i]=Math.min(1.3,l.q);if(l.pt&&l.q>.3)v.pointShadow=i}else shared.li.value[i]=0}
  v.draw(k,sl)
}
// 换场：两扇门合上，换好再打开
let cover=0;const CV={c:0};export async function swapTo(f){const run1=async(to)=>{const a=cover,t0=T;while(T-t0<.2){await wait(16);cover=mix(a,to,ease.io(Math.min(1,(T-t0)/.2)))}cover=to};busy2=1;await run1(1);await f();await wait(60);await run1(0);busy2=0}
export let busy2=0
// ---------- 输入：点牌选中，位置全亮；指到或点到位置看预测；再点（触屏）、单击（鼠标）、拖过去松手都能打出 ----------
export const at=e=>{const d=(window.devicePixelRatio||1)/k;return ROT?[e.clientY*d,(innerWidth-e.clientX)*d]:[e.clientX*d,e.clientY*d]}
let HA=[];const canHit=()=>{let k=0;if(!left())return false;fc??=foreOf(st);for(const a of new Set(st.sides[0].hand))for(const t of targets(st,a).sort((x,y)=>isM(x.q)-isM(y.q))){if(++k>24)return false;const r=run(st,{c:a,...t});if(hp(r.ev,false)>0||r.s.over==='win'||!r.s.over&&foreOf(r.s).E>fc.E)return true}return false}
const pickC=(x,y)=>{if(y<H-88||busy&&foeT)return-1;const L=hLay();for(let i=Math.min(hand.length,h0+L.m)-1;i>=h0;i--){const c=hand[i],X=busy?c.x.x:cardX(i,L);if(c.on)continue;if(Math.abs(x-X)<=32&&(y>H-83||(hover===i||sel===i)))return i}return-1}
export const inR=(r,x,y,p=0)=>r&&x>=r[0]-p&&x<=r[0]+r[2]+p&&y>=r[1]-p&&y<=r[1]+r[3]+p
export const pickU=(x,y)=>{if(y>GY+10||y<GY-185)return null;let h=null,bd=1e9;for(const q in UN){if(!vis(q))continue;const d=Math.abs(x-sx(q)),w=Math.max(26,halfW(q));if(d<w&&d/w<bd&&y>GY-tall(q)-20){bd=d/w;h=q}}return h}
const pickB=(x,y)=>{if(y<HPY()-3||y>TRY()+TH+9)return null;for(const q in UN)if(vis(q)&&Math.abs(x-sx(q))<trayW(q)/2+4)return q;return null}
function pickT(x,y){if(sel<0||!hand[sel])return null;const M=chipsOf(),g=(q,i)=>M.get(kk(q,i))?.t||null,body=q=>g(q,-1),mt=isMat(),bo=bodyOnly(hand[sel].a),tb=pickB(x,y);if(tb)return body(tb);let b=null,bd=1e9
  // 最近的一件不可选时就是没选中，不跳到旁边那件。收起的单位图标只有十几个像素：触屏先点开再选
  if(!bo)for(const q in UN)if(vis(q)&&(isM(q)||mt)&&(isO(q)||ptr!=='touch'||drag&&isM(q)))for(const i of[...seats(q),...cysts(q)]){const t=g(q,i);if(!t&&!barred(st,q,i))continue;const[a,d]=wireP(q,i),o=VO(q,i).sh.x>.5,z=Math.hypot(x-a,(y-d-(o?4:UN[q].mid>1?-8:-4))*(o?1:.8));if(z<(o?28:22)&&z<bd){bd=z;b=t||0}}
  if(b||b===0)return b||null;const u=pickU(x,y);return u&&(bo||isO(u))&&!(isO(u)&&!bo&&pickO(x,y))?body(u):null}
// 鼠标离开位置以后预测再留一会儿，方便移到预测条上看名词
let stickT=0;export const unstick=()=>{if(ptr!=='touch'&&!drag&&hovT&&T-stickT>.7&&!(pv&&inR(PR,pt[0],pt[1],4))&&!menu&&!pickT(...pt))setT(null)}
const setT=t=>{if(t)noT=null;if(tKey(t)!==tKey(hovT))tagP=null;hovT=t;if(!t){menu=null;tagP=null}}
// 打出：转移牌遇到几种标签时先弹小选单
const fire=(i,t)=>{if(tagL(hand[i],t).length>1&&!menu){sel=i;setT(t);menu=arm=t;tagP=tagD(hand[i],t);return}play(i,t)}
export const input={
  move(x,y,type){pt=[x,y];ptr=type;if(press?.dl){if(Math.abs(y-press.y)>5)press.mv=1;if(press.mv)DL.y=Math.max(0,press.y0+Math.round((press.y-y)/16));stickT=T;return}if(ptr!=='touch'&&!press&&!busy&&!menu&&inR(PR,x,y)){stickT=T;hover=-1;hovO=hovU=noT=null;cv.style.cursor='pointer';return}if(press?.scr){const n=Math.round((press.x-x)/hLay().cs);h0=press.h0+n;hLay();return}
    if(press?.c&&!drag&&!busy&&Math.hypot(x-press.x,y-press.y)>9){if(hand.length>hLay().m&&Math.abs(x-press.x)>Math.abs(y-press.y)*1.4){press.scr=1;press.h0=h0;sel=-1;hover=-1;return}const i=hand.indexOf(press.c);if(i>=0){drag={card:1};sel=i;arm=menu=tagP=null}}
    if(drag?.card){setT(pickT(x,y-10));noT=hovT?null:barAt(x,y-10);hover=-1;return}if(menu){const r=MR.find(r=>inR(r,x,y));if(r&&ptr!=='touch')tagP=r[4];cv.style.cursor=r?'pointer':'default';return}if(ptr==='touch')return
    hover=pickC(x,y);hovO=hover<0&&sel<0&&!press?pickO(x,y):null;hovU=hover<0?pickU(x,y):null;endHover=!busy&&inR(ER,x,y);{const t=hover<0?pickT(x,y):null;if(t||hover>=0||endHover||!hovT)setT(t),stickT=T;else if(pv&&inR(PR,x,y,4))stickT=T;else if(T-stickT>.7)setT(null);noT=hovT||t||hover>=0?null:barAt(x,y)}cv.style.cursor=hover>=0||inR(ER,x,y)||hovT||inR(BR,x,y)||inR(SR,x,y)||hovU?'pointer':'default'},
  down(x,y,type){pt=[x,y];ptr=type;press=null;if(ptr==='touch')hovO=noT=null;if(over!==null){const b=over==='tip'&&inR(HR_,x,y),l=over==='tip'&&inR(LR,x,y);over=b?'best':null;if(l)openLog(st.turn-1);return}if(!busy&&inR(GX,x,y,8)){endGuide();return}if(!busy&&inR(RXR,x,y,4)){rxQ.shift();return}if(busy&&SKR&&inR([SKR[0]-8,29,SKR[2]+16,36],x,y)){skip=true;return}if(inR(SR,x,y,12)){speed=speed>1?1:2;return}if(inR(BR,x,y,12)){bookF?.();return}{const a=HA.find(r=>inR(r,x,y,4));if(a){h0+=a[4]*3;hLay();return}}
    if(busy){info=null;if(inR(ER,x,y)){skip=true;if(!foeT)wantEnd=true;return}const i=pickC(x,y);if(i>=0){skip=true;want=hand[i];press={x,y,c:want,unit:null}}else quick();return}
    if(menu){const r=MR.find(r=>inR(r,x,y,3));if(r){if(ptr!=='touch'||tagP===r[4])play(sel,{...menu,tag:r[4]});else{tagP=r[4]}return}if(tKey(pickT(x,y))===tKey(menu)){play(sel,menu);return}menu=arm=tagP=hovT=null;return}
    if(inR(RR,x,y,6)){over='tip';return}if(inR(PR,x,y)){press={x,y,dl:1,y0:DL.y};return}
    if(inR(ER,x,y)){askEnd();return}endArm=false;const c=pickC(x,y);press={x,y,c:hand[c]||null,unit:c<0?pickU(x,y):null}},
  up(x,y){pt=[x,y];const p=press,d=drag;press=drag=null;if(p?.dl){if(!p.mv&&!busy)dlTap();return}if(!p||busy||p.scr)return
    if(d?.card){const t=pickT(x,y-10);if(t&&sel>=0){fire(sel,t);return}setT(null);noT=barAt(x,y-10);if(!noT)sel=-1;return}
    if(p.c){const i=hand.indexOf(p.c);info=null;noT=null;sel=sel===i?-1:i;arm=null;setT(null);if(ptr==='touch')hover=-1;return}
    const t=pickT(x,y);if(t){if(ptr!=='touch'||tKey(arm)===tKey(t))fire(sel,t);else{setT(t);arm=t;if(tagL(hand[sel],t).length>1){menu=t;tagP=tagD(hand[sel],t)}}return}
    {const z=sel>=0?barAt(x,y):null,u=p.unit;if(z){noT=z;arm=null;setT(null);return}if(sel>=0&&u&&!isO(u)&&(isM(u)||isMat())){arm=null;setT(null);openU(u,1);return}}
    const nq=sel<0?pickN(x,y)||IR.find(r=>inR(r,x,y,8))?.[4]:null;if(nq){info=info?.q===nq&&info.i===-9?null:{q:nq,i:-9};return}
    const oi=sel<0?pickO(x,y):null,was=info;info=null;if(oi&&ptr!=='touch')return;if(oi){if(!was||was.q!==oi.q||was.i!==oi.i)info=oi;else hovO=null;return}if(was&&ptr==='touch')return
    if(p.unit){const q=p.unit;if(sel>=0&&!isM(q)){sel=-1;arm=null;setT(null)}else if(!(sel>=0&&isO(q))){arm=null;setT(null);openU(q,!isO(q))}}else{sel=-1;arm=null;setT(null)}},
  // 滚轮：看预测时不用把鼠标移开，第一下拉开，接着往下滚
  wheel(d){if(busy||over!==null||!PR||!pv&&!inR(PR,...pt))return;if(!dlOpen()){if(d>0){if(pv)DL.pv=true;else DL.on=true;DL.y=0;DL.w=0}return}DL.w+=d;const n=Math.trunc(DL.w/16);DL.w-=n*16;if(d<0&&DL.y===0&&pv){DL.pv=false;return}DL.y=Math.max(0,DL.y+n)},
  cancel(){press=drag=null}}
const tick=dt=>{real(dt);if(stop>0){stop-=dt*(speed>1?2:1);return}blast=Math.max(0,blast-dt*7);let s=dt*(busy&&mode==='fight'?skip?9:Math.min(12,rate*speed*boost):1);if(slow>0){slow-=dt;if(!skip)s*=.22}while(s>1e-4){const d=Math.min(s,1/60);upd(d);s-=d}}
export const loop=()=>{let l=performance.now();const f=n=>{const d=Math.min(.05,(n-l)/1000);l=n;tick(d);frame();requestAnimationFrame(f)};requestAnimationFrame(f)}
export const clearB=()=>{rxQ.length=0;guide=guideP=null;gJob++;hand=[];pv=null;pvKey='';chS=usS=null;menu=tagP=want=noT=null;sel=hover=-1;hovT=arm=info=hovO=hovU=null;last=chain=[];logs.length=0;DL.y=0;review=null;over=null;bjob++;fc=fc0=null;turnT=null}
export const dbg={v,UN,OV,BIN,hand:()=>hand,play,endTurn,run,targets,rowM,left,busy:()=>busy,step:async ms=>{for(let t=0;t<ms;t+=1000/60){tick(1/60);for(let i=0;i<10;i++)await 0}},frame,openU,mism,
  ui:o=>{if('sel'in o)sel=o.sel;if('hovT'in o)hovT=o.hovT;if('arm'in o)arm=o.arm;if('tag'in o)tagP=o.tag;if('menu'in o)menu=o.menu;if('end'in o)endArm=o.end;if('pt'in o)pt=o.pt;if('pvAll'in o)DL.pv=o.pvAll},tpos:t=>t.i<0?[sx(t.q),TRY()+10]:wireP(t.q,t.i),cardAt:i=>[hand[i].x.x,hand[i].y.x],unitAt:q=>P(V(UN[q].x,24,0)),er:()=>ER,pv:()=>pv,sel:()=>sel,info:()=>info,setInfo:o=>{info=o},over:o=>{over=o},review:()=>review,bestP:()=>bestP,chain:()=>chain,logs:()=>logs,dl:()=>DL,isOver:()=>over,isO,fx,T:()=>T,setSt:s=>{st=s;stage(s,'fight',1);fc=fc0=null;pvKey='';chS=usS=null;drawn(s.sides[0].hand);setPiles();syncAll()},load,piles,menu:()=>menu,tagP:()=>tagP,MR:()=>MR,h0:()=>h0,setH:n=>{h0=n;hLay()},usOf,cells:ev=>cells(ev),eps:ev=>episodes(ev).map(epRow),skip:()=>{skip=true},noT:()=>noT,noWhy,skr:()=>SKR,foe:()=>({base:fc0,now:fc,IR}),pickT,hovT:()=>hovT,face:()=>({topB,PR}),uns:()=>fx}
export const setMode=m=>{mode=m}
// ---------- 悬停、长按时指着什么 ----------
export const isDrag=()=>!!drag?.card,foreFoe=q=>fc?.foe[q],foreRel=(q,i)=>!!fc?.rel.has(kk(q,i)),isM_=isM
export function cardArt(u,a,X,Y){const l=LOOK[a],im=ic[l.k]||ic['o_'+l.k],iw=im.width>im.height*3?im.height:im.width;u.fillStyle=l.c[0];u.fillRect(X-19,Y-19,38,38);u.drawImage(im,im.width>iw?iw*2:0,0,iw,im.height,X-17,Y-17,34,34)}
// 收起的单位脚边的徽章
const pickBd=(x,y,p)=>{if(p)p=14;for(const q in UN)if(vis(q)&&!UN[q].busy)for(const i of seats(q)){const o=OV[q][i];if(!o||o.sh.x>.25||!org(q,i))continue;const m=UN[q].mid>1?4:0,dx=Math.abs(x-o.x.x);if(dx<=8+m+p&&y>=o.y.x-18-m*2-p&&y<=o.y.x+7+p&&dx<(pickBd.b??99)){pickBd.b=dx;pickBd.r=[q,i]}}const r=pickBd.r;pickBd.b=pickBd.r=undefined;return r||null}
export function probe(x,y,touch,cardOnly){const p=touch?4:0,c=busy?-1:pickC(x,y);if(c>=0&&y>H-86)return touch||sel!==c?['card',hand[c].a]:null;if(cardOnly||over!==null)return null
  for(const q in UN){if(!vis(q))continue;const B2=BIN[q],ty=TRY();if(B2?.length&&y>=ty-2&&y<ty+TH+2){const L=binL(q);for(let i=B2.length;i--;){const a=binX(q,i,B2.length,L);if(x>=a-p&&x<a+15+p)return['tag',B2[i].t,mon(q).body[B2[i].t],'身体内']}}{const[a,b]=excP(q);if(excW(q)&&Math.abs(x-a)<excW(q)/2+p&&Math.abs(y-b)<12+p)return['tag','exc',excN(q),'身体内']}if(y>=ty-2&&y<ty+TH+2&&mineN(q)&&Math.abs(x-mineX(q))<11)return['tag','mine',mineN(q),'身体内']
    for(const t of shells(q)){const[a,b]=shP(q,t);if(Math.abs(x-a)<10+p&&Math.abs(y-b)<9+p)return['tag',t,mon(q).wall[t],'外壳上']}}
  if(y>H-50&&x>14&&x<56)return['pile'];if(y>H-50&&x>=92&&x<128)return['disc'];if(busy)return null
  const f=IR.find(r=>inR(r,x,y,p));if(f)return['foe',f[4]];if(sel>=0&&!touch)return null
  const o=pickO(x,y);if(o&&(touch||Math.hypot(x-VO(o.q,o.i).x.x,y-VO(o.q,o.i).y.x-4)<24))return['org',o.q,o.i];const b=pickBd(x,y,p);if(b)return['org',...b];const n=pickN(x,y);if(n)return['unit',n];const u=pickU(x,y);return u&&(touch||!isO(u))?['unit',u]:null}
export{pickN,pickBd,FC,TZ as TZ_}
