function courtLedger({commitAction,root,main,section,shade,icons,names,kinds,tiers,G,townView,entry,memory,options},book=null){
const words=txt.labels.courtText
const regions=DATA.regions,fmt=n=>Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n)
shade.id='shade';shade.innerHTML='<button id=close></button>';main.append(shade)
const L=txt.courtLoc,reduce={get matches(){return reduced}},area=id=>names['map:'+id],pc=x=>x==null?words.settling:+(100*x).toFixed(1)+'%',amount=n=>fmt(Math.round(n)),endNames={dead:words.dead,dual:words.duel,fled:words.flee,escaped:words.exit,pass:words.descend,captured:words.captured}
let phase='浏览',focusId=null,levelsNow,view,tree,els={},inTown=false,scroll=0,mode='goal',fi=floorIndex,backSide=false,flipId=null,after=null,origin=null,ask=null,notice=''
const title=book?.title||{goal:words.goal,report:words.report},swatch=['#f6bd73','#89d5ff','#b39bfb','#8ddcb2']
function boss(i){return G.findBoss(G.state.floors[i].boss)?.id}
const num=x=>Number.isInteger(x)&&x<10000?String(x):amount(x)
function goal(r,i){
 const s=G.state,a=r.args,reg=s.region,star=G.heatMaxOf(reg)+1,k=r.key
 let name,art,lines=[],badge='',action=null,ink=swatch[0],id=k+'-'+i+'-'+(r.icon.mob||'')
 const main=k.startsWith('goal_main')
 const floor=!!(r.icon.mob||r.icon.boss)
 if(r.max!=null)badge=num(r.v)+' / '+num(r.max)
 if(main){
  name=area(reg);art='map:'+reg;badge=words.raidArea+(G.heatOf(reg)+1)+'★'
  lines=[k==='goal_main_heat'?words.raise+a.n+words.fightTeam:k==='goal_main_stops'?words.defeatMore+a.n+words.waves:k==='goal_main_cd'?words.raidCooldown+Math.ceil(a.cd)+words.seconds:words.readyTeam,words.regionMax+star+'★',words.regionDefeats+G.stopsIn(reg)+words.wave]
 }else if(k==='goal_camp'||k==='goal_ladder'){
  name=a.camp?L.camp[a.camp]:L.ladder[a.ladder];art=a.camp?'camp:'+a.camp:'loot:item:chest'
  badge=words.highest+star+' / '+(r.max+1)+'★'
  lines=[area(reg)+' · '+(a.camp?words.campName:words.starPrize),words.reach+(r.max+1)+'★ '+(a.camp?words.open:words.obtain)+name,words.needStars+(r.max-r.v)+words.stars]
 }else if(k==='goal_depth'||k==='dig_chain'){
  name=words.dig+a.n;art='slot_cap';ink=swatch[3]
  lines=a.rune?[words.learnFirst+L.rune[a.rune],words.totalNeed+a.k+words.talents,words.sum+amount(a.total)+words.goldUnit]:[words.moreFloors,words.held+amount(s.magic)+words.goldUnit,words.digCost+amount(r.max)+words.goldUnit]
  action=[a.rune?words.study+num(r.max):words.excavate+num(r.max),s.magic>=r.max?()=>spend(r):null]
 }else if(k==='goal_form'){
  name=L.form[a.form.join('_')];art='mob.'+a.form[0];ink=swatch[2]
  lines=['B'+(i+1)+' · '+L.mob[a.form[0]]+words.advance,L.rec[a.rec.replace(':','_')]+'　'+badge,words.evolve]
 }else{
  name=L.boss[boss(i)]||words.boss;art='boss.'+boss(i);ink=swatch[1]
  badge=k==='lm_pt'?a.n+words.points:k==='goal_aw'?badge:words.revive+(+a.rev.toFixed(1))+words.seconds
  lines=['B'+(i+1)+' · '+name,k==='lm_pt'?words.still+a.n+words.pointsFree:k==='goal_aw'?words.awaken+r.max:words.fallen,k==='lm_pt'?words.allocate:'']
 }
 if(main||a.camp)action=[words.region,()=>link('region','area')]
 if(floor)action=['B'+(i+1)+words.reportName,()=>link('report','summary'+i)]
 return {id,name,art,ink,lines,badge,action,floor,ratio:r.max?Math.min(1,r.v/r.max):null}
}
function report(i,j,previous){
 const r=G.floorReport(i),v=previous?r.prev:r.now,b=boss(i),side=previous?words.before:words.current,head='B'+(i+1)+' · '+side
 const o={name:[L.boss[b]||words.guard,words.bounty,words.reaction,words.status][j],art:['boss.'+b,'loot:item:chest','rx_echo','syn_when'][j],ink:swatch[j],badge:words.none,lines:[head,words.awaitVisitors]}
 if(!v?.n){if(j)o.name=['',words.bounty,words.reaction,words.status][j];return o}
 const closed=v.n-v.here,ends=Object.entries(v.ends).filter(([,n])=>n).map(([k,n])=>endNames[k]+' '+n)
 o.badge=[words.retained+pc(v.stay),amount(v.gain),v.rx.length?L.reaction[v.rx[0].id]+' ×'+v.rx[0].n:words.inactive,words.enterExit][j]
 if(j)return {...o,v,r,j,head}
 o.lines=[head+'　'+v.n+words.visitors,words.retained+v.held+' / '+closed+'　'+pc(v.stay),words.staying+v.here+words.people,...ends.reduce((a,k,n)=>{if(n%3===0)a.push(k);else a[a.length-1]+='　'+k;return a},[])]
 const other=previous?r.now:r.prev
 if(j===0&&other?.stay!=null&&v.stay!=null){
  o.lines[2]+='　'+(previous?words.current:words.before)+' '+pc(other.stay)
 }
 return o
}
// 名册和牢房只提供牌面与操作，读牌、手势和归位只有一份实现。
const reader={
 redraw(){if(focusId)render(els[focusId])},
 finish(){after=()=>mount(mode,view.scrollTop);shift(null)},
 get current(){return phase==='详情'?focusId:null}
}
function spec(id){
 if(book)return id===focusId?book.spec(els[id].x,reader,closeCard):{...els[id].x,acts:[]}
 const el=els[id],x=el.x,p=backSide&&id===focusId,o=x.rep?report(x.i,x.j,p):{...x}
 o.acts=[]
 if(x.rep&&G.floorReport(x.i).prev?.n)o.acts.push({name:p?words.now:words.previous,run:flip})
 if(x.rep&&G.goals(x.i,true).length&&!origin)o.acts.push({name:words.floorGoals,run:()=>link('goal',null,x.i)})
 if(origin&&o.floor)o.action=[words.toReport,closeCard]
 if(o.action)o.acts.push({name:o.action[0],run:o.action[1]})
 if(!o.acts.length)o.acts.push({name:origin?words.returnTo+title[origin.mode]:words.collapse,run:closeCard})
 return o
}
function reportBody(g,label,{v,r,j,head,ink}){
 const muted='#c9bed1',cream='#fff2d8'
 const right=(s,y,color=cream,size=19,w=164)=>label(s,292,y,size,color,w,'right')
 const bar=(x,y,w,t,color)=>{
  g.fillStyle=color+'30';g.fillRect(x,y,w,4)
  g.fillStyle=color;g.fillRect(x,y,Math.round(w*t),4)
 }
 label(head,28,216,18,ink)
 right(v.n+words.visitors,216,muted,16)
 if(j===1){
  const coins=n=>Math.round(n).toLocaleString('en-US')
  label(words.bountySum,28,249,17,muted)
  right(coins(v.gain),249,'#ffd285',23,186)
  label(words.stayed,28,280,17,muted)
  right(v.held+words.people,280)
  label(words.perPerson,28,313,17,cream)
  right(v.held?coins(v.gainAvg):'—',313,ink,22)
  const max=Math.max(r.now?.gainAvg||0,r.prev?.gainAvg||0,1)
  if(r.prev?.held&&r.now?.held)bar(28,334,264,v.held?v.gainAvg/max:0,ink)
 }else if(j===2){
  const both=[...(r.now?.rx||[]),...(r.prev?.rx||[])]
  const max=Math.max(1,...both.map(x=>x.n))
  const order=[...new Set(both.map(x=>x.id))]
  const rows=[...v.rx].sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))
  if(!rows.length)label(words.noReaction,28,277,19,muted)
  rows.forEach(({id,n},i)=>{
   const y=248+i*30
   label(L.reaction[id]||id,28,y,18,cream,78)
   bar(109,y-2,100,n/max,ink)
   right(n+words.times,y,ink,18,76)
  })
  right(words.free+v.free+words.times,337,muted,15)
 }else{
  const colors={burn:'#ff9563',fear:'#ca99ff',ice:'#81dfff',poison:'#88df90',laden:'#ffd285',hurt:'#ff9599'}
  const tags=t=>Object.entries(t||{}).filter(([,n])=>n>=.1).sort((a,b)=>b[1]-a[1]).slice(0,5)
  // Match status rows across both periods when the shared set fits.
  const keys=a=>[...tags(a?.out),...tags(a?.in)].map(([id])=>id)
  const union=[...new Set([...keys(r.now),...keys(r.prev)])]
  const visible=union.length<=5?union:[...new Set(keys(v))]
  if(visible.length<=5){
   label(words.average,28,239,15,muted)
   right(words.out,239,muted,16)
   label(words.incoming,180,239,16,muted,72,'right')
   if(!visible.length)label(words.noStatus,28,275,18,muted)
   visible.forEach((id,i)=>{
    const y=260+i*19
    label(L.cond[id]||id,28,y,16,colors[id]||cream,95)
    for(const [k,x] of [['in',180],['out',292]]){
     const n=v[k]?.[id]
     label(n>=.1?n.toFixed(1):'—',x,y,16,n>=.1?cream:'#827992',64,'right')
    }
   })
   return
  }
  for(const [k,x] of [['in',28],['out',172]]){
   label(k==='in'?words.averageIn:words.averageOut,x,239,15,muted,120)
   const order=[...new Set([r.now,r.prev].flatMap(a=>tags(a?.[k]).map(([id])=>id)))]
   const items=tags(v[k]).sort(([a],[b])=>order.indexOf(a)-order.indexOf(b))
   if(!items.length)label(k==='out'&&v.n===v.here?words.settling:'—',x,260,16,muted)
   items.forEach(([id,n],i)=>{
    label(L.cond[id]||id,x,260+19*i,16,colors[id]||cream,76)
    label(n.toFixed(1),x+120,260+19*i,16,cream,42,'right')
   })
  }
 }
}
function render(el){
 const id=el.x.id,o=spec(id),ink=o.locked?'#9991aa':o.ink
 const c={kind:'reference',ink,glow:ink,name:o.name,badge:o.badge,slotsView:[],cover:assets.scenes.tiles[o.art]?{scene:o.art,locked:o.locked}:{portrait:o.portrait||icons[o.art]||icons.goals}}
 painter(el.mini)(c,'reference',false,{})
 if(o.ratio!=null){const q=el.mini.getContext("2d");q.fillStyle="#0d0b19";q.fillRect(10,177,124,6);q.fillStyle=ink;q.fillRect(10,177,124*o.ratio,5)}
 painter(el.big)(c,'folio',false,{})
 const g=el.big.getContext('2d')
 function label(s,l,t,size,color,max=266,align='left'){
  g.font=size+'px pixel,sans-serif';g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(s,l,t,max)
 }
 label(o.detailBadge??o.badge,32,73,18,ink,139)
 if(book)book.body(el,o,phase==='详情'&&id===focusId,reader)
 else if(o.j)reportBody(g,label,o)
 else{
 let lines=[]
 for(const text of o.lines.filter(Boolean)){
  let line=''
  for(const word of text.split(/(?<=、)/)){if(line.length+word.length>15&&line){lines.push(line);line=''}line+=word}
  lines.push(line)
 }
 const step=Math.min(32,137/lines.length)
 lines.forEach((s,i)=>label(s,27,217+i*step,Math.min(20,step-3),i?'#f5e6ce':ink))
 }
 const rule=g.createLinearGradient(20,0,300,0)
 rule.addColorStop(0,ink+'00');rule.addColorStop(.5,ink);rule.addColorStop(1,ink+'00')
 g.fillStyle=rule;g.fillRect(20,352,280,1)
 el.acts=o.acts
 el.buy.classList.toggle('split',o.acts.length===2)
 el.second.hidden=o.acts.length!==2
 o.acts.forEach(({name,run},i)=>{
 const b=i?el.second:el.buy;b.textContent=name;b.disabled=!run||phase!=='详情'||id!==focusId
 label(name,o.acts.length===1?160:i?232:88,385,22,run?'#ffcf81':'#afa3b5',o.acts.length===1?270:130,'center')
 })
 el.face.setAttribute('aria-label',o.name+' '+o.badge)
 draw(el)
}
function draw(el){
 const f=clamp(el.p?.f||0,0,1),a=el.canvas
 CardKit.present.folio(a,el.mini,el.big,f,clamp((f-.45)*10,0,1),f<.55)
 book?.pose?.(el,f)
 if(el.copy)CardKit.present.layout.caption(el.copy,f)
 el.buy.hidden=f<.99;el.second.hidden=f<.99||!el.buy.classList.contains("split")
}
function goalRows(){
 const s=G.state,g=G.goals(fi,false).map(r=>goal(r,fi))
 const rows=[[words.zoneGoals,g.filter(x=>!x.floor),words.coins+amount(s.magic)]]
 for(const i of [fi,...s.floors.map((_,i)=>i).filter(i=>i!==fi)]){
  rows.push(['B'+(i+1)+' · '+(L.boss[boss(i)]||words.vacant),i===fi?g.filter(x=>x.floor):G.goals(i,true).map(r=>goal(r,i))])
 }
 return rows.filter(([,items])=>items.length)
}
// 计时、金币变化只更新内容，不替换玩家手指下的节点。
function refreshGoals(){
 const rows=goalRows()
 if(rows.length!==levelsNow.length||rows.some(([,items],i)=>
    items.length!==levelsNow[i].length||items.some((x,j)=>x.id!==levelsNow[i][j].id))){
  return mount(mode,view.scrollTop)
 }
 const titles=tree.querySelectorAll('.line small')
 rows.forEach(([,items,tip],i)=>{
  if(tip)titles[i].textContent=tip
  for(const x of items){const el=els[x.id];el.x=x;render(el)}
 })
}
function mount(which,top=0){
 mode=which;phase='浏览';inTown=false;focusId=null;shade.inert=true;backSide=false
 section.innerHTML=('<nav>'+'<button id=exit>'+words.town+'</button>')+Object.keys(title).map(k=>'<button data-mode="'+k+'" class="'+(mode===k?'sel':'')+'">'+title[k]+'</button>').join('')+'<span>'+area(G.state.region)+'</span></nav><div id=view><div id=tree></div></div>'
 view=root.querySelector('#view');tree=root.querySelector('#tree');els={};levelsNow=[]
 const s=G.state
 function group(name,items,tip=''){
  if(!items.length)return
  tree.insertAdjacentHTML('beforeend','<div class=line>'+name+'<small>'+tip+'</small></div>')
  const row=document.createElement('div');row.className='group';tree.append(row)
  levelsNow.push(items)
  for(const x of items){
   const id=x.id,a=document.createElement('div');a.className='anchor';row.append(a)
   a.innerHTML='<div class=paper data-id="'+id+'"><button class=face><canvas></canvas></button><button class=cost hidden></button><button class="cost second" hidden></button></div>'
   const [node,face,canvas,buy,second]=a.querySelectorAll('*')
   els[id]={x,home:a,node,face,canvas,buy,second,mini:document.createElement('canvas'),big:document.createElement('canvas'),body:CardKit.body({})}
   render(els[id])
  }
  if(items[0].rep&&items.length===1)row.insertAdjacentHTML('beforeend',('<span class=blank>'+words.awaitEntry+'</span>'))
 }
 if(book)book.mount(which,tree,group,section.querySelector('nav'))
 else if(which==='goal'){
  for(const args of goalRows())group(...args)
  if(!levelsNow.length)tree.innerHTML=('<p class=hint>'+words.complete+'</p>')
 }else if(which==='report'){
  tree.className='reports'
  for(const [i,f] of s.floors.entries()){
   const r=G.floorReport(i),a=r.now
   group('B'+(i+1)+' · '+(L.boss[boss(i)]||words.vacant),((a?.n||r.prev?.n)?[0,1,2,3]:[0]).map(j=>({id:['summary','gold','rx','tag'][j]+i,rep:true,i,j})),a?.n?words.recent+a.n+words.people+(r.prev?.n?words.reversible:''):r.prev?.n?words.emptyFlip:'')
  }
  tree.insertAdjacentHTML('beforeend',('<div class=hint>'+words.reportNote+'</div>'))
 }else{
  const r=s.region,m=G.heatMaxOf(r),h=G.heatOf(r)
  group(words.regionNow,[{name:area(r),id:'area',art:'map:'+r,ink:swatch[0],badge:(h+1)+'★',lines:[words.upTo+(m+1)+'★',words.raidRequirement+(DATA.balance.raid_gate+1)+'★',[...new Set(G.regionInfo(r).kinds)].map(k=>kinds[k]).join('、')],action:h<m?[words.raiseTo+(h+2)+'★',()=>{if(commitAction(()=>G.setHeat(h+1))){closeCard()}}]:null}])
 }
 if(notice){tree.insertAdjacentHTML('beforeend','<p class=hint>'+notice+'</p>');notice=''}
 view.scrollTop=top
}
function spend(r){
 if(commitAction(()=>r.need?G.buyRune(r.need):G.dig())){notice=r.need?words.learned:words.dug+r.args.n;after=()=>mount(mode,view.scrollTop);shift(null)}
}
function jumpTo(which,id,top){
 mount(which,top)
 if(els[id]){if(top==null)els[id].home.scrollIntoView({block:'nearest'});shift(id)}
}
function link(which,id,i){
 origin={mode,id:focusId,y:view.scrollTop,fi,side:backSide}
 after=()=>{if(i!=null)fi=i;jumpTo(which,id||G.goals(fi,true).map(r=>goal(r,fi))[0]?.id)}
 shift(null)
}
let pending=null
// 明确按返回才重新提起来源。点空白只回原列表，避免一张收起又弹出另一张。
function dismissToList(){
 if(phase==='翻面'){pending=dismissToList;return}
 if(origin){
  const a=origin
  after=()=>{origin=null;fi=a.fi;mount(a.mode,a.y)}
 }
 shift(null)
}
function closeCard(){
 if(phase==='翻面'){pending=closeCard;return}
 if(origin){
  const a=origin
  after=()=>{origin=null;fi=a.fi;jumpTo(a.mode,a.id,a.y);if(a.side&&els[a.id]){backSide=true;render(els[a.id])}}
 }
 shift(null)
}
function stopFlip(){
 flipId?.();flipId=null;backSide=false
}
function flip(){
 const el=els[focusId]
 phase='翻面';el.buy.disabled=el.second.disabled=true
 flipId=CardKit.present.flip(el,spec(focusId).ink,backSide,side=>{
  backSide=side;render(el)
 },()=>{
  phase='详情';render(el);flipId=null
  const next=pending;pending=null;next?.()
 })
}
const moving=CardKit.present.reader({
 main,section,shade,lookup:key=>els[key],selected:()=>focusId,draw,
 lock(el){el.buy.disabled=el.second.disabled=true},
 arrive(el){if(phase==='翻面')return false;phase='详情';render(el)},
 returned:render,
 settled(){phase='浏览';const done=after;after=null;done?.()}
})
function shift(id){
 const old=focusId;const keep=id&&backSide;stopFlip();shade.querySelector("button").textContent=words.back+title[origin?.mode||mode]
 if(old===id)return
 book?.reset(els[old])
 focusId=id;phase=id?'提牌':'归位'
 if(id){backSide=!!(keep&&els[id].x.rep);render(els[id])}
 moving.shift(old,id)
}
function cycle(dir){
 if(phase==='翻面'){if(pending!==closeCard&&pending!==dismissToList)pending=()=>cycle(dir);return}
 if(!focusId)return
 const r=view.getBoundingClientRect(),list=levelsNow.find(row=>row.some(x=>x.id===focusId)).filter(x=>{const q=els[x.id].home.getBoundingClientRect();return q.right>r.left&&q.left<r.right&&q.bottom>r.top&&q.top<r.bottom})
 const i=list.findIndex(x=>x.id===focusId)
 if(i>=0&&list[i+dir])shift(list[i+dir].id)
}
bindCourtSwipe(main,()=>focusId,cycle)
main.onclick=e=>{
 if(after)return
 const b=e.target.closest('button'),id=e.target.closest('.paper')?.dataset.id
 if(book&&(e.target.closest('select,label,[data-shortcut]')||b&&e.composedPath().some(n=>n.classList?.contains('copy'))))return
 if(b?.classList.contains('cost')){
  if(phase==='详情'&&focusId===id&&e.detail<2)els[id].acts[b.classList.contains('second')?1:0]?.run?.()
  return
 }
 if(focusId)return closeCard()
 if(moving.size)return
 if(id)return shift(id)
 if(b?.dataset.mode){if(!inTown)memory[mode]=view.scrollTop;mount(b.dataset.mode,memory[b.dataset.mode]||0)}
 else if(b?.id==='exit')townView()
}
const keydown=e=>{if(inTown||after)return;if(e.key==='Escape'){if(focusId)closeCard();else if(!moving.size)townView()}else if(e.key==='ArrowLeft')cycle(-1);else if(e.key==='ArrowRight')cycle(1)}
const resize=()=>{if(!inTown&&view&&focusId){moving.resize()}}

mount(entry,memory[entry]||0)
 if(options?.focus&&els[options.focus])shift(options.focus)
 let lastRefresh=performance.now()
 return {keydown,resize,remount:()=>mount(mode,view.scrollTop),redraw:()=>Object.values(els).forEach(render),dismiss:dismissToList,get state(){return [phase==='详情'&&book?.armed?.()?'待确认':phase,focusId]},consume(events,now){
 if(!focusId&&!moving.size&&!origin&&!after&&!section.matches(':active')&&now-lastRefresh>1800){
  lastRefresh=now
  if(book){if(book.changed?.(mode))mount(mode,view.scrollTop)}
  else if(mode==='report'){
   const changed=G.state.floors.some((_,i)=>{const r=G.floorReport(i);return !!(r.now?.n||r.prev?.n)!==!!els['gold'+i]})
   if(changed)mount(mode,view.scrollTop)
   else Object.values(els).forEach(render)
  }else if(mode==='goal')refreshGoals()
 }
 },dispose(){book?.reset();inTown=true;moving.dispose();stopFlip();if(!origin)memory[mode]=view.scrollTop; }}
}
