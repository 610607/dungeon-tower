import * as THREE from 'three'
import {normals,V,len,cl,mix,sph,ell,box,cyl,cap,tor,sm,U,M,mesh,grid} from './sdf.js'
import {solid,jelly} from './render.js'
import {RAMPS,rgb} from './pal.js'
const S=Math.sin,K=Math.cos,PI=Math.PI
export class Sp{constructor(x=0,k=170,d=16){this.x=x;this.v=0;this.t=x;this.k=k;this.d=d}
  step(dt){this.v+=((this.t-this.x)*this.k-this.v*this.d)*dt;this.x+=this.v*dt;return this.x}}
const cache={};const geo=(k,f)=>cache[k]??=f()
const capG=()=>geo('cap',()=>{const g=new THREE.CapsuleGeometry(1,1,5,10);g.translate(0,0,0);return g})
function limb(r,m,mat){const g=capG().clone();g.setAttribute('m',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(M(m)),1));
  const base=g.attributes.position.array.slice(),p=g.attributes.position;const o=new THREE.Mesh(g,mat);o.frustumCulled=false
  o.set=(a,b,r1=r,r2=r)=>{const d=b.clone().sub(a),l=d.length()||1;o.position.copy(a);o.quaternion.setFromUnitVectors(V(0,1,0),d.divideScalar(l));
    for(let i=0;i<p.count;i++){const y=base[i*3+1],t=y>0?1:0,R=t?r2:r1;p.array[i*3]=base[i*3]*R;p.array[i*3+2]=base[i*3+2]*R;p.array[i*3+1]=t?l+(y-.5)*R:(y+.5)*R}p.needsUpdate=true}
  return o}
const ik=(a,b,l1,l2,bend)=>{const d=b.clone().sub(a);let L=d.length();const m=(l1+l2)*.999;if(L>m){d.multiplyScalar(m/L);L=m}const h=(l1*l1-l2*l2+L*L)/(2*L),s=Math.sqrt(Math.max(l1*l1-h*h,0));const n=d.clone().normalize();const q=bend.clone().addScaledVector(n,-bend.dot(n)).normalize();return[a.clone().addScaledVector(n,h).addScaledVector(q,s),a.clone().add(d)]}
const P=(m,mat)=>{const o=new THREE.Mesh(m,mat);o.frustumCulled=false;return o}

