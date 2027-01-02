// 标签徽记（12×12，手排像素，每种外形都不同）、数字、面板、文字
import {INK} from './pal.js'
import {row12} from './cube.js'
const PA={k:INK,w:'#ffffff',y:'#ffe45a',o:'#ff9a2e',r:'#e8432e',R:'#8e1d3c',a:'#ffb41f',A:'#c8701a',B:'#7a3a1c',s:'#dbe8f2',m:'#9db2d0',d:'#566796',b:'#3f7be8',c:'#aef6ff',C:'#58c8f5',D:'#2b6fd0',g:'#5c5470',G:'#35304c',p:'#ff6a86',h:'#8a5a2e',l:'#fff6b8'}
const T={
fire:`....r.....|...rr.....|...roo..r.|..rooo.rr.|.rrooorro.|.roooyooor|rrooyyyoor|rooyyllyor|.roylllyr.|..rroyrr..`,
oil:`....a.....|....aa....|...lay....|...lyaa...|..lyyaaa..|..lyaaaA..|.awyaaaAA.|.aw.aaaAA.|.aayaaAAB.|..AAAAAB..`,
armor:`sssssssssd|swwwmmmmmd|swwwmmmmmd|swwwmmmmmd|smmmwwwwdd|smmmsssmdd|.mmmsssmd.|.mmmssmdd.|..mmssdd..|....dd....`,
strike:`.......sww|......swws|.....swws.|....swws..|...swws...|a.swws....|aaows.....|.aaa......|hhaaa.....|hh..a.....`,
ember:`....GGG...|..GGggoG..|.GggGoyoG.|.GoGGGoGGG|GyyoGGGGgG|GoGGoyoGGG|GGgGGolyoG|.GGoGGoyG.|..GyoGGG..|...GGG....`,
blast:`....yy....|.o..yy..o.|..oyllyo..|..ylwwly..|yylwwwwlyy|yylwwwwlyy|..ylwwly..|..oyllyo..|.o..yy..o.|....yy....`,
frost:`....c.....|...wcC....|...wcC.c..|.c.wcCwcC.|wcCwcCwcC.|wcCwcCwcCD|wcCwcCwCCD|wCCwcCDCD.|.CDwCCDD..|...CDD....`,
volt:`....yyyy..|...yyyy...|..yyyy....|.yyyyyll..|.yyyylo...|...yyo....|..yyo.....|..yo......|.yo.......|.o........`,
pos:`...oooo...|..oyyyyo..|.oyykkyyo.|oyyykkyyyo|oykkkkkkyo|oykkkkkkyo|oyyykkyyyo|.oyykkyyo.|..oyyyyo..|...oooo...`,
neg:`...DDDD...|..DCCCCD..|.DCCCCCCD.|DCCCCCCCCD|DCkkkkkkCD|DCkkkkkkCD|DCCCCCCCCD|.DCCCCCCD.|..DCCCCD..|...DDDD...`,
grease:`....A.....|...AaA....|..AalaA...|..AaaaA...|.AalaaaA..|.AaaaaaAsd|.AaaaaaAmd|..AaaaAsmd|...AAA.smd|......smd.`,
thorn:`....s.....|..s.s.s...|...GgG.s..|.sGhhhG...|..ghGhgss.|ssGhhhG...|..sGgG.s..|..s.s.s...|....s.....|..........`,
film:`..pppppp..|.p......p.|p.w.....wp|p.w......p|p........p|p........p|p......w.p|.p....ww.p|..p....pp.|...pppp...`,
mine:`...cccc...|..c....c..|.c.ww...c.|c.w......c|c.w......c|c........c|c......w.c|.c....w.c.|..c....c..|...cccc...`,
heart:`.rr...rr..|rpprrrrrr.|rpwprrrrR.|rpprrrrrR.|rrrrrrrRR.|.rrrrrRR..|..rrrRR...|...rRR....|....R.....`,
}
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]}
export const tok={},tokW={}
for(const k in T){const r=T[k].split('|'),[c,x]=mk(12,12),[c2,x2]=mk(12,12);const on=(i,j)=>r[j]?.[i]&&r[j][i]!=='.'
  for(let j=-1;j<11;j++)for(let i=-1;i<11;i++){if(on(i,j)){x.fillStyle=PA[r[j][i]];x.fillRect(i+1,j+1,1,1);x2.fillStyle='#fff';x2.fillRect(i+1,j+1,1,1)}else if(on(i+1,j)||on(i-1,j)||on(i,j+1)||on(i,j-1)){x.fillStyle=x2.fillStyle=INK;x.fillRect(i+1,j+1,1,1);x2.fillStyle='#ffe9a0';x2.fillRect(i+1,j+1,1,1)}}
  tok[k]=c;tokW[k]=c2}
