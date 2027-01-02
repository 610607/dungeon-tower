// 冒险者：手绘部件拼的纸娃娃 + 一块真的会飘的布
import * as THREE from 'three'
import {normals,V,len,cl,mix,grid} from './sdf.js'
import {Kit,AT} from './paper.js'
import {Sp} from './models.js'
const S=Math.sin,K=Math.cos,PI=Math.PI
const ik=(a,b,l1,l2,bx,by)=>{let dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1;const m=(l1+l2)*.999;if(L>m){dx*=m/L;dy*=m/L;L=m}const h=(l1*l1-l2*l2+L*L)/(2*L),s=Math.sqrt(Math.max(l1*l1-h*h,0)),nx=dx/L,ny=dy/L;let px=-ny,py=nx;if(px*bx+py*by<0){px=-px;py=-py}return[V(a.x+nx*h+px*s,a.y+ny*h+py*s,(a.z+b.z)/2),V(a.x+dx,a.y+dy,b.z)]}
// 全身像是一张比例完整的图，分身体和两条手臂三层网格。骨架只转关节，顶点按离关节的远近分到转角，所以肩、肘、脖子都连着
const ROBE=new Set(['mage','cleric','apothecary','apprentice','icemage','stormmage']),CFG=k=>ROBE.has(k)?{topY:120,hs:1,up:.14}:{topY:118,hs:1,up:.10}
const NU=25,NV=14,CW=146,CH=84,GI=5
const st=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const rot=(q,c,a)=>{const s=S(a),k=K(a),x=q[0]-c[0],y=q[1]-c[1];q[0]=c[0]+x*k-y*s;q[1]=c[1]+x*s+y*k}
const ang=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]),wrap=a=>a>PI?a-2*PI:a<-PI?a+2*PI:a
const segD=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=cl(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy),0,1);return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)}
export class Doll{
  constructor(kind,uid){
    this.kind=kind;this.root=new THREE.Group();this.flash={value:0};this.dim={value:0};const k=this.kit=new Kit(kind,uid,this.flash,this.dim),kn=this.kn=!ROBE.has(kind),f=k.a.f,D=([x,y])=>[(x-f.cx)*f.k,(f.gy-y)*f.k]
    const c=this.c={...CFG(kind),neck:(f.gy-f.neck)*f.k,waist:(f.gy-f.waist)*f.k,hip:(f.gy-f.hip)*f.k,top:(f.gy-f.top)*f.k}
    this.body=k.layer('body',18,30);this.arms=['armL','armR'].map((n,i)=>{const a=f[i?'R':'L'],m=k.layer(n,12,14,{b:4}),J={S:D(a.S),E:D(a.E),H:D(a.H)},cut=a.cut.map(D);J.a=ang(J.S,J.E);J.b=ang(J.E,J.H);J.l=[Math.hypot(J.E[0]-J.S[0],J.E[1]-J.S[1]),Math.hypot(J.H[0]-J.E[0],J.H[1]-J.E[1])];m.J=J;m.position.z=9
      const B=m.base,n2=B.length/3,fx=K(J.b),fy=S(J.b);m.w1=new Float32Array(n2);m.w2=new Float32Array(n2);for(let j=0;j<n2;j++){const p=[B[j*3],B[j*3+1]];let d=1e9;for(let q=1;q<cut.length;q++)d=Math.min(d,segD(p,cut[q-1],cut[q]));m.w1[j]=st(1,kn?9:10,d);m.w2[j]=st(-4,4,(p[0]-J.E[0])*fx+(p[1]-J.E[1])*fy)}
      return m})
    c.sy=this.arms[0].J.S[1];c.sx=this.arms[1].J.S[0]
    if(k.a.r.plume){this.plume=k.part('plume',.95,.45,{flip:1,n:10,ny:5,b:3});this.root.add(this.plume)}
    this.arm3={};for(const w of['sword','great','dagger','hammer','knife']){if(!k.a.r[w])continue;const o=this.arm3[w]=k.part(w,.12,.88,{b:1});o.visible=false;this.root.add(o)}this.sword=this.arm3.sword;this.cloth=grid(NU,NV,0);this.cm=k.cloth(this.cloth,NU,NV,'out','lin')
    this.root.add(this.body,...this.arms,this.cm)
    this.open=new Sp(0,90,13);this.sc=new Sp(.62,120,15);this.lean=new Sp(0,160,13);this.sq=this.squash=new Sp(1,240,15);this.hx=new Sp(0,120,11);this.hy=new Sp(0,200,12);this.lag=new Sp(0,60,6)
    this.hand=this.arms.map(m=>V(m.J.H[0],m.J.H[1],12));this.hv=[V(),V()];this.ends=this.hand.map(h=>h.clone());this.override=[null,null];this.grip=[1,1];this.x=this.y=this.z=this.px=this.py=0;this.t=uid*1.7;this.step=0
    const n=NU*NV;this.p=new Float32Array(n*3);this.o=new Float32Array(n*3)
    for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){const a=(i/(NU-1)-.5)*PI*1.1,q=(j*NU+i)*3,r=19+j*.9;this.p[q]=S(a)*r;this.p[q+1]=c.neck-4-j*CH/(NV-1);this.p[q+2]=-8-K(a)*r*.6}this.o.set(this.p)}
  cell(u,v){const i=cl(Math.round(u*(NU-1)),0,NU-1),j=cl(Math.round(v*(NV-1)),0,NV-1),k=(j*NU+i)*3;return V(this.p[k],this.p[k+1],this.p[k+2])}
  hw(o){return o?76:26*.66}
  ht(o){return 118*(o?1.04:.66)}
  pose(o){this.sc.t=o?1.04:.66}
  get lab(){return this.plume?20:14}
  wield(w){for(const k in this.arm3)this.arm3[k].visible=false;if(w)(this.sword=this.arm3[w]||this.arm3.sword).visible=true}
  update(dt){
    this.t+=dt;const t=this.t,c=this.c,op=this.open.step(dt),sc=this.sc.step(dt),sq=this.squash.step(dt),R=this.root,kn=this.kn;this.lean.step(dt);this.hx.step(dt);this.hy.step(dt);this.lag.step(dt)
    const br=S(t*2.1)*.7,wob=1/Math.sqrt(Math.max(sq,.3))
    R.position.set(Math.round(this.x),this.y,this.z);R.rotation.set(0,0,this.lean.x);R.scale.set(sc*wob,sc*sq,sc*wob)
    const vx=(this.x-this.px)/Math.max(dt,.001),vy=(this.y-this.py)/Math.max(dt,.001);this.px=this.x;this.py=this.y;const acc=[vx-(this.ovx||0),vy-(this.ovy||0)];this.ovx=vx;this.ovy=vy;this.lag.v-=acc[0]*.25
    const walk=cl(Math.abs(vx)/60,0,1);this.step+=vx*dt*.09;const lg=this.lag.x,hx=this.hx.x,hy=this.hy.x,tilt=S(t*1.05)*.025-hx*.018,N=[0,c.neck-1],top=c.top-c.neck,hip=c.hip,foot=[0,1].map(i=>[-K(this.step+i*PI)*7*walk,Math.max(0,S(this.step+i*PI))*6*walk])
    // 身体：腿迈步、裙摆飘、胸口呼吸、头绕脖子转
    const bodyAt=q=>{const x=q[0],y=q[1]
      if(y<hip){const d=1-y/hip,i=x<0?0:1,m=kn?st(3,9,Math.abs(x)):y<hip*.32?1:.35*st(0,10,Math.abs(x));q[0]+=foot[i][0]*d*m;q[1]+=foot[i][1]*d*m;if(!kn&&y>hip*.26)q[0]+=(S(t*1.7+y*.05)*1.3+lg*.5)*d*d*1.6}
      else if(y<=c.neck+2)q[1]+=br*st(hip,c.sy,y)
      const h=st(N[1]-3,N[1]+6,y);if(h>0){const e=cl((y-N[1])/top,0,1),s=1+(c.hs-1)*h;q[0]=N[0]+(q[0]-N[0])*s+hx*h;q[1]=N[1]+(q[1]-N[1])*s+(hy+br)*h;rot(q,[hx,N[1]],tilt*h);if(!kn)q[0]+=(S(t*1.9-e*2)*1.6+lg*.4)*e*e*e*1.4}
      if(!kn&&Math.abs(x)>6&&y>c.neck-18&&y<c.neck+10){const d=st(c.neck+10,c.neck-16,y);q[0]+=(S(t*1.8+y*.1)*1.1+lg*.25)*d}}
    this.body.deform(bodyAt)
    if(this.plume){const q=[2,c.top-1];bodyAt(q);this.plume.position.set(q[0],q[1],13);this.plume.rotation.z=.25+tilt;this.plume.bend((x,y)=>{const d=cl(-x/50,0,1);return[-Math.abs(lg)*d*.2,(S(t*3-d*4)*3.2*d+lg*.5*d*d)*1]})}
    for(const i of[0,1]){const s=i?1:-1,m=this.arms[i],J=m.J,L=J.l[0]+J.l[1],Sh=[J.S[0],J.S[1]+br]
      const a0=.36+S(t*1.3+i)*.02,a1=PI/2+c.up+S(t*1.7+i)*.03,o=cl(op,0,1.12),A=mix(a0,a1,o),rr=L*mix(.985,.97,o),g=this.override[i]||V(Sh[0]+s*S(A)*rr,Sh[1]-K(A)*rr,mix(8,14,o))
      const h=this.hand[i],v=this.hv[i];for(const a of['x','y','z']){v[a]+=((g[a]-h[a])*260-v[a]*22)*dt;h[a]+=v[a]*dt}
      const[el,en]=ik(V(Sh[0],Sh[1],9),h,...J.l,s*.5,-1),ta=wrap(ang(Sh,[el.x,el.y])-J.a),tb=wrap(ang([el.x,el.y],[en.x,en.y])-J.b-ta)
      m.deform((q,j)=>{rot(q,J.E,tb*m.w2[j]);rot(q,J.S,ta*m.w1[j]);q[1]+=br});this.ends[i]=en}
    this.sim(dt,acc,op)
    if(this.sword.visible){const e=this.ends[this.sh??0];this.sword.position.set(e.x,e.y,24);this.sword.rotation.z=this.sr||0}
  }
  sim(dt,acc,op){const p=this.p,o=this.o,c=this.c,t=this.t,h=1/120,kn=this.kn,NY=c.neck-4,br=S(t*2.1)*.9;this.acc=(this.acc||0)+Math.min(dt,.05);let first=true
    while(this.acc>=h){this.acc-=h;const ax=-cl(acc[0],-160,160)*(first?mix(.3,.9,cl(op,0,1)):0),ay=-cl(acc[1],-160,160)*(first?.6:0);first=false
      for(let k=0;k<p.length;k+=3){const j=(k/3/NU|0)/(NV-1);const wx=S(t*1.9+p[k+1]*.06+p[k]*.03)*26*j,wz=(S(t*2.3+p[k]*.05)*34-op*26)*j
        if(op>.5){const u=(k/3%NU)/(NU-1)*2-1,e=Math.abs(u),hi=this.ends[u<0?0:1].y,g=.03*(j>0||e>.62?1:0),y0=(e<.6?mix(NY+1,hi-3,st(0,.6,e)):mix(hi-3,hi-12,st(.6,1,e)))-j*CH*(1-.1*e);const gx=(u*CW*.5*(1+.1*j)-p[k])*g,gy=(y0-p[k+1])*g,gz=(mix(-10,2,Math.abs(u))-p[k+2])*g;p[k]+=gx;p[k+1]+=gy;p[k+2]+=gz;o[k]+=gx*.8;o[k+1]+=gy*.8;o[k+2]+=gz*.8}
        const a=[ax+wx*h,ay-430*h,wz*h];for(let q=0;q<3;q++){const v=(p[k+q]-o[k+q])*.972;o[k+q]=p[k+q];p[k+q]+=v+a[q]*h}}
      const ww=mix(.5,1,cl(op*1.15,0,1)),gr=op>.22||this.sword.visible;for(let it=0;it<(op>.1||this.sword.visible?6:3);it++){
        for(let j=0;j<NV;j++){const rw=CW/(NU-1)*(1+.38*j/(NV-1))*ww;for(let i=0;i<NU;i++){const k=(j*NU+i)*3;if(i<NU-1)con(p,k,k+3,rw);if(j<NV-1)con(p,k,k+NU*3,CH/(NV-1));if(i<NU-2)con(p,k,k+6,rw*2,.12)}}
        for(let k=0;k<p.length;k+=3){const y=p[k+1];if(y<1.5){p[k+1]=1.5;o[k]=mix(o[k],p[k],.4)}
          if(y>6&&y<NY+2&&(op<.5||p[k+2]<-2)){const rx=kn?17:mix(24,11,cl(y/80,0,1)),rz=12,q=len(p[k]/rx,p[k+2]/rz);if(q<1&&q>.01){p[k]/=q;p[k+2]/=q}}}
        const pin=(i,a)=>{const k=i*3;p[k]=a.x;p[k+1]=a.y;p[k+2]=a.z-4};if(gr&&this.grip[0])pin(GI,this.ends[0]);if(gr&&this.grip[1])pin(NU-1-GI,this.ends[1])
        const m=(NU-1)/2;for(const d of[-2,-1,0,1,2])pin(m+d,V(d*5,NY+br-Math.abs(d)*.8,-6))}}
    this.cloth.attributes.position.array.set(p);this.cloth.attributes.position.needsUpdate=true;normals(this.cloth)}
}
function con(p,a,b,r,s=.5){const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],l=Math.sqrt(x*x+y*y+z*z)||1e-4,d=(l-r)/l*s;p[a]+=x*d;p[a+1]+=y*d;p[a+2]+=z*d;p[b]-=x*d;p[b+1]-=y*d;p[b+2]-=z*d}
