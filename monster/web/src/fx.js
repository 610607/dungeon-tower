// 像素特效：全部按整像素画，不做半透明渐变
import {INK} from './pal.js'
export const rnd=(()=>{let s=12345;return(a=1,b)=>{s=(s*1103515245+12345)&0x7fffffff;const r=s/0x7fffffff;return b===undefined?r*a:a+r*(b-a)}})()
const FIRE=['#ffffff','#fff6b0','#ffd84a','#ff9a2e','#f0522e','#a82a4a','#4a1d52']
export const R={FIRE,OIL:['#fff6c0','#ffd24a','#e8a02a','#a8641e','#5a3420'],STEEL:['#ffffff','#dcecf5','#9db4cf','#5b6c98','#2e3560'],JELLY:['#ffffff','#f0c8ff','#c184ff','#8048d8','#3c1a78'],VOLT:['#ffffff','#d8fbff','#7fe4ff','#2f9cf0','#1d3f98'],LEAF:['#f0ffa0','#a8e060','#4cae50','#1f7050','#14404a']}
export class FX{
  constructor(){this.l=[]}
  add(f){f.t=0;this.l.push(f);return f}
  update(dt){for(const f of this.l){f.t+=dt;f.up&&f.up(dt)}this.l=this.l.filter(f=>f.t<f.life)}
  draw(x){for(const f of this.l)if(f.t>=0)f.dr(x,f.t/f.life,f)}
}
export const px=(x,X,Y,c,w=1,h=1)=>{x.fillStyle=c;x.fillRect(Math.round(X),Math.round(Y),w,h)}
export function disc(x,X,Y,r,c){if(r<.5)return;x.fillStyle=c;X=Math.round(X);Y=Math.round(Y);if(r<1){x.fillRect(X,Y,1,1);return}const q=Math.ceil(r);for(let j=-q;j<=q;j++){const w=Math.floor(Math.sqrt(Math.max(r*r-j*j,0))+.3);if(Math.abs(j)<=r)x.fillRect(X-w,Y+j,w*2+1,1)}}
export function ring(x,X,Y,a,b,c,w=1){x.fillStyle=c;const n=Math.ceil((a+b)*3.4);let lx,ly;for(let i=0;i<n;i++){const t=i/n*6.2832,X1=Math.round(X+Math.cos(t)*a),Y1=Math.round(Y+Math.sin(t)*b);if(X1!==lx||Y1!==ly)x.fillRect(X1,Y1,w,w);lx=X1;ly=Y1}}
export function poly(x,P,c){x.fillStyle=c;let a=1e9,b=-1e9;for(const p of P){a=Math.min(a,p[1]);b=Math.max(b,p[1])}for(let y=Math.floor(a);y<=b;y++){const s=[];for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];if((p[1]<=y+.5)!==(q[1]<=y+.5))s.push(p[0]+(y+.5-p[1])/(q[1]-p[1])*(q[0]-p[0]))}s.sort((m,n)=>m-n);for(let i=0;i+1<s.length;i+=2){const l=Math.round(s[i]),r=Math.round(s[i+1]);if(r>l)x.fillRect(l,y,r-l,1)}}}
export function line(x,a,b,c,d,col,w=1){const n=Math.max(Math.abs(c-a),Math.abs(d-b),1);x.fillStyle=col;for(let i=0;i<=n;i++)x.fillRect(Math.round(a+(c-a)*i/n),Math.round(b+(d-b)*i/n),w,w)}
const star=(X,Y,n,r1,r2,seed,rot=0)=>{const P=[];for(let i=0;i<n*2;i++){const a=i/n/2*6.2832+rot,k=Math.sin(seed*9.1+i*12.9898)*43758.5,j=k-Math.floor(k);const r=i%2?r2*(.85+j*.3):r1*(.62+j*.62);P.push([X+Math.cos(a)*r,Y+Math.sin(a)*r])}return P}
const pick=(c,k)=>c[Math.max(0,Math.min(c.length-1,Math.floor(k*c.length)))]
export function puff(fx,x,y,o={}){const{vx=0,vy=0,r=4,life=.5,c=FIRE,g=0,delay=0,drag=2,hold=0}=o;const f=fx.add({life,x,y,up(d){if(this.t<0)return;this.x+=vx*this.k*d;this.y+=(vy*this.k+g*this.t)*d;this.k*=Math.exp(-drag*d)},k:1,dr(X,t,s){const q=r*(t<.18?.55+t*2.5:1-Math.pow((t-.18)/.82,1.6));const i=pick(c,hold+t*(1-hold));disc(X,s.x,s.y,q+1,c===FIRE&&t<.5?pick(c,Math.min(1,t+.35)):pick(c,Math.min(.999,t+.2)));disc(X,s.x,s.y-.5,q-.6,i);if(q>3.2&&t<.55)disc(X,s.x-q*.25,s.y-q*.3,q*.45,pick(c,Math.max(0,t-.15)))}});f.t=-delay;return f}
export function spark(fx,x,y,o={}){const{vx=0,vy=0,life=.6,c=FIRE,g=420,len=.035,floor=1e9,w=1}=o;fx.add({life,x,y,vx,vy,up(d){this.vy+=g*d;this.x+=this.vx*d;this.y+=this.vy*d;if(this.y>floor){this.y=floor;this.vy*=-.45;this.vx*=.7}},dr(X,t,s){line(X,s.x-s.vx*len*(1-t),s.y-s.vy*len*(1-t),s.x,s.y,pick(c,.1+t*.75),w);px(X,s.x,s.y,pick(c,t*.6),w,w)}})}
export function shock(fx,x,y,r,o={}){const{life=.35,c=FIRE,flat=.34,w=2}=o;fx.add({life,dr(X,t){const e=1-Math.pow(1-t,3),q=r*e;if(t<.9){ring(X,x,y,q,q*flat,pick(c,t*.8),t<.5?w:1);if(t<.45)ring(X,x,y,q*.82,q*.82*flat,pick(c,t+.35),1)}}})}
export function boom(fx,x,y,s=1,floor=y+40){
  const sd=rnd(99)
  fx.add({life:.07,dr(X){poly(X,star(x,y,9,44*s,20*s,sd,.2),'#ffb02e');poly(X,star(x,y,9,34*s,16*s,sd,.2),'#ffffff')}})
  const b=fx.add({life:.2,dr(X,t){const k=1-Math.pow(1-t,2.2),sh=t>.55?(t-.55)/.45:0;const R=(46+34*k)*s;poly(X,star(x,y,11,R*1.16,R*.5,sd,.2),'#f0522e');poly(X,star(x,y,11,R*.98,R*.43,sd,.2),'#ffb02e');poly(X,star(x,y,11,R*.76,R*.34,sd,.2),'#fff3a0');disc(X,x,y,R*.3,'#ffffff');if(sh>0){X.globalCompositeOperation='destination-out';disc(X,x,y,R*.5*sh,'#000');X.globalCompositeOperation='source-over'}}});b.t=-.045
cloud(fx,x,y,s)
  for(let i=0;i<30;i++){const a=rnd(6.2832),v=rnd(140,420)*s;spark(fx,x,y,{vx:Math.cos(a)*v,vy:Math.sin(a)*v-80,life:rnd(.4,1),floor,w:i%3?1:2})}
  shock(fx,x,floor,110*s,{life:.4})
}
const SM=['#2a2f55','#53608a','#8795b6','#bcc8dc','#e6edf6','#ffffff'];export const SMOKE=[SM,SM,['#232849','#465178','#7482a6','#a8b4cc','#d4dcea','#f0f4fa'],['#1c2040','#343d6b','#53608a','#7f8fb0','#a8b4cc','#c8d2e4'],['#181b38','#272a52','#343d6b','#4a5682','#66749c','#8795b6']]
export function slash(fx,x,y,d,o={}){const{r=46,life=.16,c=['#ffffff','#e6f6ff','#8fc4e8','#4a6ab0'],tilt=0}=o;fx.add({life,dr(X,t){const a0=-2.5+tilt,a1=a0+3.9*Math.min(1,t*2.6+.35),st=a0+3.9*Math.max(0,t*1.45-.45);for(const[R1,th,col]of[[r+3,r*.5,c[3]],[r+1,r*.42,c[2]],[r,r*.26,c[1]],[r,r*.15,c[0]]]){const P=[],n=16;for(let i=0;i<=n;i++){const a=st+(a1-st)*i/n;P.push([x+d*Math.cos(a)*R1,y+Math.sin(a)*R1*.8])}for(let i=n;i>=0;i--){const a=st+(a1-st)*i/n,q=R1-th*Math.sin(i/n*3.14);P.push([x+d*Math.cos(a)*q,y+Math.sin(a)*q*.8])}poly(X,P,col)}}})}
// 切口：一道先亮后细的直线
export function cut(fx,x,y,a,l=70){const c=Math.cos(a),s=Math.sin(a);fx.add({life:.22,dr(X,t){const w=(1-t)*5,L=l*(.5+.5*Math.min(1,t*4));for(const[k,q]of[['#7fc4f0',w+1.6],['#ffffff',w]])poly(X,[[x-c*L,y-s*L],[x-s*q,y+c*q],[x+c*L,y+s*L],[x+s*q,y-c*q]],k)}})}
export function bolt(fx,a,b,o={}){const{life=.14,w=2}=o;let sd=0,P=[];fx.add({life,dr(X,t){const k=Math.floor(t*4);if(k!==sd||!P.length){sd=k;P=[a];for(let i=1;i<7;i++)P.push([a[0]+(b[0]-a[0])*i/7+rnd(-7,7),a[1]+(b[1]-a[1])*i/7+rnd(-7,7)]);P.push(b)}for(const[c,q]of[['#2f6cf0',w+1],['#e8ffff',Math.max(1,w-1)]])for(let i=0;i<7;i++)line(X,...P[i],...P[i+1],c,q)}})}

