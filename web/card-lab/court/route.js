function courtRoute({commitAction,root,main,section,shade,icons,names,kinds,tiers,G,townView,entry,memory}){
const words=txt.labels.courtText
const regions=DATA.regions,fmt=n=>Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n)
shade.id='shade';shade.innerHTML=('<button id=close>'+words.toRoute+'</button>');main.append(shade)
let phase='浏览',focusId=null,levelsNow,view,tree,els={},inTown=false,ask=null,pending=false,result='',scroll=0
const reduce={get matches(){return reduced}},area=id=>names['map:'+id],live=()=>G.state.raid||G.state.contract?.active
function spec(id){
 const s=G.state,r=s.region,here=area(r),reg=regions.find(x=>x.id===r),n=G.heatOf(r),m=G.heatMaxOf(r),ts=DATA.balance.time_scale||1,tier=s.tier||0,info=G.huntInfo(r)
 const [type,key]=id.split(':'),o={badge:here,lines:[],acts:[],ink:'#dbae6d'}
 const act=(name,run,enabled=true)=>o.acts.push({name,run:enabled?run:null})
 const visit=(name,run,ok=true)=>act(live()?words.fighting:name,run,ok&&!live())
 const kindsOf=id=>[...new Set(G.regionInfo(id).kinds)].map(k=>kinds[k]).join('、')
 if(type==='map'){
  const x=regions.find(x=>x.id===key),open=s.open.includes(key),current=r===key
  o.locked=!open;o.ink=current?'#ffce72':open?'#93cdee':'#94869d'
  o.badge=current?words.baseAt+(n+1)+'★':open?G.heatOf(key)+1+'★':words.locked
  o.lines=open?[tiers[tier]+'　'+(x.camps?.length?x.camps.length+words.camps:words.fixedRoute),kindsOf(key),current?words.currentBase: words.leaveVisitors]:[words.raidFirst+area(x.unlock)+'」',words.unlockNext]
  if(!open)act(words.notOpen)
  else if(current)act(words.showRaid,()=>jump('raid'))
  else visit(words.travel+area(key),()=>commit(()=>G.setRegion(key),true))
 }else if(type==='camp'){
  const c=reg.camps.find(c=>c.id===key),on=(G.campOf(r)||reg.camps[0].id)===key,open=G.campOpen(r,key)
  o.locked=!open;o.badge=on?words.campHere:open?words.campReady:(c.open+1)+words.campUnlock
  o.lines=[here+' · '+[...new Set(c.kinds?.length?c.kinds:reg.kinds)].map(k=>kinds[k]).join('、'),(c.pool?.length?c.pool:reg.pool).map(([k,i])=>names['loot:'+k+':'+i]).filter(Boolean).join('、')]
  visit(on?words.campHere:open?words.camp:(c.open+1)+words.campUnlock,()=>commit(()=>G.setCamp(key),true),!on&&open)
 }else if(type==='loot'){
  const k=id.slice(5),on=info.key===k;o.badge=on?words.tracking:here
  o.lines=[here+words.drop,on?info.sources.map(i=>kinds[i]).join('、'):words.oneDrop,on?words.progress+info.count:'']
  act(on?words.cancelTrack:words.track,()=>commit(()=>G.setHunt(r,on?'':k)))
 }else if(type==='heat'){
  o.badge=(n+1)+'★';o.lines=[here+' · '+tiers[tier],words.currentAt+(n+1)+words.unlocked+(m+1)+'★',words.localStars]
  for(const i of [-1,1])visit(i<0?'− 1 ★':'+ 1 ★',()=>commit(()=>G.setHeat(n+i)),n+i>=0&&n+i<=m)
 }else if(type==='forecast'){
  o.lines=id!==focusId?[]:[words.estimate,...[n-1,n,n+1].filter(i=>i>=0&&i<=m).map(i=>{const a=host.forecast(r,i);return (i+1)+'★　'+a.rate+'%　'+fmt(a.magicPerMin*ts)+(a.bossDown?words.bossDown:'')})]
  act(words.adjust,()=>jump('heat'))
 }else if(type==='tier'){
  const i=+key,on=tier===i,open=i<=(s.tierMax||0)
  o.badge=on?words.current:open?words.canChange:words.locked;o.locked=!open
  o.lines=ask===id?[words.changeTo+tiers[i]+'」？',words.tierProgress]:[words.difficulty+tiers[tier],open?words.saveProgress:words.clearCitadel]
  if(ask===id){act(words.cancel,()=>{ask=null;refresh()});visit(words.confirm,()=>commit(()=>G.setTier(i),true))}
  else visit(on?words.currentTier:open?words.switchTier:words.notOpen,()=>{ask=id;refresh()},open&&!on)
 }else if(type==='raid'){
  const cd=Math.ceil(s.raidCd[r]||0),ok=G.raidReady()
  o.badge=s.raid?words.raiding:cd?words.cooling:ok?words.raidReady:words.prepare;o.ink='#f3936a'
  o.lines=[here+' · '+tiers[tier],words.highest+(m+1)+words.requireStars+(DATA.balance.raid_gate+1)+'★',words.defeats+G.stopsIn(r)+(G.raidNeed(r)?' / '+G.raidNeed(r):''),s.raid?words.resolving:result|| (cd?words.cooldown+cd+words.seconds:'')]
  act(s.raid?words.raiding:cd?words.cooldown+cd+words.seconds:ok?words.raid:s.presetWait?words.preset:s.contract?.active?words.contract:words.unmet,startRaid,ok)
 }else if(type==='eff'){
  const a=G.metrics();o.lines=[words.goldRate+fmt(a.magicPerMin*ts),words.chestRate+(a.packsPerMin*ts).toFixed(2),words.repel+a.stopRate+'%'];act(words.adjust,()=>jump('heat'))
 }else{
  o.lines=[...new Set(G.regionInfo(r).kinds)].map(k=>kinds[k]+'　'+(s.goals[r]?.[k]||0)+' / '+(DATA.balance.goal_tiers[G.goalTier(r,k)]??words.reached));act(words.collapse,()=>shift(null))
 }
 return o
}
function render(el){
 const id=el.x.id,o=spec(id),ink=o.locked?'#9991aa':o.ink
 const c={kind:'reference',ink,glow:ink,name:names[id],badge:o.badge,slotsView:[],cover:assets.scenes.tiles[id]?{scene:id,locked:o.locked}:{portrait:icons[id]}}
 painter(el.mini)(c,'reference',false,{})
 painter(el.big)(c,'folio',false,{})
 const g=el.big.getContext('2d')
 function label(s,l,t,size,color,max=266,align='left'){
  g.font=size+'px pixel,sans-serif';g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(s,l,t,max)
 }
 label(o.badge,32,73,18,ink,139)
 let lines=[]
 for(const text of o.lines.filter(Boolean)){
  let line=''
  for(const word of text.split(/(?<=、)/)){if(line.length+word.length>15&&line){lines.push(line);line=''}line+=word}
  lines.push(line)
 }
 const step=Math.min(32,137/lines.length)
 lines.forEach((s,i)=>label(s,27,217+i*step,Math.min(20,step-3),i?'#f5e6ce':ink))
 const rule=g.createLinearGradient(20,0,300,0)
 rule.addColorStop(0,ink+'00');rule.addColorStop(.5,ink);rule.addColorStop(1,ink+'00')
 g.fillStyle=rule;g.fillRect(20,352,280,1)
 el.buy.classList.toggle('split',o.acts.length===2)
 el.second.hidden=o.acts.length!==2
 o.acts.forEach(({name,run},i)=>{
 const b=i?el.second:el.buy;b.textContent=name;b.disabled=!run||phase!=='详情'||id!==focusId
 label(name,o.acts.length===1?160:i?232:88,385,22,run?'#ffcf81':'#afa3b5',o.acts.length===1?270:130,'center')
 })
 el.face.setAttribute('aria-label',names[id]+' '+o.badge)
 el.home.classList.toggle('activeCamp',id.startsWith('camp:')&&o.badge===words.campHere)
 el.home.classList.toggle('here',id==='map:'+G.state.region)
 draw(el)
}
function draw(el){
 const f=clamp(el.p?.f||0,0,1),a=el.canvas
 CardKit.present.folio(a,el.mini,el.big,f)
 el.buy.hidden=f<.99;el.second.hidden=f<.99||!el.buy.classList.contains("split")
}
function refresh(){
 if(inTown)return
 root.querySelector('#here').textContent=area(G.state.region)+' '+(G.heatOf(G.state.region)+1)+'★'
 Object.values(els).forEach(render)
}
let handoff=false
function branchLines(){
 const row=tree.querySelector('.branch')
 if(!row)return
 const route=row.parentNode,svg=route.querySelector('svg'),r=route.getBoundingClientRect()
 const center=n=>{const b=n.getBoundingClientRect();return {x:b.left+b.width/2-r.left,t:b.top-r.top,b:b.bottom-r.top}}
 const base=center(els["map:"+tree.dataset.region].home),kids=[...row.children].map(center)
 const turn=center(route.children[2]),end=center(route.children[3]),mid=(turn.b+end.t)/2
 let d='<path d="M'+turn.x+' '+turn.b+' V'+end.t+'" stroke="#95653f" stroke-dasharray="4 4"/><path fill="#c79154" d="M'+turn.x+' '+mid+'l-5 -6h10Z"/>'
 for(const c of kids){
  const y=base.b+(c.t-base.b)*.5
  d+='<path fill="none" stroke="#d8a45f" stroke-width="1.4" d="M'+base.x+' '+base.b+'V'+(y-5)+' Q'+base.x+' '+y+' '+(base.x+Math.sign(c.x-base.x)*Math.min(5,Math.abs(c.x-base.x)/2))+' '+y+' H'+(c.x-Math.sign(c.x-base.x)*Math.min(5,Math.abs(c.x-base.x)/2))+' Q'+c.x+' '+y+' '+c.x+' '+(y+5)+' V'+c.t+'"/>'
 }
 svg.innerHTML=d
}
function linkCamps(r){
 const row=tree.querySelector('.branch');if(!row)return
 const route=tree.querySelector('.route')
 route.classList.add('hasCamps');route.append(row)
 row.classList.add(r)
 route.insertAdjacentHTML('beforeend','<svg width="100%" height="100%" aria-hidden="true"></svg>')
 branchLines()
}
function animateCamps(out){
 const row=tree.querySelector('.branch')
 if(!row)return []
 const a=tree.querySelector('.here').getBoundingClientRect()
 return [...row.children].map((n,i)=>{
  const b=n.getBoundingClientRect(),dx=a.x+a.width/2-b.x-b.width/2,dy=a.bottom-b.y-b.height/2-19
  return CardKit.present.cue(n,"camp",{out,index:i,x:dx,y:dy})
 })
}
async function regroup(){
 const old=tree.dataset.region,changed=old!==G.state.region
 handoff=true;section.inert=true
 const wait=async anims=>{await Promise.all(anims.map(a=>a.finished.catch(()=>{})));anims.forEach(a=>a.cancel())}
 if(changed&&!reduce.matches&&tree.querySelector('.branch')){
  phase='收营';await wait(animateCamps(true));if(inTown)return
 }
 const rects=Object.fromEntries(Object.entries(els).map(([id,e])=>[id,e.home.getBoundingClientRect()]))
 const top=view.scrollTop
 mount(top)
 if(changed&&!reduce.matches){
  phase='展营'
  const anims=animateCamps(false)
  for(const [id,e] of Object.entries(els)){
   if(!rects[id]||id.startsWith('camp:'))continue
   const dy=rects[id].top-e.home.getBoundingClientRect().top
   if(Math.abs(dy)>1)anims.push(CardKit.present.cue(e.home,"regroup",{dy}))
  }
  const lines=tree.querySelector('.route svg')
  if(lines)anims.push(CardKit.present.cue(lines,"lines"))
  if(anims.length)await wait(anims);if(inTown)return
 }
 phase='浏览';section.inert=false;handoff=false
}

