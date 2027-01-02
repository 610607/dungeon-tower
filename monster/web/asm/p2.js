// ---------- 一行一行的结算：把事件写成算式 ----------
export const C=(t,n,o)=>({t,n,...o}),Wd=(w,c)=>({w,c}),B=(t,n)=>({t,n,bare:1});const at2=(a,at)=>a.map(c=>({...c,at}))
const MN=q=>mon(q)?.name||'',ON=(q,i)=>i<0?'身体':(o=>o?o.innate?'〔'+K.ADD[o.add[0]].n+'〕':nm(o):'菌囊')(org(q,i))
// 兴奋是哪件给的：刻印“感知”给的写出刻印名
const BY=(q,i,w)=>ON(q,i)+(w==='freed'&&org(q,i)?.add?.includes('sense')?'〔感知〕':'')
const un=(q,i)=>[Wd(MN(q),'#b8b0d0'),...(i===undefined?[]:[Wd(ON(q,i))])]
const loadC=l=>Object.entries(l).map(([t,n])=>C(t,n)),loadB=l=>Object.entries(l).map(([t,n])=>B(t,n))
const FC=c=>c==='go'?'挥砍':c==='armor'?'格挡':CARDS[c].n
// 生成标签的原因，反应的名字
const WL={zap:'我方放电',boom:'发生爆炸',cyst:'菌囊释放',guard:'护甲抵消攻击',block:'护甲抵消打击',freeze:'敌方器官结冰',strike:'释放打击',release:'其他器官释放',foeshaken:'敌方器官被击破',in:'移入电荷',hurt:'失去生命',ouch:'失去生命',freed:'释放后',cold:'寒核',deep:'深寒',fury:'蛮力'},RN={'ember+hit':'引燃','fire+spore':'焚菌','water+spore':'滋长'},rn=e=>RN[e.a+'+'+e.b],RW=(w,x)=>({...Wd(w,'#ffe08a'),tipk:w,tip:x||null})
const DOT={drain:'寄生',ember:'余烬灼烧',spore:'孢子侵蚀',tired:'久战力竭',ice:'结冰'}
function cells(ev){const wk=ev[0]?.k==='play'&&!ev[0].s,c0=wk?ev[0].card:null,r=[],add=(e,s,o)=>r.push({s,evs:[e],...o}),L=()=>r[r.length-1]
  for(const e of ev){const l=L(),mine=e.q&&isM(e.q);if(e.k==='ph'){if(!e.end)add(e,[Wd(e.s?'敌方回合':'我方回合','#8f8aa8')],{low:1});continue}
  if(e.k==='play'){if(e.s)add(e,[Wd('敌方打出','#b8b0d0'),Wd(FC(e.card),'#ffe08a'),...(CARDS[e.card].tg==='none'?[]:CARDS[e.card].tg==='shell'?[Wd('>'),...un(e.q),Wd('外壳')]:[Wd('>'),...un(e.q,e.i)])],{foe:1})}
  else if((e.k==='put'||e.k==='wall'||e.k==='heal')&&!wk&&(e.w==='turn'||e.k==='heal'&&l?.grow&&!e.t)){if(l?.grow)l.evs.push(e);else add(e,[Wd('器官各自生成标签')],{grow:1,low:1})}
  else if(e.k==='put'){if(l?.sp||l?.pi||e.w==='mv'||e.w==='infect'||e.w==='jolt'){l?.evs.push(e);continue}if(e.w==='soak'){l?.s.push(Wd('='),...loadC(e.load));l?.evs.push(e);continue}if(e.w==='turn'){add(e,[...un(e.q,e.by??e.i),Wd('生成'),...loadC(e.load),...(e.by>=0?[Wd('>'),Wd('身体')]:[])]);continue}if(e.by>=0&&e.w!=='play'){add(e,[...(WL[e.w]?[Wd(WL[e.w],'#b8b0d0'),Wd('>')]:[]),...un(e.q),Wd(e.load.exc?BY(e.q,e.by,e.w):ON(e.q,e.by)),...loadC(e.load),Wd('>'),Wd('身体')],{hot:e.load.exc?1:0});continue}if(WL[e.w]){add(e,[Wd(WL[e.w],'#b8b0d0'),Wd('>'),...un(e.q,e.i),...loadC(e.load)],{hot:1});continue}add(e,[...loadC(e.load),Wd('>'),...un(e.q,e.i)])}
  else if(e.k==='wall')add(e,[...(WL[e.w]?[Wd(WL[e.w],'#b8b0d0'),Wd('>')]:[]),C(e.t,e.n),Wd('>'),...un(e.q),Wd('外壳')])
  else if(e.k==='zap')add(e,[B('pos'),B('neg'),...un(e.q,e.i),{...Wd('放电'+(e.n>1?' '+e.n+' 次':''),'#aef6ff'),tipk:'放电',tip:(g=>g?[[Wd('本次'),Wd(ON(g.q,g.i)),Wd('释放'),...loadB(g.load)],[Wd('>'),Wd(MN(g.to))]]:null)(ev.slice(ev.indexOf(e)).find(z=>z.k==='send'&&z.q===e.q&&z.i===e.i))}],{zap:1,hot:1})
  else if(e.k==='send')add(e,[...un(e.q,e.i<0?undefined:e.i),...(e.i<0?[Wd(e.pierce?'油甲溅射':e.load.water&&!e.back?'化水':!e.back&&c0?CARDS[c0].n:'外壳反击')]:[]),...loadC(e.load),Wd('>'),Wd(MN(e.to)),...(e.pierce&&e.i>=0?[Wd('穿透外壳','#ff9a6a')]:[])],{mine:isM(e.to)})
  else if(e.k==='block'&&l){l.s.push(...at2(e.m?[C(e.w),Wd('变成'),C('boom',e.m)]:[C(e.w),Wd('抵消 '+e.n)],1));l.evs.push(e)}
  else if(e.k==='catch'){(l?l.s:[]).push(...at2([C('film'),Wd('拦下'),...loadB(e.load)],1));l?.evs.push(e)}
  else if(e.k==='icewall')add(e,[...un(e.q),Wd('外壳结冰','#aef6ff'),C('ice',e.n),Wd('外壳无效')])
  else if(e.k==='land'||e.k==='wet'){l?.evs.push(e)}
  else if(e.k==='mix')add(e,[...un(e.q,e.i),...(rn(e)?[RW(rn(e))]:[]),B(e.a,e.n),Wd('+'),B(e.b,e.n),Wd('='),C(e.out,e.m)],{hot:1,mine})
  else if(e.k==='turn')add(e,[...un(e.q,e.at==='body'?-1:e.at==='wall'?undefined:e.i),B(e.a,e.n),Wd('变成'),C(e.b,e.m)],{hot:1})
  else if(e.k==='wrap')add(e,[...un(e.q,e.i<0?undefined:e.i),...loadB(e.load),Wd('封入'),C('mine'),Wd('>'),Wd(MN(e.to)),Wd(e.t+' 回合后破裂')],{mine:isM(e.to)})
  else if(e.k==='pop')add(e,[...un(e.q),C('mine'),Wd('破裂'),...loadB(e.load)],{hot:1,mine})
  else if(e.k==='cyst')add(e,e.bud?[...un(e.q),Wd('分株'),Wd('='),Wd('长出菌囊','#9be08a')]:[...un(e.q),B('spore',1),Wd('+'),B('food',1),Wd('='),Wd('长出菌囊','#9be08a')],{hot:1})
  else if(e.k==='infect')add(e,[RW('扩散'),...un(e.q),B('spore',e.n),Wd('>'),...un(e.to,-1)],{hot:1,mine})
  else if(e.k==='jolt')add(e,[RW('余电'),...un(e.q),Wd('>'),...loadC(e.load)],{hot:1,mine})
  else if(e.k==='shatter')add(e,[RW('碎冰'),...un(e.q),Wd('外壳'),B('ice','-'+e.n),Wd('>'),C('hit','+'+e.m)],{hot:1,mine})
  else if(e.k==='shift')add(e,[...un(...e.a),Wd('和'),...un(...e.b),Wd('调换位置')],{hot:1})
  else if(e.k==='flow')add(e,[Wd('回合结束时'),B('pos'),B('neg'),Wd('多移动一格','#aef6ff')],{hot:1})
  else if(e.k==='graft')add(e,[Wd('菌囊'),Wd('移植到'),...un(e.to)],{hot:1})
  else if(e.k==='molt')add(e,[...un(e.q),Wd('蜕壳','#ffe08a'),C('armor'),Wd('转化为'),C('heart',e.n)],{hot:1})
  else if(e.k==='grab')add(e,[...un(e.q),Wd('夺取'),Wd(MN(e.from)),Wd('的器官','#9be08a')],{hot:1})
  else if(e.k==='swap')add(e,[...un(e.q),Wd('和'),...un(e.to),Wd('交换外壳')],{hot:1})
  else if(e.k==='seal')add(e,[...un(e.q,e.i),Wd('下回合停用','#ff8a7a')])
  else if(e.k==='pipe')add(e,[...un(e.q,e.i),...loadC(e.load),Wd('>'),...un(...e.b)],{pi:1})
  else if(e.k==='draw')add(e,[...un(e.q),Wd('消耗'),C('exc',e.n*K.EXC),Wd('>'),Wd('抽 '+e.n+' 张牌','#ffe08a')],{hot:1})
  else if(e.k==='work')add(e,[...un(e.q,e.i),Wd('额外生成 1 次','#ffe08a')])
  else if(e.k==='pin')add(e,[...un(e.q,e.i),Wd('被压住，存满时不自动释放')])
  else if(e.k==='pay')add(e,[...un(e.q,e.i),Wd('消耗'),C(e.t,e.n)])
  else if(e.k==='polar')add(e,[...un(e.q),Wd('各器官'),B('pos'),Wd('和'),B('neg'),Wd('互换')],{hot:1})
  else if(e.k==='cut')add(e,[Wd('连锁过长，已中止','#ff8a7a')],{hot:1})
  else if(e.k==='hurt'){const w=[Wd('>'),B('heart','-'+e.n)];if(!e.dot&&e.t!=='tired'&&l&&!l.low&&!l.sp&&!l.hp&&(l.evs.some(x=>x.q===e.q&&(x.k==='mix'&&x.i<0||x.k==='land'||x.k==='put'||x.k==='pop')))){l.s.push(...at2(w,2));l.evs.push(e);l.hot=1;l.hp=1}else add(e,DOT[e.t]?[...un(e.q),Wd(DOT[e.t]),...w]:[...un(e.q),C(e.t,e.n),...w],{hot:1,mine,hp:1})}
  else if(e.k==='break')add(e,[...(r.slice(-3).some(x=>x.evs.some(y=>y.k==='mix'&&y.out==='boom'&&y.q===e.q&&y.i<0))?[C('boom'),Wd('>'),Wd(MN(e.q)),Wd('击破','#ff8a7a'),Wd(ON(e.q,e.i))]:(p=>p?.k==='emit'&&isM(p.q)!==isM(e.q)?[...un(p.q,p.i),Wd('击破','#ff8a7a'),...un(e.q,e.i)]:[...un(e.q,e.i),Wd('击破','#ff8a7a')])(ev[ev.indexOf(e)-1])),...(Object.keys(e.load).length?[...loadB(e.load),Wd('>'),Wd('身体')]:[])],{hot:1,mine})
  else if(e.k==='spread')add(e,[C('fire'),Wd('蔓延'),Wd('>'),...un(e.q,e.i)],{sp:1,mine,hot:1})
  else if(e.k==='mv'){if(l?.mv===e.t&&e.con)l.evs.push(e);else if(e.con)add(e,[C(e.t),Wd(e.t==='pos'?'朝敌人移一格':'朝后排移一格')],{mv:e.t,low:1});else if(e.a[1]>=0)add(e,[...un(...e.a),C(e.t,e.n),Wd('>'),...un(...e.b)]);else add(e,[C(e.t,e.n),Wd('>'),...un(...e.b)],{low:1})}
  else if(e.k==='clean')add(e,[...un(e.q,e.i<0?undefined:e.i),Wd(e.t==='life'?'失去':'清除'),C(e.t==='life'?'heart':e.t,e.n)])
  else if(e.k==='heal')add(e,[...un(e.q),C('heart','+'+e.n)])
  else if(e.k==='pass')add(e,[...loadC(e.load),Wd('移入'),...un(e.to,-1)])
  else if(e.k==='fall')add(e,[...un(e.q),Wd('倒下','#ffe08a')],{hot:1,mine})
  else l?.evs.push(e)}return r}
