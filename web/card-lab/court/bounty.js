function courtBounty({commitAction,root,main,section,shade,icons,names,kinds,tiers,G,townView,entry,memory}){
const words=txt.labels.courtText
const regions=DATA.regions,fmt=n=>Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n)
shade.id='shade';shade.innerHTML=('<button id=close>'+words.toHunt+'</button>');main.append(shade)
let phase='浏览',focusId=null,levelsNow,view,tree,els={},inTown=false,ask=null,scroll=0,report='',won={},round=0,planned=0,stopping=false
const reduce={get matches(){return reduced}},targets=['knight','priest','mage'],rewards=['tower_shield','censer','prism'].map(k=>'loot:item:'+k),crew=['hunter','novice']
const lead=()=>G.state.contract?.crew[0].kind
const keyFor=k=>rewards[targets.indexOf(k)]
const stateName=c=>!c.active?(c.attempted?words.escaped:words.paused):c.running?words.challenging:words.queued
const key=()=>{const c=G.state.contract;return [focusId,c?.crew[0].id,c?.running,c?.active,c?.left,ask].join('/')}
const labelOf=id=>kinds[id]||names[id]
function spec(id){
 const s=G.state,c=s.contract,a=lead(),x=targets.indexOf(id),i=rewards.indexOf(id),where=names['map:'+s.region]+' · '+(G.heatOf(s.region)+1)+'★'
 const o={ink:['#89b8ee','#f1c87e','#ba9bff'][x]||'#c6a0fa',acts:[],lines:[],badge:words.chief}
 const act=(name,run,ok=true)=>o.acts.push({name,run:ok?run:null})
 if(i>=0){
  const source=targets[i],qty=won[id]||0
  o.badge=qty?words.earned+qty:words.bountyGear
  o.lines=[words.from+kinds[source]+words.exclusive,[words.cover,words.heal,words.cast][i],[words.wound,words.poison,words.frost][i],words.stocked+qty+words.lockedItem]
  act(words.view+kinds[source],()=>shift(source))
 }else if(x<0){
  const v=c?.crew.find(v=>v.kind===id)
  o.badge=words.companion;o.ink='#99b7c7'
  o.lines=v?[kinds[a]+words.follower,words.hp+fmt(v.hp)+words.atk+fmt(v.atk),words.depends]:[words.ended]
  act(words.collapse,()=>shift(null))
 }else if(c&&a===id){
  o.ink='#ffbd6a';o.badge=stateName(c)
  o.lines=[where,words.companions,words.reward+names[keyFor(id)]+words.withChest]
  if(c.active){
   o.lines.push(words.round+round+' / '+planned+words.remaining+s.maps)
   if(!c.running)act(c.attempted?words.pause:words.refund,()=>command('cancel'))
   else if(c.left>1)act(words.stop,()=>command('stop'))
   else act(stopping?words.stop:words.challenging)
  }else if(ask){
   o.lines=[words.abandonAsk,c.attempted?words.abandonWarn:words.repay]
   act(words.cancel,()=>{ask=null;refresh()});act(c.attempted?words.abandonYes:words.abandonCost,()=>command('abandon'))
  }else{
   const same=c.region===s.region&&c.tier===(s.tier||0)&&c.heat===G.heatOf(s.region)
   o.lines.push(same?(c.attempted?words.freeRetry:words.refunded):words.restore)
   act(c.attempted?words.retry:words.challenge,()=>command('retry'),same&&(c.attempted||s.maps>0))
   act(words.abandon,()=>{ask=id;refresh()})
  }
 }else{
  o.lines=[where,words.companions,words.reward+names[keyFor(id)]+words.withChest,words.selectRounds]
  if(!c&&lineup){o.lines=[report,words.afterReturn];act(words.collapse,()=>shift(null))}
  else if(c)act(words.view+kinds[a]+words.hunt,()=>shift(a))
  else if(!G.captureOpen())act(words.capture)
  else if(!s.mapOpen)act(words.recruit)
  else if(!s.maps)act(words.noToken)
  else for(const n of [1,3,5])act(n+words.rounds,()=>command(id,n),s.maps>=n&&!s.raid&&!s.presetWait)
 }
 return o
}
function render(el){
 const id=el.x.id,o=spec(id),ink=o.locked?'#9991aa':o.ink
 const c={kind:'reference',ink,glow:ink,name:labelOf(id),badge:o.badge,slotsView:[],cover:assets.scenes.tiles[id]?{scene:id,locked:o.locked}:{portrait:icons[id]}}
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
 const n=o.acts.length
 el.buttons.forEach((b,i)=>{
  const a=o.acts[i];b.disabled=!a?.run||phase!=='详情'||id!==focusId
  CardKit.present.layout.choices(b,i,n);b.textContent=a?.name||''
  if(a)label(a.name,10+300*(i+.5)/n,385,22,a.run?'#ffcf81':'#afa3b5',285/n,'center')
  if(i&&a){g.fillStyle='#806149';g.fillRect(10+300*i/n,374,1,22)}
 })
 el.face.setAttribute('aria-label',labelOf(id)+' '+o.badge)
 el.home.classList.toggle('active',lineup===id)
 el.home.classList.toggle('dim',targets.includes(id)&&!!lead()&&id!==lead())
 draw(el)
}
function draw(el){
 const f=clamp(el.p?.f||0,0,1),a=el.canvas
 CardKit.present.folio(a,el.mini,el.big,f,clamp((f-.45)/.10,0,1))
 el.buttons.forEach(b=>b.hidden=f<.99||!b.textContent)
}
let lineup=null,mode='待选',finishTimer=0,linger=false,lastState=''
const board=CardKit.present.layout.bounty(()=>({tree,els,targets,crew,keyFor,lineup,leaving:mode==='撤队'}),
  ()=>{mode=lineup?'在队':'待选'})
