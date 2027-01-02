// 一局的流程：全部调用 run.js（和命令行共用一份），这里只管存档、种子、长期纪录，把战斗局面接给画面。画面只读 G.run
import * as K from './core.js'
import * as X from './run.js'
const mem={},LS={get:k=>{try{return localStorage.getItem(k)??mem[k]??null}catch{return mem[k]??null}},set:(k,v)=>{mem[k]=v;try{localStorage.setItem(k,v)}catch{}},del:k=>{delete mem[k];try{localStorage.removeItem(k)}catch{}}}
export const store=LS
// BACK：读不懂或要迁移的旧存档，原文留在这里
export const KEY='ml-art-run',META='ml-art-meta',BACK='ml-art-run-v1'
// phase：pick 选魔物 / fight 战斗，其余跟着 run.phase。sandbox：开发调试场，不写任何存档，也不进战后结算
export const G={run:null,phase:'pick',asc:0,foe:null,note:'',notice:null,sandbox:false,meta:{best:0,clears:0,asc:0}}
try{Object.assign(G.meta,JSON.parse(LS.get(META)||'{}'))}catch{}
const saveMeta=()=>{if(!G.sandbox)LS.set(META,JSON.stringify(G.meta))},seed=()=>Math.floor(Math.random()*4294967296)>>>0
export const save=()=>{if(!G.sandbox&&G.run?.units)LS.set(KEY,JSON.stringify(G.run))}
export const drop=()=>{if(!G.sandbox)LS.del(KEY)}
const sync=()=>{G.phase=G.run.phase;save()}
// 存档的形状对不对：能接着画、接着玩才算读得懂
const PH={tend:r=>r.offer?.length&&r.shop&&r.boss&&r.elite,drop:r=>r.drop?.pick&&r.foe&&r.shop,recruit:r=>r.owed>0}
const good=r=>r?.v===X.VER&&Array.isArray(r.units)&&r.units.length>0&&r.units.every(u=>K.MONS[u.mon]&&Array.isArray(u.organs)&&u.organs.every(o=>!o||K.BASE[o.base]))&&Array.isArray(r.deck)&&r.deck.every(c=>K.CARDS[c])&&Array.isArray(r.bag)&&Array.isArray(r.seals)&&!!PH[r.phase]?.(r)
const backup=t=>{const o=LS.get(BACK);if(o&&o!==t)LS.set(BACK+'-old',o);LS.set(BACK,t)}
// 读档。旧版存档先备份再迁移；读不懂的也备份，重新开局，长期纪录不动
export function load(){const t=LS.get(KEY);if(!t)return false;let o=null,r=null;try{o=JSON.parse(t)}catch{}
  if(o===null&&t==='null')return false
  try{if(o?.v===X.VER)r=o;else{backup(t);r=X.migrate(o,{seed:seed(),best:G.meta.best})}if(!good(r))r=null}catch{r=null}
  if(!r){if(o?.v===X.VER&&o.phase==='over'){drop();return false}backup(t);drop();G.notice={bad:true};return false}
  G.run=r;G.asc=r.asc;G.foe=r.foe||null;G.meta.from??=G.meta.best;if(r.notice)G.notice={...r.notice,owed:r.owed||0};sync();return true}
// 通知看过了
export function seen(){G.notice=null;if(G.run?.notice){delete G.run.notice;save()}}
export function newRun(){G.run={wave:1};G.phase='pick';G.asc=Math.min(G.asc,G.meta.asc);G.foe=null;G.note='';drop()}
// 选魔物，或者招募
export function pickMon(i){if(G.phase==='recruit'){if(!X.A.recruit(G.run,i))return false;G.note=K.MONS[i].n+'加入队伍末位';sync();return true}
  G.meta.from=G.meta.best;saveMeta();G.run=X.newRun({mon:i,seed:seed(),asc:G.asc,best:G.meta.best});G.note='';sync();return true}
export const monOpen=i=>X.monOpen({best:G.meta.best},i),canRecruit=i=>X.canRecruit(G.run,i),ready=()=>X.ready(G.run)
export const sellV=X.sellV,lifeCost=()=>X.lifeCost(G.run),cutCost=()=>X.cutCost(G.run),rollCost=()=>X.rollCost(G.run)
// 下一次换货在第几波战前
export const nextStock=()=>{let w=G.run.wave+1;while(!(w>15?w%3===1:X.STOCK.includes(w)))w++;return w}
// 开战：返回战斗局面，单位编号我方沿用队伍里的，敌方 F0、F1…。存档留在培育室，战斗中读档从培育室重来
export function fight(i){const s=X.fight(G.run,i);if(!s)return null;G.foe=G.run.foe;save();K.startTurn(s,K.newCtx(false),0);G.phase='fight';return s}
export function won(st){if(G.sandbox)return;const r=G.run,m=G.meta;X.won(r,st);if(r.wave===15){m.clears++;m.asc=Math.max(m.asc,r.asc+1)}m.best=Math.max(m.best,r.wave);saveMeta();sync()}
export function lost(){if(G.sandbox)return;X.lost(G.run);G.phase='over';drop()}
// 战利品和培育室的操作，做成了返回 true 并存档
const act=f=>(...a)=>{if(!f(G.run,...a))return false;sync();return true}
export const takeDrop=act(X.A.take),redrop=act(X.A.redrop),doneDrop=()=>{const w=G.run.wave;if(!act(X.A.done)())return false;G.foe=null;G.note=w===15?'击退勇者小队，通关！接下来是无尽模式':'';return true}
export const A=Object.fromEntries(Object.entries(X.A).map(([k,f])=>[k,act(f)]));A.fits=(src,u,i)=>X.fits(G.run,src,u,i)
