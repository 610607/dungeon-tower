// 悬停、长按的详情：名词、标签、牌、器官、刻印、单位、敌方意图、商品
// 名词和标签在写字的同时登记位置（art.js 的 TZ），所以写在哪里都能查
import * as B from './battle.js'
import {K,ALL,CARDS} from './rules.js'
import {tok,TN,TC,num,text,ic,paper,sheet,TZ,setTZ} from './art.js'
import {INK} from './pal.js'
import {cl} from './sdf.js'
const{Wd,C,B:Bt,row,rw,txW,para}=B
// ---------- 词条 ----------
const TAG={fire:['进入身体，每层失去 1 {life}。遇油脂爆炸，威力翻倍。','能被护甲抵消。'],oil:['留在身体或器官内，遇火焰、余烬时每对转化为 2 层爆炸。'],hit:['进入身体，每层失去 1 {life}。','能被护甲抵消。','每消耗外壳上 1 层冰，打击 +'+K.SHATTER+'。'],ember:['身体内回合结束时每层失去 1 {life}，随后层数减半。','遇油脂每对转化为 2 层爆炸，余烬保留。'],boom:['身体内每层失去 1 {life}，并击破层数最多的器官。','器官内击破该器官。'],frost:['所在器官每回合少生成 1 层。遇水分每对转化为 1 层冰。','进入身体时移入层数最多的器官。'],water:['遇寒气每对转化为 1 层冰。','进入身体时移入层数最多的器官。'],ice:['器官内：冻结，不生成，不释放。','外壳上：外壳无效。受到打击时消耗，每层使打击 +'+K.SHATTER+'。','回合结束减少一半。遇火焰化成水分。'],pos:['回合结束时移入右侧器官，最右侧时移入前一名队友。','遇负电放电。'],neg:['回合结束时移入左侧器官，最左侧时移入后一名队友。','遇正电放电。'],spore:['身体内回合结束时每 2 层失去 1 {life}，随后减少一半。','身体内遇养分长出菌囊。','身体内有孢子时受到打击，一名队友获得等量孢子。'],food:['身体内回合结束时每层回复 1 {life}。','身体内遇孢子长出菌囊。'],armor:['外壳上每层抵消 1 层打击、火焰或爆炸。','上限 '+K.CAPS.armor+' 层。'],grease:['外壳上抵消打击，并向敌方前排施加等量油脂。','遇火焰每对转化为 2 层爆炸。上限 '+K.CAPS.grease+' 层。'],film:['外壳上每层拦下 1 层受到的任意标签。','上限 '+K.CAPS.film+' 层。'],thorn:['回合开始时每层将 1 层拦下的标签反弹给敌方前排。','没有拦下的标签时，受到打击则反击等量打击。上限 '+K.CAPS.thorn+' 层。'],exc:['身体内每满 '+K.EXC+' 层，抽 1 张牌，余量保留。','没有牌可抽时，留在身体内。','来自运动神经、痛觉腺、刻印感知。'],mine:['封存标签，留在身体内，到时破裂，标签进入身体。'],heart:['降到 0 时倒下，体内的标签移入后一名队友。']}
TAG.volt=null
const ZAP='正电和负电在同一器官相遇时，该器官立即释放一半存量，向上取整，存量不减少。空器官内不放电，电荷继续移动。'
const TERM={放电:ZAP,击破:'器官内的标签全部移入身体，该器官下回合停用。',修复保护:'敌方装备被击破后 '+K.GUARD+' 个回合内，包括击破的那一回合，不能用材料牌选中，仍会受到攻击和反应影响。再次被击破时重新计算。',材料牌:'写明标签和层数的牌，可以加在我方器官、敌方装备或双方的身体，直接进入，不经过外壳。停用的器官、固有能力、寄生菌囊和修复保护中的装备不可选。',运动神经:'本体其他器官每次释放时，身体 +1 兴奋。同一次释放最多 '+K.NERVES+' 件运动神经生效。',冻结:'器官内有冰时不生成，不释放，也不反应。冰每回合减少一半，可用解冻或火焰化开。',结冰:'外壳上有冰时外壳无效，受到的标签直接进入身体。冰每回合减少一半。',蔓延:'一处爆炸后，相邻容器内有油脂的各获得 1 层火焰。器官与所在身体相邻，身体与前后队友的身体相邻。',菌囊:'身体内孢子和养分每对长出 1 个，最多 '+K.CYST_MAX+' 个。每回合 +1 孢子，存满 3 层时释放，战斗结束消失。',穿透:'不经过外壳，直接进入身体。',释放:'将器官内自己生成的标签施加给敌方前排。存满时自动释放，每次结算最多 1 次，放电除外。',压住:'存满时不自动释放，持续到我方下回合开始。到时仍存满则释放，催动照常生效。',刻印:'为器官附加一项能力，或改变释放目标。每个器官 1 个，可卸下。商店出售，精英掉落。',固有:'魔物自带的能力，不会失效。',停用:'不生成，不释放，下回合恢复。',外壳:'受到的标签先经过外壳，护甲、油甲、黏膜、棘刺在这里生效。',消耗:'打出后，本场战斗内移除。',久战力竭:'第 '+K.TIRED+' 回合起，双方前排每回合失去生命，逐回合增加。',余烬灼烧:'身体内的余烬在回合结束时每层失去 1 {life}，随后层数减半。',孢子侵蚀:'身体内的孢子在回合结束时每 2 层失去 1 {life}，随后减少一半。',破裂:'囊泡内的标签全部进入身体。',引燃:'余烬和打击在同一处相遇，每对转化为 2 层火焰，余烬保留。',焚菌:'火焰和孢子在同一处相遇，每对转化为 2 层余烬。',滋长:'水分和孢子在同一处相遇，每对转化为 3 层孢子。',碎冰:'打击击中外壳上的冰，每消耗 1 层冰，打击 +'+K.SHATTER+'。',扩散:'身体内有孢子时受到打击，一名队友获得等量孢子，最多为孢子层数。',余电:'每次放电时，敌方前排最多 '+K.JOLT+' 层标签受影响：油脂生成等量火焰，孢子翻倍，水分、寒气、冰每层造成 2 层打击。',寄生:'敌方释放来的养分长成的菌囊，或移植来的菌囊，寄生在宿主身上。每回合使宿主失去 2 {life}，存满时释放给后一名队友，没有队友时移入宿主身体。',蜕壳:K.ADD.molt.txt+'。',分株:K.ADD.bud.txt+'。'}
const RX=[['fire','oil','boom',2],['ember','oil','boom',2],['frost','water','ice',1],['ice','fire','water',1],['pos','neg','volt'],['spore','food',null],['grease','fire','boom',2],['ember','hit','fire',2],['fire','spore','ember',2],['water','spore','spore',3]]
const W0=232,P2=(s,c)=>para(s,W0,c)
export const rxRows=t=>RX.filter(r=>r[0]===t||r[1]===t).map(([a,b,o,n])=>[Bt(a,1),Wd('+'),Bt(b,1),Wd('='),...(o?[C(o,n)]:[Wd('菌囊','#9be08a')])])
const tagTip=(t,n,at,x)=>t==='volt'?termTip('放电',x):({k:'t'+t+(at||''),n:TN[t]+(n>1?' '+n+' 层':''),ty:at||'',tag:t,rows:[...(x?[...x,0]:[]),...TAG[t].flatMap(s=>P2(s)),...(rxRows(t).length?[0,...rxRows(t)]:[])],self:t})
const termTip=(w,x)=>({k:'w'+w,n:w,ty:'',rows:[...(w==='放电'?[[Bt('pos',1),Wd('+'),Bt('neg',1),Wd('='),Wd('放电','#1f5c94')]]:[]),...P2(TERM[w]),...(x?[0,...x]:[])],self:w})
// ---------- 战斗里的东西 ----------
const orgTip=(q,i)=>{const d=B.org(q,i);if(!d)return null;const ct=ALL.filter(t=>d.bag[t]),own=t=>!d.own?.length||d.own.includes(t);return{k:q+'_'+i,n:B.nm(d),ty:B.typeOf(d),img:(u,x,y)=>B.orgIcon(u,d,x,y,38),rows:[...(ct.length?[ct.slice(0,4).flatMap(t=>[Bt(t,d.bag[t]+(own(t)&&d.cap?'/'+d.cap:''))])]:[]),...B.infoRows(q,i,W0),...(ct.some(t=>!own(t))?[0,...P2('不是自己生成的标签，留在器官内参与反应，不会释放。')]:[])]}}
export const unitTip=q=>{const m=B.mon(q),open=B.isO(q),R=B.infoRows(q,-9,W0);if(!open){const L=B.seats(q).map(i=>[i,B.org(q,i)]).filter(a=>a[1]);if(L.length)R.push(0);for(const[i,o]of L){const r=[Wd(B.nm(o))];for(const t of ALL)if(o.bag[t])r.push(Bt(t,o.bag[t]+(o.cap&&(!o.own?.length||o.own.includes(t))?'/'+o.cap:'')));if(o.off>0)r.push(Wd('停用','#ff8a7a'));if(B.foreRel(q,i))r.push({g:1});R.push(r)}}return{k:'u'+q,n:m.name,ty:B.isM(q)?'魔物':'冒险者',rows:R}}
const cardTip=(a,ex=[])=>{const t=B.LOOK[a].t,D=CARDS[a],mt=D.tg==='mat',sh=D.tg==='shell';return{k:'c'+a,n:D.n,ty:mt?'材料牌':sh?'外壳牌':'牌',card:a,rows:[...P2(D.txt),...(mt?[...P2('直接进入，不经过外壳。','#7a5a48'),...P2('停用、寄生、固有和修复保护中的不可选。','#7a5a48')]:sh?P2('上限 '+K.CAPS[D.acts[0][2]]+' 层。','#7a5a48'):B.TGT[D.tg]?P2(B.TGT[D.tg]+'。','#7a5a48'):[]),...(B.whyNot(a)?[0,...P2('现在打不出：'+B.whyNot(a)+'。','#a8261e')]:[]),...(t?[0,...rxRows(t)]:[]),...ex]}}
export const itemTip=(d,k,ex)=>({k,n:d.n,ty:d.ty,img:d.draw,rows:[...P2(d.tx),...(d.add?[0,[Wd('刻印 '+K.ADD[d.add].n,'#ffe08a')],...P2(K.ADD[d.add].txt)]:[]),...(ex?.length?[0,...ex]:[])]})
export{cardTip}
const foeTip=q=>{const f=B.foreFoe(q);if(!f)return null;const R=[],L=Object.entries(f.load),to=[...f.to].map(x=>B.mon(x)?.name).filter(Boolean);if(f.card)R.push([Wd('打出 '+B.FC(f.card),'#ff8a7a')],...P2(CARDS[f.card].txt));if(L.length){if(R.length)R.push(0);R.push([Wd('释放'),...L.slice(0,4).map(([t,n])=>Bt(t,n)),Wd('>'),Wd(to.join('、'))]);B.seats(q).forEach(i=>{if(B.foreRel(q,i))R.push([Wd(B.nm(B.org(q,i))),{g:1},...P2('结束回合后释放')[0]])});const a=B.mon([...f.to][0])?.wall.armor;if(a)R.push([Bt('armor',a),Wd('会先抵消')])}return{k:'f'+q,n:B.mon(q).name+'的行动',ty:'敌方回合',rows:R}}
const cnt=L=>{const c={};L.forEach(a=>c[a]=(c[a]||0)+1);const r=Object.entries(c).map(([a,n])=>Wd(CARDS[a].n+' '+n+'　')),o=[];for(let i=0;i<r.length;i+=4)o.push(r.slice(i,i+4));return o.length?o:[[Wd('空')]]}
const pileTip=()=>{const S=B.st.sides[0];return{k:'pile',n:'牌堆 '+S.deck.length+' 张',ty:'顺序随机',rows:[...cnt(S.deck),0,...P2('每回合抽 '+K.HAND+' 张，出牌不限张数。牌堆抽空时，弃牌堆立即洗回牌堆。'),...P2('身体内每满 '+K.EXC+' 层兴奋，额外抽 1 张。')]}}
const discTip=()=>{const S=B.st.sides[0];return{k:'disc',n:'弃牌堆 '+S.discard.length+' 张',ty:'',rows:[...cnt(S.discard),0,...P2('打出的牌和回合结束时没打出的牌进入弃牌堆。')]}}
function probeB(x,y,touch){const z=B.probe(x,y,touch);if(!z)return null;const[k,a,b,c]=z;return k==='card'?cardTip(a):k==='tag'?tagTip(a,b,c):k==='org'?orgTip(a,b):k==='unit'?unitTip(a):k==='foe'?foeTip(a):k==='pile'?pileTip():discTip()}
// ---------- 找指着什么 ----------
let ui=null,book=()=>false;export const setProbe=(f,g)=>{ui=f;book=g}
const NAME={};for(const c of K.CAT)NAME[c.name]=()=>{const o=K.mk(K.catSpec(c));return{k:'n'+c.name,n:c.name,ty:B.typeOf(o),img:(u,x,y)=>B.orgIcon(u,o,x,y,38),rows:P2(o.txt)}}
function zoneAt(x,y,p,nm){for(let i=TZ.length-1;i>=0;i--){const z=TZ[i];if(!!z.nm===nm&&x>=z.x-p&&x<z.x+z.w+p&&y>=z.y-p&&y<z.y+z.h+p)return z}return null}
function probe(x,y,touch){const p=touch?7:1,card=B.mode==='fight'&&!book()?B.probe(x,y,touch,1):null;if(card)return cardTip(card[1]);if(B.mode==='fight'&&!book()){const f=B.probe(x,y,touch);if(f?.[0]==='foe')return foeTip(f[1])}const z=zoneAt(x,y,p,false);if(z){const t=z.t?tagTip(z.t,z.n>0?+z.n:0,'',z.tip):TERM[z.s]?termTip(z.s,z.tip):null;if(t)return{...t,r:[z.x,z.y,z.w,z.h]}}
  const a=book()?null:B.mode==='fight'?probeB(x,y,touch):ui?.(x,y,touch);if(a)return a;const n=zoneAt(x,y,p,true);return n&&NAME[n.s]?{...NAME[n.s](),r:[n.x,n.y,n.w,n.h]}:null}
