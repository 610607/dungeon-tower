// Both the game and the clip tests call this function. No simulation RNG or
// clocks are consumed here. Visitor ids survive capture and recruitment.
function companyRig(native,roster,art,solve,paint,portraitAt){
  const {cast}=art,N=cast.length
  // 冒险者在前，守方人形（group:'court'）接在后面。来客只在冒险者里轮，守方按 id 取（defender）。
  const crew=cast.filter(c=>c.group!=='court').length
  const byName=new Map(cast.map(({id},i)=>[id,i]))
  const protectedAreas=art.safe.map(pair=>pair.map(list=>new Set(list)))
  // 手持：九种职业的按职业名，后面是职业以外的（幽月镰 scythe 起，battle/extras.json）
  const tools=[...roster.map(r=>r[0]),...art.items.slice(roster.length+1).map(i=>i.id)]
  const capes=['none','court','moon','sun','dusk','pine']
  const hues=[null,null,null,[252,165,55],[158,92,192],[36,181,137]]
  function dye(c,[r,g,b]){
    const value=((c>>>24)+2*(c>>>16&255)+(c>>>8&255))/4
    if(value<32||value>206)return c
    return [r,g,b].reduce((v,ch)=>v*256+Math.min(255,Math.round(ch*value/154)),0)*256+255
  }
  const library={...art,capes:art.capes.concat(hues.slice(3).map((h,i)=>({
    id:capes[i+3],pixels:art.capes[1].pixels.map(([x,y,c])=>[x,y,dye(c,h)])})))}
  // 色阶换色（#12）：look.tint={hair:'色阶名',cloth:'色阶名'}，色阶在 art.ramps（battle/ramps.json）。
  // 没有 tint 时和原来逐像素一样。头像走 portraitAt 的第三个参数，换法相同（portraits.js 的 recolor）。
  const ramps=art.ramps||{hair:{},cloth:{}}
  const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))
  const rampOf=(kind,id)=>{
    if(id==null||id==='none')return null
    const r=ramps[kind]?.[id]
    if(!r)throw Error('Unknown '+kind+' ramp '+id)
    return r.map(hex)
  }
  const tintOf=l=>l.tint?{hair:rampOf('hair',l.tint.hair),cloth:rampOf('cloth',l.tint.cloth)}:null
  const key32=c=>[c>>>24,c>>>16&255,c>>>8&255].join(',')
  const pack32=([r,g,b],a=255)=>((r<<24|g<<16|b<<8|a)>>>0)
  function count32(lists,into=new Map()){
    for(const list of lists)for(const p of list||[]){const c=Array.isArray(p)?p[2]:p;if(c&255){const k=key32(c);into.set(k,(into.get(k)||0)+1)}}
    return into
  }
  const swap=(list,map)=>list.map(p=>{
    const c=Array.isArray(p)?p[2]:p,to=map.get(key32(c))
    if(!to)return p
    const d=pack32(to,c&255)
    return Array.isArray(p)?[p[0],p[1],d,...p.slice(3)]:d
  })
  const tinted=new Map()
  function tintLibrary(lib,opt,tint){
    const key=[opt.head,opt.suit,tint.hair?.join(';'),tint.cloth?.join(';')].join('|')
    if(!tinted.has(key)){
      const heads=lib.heads.slice(),clothes=lib.clothes.slice()
      const recolor=portraitAt?.recolor
      if(!recolor)throw Error('Tint needs the portrait recolor helper')
      if(tint.hair){
        const h=heads[opt.head],locks=h.face.filter(p=>p[3]===1)
        const map=recolor(count32([h.hair,h.fringe,locks]),tint.hair)
        heads[opt.head]={...h,hair:swap(h.hair,map),fringe:swap(h.fringe,map),
          face:h.face.map(p=>p[3]===1?swap([p],map)[0]:p)}
      }
      if(tint.cloth){
        const b=clothes[opt.suit],parts=['torso','chest','rim','lead','rear','cuff']
        const map=recolor(count32([...parts.map(k=>b[k]),b.sleeve]),tint.cloth,true)
        const next={...b,sleeve:swap(b.sleeve,map),glove:b.glove,...(b.leg?{leg:swap(b.leg,map)}:{})}
        for(const k of parts)next[k]=swap(b[k],map)
        clothes[opt.suit]=next
      }
      tinted.set(key,{...lib,heads,clothes})
    }
    return tinted.get(key)
  }
  // These heads have their own neck shading. No additional contact shadow.
  const blank={[-1]:[],0:[],1:[],2:[],3:[]}
  library.shadows={0:art.heads.map(()=>art.clothes.map(()=>blank))}
  const unknown=l=>l.company==null
  function identity(v,seed){
    const a=native.identity(v,seed)
    if(!a||v.legacy||v.look48)return a
    const company=((v.visitorId??v.id)-1) % crew
    if(!cast[company])return a
    return {...a,company,hair:cast[company].id,hat:'none'}
  }
  const face=l=>unknown(l)?native.face(l):['crew',l.company,l.hair,l.hat].join('-')+(l.tint?'-'+[l.tint.hair||'none',l.tint.cloth||'none'].join('+'):'')
  function options(l){
    const f=l.company, h=byName.get(l.hair)??f,d=byName.get(l.outfit)??f
    const item=l.role==='captive'?0:tools.indexOf(l.gear)+1
    const cape=l.role==='captive'?0:Math.max(0,capes.indexOf(l.cape))
    // 冒险者和守方的部件不互穿：动作库里没烘这些组合
    if(!art.heads[f*N+h]||!art.clothes[f*N+d])throw Error('Adventurer and defender parts do not mix: '+[cast[f].id,l.hair,l.outfit].join('/'))
    return {head:f*N+h,suit:f*N+d,item,cape,mode:'base'}
  }
  function accessory(p,l,dx,dy,portrait=false,prone=false,H=48){
    if(l.hat==='none'||!l.hat)return
    const cap=l.hat==='cap',hat=art.hats[+cap]
    const scale=portrait?1.45:1
    const x=dx+(portrait?(cap?5:9):(cap?10:13))
    const y=dy+(portrait?(cap?1:9):(cap?1:6))
    const out=new DataView(p.buffer,p.byteOffset,p.byteLength)
    for(const [u,v,c] of hat.pixels)for(let a=Math.round(u*scale);a<Math.round((u+1)*scale);a++)
      for(let b=Math.round(v*scale);b<Math.round((v+1)*scale);b++){
        const px=prone?1+y+b:x+a,py=prone?H+5-x-a:y+b
        if(px<0||px>=48||py<0||py>=H)throw Error('Accessory outside sprite')
        const key=(y+b-dy)*48+x+a-dx
        if(protectedAreas[l.company][+portrait].has(key))continue
        out.setUint32((py*48+px)*4,c)
      }
  }
  const outline=new Uint32Array(Uint8Array.from([32,15,35,255]).buffer)[0]
  function frameKey(l,clip,i,fx=true){
    const {head,suit,item,cape}=options(l)
    const t=l.tint?[l.tint.hair||'none',l.tint.cloth||'none'].join('+'):''
    return [head,suit,item,cape,l.hat||'none',clip,i,+(clip==='attack'&&fx)].join('/')+(t?'/'+t:'')
  }
  function render(l,clip,i,fx=true){
    if(unknown(l))return native.render(l,clip,i,fx)
    const opt=options(l)
    const tint=tintOf(l),lib=tint?tintLibrary(library,opt,tint):library
    const pose=solve(lib,{...opt,effects:fx},clip,i)
    const {brow,root,farHand}=pose.joints
    const pixels=paint(lib,pose)
    const H=pixels.length/192,n=48*H
    if(pose.pixel.prone)accessory(pixels,l,0,0,false,true,H)
    else accessory(pixels,l,brow.x-25,brow.y-15,false,false,H)
    // Restore the outer ink of the 48 px dolls once, after all limbs meet.
    const raw=new Uint32Array(pixels.buffer,pixels.byteOffset,n)
    // Scan the immutable alpha mask. Writing into a second pass prevents
    // outline pixels from growing into the next row.
    const mask=new Uint8Array(n)
    for(let j=0;j<n;j++)mask[j]=pixels[j*4+3]
    for(let j=0;j<n;j++){
      if(!mask[j] && (mask[j-48] || mask[j+48] || (j%48 && mask[j-1]) ||
          (j%48!==47 && mask[j+1])))raw[j]=outline
    }
    const edits=art.overlays?.[frameKey(l,clip,i,fx)]
    if(edits)for(const [k,r,g,b,a] of edits)pixels.set([r,g,b,a],k)
    return {pixels,size:[48,H],brow:[brow.x,brow.y],pivot:[root.x,root.y],hand:[farHand.x,farHand.y],event:pose.event,
      track:art.items[opt.item].track,ms:pose.durationMs,slots:pose.slots}
  }
  function portrait(l,large){
    if(unknown(l))return native.portrait(l,large)
    const {head,suit}=options(l)
    const p=portraitAt(head,suit%N,tintOf(l))
    accessory(p,l,0,0,true)
    return p
  }
  // 守方人形的一身：按目录里的 id（skeleton、shade、lich、doppel、succubus、manticore、hero_knight、bat）。手持、披风、头饰照常能换。
  const defenders=cast.filter(c=>c.group==='court').map(c=>c.id)
  function defender(id,gear){
    const company=byName.get(id)
    // 不给手持时用目录里这个守方默认拿的（死神拿幽月镰），没有就空手
    gear??=cast[company]?.gear||'none'
    if(company==null||cast[company].group!=='court')throw Error('Unknown defender '+id)
    return {company,hair:id,outfit:id,gear,cape:'none',hat:'none',role:'guard'}
  }
  return {...native,frameKey,face,identity,render,portrait,ramps,defender,defenders}
}
if(typeof module==='object')module.exports=companyRig