// ---------- 冒险者 ----------
const HEAD={
  knight:()=>mesh((x,y,z)=>{
    let d=ell(x,y-1,z,16,18,16.5);d=Math.max(d,-(y+15));d=sm(d,cyl(x,y+13,z,13,3,2),3)
    let m=M('steel')
    const fr=z>4
    if(fr&&Math.abs(y-1)<2.1&&Math.abs(x)<12.5){d+=2.2;m=M('eye')}
    else if(fr&&Math.abs(x)<1.5&&y<0&&y>-13){d+=-1;m=M('gold')}
    else if(fr&&y<-4&&y>-11&&Math.abs(Math.abs(x)-5)<1.1){d+=1.5;m=M('eye')}
    else if(Math.abs(y-5)<1.6){d-=1.1;m=M('gold')}
    else if(Math.abs(x)<1.7&&y>5){d-=1.6;m=M('gold')}
    if(y<-12.6)m=M('gold')
    return[d,m]},[-20,-19,-20],[20,23,21],1),
  mage:()=>mesh((x,y,z)=>{
    const f=[ell(x,y,z,14.5,14.5,14),M('skin')]
    if(z>6){if(ell(Math.abs(x)-5.6,y+1.5,0,1.7,3.1,1)<0)f[1]=M('eye');else if(Math.abs(x)>6.5&&Math.abs(x)<10&&Math.abs(y+6.2)<1.3)f[1]=M('glowR')}
    let h=ell(x,y-2,z+2.5,17,16.5,16);h=Math.max(h,-(box(x,y+7,z-12,10.5,10.5+S(x*1.2)*1.4,10,3)));h=sm(h,cap(x,y,z,[-14,-4,-3],[-15,-20,0],4.5,2),3);h=sm(h,cap(x,y,z,[14,-4,-3],[15,-20,0],4.5,2),3)
    const brim=ell(x,y-9-len(x,z)*.0-x*.06,z,27,2.6,25)
    const c1=cap(x,y,z,[0,9,0],[1,24,-3],15,8.5),c2=cap(x,y,z,[1,24,-3],[8,36,-7],8.5,3.5),c3=cap(x,y,z,[8,36,-7],[17,37,-7],3.6,1.4)
    let hat=sm(sm(Math.max(c1,-(y-8)),c2,3),c3,2);hat=sm(hat,brim,2.5)
    let hm=M('purple');if(y>11&&y<15.5&&len(x,z)<18)hm=M('gold');if(len(x,z)>24)hm=M('gold')
    return U(f,[h,M('blue')],[hat,hm])},[-29,-24,-28],[29,42,28],1.15),
  cleric:()=>mesh((x,y,z)=>{
    const f=[ell(x,y,z,14.5,14.5,14),M('skin')]
    if(z>6){if(ell(Math.abs(x)-5.6,y+1.5,0,1.7,3.1,1)<0)f[1]=M('eye');else if(Math.abs(x)>6.5&&Math.abs(x)<10&&Math.abs(y+6.2)<1.3)f[1]=M('glowR')}
    let h=ell(x,y-1,z+2,16.2,16,15.5);h=Math.max(h,-(box(x+2,y+8,z-12,9.5,10,10,4)))
    let hood=ell(x,y-2,z+3,19.5,20,18);hood=Math.max(hood,-ell(x,y+1,z-15,13.5,15.5,17));hood=sm(hood,cap(x,y,z,[0,-10,-6],[0,-16,-4],17,15),6);hood=Math.max(hood,-ell(x,y+1,z-15,13.5,15.5,17))
    let mit=Math.max(ell(x,y-20,z+1,11.5,19,8),-(y-14));let hm=M('cream')
    const rimd=ell(x,y+1,z-15,16,18,17);if(rimd<0&&z>1)hm=M('gold')
    let mm=M('cream');if(Math.abs(x)<1.8||Math.abs(y-25)<1.8||y<18.5)mm=M('gold')
    return U(f,[h,M('hair')],[hood,hm],[mit,mm])},[-22,-24,-24],[22,42,20],1.15),
}
const BODY={
  knight:()=>mesh((x,y,z)=>{let d=sm(ell(x,y-17,z,15.5,13,10.5),cyl(x,y-4,z,10.5,6,3),5);let m=M('steel');
    if(Math.abs(y-4)<2.2){d-=.9;m=M('leather');if(Math.abs(x)<3&&z>0){m=M('gold');d-=.6}}else if(y<2){d=sm(d,cyl(x,y+2,z,12+(-y)*.3,5,2),2);m=Math.abs(((x+30)%7)-3.5)<1?M('gold'):M('red')}
    else if(Math.abs(x)<1.2&&z>0&&y<26)m=M('gold');return[d,m]},[-18,-10,-15],[18,32,15],1.1),
  mage:()=>mesh((x,y,z)=>{const r=mix(17,9,cl((y+30)/56,0,1));let d=sm(cyl(x,y+4,z,r,26,4),ell(x,y-19,z,14.5,14,9.5),5);let m=M('blue');if(y<-25)m=M('gold');if(Math.abs(y-4)<2){m=M('gold');d-=.8}if(Math.abs(x)<1.6&&z>0&&y<2)m=M('gold');if(y>24+Math.abs(x)*.4&&z>0){d-=.8;m=M('gold')}return[d*.9,m]},[-21,-32,-21],[21,36,21],1.2),
  cleric:()=>mesh((x,y,z)=>{const r=mix(18,9,cl((y+30)/56,0,1));let d=sm(cyl(x,y+4,z,r,26,4),ell(x,y-19,z,14.5,14,9.5),5);let m=M('cream');if(y<-24)m=M('gold');if(Math.abs(Math.abs(x)-4.5)<1.4&&z>0)m=M('gold');return[d*.9,m]},[-21,-32,-21],[21,36,21],1.2),
}
const BOOT=()=>geo('boot',()=>mesh((x,y,z)=>{let d=sm(box(x,y-4,z-3,4.6,4.4,8,3.4),cap(x,y,z,[0,5,-2],[0,13,-2],4.6,5.2),2);let m=M('leather');if(y<1.6)m=M('dark');if(y>11)m=M('gold');return[d,m]},[-8,-1,-9],[8,20,14],1))
const SWORD=()=>geo('sword',()=>mesh((x,y,z)=>{const w=mix(4.2,3,cl(y/40,0,1));let bl=Math.max(box(x,y-22,z,w,22,1.4,.6),(Math.abs(x)+y-44)*.7);return U([bl,Math.abs(x)<.8?M('cream'):M('steel')],[box(x,y+1,z,9,2,2.4,1),M('gold')],[cap(x,y,z,[0,-3,0],[0,-10,0],1.7),M('leather')],[sph(x,y+12,z,2.8),M('gold')])},[-11,-16,-4],[11,46,4],.9))
const LOOK={knight:{cloak:'red',lining:'lining',glove:'gold',leg:'dsteel',leg2:'dsteel'},mage:{cloak:'purple',lining:'lining',glove:'skin',leg:'purple'},cleric:{cloak:'cream',lining:'lining',glove:'skin',leg:'cream'}}
const NU=23,NV=13,CW=134,CH=63
export class Adventurer{
  constructor(kind,uid){
    this.kind=kind;this.root=new THREE.Group();this.flash={value:0};this.dim={value:0};const L=this.L=LOOK[kind]
    const mt=(p,o={})=>solid(uid*16+p,{flash:this.flash,dim:this.dim,...o})
    this.head=P(geo('h'+kind,HEAD[kind]),mt(1));this.body=P(geo('b'+kind,BODY[kind]),mt(2))
    this.hands=[0,1].map(i=>{const h=P(new THREE.SphereGeometry(5.2,10,8),mt(3+i));h.geometry.setAttribute('m',new THREE.Float32BufferAttribute(new Float32Array(h.geometry.attributes.position.count).fill(M(L.glove)),1));return h})
    this.arms=[0,1].map(i=>[limb(4.6,kind==='knight'?'steel':L.leg,mt(3+i)),limb(4.2,kind==='knight'?'dsteel':L.leg,mt(3+i))])
    this.legs=[0,1].map(i=>[limb(5.2,L.leg,mt(5+i)),limb(4.8,L.leg2||L.leg,mt(5+i))]);this.boots=[0,1].map(i=>P(BOOT(),mt(5+i)))
    this.cloth=grid(NU,NV,M(L.cloak));this.cm=P(this.cloth,mt(7,{two:true,back:M(L.lining),add:0}))
    this.trim=new THREE.Mesh(grid(NU,2,M('gold')),mt(7,{two:true}));this.trim.frustumCulled=false
    this.sword=P(SWORD(),mt(9));this.sword.visible=false
    if(kind==='knight')this.pad=[0,1].map(i=>P(geo('pad',()=>mesh((x,y,z)=>{let d=Math.max(ell(x,y,z,8.6,8,8.6),-(y+3.5));let m=M('steel');if(y<-1.6){d-=.8;m=M('gold')}return[d,m]},[-11,-7,-11],[11,10,11],1)),mt(10+i)));this.root.add(...(this.pad||[]),this.head,this.body,...this.hands,...this.arms.flat(),...this.legs.flat(),...this.boots,this.cm,this.trim,this.sword)
    if(kind==='knight'){this.plume=[...Array(7)].map((_,i)=>({p:V(0,100+i*3,-3-i*3),o:V(0,100,-3)}));this.pm=this.plume.map((_,i)=>{const m=P(new THREE.SphereGeometry([3.6,5,6,6.2,5.6,4.4,2.6][i],9,7),mt(8));m.geometry.setAttribute('m',new THREE.Float32BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(M('red')),1));this.root.add(m);return m})}
    this.open=new Sp(0,90,13);this.yaw=new Sp(-.75,80,14);this.sc=new Sp(.62,120,15);this.lean=new Sp(0,160,13);this.sq=this.squash=new Sp(1,240,15);this.hx=new Sp(0,120,11);this.hy=new Sp(0,200,12)
    this.hand=[V(-6,52,14),V(6,52,14)];this.hv=[V(),V()];this.override=[null,null];this.grip=[1,1];this.x=0;this.y=0;this.z=0;this.px=0;this.py=0;this.t=uid*1.7;this.dead=0;this.step=0
    const n=NU*NV;this.p=new Float32Array(n*3);this.o=new Float32Array(n*3)
    for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){const a=(i/(NU-1)-.5)*2*PI*.92,k=(j*NU+i)*3,r=15+j*.9;this.p[k]=S(a)*r;this.p[k+1]=66-j*CH/(NV-1);this.p[k+2]=-K(a)*r;}
    this.o.set(this.p)
  }
  cell(u,v){const i=cl(Math.round(u*(NU-1)),0,NU-1),j=cl(Math.round(v*(NV-1)),0,NV-1),k=(j*NU+i)*3;return V(this.p[k],this.p[k+1],this.p[k+2])}
  top(){return V(0,this.kind==='knight'?112:this.kind==='mage'?120:114,0)}
  update(dt){
    this.t+=dt;const t=this.t,op=this.open.step(dt),yaw=this.yaw.step(dt),sc=this.sc.step(dt),sq=this.squash.step(dt)
    this.lean.step(dt);this.hx.step(dt);this.hy.step(dt)
    const br=S(t*2.1)*.9,R=this.root
    const wob=1/Math.sqrt(Math.max(sq,.3))
    R.position.set(Math.round(this.x),this.y,this.z);R.rotation.set(0,yaw,this.lean.x);R.scale.set(sc*wob,sc*sq,sc*wob)
    const vx=(this.x-this.px)/Math.max(dt,.001),vy=(this.y-this.py)/Math.max(dt,.001);this.px=this.x;this.py=this.y
    const walk=cl(Math.abs(vx)/60,0,1);this.step+=vx*dt*.09
    const cy=K(-yaw),sy=S(-yaw);const acc=[(vx-(this.ovx||0)),(vy-(this.ovy||0))];this.ovx=vx;this.ovy=vy
    const hip=V(0,35+br*.5-op*2,0),neck=68+br
    this.body.position.copy(hip)
    this.head.position.set(this.hx.x,neck+17+this.hy.x,1);this.head.rotation.set(this.hy.x*.02+op*.06,-.0+this.hx.x*.02-op*.25*Math.sign(yaw||1)*-1*.0-(op*.35),S(t*1.05)*.03+this.hx.x*.03)
    for(const i of[0,1]){const s=i?1:-1
      const open=V(s*(60+S(t*1.7+i)*1.2),75+br+S(t*2.1+i*2)*1.4,7),close=V(s*6,51+br,15);let g=this.override[i]||close.lerp(open,cl(op,0,1.15))
      const h=this.hand[i],v=this.hv[i];for(const a of['x','y','z']){v[a]+=((g[a]-h[a])*260-v[a]*22)*dt;h[a]+=v[a]*dt}
      const sh=V(s*14.5,61+br,0);const[el,en]=ik(sh,h,25,26,V(s*.5,-1,-.4));if(this.pad){this.pad[i].position.set(s*16.5,63+br,0);this.pad[i].rotation.z=-s*(.5-op*.35)}this.arms[i][0].set(sh,el,5.6,4.4);this.arms[i][1].set(el,en,4,4.9);this.hands[i].position.copy(en)
      const ph=this.step+i*PI,f=V(s*(8+op*5),Math.max(0,S(ph))*7*walk,1+K(ph)*9*walk+(i?2:-2)*op),hp=V(s*6.5,35,0);const[kn]=ik(hp,f.clone().add(V(0,10,-2)),14,14,V(s*.2,0,1))
      this.legs[i][0].set(hp,kn,5.6,5);this.legs[i][1].set(kn,f.clone().add(V(0,10,-2)),5,4.6);this.boots[i].position.copy(f);this.boots[i].rotation.y=s*.35
      this.ends??=[];this.ends[i]=en}
    // 斗篷：钉在双手和后颈的布
    const p=this.p,o=this.o,h=1/120;this.acc=(this.acc||0)+Math.min(dt,.05);let first=true
    while(this.acc>=h){this.acc-=h
      const ax=-(acc[0]*cy)*(first?.9:0),az=(acc[0]*sy)*(first?.9:0),ay=-acc[1]*(first?.6:0);first=false
      for(let k=0;k<p.length;k+=3){const j=(k/3/NU|0)/(NV-1);const wx=S(t*1.9+p[k+1]*.06+p[k]*.03)*26*j,wz=(S(t*2.3+p[k]*.05)*30-op*26)*j
        if(op>.5){const i=k/3%NU,u=i/(NU-1)*2-1,g=.026*(j>0?1:0),y0=mix(66,74,Math.abs(u))-j*CH;const tx=u*CW*.5*(1+.1*j),tz=mix(-10,2,Math.abs(u));const gx=(tx-p[k])*g,gy=(y0-p[k+1])*g,gz=(tz-p[k+2])*g;p[k]+=gx;p[k+1]+=gy;p[k+2]+=gz;o[k]+=gx*.8;o[k+1]+=gy*.8;o[k+2]+=gz*.8}
        const a=[ax+(wx)*h,ay-430*h,az+wz*h];for(let q=0;q<3;q++){const v=(p[k+q]-o[k+q])*.972;o[k+q]=p[k+q];p[k+q]+=v+a[q]*h}}
      for(let it=0;it<(op>.1||this.sword.visible?6:3);it++){
        for(let j=0;j<NV;j++){const rw=CW/(NU-1)*(1+.38*j/(NV-1));for(let i=0;i<NU;i++){const k=(j*NU+i)*3
          if(i<NU-1)con(p,k,k+3,rw);if(j<NV-1)con(p,k,k+NU*3,CH/(NV-1))
          if(i<NU-2)con(p,k,k+6,rw*2,.12)}}
        for(let k=0;k<p.length;k+=3){const y=p[k+1];if(y<1){p[k+1]=1;o[k]=mix(o[k],p[k],.4)}
          if(y>8&&y<68&&(op<.5||p[k+2]<-2)){const rx=this.kind==='knight'?(y<34?15:15.5):mix(20,13,cl(y/62,0,1)),rz=this.kind==='knight'?12.5:mix(19,11,cl(y/62,0,1)),q=len(p[k]/rx,p[k+2]/rz);if(q<1&&q>.01){p[k]/=q;p[k+2]/=q}}}
        const pin=(i,a)=>{const k=i*3;p[k]=a.x;p[k+1]=a.y;p[k+2]=a.z}
        if(this.grip[0])pin(0,this.ends[0]);if(this.grip[1])pin(NU-1,this.ends[1])
        const c=(NU-1)/2;for(const d of[-2,-1,0,1,2])pin(c+d,V(d*4.4,66+br-Math.abs(d)*.8,-7+Math.abs(d)*1.2))
      }}
    const ga=this.cloth.attributes;ga.position.array.set(p);ga.position.needsUpdate=true;normals(this.cloth)
    const tp=this.trim.geometry.attributes.position.array;for(let i=0;i<NU;i++){const a=((NV-1)*NU+i)*3,b=((NV-2)*NU+i)*3;for(let q=0;q<3;q++){tp[i*3+q]=mix(p[a+q],p[b+q],.55);tp[(NU+i)*3+q]=p[a+q]+(p[a+q]-p[b+q])*.12}}
    const ta=this.trim.geometry;ta.attributes.position.needsUpdate=true;normals(ta)
    if(this.plume){const a=this.head.localToWorld(V(0,18,-2));R.updateMatrixWorld();const base=R.worldToLocal(this.head.localToWorld(V(0,19,-3)))
      this.plume.forEach((q,i)=>{const v=q.p.clone().sub(q.o).multiplyScalar(.9);q.o.copy(q.p);q.p.add(v);q.p.x-=acc[0]*cy*.0016*i;q.p.z+=acc[0]*sy*.0016*i;const go=base.clone().add(V(S(t*2.6-i*.6)*i*.55,[0,5,8,8,5,-1,-7][i]+S(t*2.2-i*.5)*.8,-[0,2,7,13,18,21,22][i]));q.p.lerp(go,cl(.28-i*.02,.1,.4)*Math.min(1,dt*60));this.pm[i].position.copy(q.p)})}
    if(this.sword.visible){const e=this.ends[this.sh??0];this.sword.position.copy(e);this.sword.rotation.set(...(this.sr||[0,0,0]))}
  }
}
function con(p,a,b,r,s=.5){const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],l=Math.sqrt(x*x+y*y+z*z)||1e-4,d=(l-r)/l*s;p[a]+=x*d;p[a+1]+=y*d;p[a+2]+=z*d;p[b]-=x*d;p[b+1]-=y*d;p[b+2]-=z*d}