function mount(top=0){
 inTown=false;phase='浏览';focusId=ask=null;shade.inert=true;pending=false
 section.innerHTML=('<nav>'+'<button id=exit>'+words.town+'</button>'+'<b>'+words.route+'</b>'+'<span id=here>'+'</span>'+'</nav>'+'<div id=view>'+'<div id=tree>'+'</div>'+'</div>')
 view=root.querySelector('#view');tree=root.querySelector('#tree');els={};levelsNow=[]
 const r=G.state.region,reg=regions.find(x=>x.id===r)
 function group(title,ids,css=''){
  if(!ids.length)return
  if(title)tree.insertAdjacentHTML('beforeend','<div class=sectionTitle>'+title+'</div>')
  const row=document.createElement('div');row.className='group '+css;tree.append(row)
  levelsNow.push(ids.map(id=>({id})))
  for(const id of ids){
   const a=document.createElement('div');a.className='anchor';row.append(a)
   a.innerHTML='<div class=paper data-id="'+id+'"><button class=face><canvas></canvas></button><button class=cost hidden></button><button class="cost second" hidden></button></div>'
   const [node,face,canvas,buy,second]=a.querySelectorAll('*')
   els[id]={x:{id},home:a,node,face,canvas,buy,second,mini:document.createElement('canvas'),big:document.createElement('canvas'),body:CardKit.body({})}
  }
 }
 group('',[...regions.map(x=>'map:'+x.id),'raid'],'route')
 group('',(reg.camps||[]).map(c=>'camp:'+c.id),'branch')
 tree.dataset.region=r;linkCamps(r)
 group(words.base,['heat','forecast','eff','goals'])
 group(words.drops,G.huntInfo(r).options.map(k=>'loot:'+k))
 group(words.tiers,tiers.map((_,i)=>'tier:'+i),'trio')
 refresh();view.scrollTop=top
}
function jump(id){if(els[id]){els[id].home.scrollIntoView({block:'nearest'});shift(id)}}
function commit(run,again=false){
 ask=null
 if(commitAction(run)&&again){pending=true;result='';shift(null)}
 else refresh()
}
function startRaid(){
 if(!G.raidReady()||!commitAction(()=>host.raid()))return
 result='';refresh()
}
const moving=CardKit.present.reader({
 main,section,shade,lookup:key=>els[key],selected:()=>focusId,draw,
 lock(el){el.buy.disabled=el.second.disabled=true},
 arrive(el){phase='详情';render(el)},
 settled(){phase='浏览';if(pending)regroup()}
})
function shift(id){
 const old=focusId;ask=null
 if(old===id)return
 focusId=id;phase=id?'提牌':'归位'
 moving.shift(old,id)
}
function remember(){scroll=view.scrollTop}
function buy(id,b){
 if(phase!=='详情'||focusId!==id||b.disabled)return
 const a=spec(id).acts[+b.classList.contains('second')]
 if(a?.run&&a.name===b.textContent)a.run()
}
function cycle(dir){
 if(!focusId)return
 const r=view.getBoundingClientRect(),list=(levelsNow.find(group=>group.some(x=>x.id===focusId))||[]).filter(x=>{const q=els[x.id].home.getBoundingClientRect();return q.bottom>r.top&&q.top<r.bottom})
 const i=list.findIndex(x=>x.id===focusId)
 if(i>=0&&list[i+dir])shift(list[i+dir].id)
}
bindCourtSwipe(main,()=>focusId,cycle)
main.onclick=e=>{
 if(pending||handoff)return
 const b=e.target.closest('button'),id=e.target.closest('.paper')?.dataset.id
 if(b?.classList.contains('cost')){if(e.detail<2||id==='heat')buy(id,b);return}
 if(b?.id==='close')return shift(null)
 if(focusId)return shift(null)
 if(id)return shift(id)
 if(moving.size)return
 if(b?.id==='exit')return townView()

}
const keydown=e=>{if(inTown||pending||handoff)return;if(e.key==='Escape'){if(focusId)shift(null);else if(!moving.size)townView()}else if(e.key==='ArrowLeft')cycle(-1);else if(e.key==='ArrowRight')cycle(1)}
const resize=()=>{if(!inTown&&tree)branchLines();if(!inTown&&view&&focusId){moving.resize()}}

mount(memory.y||0)
 if(els[entry])jump(entry)
 let previous=!!G.state.raid
 let lastRefresh=performance.now()
 return {keydown,resize,get state(){return [phase,focusId]},consume(events,now){
 const active=!!G.state.raid
 if(previous&&!active)result=events.some(e=>e.type==='raid_win')?words.victory:words.loss
 if(previous!==active||events.some(e=>e.type==='raid_win')||(!moving.size&&!handoff&&now-lastRefresh>1000)){
   previous=active;lastRefresh=now;refresh()
 }
 },dispose(){inTown=true;moving.dispose();memory.y=view.scrollTop; }}
}
