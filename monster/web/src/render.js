import * as THREE from 'three'
import {RAMPS,RAMP_NAMES,rgb} from './pal.js'
import {V} from './sdf.js'
const c3=h=>{const a=rgb(h);return new THREE.Vector3(a[0]/255,a[1]/255,a[2]/255)}
const PITCH=.30
export const NL=4
const rampTex=(()=>{const d=new Uint8Array(5*32*4);RAMP_NAMES.forEach((n,j)=>RAMPS[n].forEach((h,i)=>{d.set([...rgb(h),255],(j*5+i)*4)}));const t=new THREE.DataTexture(d,5,32);t.needsUpdate=true;return t})()
export const shared={
  ramps:{value:rampTex},key:{value:V(-.42,.72,.55).normalize()},
  lp:{value:[...Array(NL)].map(()=>V())},lc:{value:[...Array(NL)].map(()=>V())},lr:{value:new Float32Array(NL)},li:{value:new Float32Array(NL)},
}
const LIGHT=`
uniform vec3 lp[${NL}];uniform vec3 lc[${NL}];uniform float lr[${NL}];uniform float li[${NL}];uniform vec3 key;uniform sampler2D ramps;
vec3 shade(int m,vec3 n,vec3 vn,vec3 w,float add){
  float d=dot(n,key)*.5+.5;
  float b=d*d*3.15+.38+add;
  float rim=step(vn.z,.42)*step(.05,vn.y+vn.x*-.2);b+=rim*.9;
  vec3 t=vec3(0.);float s=0.;
  for(int i=0;i<${NL};i++){vec3 L=lp[i]-w;float q=length(L);float a=clamp(1.-q/lr[i],0.,1.);float k=a*clamp(dot(n,L/q)*.75+.25,0.,1.)*li[i];k=floor(k*4.+.35)/4.;s+=k;t+=lc[i]*k;}
  int bi=int(clamp(floor(b+s*1.3),0.,4.));
  vec3 c=texelFetch(ramps,ivec2(bi,m),0).rgb;
  return min(c*(1.+t*.55)+t*.13,vec3(1.));
}`
const VS=`
in float m;flat out int vm;out vec3 vn;out vec3 wn;out vec3 wp;
void main(){vm=int(m+.5);vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;wn=normalize(mat3(modelMatrix)*normal);vn=normalize(mat3(viewMatrix)*wn);gl_Position=projectionMatrix*viewMatrix*w;}`
export const allMats=[]
export function solid(id,opt={}){
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,side:opt.two?THREE.DoubleSide:THREE.FrontSide,
    uniforms:{...shared,id:{value:id},back:{value:opt.back??-1},flash:opt.flash||{value:0},dim:opt.dim||{value:0},add:{value:opt.add||0}},
    vertexShader:VS,fragmentShader:`precision highp float;${LIGHT}
flat in int vm;in vec3 vn;in vec3 wn;in vec3 wp;uniform float id,back,flash,dim,add;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
void main(){float s=gl_FrontFacing?1.:-1.;int m=vm;if(s<0.&&back>=0.)m=int(back);
 vec3 c=shade(m,normalize(wn)*s,normalize(vn)*s,wp,add);
 c=mix(c,vec3(1.,.97,.9),flash);c=mix(c,c*vec3(.42,.45,.66),dim);
 o0=vec4(c,1.);o1=vec4(normalize(vn).xy*s,id,-(viewMatrix*vec4(wp,1.)).z);}`})
  allMats.push(m);return m
}
export function jelly(opt){
  return new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,uniforms:{...shared,...opt},vertexShader:VS,fragmentShader:`precision highp float;${LIGHT}
flat in int vm;in vec3 vn;in vec3 wn;in vec3 wp;uniform vec3 jc[5];uniform float clear0,flash,baseY,topY,dim,tm;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
float h1(float x){return fract(sin(x*12.9898)*43758.5453);}
void main(){vec3 n=normalize(vn);float f=1.-n.z;float y=(wp.y-baseY)/max(topY-baseY,1.);float H=topY-baseY;
 float k=f+(1.-smoothstep(0.,.14,y))*.35;float clear=clear0;
 // 头和肚子的分界：一圈往下淌的胶
 float X=floor(n.x*26.);float drip=.745-.055*h1(X)-.05*step(.72,h1(X+7.))*(.5+.5*sin(tm*1.3+X));bool head=y>drip;
 if(head)clear*=.12;
 vec3 c;float a;
 if(k>.86){c=mix(jc[2],jc[3],.35);a=.97;}else if(k>.72){c=jc[3];a=.97;}else if(k>.58){c=jc[2];a=mix(.95,.72,clear);}else if(k>.46){c=mix(jc[1],jc[2],.45);a=mix(.94,.86,clear);}else if(k>.34){c=mix(jc[1],jc[0],.45*clear);a=mix(.93,.84,clear);}else{c=mix(jc[1],jc[0],mix(.15,.8,clear));a=mix(.92,.84,clear);}
 if(head&&k<=.58){float g=dot(n,normalize(vec3(-.5,.6,.5)));c=g>.86?mix(jc[2],jc[3],.4):g>.62?jc[2]:g>.3?mix(jc[1],jc[2],.45):jc[1];a=max(a,.9);}
 if(clear0>.3&&!head&&y>drip-.016){c=jc[2];a=.95;}
 if(y<.11&&k<=.86){c=y<.05?jc[1]:mix(jc[1],jc[2],.5);a=max(a,.72);}
 vec3 L=normalize(vec3(-.5,.6,.62));float sp=dot(n,L);
 if(k>.62&&n.x<-.2&&n.y>.05){c=jc[3];a=1.;}
 if(sp>.965){c=jc[3];a=max(a,.85);}
 if(n.x>.5&&n.y<.35&&k>.3&&k<.5&&clear>.5){c=jc[2];a=.6;}
 vec3 t=vec3(0.);for(int i=0;i<${NL};i++){vec3 Q=lp[i]-wp;float q=length(Q);float z=clamp(1.-q/lr[i],0.,1.)*clamp(dot(normalize(wn),Q/q)*.8+.2,0.,1.)*li[i];z=floor(z*4.+.35)/4.;t+=lc[i]*z;a=min(1.,a+z*.10);}
 c=min(c*(1.+t*.5)+t*.22,vec3(1.));c=mix(c,vec3(1.,.96,1.),flash*.62);c=mix(c,c*vec3(.45,.48,.68),dim);
 o0=vec4(c*a,a);o1=vec4(n.xy,1.,-(viewMatrix*vec4(wp,1.)).z);}`})
}
const shadowMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{sl:{value:new THREE.Vector4(.42,1,-.25,0)}},vertexShader:`uniform vec4 sl;void main(){vec4 w=modelMatrix*vec4(position,1.);float y=max(w.y,0.);
 if(sl.w<.5)w.xyz+=-vec3(-sl.x,sl.y,-sl.z)*y/sl.y*vec3(.55,1.,.9);else{float h=max(sl.y-y,6.);w.xyz=w.xyz+(w.xyz-sl.xyz)*min(y/h,2.2);}
 w.y=.0;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`void main(){gl_FragColor=vec4(1.);}`})
export class View{
  constructor(canvas){
    this.r=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,preserveDrawingBuffer:true});this.r.autoClear=false
    THREE.ColorManagement.enabled=false;this.r.outputColorSpace=THREE.LinearSRGBColorSpace
    this.scene=new THREE.Scene();this.shell=new THREE.Scene();this.cam=new THREE.OrthographicCamera(-1,1,1,-1,1,3000)
    this.fs=new THREE.Scene();this.fc=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
    this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));this.fs.add(this.quad);this.quad.frustumCulled=false
    this.shake=[0,0];this.pointShadow=-1;this.darken=0;this.invert=0
  }
  size(W,H,gy){
    this.W=W;this.H=H;this.gy=gy
    for(const k of['a','s','l','o'])this[k]?.dispose()
    const o={minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,type:THREE.HalfFloatType}
    this.a=new THREE.WebGLRenderTarget(W,H,{...o,count:2});this.l=new THREE.WebGLRenderTarget(W,H,{...o,count:2})
    this.s=new THREE.WebGLRenderTarget(W,H,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter})
    this.o=new THREE.WebGLRenderTarget(W,H,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter})
    const c=this.cam;c.left=-W/2;c.right=W/2;c.top=gy;c.bottom=gy-H;c.position.set(0,Math.sin(PITCH)*1000,Math.cos(PITCH)*1000);c.lookAt(0,0,0);c.updateProjectionMatrix();c.updateMatrixWorld()
    const layer=()=>{const cv=document.createElement('canvas');cv.width=W;cv.height=H;const t=new THREE.CanvasTexture(cv);t.minFilter=t.magFilter=THREE.NearestFilter;t.generateMipmaps=false;const x=cv.getContext('2d',{willReadFrequently:false});x.imageSmoothingEnabled=false;return{cv,x,t}}
    this.back=layer();this.inner=layer();this.fx=layer();this.ui=layer()
    this.build()
  }
  // 世界坐标 → 像素
  px(v){return[v.x+this.W/2, this.gy-(v.y*Math.cos(PITCH)-v.z*Math.sin(PITCH))]}
  build(){
    this.comp=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,depthTest:false,uniforms:{bg:{value:this.bgTex},bgs:{value:this.bgSize||new THREE.Vector2(1,1)},c0:{value:this.a.textures[0]},c1:{value:this.a.textures[1]},sh:{value:this.s.texture},l0:{value:this.l.textures[0]},l1:{value:this.l.textures[1]},bk:{value:this.back.t},inn:{value:this.inner.t},fx:{value:this.fx.t},ui:{value:this.ui.t},
      R:{value:new THREE.Vector2(this.W,this.H)},gy:{value:this.gy},lit:{value:[...Array(6)].map(()=>new THREE.Vector4())},lcol:{value:[...Array(6)].map(()=>V())},shk:{value:new THREE.Vector2()},dark:{value:0},ps:{value:0},horizon:{value:0}},
      vertexShader:`void main(){gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`precision highp float;
uniform sampler2D bk,bg,c0,c1,sh,l0,l1,inn,fx,ui;uniform vec2 R,bgs,shk;uniform float gy,dark,ps,horizon;uniform vec4 lit[6];uniform vec3 lcol[6];out vec4 o;
const vec3 INK=vec3(.05,.043,.118);
vec4 C(sampler2D t,ivec2 p){return texelFetch(t,clamp(p,ivec2(0),ivec2(R)-1),0);}
vec3 bgc(vec3 c){float l=dot(c,vec3(.3,.5,.2));return mix(vec3(l),c,.6)*.85+vec3(.015,.015,.025);}
vec4 over(vec3 c,vec4 t){return vec4(c*(1.-t.a)+t.rgb,1.);}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);ivec2 q=p-ivec2(shk);
 vec2 s=vec2(float(q.x)+.5,R.y-float(q.y)-.5); // 左上原点
 ivec2 bp=ivec2(floor(s.x-R.x*.5+bgs.x*.5),floor(s.y-gy+horizon));bp=clamp(bp,ivec2(0),ivec2(bgs)-1);
 vec3 c=over(bgc(texelFetch(bg,bp,0).rgb),C(bk,q)).rgb;
 float lum=dot(c,vec3(.3,.5,.2));bool fl=s.y>gy-46.;
 vec3 add=vec3(0.);float tot=0.;
 for(int i=0;i<6;i++){if(lit[i].w<=0.)continue;vec2 g=fl?vec2(22.,6.):vec2(13.,12.);vec2 sb=s;sb.y=(floor(sb.y/g.y)+.5)*g.y;sb.x+=mod(floor(s.y/g.y),2.)*g.x*.5;sb.x=(floor(sb.x/g.x)+.5)*g.x;vec2 d=sb-lit[i].xy;if(fl)d.y*=1.9;float a=clamp(1.-length(d)/lit[i].z,0.,1.)*lit[i].w;a=floor(a*5.+lum*1.6-.25)/5.;a=max(a,0.);add+=lcol[i]*a;tot+=a;}
 float ry=s.y-gy; // 湿石板：脚下一条倒影，按行错开，不糊
 if(ry>1.&&ry<10.){ivec2 m=ivec2(q.x+int(mod(floor(ry),3.))-1,int(R.y-gy+ry*3.5));vec4 r=C(c0,m);vec4 e=C(fx,m);if(r.a>.5)c=mix(c,r.rgb,.34-ry*.02);if(e.a>.2)c+=e.rgb*.35;}
 bool shd=fl&&C(sh,q).r>.5;
 if(shd){c*=vec3(.5,.5,.66);add*=ps>.5?.12:.55;}
 c=c*(1.-dark*.45)*(1.+add*2.1)+add*.07;
 vec4 a=C(c0,q);vec4 n=C(c1,q);
 ivec2 D[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
 float id=a.a>.5?n.z:-1.;float z=a.a>.5?n.w:1e5;bool ink=false;float soft=0.;vec3 sc=vec3(0.);
 if(a.a>.5)c=a.rgb;
 for(int i=0;i<4;i++){vec4 a2=C(c0,q+D[i]);if(a2.a<.5)continue;vec4 n2=C(c1,q+D[i]);
   if(floor(n2.z/16.)!=floor(id/16.)){if(n2.w<z)ink=true;}
   else if(fract(id)>.1){}
   else if(n2.z!=id&&n2.w<z-1.2){soft=1.;}
   else if(n2.w<z-7.){soft=1.;}}
 if(ink)c=INK;else if(soft>.5)c=mix(INK,a.rgb,.28);
 c=over(c,C(inn,ivec2(q))).rgb;
 vec4 l=C(l0,q);if(l.a>.02&&a.a>.5&&n.w<C(l1,q).w)l=vec4(0.);
 else if(ink&&l.a>.02){}
 else if(l.a<.02&&!(a.a>.5)){for(int i=0;i<4;i++)if(C(l0,q+D[i]).a>.02){c=vec3(.16,.06,.30);break;}}
 c=over(c,l).rgb;
 c=over(c,C(fx,q)).rgb;
 c=over(c,C(ui,p)).rgb;
 o=vec4(min(c,vec3(1.)),1.);}`})
    this.out=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,depthTest:false,uniforms:{t:{value:this.o.texture},k:{value:1},R:{value:new THREE.Vector2(this.W,this.H)}},vertexShader:`void main(){gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`precision highp float;uniform sampler2D t;uniform float k;uniform vec2 R;out vec4 o;void main(){o=texelFetch(t,min(ivec2(gl_FragCoord.xy/k),ivec2(R)-1),0);}`})
  }
  setBg(img,horizon){const t=new THREE.Texture(img);t.minFilter=t.magFilter=THREE.NearestFilter;t.generateMipmaps=false;t.flipY=false;t.needsUpdate=true;this.bgTex=t;this.bgSize=new THREE.Vector2(img.width,img.height);this.horizon=horizon;if(this.comp){this.comp.uniforms.bg.value=t;this.comp.uniforms.bgs.value=this.bgSize}}
  draw(k,scrLights){
    const r=this.r,u=this.comp.uniforms
    r.setClearColor(0,0)
    r.setRenderTarget(this.s);r.clear();this.scene.overrideMaterial=shadowMat;this.shell.overrideMaterial=shadowMat
    const P=this.pointShadow;if(P>=0){const L=shared.lp.value[P];shadowMat.uniforms.sl.value.set(L.x,Math.max(L.y,70),L.z,1)}else shadowMat.uniforms.sl.value.set(.42,1,-.25,0)
    r.render(this.scene,this.cam);r.render(this.shell,this.cam);this.scene.overrideMaterial=null;this.shell.overrideMaterial=null
    r.setRenderTarget(this.a);r.clear();r.render(this.scene,this.cam)
    r.setRenderTarget(this.l);r.clear();r.render(this.shell,this.cam)
    this.back.t.needsUpdate=this.inner.t.needsUpdate=this.fx.t.needsUpdate=this.ui.t.needsUpdate=true
    for(let i=0;i<6;i++){const s=scrLights[i];if(s){u.lit.value[i].set(s.x,s.y,s.r,s.i);u.lcol.value[i].set(...s.c)}else u.lit.value[i].w=0}
    u.shk.value.set(Math.round(this.shake[0]),Math.round(this.shake[1]));u.dark.value=this.darken;u.ps.value=P>=0?1:0;u.horizon.value=this.horizon||0
    r.setRenderTarget(this.o);this.quad.material=this.comp;r.render(this.fs,this.fc)
    r.setRenderTarget(null);this.out.uniforms.k.value=k;this.quad.material=this.out;r.render(this.fs,this.fc)
  }
}
