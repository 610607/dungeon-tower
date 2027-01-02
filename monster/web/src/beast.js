// 魔物：手绘部件 + 软体
import * as THREE from 'three'
import {normals,V,len,cl,mix,mesh,ell,grid,M} from './sdf.js'
import {solid,jelly} from './render.js'
import {rgb} from './pal.js'
import {Kit} from './paper.js'
import {Sp} from './models.js'
const S=Math.sin,K=Math.cos,PI=Math.PI,SU=46,SV=26
export class Slime{
  constructor(uid){
    this.root=new THREE.Group();this.flash={value:0};this.dim={value:0};this.clear={value:0}
    const J=['#32244e','#59448a','#7d65b4','#a48fd2','#cfc2ea'].map(h=>{const a=rgb(h);return V(a[0]/255,a[1]/255,a[2]/255)})
    this.g=grid(SU,SV,0,true);this.mat=jelly({jc:{value:J},clear0:this.clear,flash:this.flash,dim:this.dim,baseY:{value:0},topY:{value:100},tm:this.tm={value:0}})
    const P=m=>{const o=new THREE.Mesh(this.g,m);o.frustumCulled=false;return o};this.shell=P(this.mat)
    const k=new Kit('slime',uid,this.flash,this.dim);this.crown=k.part('crown',.5,.93,{b:7});this.ml=k.part('ml',.9,.2,{b:5});this.mr=k.part('mr',.1,.2,{b:5});this.eyes=k.part('eyes',.5,.5,{b:0,cut:.5});this.mouth=k.part('mouth',.5,.2,{b:0,cut:.5})
    this.root.add(this.crown,this.ml,this.mr,this.eyes,this.mouth)
    this.w=new Sp(38,110,11);this.h=new Sp(50,130,10);this.sq=new Sp(1,210,9);this.bx=new Sp(0,120,7);this.open=new Sp(0,70,14);this.sc=new Sp(1,120,15)
    this.cy=new Sp(80,300,1.2);this.cx=new Sp(0,200,11);this.cr=new Sp(0,120,7);this.ma=[new Sp(0,110,7),new Sp(0,110,7)]
    this.waves=[];this.x=this.y=this.z=this.px=0;this.t=0;this.blink=2;this.hurt=0;this.grin=0}
  hit(dir,pow){this.waves.push({t:0,a:pow,d:dir});this.ma.forEach(m=>m.v+=pow*3)}
  r(v){const a0=-.62,a=a0+v*(PI/2-a0),s0=S(a0);return[Math.pow(Math.max(K(a),0),.72)+.05*Math.exp(-v*26),(S(a)-s0)/(1-s0)]}
  update(dt){
    this.t+=dt;const t=this.t,op=this.open.step(dt),br=S(t*2.2);this.tm.value=t
    this.w.step(dt);this.h.step(dt);this.sq.step(dt);this.bx.step(dt)
    const vx=(this.x-this.px)/Math.max(dt,.001);this.px=this.x;const ax=vx-(this.ov||0);this.ov=vx;this.bx.v-=ax*.55;this.ma.forEach(m=>m.v-=ax*.02)
    const sq=this.sq.x*(1+br*.018),H=this.h.x*sq,W=this.w.x/Math.sqrt(Math.max(sq,.35));this.H=H;this.W=W;for(const w of this.waves)w.t+=dt;this.waves=this.waves.filter(w=>w.t<1.1)
    const p=this.g.attributes.position.array,X=Math.round(this.x)
    for(let j=0;j<SV;j++){const v=j/(SV-1),[r,y]=this.r(v);for(let i=0;i<SU;i++){const a=i/SU*2*PI,cx=K(a),cz=S(a);let R=r*(1+.035*S(a*3+t*1.3+v*4)*(1-v)+.02*S(a*5-t*1.7+v*7));if(v<.16)R*=1+(1-v/.16)*(.05*S(a*7+1)+.06*S(a*4+2.3));let yy=y
      for(const w of this.waves){const ph=v*9-w.t*17,e=Math.exp(-w.t*4)*w.a;R+=S(ph)*e*.05*(.3+cx*w.d*.7+.5);yy+=K(ph)*e*.03*v}
      const k=(j*SU+i)*3;p[k]=X+cx*R*W+this.bx.x*v*v;p[k+1]=this.y+Math.max(0,yy*H);p[k+2]=this.z+cz*R*W*.62}}
    this.g.attributes.position.needsUpdate=true;normals(this.g);this.mat.uniforms.baseY.value=this.y;this.mat.uniforms.topY.value=this.y+H;this.clear.value=cl(op,0,1)
    const f=cl((this.w.x-38)/50,0,1),fr=W*.62
    this.cy.t=this.y+H-mix(7,10,f);this.cx.t=this.bx.x*.9;if(this.cy.x<this.cy.t-1){this.cy.x=this.cy.t-1;this.cy.v=Math.max(this.cy.v,(this.cy.t-(this.ocy??this.cy.t))/Math.max(dt,.001)*.8)}this.cy.v=Math.min(this.cy.v,190);this.ocy=this.cy.t
    this.cy.k=0;this.cy.v-=620*dt;if(this.cy.x<=this.cy.t&&this.cy.v<0)this.cy.v*=-.28;this.cy.step(dt);this.cy.x=cl(this.cy.x,this.cy.t-1,this.cy.t+20);this.cx.step(dt);this.cr.t=-this.bx.x*.008;this.cr.step(dt)
    const cs=mix(.62,1,f);this.crown.position.set(X+this.cx.x,this.cy.x+fr*.3,this.z+fr);this.crown.rotation.z=this.cr.x;this.crown.scale.setScalar(cs)
    // 披风两片：平时裹在身前两侧，展开时退到身侧
    ;[this.ml,this.mr].forEach((m,i)=>{const s=i?1:-1,q=this.ma[i];q.step(dt);const c=this.at(s*mix(.5,.93,f),mix(.66,.6,f),0),sc=mix(.6,.8,f);m.scale.set(sc,sc*(1+q.x*.02),sc);m.position.set(c.x,c.y+fr*mix(.3,-.05,f),this.z+mix(fr+4,-6,f));m.rotation.z=s*(mix(-.05,.1,f)+q.x*.05+S(t*1.9+i)*.02);m.bend((x,y)=>{const d=cl(-y/46,0,1);return[S(t*2+y*.08+i)*d*1.6+this.bx.x*.1*d,0]})})
    const fc=this.at(mix(.12,.06,f),mix(.6,.885,f),0),b=this.blink<0,hu=this.hurt>0,es=mix(.62,1,f);this.eyes.position.set(fc.x,fc.y+(fr+6)*.3,this.z+fr+6);this.eyes.scale.set(es,es*(b?.15:hu?.45:1),1);this.mouth.position.set(fc.x+1,fc.y-4*es+(fr+6)*.3,this.z+fr+6);const gr=this.grin=mix(this.grin,this.hurt>0||this.ang?1:.62,cl(dt*12,0,1));this.mouth.scale.set(es*.85,es*gr,1)
    this.blink-=dt;if(this.blink<-.13)this.blink=2+((t*7.3)%3)}
  at(u,v,z=.5){return V(this.x+u*this.W+this.bx.x*v*v,this.y+v*this.H,this.z+z*this.W*.5)}
}
const unit=(o,uid,k)=>{o.root=new THREE.Group();o.flash={value:0};o.dim={value:0};o.kit=new Kit(k,uid,o.flash,o.dim);o.open=new Sp(0,80,11);o.bx=new Sp(0,120,7);o.sc=new Sp(.62,120,15);o.sq=new Sp(1,200,10);o.lg=new Sp(0,60,6);o.hurt=0;o.x=o.y=o.z=o.px=0}
const base=(o,dt)=>{o.t+=dt;const s=o.sc.step(dt),q=o.sq.step(dt)*(1+S(o.t*1.9)*.012),w=1/Math.sqrt(q);const vx=(o.x-o.px)/Math.max(dt,.001);o.px=o.x;const ax=vx-(o.ov||0);o.ov=vx;o.lg.v-=ax*.3;o.lg.step(dt);o.open.step(dt);o.bx.step(dt);o.root.position.set(Math.round(o.x),o.y,o.z);o.root.scale.set(s*w,s*q,s*w);o.root.rotation.set(0,S(o.t*.6)*.04,-o.bx.x*.004);return[s,q,ax]}
export class Treant{
  constructor(uid){unit(this,uid,'treant');this.t=2;const k=this.kit;this.W=72;this.H=112
    this.tl=k.part('tl',.72,.98,{b:5,n:6,ny:8});this.tr=k.part('tr',.22,.98,{b:5,n:6,ny:8});this.face=k.part('face',.56,.98,{b:7,n:6,ny:8});this.arm=[0,1].map(i=>k.part('arm',.25,.08,{a0:.08,a1:.92,flip:i===0}))
    this.hole=new THREE.Mesh(mesh((x,y,z)=>{const a=Math.atan2(y,x);return[ell(x,y,z,66+S(a*9)*1.5,58+S(a*7)*1.5,6)*.8,M('ink')]},[-72,-64,-9],[72,64,9],2.2),solid(uid*16+.25,{flash:this.flash,dim:this.dim,add:-2}));this.hole.frustumCulled=false
    const L=[['l2',-44,112,-14,.9],['l2',44,110,-14,.95],['l1',0,136,-12,.95],['l0',-30,130,18,.8],['l3',32,122,20,1.05],['l1',30,140,-16,.8],['l3',-50,104,16,.85],['l0',16,146,15,.62]];this.lv=L.map(([n,x,y,z,s],i)=>{const o=k.part(n,.5,n==='l1'?.32:.5,{b:6,n:6,ny:6});o.b=[x,y,z,s];o.s=[new Sp(0,70,5),new Sp(0,90,6)];this.root.add(o);return o})
    this.root.add(this.hole,this.tl,this.tr,this.face,...this.arm)}
  top(){return V(0,150,0)}
  hit(d,p){this.sq.v-=p*1.2;this.lv.forEach(o=>o.s[0].v+=d*p*26)}
  at(u,v,z=0){const s=this.sc.x;return V(this.x+u*this.W*s+this.bx.x*v,this.y+v*this.H*s*this.sq.x,this.z)}
  update(dt){const[s,q,ax]=base(this,dt),t=this.t,f=cl(this.open.x,0,1.15),sw=S(t*1.1)*1.2
    this.hole.visible=f>.12;this.hole.position.set(0,57*f,-6);this.hole.scale.set(mix(.2,.98,f),f*.98,1)
    this.tl.position.set(mix(-8,-56,f),0,6);this.tr.position.set(mix(10,58,f),0,5);const bd=s=>(x,y)=>{const d=cl(y/100,0,1);return[s*-f*20*d*d+sw*d+this.bx.x*.1*d,f*10*d]};this.tl.bend(bd(-1));this.tr.bend(bd(1))
    this.face.position.set(mix(1,0,f)+sw*.8,mix(34,92,f)+S(t*1.9)*.8,12);this.face.rotation.z=S(t*.9)*.02+this.lg.x*.004;const fs=mix(.95,.8,f);this.face.scale.set(fs*mix(1,1.3,f),fs,1)
    this.lv.forEach((o,i)=>{o.s[0].v-=ax*.1;o.s[1].v+=(q-1)*30;const a=o.s[0].step(dt),b=o.s[1].step(dt),[x,y,z,sc]=o.b;o.scale.setScalar(sc);o.position.set(x*(1+f*.55)+a*(.5+i*.08)+S(t*1.3+i)*1.3,y+f*(y>120?14:-2)+b+S(t*1.7+i*1.9),z);o.rotation.z=S(t*1.2+i)*.03+a*.006;o.bend((X,Y)=>{const d=cl(-Y/40,0,1);return[S(t*1.8+X*.07+i)*.8+S(t*2.2+i-Y*.06)*d*2.4-a*.06*d*Y*.1,S(t*2.3+X*.09+i*2)*.7]})})
    for(const i of[0,1]){const d=i?1:-1;this.arm[i].limb(V(d*mix(18,66,f),mix(74,84,f),14),V(d*(mix(38,86,f)+S(t*1.4+i)*1.5),mix(28,36,f)+S(t*1.8+i*2)*2.5,14))}}
}
const EN=56
export class Eel{
  constructor(uid){unit(this,uid,'eel');this.t=1;const k=this.kit;this.W=80;this.H=132;this.head=k.part('head',.14,.56,{b:5,n:10,ny:8});this.tail=k.part('tail',.05,.52,{b:2,n:6,ny:6,flip:1})
    const r=k.a.r.body,g=this.g=new THREE.BufferGeometry(),n=EN*3;g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('tr',new THREE.BufferAttribute(this.tr=new Float32Array(n*4),4));g.setAttribute('sh',new THREE.BufferAttribute(new Float32Array(n),1));this.R=r
    const I=[];for(let j=0;j<EN-1;j++)for(let i=0;i<2;i++){const a=j*3+i;I.push(a,a+1,a+3,a+1,a+4,a+3)}g.setIndex(I)
    const m=k.mat({cut:.5}).clone();m.uniforms={...k.mat({cut:.5}).uniforms,rb:{value:new THREE.Vector4(...r.slice(0,4))}};m.fragmentShader=m.fragmentShader.replace('vec2 u=uv0;','vec2 u=uv0;u.x=(rb.x+mod(u.x*ts.x,rb.z))/ts.x;')
      .replace('texture(t,u,-.55)','textureGrad(t,u,dFdx(uv0)*.68,dFdy(uv0)*.68)');this.tube=new THREE.Mesh(g,m);this.tube.frustumCulled=false;this.root.add(this.tube,this.head,this.tail)}
  top(){return V(4,120,0)}
  hit(d,p){this.sq.v-=p*1.2;this.lg.v+=d*p*30}
  at(u,v,z=0){const s=this.sc.x;return V(this.x+u*this.W*s+this.bx.x*v,this.y+v*this.H*s*this.sq.x,this.z)}
  curve(s){const f=cl(this.open.x,0,1.15),t=this.t,lg=this.lg.x
    const q=-.15-s*4.95,w=1+.022*S(t*2.2-s*9),b=[K(q)*80*w+lg*.3*s,72+S(q)*58*w]
    const q0=-.2-s*3.9,a=[K(q0)*(30-s*2)*(1+.05*S(t*2-s*7))-4+Math.max(0,s-.62)*46+lg*s*s*.8,44+S(q0)*(30)+s*s*18+S(t*2.1-s*5)*1.5]
    return V(mix(a[0],b[0],f),mix(a[1],b[1],f),s*10)}
  update(dt){base(this,dt);const p=this.g.attributes.position.array,N=this.g.attributes.normal.array,T=this.tr,r=this.R,t=this.t;let L=0,pc=null
    for(let j=0;j<EN;j++){const u=j/(EN-1),c=this.curve(u),d=this.curve(Math.min(1,u+.01)).sub(this.curve(Math.max(0,u-.01)));const l=Math.hypot(d.x,d.y)||1,nx=d.y/l,ny=-d.x/l;if(pc)L+=Math.hypot(c.x-pc.x,c.y-pc.y);pc=c
      const w=34*mix(.34,1,Math.min(1,u*3.2))*(1+.04*S(t*3-u*14)),o=[-.62,-.1,.38]
      for(let i=0;i<3;i++){const k=(j*3+i),e=-o[i]*w;p[k*3]=c.x-nx*e;p[k*3+1]=c.y-ny*e;p[k*3+2]=c.z;const z=[.55,0,-.55][i];N[k*3]=nx*-z;N[k*3+1]=ny*-z;N[k*3+2]=.8;T[k*4]=r[0]+L*(r[2]/r[4]);T[k*4+1]=r[1]+[.0,.52,1][i]*r[3]}
      if(j===0){this.tail.position.set(c.x,c.y,c.z-1);this.tail.rotation.z=Math.atan2(d.y,d.x)+PI+PI+S(t*2.6)*.15;this.tail.scale.set(-.72,.72,1)}
      if(j===EN-1){this.head.position.set(c.x-d.x/l*6,c.y-d.y/l*6,16);this.head.rotation.z=mix(.0,-.12,cl(this.open.x,0,1))+S(t*1.3)*.05+this.lg.x*.004}}
    for(const k of['position','normal','tr'])this.g.attributes[k].needsUpdate=true
    this.head.bend((x,y)=>{const d=cl(-x/10+.2,0,1),h=cl((x-34)/30,0,1);return[S(t*3+y*.1)*d*1.2,S(t*2.6-x*.1)*h*3*(y>0?1:-.8)+S(t*2.4+x*.15)*d*1.4]})}
}