// ---------- 史莱姆 ----------
const SU=46,SV=24
const CROWN=()=>geo('crown',()=>mesh((x,y,z)=>{const r=len(x,z),a=Math.atan2(z,x),R=13+y*.22;let s=[Math.abs(r-R)-1.5,M('gold')];const h=6+Math.max(0,K(a*5))*10;s[0]=Math.max(s[0],y-h,-y);
  let band=[tor(x,y-1.5,z,13.3,2.1),M('gold')],out=[s,band,[ell(x,y-5,z,12.5,10,12.5),M('red')]]
  for(let i=0;i<5;i++){const b=i*2*PI/5;out.push([sph(x-K(b)*(17),y-17.5,z-S(b)*(17),2.5),M('gold')])}
  for(const b of[PI/2,PI/2-.9,PI/2+.9])out.push([ell(x-K(b)*14.6,y-4.4,z-S(b)*14.6,2.2,2.8,2.2),b===PI/2?M('glowC'):M('glowR')])
  out[0][0]*=.8;return U(...out)},[-22,-4,-22],[22,22,22],1))
export class Slime{
  constructor(uid){
    this.root=new THREE.Group();this.flash={value:0};this.dim={value:0};this.clear={value:0}
    const J=['#2c1258','#6a35c9','#a561f0','#dfa6ff','#fff0ff'].map(h=>{const a=rgb(h);return V(a[0]/255,a[1]/255,a[2]/255)})
    this.g=grid(SU,SV,0,true);this.mat=jelly({jc:{value:J},clear0:this.clear,flash:this.flash,dim:this.dim,baseY:{value:0},topY:{value:100}})
    this.shell=P(this.g,this.mat);this.crown=P(CROWN(),solid(uid*16+1,{flash:this.flash,dim:this.dim}))
    this.w=new Sp(38,110,11);this.h=new Sp(50,130,10);this.sq=new Sp(1,210,9);this.bx=new Sp(0,120,7);this.open=new Sp(0,70,14)
    this.cy=new Sp(80,300,1.2);this.cx=new Sp(0,200,11);this.cr=new Sp(0,120,7)
    this.waves=[];this.x=0;this.y=0;this.z=0;this.px=0;this.t=0;this.look=V(1,0);this.blink=2;this.mouth=0;this.hurt=0;this.size=1
  }
  hit(dir,pow){this.waves.push({t:0,a:pow,d:dir})}
  r(v){ // v:0 底 →1 顶，返回 [半径比例, 高度比例]
const a0=-.62,a=a0+v*(PI/2-a0),s0=S(a0);return[Math.pow(Math.max(K(a),0),.78)+.03*Math.exp(-v*26),(S(a)-s0)/(1-s0)]}
  update(dt){
    this.t+=dt;const t=this.t,op=this.open.step(dt);const br=S(t*2.2)
    this.w.step(dt);this.h.step(dt);this.sq.step(dt);this.bx.step(dt)
    const vx=(this.x-this.px)/Math.max(dt,.001);this.px=this.x;const ax=vx-(this.ov||0);this.ov=vx;this.bx.v-=ax*.55
    const sq=this.sq.x*(1+br*.018),H=this.h.x*sq,W=this.w.x/Math.sqrt(Math.max(sq,.35))
    this.H=H;this.W=W;for(const w of this.waves)w.t+=dt;this.waves=this.waves.filter(w=>w.t<1.1)
    const p=this.g.attributes.position.array,X=Math.round(this.x)
    for(let j=0;j<SV;j++){const v=j/(SV-1),[r,y]=this.r(v);for(let i=0;i<SU;i++){const a=i/SU*2*PI,cx=K(a),cz=S(a);let R=r*(1+.035*S(a*3+t*1.3+v*4)*(1-v)+.02*S(a*5-t*1.7+v*7))
      if(v<.16)R*=1+(1-v/.16)*(.05*S(a*7+1)+.05*S(a*4+2.3))
      let yy=y
      for(const w of this.waves){const ph=v*9-w.t*17,e=Math.exp(-w.t*4)*w.a;R+=S(ph)*e*.05*(.3+cx*w.d*.7+.5);yy+=K(ph)*e*.03*v}
      const k=(j*SU+i)*3;p[k]=X+cx*R*W+this.bx.x*v*v;p[k+1]=this.y+Math.max(0,yy*H);p[k+2]=this.z+cz*R*W*.62}}
    this.g.attributes.position.needsUpdate=true;normals(this.g);this.mat.uniforms.baseY.value=this.y;this.mat.uniforms.topY.value=this.y+H
    this.clear.value=cl(op,0,1)
    this.cy.t=this.y+H-5*this.size;this.cx.t=this.bx.x*.9;if(this.cy.x<this.cy.t-1){this.cy.x=this.cy.t-1;this.cy.v=Math.max(this.cy.v,(this.cy.t-(this.ocy??this.cy.t))/Math.max(dt,.001)*.8)}this.cy.v=Math.min(this.cy.v,190);this.ocy=this.cy.t
    this.cy.k=0;this.cy.v-=620*dt;if(this.cy.x<=this.cy.t&&this.cy.v<0)this.cy.v*=-.28;this.cy.step(dt);this.cy.x=Math.max(this.cy.x,this.cy.t-1)
    this.cx.step(dt);this.cr.t=-this.bx.x*.008-.1;this.cr.step(dt)
    const cs=mix(.72,1.18,cl((this.w.x-38)/38,0,1))*this.size;this.crown.position.set(X+this.cx.x-2,this.cy.x,this.z);this.crown.rotation.set(.12,t*.0+.3,this.cr.x);this.crown.scale.setScalar(cs)
    this.blink-=dt;if(this.blink<-.13)this.blink=2+((t*7.3)%3)
  }
  at(u,v,z=.5){return V(this.x+u*this.W+this.bx.x*v*v,this.y+v*this.H,this.z+z*this.W*.5)}
}