for(const t in row12)tok[t]=row12[t]
export const TC={fire:'#ff8a3a',oil:'#ffc23a',armor:'#c3d4ea',hit:'#dbe8f2',ember:'#ff7a4a',boom:'#c8a0ff',heart:'#ff6a70',frost:'#8ae8ff',volt:'#ffe45a',pos:'#ffd84a',neg:'#58c8f5',water:'#5ab8d0',ice:'#b4d6e6',spore:'#c090c0',food:'#9ad070',grease:'#e0a040',thorn:'#a8c890',film:'#ff9ab0',mine:'#aef6ff',exc:'#ff62b4'}
export const TN={fire:'火焰',oil:'油脂',armor:'护甲',hit:'打击',ember:'余烬',boom:'爆炸',heart:'生命',frost:'寒气',volt:'放电',pos:'正电',neg:'负电',water:'水分',ice:'冰',spore:'孢子',food:'养分',grease:'油甲',thorn:'棘刺',film:'黏膜',mine:'囊泡',exc:'兴奋'}
// 大数字 8×11
const DG={'/':'....##|....##|...##.|...##.|..##..|..##..|.##...|.##...|##....','0':`.####.|##..##|##..##|##..##|##..##|##..##|##..##|##..##|.####.`,'1':`..##..|.###..|####..|..##..|..##..|..##..|..##..|..##..|######`,'2':`.####.|##..##|....##|....##|...##.|..##..|.##...|##....|######`,'3':`.####.|##..##|....##|....##|..###.|....##|....##|##..##|.####.`,'4':`...##.|..###.|.####.|##.##.|##.##.|######|...##.|...##.|...##.`,'5':`######|##....|##....|#####.|....##|....##|....##|##..##|.####.`,'6':`.####.|##..##|##....|##....|#####.|##..##|##..##|##..##|.####.`,'7':`######|....##|....##|...##.|...##.|..##..|..##..|..##..|..##..`,'8':`.####.|##..##|##..##|##..##|.####.|##..##|##..##|##..##|.####.`,'9':`.####.|##..##|##..##|##..##|.#####|....##|....##|##..##|.####.`,'-':`......|......|......|......|######|######|......|......|......`,'+':`......|......|..##..|..##..|######|######|..##..|..##..|......`,'x':`......|......|......|##..##|.####.|..##..|.####.|##..##|......`}
const nc=new Map()
export function num(x,s,X,Y,c1='#ffffff',c2='#ffd24a',sc=1,al=.5,out=INK){s=String(s);const k=s+c1+c2+sc+out,w=s.length*7*sc;let t=nc.get(k);if(!t){t=mk(w+4,9*sc+5);paint(t[1],s,2,2,c1,c2,sc,out);t=t[0];if(nc.size>500)nc.clear();nc.set(k,t)}x.drawImage(t,Math.round(X-w*al)-2,Math.round(Y)-2)}
function paint(x,s,X,Y,c1,c2,sc,out){
  const go=(dx,dy,f)=>{for(let n=0;n<s.length;n++){const r=DG[s[n]].split('|');for(let j=0;j<9;j++)for(let i=0;i<6;i++)if(r[j][i]==='#'){x.fillStyle=f(j);x.fillRect(X+(n*7+i)*sc+dx,Y+j*sc+dy,sc,sc)}}}
  for(const[a,b]of[[-1,0],[1,0],[0,-1],[0,1],[1,1],[-1,1],[0,2],[1,2],[-1,2]])go(a,b,()=>out);go(0,0,j=>j<4?c1:c2)}