// 一次操作的完整步骤：预测、出牌后的面板、记录用同一份。只去掉“我方回合”这类分段
const stepsOf=L=>L.filter(l=>l.s.length&&l.evs[0]?.k!=='ph').flatMap(l=>l.grow?growRows(l):[l])
// “器官各自生成标签”在日志里按单位写清生成了什么
function growRows(l){const M=new Map();for(const e of l.evs){const o=M.get(e.q)||{};M.set(e.q,o);const add=(t,n)=>{if(n)o[t]=(o[t]||0)+n};if(e.k==='put')for(const t in e.load)add(t,e.load[t]);else if(e.k==='wall')add(e.t,e.n);else if(e.k==='heal')add('heart',e.n)}return[...M].filter(([,o])=>Object.keys(o).length).map(([q,o])=>({s:[Wd(MN(q)),...(o.heart&&Object.keys(o).length===1?[]:[Wd('生成')]),...Object.entries(o).filter(([t])=>t!=='heart').map(([t,n])=>C(t,n)),...(o.heart?[B('heart','+'+o.heart)]:[])],evs:l.evs.filter(e=>e.q===q)}))}
// 一场战斗的日志，按每次操作分组：{turn,n 名字,r 步骤,E,M 双方扣多少,d 抽几张}
export const logs=[]
const entry=(turn,n,L)=>{const ev=L.flatMap(l=>l.evs),r=stepsOf(L);return{turn,n,r,E:hp(ev,false),M:hp(ev,true),d:ev.reduce((a,e)=>a+(e.k==='draw'&&!e.s?e.n:0),0)}}
const logPlay=(a,L)=>logs.push(entry(st.turn,CARDS[a].n,L))
// 结束回合：我方收尾、敌方回合、下回合开始各一组。预测和日志都用它
function splitEnd(turn,L){const r=[];let g=[],n='结束回合',t=turn;const put=()=>{if(stepsOf(g).length)r.push(entry(t,n,g))};for(const l of L){if(l.evs[0]?.k==='ph'){put();g=[];n=l.evs[0].s?'敌方回合':'回合开始';if(!l.evs[0].s)t=turn+1;continue}g.push(l)}put();return r}
// 预测用：每条写全“谁的哪个器官，打出什么，打到谁，结果怎样”，同一来源的后续反应并成一条
function episodes(ev){const r=[];let c=null,src=null,em=null,zap=null,wrapd=null;const neu=(o)=>{c={q:null,i:-1,load:null,to:null,hurt:{},br:[],fall:[],heal:{},block:0,ex:[],...o};r.push(c);return c}
  for(const e of ev){if(e.k==='emit')em=e;else if(e.k!=='break')em=null;if(e.k==='emit'&&!e.keep)c=c?.card&&!c.load?c:null;if(e.k==='ph'||e.k==='land'||e.k==='emit'||e.k==='keep')continue
    if(e.k==='play'){if(e.s){c=null;neu({q:e.q,i:e.i,card:e.card})}else c=null;continue}
    if(e.k==='zap'){zap=kk(e.q,e.i);continue}
    if(e.k==='send'){const z=zap===kk(e.q,e.i);zap=null;if(c&&c.back===undefined&&e.back){}if(c&&c.card&&!c.load&&c.q===e.q){c.i=e.i;c.load=e.load;c.to=e.to;c.pierce=e.pierce}else neu({q:e.q,i:e.i,load:e.load,to:e.to,pierce:e.pierce,zap:z,back:e.back});continue}
    if((e.k==='hurt'||e.k==='fall')&&c?.to&&c.to!==e.q){const k=[...r].reverse().find(o=>o.to===e.q);if(k)c=k}
    if(e.k==='hurt'){if(e.dot||e.t==='tired'||!c){neu({q:e.q,why:DOT[e.t]||TN[e.t]})}c.hurt[e.q]=(c.hurt[e.q]||0)+e.n;const h=c.ht??={};h[e.t]=(h[e.t]||0)+e.n;continue}
    if(e.k==='break'){if(!c)neu(em?{q:em.q,i:em.i}:{q:e.q});c.br.push([e.q,e.i]);continue}
    if(e.k==='fall'){if(!c)neu({q:e.q});c.fall.push(e.q);continue}
    if(e.k==='block'&&c){c.block+=e.n;if(e.m)c.ex.push(Wd('引燃油甲'));continue}
    if(e.k==='catch'&&c){c.ex.push(Wd('被黏膜拦下'));continue}
    if(e.k==='icewall'){if(!c)neu({q:e.q});c.ex.push(Wd('外壳结冰','#aef6ff'));continue}
    if(e.k==='mix'){if(!c)neu({q:e.q,i:e.i});if(e.out==='ice'&&e.i>=0)c.ex.push(Wd('冻结'),Wd(ON(e.q,e.i)));else{if(c.mx&&(e.out==='boom'||e.i!==c.mi))neu({q:e.q,i:e.i});if(rn(e))c.ex.push(RW(rn(e)));c.mx=1;c.mi=e.i;c.ex.push(B(e.a,e.n),Wd('+'),B(e.b,e.n),Wd('='),B(e.out,e.m))}continue}
    if(e.k==='wrap'){neu({q:e.q,i:e.i,load:e.load,to:e.to,ex:[C('mine'),Wd(e.t+' 回合后')]});continue}
    if(e.k==='pop'){neu({q:e.q,load:e.load,why:'囊泡破裂'});continue}
    if(e.k==='heal'){if(e.w==='turn'||e.i>=0&&!e.by)continue;neu({q:e.q,heal:{[e.q]:e.n},why:'养分'});c=null;continue}
    if(e.k==='put'&&e.load.exc&&e.i<0){const o=r.find(o=>o.exc===e.q);if(o)o.ex[0].n='+'+(+o.ex[0].n+e.load.exc);else{const k=c;neu({q:e.q,exc:e.q,ex:[C('exc','+'+e.load.exc)]});c=k}continue}
    if(e.k==='put'&&WL[e.w]&&isM(e.q)&&e.i>=0){neu({q:e.q,i:e.i,ex:[...loadB(e.load).map(z=>({...z,n:'+'+z.n})),Wd('因'+WL[e.w],'#b8b0d0')]});c=null;continue}
    if(e.k==='infect'){if(!c)neu({q:e.q});c.ex.push(RW('扩散'),B('spore',e.n),Wd('>'),Wd(MN(e.to)));continue}
    if(e.k==='jolt'){neu({q:e.q,ex:[RW('余电'),...loadB(e.load)]});continue}
    if(e.k==='shatter'){if(!c)neu({q:e.q});c.ex.push(RW('碎冰'),B('hit','+'+e.m));continue}
    if(e.k==='shift'){neu({ex:[...un(...e.a),Wd('和'),...un(...e.b),Wd('调换位置')]});c=null;continue}
    if(e.k==='flow'){neu({ex:[Wd('回合结束时'),B('pos'),B('neg'),Wd('多移动一格','#aef6ff')]});c=null;continue}
    if(e.k==='graft'){neu({ex:[Wd('菌囊移植到'),Wd(MN(e.to))]});c=null;continue}
    if(e.k==='molt'){neu({q:e.q,ex:[Wd('蜕壳','#ffe08a'),B('heart',e.n)]});continue}
    if(e.k==='cyst'){neu({q:e.q,ex:[Wd('长出菌囊','#9be08a')]});c=null;continue}
    if(e.k==='grab'){neu({q:e.q,ex:[Wd('夺取器官','#9be08a')]});continue}
    if(e.k==='swap'){neu({q:e.q,ex:[Wd('和'),Wd(MN(e.to)),Wd('交换外壳')]});continue}
    if(e.k==='turn'){const o={q:e.q,i:e.at==='self'?e.i:-1,ex:[B(e.a,e.n),Wd('变成'),B(e.b,e.m)]};if(c&&!c.load&&!c.card&&!c.ex.length)Object.assign(c,o);else neu(o);if(e.at==='wall')c=null;continue}
    if(e.k==='clean'&&e.t!=='life'){neu({q:e.q,ex:[Wd('清除'),B(e.t,e.n)]});c=null;continue}
    if(e.k==='cut'){neu({ex:[Wd('连锁过长，已中止','#ff8a7a')]});c=null}
  }
  r.forEach((o,i)=>{if(o.load?.fire&&!o.mx&&o.to&&o.hurt[o.to]&&r.slice(i+1).some(z=>z.to===o.to&&z.load?.oil))o.ex.push(Wd('先于油脂，未爆炸','#ff8a7a'))})
  return r.filter(o=>o.load||o.card||o.ex.length||o.br.length||Object.keys(o.hurt).length||Object.keys(o.heal).length||o.fall.length)}
