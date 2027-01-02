// 名词说明和规则页展开
const k=await ev(()=>api.k);await ev(async()=>{const{G,S,U}=api;G.newRun();G.pickMon(7);S.enter();api.B.RXS.forEach(r=>api.B.seen.add(r.k));U.openBook('rule');await api.step(100);api.frame()});await shot('out/shots/rule1.png')
const z=await ev(()=>{const z=api.TZ.find(z=>z.s==='扩散')||api.TZ.find(z=>z.t==='spore');return z&&[z.x+4,z.y+6]});console.log(z)
await ev(async([x,y])=>{api.TP.input.move(x,y,'mouse');for(let i=0;i<6;i++){await api.step(100);api.frame()}},z);await shot('out/shots/rule2.png')
await ev(async()=>{api.TP.input.off();api.U.input.wheel(330);await api.step(100);api.frame()})
const t=await ev(()=>api.S.hits().length);await ev(async()=>{const h=api.B;for(let y=60;y<330;y+=12){}});await shot('out/shots/rule3.png')