// 一团火球：所有圆分层一起画，边缘连成一片；先白热，再橙红，最后变成烟
export function cloud(fx,x,y,s=1,o={}){const{n=32,life=1.1,spread=1,pal}=o;const B=[];for(let i=0;i<n;i++){const a=i/n*6.2832*2.38,d=Math.sqrt((i+.5)/n);B.push({a,d,r:rnd(11,18)*s*(1.25-d*.55),v:rnd(.75,1.25),l:rnd(.62,1),up:rnd(10,34)})}
  const P=pal||[['#1c1236','#a82a4a','#f0522e','#ffb02e','#fff3a0','#ffffff'],['#1c1236','#7c2048','#e0442e','#ff9a2e','#ffe45a','#fff6c0'],['#171030','#4a1d52','#a82a4a','#f0522e','#ff9a2e','#ffd84a'],['#141028','#30204e','#4a2a5e','#7c2f58','#b8434a','#e8703a'],['#12102a','#292048','#3a2e5c','#4a3c6c','#5a4a7c','#6c5a8c']]
  fx.add({life,t:0,dr(X,t){if(t<.02)return;const e=1-Math.pow(1-Math.min(1,t*1.15),4);const L=[];for(const b of B){const q=t/b.l;if(q>=1)continue;const R=b.r*(q<.16?.5+q*3.1:1-Math.pow((q-.16)/.84,2.1));if(R<1)continue;L.push([x+Math.cos(b.a)*b.d*58*s*spread*e*b.v,y+Math.sin(b.a)*b.d*44*s*spread*e*b.v-b.up*t*t*3,R,q])}
    const pi=q=>P[Math.min(4,Math.floor(q*1.15*5+(q<.12?0:.35)))];for(const[k,f,ox,oy]of[[0,1.5,0,0],[1,0,0,0],[2,-1.8,-.06,-.1],[3,-4,-.14,-.2],[4,-7,-.22,-.3],[5,-10,-.28,-.38]])for(const q of L){const R=q[2]+f;if(R>.8)disc(X,q[0]+q[2]*ox,q[1]+q[2]*oy,R,pi(q[3])[k])}}})}
