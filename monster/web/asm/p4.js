// 压住：两条绷带绑在器官上
const wrapI=(x,X,Y,r)=>{const b=(x0,y0,x1,y1)=>{for(const[w,c]of[[5,INK],[3,'#e8d6b0'],[1,'#c4a67c']])for(let i=0;i<w;i++){const o=i-(w>>1);line(x,x0,y0+o,x1,y1+o,c)}},a=r-2,h=Math.round(r*.55);b(X-a,Y-h,X+a,Y+h);b(X-a,Y+h,X+a,Y-h);x.fillStyle=INK;x.fillRect(X-5,Y-4,10,8);x.fillStyle='#8a90a8';x.fillRect(X-4,Y-3,8,6);x.fillStyle='#dbe4f2';x.fillRect(X-4,Y-3,8,2);x.fillStyle=INK;x.fillRect(X-2,Y-1,4,2)}
// ---------- 每帧 ----------
const CN=()=>mode==='fight'?W/2:-999
function upd(d0){const dt=d0
  T+=dt
  for(let i=waits.length;i--;)if(waits[i][0]<=T)waits.splice(i,1)[0][1]()
  for(const q of[...tweens]){q.t+=dt;const t=Math.min(1,q.t/q.d);q.o[q.key]=q.a+(q.b-q.a)*q.e(t);if(t>=1){tweens.splice(tweens.indexOf(q),1);q.r()}}
  for(const q in UN){const U=UN[q];if(U.kick){U.x+=U.kick*dt*3;U.kick*=Math.exp(-dt*9);if(Math.abs(U.kick)<4)U.kick=0}else if(!U.busy&&U.home!==undefined)U.x+=(U.home-U.x)*Math.min(1,dt*9)
    U.z=isO(q)?U.kind0==='treant'?-44:0:U.busy?0:-16
    if(U.blow){const o=U.o;if(o?.length)for(let j=0;j<o.length;j+=3){const g=(j/3/25|0)/13;o[j]-=2.2*g*(S(j)+1.4);o[j+1]-=3.4*g;o[j+2]+=4.5*g}U.blow=0}
    U.update(dt);U.flash.value=U.fl>0?U.flA||.6:0;if(U.fl>0){U.fl-=dt;if(U.fl<=0)U.flA=0}
    {const F=busy?foc:pv?.f;U.dim.value+=((mode==='fight'&&F&&!F.has(q)?.45:0)-U.dim.value)*Math.min(1,dt*12)}
    OV[q].forEach((o,i)=>{if(!org(q,i)&&!seats(q).includes(i))return;const w=orgW(q,i),[nx,ny]=nodeXY(q,i);o.sh.step(dt);if(o.dl>0){o.dl-=dt;o.sh.x=0;o.sh.v=0}const s=cl(o.sh.x,0,1);o.x.t=mix(nx,w[0],s);o.y.t=mix(ny,w[1],s);if(!o.init){o.x.x=o.x.t;o.y.x=o.y.t;o.init=1}o.x.step(dt);o.y.step(dt);o.sq.step(dt);o.pop=Math.max(0,o.pop-dt*5);o.fl=Math.max(0,(o.fl||0)-dt)})
    const L=BIN[q]?.length?binL(q):null,Bn=BIN[q],n=Bn.length;if(L)Bn.forEach((b,i)=>{const x=binX(q,i,n,L)-sx(q);if(b.x===null)b.x=x;b.x+=(x-b.x)*Math.min(1,dt*14);b.f=Math.max(0,(b.f||0)-dt);if(b.y<0||b.vy<0){b.vy+=640*dt;b.y+=b.vy*dt;if(b.y>=0){b.y=0;b.vy=b.vy>70?-b.vy*.34:0}}})}
  for(const f of[...fly]){f.T+=dt;const t=Math.min(1,f.T/f.d);f.x=mix(f.a[0],f.b[0],t);f.y=mix(f.a[1],f.b[1],t)-S(t*PI)*f.h;f.ro+=f.rv*dt;if(f.trail&&(f.sp+=dt)>.035){f.sp=0;const c=RC(f.t);fx.add({life:.26,x:f.x+rnd(-3,3),y:f.y+rnd(-3,3),s:rnd(1.5,3.5),dr(X,q,z){const r=z.s*(1-q);disc(X,z.x,z.y,r,c[Math.min(c.length-1,1+(q*3|0))])}})}if(t>=1){fly.splice(fly.indexOf(f),1);f.r()}}
  for(const f of[...bub2]){f.T+=dt;if(f.T>=f.d){bub2.splice(bub2.indexOf(f),1);f.r()}}
  for(const f of[...floats]){f.t+=dt;f.y+=f.vy*dt;f.vy*=Math.exp(-dt*4);if(f.t>f.life)floats.splice(floats.indexOf(f),1)}
  for(const f of[...labels]){f.t+=dt;f.y-=14*dt;if(f.t>.9)labels.splice(labels.indexOf(f),1)}
  for(const f of[...eqs]){f.t+=dt;if(f.t>f.life)eqs.splice(eqs.indexOf(f),1)}
  if(turnT&&(turnT.t+=dt)>(turnT.big?1:.55))turnT=null
  for(const q in UN){hpS[q]=Math.max(0,(hpS[q]||0)-dt*1.6);if(!hpS[q])ghost[q]+=(mon(q).body.life-ghost[q])*Math.min(1,dt*6);UN[q].hurt=Math.max(0,UN[q].hurt-dt)}
  fx.update(dt);bfx.update(dt);chainA+=((chain.length?1:0)-chainA)*Math.min(1,dt*12)
  v.darken+=(Math.max(darkT,pv?.25:0)-v.darken)*Math.min(1,dt*9)
  if(mode!=='none')for(const s of[-1,1]){const x=W/2+s*288,y=GY-132;if(rnd()<dt*26)puff(bfx,x+rnd(-4,4),y+rnd(-1,2),{vx:rnd(-5,5),vy:-rnd(18,44),r:rnd(2,4.4),life:rnd(.3,.6),drag:.6,c:['#fff0b0','#f0b048','#d0603a','#8a3038','#4a2034']});if(rnd()<dt*2.2)spark(bfx,x+rnd(-3,3),y-8,{vx:rnd(-12,12),vy:-rnd(20,50),g:-14,life:rnd(.8,1.8),len:0})}
  if(rnd()<dt*5)bfx.add({life:rnd(3,6),x:rnd(W),y:rnd(60,GY),s:rnd(6),up(d){this.x+=(4+S(T+this.s)*6)*d;this.y-=3*d},dr(X,t,q){if(t>.1&&t<.9&&S(T*3+q.s)>-.4)px(X,q.x,q.y,t>.3&&t<.7?'#b8e8d0':'#6aa898')}})
  for(const q in UN){const U=UN[q];if(!vis(q))continue;ambient(q,U,dt)}
}
// 各魔物自己的小动静
const bubs=[];const ambient=(q,U,dt)=>{const c=()=>sx(q)+rnd(-1,1)*halfW(q)*.8,ht=tall(q),k=U.kind0
  if(k==='eel'&&rnd()<dt*1.6){const e=P(U.root.localToWorld(U.curve(rnd(.3,1))));bolt(fx,[e[0]-8,e[1]+rnd(-6,6)],[e[0]+rnd(6,14),e[1]+rnd(-10,8)],{w:1,life:.1})}
  else if(k==='thunderbird'&&rnd()<dt*1.1){const x=c(),y=GY-rnd(ht*.3,ht);bolt(fx,[x,y],[x+rnd(-12,12),y+rnd(6,16)],{w:1,life:.09})}
  else if(k==='furnace'&&rnd()<dt*5){const s=rnd()<.5?-1:1;puff(bfx,sx(q)+s*halfW(q)*(isO(q)?.33:.45),GY-ht-2,{vx:rnd(-6,6),vy:-rnd(14,34),r:rnd(1.5,3.6),life:rnd(.5,1),c:['#c8b8b8','#98848c','#68545f','#3c2f3a']})}
  else if((k==='yeti'||k==='icemage')&&rnd()<dt*2.4)bfx.add({life:1.6,x:c(),y:GY-rnd(ht*.4,ht),up(d){this.y+=14*d;this.x+=S(T*3+this.y*.1)*6*d},dr(X,t,z){px(X,z.x,z.y,t<.7?'#eafcff':'#8ab8cc')}})
  else if((k==='myconid'||k==='treant')&&rnd()<dt*1.6)bfx.add({life:2,x:c(),y:GY-rnd(ht*.5,ht),up(d){this.y-=9*d;this.x+=S(T*2+this.y*.1)*8*d},dr(X,t,z){px(X,z.x,z.y,k==='treant'?'#a8e070':'#e0b8e0')}})
  else if(k==='skeleton'&&rnd()<dt*1.6)puff(bfx,c(),GY-rnd(0,ht*.5),{vy:-rnd(6,16),r:rnd(1.5,3),life:rnd(.5,.9),c:['#8fd0b8','#4f8a80','#2a4a50']})
  if(k==='slime'||k==='jelly'){if(U.open.x>.5&&rnd()<dt*2)bubs.push({q,u:rnd(-.7,.7),v:.1,r:rnd(1.2,3.6),s:rnd(9),t:0})}}
