// 标签方块：一层标签就是一块。静止时正面带徽记、露出顶面；飞行时真的翻滚（逐像素求交，预先算好 16 帧）
import {INK} from './pal.js'
const PA={k:INK,w:'#ffffff',y:'#ffe45a',o:'#ff9a2e',r:'#f0522e',a:'#ffc23a',A:'#d88a24',s:'#f4f8fc',m:'#b9c6da',d:'#5b6a92',b:'#ffb02e',K:'#3a2410',l:'#fff6b8',c:'#aef6ff',C:'#58c8f5',D:'#2b78c0',p:'#d8a0c8',g:'#a8d860',G:'#4f9a48',R:'#a82a3a',e:'#ffd0ea'}
// 9×9 徽记
const G={
fire:`....r....|...rr....|...ror.r.|..roor.r.|.rrooorr.|.royyoor.|rooyyyor.|royllyyor|.rylllyr.`,
oil:`....a....|....a....|...aaa...|..alaaa..|..alaaaA.|.alaaaaA.|.alaaaaA.|.aaaaaAA.|..aaaAA..`,
hit:`.......ss|......ssm|.....ssm.|....ssm..|d..ssm...|dsssm....|.ddm.....|.Kdd.....|KK.dd....`,
boom:`o...y...o|.oy.y.yo.|..ylyly..|.yylwlyy.|yylwwwlyy|.yylwlyy.|..ylyly..|.oy.y.yo.|o...y...o`,
pos:`...KKK...|...KKK...|...KKK...|KKKKKKKKK|KKKKKKKKK|KKKKKKKKK|...KKK...|...KKK...|...KKK...`,
neg:`.........|.........|.........|sssssssss|sssssssss|sssssssss|.........|.........|.........`,
ember:`.........|...rr....|..rodr.r.|.rdooddr.|.doyyodd.|ddoyyyodd|ddoooodd.|.ddddddd.|..ddddd..`,
water:`....c....|....c....|...cwc...|...wwC...|..cwCCC..|..cwCCC..|..cCCCD..|...CCD...|.........`,
ice:`...wwww..|..wwwwwd.|.wwssssdd|.wssssddd|wwsssdddd|wssssdddm|.ssssddm.|..ssddm..|...ddm...`,
spore:`..ppp....|.ppwpp...|.pwppp.pp|.ppppppwp|...l..ppp|...l...l.|.p.l..l..|ppp.l.l..|.l...l...`,
food:`.....g...|....gg...|...gGg...|.rr.G.rr.|rwrrrrrrr|rwrrrrrrR|rrrrrrrrR|.rrrrrRR.|..rr.RR..`,
frost:`....s....|.s..s..s.|..s.s.s..|...sss...|sssssssss|...sss...|..s.s.s..|.s..s..s.|....s....`,
exc:`...eeeee.|..eeeee..|.eeeee...|.eeeeeee.|..eeeeeee|....eeee.|...eeee..|..eeee...|..ee.....`}
// 正面、亮边、暗边、顶面、最暗
export const CC={fire:['#96302e','#c8503c','#641e2c','#d8694a','#3c1220'],oil:['#6e4a22','#94682e','#4a2e18','#b08238','#2c1a10'],hit:['#7c86a4','#a8b4cc','#56607e','#ccd6e6','#323a58'],boom:['#5a3a8e','#8258ba','#3c2468','#a47ad8','#24143f'],pos:['#dca836','#f6d068','#a87420','#ffe694','#6a4414'],neg:['#2f74bc','#58a4e0','#1f4f8c','#8accf4','#132f5a'],ember:['#54485c','#786a80','#382e42','#948498','#201828'],water:['#1c5a74','#2e86a0','#123e54','#46a8bc','#0a2634'],ice:['#7fa8c4','#b4d6e6','#54789a','#dcf2fa','#2c4664'],spore:['#5c4a6a','#7e6a8c','#3e3050','#9a86a8','#221a30'],food:['#3c6a3a','#5c9450','#284a2c','#7cb468','#152a1a'],frost:['#3e9cc0','#74cce4','#28708e','#b0eefa','#164658'],exc:['#d41f82','#f2559f','#96125a','#ff8cc8','#4a0830']}
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]}
function face(t,f){const[c,x]=mk(f,f),C=CC[t];x.fillStyle=C[0];x.fillRect(0,0,f,f);x.fillStyle=C[1];x.fillRect(0,0,f,1);x.fillRect(0,0,1,f);x.fillStyle=C[2];x.fillRect(0,f-1,f,1);x.fillRect(f-1,0,1,f)
  const r=G[t].split('|'),o=f-9>>1,on=(i,j)=>r[j]?.[i]&&r[j][i]!=='.';for(const ph of[0,1])for(let j=0;j<9;j++)for(let i=0;i<9;i++)if(on(i,j)){if(ph){x.fillStyle=PA[r[j][i]];x.fillRect(i+o,j+o,1,1)}else if(t!=='pos'&&t!=='ice'){x.fillStyle=C[4];for(const[a,b]of[[-1,0],[1,0],[0,-1],[0,1]]){const u=i+o+a,v=j+o+b;if(u>=0&&v>=0&&u<f&&v<f)x.fillRect(u,v,1,1)}}}
  return c}