const epV=o=>Object.values(o.hurt).reduce((a,b)=>a+b,0)+o.br.length*3+o.fall.length*20+(o.card?1:0)+o.ex.length*.5+(o.load?.3:0)
// 这次放电放出了什么、打到谁
const zapTip=o=>[[Wd('本次'),Wd(ON(o.q,o.i)),Wd('释放'),...loadB(o.load||{})],...(o.to?[[Wd('>'),Wd(MN(o.to)),...Object.values(o.hurt).map(n=>B('heart','-'+n))]]:[])]
function epRow(o){const s=[];if(o.q)s.push(Wd(MN(o.q),'#b8b0d0'));if(o.why)s.push(Wd(o.why));else if(o.q&&o.i>=0)s.push(Wd(ON(o.q,o.i)));else if(o.back)s.push(Wd('反击'));if(o.zap)s.push({...Wd('放电','#aef6ff'),tipk:'放电',tip:zapTip(o)});if(o.card)s.push(Wd(FC(o.card),'#ffe08a'));if(o.load)s.push(...loadB(o.load));if(o.to)s.push(Wd('>'),Wd(MN(o.to),'#b8b0d0'));if(o.block)s.push(B('armor'),Wd('抵消'+o.block));s.push(...o.ex);if(o.mx&&o.ht?.boom){const z=Object.entries(o.ht).filter(([t])=>t!=='boom'&&TN[t]);if(z.length)s.push(Wd('另有'),...z.map(([t,n])=>B(t,n)))}
  for(const q in o.hurt){if(q!==(o.to||o.q))s.push(Wd(MN(q),'#b8b0d0'));s.push({...B('heart','-'+o.hurt[q]),bad:isM(q)})}for(const q in o.heal)s.push(B('heart','+'+o.heal[q]));o.br.slice(0,2).forEach(([q,i])=>s.push(Wd('击破','#ff8a7a'),Wd(ON(q,i))));if(o.br.length>2)s.push(Wd('等'+o.br.length+'个'));o.fall.forEach(q=>s.push(Wd(MN(q)+'倒下','#ff8a7a')));return{s,mine:Object.keys(o.hurt).some(isM)||o.br.some(b=>isM(b[0])),v:epV(o)}}
