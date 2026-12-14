// Integer, absolute cell coordinates. Stance offsets persist through clip changes.
const Skeleton48=(()=>{
  const {parents,rest,legs:L,height:H}=typeof module==='object'?require('./standard.js'):Standard48
  const stances={
    base:{head:0,hips:0,feet:0}, compact:{head:-1,hips:0,feet:0},
    forward:{head:0,hips:1,feet:2}, upright:{head:-1,hips:1,feet:2}
  }
  const modes={base:'base',A:'compact',B:'forward',C:null}
  // Optional slots are named in recipes. The scalp and G features always travel together.
  function layers(h,selected){
    if(!h.kit || !Array.isArray(selected))throw Error('Invalid head kit')
    const allowed=['pony','crown','sideburn','bangs','ear','farEar','pin','cap','farLock']
    if(new Set(selected).size!==selected.length || selected.some(k=>!allowed.includes(k)||(k==='pony'?!h.pony:!h.kit[k])))
      throw Error('Unknown head layer')
    return allowed.filter(k=>selected.includes(k))
  }
  function assemble({heads,clothes,capes,items,accessories},look) {
    const {head,suit,cape,item,mode='base'}=look
    if(!Object.hasOwn(modes,mode)) throw Error('Unknown variant '+mode)
    const h=heads[head], b=clothes[suit]
    const profile=modes[mode]??look.profile??h.profile
    if(!Object.hasOwn(stances,profile)) throw Error('Unknown stance '+profile)
    const slots={face:h.id,hair:h.hair.length?h.id:null,fringe:h.fringe.length?h.id:null,body:b.id,cape:capes[cape]?.id??null,
      hand:items[item].id}
    const parts=(h.rear??[]).map(key=>accessories[key])
    if(look.layers!=null){
      const enabled=layers(h,look.layers)
      slots.hair=slots.fringe=null
      if(!enabled.includes('pony')){
        const i=parts.findIndex(a=>a.slot==='backHair')
        if(i>=0)parts.splice(i,1)
      }
      for(const [slot,id] of Object.entries(h.kit)){
        slots[slot]=null
        if(slot==='pin'&&enabled.includes('cap'))continue
        if(slot==='scalp'||slot==='features'||enabled.includes(slot))parts.push(accessories[id])
      }
    }
    const lock=h.locks?.[look.lock]
    if(lock)parts.push(accessories[lock])
    for(const slot of ['tail','wing','backHair','frontHair'])slots[slot]=null
    for(const part of parts)slots[part.slot]=part.id
    return {head,suit,cape,item,mode,h,b,profile,slots,parts}
  }
  // 近手、近肘相对胸口的坐标，双肩高差和远手偏移。沿用原轨迹的接触帧和时长。
  const keys={
    rest:[-4,5,-8,4,0,0,0], breathe:[-3,4,-8,3,1,0,-1],
    reach:[1,2,-4,4,1,-2,1], pass:[-3,5,-8,4,0,0,0],
    trail:[-12,3,-10,4,-1,2,-2], lift:[-8,6,-11,3,0,1,0],
    windup:[0,1,-6,4,2,0,0], hit:[-12,2,-10,3,-2,0,0],
    follow:[-8,5,-10,4,-1,0,0], recoil:[-1,-1,-6,3,2,-2,-3],
    buckle:[-7,7,-10,4,1,1,1], low:[-4,5,-8,4,0,-1,-6],
    // 庆祝（#18）：只举武器手，后手握拳垂在腰边。
    high:[-4,4,-8,3,0,-1,-9]
  }
  const beats={
    idle:['rest','rest','breathe','breathe','breathe','rest'],
    walk:['reach','reach','pass','trail','trail','trail','lift','reach'],
    attack:['rest','windup','windup','hit','hit','follow','follow','rest'],
    hurt:['recoil','recoil','recoil','rest'],
    down:['recoil','buckle','buckle','prone'],
    cheer:['rest','low','high','high','high','low','rest']
  }
  function solve(art,look,clip,frame) {
    const {poses,gear,clips,items}=art
    const {head,suit,cape,item,mode,h,b,profile,slots,parts}=assemble(art,look)
    const stance=stances[profile]
    const p=poses[item][clip][frame]
    const {wind,stride,lift,angle,event}=p
    const padX=h.padX??0,padY=h.padY??0
    const key=beats[clip][frame],prone=key==='prone'
    const [handX,handY,elbowX,elbowY,roll,gripX,gripY]=keys[prone?'rest':key]
    const x=p.x+padX,y=p.y+padY
    const strike=clip==='attack',walking=clip==='walk'
    const aim=strike && item===2 && frame>=1 && frame<=4
    const track=items[item].track
    const dash=strike && ['slash','unarmed','sweep','bash','fan'].includes(track) && frame>=3 && frame<=5
    const point=(x,y)=>({x,y})
    // Weight shifts before the strike. The trailing hand and hips settle later
    // than the chest. The original 2-character study retains its old poses.
    const motion=h.group && look.motion!==false
    const brace=motion && strike ? (dash?[0,0,1,0,-1,-1,0,0]:[0,0,0,0,0,1,0,0])[frame]:0
    const twist=motion && walking?Math.round((stride-5)/5):0
    const pelvis=point(rest.pelvis[0]+x+stance.hips+brace+twist,Math.min(42,rest.pelvis[1]+y))
    const chest=point(rest.chest[0]+x,rest.chest[1]+y)
    const neck=point(rest.neck[0]+x,rest.neck[1]+y)
    const brow=point(rest.brow[0]+x+stance.head,rest.brow[1]+y)
    // 两段腿（#9、#16）：髋和踝定好后，膝盖按固定骨长往前弯。骨长取这套衣服站直时髋到踝的一半。
    const knee2=(hx,hy,ax,ay,len)=>{
      const dx=ax-hx,dy=ay-hy,d=Math.hypot(dx,dy),half=d/2
      const h=half<len?Math.sqrt(len*len-half*half):0
      let px=-dy/d,py=dx/d
      if(px<0){px=-px;py=-py}
      return [Math.round(hx+dx/2+px*h),Math.round(hy+dy/2+py*h)]
    }
    const legs=b.feet.map((base,side)=>{
      const sign=side?1:-1
      const travel=walking ? Math.round(stride*(b.feet[1]-b.feet[0])/10)
        : dash ? (side ? -3 : -1) : 0
      const plant=motion && dash && side?[0,0,0,1,3,2,0,0][frame]:0
      const tx=base+padX-sign*travel+stance.feet+plant,up=Math.max(0,-sign*lift)+(walking && -sign*lift===3?2:0)
      const hip=pelvis.x+sign*3
      const ankle=Math.min(43,b.bootTop+2)+L-up
      const len=Math.hypot(base-(rest.pelvis[0]+sign*3),Math.min(43,b.bootTop+2)+L-rest.pelvis[1])/2
      const [knee,ky]=knee2(hip,pelvis.y,tx,ankle,len)
      return {hip,knee,ky,ankle,tilt:up ? (tx-stance.feet-padX<21 ? 1 : -1) : 0,foot:point(tx,45+L-up)}
    })
    const tool=item ? gear[item-1][angle] : null
    const gx=Math.min(45,p.gx+padX+gripX,47-(tool?.right||0))
    const gy=Math.min(p.gy+padY+gripY-(!item && !strike ? 1 : 0),45-(tool?.bottom||0))
    const nearHand=point(chest.x+handX,chest.y+handY)
    // 拉弦时近手需要贴弦，其他手持动作沿用各自的远手轨迹。
    if(aim){
      nearHand.x=17+x+[0,7,10,7,4][frame]
      nearHand.y=35+y-[0,3,5,5,6][frame]
    }
    const joints={root:point(rest.root[0]+padX,rest.root[1]+L),pelvis,chest,neck,brow,
      nearShoulder:point(rest.nearShoulder[0]+x,chest.y+roll),
      farShoulder:point(rest.farShoulder[0]+x,chest.y-roll),
      nearElbow:point(chest.x+elbowX,chest.y+elbowY),
      farElbow:point(Math.round((26+x+gx)/2)-1,Math.round((30+y-roll+gy)/2)+2),
      nearHand,farHand:point(gx,gy),
      rearKnee:point(legs[0].knee,legs[0].ky),leadKnee:point(legs[1].knee,legs[1].ky),
      rearFoot:legs[0].foot,leadFoot:legs[1].foot}
    if(prone)Object.assign(joints,{
      brow:point(16,28),neck:point(25,32),chest:point(31,35),pelvis:point(37,36),
      nearShoulder:point(30,41),farShoulder:point(30,29),
      nearElbow:point(34,44),nearHand:point(40,44),
      farElbow:point(34,28),farHand:point(36,31),
      rearKnee:point(40,40),leadKnee:point(39,30),
      rearFoot:point(46,41),leadFoot:point(45,34)
    })
    if(prone)for(const k of Object.keys(joints))if(k!=='root')joints[k].y+=L
    for(const leg of legs){delete leg.foot;delete leg.knee;delete leg.ky}
    const attachments={}
    for(const accessory of parts){
      const {joint,offset,id,slot,h:height}=accessory
      const anchor=joints[joint]
      // A planted tail cannot pass through the floor when the wearer falls.
      attachments[slot]={id,x:anchor.x+offset[0],y:Math.min(46+L-height,anchor.y+offset[1])}
    }
    return {version:2,size:[48,H],key,mode,profile,clip,frame,durationMs:clips[clip][frame],event,joints,slots,attachments,
      pixel:{head,suit,cape,item,angle,wind,aim,legs,prone,effects:!!look.effects}}
  }
  return {layers,assemble,solve,parents,stances,modes}
})()
if(typeof module==='object')module.exports=Skeleton48
