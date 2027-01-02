// 规则入口：结算全部交给玩法原型的代码（core.js），这里只负责复制局面、收事件
// 预测和实际出牌走同一个 run，所以预测一定等于结果
import * as K from './core.js'
export {K}
export const ALL=K.ALL,CARDS=K.CARDS,SH=['armor','grease','thorn','film','ice']
export const clone=s=>JSON.parse(JSON.stringify(s))
export const find=(s,q)=>{for(const S of s.sides)for(const m of S.mons)if(m.id===q)return m}
// 画面从左到右：我方后排…前排，敌方前排…后排
export const rows=s=>[s.sides[0].mons.filter(m=>m.alive).map(m=>m.id).reverse(),s.sides[1].mons.filter(m=>m.alive).map(m=>m.id)]
export const front=(s,x)=>{const i=K.front(s,x);return i<0?null:s.sides[x].mons[i].id}
// 这只在哪一方：编号双方不重复
export const sideOf=(s,q)=>s.sides.findIndex(S=>S.mons.some(m=>m.id===q))
// act：{c:牌, q:谁（我方或敌方）, i:第几个器官，-1 是身体（护甲、覆膜是外壳）, tag:转移牌移哪种标签（不写时移最多的）}；{c:'end'} 结束回合，到我方下个回合开始。snap 给每个事件附上当时的局面
export function run(s0,act,snap){const s=clone(s0),ev=[],ctx=()=>{const c=K.newCtx(false);c.ev=ev;c.snap=snap;return c},S=s.sides[0]
  if(act.c==='end'){K.endTurn(s,ctx(),0);if(!s.over){K.aiTurn(s,ctx(),1,s.ai??1);if(!s.over){s.turn++;K.startTurn(s,ctx(),0)}}}
  else{const at=sideOf(s,act.q);if(at>=0)K.play(s,ctx(),0,S.hand.indexOf(act.c),s.sides[at].mons.findIndex(m=>m.id===act.q),act.i,act.tag,at||undefined)}
  return{s,ev}}
export const targets=(s,c)=>K.targets(s,0,c).map(([u,i,t=0])=>({q:s.sides[t].mons[u].id,i}))
// 材料牌不能选这个器官的原因，能选时是 null
export const barred=(s,q,i)=>{const t=sideOf(s,q);return t<0?'dead':K.barred(s,t,s.sides[t].mons.findIndex(m=>m.id===q),i)}
export const stock=K.stock,frozen=K.frozen,ownT=o=>o.own&&o.own.length?o.own:ALL
