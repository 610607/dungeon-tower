const table=new CardTable(specimen,lanes), board=document.querySelector("main"), hint=document.querySelector("[role=status]");
const out=document.querySelector("#out"), cancel=document.querySelector("#cancel");

let owner=specimen.find(c=>c.slots);
const allSlots=()=>Array.from({length:owner.pages.length+1},(_,i)=>table.line(owner.id,i))
  .flat().map(row=>row.open?row.place:null);
let holders=allSlots();
function unfold(v,open){
  v.open=open;
  if(!open)table.reset();
  refresh();
}
const host=()=>views.get(owner.id);
mountSampleGlyphs(table);
for(const [id,place] of [["wolf","field/0"],["fox","bag/0"],["brazier","bag/1"]])
  table.commit(table.plan(id,place));
let focused=false,active="glyph-101",folded=false,collapsed=false,inspect=false,grab=null,hover=null,preview=-1,frame,last=0;
const views=new Map();
const box=(x,y,w,h,a=0)=>({x,y,w,h,a});
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function element(tag,cls){
  const el=document.createElement(tag);el.className=cls;board.append(el);return el;
}
function create(card){
  const paper=element("canvas","paper"),hit=element("button","hit");
  hit.setAttribute("aria-label",card.name);hit.dataset.card=card.id;
  const faces=new Map();
  const body=CardKit.body({});
  const v={card,paper,hit,faces,body,open:false,fold:{t:0},speed:{t:0},back:false,turn:0,spin:0,vel:box(0,0,0,0),mode:"",z:1};
  if(card.slots){
    v.readLine=i=>table.line(card.id,i);
    v.stack=makeStack(card);
    advanceStack(v,0,0,performance.now());
  }
  views.set(card.id,v);
  session.registerView(hit,card.id);
  hit.onkeydown=e=>{
    if(e.key==="f"){flip(v);e.preventDefault()}
    if(e.key==="Delete"&&table.places.get(card.id)!=="hand")remove(table.places.get(card.id));
  };
  hit.onclick=e=>{if(e.detail===0)tap(v,null)};
  v.hoverMotion=CardKit.hoverMotion();
  hit.onpointermove=e=>{
    if(!grab&&e.pointerType==="mouse"){
      v.hoverMotion.sample(e.clientX,e.clientY);hover=v;v.point=local(v,e);showPeek(v,rimIndex(v,v.point));wake();
    }
  };
  hit.onpointerleave=()=>{if(hover===v){hover=null;showPeek(null);wake()}};
  hit.onpointerdown=e=>{
    if(e.button||grab||!e.isPrimary)return;
    const uv=local(v,e);
    grab=session.begin(hit,e,{v,id:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,uv,
      moving:false,touch:e.pointerType!=="mouse",part:part(v,uv)});
    showPeek(null);
    const d=grab,index=rimIndex(v,uv,grab.touch);
    d.edge=index;
    if(index>=0)showPeek(v,index);
    if(d.touch&&index>=0){
      d.peekTimer=setTimeout(()=>{
        if(grab!==d||d.moving)return;
        d.scrub={view:v,index,current:index,x:d.startX};
        showPeek(v,index,undefined,true);
      },190);
    }
    wake();
  };
}
function local(v,e){
  const {x,y,a,w,h}=v.pos,dx=e.clientX-x,dy=e.clientY-y;
  return {u:clamp(.5+(dx*Math.cos(a)+dy*Math.sin(a))/w,0,1),v:clamp(.5+(dy*Math.cos(a)-dx*Math.sin(a))/h,0,1)};
}
function part(v,p){
  if(v.mode!=="open")return null;
  if(!v.card.slots&&p.v>.935&&p.u>.36&&p.u<.64&&!v.back)return "fold";
  if(v.back||p.u>.73&&p.v*v.pos.h<v.pos.w*.22)return "flip";
  if(v.card.slots){
    const geo=v.geometry,y=p.v*geo.height;
    if(y>geo.height-(v.fold.t<.5?48:30))return "pull";
    if(v.fold.t>.88&&geo.leaves.every((leaf,i)=>Math.abs(leaf.y-leafRestY(geo.leaves.length,i))<spacing/4)){
      const i=geo.centers.findIndex(r=>Math.abs(y-r)<=spacing/2+1);
      if(i>=0)return holders[i]||"fixed";
    }
    if(y<65||v.fold.t<.05)return "toggle";
    return "fixed";
  }
  return null;
}
const compact=()=>board.clientWidth<690;
function layout(){
  holders=allSlots();
  const w=board.clientWidth,h=board.clientHeight,narrow=compact();
  const scale=Math.min(1.14,(h-104)/(narrow?694:722),w/(narrow?360:760));
  const {unit,handY}=positions(w,h);
  const large=320*scale,high=448*scale,mid=w/2;
  const top=Math.max(54,(h-54-700*scale)/2);

  const parentView=host(),rune=views.get(active);
  if(!rune||table.places.get(active)!=="hand")active=null;
  const mainRune=focused&&active&&!folded&&(!narrow||inspect);
  const mainHost=focused&&!collapsed&&(!narrow||!mainRune);
  const offset=mainHost&&mainRune?large*.56:0;
  const cy=top+272*scale;
  const small=[];
  for(const v of views.values()){
    const id=v.card.id;
    const place=table.places.get(id),cell=cells.get(place);
    v.dim=false;v.pile=null;
    if(cell&&!(v===parentView&&mainHost)){
      v.dest=cell.pos;v.mode=table.slots.get(place).key;v.z=1;v.dim=focused;
      v.back=false;
      continue;
    }
    if(!cell&&place!=="hand")continue;
    v.z=2;
    if((v===parentView&&mainHost)||(v===rune&&mainRune)){
      v.mode="open";v.dest=box(mid+(v===parentView?-offset:offset),cy,large,high);v.z=3;
    }else small.push(v);
  }
  arrangeHand(small,w,focused?scale*106:unit*100,mainHost||mainRune?cy+scale*357:handY);
  for(const [id,place] of table.places){
    if(!table.slots.get(place)?.owner)continue;
    const v=views.get(id),i=holders.indexOf(place);
    v.mode="mini";v.z=5;
    v.dest=socketBox(parentView.dest,Math.max(0,i),mainHost);
    v.hidden=i<0||parentView.back||(!mainHost&&!parentView.fold.t);
  }
  for(const v of views.values()){
    if(v.mode!=="mini")v.hidden=false;
    v.pos??={...v.dest};
    v.hit.hidden=(v.hidden||v.dim)&&grab?.v!==v;
    v.hit.dataset.mode=v.mode;
    v.hit.setAttribute("aria-label",v.card.name+(v.back?" "+txt.back:"")+(v.mode==="mini"?" "+txt.inset:""));
  }
}
function socketBox(parent,i,open){
  const geo=host().geometry;
  const leaf=geo.leaves[Math.floor(i/3)],a=leaf.a;
  const dx=43-W/2,dy=(i%3-1)*spacing+leaf.bend;
  const x=open?(dx*Math.cos(a)-dy*Math.sin(a))/W:0;
  const y=open?(leaf.y+dx*Math.sin(a)+dy*Math.cos(a))/geo.height:.5;
  return box(parent.x+x*parent.w,parent.y+(y-.5)*parent.h,parent.w*.106,parent.w*.106,a);
}
function wake(){if(!frame)frame=requestAnimationFrame(draw)}
function refresh(){
  showPeek(null);layout();
  const socket=table.target;
  out.hidden=!socket||!table.at(socket);
  cancel.hidden=!(socket||table.source);
  hint.textContent=socket?txt.choose+txt[table.slots.get(socket).slot]:
    table.source?table.cards.get(table.source).name+txt.target:
    "";
  wake();
}
function closeFocus(){
  focused=false;inspect=false;collapsed=false;folded=false;
  hover=null;table.reset();preview=-1;
  for(const v of views.values()){v.back=false;v.open=false}
  refresh();
}
function flip(v){
  if(v.mode==="mini")return;
  table.reset();
  v.back=!v.back;refresh();
}
function finish(){
  inspect=false;preview=-1;
  if(!active||table.places.get(active)!=="hand")
    active=[...table.cards.keys()].find(id=>table.cards.get(id).abilities.includes("socket")&&table.places.get(id)==="hand");
  refresh();
}
function remove(place){
  const id=table.at(place);
  if(table.release(place)){active=id;folded=false;finish()}
}
function tap(v,part){
  if(tapPile(v))return;
  const id=v.card.id,loc=table.places.get(id);
  if(part==="pull"||part==="toggle")return unfold(v,!v.open);
  if(part==="fixed")return;
  if(v.back||part==="flip"){flip(v);return}
  if(part==="fold"){
    if(v.card.slots)collapsed=true;
    else {inspect=false;folded=true;collapsed=false}
    table.reset();refresh();return;
  }
  if(table.slots.get(loc)?.owner)part=loc;
  if(part){
    const done=table.pickSlot(part);
    if(done)return finish();
    inspect=false;refresh();return;
  }
  if(v.card.slots){
    focused=true;owner=v.card;
    inspect=false;collapsed=v.mode==="open";table.target=null;
    if(table.source)v.open=true;
    if(collapsed)table.reset();
    refresh();return;
  }
  if(table.target){if(table.pickCard(id))finish();return}
  if(v.mode==="small"){
    focused=true;active=id;folded=false;inspect=true;table.reset();
    if(!compact())table.pickCard(id);
  }else{
    inspect=false;table.pickCard(id);
  }
  collapsed=false;host().back=false;if(table.source)host().open=true;refresh();
}
function destination(d){
  if(d.v.card.slots)return cellAt(d.x,d.y);
  d.rim=rimAt(d);
  if(d.rim)return d.rim.place;
  if(!focused)return d.y>=titles.get("hand").getBoundingClientRect().top&&
    d.x>=0&&d.x<=board.clientWidth&&d.y<=board.clientHeight?"hand":null;
  const parentView=host(),p=local(parentView,{clientX:d.x,clientY:d.y});
  if(d.v===parentView||parentView.back||parentView.mode!=="open")return null;
  if(Math.abs(d.x-parentView.pos.x)<parentView.pos.w*.54&&Math.abs(d.y-parentView.pos.y)<parentView.pos.h*.53){
    const partId=part(parentView,p);
    return holders.includes(partId)?partId:null;
  }
  if(d.y>parentView.pos.y+parentView.pos.h/2)return "hand";
  return null;
}
board.addEventListener("pointermove",e=>{
  const d=grab;if(!d||d.id!==e.pointerId)return;
  if(d.scrub){
    if(Math.abs(e.clientY-d.startY)<16){
      d.edge=fineSlot(d.scrub,e.clientX,board);
      showPeek(d.v,d.edge,undefined,true);return;
    }
    if(d.edge<0||!table.at(rimSlot(d.v,d.edge)))return;
    d.scrub=false;
  }
  if(!d.moving&&Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<6)return;
  if(!d.moving){
    clearTimeout(d.peekTimer);d.moving=true;hover=null;showPeek(null);
    const inset=d.edge>=0&&views.get(table.at(rimSlot(d.v,d.edge)));
    if(inset){
      Object.assign(inset.pos,rimBox(d.v,d.edge));
      inset.landing=null;inset.vel=box(0,0,0,0);
      d.v=inset;d.part=null;d.uv={u:.5,v:.5};
    }
    d.pull=d.part==="pull"&&Math.abs(e.clientY-d.startY)>Math.abs(e.clientX-d.startX);
    d.before=d.v.fold.t;
    table.reset();out.hidden=cancel.hidden=true;hint.textContent="";
    d.original={focused,collapsed,open:host().open,back:host().back,inspect};
    if(d.v.card.slots&&!d.pull){
      focused=false;d.v.open=false;layout();
    }else if(!d.pull&&focused){
      if(inspect||collapsed||host().back)host().open=true;
      collapsed=false;inspect=false;host().back=false;layout();
    }
  }
  d.x=e.clientX;d.y=e.clientY;
  if(d.pull)d.progress=clamp(d.before+(d.y-d.startY)/(d.v.pos.w*.22),0,1);
  updatePreview(d);wake();
});
function updatePreview(d){
  if(d.pull)return;
  if(focused&&!d.v.stack&&!host().open&&host().mode==="open"){
    const p=host().pos;
    if(Math.abs(d.x-p.x)<p.w/2&&Math.abs(d.y-p.y)<p.h/2-30)host().open=true;
  }
  const {to,plan}=session.preview(d);
  d.plan=plan;
  if(d.rim)showPeek(d.rim.view,d.rim.index,plan?d.v.card:undefined,!!d.aim?.fine);
  else showPeek(null);
  if(d.to!==to){d.to=to;highlight(plan)}
  preview=d.rim?-1:holders.indexOf(plan?.to);
}
session.registerContainer("table",{
  resolve(d){
    const to=destination(d),plan=table.plan(d.v.card.id,to);
    const i=d.rim?-1:holders.indexOf(plan?.to);
    const snap=d.rim?CardKit.snap(rimBox(d.rim.view,d.rim.index),true,!!plan):
      i>=0?CardKit.snap(socketBox(host().pos,i,true),false,true):null;
    return {type:plan?"move":"blocked",plan,to,snap};
  },
  commit:(d,t)=>table.commit(t.plan)
});
function restore(d){
  if(d?.moving&&!d.v.stack)landRune(d.v.card.id,false);
  if(d?.original){
    focused=d.original.focused;collapsed=d.original.collapsed;inspect=d.original.inspect;
    host().open=d.original.open;host().back=d.original.back;
  }
  hover=null;refresh();
}
function landRune(id,commit){
  const slot=table.slots.get(table.places.get(id));
  if(!slot?.owner)return;
  const parent=views.get(slot.owner),moving=views.get(id);
  const part=parent.card.slots.indexOf(slot.slot),index=slot.page*3+part;
  if(commit&&!reduced)parent.pulse={start:performance.now(),group:slot.page,
    slot:part,color:moving.card.glow};
  if(parent.mode==="open"&&parent.open)return;
  moving.landing={parent,index};
  if(reduced)return;
  const end=rimBox(parent,index),dx=end.x-moving.pos.x,dy=end.y-moving.pos.y;
  if(Math.hypot(dx,dy)>30){
    moving.vel.x-=dy*6;moving.vel.y+=dx*6;
    moving.vel.w=moving.vel.h=2000;
  }
  if(commit)parent.body.inertia(0,60,.15,.5);
}
function release(e,abort=false){
  const d=grab;if(!d||e.pointerId!==d.id)return;
  clearTimeout(d.peekTimer);grab=null;preview=-1;highlight(null);
  showPeek(null);
  if(d.scrub||abort||d.pull||!d.moving)session.settle(d);
  if(d.scrub)return;
  if(abort)return restore(d);
  if(d.pull)return unfold(d.v,d.progress>.5);
  if(!d.moving){wake();return tap(d.v,d.part)}
  d.x=e.clientX;d.y=e.clientY;
  if(pileDrop(d)){session.settle(d);return}
  const outcome=session.commit(d);
  if(outcome){
    const {plan}=outcome.target;
    if(plan.other&&d.rim){
      const other=views.get(plan.other);
      Object.assign(other.pos,rimBox(d.rim.view,d.rim.index));
      other.vel=box(0,0,0,0);
    }
    landRune(plan.id,true);
    if(plan.other)landRune(plan.other,true);
    spread=null;d.v.back=false;
    if(cells.has(plan.to)){
      if(plan.other){
        const other=views.get(plan.other),from=cells.get(plan.from).pos;
        const dx=from.x-other.pos.x,dy=from.y-other.pos.y;
        other.vel.x-=dy*4;other.vel.y+=dx*4;
      }
      return closeFocus();
    }
    if(plan.other){views.get(plan.other).back=false;active=plan.other}
    if(plan.to==="hand")active=plan.id;
    finish();
  }else restore(d);
}
board.addEventListener("pointerup",e=>release(e));
for(const name of ["pointercancel","lostpointercapture"])board.addEventListener(name,e=>release(e,true));
function clear(){
  const d=grab;clearTimeout(d?.peekTimer);showPeek(null);grab=null;highlight(null);preview=-1;
  if(d){session.cancel(d);return restore(d)}
  if(spread)return foldPile();
  if(!table.source&&!table.target)return closeFocus();
  table.reset();inspect=false;refresh();
}
out.onclick=()=>remove(table.target);cancel.onclick=clear;
window.addEventListener("keydown",e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]"))clear()});
window.addEventListener("blur",()=>{hover=null;showPeek(null);if(grab)clear();else wake()});
function render(v,dt,now){
  const d=grab?.v===v?grab:null,b=v.body,p=v.pos;
  const held=d?.moving&&!d.pull,up=held ? 1 : d ? .22 : hover===v ? .55*v.hoverMotion.strength(now) : 0;
  const uv=d?.uv||v.point||{u:.5,v:.5};
  let dest=pilePose(v,v.dest);
  const target=v.card.slots&&v.mode==="open"&&!v.back?(d?.pull?d.progress:+v.open):0;
  if(reduced)v.fold.t=target;
  else b.resize(v.fold,v.speed,{t:target},dt*.58);
  if(Math.abs(target-v.fold.t)<.001&&Math.abs(v.speed.t)<.04){v.fold.t=target;v.speed.t=0}
  const opening=clamp(v.fold.t,0,1);
  if(v.stack&&(opening||v.geometry.moving||v.geometry.cover!==H)){
    advanceStack(v,opening,dt,now);
    if(v.mode==="open")dest={...dest,h:dest.w*v.geometry.height/W};
  }
  if(v.mode==="small"&&host().mode==="open"&&!held){
    const free=544-host().geometry.height;
    dest={...dest,y:dest.y-free*host().dest.w/(2*W)};
  }
  // 松手前只改变悬空牌与让位牌的平衡位置。所有权仍由同一个交换计划提交。
  const aim=held&&d.plan?cells.get(d.to):null;
  const givingWay=grab?.plan?.other===v.card.id&&cells.has(grab.plan.from);
  if(givingWay){
    const start=cells.get(grab.plan.from).pos;
    const dx=start.x-dest.x,dy=start.y-dest.y;
    dest={...dest,x:dest.x+.23*dx-.12*dy,y:dest.y+.23*dy+.12*dx,a:Math.sign(dy||dx)*.055};
  }
  if(held){
    const width=v.card.slots?dest.w:104;
    const height=v.card.slots?(aim?.pos.h||dest.h):width*1.36;
    dest=box(d.x+(.5-uv.u)*width,d.y+(.5-uv.v)*height-(d.touch?22:0),width,height);
    if(d.snap)dest=d.snap;
  }else if(v.landing){
    dest=rimBox(v.landing.parent,v.landing.index);
    const arrived=Math.hypot(p.x-dest.x,p.y-dest.y)<2&&p.w<dest.w+2;
    if(reduced||v.landing.parent.open||arrived)v.landing=null;
    else dt*=.66;
  }else if(v.mode==="mini"&&!v.hidden){
    // 孔位跟随宿主的平移、抬起、旋转和纸面弯曲。换槽时只插值局部坐标。
    const parent=host(),body=parent.body,base=parent.pos;
    const i=holders.indexOf(table.places.get(v.card.id));
    const at=socketBox(base,i,true);
    const a=base.a+body.tilt,k=body.zoom;
    const u=clamp(.5+(at.x-base.x)/base.w,.01,.99),nodes=body.profile(base.w),t=u*(nodes.length-1),j=Math.floor(t);
    const sample=key=>nodes[j][key]+(nodes[j+1][key]-nodes[j][key])*(t-j);
    const dx=sample("x")-base.w/2,dy=at.y-base.y+sample("y")-body.curl*19*(u-body.u)**2;
    dest=box(base.x+k*(dx*Math.cos(a)-dy*Math.sin(a)),
      base.y-body.lift*7+k*(dy*Math.cos(a)+dx*Math.sin(a)),at.w*k,at.h*k,a+at.a);
    if(v.anchor&&v.anchor.place===i){
      for(const key in p)p[key]+=dest[key]-v.anchor.dest[key];
    }
    v.anchor={place:i,dest};
  }
  if(held||v.hidden||v.mode!=="mini")v.anchor=null;
  CardKit.advance(b,p,v.vel,dest,now,dt,{reduced,lift:up,u:uv.u,v:uv.v,curl:d?0:up,held:!!held});
  const tilt=CardKit.turn(v,dt,reduced),showBack=tilt<0;
  let mode=cells.has(table.places.get(v.card.id))&&v.mode!=="open"?"station":
    held&&!v.card.slots?(preview>=0||d.rim?"mini":"small"):v.mode;
  if(v.pile?.open&&!held)mode="fan";
  const rune=table.cards.get(grab?.moving?grab.v.card.id:table.source);
  const state={peek:peek?.view===v?peek.index:null,ready:rune?.abilities.includes("socket"),lit:table.target?holders.indexOf(table.target):-1,preview,rune};
  if(v.card.slots){
    if(v.pulse){
      const step=Math.floor((now-v.pulse.start)/24);
      if(step<17)state.pulse={...v.pulse,step};
      else v.pulse=null;
    }
    const full=+(mode==="open");
    v.detail??={t:full};v.detailSpeed??={t:0};
    if(reduced)v.detail.t=full;
    else b.resize(v.detail,v.detailSpeed,{t:full},dt);
    if(Math.abs(v.detail.t-full)<.004&&Math.abs(v.detailSpeed.t)<.2){
      v.detail.t=full;v.detailSpeed.t=0;
    }
    state.detail=clamp(v.detail.t,0,1);
    state.battle=table.slots.get(table.places.get(v.card.id))?.key==="field";
    state.height=state.battle?196:195;
    if(v.detail.t!==full&&!showBack)mode="travel";
    state.unfold=Math.round(opening*500)/500;
    state.pose=v.geometry.leaves;
    state.pages=Array.from({length:v.card.pages.length+1},(_,i)=>table.line(v.card.id,i));
    state.line=state.pages[0];
  }
  if(!state.ready)state.preview=-1;
  state.count=!held&&v.pile?.j===0?v.pile.group.length:0;
  state.loose=loose===v.card.id;
  // 过渡时保留上一张纹理，随尺寸插值，避免大牌一抓起就跳成小图标。
  const key=showBack+":"+(v.card.slots?JSON.stringify(state):state.count+":"+state.loose);
  let face=v.faces.get(mode);
  if(!face){
    const texture=document.createElement("canvas");
    face={texture,paint:painter(texture)};
    v.faces.set(mode,face);
  }
  if(face.key!==key){face.paint(v.card,mode,showBack,state,v);face.key=key}
  // 过渡中反向拖动时，从上一帧的合成结果继续。等宽牌也保留高度变化。
  if(v.card.slots)v.face=face;
  if(v.face!==face){
    if(v.previous){
      v.snapshot??=document.createElement("canvas");
      v.snapshot.width=W;v.snapshot.height=H;
      v.snapshot.getContext("2d").drawImage(v.mix,0,0);
      v.previous={texture:v.snapshot};
    }else v.previous=v.face;
    v.face=face;
    v.transition={t:0};v.rate={t:0};
  }
  if(v.previous&&!reduced)b.resize(v.transition,v.rate,{t:1},dt);
  const blend=reduced||!v.previous?1:clamp(v.transition.t,0,1);
  if(blend>.995)v.previous=null;
  let tex=face.texture;
  if(v.previous){
    const mix=v.mix??=document.createElement("canvas");
    mix.width=W;mix.height=H;
    const ctx=mix.getContext("2d");ctx.imageSmoothingEnabled=false;
    ctx.globalAlpha=1-blend;ctx.drawImage(v.previous.texture,0,0,W,H);
    ctx.globalCompositeOperation="lighter";
    ctx.globalAlpha=blend;ctx.drawImage(tex,0,0,W,H);
    tex=mix;
  }
  const nested=!held&&!v.landing&&v.mode==="mini";
  const position=nested?holders.indexOf(table.places.get(v.card.id)):-1;
  const geo=host().geometry;
  const group=geo.leaves[Math.floor(position/3)];
  const visible=position<0?1:clamp((geo.centers[position]+group.bend-117*Math.sin(group.a)-group.edge+17)/34,0,1);
  const hide=nested&&(v.hidden||visible<.03||Math.abs(host().turn)>.04);
  const cut=24+v.pos.h*(1-visible);
  v.paper.style.clipPath=visible<1?"inset("+cut+"px 0 0)":"none";
  v.hit.style.pointerEvents=nested&&visible<.85?"none":"auto";
  v.hit.hidden=hide||!!v.dim||!!v.landing||!!(v.pile?.j&&!v.pile.open);
  v.opacity??=v.dim?0:1;
  const opacity=v.dim?0:nested&&host().mode!=="open"?clamp(host().detail.t,0,1):1;
  v.opacity+=reduced?opacity-v.opacity:(opacity-v.opacity)*(1-Math.exp(-dt*22));
  v.paper.style.opacity=v.opacity;
  v.paper.hidden=hide;
  const flying=v.card.slots&&(Math.hypot(p.x-dest.x,p.y-dest.y)>2||mode==="travel");
  const z=held||v.landing?50:nested?host().layer+1:v.z+(hover===v||givingWay||flying?7:0);
  v.layer=z;
  const w=p.w,h=p.h,zoom=b.zoom;
  const angle=p.a+b.tilt;
  const transform=`translate(${p.x}px,${p.y-b.lift*7}px) rotate(${angle}rad) scale(${zoom*Math.max(.008,Math.abs(tilt))},${zoom}) translate(-50%,-50%)`;
  const hit=v.hit.style;
  hit.width=w+"px";hit.height=h+"px";hit.transform=`translate(${p.x}px,${p.y}px) rotate(${p.a}rad) translate(-50%,-50%)`;
  hit.zIndex=10+v.z;hit.cursor=held?"grabbing":"grab";
  const el=v.paper,style=el.style,pad=24;
  style.width=w+pad*2+"px";style.height=h+pad*2+"px";style.transform=transform;style.zIndex=z;
  style.filter=`drop-shadow(0 ${5+10*b.lift}px ${2+b.lift*5}px #050312ac)`+(table.source===v.card.id?" drop-shadow(0 0 6px #ffd47a)":"");
  const g=el.getContext("2d");
  const px=Math.ceil(w+pad*2)*2,py=Math.ceil(h+pad*2)*2;
  const stable=!v.previous&&!b.deformed&&b.curl<.002;
  const stamp=stable?[mode,key,px,py,hide].join("|"):null;
  if(!stamp||stamp!==v.stamp)CardKit.draw(g,tex,b,pad,w,h,px,py,hide);
  v.stamp=stamp;
  return (!reduced&&hover===v&&(up>0||Math.abs(b.curl)>.002))||!!v.pulse||mode==="travel"||!!v.previous||Math.abs(v.opacity-opacity)>.002||v.geometry?.moving||v.fold.t!==target||Object.keys(p).some(k=>Math.abs(p[k]-dest[k])>.02||Math.abs(v.vel[k])>.15)||
    Math.abs(v.turn-(+v.back))>.001||Math.abs(b.lift-(reduced?0:up))>.001||b.deformed||Math.abs(b.angle)>.002;
}
function draw(now){
  frame=0;
  const dt=clamp((now-last)/1000,.002,.04);last=now;
  if(grab?.moving&&!grab.pull)updatePreview(grab);
  let more=render(host(),dt,now);
  for(const v of views.values())if(v!==host())more=render(v,dt,now)||more;
  if(drawPeek(now,dt)||more)wake();
}
async function start(){
  await Promise.all([document.fonts.load("16px pixel"),...Object.entries(assets).filter(([,url])=>typeof url==="string").map(async([id,url])=>{
    const im=images[id]=new Image();im.src=url;await im.decode();
  })]);
  prepareBoard();prepareRims();specimen.forEach(create);refresh();addEventListener("resize",refresh);
}
start();
