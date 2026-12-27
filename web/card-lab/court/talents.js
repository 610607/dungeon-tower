function courtTalents({commitAction,root,main,section,shade,icons,names,kinds,tiers,G,townView,entry,memory}){
const words=txt.labels.courtText
const data=DATA.runes.map(r=>({...r,stat:G.statOf(r.id),name:host.runeName(r.id)}))
const by=Object.fromEntries(data.map(x=>[x.id,x]))
const branches={loot:words.loot,legion:words.legion,greed:words.greed,expand:words.expand},mem={loot:'pack_luck_1',legion:'capture',greed:'greed_magic_1',expand:'dig_b3'}
const prev=x=>Object.keys(x.req||{}).map(k=>by[k]),next=x=>data.filter(y=>y.req?.[x.id]),missing=x=>prev(x).filter(p=>p.lv<x.req[p.id]),fmt=n=>n>=1e9?+(n/1e9).toFixed(3)+'B':n>=1e6?+(n/1e6).toFixed(2)+'M':n.toLocaleString('en-US')
shade.id='shade';shade.innerHTML=('<button id=close>'+words.toTree+'</button>');main.append(shade)
let branch=by[entry.slice(4)]?.branch||memory.branch||'legion',gold=G.state.magic,phase='浏览',focusId=null,levelsNow,view,tree,els={},paths=[],inTown=false
const reduce={get matches(){return reduced}},coin='<i class=coin></i>'
function layers(){
 const depth=x=>prev(x).length?1+Math.max(...prev(x).map(depth)):0
 const levels=[]
 for(const x of data.filter(x=>x.branch===branch)){
  const children=next(x),i=!prev(x).length&&children.length===1?depth(children[0])-1:depth(x)
  ;(levels[i]??=[]).push(x)
 }
 for(let i=1;i<levels.length;i++){
  const order=x=>prev(x).length?Math.min(...prev(x).map(p=>levels[i-1].indexOf(p))):Infinity
  levels[i].sort((a,b)=>order(a)-order(b))
 }
 return levels
}
const ready=x=>G.canBuyRune(x.id)
function render(el){
 const x=el.x,need=missing(x),cost=G.runeCost(x.id),ok=ready(x)
 el.can=ok
 const ink=need.length?'#9088a1':x.lv?'#fac26c':ok?'#7ce0cd':'#afabce'
 const c={kind:'reference',ink,glow:ink,name:x.name,badge:x.lv+' / '+x.max,slotsView:[],cover:{portrait:icons[x.stat]}}
 painter(el.mini)(c,'reference',false,{})
 painter(el.big)(c,'folio',false,{})
 const g=el.big.getContext('2d')
 function label(s,l,t,size,color,max=266,align='left'){
  g.font=size+'px pixel, sans-serif';g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(s,l,t,max)
 }
 label(branches[branch]+' · '+c.badge,32,74,18,ink,139)
 const lines=[];let line=''
 g.font='20px pixel,sans-serif'
 for(const char of x.desc){
  if(g.measureText(line+char).width>265&&!/[。，、；]/.test(char)){lines.push(line);line=''}
  line+=char
 }
 lines.push(line)
 lines.forEach((s,i)=>label(s,28,223+i*29,20,'#f5e6ce'))
 const rule=g.createLinearGradient(20,0,300,0)
 rule.addColorStop(0,ink+'00');rule.addColorStop(.5,ink);rule.addColorStop(1,ink+'00')
 g.fillStyle=rule;g.fillRect(20,352,280,1)
 g.save();g.translate(160,352);g.rotate(Math.PI/4);g.fillRect(-3,-3,6,6);g.restore()
 const note=ok?(x.lv?words.upgrade:words.learn):x.lv>=x.max?words.max:!G.runeOpen(x.id)?host.text('rune_open_need',{name:txt.areas[x.open]}):need.length?words.need+need.map(p=>p.name+' '+x.req[p.id]+words.level).join('、'):words.short+fmt(cost-gold)+words.goldUnit
 if(ok){
  label(note,130,385,23,ink,80,'right')
  g.fillStyle='#b37633';g.fillRect(153,378,14,15);g.fillStyle='#ffd56d';g.fillRect(155,376,10,16);g.fillStyle='#fff4ac';g.fillRect(155,379,3,8)
  label(fmt(cost),177,385,22,'#ffd37e',113)
 }else label(note,160,385,19,ink,270,'center')
 el.buy.textContent=note+(ok?' '+fmt(cost)+words.goldUnit:'')
 el.buy.disabled=phase!=='详情'||focusId!==x.id||!ok
 el.face.setAttribute('aria-label',x.name+' '+c.badge)
 draw(el)
}
function draw(el){
 const f=clamp(el.p?.f||0,0,1),a=el.canvas
 CardKit.present.folio(a,el.mini,el.big,f)
 el.buy.hidden=f<.99
}
function refresh(){
 gold=G.state.magic
 for(const x of data){
   x.lv=G.nodeLv(x.id)
   const value=G.statSum(x.stat)
   x.desc=host.text('rune_desc.'+x.stat,{p:Math.round((x.step||0)*100),n:x.step||1,k:+(1+value).toFixed(2),s:Math.round(value*100)})
 }
 root.querySelector('#money').innerHTML=coin+fmt(gold)
 for(const el of Object.values(els))render(el)
 for(const [p,x,line] of paths){
  const ok=p.lv>=x.req[p.id]
  line.setAttribute('stroke',ok?'#bb8c55':'#796584')
  line.setAttribute('stroke-dasharray',ok?'none':'4 4')
 }
}
function layout(){CardKit.present.layout.tree(view,tree,levelsNow,els,paths)}
const moving=CardKit.present.reader({
 main,section,shade,lookup:key=>els[key],selected:()=>focusId,draw,
 lock(el){el.buy.disabled=true},
 arrive(el){phase='详情';el.buy.disabled=!ready(el.x)},
 settled(){phase='浏览';}
})
function shift(id){
 const old=focusId
 if(old===id)return
 focusId=id;phase=id?'提牌':'归位'
 moving.shift(old,id)
}
function buy(id){
 if(focusId!==id||phase!=='详情'||!ready(by[id]))return
 const x=by[id],el=els[id];if(!commitAction(()=>G.buyRune(x.id)))return refresh()
 refresh()
 CardKit.present.cue(el.canvas,"talent")
 if(focusId===id&&phase==='详情')el.buy.disabled=!ready(x)
}
function remember(){if(!inTown)memory[branch]=view.scrollTop}
function mount(){
 inTown=false;phase='浏览';focusId=null;shade.inert=true
 section.innerHTML=('<nav>'+'<button id=exit>'+words.town+'</button>'+'<b>'+words.tree+'</b>'+'<span id=money>'+'</span>'+'</nav>'+'<div class=tabs>')+Object.entries(branches).map(([k,n])=>'<button data-branch="'+k+'" class="'+(branch===k?'on':'')+'">'+n+'</button>').join('')+'</div><div id=view><div id=tree><svg width="100%" height="100%"></svg></div></div>'
 view=root.querySelector('#view');tree=root.querySelector('#tree')
 levelsNow=layers();els={};paths=[]
 const svg=tree.querySelector('svg')
 for(const x of levelsNow.flat()){
  const a=document.createElement('div');a.className='anchor';tree.append(a)
  a.innerHTML='<div class=paper data-id="'+x.id+'"><button class=face><canvas></canvas></button><button class=cost hidden></button></div>'
  const [node,face,canvas,buy]=a.querySelectorAll('*')
  els[x.id]={x,home:a,node,face,canvas,buy,mini:document.createElement('canvas'),big:document.createElement('canvas'),body:CardKit.body({})}
  for(const p of prev(x)){const line=document.createElementNS('http://www.w3.org/2000/svg','path');line.setAttribute('fill','none');line.setAttribute('stroke-width',1.5);svg.append(line);paths.push([p,x,line])}
 }
 layout();refresh()
 view.scrollTop=memory[branch]??Math.max(0,(els[mem[branch]]?.t||0)-view.clientHeight*.38)
}
function cycle(dir){
 if(!focusId)return
 const r=view.getBoundingClientRect(),list=levelsNow.flat().filter(x=>{const q=els[x.id].home.getBoundingClientRect();return q.bottom>r.top&&q.top<r.bottom})
 const i=list.findIndex(x=>x.id===focusId)
 if(i>=0&&list[i+dir])shift(list[i+dir].id)
}
bindCourtSwipe(main,()=>focusId,cycle)
main.onclick=e=>{
 const b=e.target.closest('button'),id=e.target.closest('.paper')?.dataset.id
 if(b?.classList.contains('cost'))return buy(id)
 if(focusId)return shift(null)
 if(id)return shift(id)
 if(moving.size)return
 if(b?.id==='exit')return townView()
 if(b?.dataset.branch){remember();branch=b.dataset.branch;mount()}
}
const keydown=e=>{if(inTown)return;if(e.key==='Escape'){if(focusId)shift(null);else if(!moving.size)townView()}else if(e.key==='ArrowLeft')cycle(-1);else if(e.key==='ArrowRight')cycle(1)}
const resize=()=>{if(!inTown&&view){layout();if(focusId){moving.resize()}}}

mount()
 const id=entry.slice(4)
 if(els[id]){els[id].home.scrollIntoView({block:'nearest'});shift(id)}

 return {keydown,resize,get state(){return [phase,focusId]},consume(events,now){
 if(G.state.magic!==gold){gold=G.state.magic;root.querySelector('#money').innerHTML=coin+fmt(gold)
 for(const el of Object.values(els))if(el.x.id===focusId||el.can!==ready(el.x))render(el)}
 },dispose(){remember();inTown=true;moving.dispose();memory.branch=branch; }}
}
