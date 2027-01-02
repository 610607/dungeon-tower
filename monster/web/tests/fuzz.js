// 随机局面里把整个画面扫一遍，看详情会不会报错、出现 undefined。用 out/bt.html，SEED 种子，N 局数
p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,400)));
const SEED=+(process.env.SEED||1),N=+(process.env.N||3);let bad=0
for(let g=0;g<N;g++){const r=await ev(async seed=>{const{B,TP}=api,K=KK;let s=seed*7919+13;const rd=()=>{s=(s*16807)%2147483647;return s/2147483647},R=n=>Math.floor(rd()*n),seen=new Set,bad=[],cs=Object.keys(K.CARDS)
 const sweep=async tag=>{await api.step(50);api.frame();for(let y=4;y<B.H;y+=9)for(let x=4;x<B.W;x+=9){const t=TP.dbg.probe(x,y,0);if(!t)continue;const j=JSON.stringify(t);if(/undefined|NaN|null,"/.test(j)&&!/"ex"/.test(j)||/\{[a-z]+\}/.test(j))bad.push(tag+j.slice(0,160));seen.add(tag+t.n)}}
 const org=()=>{if(!R(6))return null;const c=K.CAT[R(K.CAT.length)],o={base:c.base,add:[],...(c.out?{out:c.out}:{})},k=K.SEALS[R(K.SEALS.length)];if(!R(2)&&K.sealOk(o,k))o.add=[k];return o}
 const wave=1+R(15),st=mkS({me:Array.from({length:1+R(3)},()=>({mon:R(12),organs:[{base:'spike',add:[]},...Array.from({length:2+R(3)},org)]})),team:K.genTeam(wave,rd,{hero:R(3),vet:!R(3)}),hand:Array.from({length:3+R(12)},()=>cs[R(cs.length)]),wave,seed})
 for(const m of st.sides.flatMap(a=>a.mons)){for(const t of['oil','fire','spore','ice','bleed','food','exc'])if(!R(3))m.body[t]=1+R(3);for(const o of m.organs)if(o){if(!R(5))o.off=1+R(2);else if(!R(5))o.pin=1;else if(!R(5))o.bag.ice=1+R(3)}}
 B.load(st);await api.step(700);await sweep('战');for(let k=0;k<5&&api.hand().length;k++){const i=R(api.hand().length),T=api.targets(api.st,api.hand()[i].a);api.ui({sel:i,hovT:T.length?T[R(T.length)]:null});await sweep('预');api.ui({sel:-1,hovT:null});if(T.length){api.play(i,T[R(T.length)]);for(let b=0;api.busy()&&b<200;b++)await api.step(100);if(api.st.over)break}}
 return{n:seen.size,bad:[...new Set(bad)].slice(0,6),wave,mism:api.mism.length,hand:api.hand().length}},SEED*100+g);bad+=r.bad.length+r.mism;console.log(JSON.stringify(r))}
console.log('不对的',bad)