function rest(t,f,top,white){const w=f+2,h=f+top+2,[c,x]=mk(w,h),C=CC[t];x.fillStyle=white?'#ffe9a0':INK;x.fillRect(1,0,w-2,h);x.fillRect(0,1,w,h-2);if(white){x.fillStyle='#ffffff';x.fillRect(1,1,f,f+top);return c}
  x.fillStyle=C[3];x.fillRect(1,1,f,top);x.fillStyle=C[1];x.fillRect(1,top,f,1);x.drawImage(face(t,f),1,1+top);x.fillStyle=INK;for(const[a,b]of[[1,1],[f,1],[1,h-2],[f,h-2]])x.fillRect(a,b,1,1);return c}
const N=16
function tumble(t){const f=11,fc=face(t,f).getContext('2d').getImageData(0,0,f,f).data,C=CC[t],hx=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),L=[1.18,1,.72],out=[],Z=21,hs=f/2
  for(let n=0;n<N;n++){const a=n/N*6.2832,b=n/N*6.2832+.5,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
    // 先绕 z 转，再绕 x 转
    const inv=(x,y,z)=>{const y1=y*cb+z*sb,z1=-y*sb+z*cb;return[x*ca+y1*sa,-x*sa+y1*ca,z1]}
    const[c,x]=mk(Z,Z),I=x.createImageData(Z,Z),D=I.data,hit=new Uint8Array(Z*Z),m=Z/2;const d=inv(0,0,-1)
    for(let j=0;j<Z;j++)for(let i=0;i<Z;i++){const o=inv(i+.5-m,j+.5-m,40);let t0=-1e9,t1=1e9,ax=0;for(let q=0;q<3;q++){if(Math.abs(d[q])<1e-6){if(Math.abs(o[q])>hs)t1=-1e9;continue}let u=(-hs-o[q])/d[q],v=(hs-o[q])/d[q];if(u>v)[u,v]=[v,u];if(u>t0){t0=u;ax=q}t1=Math.min(t1,v)}if(t0>t1)continue
      const p=o.map((v,q)=>v+d[q]*t0),[u,v]=ax===0?[p[1],p[2]]:ax===1?[p[0],p[2]]:[p[0],p[1]],U=Math.min(f-1,Math.max(0,Math.floor(u+hs))),V=Math.min(f-1,Math.max(0,Math.floor(v+hs)))
      // 面朝上亮，朝侧暗
      const s=p[ax]>0?1:-1,e=[0,0,0];e[ax]=s;const wy=(x=>{const r1=[x[0]*ca-x[1]*sa,x[0]*sa+x[1]*ca,x[2]];return[r1[0],r1[1]*cb-r1[2]*sb,r1[1]*sb+r1[2]*cb]})(e),l=.92-wy[1]*.3+wy[0]*-.1,k=(V*f+U)*4,o2=(j*Z+i)*4;hit[j*Z+i]=1;for(let q=0;q<3;q++)D[o2+q]=Math.min(255,fc[k+q]*l);D[o2+3]=255}
    const ik=hx(INK);for(let j=0;j<Z;j++)for(let i=0;i<Z;i++)if(!hit[j*Z+i]&&(hit[j*Z+i-1]&&i>0||hit[j*Z+i+1]&&i<Z-1||hit[(j-1)*Z+i]||hit[(j+1)*Z+i])){const k=(j*Z+i)*4;D[k]=ik[0];D[k+1]=ik[1];D[k+2]=ik[2];D[k+3]=255}
    x.putImageData(I,0,0);out.push(c)}return out}