let combo=0,comboT=-9,chain=[],chainOn=-1,chainS=0,chainA=0,last=[],foc=null
const setOn=n=>{if(n!==chainOn)chainS=0;chainOn=n}
export const hp=(ev,m)=>ev.reduce((a,e)=>a+(e.k==='hurt'&&isM(e.q)===m?e.n:0),0)
// 结束回合会怎样：双方各扣多少、哪些器官会释放、每个敌人打出什么
const foreOf=s=>{const r=run(s,{c:'end'}),f={M:hp(r.ev,true),E:hp(r.ev,false),rel:new Set(),brk:new Set(r.ev.filter(e=>e.k==='break'&&isM(e.q)).map(e=>kk(e.q,e.i))),foe:{},ev:r.ev,over:r.s.over,hit:null};const F=q=>f.foe[q]??={load:{},card:null,all:0,to:new Set()};for(const e of r.ev){if(e.k==='emit'&&!e.keep)f.rel.add(kk(e.q,e.i));if(e.k==='play'&&e.s)F(e.q).card=e.card;if((e.k==='send'||e.k==='wrap')&&!isM(e.q)&&e.i>=0&&isM(e.to)){const o=F(e.q);for(const t in e.load)o.load[t]=(o.load[t]||0)+e.load[t];o.to.add(e.to)}if(e.k==='hurt'&&isM(e.q))f.hit=e.q}return f}
// ---------- 手牌 ----------
const LK={go:['c_trigger','#5a4a86','#7c6ab0'],fire:['c_fire','#96302e','#c8503c'],oil:['c_oil','#8a5c22','#b88232'],hit:['c_hit','#56607e','#8490ac'],armor:['c_armor','#3a5484','#5a7cb0'],pos:['c_pos','#8a6420','#c89838'],neg:['c_neg','#245c94','#3e86c4'],frost:['c_frost','#2c6c8c','#58a8c8'],water:['c_water','#1c5a74','#3a8ca4'],thaw:['c_thaw','#7a4434','#b0685a'],film:['c_film','#8a3e58','#c06a88'],thorn:['c_thorn','#3e5a34','#688a54'],spore:['c_spore','#4e3c5c','#7e6290'],food:['c_food','#3a6238','#62924e'],grease:['c_grease','#7a5020','#a87a34'],kindle:['c_kindle','#6a3030','#a05240'],over:['c_over','#803038','#b85848'],swap:['c_swap','#44506e','#6e7c9c'],ram:['c_ram','#4a5478','#7480a8'],quake:['c_quake','#6a4a38','#9a7454'],purge:['c_purge','#2e6478','#5c9cac'],pour:['c_pour','#80561e','#b08434'],bleed:['c_bleed','#7a2434','#b4464a'],seed:['c_seed','#34626a','#5e98a0'],boom:['c_boom','#4e327c','#8258ba'],shift:['c_shift','#44506e','#6e7c9c'],flow:['c_flow','#245c94','#3e86c4'],chill:['c_chill','#2c6c8c','#58a8c8'],ripen:['c_ripen','#3e5a34','#688a54'],graft:['c_graft','#4e3c5c','#7e6290'],chain:['c_chain','#56607e','#8490ac'],stim:['c_stim','#7a1e50','#b8407e'],move:['c_move','#2f5a5a','#5a8e88'],hold:['c_hold','#6a5040','#9a7a60'],snap:['c_snap','#7a3424','#b45c3c'],store:['c_store','#2c5a80','#5a94bc'],tap:['c_tap','#4a4058','#786c8a'],squeeze:['c_squeeze','#6a4812','#a07a28'],polar:['c_polar','#3a4a80','#6a7ab4'],spit:['c_spit','#3e5a2c','#6c8c48']}
export const LOOK={};for(const c in CARDS){const[i,a,b]=LK[c],G2=CARDS[c].acts.filter(a=>a[0]==='gen'),g=G2.find(a=>a[1]==='self')||G2[0];LOOK[c]={k:i,c:[a,b],...(g?{t:g[2],q:g[3]}:{})}}
let hand=[],hover=-1,sel=-1,hovT=null,arm=null;export let busy=true;let endHover=0,endArm=false,endP=new Sp(0,400,22),drag=null,press=null,pt=[0,0],pv=null,pvKey='',ptr='mouse',dwell=0,dwellU=null
// 手牌排布：放得下就摊开，放不下就叠着，只露左边一条；再多就左右滚动，h0 是最左边那张
let h0=0,foeT=false;const HL=163,HR=()=>W-153,HMIN=32,hLay=(n=hand.length)=>{let w=HR()-HL,m=Math.min(n,Math.floor(w/HMIN)+1);if(m<n){w-=34;m=Math.floor(w/HMIN)+1}const cs=m<2?66:Math.min(66,w/(m-1));h0=cl(h0,0,Math.max(0,n-m));return{m,cs,x0:HL+(m<n?12:0)+w/2-(m-1)/2*cs}},cardX=(i,L=hLay())=>Math.round(L.x0+(cl(i,h0,h0+L.m-1)-h0)*L.cs),hVis=(i,L=hLay())=>i>=h0&&i<h0+L.m
const mkC=(a,i)=>({a,n:CARDS[a].n,...LOOK[a],x:new Sp(36,120,15),y:new Sp(H-20,140,15),d:i*.05,gl:-1,on:false,nw:T})
// 牌堆和弃牌堆的张数：跟着演出走
export const piles={deck:0,disc:0,sh:-9};const setPiles=(s=st.sides[0])=>{piles.deck=s.deck.length;piles.disc=s.discard.length}
function reshuf(){piles.sh=T;for(let i=0;i<6;i++)top.add({life:.42,dr(X,t){const u=ease.io(cl(t*1.5-i*.08,0,1)),x=mix(108,30,u),y=H-34-S(u*PI)*(18+i*4);if(u<1)X.drawImage(ic.cardback,Math.round(x-9),Math.round(y-12))}})}
function deal(){hand=st.sides[0].hand.map(mkC);h0=0;setPiles()}
// 抽到的牌从牌堆飞进手里；L 是结算后的手牌
function drawn(L){const O=hand.filter(c=>!c.on);let n=0;const r=L.map(a=>{const i=O.findIndex(c=>c.a===a);return i>=0?O.splice(i,1)[0]:mkC(a,++n*1.4)});hand=[...hand.filter(c=>c.on),...r];if(n)h0=1e9;return n}
// 手里每张牌能放几处：每帧只算一张，不卡
let usS=null,usM=new Map();const usOf=a=>{if(usS!==st){usS=st;usM=new Map()}if(!usM.has(a))usM.set(a,st.sides[0].hand.includes(a)?targets(st,a).length:0);return usM.get(a)},usK=a=>usS===st?usM.get(a):undefined,usStep=()=>{for(const c of hand)if(usK(c.a)===undefined){usOf(c.a);return}},noPlay=()=>!busy&&!st.over&&hand.every(c=>usK(c.a)===0)
const WHY={mat:'没有可选的目标',shell:'没有可选的目标',stock:'没有可释放的器官：需要有存量，且未冻结、未停用',frozen:'没有冻结的器官',hasfire:'器官内没有火焰',armor:'外壳上没有护甲',charged:'器官内没有正电或负电',polar:'器官内没有正电或负电',cyst:'没有可移植的菌囊，或敌方菌囊已达上限',maker:'没有可生成的器官',bagged:'需要器官内有标签，且右侧有器官',holdable:'没有可压住的器官',snap:'没有可击破的器官',held:'黏膜没有拦下标签',organ:'没有可用的器官'},WHYC={chill:'敌方前排的器官内没有寒气',ripen:'双方都没有可释放的菌囊',shift:'右侧没有可调换的器官',chain:'器官和右侧器官都没有存量'}
export const whyNot=a=>mode==='fight'&&!busy&&st.sides[0].hand.includes(a)&&usOf(a)===0?WHYC[a]||WHY[CARDS[a].tg]||'现在没有可用的位置':''
const tKey=t=>t?kk(t.q,t.i):'',act=(c,t,g=tagP)=>({c:c.a,...t,...(c.a==='move'&&g?{tag:g}:{})})
// 转移牌：器官里有多种标签时选一种，默认层数最多的
let tagP=null,menu=null;const tagL=(c,t)=>c?.a==='move'&&t?.i>=0?ALL.filter(g=>org(t.q,t.i)?.bag[g]>0):[],tagD=(c,t)=>tagL(c,t).reduce((a,g)=>org(t.q,t.i).bag[g]>(a?org(t.q,t.i).bag[a]:0)?g:a,null)
// 预测：和出牌同一段结算，只是不动局面
// fc 是按现在的局面推算结束回合；fc0 是本回合开始时的那份，冒险者头顶的预告一直写它
let fc=null,fc0=null
function look(){if(mode!=='fight')return;let a=null,key='';const c=hand[sel];if(!busy){if(c&&hovT){a=act(c,hovT);key=c.a+tKey(hovT)+(a.tag||'')}else if(endHover||endArm){a={c:'end'};key='end'}}
  key+=st.turn+'/'+st.sides[0].plays+'/'+rowM()+hand.length+busy;if(key===pvKey)return;pvKey=key;if(!a){pv=null;if(!busy){chain=last;chainOn=99}return}
  const r=run(st,a);pv={act:a,ev:r.ev,s:r.s,ep:episodes(r.ev).map(epRow),st:stepsOf(cells(r.ev))};pv.brk=new Set(r.ev.filter(e=>e.k==='break').map(e=>kk(e.q,e.i)));pv.hot=new Set(r.ev.flatMap(e=>['put','emit','break','mix','zap','work','pin','pay'].includes(e.k)&&e.i>=0?[kk(e.q,e.i)]:[]))
  pv.draw=r.ev.reduce((a,e)=>a+(e.k==='draw'&&!e.s?e.n:0),0);fc??=foreOf(st);fc0??=fc;pv.fo=a.c==='end'?null:r.s.over?{M:0,E:0,rel:new Set(),foe:{}}:foreOf(r.s);pv.E=hp(r.ev,false);pv.M=hp(r.ev,true);pv.H=Math.max(0,r.s.sides[0].mons.reduce((a,m,i)=>a+m.body.life-st.sides[0].mons[i].body.life,0)+pv.M);pv.f=new Set(r.ev.flatMap(e=>[e.q,e.to]).filter(Boolean))}