// 其余九种魔物：收起、展开各一张图，网格随呼吸、挥动和受击变形；两张图在弹起的一瞬间换
const BS={gargoyle:{e:1.6,r:.5},furnace:{e:.3,r:.25},yeti:{e:1.2,r:.9},jelly:{e:2.4,r:1.6,fl:1},thunderbird:{e:1.5,r:.6},myconid:{e:.7,r:.5},beetle:{e:1.1,r:.35},minotaur:{e:1.5,r:.6},skeleton:{e:2.2,r:1.3}}
export class Beast{
  constructor(kind,uid){unit(this,uid,kind);this.kind=kind;this.c=BS[kind];this.t=uid*1.3;const k=this.kit,r=k.a.r;this.A=k.part('rest',.5,1,{b:8,n:10,ny:10});this.B=k.part('open',.5,1,{b:5,n:16,ny:12});this.root.add(this.A,this.B);this.sc.x=this.sc.t=1;[this.rw,this.rh]=r.rest.slice(4);[this.ow,this.oh]=r.open.slice(4);this.W=this.ow/2;this.H=this.oh;this.pop=0}
  hit(d,p){this.sq.v-=p*1.2;this.lg.v+=d*p*34}
  at(u,v){return V(this.x+u*this.W,this.y+v*this.H*this.sq.x,this.z)}
  update(dt){const[,q,ax]=base(this,dt),t=this.t,c=this.c,f=cl(this.open.x,0,1.12),on=f>.5,lg=this.lg.x,hv=c.fl?(1-Math.min(1,f))*(6+S(t*1.7)*3)+Math.min(1,f)*(2+S(t*1.5)*1.5):0
    this.A.visible=!on;this.B.visible=on;this.root.position.y+=hv
    const a=1+Math.min(f,.5)*.9,b=mix(.5,1,cl((f-.42)/.58,0,1.15));this.mx=(this.mx||1)+(this.ms-(this.mx||1))*Math.min(1,dt*10);this.A.scale.set(a*this.mx,a*(1-f*.3)*this.mx,1);this.B.scale.set(b,mix(.62,1,cl((f-.42)/.58,0,1.12)),1)
    const W=this.rw/2,H=this.rh;if(!on)this.A.bend((x,y)=>{const e=Math.abs(x)/W,h=y/H;return[S(t*2.1+y*.07)*c.r*e*(1-h*.5)+lg*.14*h*h+(c.fl?S(t*2.3-y*.16+x*.05)*2.2*cl(.55-h,0,1):0),S(t*2+x*.03)*.9*h+(c.fl?S(t*2.6+x*.12)*1.2*(1-h):0)]})
    else{const W2=this.W,H2=this.H;this.B.bend((x,y)=>{const e=Math.abs(x)/W2,s=Math.sign(x),h=y/H2,g=e*e*e,low=cl(1-h*1.15,0,1);return[S(t*1.9+y*.045+s)*c.e*g*1.5+lg*.16*h+S(t*1.6+y*.06)*c.e*.5*low*e,S(t*1.9+x*.03)*.8*h+S(t*1.9-.8+s*.4)*c.e*1.3*g*h+S(t*2.2+x*.07)*c.e*.5*low+(h>.82&&e<.3?S(t*1.3)*.8:0)]})}}
}
// 统一的尺寸接口：半宽、身高、名字离头顶多高、器官的低位和高位、左右能摆多宽
const dim=(C,o)=>Object.defineProperties(C.prototype,Object.getOwnPropertyDescriptors(o))
dim(Slime,{hw(o){return o?76:27*(this.mid||1)},ht(o){return o?126:36*(this.mid||1)},lab:40,org:[33,81],rx:46,pose(o){this.w.t=this.hw(o);this.h.t=this.ht(o)}})
dim(Treant,{hw(o){return o?62:28*(this.mid||1)},ht(o){return o?146:42*(this.mid||1)},lab:15,org:[29,73],rx:40,pose(o){this.sc.t=o?.84:.37*(this.mid||1)}})
dim(Eel,{hw(o){return o?72:32*(this.mid||1)},ht(o){return o?119:45*(this.mid||1)},lab:15,org:[34,84],rx:44,pose(o){this.sc.t=o?.9:.4*(this.mid||1)}})
dim(Beast,{hw(o){return o?this.ow/2:this.rw/2*this.ms},ht(o){return o?this.oh:this.rh*this.ms},get ms(){return 1+((this.mid||1)-1)*.6},lab:14,rx:50,pose(){},get org(){return[this.oh*.26,this.oh*.64]}})
