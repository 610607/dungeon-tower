// 第十二版：逐个看新牌、新器官、兴奋抽牌、很多手牌。A 场景名，逗号分开，不写就全部；MS 打出以后每隔多少毫秒截一张；D 截图目录；TY=touch 用触屏点
const D=process.env.D||'out/shots/',pre=D+(process.env.P||'s')+'-',fs_=fs;fs_.mkdirSync(D,{recursive:true})
await ev(()=>{const C=KK,B=api.B;for(const r of B.RXS)B.seen.add(r.k)
 const foe=[{name:'剑士',organs:['sword',null,null]}],H=['stim','go','stim','shift']
 const S={
  stim:{c:{me:[{mon:10,organs:['spike','nerve','tough']}],foe,hand:['stim','go','shift','move']},bag:[{hit:3}],t:0},
  prick:{c:{me:[{mon:10,organs:['prick','nerve','spike']}],foe,hand:['stim','stim','stim','go']},b:{exc:3},t:0},
  tongue:{c:{me:[{mon:0,organs:['tongue','sponge','fire']}],foe,hand:['stim','go','kindle','move']},t:0},
  sponge:{c:{me:[{mon:0,organs:['tongue','sponge','fire']}],foe,hand:['stim','go','kindle','move']},b:{oil:2},bag:[0,{oil:1}],t:1},
  move:{c:{me:[{mon:4,organs:['water','spike','frost1']}],foe,hand:['move','go','stim','tap']},bag:[{water:1,oil:3,hit:2},{hit:1}],t:0,menu:1},
  hold:{c:{me:[{mon:10,organs:['spike','spike','prick']}],foe,hand:['hold','stim','go','move']},bag:[{hit:3}],t:0},
  snap:{c:{me:[{mon:8,organs:[{base:'spore',add:['bud']},'bed','food']}],foe,hand:['snap','ripen','graft','go']},bag:[{spore:2}],t:0},
  store:{c:{me:[{mon:3,organs:['cellar','water','frost1']}],foe,hand:['store','thaw','tap','go']},bag:[{hit:2}],t:0},
  tap:{c:{me:[{mon:10,organs:['spike','jaw','prick']}],foe,hand:['tap','tap','go','stim']},bag:[{hit:3}],t:0},
  squeeze:{c:{me:[{mon:0,organs:['oil2','sponge','tongue']}],foe,hand:['squeeze','stim','go','bleed']},t:0},
  polar:{c:{me:[{mon:5,organs:['anode','spike','cathode']}],foe,hand:['polar','flow','go','stim']},bag:[{pos:2},{pos:1},{neg:1}],t:-1},
  spit:{c:{me:[{mon:1,organs:['film','thornw','spike']}],foe,hand:['spit','tap','go','stim']},w:{film:2},held:{hit:2,fire:1},t:-1},
  pain:{c:{me:[{mon:0,organs:['pain','fire','prick']}],foe,hand:['bleed','stim','go','move']},b:{exc:3},t:1},
  sense:{c:{me:[{mon:10,organs:[{base:'prick',add:['sense']},'nerve',{base:'spike',add:['sense']}]}],foe,hand:['stim','over','chain','go'],deck:['go','go','stim','stim','shift','move']},b:{exc:2},t:0,empty:1},
  dim:{c:{me:[{mon:0,organs:['oil','fire','prick']}],foe,hand:['spit','polar','snap','thaw']},sel:0},
  states:{c:{me:[{mon:10,organs:['spike','spike','jaw','nerve']}],foe,hand:['stim','go','hold','move']},st:1,sel:-1},
  states2:{c:{me:[{mon:10,organs:['spike','spike','jaw','nerve']},{mon:3,organs:['frost','water','prick']}],foe,hand:['stim','go','hold','move']},st:1,sel:-1,open:'m2'},
  hand10:{c:{me:[{mon:10,organs:['spike','nerve','prick']},{mon:5,organs:['anode','spike','cathode']},{mon:0,organs:['oil','fire','tongue']}],foe:[{name:'盾卫',organs:['shield','sword',null]},{name:'法师',organs:['torch','flask',null]}],hand:['stim','go','stim','shift','move','tap','hold','over','chain','go']},t:0},
  hand16:{c:{me:[{mon:10,organs:['spike','nerve','prick']}],foe,hand:['stim','go','stim','shift','move','tap','hold','over','chain','go','stim','snap','store','polar','spit','squeeze']},sel:-1}}
 window.NAMES=Object.keys(S)
 window.SC=async n=>{const s=S[n],st=mkS(s.c),m=st.sides[0].mons[0];(s.bag||[]).forEach((b,i)=>b&&Object.assign(m.organs[i].bag,b));Object.assign(m.body,s.b||{});Object.assign(m.wall,s.w||{});Object.assign(m.wall.held,s.held||{})
  if(s.empty){st.sides[0].discard=st.sides[0].deck;st.sides[0].deck=[]}
  if(s.st){m.organs[0].pin=1;m.organs[0].bag.hit=4;m.organs[1].bag.ice=2;m.organs[1].bag.hit=2;m.organs[2].off=2}
  B.load(st);if(s.open)api.openU(s.open,1);await api.step(900);window.CUR=s
  if(s.sel!==undefined){api.ui({sel:s.sel});await api.step(200);api.frame();window.ACT=null;return'只看'}
  const t=api.targets(api.st,s.c.hand[0]).find(t=>t.i===s.t&&t.q==='m1');if(!t)return'没有目标';api.ui({sel:0,hovT:t});if(s.menu)api.ui({menu:t,tag:'oil'});await api.step(260);api.frame();window.ACT=()=>{const g=s.menu?{...t,tag:'oil'}:t;api.ui({sel:-1,hovT:null,menu:null,tag:null});api.play(0,g)};return JSON.stringify(t)}})
const L=process.env.A?process.env.A.split(','):await ev(()=>NAMES);let bad=0
for(const n of L){const m0=await ev(()=>api.mism.length),r=await ev(n=>SC(n),n);await shot(pre+n+'0.png');if(await ev(()=>!!window.ACT)){await ev(()=>ACT());let i=1;for(const ms of(process.env.MS||'450,350,450').split(',')){await ev(async ms=>{await api.step(ms);api.frame()},+ms);await shot(pre+n+i+++'.png')}await ev(async()=>{for(let b=0;api.busy()&&b<60;b++)await api.step(200);await api.step(600);api.frame()});await shot(pre+n+'9.png')}
 const z=await ev(()=>({mism:api.mism.length,busy:api.busy(),hand:api.hand().map(c=>c.n).join(),st:api.st.sides[0].hand.map(a=>KK.CARDS[a].n).join()}));if(z.mism>m0||z.hand!==z.st||r==='没有目标')bad++;console.log(n,r,JSON.stringify(z))}
console.log('不对的场景',bad)

console.log(await ev(()=>{const d=(a,b,p,o)=>{if(typeof a!=='object'||!a||!b){if(a!==b)o.push(p+':'+JSON.stringify(a)+'→'+JSON.stringify(b));return o}for(const k of new Set([...Object.keys(a),...Object.keys(b)]))d(a[k],b[k],p+'.'+k,o);return o};return api.mism.map(([x,y])=>d(JSON.parse(x),JSON.parse(y),'',[]).slice(0,5).join(' ')).join('\n')}))
