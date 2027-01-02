// 悬停和长按：战斗里每个地方指一次，截图，量详情框有没有出画面。用 out/bt.html；TY=touch 用长按；D 截图前缀
p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,400)))
let N=0;const D=process.env.D||'out/shots/h-',ms=(process.env.TY||'mouse')==='mouse',k=await ev(()=>api.k)
const pe=(t,x,y)=>ev(([t,x,y,ty,kk])=>{const d=devicePixelRatio;dispatchEvent(new PointerEvent(t,{clientX:x*kk/d,clientY:y*kk/d,pointerType:ty,bubbles:true}))},[t,x,y,ms?'mouse':'touch',k])
const H=async(n,q)=>{if(!q){console.log('没找到',n);return}const[x,y]=q;await pe(ms?'pointermove':'pointerdown',x,y);await ev(async()=>{for(let i=0;i<9;i++){await api.step(70);api.frame()}});console.log(n,'→',await ev(()=>{const c=api.TP.dbg.cur();return c?c.n+'|'+c.ty:'没有详情'}));await shot(D+(N++)+'.png');if(!ms)await pe('pointerup',x,y);else await pe('pointermove',-50,-50);await ev(async()=>{await api.step(300);api.frame()})}
await ev(async()=>{const s=mkS({me:[{mon:10,organs:['spike','nerve',{base:'prick',add:['sense']},'jaw']},{mon:3,organs:['cellar','pain',null]}],foe:[{name:'剑士',organs:['sword',null,null]}],hand:['stim','move','hold','snap','store','tap','squeeze','polar','spit','over']}),m=s.sides[0].mons[0];m.organs[0].pin=1;m.organs[0].bag.hit=2;m.organs[3].off=2;m.body.exc=3;m.body.oil=1;s.sides[0].discard=['go','go','stim'];s.sides[1].mons[0].body.oil=3;api.B.load(s);await api.step(900);api.frame()})
for(let i=0;i<10;i++)await H('牌'+i,await ev(i=>api.cardAt(i),i))
for(let i=0;i<4;i++)await H('器官'+i,await ev(i=>api.tpos({q:'m1',i}),i))
const find=k=>ev(k=>{for(let y=2;y<api.B.H;y+=3)for(let x=2;x<api.B.W;x+=3){const r=api.B.probe(x,y);if(r?.[0]===k||k==='exc'&&r?.[0]==='tag'&&JSON.stringify(r).includes('exc'))return[x+3,y+3]}return null},k)
console.log('能指到的',await ev(()=>{const s=new Set;for(let y=2;y<api.B.H;y+=3)for(let x=2;x<api.B.W;x+=3){const r=api.B.probe(x,y);if(r)s.add(r[0])}return[...s].join()}))
for(const k of['exc','pile','disc','tag'])await H(k,await find(k))
await H('收起的魔物',await ev(()=>{const u=api.unitAt('m2');return[u[0],u[1]-25]}))
