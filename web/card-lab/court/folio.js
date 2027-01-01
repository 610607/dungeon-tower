// 与 Court.Folio 对齐。无引擎时沿用原卡面坐标。
function fallbackFolio(kind,rows,n){
 const step=Math.min(32,137/Math.max(1,rows))
 const plan=kind===2?[74,28,223,29,20,352,385]:[73,27,217,step,Math.min(20,step-3),352,385]
 for(let i=0;i<n;i++){
  if(kind===1)plan.push(10+300*(i+.5)/n,285/n,i?10+300*i/n:0)
  else if(n===1)plan.push(160,270,0)
  else plan.push(i?232:88,130,0)
 }
 return plan
}

function folioLines(g,o){
 const lines=[]
 if(o.talent){
  let line=''
  g.font='20px pixel,sans-serif'
  for(const char of o.desc){
   if(g.measureText(line+char).width>265&&!/[。，、；]/.test(char)){lines.push(line);line=''}
   line+=char
  }
  lines.push(line)
 }else for(const text of o.lines.filter(Boolean)){
  let line=''
  for(const word of text.split(/(?<=、)/)){
   if(line.length+word.length>15&&line){lines.push(line);line=''}
   line+=word
  }
  lines.push(line)
 }
 return lines
}

function paintCourtFolio(el,c,o,active,body){
 const {ink}=c
 painter(el.mini)(c,'reference',false,{})
 if(o.ratio!=null){
  const q=el.mini.getContext('2d')
  q.fillStyle='#0d0b19';q.fillRect(10,177,124,6);q.fillStyle=ink;q.fillRect(10,177,124*o.ratio,5)
 }
 painter(el.big)(c,'folio',false,{})
 const g=el.big.getContext('2d')
 function label(s,l,t,size,color,max=266,align='left'){
  g.font=size+'px pixel,sans-serif';g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(s,l,t,max)
 }
 const lines=body?[]:folioLines(g,o),kind=o.talent?2:el.buttons?1:0,n=o.acts?.length||0
 const [badgeY,x,y,step,size,ruleY,actionY,...choices]=CardKit.present.layout.courtFace(kind,lines.length,n)||fallbackFolio(kind,lines.length,n)
 label(o.detailBadge??c.badge,32,badgeY,18,ink,139)
 if(body)body(g,label)
 else lines.forEach((s,i)=>label(s,x,y+i*step,size,i||o.talent?'#f5e6ce':ink))
 const rule=g.createLinearGradient(20,0,300,0)
 rule.addColorStop(0,ink+'00');rule.addColorStop(.5,ink);rule.addColorStop(1,ink+'00')
 g.fillStyle=rule;g.fillRect(20,ruleY,280,1)
 el.face.setAttribute('aria-label',c.name+' '+c.badge)
 if(o.talent){
  g.save();g.translate(160,ruleY);g.rotate(Math.PI/4);g.fillRect(-3,-3,6,6);g.restore()
  if(o.ok){
   label(o.note,130,actionY,23,ink,80,'right')
   g.fillStyle='#b37633';g.fillRect(153,378,14,15);g.fillStyle='#ffd56d';g.fillRect(155,376,10,16);g.fillStyle='#fff4ac';g.fillRect(155,379,3,8)
   label(o.cost,177,actionY,22,'#ffd37e',113)
  }else label(o.note,160,actionY,19,ink,270,'center')
  el.buy.textContent=o.note+(o.ok?' '+o.cost+o.unit:'')
  el.buy.disabled=!active||!o.ok
  return
 }
 if(!el.buttons){
  el.buy.classList.toggle('split',n===2)
  el.second.hidden=n!==2
 }
 const buttons=el.buttons||[el.buy,el.second]
 buttons.forEach((b,i)=>{
  const a=o.acts[i],j=i*3
  b.disabled=!a?.run||!active
  if(el.buttons)CardKit.present.layout.choices(b,i,n)
  b.textContent=a?.name||''
  if(!a)return
  label(a.name,choices[j],actionY,22,a.run?'#ffcf81':'#afa3b5',choices[j+1],'center')
  if(choices[j+2]){g.fillStyle='#806149';g.fillRect(choices[j+2],374,1,22)}
 })
}