// ---------- 树精 ----------
const TRUNK=()=>geo('trunk',()=>mesh((x,y,z)=>{const a=Math.atan2(z,x);let d=cap(x,y,z,[0,10,0],[1,52,0],15+S(a*5+y*.05)*1.1,12);for(const[i,q]of[[0,.3],[1,2.1],[2,3.6],[3,5.1],[4,1.2]])d=sm(d,cap(x,y,z,[K(q)*8,10,S(q)*6],[K(q)*21,1,S(q)*15],6,2.6),5)
  let m=M('bark');if(Math.abs(((a*4+S(y*.16)*.8)%1+1)%1-.5)<.12&&z>-4)d+=.9
  if(z>4){const e=ell(Math.abs(x-1)-6,y-38,0,3.6,4.2,1);if(e<0){d+=2;m=M('dark');if(ell(Math.abs(x-1)-6,y-37.5,0,2,2.6,1)<0){d-=1.6;m=M('glowY')}}
    const q=ell(x-1,y-25+Math.abs(x-1)*.35,0,7,3.4,1);if(q<0){d+=3;m=M('dark')}
    const n=ell(x-1,y-32,z-13,2.6,4,4);d=sm(d,n,2)}
  return[d*.85,m]},[-27,-3,-20],[28,68,20],1.1))
