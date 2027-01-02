// 入口：界面之间怎么走、输入分给谁、每帧循环
import * as B from './battle.js'
import * as GM from './game.js'
import * as U from './screens.js'
import * as TP from './tips.js'
import {K} from './rules.js'
B.setUi(U.draw);B.setTip(TP.draw);TP.setProbe(U.probe,U.isBook);B.setBook(()=>U.openBook())
if(GM.load())GM.G.note=GM.G.notice?'':'已恢复上次的进度';else GM.newRun()
U.enter()
const on=()=>U.isBook()||B.mode!=='fight'?U.input:B.input
let cap=null
addEventListener('pointerdown',e=>{if(B.busy2)return;cap=on();TP.input.down(...B.at(e),e.pointerType);cap.down(...B.at(e),e.pointerType)})
addEventListener('pointermove',e=>{const c=cap||on();c.move(...B.at(e),e.pointerType);TP.input.move(...B.at(e),e.pointerType,B.isDrag()||U.isDrag());if(U.isDrag())TP.input.off()})
addEventListener('pointerup',e=>{const c=cap||on();cap=null;if(TP.input.up()){c.cancel();return}c.up(...B.at(e))})
addEventListener('pointercancel',()=>{cap?.cancel();cap=null;TP.input.off()})
document.addEventListener('pointerleave',()=>TP.input.off())
addEventListener('wheel',e=>U.input.wheel(e.deltaY/B.k),{passive:true})
addEventListener('contextmenu',e=>e.preventDefault())
// 测试用
const G=new Proxy(GM.G,{get:(t,k)=>k in t?t[k]:k==='catSpec'?K.catSpec:GM[k],set:(t,k,v)=>{t[k]=v;return true}})
window.api=B.dbg;Object.defineProperty(window.api,'st',{get:()=>B.st});Object.defineProperty(window.api,'k',{get:()=>B.k});Object.assign(window.api,{G,B,U,TP,TZ:B.TZ_,S:U.dbg});window.KK=K;window.ready=1
if(!location.hash.includes('manual'))B.loop()
// 开发调试场：只在开发构建里
if(DEV)import('./dev.js').then(d=>d.init(GM.G))
