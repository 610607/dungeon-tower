// 手绘部件 → 会动的纸娃娃：每件是一块带弧度的网格，贴高密度图集，缩到画布格子后吸附到本角色的色板，所以缩放、弯曲都不糊、不出线
import * as THREE from 'three'
import {shared,NL} from './render.js'
import {V,cl} from './sdf.js'
export const AT={}
export async function loadParts(urls,meta){await Promise.all(Object.keys(meta).map(async k=>{const im=new Image();im.src=urls[k];await im.decode()
  AT[k]={im}}))
  META=meta}
let META={}
function kit(k){if(AT[k].t)return AT[k];const im=AT[k].im,meta=META
  const t=new THREE.Texture(im);t.flipY=false;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=2;t.premultiplyAlpha=false;t.needsUpdate=true
  const p=meta[k].pal.map(h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16))),N=32,d=new Uint8Array(N*N*N*4)
  for(let b=0;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++){let m=1e9,q=0;const R=r*255/31,G=g*255/31,B=b*255/31;for(let i=0;i<p.length;i++){const c=p[i],x=(c[0]-R),y=(c[1]-G),z=(c[2]-B),e=x*x*.35+y*y*.5+z*z*.25;if(e<m){m=e;q=i}}const o=(b*N*N+g*N+r)*4;d[o]=p[q][0];d[o+1]=p[q][1];d[o+2]=p[q][2];d[o+3]=255}
  const l=new THREE.Data3DTexture(d,N,N,N);l.needsUpdate=true;AT[k]={t,l,s:meta[k].s,r:meta[k].r,f:meta[k].f};return AT[k]}
const VS=`in vec4 tr;in float sh;out vec2 uv0;out vec3 wn;out vec3 wp;out float vsh;uniform vec2 ts;void main(){uv0=tr.xy/ts;vsh=sh;vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;wn=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`
const FS=`precision highp float;precision highp sampler3D;
uniform vec3 lp[${NL}];uniform vec3 lc[${NL}];uniform float lr[${NL}];uniform float li[${NL}];
uniform sampler2D t;uniform sampler3D lut;uniform float id,flash,dim,cut,cloth,shade;uniform vec4 rb;uniform vec2 ts;uniform vec3 tint;
in vec2 uv0;in vec3 wn;in vec3 wp;in float vsh;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
void main(){vec2 u=uv0;vec3 n=normalize(wn);if(!gl_FrontFacing)n=-n;
 if(cloth>.5&&!gl_FrontFacing)u=(rb.xy+fract(uv0*ts)*rb.zw)/ts;
 vec4 a=texture(t,u,-.55);if(a.a<cut)discard;vec3 c=a.rgb;
 if(cloth>.5){float k=dot(n,normalize(vec3(-.35,.25,.9)));k=clamp(k,0.,1.);float b=floor(k*5.+.35)/5.;c*=mix(vec3(.74,.70,.86),vec3(1.26,1.22,1.14),b);}
 c*=mix(1.,shade,step(.5,vsh));
 c=texture(lut,clamp(c,0.,1.)*(31./32.)+.5/32.).rgb*tint;
 vec3 q=vec3(0.);float s=0.;for(int i=0;i<${NL};i++){vec3 L=lp[i]-wp;float d=length(L);float z=clamp(1.-d/lr[i],0.,1.);z*=clamp(dot(n,L/d)*.7+.4,0.,1.)*li[i];z=floor(z*4.+.35)/4.;s+=z;q+=lc[i]*z;}
 c=min(c*(1.+q*.6)+q*.05,vec3(1.));
 c=mix(c,vec3(1.,.97,.9),flash);c=mix(c,c*vec3(.42,.45,.66),dim);
 o0=vec4(c,1.);o1=vec4(n.xy,id+.25,-(viewMatrix*vec4(wp,1.)).z);}`