const HOLLOW=()=>geo('hollow',()=>mesh((x,y,z)=>{const a=Math.atan2(z,x);let d=ell(x,y-45,z,61+S(a*7+y*.05)*1.4,58,34);d=Math.max(d,-(y-1));for(const q of[-.1,.75,1.5,2.35,3.25])d=sm(d,cap(x,y,z,[K(q)*44,12,S(q)*24],[K(q)*72,1,S(q)*38],9,3),6)
  let m=M('bark');const e0=ell(x,y-39,z-34,53,35,31);if(Math.abs(((a*5+S(y*.13)*.7)%1+1)%1-.5)<.1&&z>-4&&e0>4)d+=1.1
  if(z>0){if(e0<0){d=Math.max(d,-e0);m=z<22?M('dark'):M('leather')}else if(e0<4.5){d=Math.max(sm(d,Math.abs(e0-1)-1.5,3),-e0);m=M('leather')}}
  if(z>8){const ex=Math.abs(x-2)-13,e=ell(ex,y-85,0,5,5.6,1);if(e<0){d+=2;m=M('dark');if(ell(ex,y-84.4,0,2.9,3.7,1)<0){d-=1.6;m=M('glowY')}}const br=box(ex+(y-93)*-.2,y-93.5+ex*.28*(x>2?-1:-1),z-20,7,1.6,8,1);d=sm(d,br,1.5)}
  return[d*.8,m]},[-82,-3,-42],[82,102,46],1.5))