// 每个能放的位置：只记值得提醒的结果（造成伤害、伤到自己、击破自己的器官）
const chips=new Map();let chKey='',chS=null;function chipsOf(){const c=hand[sel],key=c?c.a:'';if(key===chKey&&chS===st)return chips;chKey=key;chS=st;chips.clear();if(c)for(const t of targets(st,c.a)){const r=run(st,act(c,t,null)),d=hp(r.ev,false),m=hp(r.ev,true),b=r.ev.filter(e=>e.k==='break'&&isM(e.q)).length,eb=r.ev.filter(e=>e.k==='break'&&!isM(e.q)).length;const x=r.ev.find(e=>e.k==='mix'||e.k==='zap'&&e.q===t.q);chips.set(tKey(t),{t,d,m,b,eb,x:x&&(x.k==='zap'?{t:'volt',tip:(g=>g?[[Wd('本次'),Wd(ON(g.q,g.i)),Wd('释放'),...loadB(g.load)],[Wd('>'),Wd(MN(g.to)),...(d?[B('heart','-'+d)]:[])]]:null)(r.ev.find(z=>z.k==='send'&&z.q===x.q&&z.i===x.i))}:{t:x.out,n:x.m})})}return chips}
// 手里这张牌能和哪些标签反应：盘里、器官里的这些标签一起亮
const MATE={fire:['oil','grease','ice','spore'],ember:['oil','hit'],hit:['ember'],oil:['fire','ember'],frost:['water'],water:['frost','spore'],ice:['fire'],pos:['neg'],neg:['pos'],spore:['food','fire','water'],food:['spore'],grease:['fire']},selT=()=>sel>=0&&!busy&&hand[sel]?(({pour:'oil',kindle:'ember'})[hand[sel].a]||hand[sel].t):null,mate=t=>!!MATE[selT()]?.includes(t)
const bodyOnly=a=>['shell','none','armor','aim','charged','polar','held'].includes(CARDS[a].tg)