export class Kit{constructor(k,uid,flash,dim){this.a=kit(k);this.id=uid*16;this.flash=flash;this.dim=dim;this.mats=new Map()}
  mat(o={}){const key=JSON.stringify(o);if(this.mats.has(key))return this.mats.get(key);const a=this.a,m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,side:THREE.DoubleSide,vertexShader:VS,fragmentShader:FS,
    uniforms:{...shared,t:{value:a.t},lut:{value:a.l},ts:{value:new THREE.Vector2(...a.s)},id:{value:this.id},flash:this.flash,dim:this.dim,cut:{value:o.cut??.45},cloth:{value:o.cloth?1:0},shade:{value:o.shade??1},rb:{value:new THREE.Vector4()},tint:{value:V(...(o.tint||[1,1,1]))}}});this.mats.set(key,m);return m}
  // 一件：px,py 是转轴在图里的位置（0–1，左上起）；b 是鼓起的厚度
  part(n,px=.5,py=.5,o={}){const r=this.a.r[n],w=r[4]*(o.s||1),h=r[5]*(o.s||1),nx=o.n||4,ny=o.n||5,g=new THREE.BufferGeometry(),P=[],N=[],T=[],I=[],b=o.b??w*.12
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const u=i/nx,v=j/ny,a=(u-.5)*2,c=(v-.5)*2;P.push((u-px)*w,(py-v)*h,b*(1-a*a)*(1-c*c*.5));const q=V(a*.75,-c*.45,.7).normalize();N.push(q.x,q.y,q.z);T.push(r[0]+u*r[2],r[1]+v*r[3],0,0);if(i<nx&&j<ny){const k=j*(nx+1)+i;I.push(k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2)}}
    g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('tr',new THREE.Float32BufferAttribute(T,4));g.setAttribute('sh',new THREE.Float32BufferAttribute(new Float32Array(P.length/3),1));g.setIndex(I)
    const m=new THREE.Mesh(g,this.mat({shade:o.shade,tint:o.tint,cut:o.cut}));m.frustumCulled=false;m.w=w;m.h=h;m.base=new Float32Array(P);m.flip=o.flip?-1:1;m.scale.x=m.flip
    // 肢体：图里 a0 处对准 A，a1 处对准 B
    const a0=(py-(o.a0??.1))*h,a1=(py-(o.a1??.9))*h;m.limb=(A,B,z=0)=>{const dx=B.x-A.x,dy=B.y-A.y,L=Math.hypot(dx,dy)||1,s=L/(a0-a1),R=Math.atan2(dy,dx)+Math.PI/2;m.scale.set(m.flip*cl(.5+s*.5,.85,1.15),s,1);m.rotation.z=R;const q=a0*s;m.position.set(A.x+Math.sin(R)*q,A.y-Math.cos(R)*q,(A.z+B.z)/2+z)}
    // 弯：f(x,y)→[dx,dy]，在本件的坐标里
    m.bend=f=>{const p=g.attributes.position.array,B=m.base;for(let i=0;i<p.length;i+=3){const d=f(B[i],B[i+1]);p[i]=B[i]+d[0];p[i+1]=B[i+1]+d[1]}g.attributes.position.needsUpdate=true}
    return m}
  // 全身像的一层：顶点按原图位置摆好（脚底中点是原点），每帧用 deform 逐点变形
  layer(n,nx,ny,o={}){const r=this.a.r[n],f=this.a.f,[X,Y,W,H]=f[n],k=f.k,g=new THREE.BufferGeometry(),P=[],N=[],T=[],I=[];for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const u=i/nx,v=j/ny,a=(u-.5)*2;P.push((X+u*W-f.cx)*k,(f.gy-Y-v*H)*k,(1-a*a)*(o.b??5));const q=V(a*.7,.18-v*.25,.75).normalize();N.push(q.x,q.y,q.z);T.push(r[0]+u*r[2],r[1]+v*r[3],0,0);if(i<nx&&j<ny){const k=j*(nx+1)+i;I.push(k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2)}}
    g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('tr',new THREE.Float32BufferAttribute(T,4));g.setAttribute('sh',new THREE.Float32BufferAttribute(new Float32Array(P.length/3),1));g.setIndex(I)
    const m=new THREE.Mesh(g,this.mat({shade:o.shade}));m.frustumCulled=false;m.base=new Float32Array(P);m.deform=h=>{const p=g.attributes.position.array,B=m.base,q=[0,0];for(let i=0,j=0;i<p.length;i+=3,j++){q[0]=B[i];q[1]=B[i+1];h(q,j);p[i]=q[0];p[i+1]=q[1]}g.attributes.position.needsUpdate=true};return m}
  // 布：把 nu×nv 网格贴上正反两张图
  cloth(g,nu,nv,front,back){const f=this.a.r[front],b=this.a.r[back],T=new Float32Array(nu*nv*4);for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const k=(j*nu+i)*4,u=i/(nu-1),v=j/(nv-1);T[k]=f[0]+u*f[2];T[k+1]=f[1]+v*f[3];T[k+2]=b[0]+u*b[2];T[k+3]=b[1]+v*b[3]}
    g.setAttribute('tr',new THREE.BufferAttribute(T,4));g.setAttribute('sh',new THREE.BufferAttribute(new Float32Array(nu*nv),1))
    const m=this.mat({cloth:1}).clone();m.uniforms={...this.mat({cloth:1}).uniforms,flash:this.flash,dim:this.dim,...shared};
    m.vertexShader=VS.replace('out vec2 uv0;','out vec2 uv0;out vec2 uv1;').replace('uv0=tr.xy/ts;','uv0=tr.xy/ts;uv1=tr.zw/ts;');m.fragmentShader=FS.replace('in vec2 uv0;','in vec2 uv0;in vec2 uv1;').replace('u=(rb.xy+fract(uv0*ts)*rb.zw)/ts;','u=uv1;')
    const o=new THREE.Mesh(g,m);o.frustumCulled=false;return o}
}