// 小方块 9×10：器官下面的存量格用，只留颜色和两三个像素的徽记
// 展开的单位身体盘里用的大方块：徽记按 EPX 放大一倍，斜边是圆的
function glyph2(t){const r=G[t].split('|'),at=(i,j)=>r[j]?.[i]||'.',o=[];for(let j=0;j<18;j++)o.push(Array(18));for(let j=0;j<9;j++)for(let i=0;i<9;i++){const P=at(i,j),A=at(i,j-1),B=at(i+1,j),C=at(i-1,j),D=at(i,j+1);o[j*2][i*2]=C===A&&C!==D&&A!==B?A:P;o[j*2][i*2+1]=A===B&&A!==C&&B!==D?B:P;o[j*2+1][i*2]=D===C&&D!==B&&C!==A?C:P;o[j*2+1][i*2+1]=B===D&&B!==A&&D!==C?D:P}return o}
function restL(t,white){const f=20,top=4,w=22,h=26,[c,x]=mk(w,h),C=CC[t];x.fillStyle=white?'#ffe9a0':INK;x.fillRect(1,0,w-2,h);x.fillRect(0,1,w,h-2);if(white){x.fillStyle='#ffffff';x.fillRect(1,1,f,f+top);return c}
  x.fillStyle=C[3];x.fillRect(1,1,f,top);x.fillStyle=C[1];x.fillRect(1,top+1,f,1);x.fillStyle=C[0];x.fillRect(1,top+2,f,f-1);x.fillStyle=C[1];x.fillRect(1,top+2,1,f-2);x.fillStyle=C[2];x.fillRect(1,h-2,f,1);x.fillRect(f,top+2,1,f-1)
  const g=glyph2(t),on=(i,j)=>g[j]?.[i]&&g[j][i]!=='.';for(const ph of[0,1])for(let j=0;j<18;j++)for(let i=0;i<18;i++)if(on(i,j)){if(ph){x.fillStyle=PA[g[j][i]];x.fillRect(i+2,j+top+2,1,1)}else if(t!=='pos'&&t!=='ice'){x.fillStyle=C[4];for(const[a,b]of[[-1,0],[1,0],[0,-1],[0,1]]){const u=i+2+a,v=j+top+2+b;if(u>0&&v>top&&u<=f&&v<h-1)x.fillRect(u,v,1,1)}}}
  x.fillStyle=INK;for(const[a,b]of[[1,1],[f,1],[1,h-2],[f,h-2]])x.fillRect(a,b,1,1);return c}
const MG={fire:`..o..|.oo..|.oyo.|oyyo.|.oo..`,oil:`..a..|..a..|.aaa.|.aaa.|..a..`,hit:`....s|...s.|s.s..|.s...|s.s..`,boom:`y.y.y|.www.|ywwwy|.www.|y.y.y`,pos:`..K..|..K..|KKKKK|..K..|..K..`,neg:`.....|.....|sssss|.....|.....`,ember:`..r..|.ror.|royor|.ror.|..r..`,frost:`s.s.s|.sss.|sssss|.sss.|s.s.s`,water:`..c..|..c..|.ccC.|.cCC.|..C..`,ice:`.www.|wwssd|wssdd|.sdd.|..d..`,spore:`.pp..|pwpp.|.l.pp|.l..l|.....`,food:`..g..|.g.rr|rrrrr|rrrrr|.r.r.`,exc:`..eee|.ee..|eeeee|..ee.|.ee..`}
function mini(t,white){const[c,x]=mk(9,10),C=CC[t];x.fillStyle=INK;x.fillRect(0,0,9,10);if(white){x.fillStyle='#fff';x.fillRect(1,1,7,8);return c}x.fillStyle=C[3];x.fillRect(1,1,7,2);x.fillStyle=C[0];x.fillRect(1,3,7,6);x.fillStyle=C[2];x.fillRect(1,8,7,1);(MG[t]||'').split('|').forEach((r,j)=>[...r].forEach((q,i)=>{if(q!=='.'){x.fillStyle=PA[q];x.fillRect(2+i,3+j,1,1)}}));return c}
export const cube={},cubeW={},cubeL={},cubeLW={},row12={},tum={},mi={},miW={}
for(const t in CC){cube[t]=rest(t,12,3);cubeW[t]=rest(t,12,3,1);cubeL[t]=restL(t);cubeLW[t]=restL(t,1);row12[t]=rest(t,11,2);tum[t]=tumble(t);mi[t]=mini(t);miW[t]=mini(t,1)}