const nodeXY=(q,i)=>{const L=seats(q),C2=cysts(q),tp=C2.includes(i),n=L.length,j=L.indexOf(i);if(UN[q].mid>1){if(tp)return[sx(q)+Math.min(3,n)*12+13,GY+2];const two=n>3,h=two?Math.ceil(n/2):n,r=two&&j>=h?1:0,m=r?n-h:h;return[sx(q)+((r?j-h:j)-(m-1)/2)*25,GY+2-(two?(1-r)*29:0)]}if(tp)return[sx(q)+(n<4?n*8+9:33),GY+3];if(n>3){const h=Math.ceil(n/2),r=j<h?0:1,m=r?n-h:h;return[sx(q)+((r?j-h:j)-(m-1)/2)*16,GY+3-(1-r)*19]}return[sx(q)+(j-(n-1)/2)*16-(C2.length?6:0),GY+3]}
export let onReal=null;export const setReal=f=>{onReal=f}
function real(dt){ // 不受顿帧影响
  for(const r of yields.splice(0))r()
  look();top.update(dt);shakeP*=Math.exp(-dt*9);if(shakeP<.4)shakeP=0;v.shake=[S(T*97+shakeP*9)*shakeP*shakeD[0],S(T*131+2)*shakeP*shakeD[1]]
  for(const l of[...lights]){l.t+=dt;if(l.t>l.life)lights.splice(lights.indexOf(l),1)}
  onReal?.(dt);if(mode!=='fight')return
  // 拿着牌停在收起的魔物上，自动展开
  {const u=drag?.card&&!busy?pickU(pt[0],pt[1]-10):null;if(u&&(isM(u)||isMat())&&!isO(u)){if(dwellU===u){dwell+=dt;if(dwell>.28){openU(u,1);dwell=0}}else{dwellU=u;dwell=0}}else dwellU=null}
  if(!busy){usStep();if(hint>T&&noPlay())hint=T}const HY=hLay();
  hand.forEach((c,i)=>{if(c.d>0){c.d-=dt;return}const up=(sel===i||hover===i)&&!busy;if(!c.on){const dr=drag?.card&&sel===i;if(!(busy&&foeT))c.x.t=dr?pt[0]:cardX(i,HY);c.y.t=dr?Math.min(H-43,pt[1]+34):busy&&foeT||!hVis(i,HY)?H+60:H-42-(sel===i?6:up?4:0)}c.x.step(dt);c.y.step(dt);if(up&&c.gl<0)c.gl=0;if(!up)c.gl=-1;else c.gl+=dt});endP.t=endHover||endArm?2:0;endP.step(dt)}
