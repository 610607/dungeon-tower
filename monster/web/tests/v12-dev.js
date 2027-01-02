// 调试场：开发包里走一遍，正式包里不存在
const E=f=>ev(f)
console.log('dev' ,await E(()=>!!window.dev));await p.waitForTimeout(300)
await E(()=>{localStorage.setItem('ml-art-run','keep');dev.enter('empty')})
const R=await E(()=>{const o={};const d=dev;o.start=d.st.sides.map(s=>s.mons.map(m=>m.id+m.name));
 // 雪怪对匕首：外壳冰和装备注入冰
 d.edit(()=>{d.st.sides[1].mons[0].wall.ice=3;d.st.sides[0].mons[0].organs[0].bag.hit=1;d.st.sides[0].hand=['tap','stim','go']});d.go({c:'tap',u:0,oi:0});o.a=d.st.sides[1].mons[0].body.life;d.reset();
 d.edit(()=>{d.st.sides[1].mons[0].wall.ice=0;d.st.sides[0].mons[0].organs[1]=KK.mkOrgan(KK.catSpec(KK.CAT.find(c=>c.base==='crack')))});d.go({inject:[1,0,0],load:{ice:3}});o.b=[d.st.sides[1].mons[0].body.life,d.st.sides[0].mons[0].organs[1].bag.hit];
 d.go({end:1});o.turn=d.st.turn;const j=d.dump(),want=JSON.stringify(d.st);d.load(j);o.same=JSON.stringify(d.st)===want;d.undo();d.edit(()=>{d.st.sides[1].mons=[]});o.w=d.wrong();const t=d.st.turn;d.go({end:1});o.block=d.st.turn===t;d.undo();d.peek(-1);o.save=localStorage.getItem('ml-art-run');o.j=j;return o})
fs.writeFileSync('out/shots/scene.json',R.j);delete R.j;console.log(JSON.stringify(R));await p.click('#devb');await p.waitForTimeout(200);await ev(async()=>{await api.step(600)});await shot('out/shots/dev.png')
