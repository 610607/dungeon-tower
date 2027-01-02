// ---------- 演出 ----------
const VO=(u,i)=>OV[u]?.[i]||mkVO(),sq=(o,a=1)=>{o.pop=1;o.sq.v+=a*26;o.y.v-=a*60}
const wireP=(u,i)=>{if(i<0)return trayC(u);const o=VO(u,i);return[o.x.x,o.y.x]}
const ring2=(x,y,c)=>fx.add({life:.22,dr(X,t){ring(X,x,y,10+18*t,10+18*t,t<.35?'#ffffff':c,t<.5?2:1)}})
const show=e=>{if(!e?.sn)return;const a=JSON.parse(e.sn);st.sides[0].mons=a[0];st.sides[1].mons=a[1];for(const q in UN){const n=OV[q].length;ensure(q);for(let i=n;i<OV[q].length;i++){const o=OV[q][i],w=[sx(q),GY-10];o.sh.t=isO(q)?1:0;o.x.x=w[0];o.y.x=w[1];o.init=1}}syncAll()}
const dust=(x,y,n=6)=>{for(let q=0;q<n;q++)puff(fx,x+rnd(-9,9),y+rnd(-2,2),{vx:rnd(-40,40),vy:-rnd(5,30),r:rnd(1,2.6),life:rnd(.2,.4),c:['#c89a78','#a07458','#7a5444','#4a2c26']})}
// 三档：3 层以内小，4 到 9 层中，10 层以上大
const tier=n=>n<=3?0:n<=9?1:2
function hurtN(q,n,d=0){const U=UN[q],c=chest(q),m=isM(q);chainS=2;const hk=(T-(U.hT||-9)<1.1?(U.hJ=(U.hJ||0)+1):(U.hJ=0))%4;U.hT=T;float('-'+n,c[0]+(m?-1:1)*hk*22,d?c[1]-4:Math.max(34,Math.min(c[1]-20,GY-tall(q)-12)),{sc:2+tier(n),c1:m?'#ffd8d0':'#fff3d0',c2:m?'#ff4a4a':'#ff9a3a',big:1,life:1.15});U.fl=.05;hpS[q]=1;if(tier(n))shake(Math.min(5,1+n*.3))}
// 护甲抵消：外壳亮一下六角格罩子，从被打中的地方往外扩散
const shellR=q=>[Math.max(30,halfW(q)*1.08),tall(q)*(isO(q)?.95:1.05)],hitP=q=>{const[a,b]=shellR(q);return[sx(q)+fd(q)*a*.86,GY-b*.5]}
function dome(q,C3=['#a8dcf4','#4f86b8','#8fc4e8']){const[a,b]=shellR(q),X=sx(q),[hx,hy]=hitP(q),C=[];for(let j=0;j*12<b;j++)for(let i=-9;i<=9;i++){const x=i*14+(j%2)*7,y=j*12+5;if((x/a)**2+(y/b)**2<1)C.push([X+x,GY-y,Math.hypot(X+x-hx,GY-y-hy)])}
  fx.add({life:.5,dr(c,t){const w=t*190;for(let i=0;i<=40;i++){const A=i/40*PI,A2=(i+1)/40*PI;if(i<40&&(t<.6||i%2))line(c,X+Math.cos(A)*a,GY-S(A)*b,X+Math.cos(A2)*a,GY-S(A2)*b,t<.25?'#ffffff':C3[2],t<.3?2:1)}
    for(const[x,y,d]of C){const g=w-d;if(g<0||g>62)continue;const k=g<14?'#ffffff':g<34?C3[0]:C3[1];line(c,x-7,y-3,x,y-7,k);line(c,x,y-7,x+7,y-3,k);line(c,x+7,y-3,x+7,y+4,k)}}})}
function crackShield(q,n){const[x,y]=shP(q);dome(q);{const[a,b]=hitP(q);for(let i=0;i<9;i++)spark(fx,a,b,{vx:(isM(q)?1:-1)*rnd(20,150),vy:rnd(-130,60),c:R.STEEL,life:rnd(.3,.6),w:i%3?1:2})}for(let i=0;i<n*7;i++)spark(fx,x,y,{vx:rnd(-130,130),vy:rnd(-190,10),c:R.STEEL,life:rnd(.4,.8),floor:y+14,w:i%3?1:2});fx.add({life:.16,dr(X,t){ring(X,x,y,6+12*t,6+12*t,'#dbe8f2',2)}});float('-'+n,x+10,y-16,{ic:'armor',c2:TC.armor,life:1})}