// ---------- 画 ----------
export const blink=()=>(T*4|0)%2
export const txW=(()=>{const m=new Map();return s=>{if(!m.has(s)){if(m.size>3000)m.clear();m.set(s,textW(s))}return m.get(s)}})()
function drawTable(x){if(!table){table=document.createElement('canvas');table.width=W;table.height=H-TY()+2;const q=table.getContext('2d'),w=ic.wood;for(let a=-(w.width-W/2%w.width|0);a<W;a+=w.width)for(let b=-46;b<table.height;b+=w.height)q.drawImage(w,a,b);q.fillStyle=INK;q.fillRect(0,0,W,1);q.fillStyle='#c08058';q.fillRect(0,1,W,1);q.fillStyle='#9a5c44';q.fillRect(0,2,W,2);q.fillStyle='#3a1c1e';q.fillRect(0,4,W,1)}x.drawImage(table,0,TY())}
// 器官格：能自己释放的标签占存量格，其余的方块挂在圈的左上、右上
function rack(q,i){const o=org(q,i),a=pv&&mon(q,pv.s)?org(q,i,pv.s):null,own=[],ex=[];if(!o)return{own,ex};for(const t of ALL){const n=o.bag[t]||0,m=a?a.bag[t]||0:n;if(!n&&!m)continue;(mineT(o,t)?own:ex).push([t,n,m])}return{own,ex}}
const grayC={};const grayI=k=>{if(grayC[k])return grayC[k];const im=ic['o_'+k],c=document.createElement('canvas');c.width=im.width;c.height=im.height;const q=c.getContext('2d');q.drawImage(im,0,0);const D=q.getImageData(0,0,c.width,c.height),d=D.data;for(let i=0;i<d.length;i+=4){const g=(d[i]*.3+d[i+1]*.5+d[i+2]*.2)*.62+18;d[i]=g*1.02;d[i+1]=g*.98;d[i+2]=g*1.06}q.putImageData(D,0,0);return grayC[k]=c}
// 一个器官图标：f 是弹性帧
export function orgIcon(x,o,X,Y,z,f=2,off=0,white=0){const n=ICON(o),im=off?grayI(n):ic['o_'+n+(white?'_w':'')],w=im.width/5;x.drawImage(im,f*w,0,w,w,Math.round(X-z/2),Math.round(Y-z/2),z,z)}
const LT={};const lite=c=>LT[c]||(LT[c]='#'+[1,3,5].map(i=>Math.min(255,Math.round(parseInt(c.slice(i,i+2),16)*.55+255*.45)).toString(16).padStart(2,'0')).join(''));
const crackL=(x,X,Y,r,col)=>{const z=r/17,p=(a,b)=>[Math.round(X+a*z),Math.round(Y+b*z)];for(const[a,b]of[[-1,0],[1,0],[0,-1],[0,1],[0,0]]){const c=a||b?INK:col,l=(m,n)=>{const[m0,m1]=p(...m),[n0,n1]=p(...n);line(x,m0+a,m1+b,n0+a,n1+b,c)};l([-3,-14],[3,-5]);l([3,-5],[-4,3]);l([-4,3],[2,13]);l([3,-5],[11,-8]);l([-4,3],[-12,5])}}
export function sealI(x,X,Y,a){x.drawImage(ic['s_'+a]||ic.s_absorb,0,0,ic.s_absorb.width,ic.s_absorb.height,Math.round(X-8),Math.round(Y-8),16,16)}
// opt：培育室里用，不画存量
export function drawOrg(x,q,o,d,i,ph,opt={}){const s=cl(o.sh.x,0,1.15),X=Math.round(o.x.x),Y=Math.round(o.y.x),tmp=d?.temp,R0=Math.round((tmp?10:17)*s),K0=kk(q,i);if(R0<2)return
  if(!d){if(ph)return;disc(x,X,Y,R0+2,INK);disc(x,X,Y,R0+1,opt.hot?blink()?'#fff3b0':'#e8b84a':'#5c4a54');disc(x,X,Y,R0,'#1e1620');for(let a=0;a<12;a+=2)line(x,X+Math.cos(a/12*6.28)*(R0-4),Y+S(a/12*6.28)*(R0-4),X+Math.cos((a+.8)/12*6.28)*(R0-4),Y+S((a+.8)/12*6.28)*(R0-4),'#5c4a54');if(s>.8){x.fillStyle=opt.hot?'#ffe08a':'#8a7480';x.fillRect(X-4,Y-1,9,3);x.fillRect(X-1,Y-4,3,9)}return}
  const cc=OC(d),fz=frozen(d),pin=!opt.tend&&d.pin,off=!opt.tend&&(d.off>0||o.brk),hot=opt.hot||o.glow>0||pv?.hot.has(K0),will=!opt.tend&&!busy&&(pv?pv.fo:fc)?.rel.has(K0),pb=pv?pv.brk?.has(K0)||pv.fo?.brk?.has(K0):!opt.tend&&!busy&&fc?.brk?.has(K0)
  if(!ph){const rc=hot&&blink()?'#fff3b0':off?'#7c3a3e':fz?'#aee4f8':cc;disc(x,X,Y,R0+4,INK);disc(x,X,Y,R0+3,rc);if(!tmp)for(let a=-2.75;a<-.5;a+=.045)px(x,X+Math.cos(a)*(R0+2.6),Y+S(a)*(R0+2.6),off?'#a85a58':lite(rc));disc(x,X,Y,R0+1,INK);disc(x,X,Y,R0,fz?'#244058':'#2a2030');disc(x,X,Y+2,R0-2,fz?'#31587a':'#3a2c3e')
    if(s>.55){const f=cl(Math.round(2+o.sq.x*2.2),0,4),hop=Math.round(S(o.pop*PI)*3),z=tmp?20:38;orgIcon(x,d,X,Y-hop-(tmp?0:2),z,f,off);if(o.pop>.75||o.fl>0)orgIcon(x,d,X,Y-hop-(tmp?0:2),z,f,0,1)
      if(fz){x.fillStyle='rgba(174,228,248,.35)';for(let j=-R0+2;j<R0-1;j++){const w=Math.floor(Math.sqrt(Math.max(0,(R0-1)**2-j*j)));x.fillRect(X-w,Y+j,w*2,1)}x.fillStyle='#eafcff';for(const[a,b]of[[-9,-8],[-8,-9],[-7,-10],[-10,-6],[6,7],[7,6],[8,5],[3,10]])if(Math.hypot(a,b)<R0)x.fillRect(X+a,Y+b,2,2)}
      if(pin)wrapI(x,X,Y-1,R0);if(off||pb&&blink())crackL(x,X,Y,R0,off?'#f4e8dc':'#ff6a5a')}return}
  if(s<.8)return
  const{own,ex}=opt.tend?{own:[],ex:[]}:rack(q,i)
  if(tmp){const n=own.reduce((a,c)=>a+c[1],0)||0;num(x,n+'/'+d.cap,X,Y+5,'#fff','#e0b8e0',1,.5)}
  if(off&&!tmp&&!opt.tend){const a=X-R0+1,b=Y-R0+3;disc(x,a,b,7,INK);disc(x,a,b,6,'#b03a34');for(const e of[0,1]){line(x,a-3+e,b-3,a+2+e,b+2,'#fff0e0');line(x,a+2+e,b-3,a-3+e,b+2,'#fff0e0')}}
  // 器官里不属于它自己的标签：圈的上方排一行；正负电画成一格正、一格负，配齐就亮
  const sT=selT(),op=sT==='pos'?'neg':sT==='neg'?'pos':0,chg=!tmp&&(ex.some(e=>e[0]==='pos'||e[0]==='neg')||op&&d.bag[op]>0),RW=chg?ex.filter(e=>e[0]!=='pos'&&e[0]!=='neg'):ex,ww=(tmp?9:0)*RW.length+(tmp?0:RW.reduce((z,[,n,m])=>z+15+(Math.max(n,m)>1?6:0),0))+(chg?29:0);let ax=Math.round(X-ww/2);const by=Y-R0-(tmp?13:21);
  if(chg){const v2=t=>{const n=d.bag[t]||0,e=ex.find(z=>z[0]===t);return e?[n,e[2]]:[n,n]},P2=v2('pos'),N2=v2('neg'),both=Math.max(...P2)&&Math.max(...N2);x.fillStyle=INK;x.fillRect(ax-1,by,29,18);x.fillStyle=both?blink()?'#ffffff':'#aef6ff':'#8a7a90';x.fillRect(ax,by+1,27,16);[['pos',P2],['neg',N2]].forEach(([t,[n,m]],j)=>{const a=ax+1+j*13,on=n||m&&blink(),want=!n&&!m&&sT===t&&blink();x.fillStyle=on?CC[t][0]:want?'#6a5a70':'#241a2a';x.fillRect(a,by+2,12,14);if(on){x.fillStyle=CC[t][3];x.fillRect(a,by+2,12,2)}x.fillStyle=on?t==='pos'?'#3a2410':'#ffffff':want?'#ffffff':CC[t][2];x.fillRect(a+3,by+8,6,2);if(t==='pos')x.fillRect(a+5,by+6,2,6);if(Math.max(n,m)>1)num(x,Math.max(n,m),a+11,by+10,'#fff','#fff',1,.5)});ax+=30}
  RW.forEach(([t,n,m])=>{const a=ax,b=by,N=Math.max(n,m),g=n!==m&&blink();if(tmp){x.drawImage(mi[t],a,b);ax+=9;return}ax+=15+(N>1?6:0);if(mate(t)&&blink()){x.fillStyle='#ffe08a';x.fillRect(a-1,b,16,19)}if(g&&n<m||!N)x.globalAlpha=.55;x.drawImage(g&&n>m?cubeW[t]:cube[t],a,b+1);x.globalAlpha=1;if(!n)num(x,'+'+m,a+14,b+9,'#fff','#ffe08a',1,.5);else if(N>1)num(x,g?m:n,a+14,b+9,'#fff','#fff',1,.5)})
  if(tmp)return
  if(d.add?.length&&d.base!=='holy')sealI(x,X+R0-2,Y+R0-7,d.add[0])
  if(!opt.tend&&kept(q,i))guardI(x,X-R0-2,Y+3,keepT(d))
  let y=Y+R0-5;if(d.cap&&!opt.tend){const L=own.flatMap(([t,n,m])=>Array.from({length:Math.max(n,m)},(_,j)=>[t,j<Math.min(n,m)?0:n<m?1:-1])),C2=d.cap;if(C2>5||L.length>Math.max(5,C2)){ // 存得多：一块加数字
      const t=L[0]?.[0]||d.own?.[0]||'fire',sN=own.reduce((a,c)=>a+c[1],0),sM=own.reduce((a,c)=>a+c[2],0),w=46,x0=X-23;x.fillStyle=INK;x.fillRect(x0-2,y-2,w+4,14);x.fillStyle=hot||own.some(e=>mate(e[0]))&&blink()?'#ffe08a':'#a8694e';x.fillRect(x0-1,y-1,w+2,12);x.fillStyle='#24130f';x.fillRect(x0,y,w,10);x.drawImage(mi[own[0]?.[0]||t],x0+1,y);num(x,(sN!==sM&&blink()?sM:sN)+'/'+C2,X+6,y,'#fff','#fff',1,.5);y+=11}
    else{const M=Math.max(C2,L.length),pr=M>6?4:M>5?3:M,rw2=Math.ceil(M/pr),w=pr*9+1,x0=X-(w>>1);if(rw2>1)y-=6;x.fillStyle=INK;x.fillRect(x0-2,y-2,w+4,rw2*10+3);x.fillStyle=hot||own.some(e=>mate(e[0]))&&blink()?'#ffe08a':fz?'#aee4f8':'#a8694e';x.fillRect(x0-1,y-1,w+2,rw2*10+1);x.fillStyle='#24130f';x.fillRect(x0,y,w,rw2*10-1)
    for(let j=0;j<M;j++){const a=x0+(j%pr)*9,b=y+(j/pr|0)*10-1,c=L[j];if(j<d.cap){x.fillStyle='#3e2822';x.fillRect(a+1,b+2,7,7)}if(c){if(c[1]&&!blink())x.globalAlpha=c[1]>0?.35:1;x.drawImage(c[1]&&blink()?miW[c[0]]:mi[c[0]],a,b);x.globalAlpha=1}}y+=rw2*10+1}}else y+=7
  if(!opt.tend&&seats(q).length>3&&!hot&&!(info?.q===q&&info.i===i)&&!(hovO?.q===q&&hovO.i===i)){if(will){disc(x,X+R0-1,Y-R0+5,8,INK);disc(x,X+R0-1,Y-R0+5,7,'#dcb98c');glass(x,X+R0-4,Y-R0+1,'#8e3c10')}return}
  const n0=nm(d)+'',w=txW(n0)+6+(will?9:0),x1=Math.round(X-w/2);x.fillStyle=INK;x.fillRect(x1-1,y,w+2,15);x.fillStyle=off?'#b8a8a4':fz?'#b4d4e4':'#dcb98c';x.fillRect(x1,y+1,w,13);x.fillStyle=off?'#d0c4bc':fz?'#dcf2fa':'#f2dab0';x.fillRect(x1,y+1,w,1);paper(1);text(x,n0,x1+3,y+2);paper(0);if(will)glass(x,x1+w-10,y+3,'#8e3c10')}
