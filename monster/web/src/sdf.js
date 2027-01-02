// 用距离场捏形体，再出成网格（surface nets）。形体函数返回 [距离, 材质号]
import * as THREE from 'three'
import {RI} from './pal.js'
export const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
export const len=Math.hypot, cl=(x,a,b)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t
export const sph=(x,y,z,r)=>len(x,y,z)-r
export const ell=(x,y,z,a,b,c)=>{const k=len(x/a,y/b,z/c),q=len(x/a/a,y/b/b,z/c/c);return q<1e-6?-Math.min(a,b,c):k*(k-1)/q}
export const box=(x,y,z,a,b,c,r=0)=>{const X=Math.abs(x)-a+r,Y=Math.abs(y)-b+r,Z=Math.abs(z)-c+r;return len(Math.max(X,0),Math.max(Y,0),Math.max(Z,0))+Math.min(Math.max(X,Y,Z),0)-r}
export const cyl=(x,y,z,r,h,k=0)=>{const d=len(x,z)-r+k,e=Math.abs(y)-h+k;return Math.min(Math.max(d,e),0)+len(Math.max(d,0),Math.max(e,0))-k}
export const cap=(x,y,z,a,b,r1,r2=r1)=>{const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],px=x-a[0],py=y-a[1],pz=z-a[2];const t=cl((px*bx+py*by+pz*bz)/(bx*bx+by*by+bz*bz),0,1);return len(px-bx*t,py-by*t,pz-bz*t)-mix(r1,r2,t)}
export const tor=(x,y,z,R,r)=>len(len(x,z)-R,y)-r
export const sm=(a,b,k)=>{const h=cl(.5+.5*(b-a)/k,0,1);return mix(b,a,h)-k*h*(1-h)}
export const U=(...s)=>{let r=s[0];for(const q of s)if(q[0]<r[0])r=q;return r}
export const M=n=>RI[n]
export function mesh(f,lo,hi,res=1.1){
  const n=[0,1,2].map(i=>Math.ceil((hi[i]-lo[i])/res)+1),[nx,ny,nz]=n
  const g=new Float32Array(nx*ny*nz),I=(i,j,k)=>i+nx*(j+ny*k)
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)g[I(i,j,k)]=f(lo[0]+i*res,lo[1]+j*res,lo[2]+k*res)[0]
  const vi=new Int32Array(nx*ny*nz).fill(-1),P=[]
  const E=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]]
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const c=[];let s=0;for(let q=0;q<8;q++){const v=g[I(i+(q&1),j+(q>>1&1),k+(q>>2))];c.push(v);if(v<0)s|=1<<q}
    if(!s||s===255)continue
    let x=0,y=0,z=0,m=0
    for(const[a,b]of E){if((c[a]<0)===(c[b]<0))continue;const t=c[a]/(c[a]-c[b]);x+=mix(a&1,b&1,t);y+=mix(a>>1&1,b>>1&1,t);z+=mix(a>>2,b>>2,t);m++}
    vi[I(i,j,k)]=P.length;P.push([lo[0]+(i+x/m)*res,lo[1]+(j+y/m)*res,lo[2]+(k+z/m)*res])
  }
  const pos=[],nor=[],mat=[],e=.35
  const N=P.map(([x,y,z])=>{const a=f(x+e,y,z)[0]-f(x-e,y,z)[0],b=f(x,y+e,z)[0]-f(x,y-e,z)[0],c=f(x,y,z+e)[0]-f(x,y,z-e)[0],l=len(a,b,c)||1;return[a/l,b/l,c/l]})
  const tri=(a,b,c)=>{const A=P[a],B=P[b],C=P[c],m=f((A[0]+B[0]+C[0])/3,(A[1]+B[1]+C[1])/3,(A[2]+B[2]+C[2])/3)[1];for(const q of[a,b,c]){pos.push(...P[q]);nor.push(...N[q]);mat.push(m)}}
  const quad=(a,b,c,d,fl)=>{if(a<0||b<0||c<0||d<0)return;if(fl){tri(a,b,c);tri(a,c,d)}else{tri(a,c,b);tri(a,d,c)}}
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
    const s=g[I(i,j,k)]<0
    if(s!==(g[I(i+1,j,k)]<0))quad(vi[I(i,j-1,k-1)],vi[I(i,j,k-1)],vi[I(i,j,k)],vi[I(i,j-1,k)],s)
    if(s!==(g[I(i,j+1,k)]<0))quad(vi[I(i-1,j,k-1)],vi[I(i-1,j,k)],vi[I(i,j,k)],vi[I(i,j,k-1)],s)
    if(s!==(g[I(i,j,k+1)]<0))quad(vi[I(i-1,j-1,k)],vi[I(i,j-1,k)],vi[I(i,j,k)],vi[I(i-1,j,k)],s)
  }
  const G=new THREE.BufferGeometry()
  G.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));G.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));G.setAttribute('m',new THREE.Float32BufferAttribute(mat,1))
  return G
}
// 规则网格（布、果冻、管子），每帧改顶点再算法线
export function grid(nu,nv,m,closed=false){
  const G=new THREE.BufferGeometry(),n=nu*nv,idx=[]
  for(let j=0;j<nv-1;j++)for(let i=0;i<(closed?nu:nu-1);i++){const a=j*nu+i,b=j*nu+(i+1)%nu,c=a+nu,d=b+nu;closed?idx.push(a,c,b,b,c,d):idx.push(a,b,c,b,d,c)}
  G.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));G.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(n*3),3))
  G.setAttribute('m',new THREE.BufferAttribute(new Float32Array(n).fill(m),1));G.setIndex(idx)
  return G
}

// 网格每帧重算法线（three 自带的版本要经过取值函数，慢四五倍）
export function normals(G){const p=G.attributes.position.array,A=G.attributes.normal,n=A.array,x=G.index.array;n.fill(0)
  for(let i=0;i<x.length;i+=3){const a=x[i]*3,b=x[i+1]*3,c=x[i+2]*3,ux=p[c]-p[b],uy=p[c+1]-p[b+1],uz=p[c+2]-p[b+2],vx=p[a]-p[b],vy=p[a+1]-p[b+1],vz=p[a+2]-p[b+2],X=uy*vz-uz*vy,Y=uz*vx-ux*vz,Z=ux*vy-uy*vx;n[a]+=X;n[a+1]+=Y;n[a+2]+=Z;n[b]+=X;n[b+1]+=Y;n[b+2]+=Z;n[c]+=X;n[c+1]+=Y;n[c+2]+=Z}
  for(let i=0;i<n.length;i+=3){const l=Math.sqrt(n[i]*n[i]+n[i+1]*n[i+1]+n[i+2]*n[i+2])||1;n[i]/=l;n[i+1]/=l;n[i+2]/=l}A.needsUpdate=true}
