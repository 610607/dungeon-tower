// 存档：旧版存档迁移的几种情形、读不懂的存档、各阶段读档接着做、战斗中读档。最后一行写通过几项
const r=await ev(async()=>{const out=[],{G,S,B}=api,LS=localStorage,J=JSON.stringify;let ok=0,n=0;const is=(w,c,x)=>{n++;if(c)ok++;else out.push('不对：'+w+' '+(x===undefined?'':J(x)))};const tick=async k=>{for(let i=0;i<(k||6);i++){await api.step(60);api.frame()}},click=async id=>{api.frame();const h=S.hits().filter(h=>h.id===id&&h.fn).at(-1);if(!h)return false;const x=h.x+h.w/2,y=h.y+h.h/2;api.U.input.down(x,y,'mouse');api.U.input.up(x,y);await tick(12);return true}
 const clr=()=>{LS.removeItem('ml-art-run');LS.removeItem('ml-art-run-v1');LS.removeItem('ml-art-run-v1-old');G.notice=null;G.meta.best=9;G.meta.clears=2};const o=(base,x={})=>({base,out:'foe',add:[],...x}),U=(i,mon,organs,life=30)=>({id:'m'+i,mon,life,organs});
 const old=x=>({wave:2,asc:0,gold:4,kills:1,units:[U(1,0,[o('fire'),o('oil'),null])],plays:2,fuse:false,deck:['go','go','armor','fire','oil'],bag:[],seals:[],shop:null,cutCost:1,log:['斥候'],offer:[{units:[],gold:5}],elite:{units:[]},...x});
 const load=async x=>{const t=typeof x==='string'?x:J(x);LS.setItem('ml-art-run',t);const y=G.load();if(!y)G.newRun();S.enter();await tick();return[y,t]}
 // 1 带强化
 clr();let[y,t]=await load(old({units:[U(1,0,[o('fire',{lv:2}),o('oil',{lv:1}),null])],bag:[o('spike',{lv:1})]}));is('强化：读得回来',y);is('强化：退 16',G.run.gold===20,G.run.gold);is('强化：原文备份',LS.getItem('ml-art-run-v1')===t);is('强化：不留 lv',!J([G.run.units,G.run.bag]).includes('lv'));is('强化：有通知',G.notice?.lv===4&&G.notice.back===16,G.notice);is('通知挡住下面',S.hits().every(h=>h.id==='nbg'||h.id==='nok'));await click('nok');is('通知能关',!G.notice);is('关了以后存档里也没有',!JSON.parse(LS.getItem('ml-art-run')).notice);is('强化：进培育室',G.phase==='tend')
 // 2 买过出牌次数、手牌反应
 clr();[y]=await load(old({plays:4,fuse:true}));is('出牌次数：退 23',G.run.gold===27,G.run.gold);is('通知写明',G.notice?.plays===2&&G.notice.fuse===true);is('没有旧字段',!('plays'in G.run)&&!('fuse'in G.run));await click('nok')
 // 3 第 7 波只有 2 只
 clr();[y]=await load(old({wave:7,units:[U(1,0,[o('fire'),o('oil'),null]),U(2,3,[o('frost'),null,null])]}));is('补招：进招募',G.phase==='recruit'&&G.notice?.owed===1,[G.phase,G.notice]);await click('nok');G.notice=null;G.load();S.enter();await tick();is('补招：读档还在招募',G.phase==='recruit');await click('m5');await click('pick');await tick(20);is('补招：三只',G.run.units.length===3&&G.phase==='tend',[G.run.units.length,G.phase])
 clr();[y]=await load(old({wave:8}));is('补招两只',G.run.owed===2&&G.phase==='recruit',G.run.owed);for(const m of['m5','m7']){await click('nok');await click(m);await click('pick');await tick(20)}is('补招两只：进培育室',G.run.units.length===3&&G.phase==='tend')
 // 4 失效牌
 clr();[y]=await load(old({deck:['go','zzz','yyy','fire']}));is('失效牌去掉',J(G.run.deck)==='["go","fire"]'&&G.notice?.gone===2,G.run.deck);await click('nok')
 // 5 旧刻印：已不再出的照用，不存在的去掉
 clr();[y]=await load(old({units:[U(1,0,[o('fire',{add:['rage','slow']}),o('oil',{add:['nope']}),null])],seals:['rage','nope','kiln']}));is('旧刻印',J(G.run.seals)==='["rage","kiln"]'&&J(G.run.units[0].organs[0].add)==='["rage"]'&&J(G.run.units[0].organs[1].add)==='[]',[G.run.seals,G.run.units[0].organs]);await click('nok')
 const gs=G.fight(0);is('迁移后能开战',!!gs&&gs.sides[1].mons.length>0);G.won(gs);is('迁移后能结算',G.phase==='drop');
 // 6 坏 JSON、读不懂的形状
 for(const bad of['{"wave":3,"units":[','{"wave":3}','[]','"x"',J({v:2,phase:'tend',units:[]}),J({v:9,units:[U(1,0,[o('fire')])]}),J(old({units:[U(1,99,[o('fire')])]}))]){clr();[y,t]=await load(bad);is('坏存档 '+bad.slice(0,20),!y&&G.phase==='pick'&&G.notice?.bad&&LS.getItem('ml-art-run-v1')===t,[y,G.phase,G.notice]);is('长期纪录不动',G.meta.best===9&&G.meta.clears===2);await click('nok')}
 clr();LS.setItem('ml-art-run-v1','旧的');await load('{{');is('不盖掉上一份备份',LS.getItem('ml-art-run-v1-old')==='旧的'&&LS.getItem('ml-art-run-v1')==='{{');G.notice=null
 clr();is('没有存档：不提示',G.load()===false&&!G.notice);G.newRun();G.pickMon(0);S.enter();await tick();
 // 7 新存档：战斗中读档回培育室；战利品、招募读档接着做
 const b0=J(G.run);const st=G.fight(0);is('战斗中',G.phase==='fight');const of=J(G.run.offer);is('战斗中读档',G.load()&&G.phase==='tend'&&J(G.run.offer)===of,G.phase);S.enter();await tick();const s2=G.fight(0);is('同一场战斗随机数不变',J(s2)===J(st));G.won(s2);G.takeDrop('organ',1);G.takeDrop('card',2);const d0=J(G.run);is('战利品读档',G.load()&&G.phase==='drop'&&J(G.run)===d0,G.phase);S.enter();await tick(20);await click('look');is('看队伍不丢选择',J(G.run)===d0);await click('goD');is('回来还在',J(G.run.drop.pick)==='{"organ":[1],"card":[2],"seal":[]}');const bag=G.run.bag.length;await click('dropok');await tick(20);is('读档后能领',G.run.bag.length===bag+1&&G.run.wave===2&&G.phase==='tend')
 for(let w=2;w<=3;w++){G.won(G.fight(0));G.doneDrop()}is('第 3 波后招募',G.phase==='recruit');is('招募读档',G.load()&&G.phase==='recruit')
 // 8 调试场不写存档
 G.pickMon(G.canRecruit(5)?5:6);const keep=LS.getItem('ml-art-run'),mk=LS.getItem('ml-art-meta');G.sandbox=true;G.run.gold+=99;G.save();G.A.life(0);G.lost();G.won({});is('调试场不写存档',LS.getItem('ml-art-run')===keep&&LS.getItem('ml-art-meta')===mk&&G.phase==='tend',G.phase);G.sandbox=false;G.load();
 G.lost();is('输了清掉存档',LS.getItem('ml-art-run')===null);out.push('通过 '+ok+' / '+n);return out});console.log(r.join('\n'))
