// 只有战斗和详情的入口，测试用：不依赖局外界面。局面由 window.mkS 造
import * as B from '../src/battle.js'
import * as TP from '../src/tips.js'
import {K} from '../src/rules.js'
B.setTip(TP.draw)
addEventListener('pointerdown',e=>{TP.input.down(...B.at(e),e.pointerType);B.input.down(...B.at(e),e.pointerType)})
addEventListener('pointermove',e=>{B.input.move(...B.at(e),e.pointerType);TP.input.move(...B.at(e),e.pointerType,B.isDrag())})
addEventListener('pointerup',e=>{if(TP.input.up()){B.input.cancel();return}B.input.up(...B.at(e))})
// c：{me:[{mon,life,organs:[{base,add,out}]}],foe:[{name,life,organs:['sword']}],deck,hand,wave,seed}
const org=o=>!o?null:typeof o==='string'?{base:o,add:[],name:K.CAT.find(c=>c.base===o)?.name||K.BASE[o].n}:{add:[],name:K.CAT.find(c=>c.base===o.base)?.name||K.BASE[o.base].n,...o}
window.mkS=c=>{const s=K.newGame(c.seed||1,[{units:c.me.map(u=>({name:K.MONS[u.mon].n,life:u.life||K.MONS[u.mon].life,organs:u.organs.map(org),innate:K.MONS[u.mon].add})),deck:c.deck||K.ROUTES[K.MONS[c.me[0].mon].route].deck},c.team||{units:c.foe.map(f=>({name:f.name,life:f.life||40,organs:f.organs.map(org),innate:f.innate||[]})),deck:[],plays:0}]);s.sides[0].mons.forEach((m,i)=>m.id='m'+(i+1));s.sides[1].mons.forEach((m,i)=>m.id='F'+i);s.wave=c.wave||3;s.ai=1;if(!c.raw)K.startTurn(s,K.newCtx(false),0);if(c.hand)s.sides[0].hand=c.hand.slice();return s}
addEventListener('wheel',e=>B.input.wheel(e.deltaY/B.k),{passive:true})
window.api=B.dbg;Object.defineProperty(window.api,'st',{get:()=>B.st});Object.defineProperty(window.api,'k',{get:()=>B.k});Object.assign(window.api,{B,TP,TZ:B.TZ_});window.KK=K;window.ready=1
if(!location.hash.includes('manual'))B.loop()