// ---------- 悬停、长按 ----------
let pt=[-99,-99],type='mouse',btn=0,t0=0,pr=null,cur=null,cand=null,ct0=0,al=0,lastS=-9,mute=null,pT=0;export let held=false
export const input={down(x,y,ty){pt=[x,y];type=ty;btn=1;t0=B.T;pr=[x,y];held=false;if(ty!=='touch'){mute=cand?.k??null;cur=null}},
  move(x,y,ty,drag){pt=[x,y];type=ty;if(drag){held=false;pr=null;cur=null;return}if(ty==='touch'&&pr&&!held&&Math.hypot(x-pr[0],y-pr[1])>9)pr=null},
  up(){const h=held;held=false;pr=null;btn=0;if(type==='touch'){pt=[-99,-99];cur=null}return h},off(){pt=[-99,-99];cand=null;cur=null;held=false;pr=null}}
function glossary(t){const S=new Set(),T2=new Set();for(const r of t.rows)if(r)for(const c of r){if(c.t&&c.t!=='heart'){if(c.t==='volt')S.add('放电');else T2.add(c.t)}else if(c.w)for(const w in TERM)if(w!=='外壳'&&w!=='刻印'&&w!=='固有'&&c.w.includes(w))S.add(w)}S.delete(t.self);S.delete(t.n);T2.delete(t.self);return[...[...S].slice(0,2).map(w=>P2('*'+w+'*：'+TERM[w])),...(t.tag||t.self?[]:[...T2].filter(a=>TAG[a]).slice(0,2).map(a=>P2(TN[a]+'：'+TAG[a][0])))]}
export function draw(u){const t=B.T,dt=Math.max(0,Math.min(.1,t-pT));pT=t;const touch=type==='touch';let f=null
  if(!B.busy2){if(touch){if(pr&&(held||t-t0>.35)){f=probe(...pt,true);if(f&&!held)held=true}}else if(!btn||!pr)f=probe(...pt,false)}
  if(f?.k!==cand?.k){cand=f;ct0=t;if(f?.k!==mute)mute=null}else if(f)cand=f
  if(!touch&&btn&&!pr)btn=0
  const ready=f&&f.k!==mute&&(touch||t-ct0>(t-lastS<.25?.03:f.k.includes('_')?.05:.22));if(ready){cur=f;lastS=t}else if(!f||f.k!==cur?.k)cur=null
  al=cl(al+(cur?dt:-dt)/.08,0,1);if(!cur){al=0;return}
  setTZ(false);const c=cur,g=c.gl||(c.gl=glossary(c)),hx=c.img||c.card?50:c.tag?22:10,hh=c.img||c.card?52:24;let R=[...c.rows];for(const a of g)R.push(0,...a);const H1=r=>r?16:7,max=B.H-12-hh-8;while(R.length&&R.reduce((a,r)=>a+H1(r),0)>max)R.pop();while(R.length&&!R.at(-1))R.pop()
  const w=Math.round(Math.max(110,hx+txW(c.n)+(c.ty?txW(c.ty)+14:0)+12,...R.map(r=>r?rw(r)+20:0))),h=hh+R.reduce((a,r)=>a+H1(r),0)+7,r=c.r||[pt[0]-10,pt[1]-10,20,20],gap=touch?26:8
  let X,Y,bs=1e9;const ax=r[0]+r[2]/2,ay=r[1]+r[3]/2;for(const[a,b,e]of[[ax-w/2,r[1]-h-gap,0],[r[0]+r[2]+gap,ay-h/2,8],[r[0]-w-gap,ay-h/2,9],[ax-w/2,r[1]+r[3]+gap,touch?60:5]]){const x=cl(a,4,B.W-w-4),y=cl(b,4,B.H-h-4),ov=Math.max(0,Math.min(x+w,r[0]+r[2]+4)-Math.max(x,r[0]-4))*Math.max(0,Math.min(y+h,r[1]+r[3]+4)-Math.max(y,r[1]-4)),s=ov*9+Math.abs(x-a)*.2+Math.abs(y-b)*.3+e;if(s<bs){bs=s;X=Math.round(x);Y=Math.round(y)}}
  if(c.r){u.fillStyle='#ffe08a';for(let i=0;i<r[2];i+=3)u.fillRect(Math.round(r[0]+i),Math.round(r[1]+r[3]),2,1)}
  u.fillStyle='rgba(20,8,20,.5)';u.fillRect(X+3,Y+4,w,h);sheet(u,X,Y,w,h,{b:'#c8863c'})
  if(c.img||c.card){u.fillStyle=INK;u.fillRect(X+6,Y+7,40,40);u.fillStyle='#3a2c3e';u.fillRect(X+7,Y+8,38,38);if(c.card)B.cardArt(u,c.card,X+26,Y+27);else c.img(u,X+26,Y+27)}else if(c.tag&&tok[c.tag])u.drawImage(tok[c.tag],X+8,Y+6)
  paper(1);if(hh>30){text(u,c.n,X+54,Y+11,'#fff');text(u,c.ty,X+54,Y+27,'#b8b0d0')}else{text(u,c.n,X+hx,Y+7,c.self&&!c.tag?'#ffe08a':'#fff');if(c.ty)text(u,c.ty,X+w-10,Y+7,'#b8b0d0',1)}
  let y=Y+hh;for(const q of R){if(!q){u.fillStyle='#b08a62';u.fillRect(X+8,y+2,w-16,1);y+=7;continue}row(u,X+10,y,q);y+=16}paper(0);setTZ(true)}
export const dbg={cur:()=>cur,held:()=>held,probe}
