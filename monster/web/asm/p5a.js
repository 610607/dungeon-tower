// 沙漏：结束回合后自动释放
export const glass=(x,X,Y,c)=>{x.fillStyle=c;x.fillRect(X,Y,7,1);x.fillRect(X,Y+8,7,1);for(let j=0;j<3;j++){x.fillRect(X+1+j,Y+1+j,5-j*2,1);x.fillRect(X+1+j,Y+7-j,5-j*2,1)}x.fillRect(X+3,Y+4,1,1)}
export const arrow=(x,X,Y,c='#ffe08a')=>{x.fillStyle=c;x.fillRect(X,Y-1,5,2);for(let j=0;j<4;j++)x.fillRect(X+4+j,Y-4+j,1,8-j*2)}
// 导线：从左到右把我方器官串成一条；黄点往敌人走，蓝点往后排走
function wire(x){const row=rowM().filter(vis),pts=[];for(const q of row)for(const i of[...seats(q),...cysts(q)])pts.push([...wireP(q,i),q,i])
  const path=[];pts.forEach((p,i)=>{if(i){const a=pts[i-1];if(a[2]!==p[2]){const xa=Math.max(a[0],sx(a[2])+halfW(a[2])*.9),xb=Math.min(p[0],sx(p[2])-halfW(p[2])*.9);if(a[1]<GY)path.push([xa,GY+3]);if(p[1]<GY)path.push([xb,GY+3])}}path.push(p)})
  const seg=[];let L=0;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);seg.push([a,b,L,l]);L+=l}
  const live=pv?.ev.some(e=>e.k==='mv'||e.k==='zap')||busy&&chain[chainOn]?.mv||['pos','neg'].includes(hand[sel]?.a);if(!live&&!pts.some(([,,q,i])=>{const g=org(q,i);return g&&(g.bag.pos||g.bag.neg||g.own?.some(t=>t==='pos'||t==='neg'))}))return;for(const[c,w,o]of[[INK,5,-2],[live?'#d8a84a':'#7a6a72',3,-1]])for(const[a,b]of seg)line(x,a[0]+o,a[1]+o,b[0]+o,b[1]+o,c,w)
  const dot=(s,c,c2)=>{for(const[a,b,l0,l]of seg)if(s>=l0&&s<l0+l){const t=(s-l0)/l,X=Math.round(mix(a[0],b[0],t)),Y=Math.round(mix(a[1],b[1],t));disc(x,X,Y,3,INK);disc(x,X,Y,2,c);x.fillStyle=c2;x.fillRect(X-1,Y-1,2,2);return}}
  if(live)for(let s=(T*26)%44;s<L;s+=44)dot(s,'#ffd84a','#ffffff');if(live)for(let s=L-((T*26+22)%44);s>0;s-=44)dot(s,'#3f9cf0','#e0ffff')}