const LEAF=i=>geo('leaf'+i,()=>{const R=[17,15,15,13,13,11,12][i];return mesh((x,y,z)=>{let d=sph(x,y,z,R);const a=S(x*.55+i)*S(y*.55+i*2)*S(z*.55);d-=a*2.6;return[d*.8,M('leaf')]},[-R-4,-R-4,-R-4],[R+4,R+4,R+4],1.5)})
export class Treant{
  constructor(uid){this.root=new THREE.Group();this.flash={value:0};this.dim={value:0};const mt=p=>solid(uid*16+p,{flash:this.flash,dim:this.dim});this.trunk=P(TRUNK(),mt(1))
    this.lv=[[0,80,0],[-17,72,2],[18,73,1],[-9,92,-3],[11,91,-2],[-27,62,0],[27,62,-2]].map((q,i)=>{const o=P(LEAF(i),mt(2+(i%3)));o.b=V(...q);o.s=[new Sp(0,70,5),new Sp(0,90,6)];return o})
    this.arm=[0,1].map(i=>[limb(4,'bark',mt(6+i)),limb(3.4,'bark',mt(6+i)),...[0,1,2].map(()=>limb(1.8,'bark',mt(6+i)))])
    this.big=P(HOLLOW(),mt(1));this.big.visible=false;this.open=new Sp(0,95,11);this.bx=new Sp(0,120,7);this.hurt=0;this.W=70;this.H=118;this.root.add(this.big,this.trunk,...this.lv,...this.arm.flat());this.sc=new Sp(.62,120,15);this.sq=new Sp(1,200,10);this.x=this.y=this.z=this.px=0;this.t=2;this.yaw=new Sp(.55,80,14)}
  top(){return V(0,108,0)}
  hit(d,p){this.sq.v-=p*1.4;this.lv.forEach(o=>o.s[0].v+=d*p*26)}
  at(u,v,z=0){return V(this.x+u*this.W+this.bx.x*v,this.y+v*this.H,this.z)}
  update(dt){this.t+=dt;const t=this.t,s=this.sc.step(dt),q=this.sq.step(dt)*(1+S(t*1.8)*.012),w=1/Math.sqrt(q);const vx=(this.x-this.px)/Math.max(dt,.001);this.px=this.x;const ax=vx-(this.ov||0);this.ov=vx
    this.root.position.set(Math.round(this.x),this.y,this.z);this.root.scale.set(s*w,s*q,s*w);this.root.rotation.set(0,this.yaw.step(dt),S(t*1.1)*.018-this.bx.step(dt)*.006);const op=this.open.step(dt),f=cl(op,0,1.25);this.big.visible=op>.4;this.trunk.visible=!this.big.visible;this.big.scale.set(mix(.3,1,f),mix(.7,1,f),mix(.55,1,f));this.trunk.scale.x=1+f*1.2
    this.lv.forEach((o,i)=>{o.s[0].v-=ax*.12;o.s[1].v+=(q-1)*30;const a=o.s[0].step(dt),b=o.s[1].step(dt);o.scale.setScalar(1+f*.55);o.position.set(o.b.x*(1+f*1.25)+a*(.5+i*.1)+S(t*1.3+i)*1.3,o.b.y+f*(28-(o.b.y-72)*.35)+b+S(t*1.7+i*1.9)*1.2,o.b.z-f*8);o.rotation.z=S(t*1.2+i)*.06})
    for(const i of[0,1]){const d=i?1:-1,sh=V(d*mix(13,55,f),mix(46,50,f),2),h=V(d*(mix(27,74,f)+S(t*1.4+i)*1.5),mix(26,30,f)+S(t*1.8+i*2)*2.5,9),[el,en]=ik(sh,h,15,17,V(d,-.2,-.4)),A=this.arm[i];A[0].set(sh,el,4.6,3.6);A[1].set(el,en,3.6,3.4);[-1,0,1].forEach((f,k)=>A[2+k].set(en,en.clone().add(V(f*4+d,-7-(f?0:1.5),3)),2.2,1.2))}}
}
// ---------- 电鳗 ----------
const EH=()=>geo('eelh',()=>mesh((x,y,z)=>{let up=sm(ell(x,y-2,z-4,9.5,7.5,15),ell(x,y-1,z+7,9.5,9,9),4),lo=ell(x,y+6.5-z*-.18,z-3,7.5,3.2,12);let m=M('blue');if(y<-1)m=M('belly');
  const e=sph(Math.abs(x)-7.2,y-5.5,z-4,3.3);const e2=sph(Math.abs(x)-8.6,y-5.6,z-5.6,2.3);const fin=Math.max(ell(x,y-9-(-z)*.5,z+6,1.6,9,9),-(y-2));const ear=ell(Math.abs(x)-13,y+1,z+7,7,5,2)
  let o=U([up,m],[lo,M('belly')],[e,M('glowY')],[e2,M('eye')],[fin,M('glowY')],[ear*.8,M('glowY')]);return o},[-22,-12,-18],[22,22,22],1))
