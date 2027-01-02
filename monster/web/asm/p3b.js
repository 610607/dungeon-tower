const byN=(n,a,b,c)=>n<=3?a:n<=8?b:c
const bubble=(x,X,Y,load,t,o={})=>{const r=o.r||9;X=Math.round(X);Y=Math.round(Y);disc(x,X,Y,r+1,INK);disc(x,X,Y,r,'#3a6a86');disc(x,X,Y,r-1,'#22405c');const L=Object.keys(load||{}).filter(t=>mi[t]);L.slice(0,1).forEach(t=>x.drawImage(mi[t],X-4,Y-5));x.fillStyle='#d8fbff';x.fillRect(X-r+3,Y-r+4,2,2);x.fillRect(X-r+5,Y-r+3,2,1);if(t!==undefined)num(x,t,X+r-1,Y+1,'#fff','#aef6ff',1,.5)}
const bub2=[];const flyBub=(load,t,a,b,ms=520)=>new Promise(r=>bub2.push({load,t,a,b,d:ms/1000,T:0,r}))
// 一批方块从器官打到对面：外壳先拦，其余掉进对方的身体盘
async function animSend(e,Q){const o=e.i>=0&&VO(e.q,e.i),U=UN[e.q],K2=UN[e.to],near=e.i<0,blk={};for(const b of Q){if(b.k==='block')blk[b.t]=(blk[b.t]||0)+b.n;if(b.k==='catch')for(const t in b.load)blk[t]=(blk[t]||0)+b.load[t]}const clear=Q.some(b=>b.k==='land'||b.k==='block'||b.k==='catch')
  foc=new Set([e.q,e.to]);darkT=.35;if(o){o.glow=1.4;U.sq.v-=2.4;sq(o,1);U.ang=1;if(U.lean)U.lean.v+=1.6;await wait(200)}else if(e.back)label(e.load.water?'化水':'反击',sx(e.q),GY-tall(e.q)-6,'#c8f0a8')
  const src=near?hitP(e.q):null,L=Object.entries(e.load).flatMap(([t,n])=>Array(n).fill(t)),J=[],dt=Math.min(95,460/L.length);let hitS=0;const tray=mon(e.to)
  for(const t of L){const a=src||wireP(e.q,e.i),sh=!clear||blk[t]>0;if(clear&&sh)blk[t]--;if(o)sq(o,.8);J.push(flyTok(t,[a[0],a[1]],sh?hitP(e.to):[sx(e.to)+rnd(-14,14)*(isO(e.to)?2.4:.8),TRY()+10],{ms:430,h:54}).then(()=>{if(!clear){ring2(...hitP(e.to),TC[t]);return}if(sh){hitS++;return}tray.body[t]=(tray.body[t]||0)+1;sync(e.to);const it=[...BIN[e.to]].reverse().find(i=>i.t===t&&i.x===null);if(it)it.y=-3,it.vy=-70;dust(sx(e.to),TRY()+20,4);K2.hx&&(K2.hx.v+=24)}));await wait(dt)}
  await Promise.all(J);if(hitS){chainS=1;for(const b of Q)if(b.k==='block'||b.k==='catch')shellHit(b)}show(Q.at(-1)||e);if(o)o.glow=0;U.ang=0;darkT=0;await wait(hitS?300:140)}
// 外壳起作用：护甲碎、油甲烧或溅、黏膜粘住
function shellHit(b){const[x,y]=hitP(b.q);if(b.k==='catch'){dome(b.q,['#ffc8d8','#b85a78','#ff9ab0']);label('拦下',x,y-26,'#ffb8cc');for(const t in b.load)for(let i=0;i<b.load[t];i++)fx.add({life:.5,dr(X,k){X.drawImage(mi[t],Math.round(mix(x+rnd(-1,1),shP(b.q,'film')[0],k*k))-4,Math.round(mix(y+i*6-8,shP(b.q,'film')[1],k*k)))}})}
  else if(b.w==='grease'){dome(b.q,['#ffd88a','#a8641e','#e8a02a']);if(b.m){for(let i=0;i<14;i++)puff(fx,x+rnd(-8,8),y+rnd(-30,30),{vy:-rnd(20,80),r:rnd(2,5),life:rnd(.3,.6)});label('油甲引燃',x,y-26,'#ffb060')}else for(let i=0;i<16;i++)spark(fx,x,y,{vx:fd(b.q)*rnd(20,190),vy:rnd(-150,20),c:R.OIL,life:rnd(.3,.6),w:2,floor:GY+8})}
  else crackShield(b.q,b.n)}
