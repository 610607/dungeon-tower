// 整局：界面全靠点击区点，战斗用贪心出牌。SEED 种子，MS 限时，WEAK=0.1 时敌方生命乘这个数（看得到后面几波、招募和通关），FAST=1 不画 3D。每进一个阶段顺手读档一次
const SEED=+(process.env.SEED||1);
const r=await ev(async([seed,ms,weak,fast])=>{if(fast)api.B.v.draw=()=>{};const t0=performance.now();let s=seed*7919+13;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};const R=n=>Math.floor(Math.random()*n),G=api.G,log=[],J=JSON.stringify;window.onerror=m=>log.push('ERR '+m);
 G.meta.best=6;G.newRun();api.S.enter();const step=async m=>{await api.step(m);api.frame()};
 const tap=async id=>{api.frame();const h=api.S.hits().filter(h=>h.id===id&&h.fn).at(-1);if(!h)return false;const x=h.x+h.w/2,y=h.y+h.h/2;api.U.input.down(x,y,'touch');api.U.input.up(x,y);await step(120);return true};
 const ids=p=>{api.frame();return api.S.hits().filter(h=>h.fn&&p.test(h.id)).map(h=>h.id)},any=async p=>{const L=ids(p);return L.length?(await tap(L[R(L.length)]),true):false};
 const re=w=>{const a=J(G.run),p=G.phase;if(!G.load()||J(G.run)!==a||G.phase!==p)log.push('读档不同 '+w)};
 let fights=0,acts=0,plays=0;const weaken=()=>{if(weak)for(const f of[...G.run.offer,G.run.elite,G.run.boss])for(const u of f.units)if(!u.wk){u.life=Math.ceil(u.life*weak);u.wk=1}};
 while(performance.now()-t0<ms){const ph=G.phase;
  if(ph==='pick'||ph==='recruit'){await any(/^m\d/);if(!await tap('pick')){log.push('no pick');break}await step(900);log.push(ph+':'+G.run.units.map(u=>KK.MONS[u.mon].n).join());continue}
  if(ph==='drop'){re('drop');const d=G.run.drop;for(const k of['organ','card','seal'])for(let i=0;i<d.max[k];i++)await any(new RegExp('^d'+k));if(!R(3)){await tap('look');await any(/^o\d_/);await tap('tbag');const p=J(G.run.drop.pick);await tap('goD');if(J(G.run.drop.pick)!==p)log.push('选择丢了')}for(const k of['organ','card','seal'])if(G.run.drop.pick[k].length>d.max[k])log.push('多选超了');await tap('dropok');await step(900);continue}
  if(ph==='over'){log.push('over w'+G.run.wave);await tap('again');await step(900);continue}
  if(ph==='tend'){re('tend');weaken();const val=r=>r.units.flatMap(u=>u.organs).filter(Boolean).length;
   for(const[t,p]of[['tbag',/^(bag|seal)\d/],['tshop',/^(buy|bseal|bcard)\d/]]){await tap(t);for(let n=0;n<7;n++){const L=ids(p);if(!L.length)break;const id=L[R(L.length)];if(!await tap(id))continue;acts++;if(id.startsWith('bcard')){await tap('bc');continue}if(t==='tshop'&&R(3)===0){await tap('bc');continue}
     // 先找空格，没有就随便换一个
     const E=G.run.units.flatMap((u,a)=>u.organs.map((o,i)=>o?null:'o'+a+'_'+i)).filter(Boolean),O=ids(/^o\d_/);await tap(E.length&&!/seal/.test(id)?E[0]:O[R(O.length)]);if(t==='tshop')await tap('buyok');await step(200);await tap('t'+t.slice(1))}}
   if(!R(3)){await tap('tshop');if(await any(/^buy\d/))await tap('lock');await tap('re')}
   await any(/^slot/);await any(/^life/);if(R(2))await any(/^fwd\d/);await tap('tdeck');if(!R(4)){await any(/^card/);await tap('dc')}
   if(R(2)){await tap('tgo');await any(/^o\d_/);await any(/^o\d_/);await tap('rm')}
   for(let u=0;u<G.run.units.length;u++)if(!G.run.units[u].organs.some(Boolean)){await tap('tbag');let L=ids(/^bag/);if(!L.length){await tap('tgo');const v=G.run.units.findIndex(x=>x.organs.filter(Boolean).length>1),i=G.run.units[v]?.organs.findIndex(Boolean);await tap('o'+v+'_'+i);await tap('o'+u+'_0')}else{await tap(L[0]);await tap('o'+u+'_0')}}
   await tap('tgo');await any(/^(elite|boss)$/);await any(/^f\d/);if(!await tap('goT')){log.push('no goT');break}let w=0;while(G.phase!=='fight'&&w<3000){await step(200);w+=200}if(G.phase!=='fight'){log.push('no fight '+J(G.run.units));break}continue}
  if(ph==='fight'){const settle=async m=>{let b=0;while(api.busy()&&b<m&&G.phase==='fight'){await api.step(300);b+=300}return b<m};if(!await settle(12000)){log.push('STUCK open');break}fights++;let tn=0;const E=(z,k)=>z.sides[k].mons.reduce((a,m)=>a+Math.max(0,m.body.life),0);
   while(G.phase==='fight'&&performance.now()-t0<ms){for(let j=0;j<8&&G.phase==='fight'&&!api.st.over;j++){const sc=r=>{const r2=r.s.over?r:api.run(r.s,{c:'end'});return(r.s.over==='win'?999:0)+E(r2.s,0)*1.2-E(r2.s,1)*1.3};let bs=null,bv=sc({s:api.st})+.01;const seen=new Set();api.hand().forEach((c,i)=>{if(seen.has(c.a))return;seen.add(c.a);for(const t of api.targets(api.st,c.a)){const v=sc(api.run(api.st,{c:c.a,q:t.q,i:t.i}));if(v>bv){bv=v;bs=[i,t]}}});if(!bs)break;api.play(...bs);plays++;if(!await settle(20000)){log.push('STUCK play');return{log}}if(!R(3))api.frame()}
    if(G.phase!=='fight')break;if(api.st.over){if(!await settle(40000)){log.push('STUCK over');return{log}}await step(600);continue}api.endTurn();if(!await settle(60000)){log.push('STUCK end');return{log}}if(++tn>40){log.push('太久');return{log}}}
   await step(900);log.push('w'+G.run.wave+' t'+tn+' → '+G.phase);continue}
  log.push('?'+ph);break}
 return{log,fights,acts,plays,mism:api.mism.length,deck:G.run?.deck?.length,units:G.run?.units?.map(u=>u.organs.length+'/'+u.life)}},[SEED,+(process.env.MS||75000),+(process.env.WEAK||0),!!process.env.FAST])
console.log(SEED,JSON.stringify(r))