export class Eel{
  constructor(uid){this.root=new THREE.Group();this.flash={value:0};this.dim={value:0};const mt=p=>solid(uid*16+p,{flash:this.flash,dim:this.dim});this.N=44;this.R=12;this.g=grid(this.R,this.N,M('blue'),true);
    const m=this.g.attributes.m.array;for(let j=0;j<this.N;j++)for(let i=0;i<this.R;i++){const a=i/this.R;m[j*this.R+i]=a>.08&&a<.42?M('belly'):(j%7<2&&j<40?M('glowY'):M('blue'))}
    this.tube=P(this.g,mt(1));this.head=P(EH(),mt(2));this.root.add(this.tube,this.head);this.sc=new Sp(.62,120,15);this.sq=new Sp(1,200,10);this.x=this.y=this.z=this.px=0;this.t=1;this.lg=new Sp(0,60,6);this.open=new Sp(0,70,11);this.bx=new Sp(0,120,7);this.hurt=0;this.W=72;this.H=118;this.yaw=new Sp(.35,80,14)}
  top(){return V(4,92,0)}
  hit(d,p){this.sq.v-=p*1.2;this.lg.v+=d*p*30}
  at(u,v,z=0){return V(this.x+u*this.W+this.bx.x*v,this.y+v*this.H,this.z)}
  curve(s){const f=this.open.x;const a=this.c0(s);if(f<.01)return a;const t=this.t,q=-.62-s*4.95,w=1+.03*S(t*2.2-s*9);const b=V(K(q)*64*w+this.lg.x*.3*s,57+S(q)*49*w,S(s*6)*5+(s>.9?(s-.9)*90:0));return a.lerp(b,cl(f,0,1.15))}
  c0(s){const t=this.t; // 0 尾 1 头
    if(s<.5){const a=-PI*.35+s/.5*PI*2.05,r=mix(25,17,s/.5);return V(K(a)*r,7+s*10,S(a)*r*.75)}
    const q=(s-.5)/.5;const b=V(K(-PI*.35+PI*2.05)*17,12,S(-PI*.35+PI*2.05)*12.7);const sw=S(t*2-q*3.2);return V(mix(b.x,2,Math.min(1,q*2))+S(q*PI*1.5)*-13+sw*3.4*q+this.lg.x*q*q,mix(12,76,Math.pow(q,.85)),mix(b.z,8,Math.min(1,q*1.6))+K(t*1.4-q*3)*2*q)}
  update(dt){this.t+=dt;const s=this.sc.step(dt),q=this.sq.step(dt)*(1+S(this.t*2)*.01),w=1/Math.sqrt(q);const vx=(this.x-this.px)/Math.max(dt,.001);this.px=this.x;this.lg.v-=(vx-(this.ov||0))*.3;this.ov=vx;this.lg.step(dt);this.open.step(dt);this.bx.step(dt)
    this.root.position.set(Math.round(this.x),this.y,this.z);this.root.scale.set(s*w,s*q,s*w);this.root.rotation.y=this.yaw.step(dt)
    const p=this.g.attributes.position.array;let up=V(0,0,1)
    for(let j=0;j<this.N;j++){const u=j/(this.N-1),c=this.curve(u),d=this.curve(Math.min(1,u+.01)).sub(this.curve(Math.max(0,u-.01))).normalize();const f=V(0,0,1).addScaledVector(d,-d.z);if(f.length()<.1)f.set(1,0,0);f.normalize();const b=f.clone().cross(d);const r=Math.min(1,u*5+.12)*mix(8.2,7,u)*(1+cl(this.open.x,0,1)*.18)
      for(let i=0;i<this.R;i++){const a=i/this.R*2*PI,k=(j*this.R+i)*3,A=K(a)*r,B=S(a)*r;p[k]=c.x+b.x*A+f.x*B;p[k+1]=c.y+b.y*A+f.y*B;p[k+2]=c.z+b.z*A+f.z*B}}
    this.g.attributes.position.needsUpdate=true;normals(this.g)
    const e=this.curve(1);this.head.position.set(e.x,e.y+3,e.z+3);this.head.rotation.set(.1+S(this.t*2)*.08,.55+S(this.t*.9)*.12,0)}
}