const tc=new Map()
// 羊皮纸上的字：深色、不描边。颜色按意思换成纸上看得清的一套
let pap=0;export const paper=v=>{pap=v}
// 名词的位置：写字时登记，悬停和长按用
export const TZ=[];let tzOn=true;export const setTZ=v=>{tzOn=v};const KW=/修复保护|材料牌|余烬灼烧|孢子侵蚀|久战力竭|放电|击破|冻结|结冰|蔓延|菌囊|穿透|释放|刻印|固有|停用|外壳|消耗|破裂|焚菌|滋长|碎冰|扩散|余电|寄生|蜕壳|分株|压住/g,kc=new Map()
export const zone=(x,y,w,h,o)=>{if(tzOn)TZ.push({x,y,w,h,...o})}
function kwZ(s,X,Y,al){let L=kc.get(s);if(L===undefined){L=[...s.matchAll(KW)].map(m=>[m[0],textW(s.slice(0,m.index)),textW(m[0])]);if(!L.length)L=null;else L.w=textW(s);kc.set(s,L)}if(L)for(const[k,a,w]of L)TZ.push({x:X-L.w*al+a,y:Y,w,h:13,s:k})}
const PM={'#9be08a':'#3f6b26','#ff8a7a':'#a8261e','#ff9a6a':'#a8261e','#aef6ff':'#1f5c94','#a8d8ff':'#1f5c94','#ffe08a':'#8e3c10','#ffd98a':'#8e3c10','#b8b0d0':'#643e32','#8f8aa8':'#7a5444','#a8a4c0':'#643e32','#6c6884':'#a88468','#ff8a3a':'#a8341c','#ffc23a':'#85560c','#c3d4ea':'#3a5480','#dbe8f2':'#46527a','#c8a0ff':'#5f2f9c','#ffd84a':'#85560c','#58c8f5':'#1f5c94','#ff6a70':'#a8261e','#ff7a4a':'#8a3a1c','#8ae8ff':'#1f6a8c','#5ab8d0':'#1f5c78','#b4d6e6':'#3a6484','#c090c0':'#6a3a78','#9ad070':'#3f6b26','#e0a040':'#85560c','#a8c890':'#4a6a2e','#ff9ab0':'#a83a58','#ffe45a':'#85560c','#ff62b4':'#a8125e'}
export function text(x,s,X,Y,c='#f2ead9',al=0,out=INK){s=String(s);if(tzOn)kwZ(s,X,Y,al);if(pap){c=PM[c]||(c===INK?INK:'#43241f');out=null}const k=s+c+out;let t=tc.get(k)
  if(!t){const gl=[...s].map(q=>GLYPHS[q]||GLYPHS['?']),w=gl.reduce((a,g)=>a+g[0],0),[a,q]=mk(w+4,20),m=new Set();let X0=2;for(const g of gl){g[1].forEach((r,j)=>{for(let i=0;i<12;i++)if(r>>(11-i)&1)m.add((j*999)+X0+i)});X0+=g[0]}
    const put=(d,cc)=>{q.fillStyle=cc;for(const v of m)q.fillRect(v%999+d[0],(v/999|0)+d[1],1,1)};if(out)for(const d of[[-1,0],[1,0],[0,-1],[0,1],[0,2],[1,1],[-1,1]])put(d,out);put([0,0],c);t={c:a,w};if(tc.size>900)tc.clear();tc.set(k,t)}
  x.drawImage(t.c,Math.round(X-t.w*al)-2,Math.round(Y)-3);return t.w}
export function panel(x,X,Y,w,h,o={}){const{f='#15152f',b='#5c587a',hi='#8a86a8',sh='#2c2a44',cut=2}=o;X=Math.round(X);Y=Math.round(Y)
  const R=(d,c)=>{x.fillStyle=c;x.fillRect(X+d+cut,Y+d,w-2*d-2*cut,h-2*d);x.fillRect(X+d,Y+d+cut,w-2*d,h-2*d-2*cut);if(cut>1)x.fillRect(X+d+1,Y+d+1,w-2*d-2,h-2*d-2)}
  R(-1,INK);R(0,sh);x.fillStyle=b;x.fillRect(X+cut,Y,w-2*cut,1);x.fillRect(X,Y+cut,1,h-2*cut);x.fillStyle=hi;x.fillRect(X+cut,Y,Math.min(10,w/4|0),1);x.fillRect(X,Y+cut,1,Math.min(5,h/3|0));R(1,INK);R(2,f)}
