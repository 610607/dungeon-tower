// 拖动和点选：真实指针事件逐种走一遍，核对结果，截拖动中的图。最后一行写通过几项
let N=0,ok=0,n=0;const TY=process.env.TY||'mouse',O=(process.env.O||'out/shots/')+'/'+TY+'-d';const k=await ev(()=>api.k);
const pe=(t,x,y)=>ev(([t,x,y,ty,kk])=>{const d=devicePixelRatio;window.dispatchEvent(new PointerEvent(t,{clientX:x*kk/d,clientY:y*kk/d,pointerType:ty,bubbles:true}))},[t,x,y,TY,k]);
const st=(n,ms=60)=>ev(async([n,ms])=>{for(let i=0;i<n;i++){await api.step(ms);api.frame()}},[n,ms]);
const V=()=>ev(()=>{const r=api.G.run,n=o=>o?KK.mk(o).n:'-';return{u:r.units.map(u=>KK.MONS[u.mon].n+':'+u.organs.map(n).join()),bag:r.bag.map(n).join(),seal:r.seals.join(),deck:r.deck.length,gold:r.gold,shop:[r.shop.organs.length,r.shop.seals.length,r.shop.cards.length].join()}});
const hz=(id,a=.5,b=.5)=>ev(([id,a,b])=>{const h=api.S.hits().find(h=>h.id===id);return h&&[h.x+h.w*a,h.y+h.h*b]},[id,a,b]);
const tap=async id=>{const p=await hz(id);if(!p)return console.log('没有',id);await pe('pointermove',...p);await pe('pointerdown',...p);await pe('pointerup',...p);await st(12)};
const ck=async(w,f)=>{n++;const v=await V();if(f(v))ok++;else console.log('不对：'+w,JSON.stringify(v))};
const off=TY==='touch'?26:10,D=async(w,a,b,f,{hold=3,raw}={})=>{if(!a||!b){n++;console.log(w,'没有位置',a,b);return}const c=raw?b:[b[0],b[1]+off];await pe('pointermove',...a);await pe('pointerdown',...a);for(let i=1;i<=6;i++){await pe('pointermove',a[0]+(c[0]-a[0])*i/6,a[1]+(c[1]-a[1])*i/6);await st(1,30)}await st(hold);await pe('pointermove',...c);await st(1);await shot(O+(N++)+'.png');await pe('pointerup',...c);await st(14);await ck(w,f)};
const tab=t=>ev(t=>api.S.ui({tab:t,sel:null}),t).then(()=>st(3));
await ev(async()=>{let s=5;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};const{G,S}=api;G.newRun();G.pickMon(5);const r=G.run,C=n=>KK.catSpec(KK.CAT.find(c=>c.name===n));for(let w=1;w<4;w++){G.won(G.fight(0));G.doneDrop()}G.pickMon(3);for(let w=4;w<7;w++){G.won(G.fight(0));G.doneDrop()}G.pickMon(0);r.units[0].organs=[C('正极'),C('负极'),C('火腺')];r.units[0].organs[2].add=['kiln'];r.units[1].organs=[C('霜腺'),null,null];r.units[2].organs=[C('油腺'),C('火腺'),null];r.bag=[C('骨刺')];r.seals=['pierce'];r.gold=60;G.save();S.enter();await api.step(200)});await st(12);
await D('同魔物交换',await hz('o0_0'),await hz('o0_2'),v=>v.u[0]==='电鳗:火腺〔煨烧〕,负极,正极');
await D('跨魔物移到空位',await hz('o0_1'),await hz('o1_1'),v=>v.u[1]==='雪怪:霜腺,负极,-'&&v.u[0]==='电鳗:火腺〔煨烧〕,-,正极');
await D('拖到头像，放进第一个空位',await hz('o0_2'),await hz('un2'),v=>v.u[2]==='史莱姆:油腺,火腺,正极');
await D('拖到空处，不变',await hz('o0_0'),[20,60],v=>v.u[0]==='电鳗:火腺〔煨烧〕,-,-');
await tab('bag');await D('仓库器官替换',await hz('bag0',.5,.3),await hz('o1_0'),v=>v.u[1]==='雪怪:骨刺,负极,-'&&v.bag==='霜腺');
await D('刻印安装',await hz('seal0',.5,.3),await hz('o1_0'),v=>v.u[1]==='雪怪:骨刺〔穿透〕,负极,-'&&v.seal==='');
await D('卸下',await hz('o2_2'),[await ev(()=>api.B.W-150),170],v=>v.u[2]==='史莱姆:油腺,火腺,-'&&v.bag==='霜腺,正极');
await tab('bag');await D('卖出',await hz('bag1',.5,.3),[await ev(()=>api.B.W-150),await ev(()=>api.B.H-60)],v=>v.bag==='霜腺'&&v.gold===61);
await tab('shop');const g0=(await V()).gold;await D('买器官装上',await hz('buy1',.5,.3),await hz('o0_1'),v=>v.gold<g0&&v.shop==='4,2,3'&&!v.u[0].includes('-,-'));
const c1=await V();await D('买器官进仓库',await hz('buy0',.5,.3),await hz('tbag'),v=>v.shop==='3,2,3'&&v.bag.split(',').length===c1.bag.split(',').length+1);
await D('买牌',await hz('bcard1',.5,.3),[120,100],v=>v.deck===c1.deck+1&&v.shop==='3,2,2');
await tab('deck');await D('删牌',await ev(()=>{const h=api.S.hits().find(h=>/^card/.test(h.id));return h&&[h.x+h.w/2,h.y+20]}),[await ev(()=>api.B.W-150),await ev(()=>api.B.H-60)],v=>v.deck===c1.deck);
const s0=await ev(()=>api.S.hits().find(h=>/^st/.test(h.id)&&h.src?.u===0)),sx=[s0.x+s0.w/2,s0.y+s0.h/2];await D('舞台上魔物换位',sx,[30,sx[1]],v=>v.u[2].startsWith('电鳗'),{raw:1});
await D('队伍表里换位',await hz('un2'),await hz('un0'),v=>v.u[0].startsWith('电鳗'),{raw:1});
// 点选：选中器官，再点一格就交换；跨魔物也行
await tab('go');const t0=await V();await tap('o0_0');await tap('o2_1');await ck('点选后点另一格交换',v=>v.u[0].split(':')[1].startsWith('火腺,')&&v.u[2]==='史莱姆:油腺,火腺〔煨烧〕,-');await tap('o2_1');await tap('o2_1');await ck('再点一次取消',v=>v.u[2]==='史莱姆:油腺,火腺〔煨烧〕,-');await tap('un0');await tap('o2_1');
await tap('os');await tap('o2_0');await ck('点选移动刻印',v=>v.u[2]==='史莱姆:油腺〔煨烧〕,火腺,-');await tap('us');await ck('卸刻印',v=>v.u[2]==='史莱姆:油腺,火腺,-'&&v.seal==='kiln');await ck('换装、刻印、站位不花魔素',v=>v.gold===t0.gold);
await tab('bag');await tap('bag0');await tap('o2_2');await ck('点选安装',v=>!v.u[2].endsWith('-'));await tap('fwd2');await ck('前移',v=>v.u[1].startsWith('史莱姆'));
await tab('shop');await tap('buy0');await tap('lock');const L=await ev(()=>KK.mk(api.G.run.shop.organs.find(o=>o.lock).o).n);await tap('re');n++;if(await ev(L=>api.G.run.shop.organs.some(o=>o.lock&&KK.mk(o.o).n===L)&&api.G.run.shop.organs.length===5,L))ok++;else console.log('锁定丢了');
await ev(()=>{api.G.run.gold=13});await st(2);await tap('slot1');await ck('第 4 格 5 魔素',v=>v.gold===8&&v.u[1].split(',').length===4);await tap('slot1');await ck('第 5 格 8 魔素',v=>v.gold===0&&v.u[1].split(',').length===5);n++;if(!await hz('slot1'))ok++;else console.log('第 6 格');await ev(()=>{api.G.run.gold=200});await tab('deck');for(let i=0;i<40;i++){const id=await ev(()=>api.S.hits().find(h=>/^card/.test(h.id))?.id);if(!id)break;if(!await hz('dc'))await tap(id);await tap('dc');if((await V()).deck===0)break}await ck('牌能删到 0 张',v=>v.deck===0);
console.log(TY,'通过',ok,'/',n)