function arrange(){
 const c=G.state.contract,next=lead()||null
 if(!c&&lineup&&(focusId||moving.size||linger)){mode='待归位';return}
 if(lineup!==next||!els.knight.pose){
  lineup=next;mode=next?'组队':'撤队'
  const side=targets.filter(x=>x!==lineup)
  levelsNow=(lineup?[[crew[0],lineup,crew[1]],side,[keyFor(side[0]),keyFor(lineup),keyFor(side[1])]]:[targets,rewards]).map(list=>list.map(id=>({id})))
  for(const k of targets){
   els[keyFor(k)].home.classList.toggle('inactivePrize',!!lineup&&lineup!==k)
   els[keyFor(k)].home.classList.toggle('centerPrize',lineup===k)
  }
  board.redraw(true)
 }
 const state=c?stateName(c)+round:''
 if(state!==lastState&&c?.running){
  CardKit.present.cue(els[next].face,"entry")
 }
 lastState=state
 const steps=tree.querySelector('.steps')
 steps.innerHTML=c?Array.from({length:planned},(_,i)=>'<i class="'+(i+1<round?'past':i+1===round?(!c.active&&c.attempted?'lost':'now'):'')+'"></i>').join(''):''
}

function refresh(){
 if(inTown)return
 const s=G.state,c=s.contract,team=tree.querySelector('.team')
 root.querySelector('#here').textContent=words.tokens+s.maps
 arrange()
 tree.querySelector('.stamp').textContent=c?kinds[lead()]+' · '+stateName(c)+(c.active?'　'+round+' / '+planned+words.rounds:''):report||words.victoryPrize
 tree.querySelector('.desc').textContent=c?(!c.active?(c.attempted?words.retryFree:words.keep):!c.running?words.waitVisitors:stopping?words.final:words.jail+(s.jail?.length||0)+' / '+G.jailCap()+words.left+c.left+words.including):words.cost
 Object.values(els).forEach(render)
}
function mount(){
 inTown=false;phase='浏览';focusId=ask=null;shade.inert=true
 section.innerHTML=('<nav>'+'<button id=exit>'+words.town+'</button>'+'<b>'+words.hunt+'</b>'+'<span id=here>'+'</span>'+'</nav>'+'<div id=view>'+'<div id=tree>'+'<div class=banner>'+words.chiefName)+names['map:'+G.state.region]+'</div></div></div>'
 view=root.querySelector('#view');tree=root.querySelector('#tree');els={};levelsNow=[]
 function group(ids,css){
  const row=document.createElement('div');row.className=css;tree.append(row)
  levelsNow.push(ids.map(id=>({id})))
  for(const id of ids){
   const a=document.createElement('div');a.className='anchor';row.append(a)
   a.innerHTML='<div class=paper data-id="'+id+'"><button class=face><canvas></canvas></button>'+'<button class=cost hidden></button>'.repeat(3)+'</div>'
   const [node,face,canvas,...buttons]=a.querySelectorAll('*')
   els[id]={x:{id},home:a,node,face,canvas,buttons,mini:document.createElement('canvas'),big:document.createElement('canvas'),body:CardKit.body({})}
  }
 }
 group(targets,'row');group(rewards,'row prizes')
 tree.insertAdjacentHTML('beforeend','<div class=stamp aria-live=polite></div><div class=desc></div>')
 group(crew,'team')
 const msg=document.createElement('div');msg.className='message';tree.append(msg)
 msg.append(tree.querySelector('.stamp'),tree.querySelector('.desc'))
 msg.insertAdjacentHTML('beforeend','<div class=steps></div>')
 for(const k of targets){const l=document.createElement('i');l.className='link';tree.append(l);els[k].link=l}
 refresh()
}
function buy(id,b){
 if(focusId!==id||phase!=='详情'||b.disabled)return
 const a=spec(id).acts[els[id].buttons.indexOf(b)]
 if(a?.name===b.textContent)a.run?.()
}
function command(op,n=1){
 const s=G.state
 if(!commitAction(()=>G.contract(op,n))){refresh();return}
 ask=null
 if(op==='stop'){planned=round;stopping=true}
 else if(op==='abandon')report=words.abandoned
 else if(op!=='cancel'){planned=n;round=1;stopping=false;report=''}
 if(targets.includes(op)||op==='retry'||op==='abandon')shift(null)
 refresh()
}
function advance(events){
 const s=G.state
 for(const e of events)if(e.type==='contract_won'){
  const id=keyFor(e.kind)
  won[id]=(won[id]||0)+1
  report=kinds[e.kind]+words.gain+names[id]+words.chest
  if(s.contract?.active)round++
  else if(round<planned&&(s.jail?.length||0)>=G.jailCap())report+=words.jailFull
  if(!inTown){const el=els[id];el.canvas.classList.remove('shine');void el.canvas.offsetWidth;el.canvas.classList.add('shine')}
 }

 if(!s.contract&&events.some(e=>e.type==='contract_won')&&!reduce.matches){
  linger=true;CardKit.present.cancel(finishTimer);finishTimer=CardKit.present.hold("award",()=>{linger=false;refresh()})
 }
 if(key()!==before||events.some(e=>e.type.startsWith('contract_'))){before=key();refresh()}
}
const moving=CardKit.present.reader({
 main,section,shade,lookup:key=>els[key],selected:()=>focusId,draw,
 lock(el){el.buttons.forEach(b=>b.disabled=true)},
 arrive(el){phase='详情';render(el)},
 settled(){phase='浏览';refresh()}
})
function shift(id){
 const old=focusId;ask=null
 if(old===id)return
 focusId=id;phase=id?'提牌':'归位'
 moving.shift(old,id)
}
let pressed
function cycle(dir){
 if(!focusId)return
 const list=levelsNow.find(row=>row.some(x=>x.id===focusId)),i=list.findIndex(x=>x.id===focusId)
 if(list[i+dir])shift(list[i+dir].id)
}
main.addEventListener('pointerdown',e=>{pressed=e.target.closest('.cost:enabled')?key():null})
bindCourtSwipe(main,()=>focusId,cycle)
main.onclick=e=>{
 const b=e.target.closest('button'),id=e.target.closest('.paper')?.dataset.id
 if(b?.classList.contains('cost')){if(e.detail===0||e.detail===1&&pressed===key())buy(id,b);return}
 if(b?.id==='close')return shift(null)
 if(focusId)return shift(null)
 if(id)return shift(id)
 if(moving.size)return
 if(b?.id==='exit')return townView()

}
const keydown=e=>{if(inTown)return;if(e.key==='Escape'){if(focusId)shift(null);else if(!moving.size)townView()}else if(e.key==='ArrowLeft')cycle(-1);else if(e.key==='ArrowRight')cycle(1)}
const resize=()=>{if(!inTown&&view){board.redraw()}if(!inTown&&view&&focusId){moving.resize()}}

planned=G.state.contract?.left||0;round=G.state.contract?1:0
 mount()
 let before=key()
 if(els[entry.slice(5)])shift(entry.slice(5))

 return {keydown,resize,get state(){return [phase,focusId]},consume(events,now){
 advance(events)
 },dispose(){inTown=true;moving.dispose();CardKit.present.cancel(finishTimer);board.dispose(); }}
}