export const ic={}
export async function loadIcons(m){await Promise.all(Object.entries(m).map(async([k,u])=>{const i=new Image();i.src=u;await i.decode();const[c,x]=mk(i.width,i.height);x.drawImage(i,0,0);ic[k]=c;const[d,y]=mk(i.width,i.height);y.drawImage(i,0,0);y.globalCompositeOperation='source-in';y.fillStyle='#fff';y.fillRect(0,0,i.width,i.height);ic[k+'_w']=d}))}
export const textW=s=>[...String(s)].reduce((a,q)=>a+(GLYPHS[q]||GLYPHS['?'])[0],0)
// 羊皮纸、木牌、铜边按钮
export function sheet(x,X,Y,w,h,o={}){X=Math.round(X);Y=Math.round(Y);const{f='#dcb98c',hi='#f2dab0',sh='#b08a62'}=o;x.fillStyle='rgba(10,6,16,.35)';x.fillRect(X+2,Y+h,w-2,2);x.fillStyle=INK;x.fillRect(X,Y-1,w,h+2);x.fillRect(X-1,Y,w+2,h);x.fillStyle=f;x.fillRect(X,Y,w,h);x.fillStyle=hi;x.fillRect(X,Y,w,1);x.fillRect(X,Y,1,h);x.fillStyle=sh;x.fillRect(X,Y+h-1,w,1);x.fillRect(X+w-1,Y,1,h);x.fillRect(X+3,Y+3,w-6,1);x.fillRect(X+3,Y+h-4,w-6,1)
  // 毛边：固定位置缺几个像素
  x.fillStyle=INK;for(let i=0;i<w;i++){const k=(i*7919+w*31)%97;if(k<5){x.fillRect(X+i,Y,1+(k&1),1)}if(k>91)x.fillRect(X+i,Y+h-1,1+(k&1),1)}for(let j=2;j<h-2;j++){const k=(j*6007+h*17)%89;if(k<4)x.fillRect(X,Y+j,1,1);if(k>85)x.fillRect(X+w-1,Y+j,1,1)}
  if(o.b){x.fillStyle=o.b;x.fillRect(X+3,Y+3,w-6,1);x.fillRect(X+3,Y+h-4,w-6,1)}}
export function plaque(x,X,Y,w,h,o={}){X=Math.round(X);Y=Math.round(Y);const{f='#7a4436',hi='#a8684e',sh='#4a2622',g='#d89a3c'}=o;x.fillStyle=INK;x.fillRect(X,Y-1,w,h+3);x.fillRect(X-1,Y,w+2,h+1);x.fillStyle=sh;x.fillRect(X,Y,w,h+1);x.fillStyle=f;x.fillRect(X,Y,w,h-1);x.fillStyle=hi;x.fillRect(X,Y,w,1);x.fillStyle=sh;for(let i=6;i<w-8;i+=17)x.fillRect(X+i+(i*13)%7,Y+5+(i*7)%(h-9),7,1)
  if(g)for(const[a,b]of[[1,1],[w-3,1],[1,h-4],[w-3,h-4]]){x.fillStyle=g;x.fillRect(X+a,Y+b,2,2);x.fillStyle='#fff0b0';x.fillRect(X+a,Y+b,1,1)}}
// 两头带尖的铜框按钮
export function brass(x,X,Y,w,h,o={}){X=Math.round(X);Y=Math.round(Y);const{f='#2f5686',hi='#4f7fb4',sh='#1f3a60',g='#d8923a',g2='#ffd88a',down=0}=o,m=h>>1;Y+=down;const shp=(d,c)=>{x.fillStyle=c;for(let j=d;j<h-d;j++){const e=Math.max(0,5-Math.min(j,h-1-j))*0+Math.abs(j-m)*.45;const a=Math.round(e)+d;x.fillRect(X+a-4,Y+j,w-2*a+8,1)}}
  x.fillStyle=INK;x.fillRect(X,Y+h-1,w,4-down);shp(-1,INK);shp(0,g);x.fillStyle=g2;x.fillRect(X+6,Y,w-12,1);shp(2,INK);shp(3,f);x.fillStyle=hi;x.fillRect(X+6,Y+3,w-12,2);x.fillStyle=sh;x.fillRect(X+6,Y+h-5,w-12,2)}
export function ribbon(x,X,Y,w,o={}){X=Math.round(X);Y=Math.round(Y);const{f='#a8383e',hi='#d0605a',sh='#6a1f30'}=o;for(const s of[-1,1]){const a=s<0?X-9:X+w-3;x.fillStyle=INK;x.fillRect(a-1,Y+4,14,14);x.fillStyle=sh;x.fillRect(a,Y+5,12,12);x.fillStyle=INK;for(let j=0;j<5;j++)x.fillRect(s<0?a-1:a+12-(4-j)+0,Y+7+j,s<0?5-Math.abs(2-j)*1-1:5-Math.abs(2-j)-0,1)}
  x.fillStyle=INK;x.fillRect(X-1,Y-1,w+2,17);x.fillStyle=f;x.fillRect(X,Y,w,15);x.fillStyle=hi;x.fillRect(X,Y,w,2);x.fillStyle=sh;x.fillRect(X,Y+13,w,2)}

// 一行字按宽度折行（中文按字断，标点不放行首）
export function wrap(s,w){const L=[];let l='',n=0;for(const c of String(s)){if(c==='\n'){L.push(l);l='';n=0;continue}const z=(GLYPHS[c]||GLYPHS['?'])[0];if(n+z>w&&!'，。、；：！？）」'.includes(c)){L.push(l);l='';n=0}l+=c;n+=z}if(l)L.push(l);return L}
