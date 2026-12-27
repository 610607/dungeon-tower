// Positions live in viewport space. A card keeps its spring (including velocity)
// when its destination changes between a full face and a tucked reference.
function createDeckMotion(stage,paint,quiet,clamp,centerRect){
  const bodies=new Map();
  let frame,previous,finish;
  function measure(n){
    if(!n?.isConnected)return null;
    const r=n.getBoundingClientRect();
    return {...centerRect(r),w:r.width};
  }
  function track(id,anchor){
    let b=bodies.get(id);
    if(!b){
      b={id,body:CardKit.body({}),v:{x:0,y:0,w:0,face:0},p:null};
      bodies.set(id,b);
    }
    b.anchor=anchor;
    return b;
  }
  function visibleLinks(){
    return [...stage.querySelectorAll(".wing .tile")].filter(n=>{
      const box=measure(n),clip=n.parentElement.getBoundingClientRect();
      return box.x>=clip.left&&box.x<=clip.right;
    });
  }
  function snapshot(){
    // A native horizontal scroll may have brought new links into view.
    const visible=new Set(visibleLinks());
    for(const n of visible)track(n.dataset.leaf,n);

    for(const b of bodies.values()){
      if(b.moving)continue;
      if(!b.main&&!visible.has(b.anchor)){bodies.delete(b.id);continue}
      b.p={...measure(b.anchor),face:b.main?1:0};
    }
  }
  function present(b){
    const {p,face,mini}=b;
    for(const n of [face,mini]){
      if(!n)continue;
      const a=b.base;
      n.style.transform='translate('+ (p.x-a.x)+'px,'+(p.y-a.y)+'px) scale('+p.w/a.w+')';
    }
    if(face)face.style.opacity=clamp((p.face-.15)*4,0,1);
    if(mini)mini.style.opacity=b.waiting?0:clamp((.55-p.face)*6,0,1);
  }
  function settle(b){
    b.moving=false;
    if(b.exiting&&b.main)b.face.style.visibility="hidden";
    b.mini?.remove();b.mini=null;
    if(!b.main){
      b.face?.remove();b.face=null;
    }else{
      b.face.style.transform="";b.face.style.opacity="";
    }
    if(!b.anchor)bodies.delete(b.id);
    else b.anchor.style.opacity="";
  }
  function step(now){
    const dt=clamp((now-previous)/1000,.001,.05);
    previous=now;frame=null;
    for(const b of bodies.values()){
      if(!b.moving)continue;
      const {p,v,goal}=b;
      if(quiet())Object.assign(p,goal);
      else if(now>=b.start){
        b.waiting=false;
        b.body.resize(p,v,goal,dt*.64);
      }
      if(quiet()||Object.keys(p).every(k=>Math.abs(p[k]-goal[k])<.045&&Math.abs(v[k])<1)){
        settle(b);continue;
      }
      present(b);
      if(!frame)frame=CardKit.present.next(step);
    }
    if(!frame){const done=finish;finish=null;done?.()}
  }
  function move(hero,from,done,closing=false){
    const now=performance.now(),main=hero.dataset.id;
    hero.style.transform="";
    const mid=measure(stage),home=measure(hero);
    const dest=from||{...home,w:home.w*.55};
    const links=closing?[]:visibleLinks();
    for(const b of bodies.values()){b.anchor=null;b.main=false}
    const lead=track(main,hero);
    if(lead.face&&lead.face!==hero)lead.face.remove();
    lead.main=true;lead.face=hero;
    for(const n of links)track(n.dataset.leaf,n);
    let order=0;
    for(const b of bodies.values()){
      const {anchor,main,id}=b;
      const target=main&&closing?dest:measure(anchor);
      const fresh=!b.p;
      const tucked={x:home.x,y:home.y,w:home.w*.32,face:0};
      const candidate=!anchor&&b.face&&!closing&&[...stage.parentNode.querySelectorAll(".deckRail .tile")].find(n=>n.dataset.leaf===id);
      const landing=candidate?measure(candidate):null;
      b.goal=landing&&landing.x>0&&landing.x<innerWidth?{...landing,face:0}:target?{...target,face:main&&!closing?1:0}:tucked;
      if(fresh)b.p=main?{...dest,face:0}:tucked;
      b.waiting=fresh&&!main;
      b.start=now+(main&&closing?145:!main&&fresh?115+Math.min(order++,4)*20:0);
      b.moving=true;
      b.exiting=!anchor||closing;
      if(anchor&&!main)anchor.style.opacity="0";
      const face=b.face;
      if(face){
        face.style.transform="";
        face.style.zIndex=main?"6":"4";
        b.base=measure(face);
      }else b.base={...mid,w:144};
      if(!b.mini){
        b.mini=paint(id);b.mini.dataset.id=id;b.mini.className="deckFlight";stage.append(b.mini);
      }
      const mini=b.mini;
      mini.style.width=b.base.w+"px";
      mini.style.left="calc(50% + "+(b.base.x-mid.x)+"px)";
      mini.style.top="calc(50% + "+(b.base.y-mid.y)+"px)";
      mini.style.zIndex=main?"7":face?"5":"2";
      present(b);
    }
    finish=done;
    if(!frame){previous=now;step(now)}
  }
  function reset(){
    CardKit.present.cancel(frame);frame=null;finish=null;
    for(const b of bodies.values())settle(b);
    bodies.clear();
  }
  return {snapshot,move,reset,measure};
}
