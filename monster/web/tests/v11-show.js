// 用 out/bt.html。第十一版：新器官、新牌、新冒险者。A 场景名，逗号分开；每个场景打一张牌或结束回合，按毫秒截图
const pre=(process.env.D||'out/shots/')+(process.env.P||'d')+'-'
await ev(()=>{const C=KK,B=api.B;let z=7;Math.random=()=>{z=(z*16807)%2147483647;return z/2147483647}
 const o=(b,add=[],out)=>({base:b,add,...(out?{out}:{}),name:C.CAT.find(c=>c.base===b)?.name||C.BASE[b].n})
 const S={
  cast:{me:[{mon:5,organs:[o('heater'),o('coil'),o('rod'),o('hypha')]}],foe:[['锤兵',['hammer','shield']],['刺客',['knife']],['雷法师',['rodp','vial']]],end:1},
  ember:{me:[{mon:0,organs:[o('spike',['pierce']),o('bellow'),o('humus')]}],foe:[['剑士',['sword']]],foeB:{ember:4},bag:[{hit:2}],card:'hit',t:0},
  grow:{me:[{mon:4,organs:[o('water',['pierce']),o('mother'),o('spore',['bud'])]}],foe:[['剑士',['shield']]],foeB:{spore:3},bag:[{water:1}],card:'water',t:0},
  burn:{me:[{mon:0,organs:[o('fire'),o('forge'),o('ember')]}],foe:[['剑士',['sword']]],foeB:{spore:3},bag:[{fire:2}],card:'fire',t:0},
  shatter:{me:[{mon:3,organs:[o('crack'),o('cellar'),o('cold')]}],foe:[['盾兵',['shield']]],foeW:{ice:4},bag:[{hit:3}],card:'hit',t:0},
  infect:{me:[{mon:7,organs:[o('blast'),o('spore'),o('para')]}],foe:[['剑士',['sword']],['药师',['potion']]],foeB:{spore:3},bag:[{hit:2}],card:'hit',t:0},
  jolt:{me:[{mon:5,organs:[o('spike'),o('heater'),o('shock')]}],foe:[['剑士',['sword']]],foeB:{oil:3,spore:2},bag:[{hit:2,pos:1}],card:'neg',t:0},
  shift:{me:[{mon:5,organs:[o('spike'),o('coil'),o('cathode')]}],foe:[['剑士',['sword']]],card:'shift',t:0},
  flow:{me:[{mon:5,organs:[o('spike'),o('coil'),o('cathode')]}],foe:[['剑士',['sword']]],bag:[{pos:1}],card:'flow',t:-1},
  chill:{me:[{mon:3,organs:[o('crack'),o('cold'),o('frost',['deep'])]}],foe:[['剑士',['sword','great']]],foeBag:[{frost:2},{frost:1}],card:'chill',t:-1},
  graft:{me:[{mon:7,organs:[o('bed'),o('hypha'),o('mother')],cyst:2}],foe:[['剑士',['sword']]],card:'graft',t:3},
  ripen:{me:[{mon:7,organs:[o('bed'),o('hypha'),o('mother')],cyst:2}],foe:[['剑士',['sword']]],card:'ripen',t:-1},
  chain:{me:[{mon:10,organs:[o('spike'),o('flail'),o('tough')]}],foe:[['盾兵',['shield']]],bag:[{hit:3},{hit:2}],card:'chain',t:0},
  molt:{me:[{mon:1,organs:[o('horn'),o('shell',['molt']),o('rimer')],life:2}],foe:[['锤兵',['hammer']]],foeBag:[{hit:2}],meW:{armor:2},end:1}}
 window.SN=S;window.SC=async n=>{const s=S[n],K0=C.ALL,st=mkS({me:s.me.map(u=>({mon:u.mon,organs:u.organs})),foe:s.foe.map(([name,g])=>({name,organs:[...g,null,null].slice(0,3)})),hand:s.card?[s.card,'go','stim','shift']:['go','stim','shift']})
  const m=st.sides[0].mons[0],e=st.sides[1].mons[0];(s.bag||[]).forEach((b,i)=>Object.assign(m.organs[i].bag,b));(s.foeBag||[]).forEach((b,i)=>Object.assign(e.organs[i].bag,b));Object.assign(e.body,s.foeB||{});Object.assign(e.wall,s.foeW||{});Object.assign(m.wall,s.meW||{});if(s.me[0].life)m.body.life=s.me[0].life
  if(s.me[0].cyst)for(let i=0;i<s.me[0].cyst;i++){const c=C.mk({base:'cyst',out:'foe',add:[],name:'菌囊'});c.bag=Object.fromEntries(K0.map(t=>[t,t==='spore'?2:0]));c.off=0;c.temp=true;m.organs.push(c)}
  B.load(st);await api.step(700);
  const t=s.card&&api.targets(api.st,s.card).find(t=>s.t===-1?true:t.i===(s.t===3?m.organs.findIndex(x=>x?.temp):s.t));window.ACT=()=>s.card?api.play(0,t):api.endTurn();if(s.card){api.ui({sel:0,hovT:t})}else api.ui({end:true});await api.step(300);api.frame();return s.card?JSON.stringify(t):'end'}})
for(const n of (process.env.A?process.env.A.split(','):await ev(()=>Object.keys(window.SN)))){console.log(n,await ev(n=>SC(n),n));await shot(pre+n+'0.png');await ev(()=>{api.ui({sel:-1,hovT:null,end:false});ACT()});let i=1;for(const ms of(process.env.MS||'700,400,400,500,700').split(',')){await ev(async ms=>{await api.step(ms);api.frame()},+ms);await shot(pre+n+i+++'.png')}await ev(async()=>{for(let b=0;api.busy()&&b<40;b++)await api.step(300)});console.log('mism',await ev(()=>api.mism.length))}
