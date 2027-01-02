// 长文字的器官、牌、刻印在战利品、详情、图鉴里放不放得下
const pre=(process.env.O||'out/shots/')+'/v11'+(process.env.P||'d')+'-';const f=async(ms,n)=>{await ev(async ms=>{await api.step(ms);api.frame()},ms);await shot(pre+n+'.png')}
await ev(()=>{let s=11;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};const{G,S}=api,C=b=>KK.CAT.find(c=>c.base===b);G.meta.best=6;G.newRun();G.pickMon(7);S.enter();const r=G.run;r.gold=40;r.wave=6;r.units[0].organs=[C('forge'),C('mother'),C('hypha')].map(G.catSpec);r.units[0].organs[0].add=['husk'];r.drop={organ:['forge','rimer','jaw'].map(C).map(c=>({...KK.catSpec(c),rar:c.rar})),card:['shift','seed','graft'],seal:['husk','insul','deep'],max:{organ:1,card:1,seal:1},pick:{organ:[1],card:[],seal:[]}};r.foe=r.offer[0];r.phase='drop';G.phase='drop';S.enter()});await f(1600,'drop')
await ev(()=>{const S=api.S,h=S.hits().find(h=>h.id==='dorgan0');});
await ev(()=>{api.G.doneDrop();api.S.enter();api.S.ui({sel:{k:'own',u:0,i:0}})});await f(1000,'own')
await ev(()=>{api.S.ui({sel:{k:'own',u:0,i:1}})});await f(200,'own2')
for(const[t,y]of[['rule',0],['seal',0],['card',900],['org',1500]]){await ev(([t,y])=>{api.U.openBook(t)},[t,y]);if(t==='rule')await ev(async()=>{api.frame();const h=api.S.hits().find(h=>h.id==='bk0');});await ev(y=>{api.U.input.wheel(y)},y);await f(500,'b'+t)}
