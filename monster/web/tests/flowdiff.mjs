// 整局流程对照：同种子同操作，game.js 的 G.run 和仓库 monster/run.js 直接跑的 r 逐字节相同。每步之后读档一次，也要相同
// 用法：node tests/flowdiff.mjs [仓库 monster 目录] [局数]
import {createRequire} from 'node:module';import vm from 'node:vm';import path from 'node:path';import {fileURLToPath} from 'node:url'
const dir=path.resolve(process.argv[2]||path.join(path.dirname(fileURLToPath(import.meta.url)),'../..')),N=+(process.argv[3]||60),lab=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {build}=createRequire(lab+'/build.mjs')('esbuild'),req=createRequire(dir+'/x.js'),X=req('./run.js'),L=req('./logic.js')
const js=(await build({stdin:{contents:"export * from './game.js';export * as K from './core.js'",resolveDir:lab+'/src'},bundle:true,format:'iife',globalName:'GM',write:false})).outputFiles[0].text
let bad=0,ops=0,done=0,waves=0,loads=0,turns=0;const rng=s=>()=>(s=(s*16807)%2147483647)/2147483647,J=JSON.stringify,log=(...a)=>{if(++bad<5)console.log(...a)}
for(let g=1;g<=N;g++){const store={'ml-art-meta':J({best:g%2?12:3,clears:1,asc:2})},boot=()=>{const m={};for(const k of Object.getOwnPropertyNames(Math))m[k]=Math[k];m.random=rng(g*99+7);const c=vm.createContext({console,Math:m,localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}}});vm.runInContext(js+';globalThis.GM=GM',c);return c.GM}
  let GM=boot(),G=GM.G;const rt=rng(g*31+5),R=n=>Math.floor(rt()*n);GM.newRun();G.asc=g%3;const best0=G.meta.best;let mi=R(12);while(!GM.monOpen(mi))mi=R(12);GM.pickMon(mi);const r=X.newRun({mon:mi,seed:G.run.seed0,asc:g%3,best:best0})
  const same=w=>{ops++;const a=J(r),b=J(G.run);if(a!==b||G.phase!==(w==='fight'?'fight':r.phase)){let i=0;while(i<a.length&&a[i]===b[i])i++;log(g,w,r.phase,G.phase,'\n',a.slice(Math.max(0,i-80),i+60),'\n',b.slice(Math.max(0,i-80),i+60));return false}return true}
  const reload=()=>{GM.save();const t=J(G.run);GM=boot();G=GM.G;loads++;if(!GM.load())return log(g,'读不回来'),false;if(J(G.run)!==t)return log(g,'读档后不同'),false;return true}
  const op=(k,...a)=>{const x=X.A[k](r,...a),y=GM.A[k](...a);if(x!==y)log(g,k,'返回值不同',x,y);if(x)done++;return same(k)}
  let ok=same('pick');for(let w=0;w<18&&ok;w++){for(let n=0;n<16&&ok;n++){const u=R(r.units.length+1)%r.units.length,v=R(r.units.length),i=R(r.units[u].organs.length),j=R(5),s=r.shop;if(!R(3)){r.gold+=6;G.run.gold+=6}
      const src=()=>{const k=['bag','seal','buy','buyseal'][R(4)];return{kind:k,i:R(({bag:r.bag,seal:r.seals,buy:s.organs,buyseal:s.seals})[k].length||1)}}
      const c=[()=>op('life',u),()=>op('slot',u),()=>op('fwd',u),()=>op('reroll'),()=>op('card',R(3)),()=>op('cut',r.deck[R(r.deck.length||1)]||'go'),()=>op('buy',R(5)),()=>op('buyseal',R(2)),()=>op('sell',R(r.bag.length||1)),()=>op('mv',u,i,v,j),()=>op('rm',u,i),()=>op('unseal',u,i),()=>op('mvSeal',u,i,v,j),()=>op('lock',['organs','seals','cards'][R(3)],R(5)),()=>op('order',r.units.map(x=>x.id).reverse()),()=>{const q=src();return op('put',q,u,i)},()=>{const q=src();return op('put',q,u,i)},()=>{const q=src();return op('put',q,u,i)}]
      ok=c[R(c.length)]();if(ok&&!R(8))ok=reload()&&same('load')}
    if(!ok)break;if(!X.ready(r)){for(const[u,x]of r.units.entries())if(!x.organs.some(Boolean)){r.bag.push({base:'spike',out:'foe',add:[]});G.run.bag.push({base:'spike',out:'foe',add:[]});op('put',{kind:'bag',i:r.bag.length-1},u,0)}}
    const k=R(r.offer.length),s=X.fight(r,k),t=GM.fight(k);L.startTurn(s,L.newCtx(false),0);for(let n=R(6);n--&&!s.over;){for(const[K,z]of[[L,s],[GM.K,t]]){const q=()=>K.newCtx(false);K.endTurn(z,q(),0);if(!z.over)K.aiTurn(z,q(),1,1);if(!z.over){z.turn++;K.startTurn(z,q(),0)}}turns++}
    if(J(s)!==J(t)){log(g,'战斗局面不同 w'+r.wave);break}if(!same('fight'))break
    if(!R(25)){ok=reload()&&G.phase==='tend';X.fight(r,k);if(!ok)break;GM.fight(k)}      // 战斗中读档回到培育室，同一队对手
    X.won(r,s);GM.won(t);waves++;if(!(ok=same('won')))break;const d=()=>r.drop
    for(let n=R(7);n--&&ok;){const q=R(8);if(q===0)ok=(X.A.redrop(r),GM.redrop(),same('redrop'));else{const k2=['organ','card','seal'][R(3)],i=R(5);ok=(X.A.take(r,k2,i),GM.takeDrop(k2,i),same('take'))}}
    if(ok)ok=reload()&&same('load drop');if(!ok)break;X.A.done(r);GM.doneDrop();if(!(ok=same('done')))break
    if(r.phase==='recruit'){if(!(ok=reload()&&same('load recruit')))break;let j=R(12);while(!X.canRecruit(r,j))j=R(12);X.A.recruit(r,j);GM.pickMon(j);ok=same('recruit')}}}
console.log(J({bad,ops,done,waves,turns,loads}));process.exit(bad?1:0)
