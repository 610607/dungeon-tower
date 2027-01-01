// 牌桌共用的表现层。只读取主体、目标姿态和已接受的事件，不访问游戏、存档或交易机。
function createCardPresentation(render,frame,turn,draw,stage){
  let quiet=()=>false;
  const timeline=stage?createGodotTimeline(stage,frame):null;
  const layout=createCardLayout(()=>quiet(),stage,timeline);
  const live=new Set();
  const idle={finished:Promise.resolve(),cancel(){}};
  function stop(root,channel){
    for(const job of live){
      if(channel&&channel!==job.channel)continue;
      if(root&&root!==job.node&&!root.contains(job.node))continue;
      live.delete(job);job.animation.cancel();job.cleanup?.();
    }
  }
  // 同一节点、同一通道只能有一个写入者。旧动画结束时只能清理自己的资源。
  function play(node,event,channel,frames,duration,options={},cleanup){
    if(!node?.isConnected){cleanup?.();return idle}
    stop(node,channel);
    if(quiet()&&event!=="reject"){cleanup?.();return idle}
    const animation=node.animate(frames,{id:event,duration,...options});
    timeline?.track(animation);
    const job={node,event,channel,animation,cleanup};
    live.add(job);
    const finish=()=>{if(live.delete(job))cleanup?.()};
    animation.finished.then(finish,finish);
    return animation;
  }
  const ease="cubic-bezier(.2,.75,.25,1)";
  const light=n=>({filter:"brightness("+n+")"});
  const move=(y)=>({transform:"translateY("+y+"px)"});
  function cue(node,event,p={}){
    switch(event){
      case "reject":return play(node,event,"response",[0,-4,4,-2,2,0].map((x,i)=>({
        translate:(quiet()?0:x)+"px 0",filter:i>0&&i<5?"drop-shadow(0 0 7px #ff302a) brightness(1.25)":"none"
      })),280);
      case "land":return play(node,event,"response",[light(1.34),light(1)],175,{easing:"ease-out"});
      case "demo":case "change":return play(node,event,"response",[light(event==="demo"?1.28:1.25),light(1)],240);
      case "specialize":return play(node,event,"response",[light(1),{...light(1.6),offset:.25},light(1)],320);
      case "entry":return play(node,event,"response",[light(1),{...light(1.35),...move(-3),offset:.3},light(1)],400,{easing:"ease-out"});
      case "talent":return play(node,event,"response",[light(1),{...light(1.7),offset:.3},light(1)],400,{easing:"ease-out"});
      case "shelfShift":return play(node,event,"shelf",[{translate:"0 "+p.dy+"px"},{translate:"0 0"}],210,{easing:"cubic-bezier(.2,.75,.3,1)"});
      case "overview":return play(node,event,"pose",[{transform:"translate("+p.x+"px,"+p.y+"px) scale("+p.scale+")"},{transform:"none"}],250,{easing:"cubic-bezier(.18,.8,.22,1)"});
      case "camp":{
        const packed={transform:"translate("+p.x+"px,"+p.y+"px) scale(.75)",opacity:0},rest={transform:"none",opacity:1};
        return play(node,event,"pose",p.out?[rest,packed]:[packed,rest],p.out?170:290,{
          delay:p.out?(2-p.index)*18:45+p.index*31,fill:"both",easing:p.out?"ease-in":"cubic-bezier(.18,.82,.25,1.09)"
        });
      }
      case "regroup":return play(node,event,"pose",[move(p.dy),{transform:"none"}],260,{easing:ease});
      case "lines":return play(node,event,"pose",[{opacity:0},{opacity:1}],260);
      default:throw Error("Unknown presentation event "+event);
    }
  }
  // 下一拍与普通牌共用队列。退出时即使本拍已经复制了队列也能撤回。
  function next(fn){
    const ticket={active:true};
    frame(now=>{if(ticket.active){ticket.active=false;fn(now)}});
    return ticket;
  }
  function cancel(ticket){
    if(!ticket?.active)return;
    ticket.active=false;
    if(ticket.timer!==undefined)clearTimeout(ticket.timer);
  }
  // 仅负责视觉停留。跳过时仍通过原有回调归位，不能吞掉状态机的收尾事件。
  function hold(event,fn){
    const ms={pileOpen:235,pileClose:200,rowClose:250,rewardReturn:340,award:490,handSuccess:650,handCancel:240}[event];
    if(typeof ms!=="number")throw Error("Unknown hold "+event);
    const ticket={active:true};
    ticket.timer=setTimeout(()=>{
      if(!ticket.active)return;
      ticket.active=false;fn();
    },quiet()?0:ms);
    return ticket;
  }
  function inspectCSS(root){
    return root.getAnimations({subtree:true}).filter(a=>a.animationName||a.transitionProperty).map(a=>({
      event:a.animationName||a.transitionProperty,channel:a.animationName?"animation":"transition",
      key:a.effect?.target?.dataset?.key||a.effect?.target?.id,state:a.playState
    }));
  }
  // 所有焦点牌在同一距离与速度阈值下落定。框的位置在每一拍重新读取。
  function approach(body,p,v,target,dt){
    body.resize(p,v,target,dt);
    const done=quiet()||Math.hypot(...Object.keys(p).map(k=>p[k]-target[k]))<.15&&Math.hypot(...Object.values(v))<5;
    if(done)Object.assign(p,target);
    return done;
  }
  function detail(canvas,body,rail){
    const speedIn={x:0,y:0,s:0},rest={x:0,y:0,s:1};
    let travel=null;
    function reset(){travel=null;Object.assign(speedIn,{x:0,y:0,s:0})}
    function slide(direction){
      if(quiet())return false;
      travel={x:direction*canvas.offsetWidth*.24,y:0,s:.95};
      return true;
    }
    function arrive(r,velocity){
      if(quiet()){reset();return false}
      if(rail&&velocity){
        travel={pos:{x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height},
          vel:{x:velocity.x,y:velocity.y,w:velocity.w,h:velocity.w*1.36}};
        return true;
      }
      if(rail)travel={from:r,start:performance.now()};
      else{
        const dest=canvas.getBoundingClientRect();
        travel={x:r.left+r.width/2-dest.left-dest.width/2,y:r.top+r.height/2-dest.top-dest.height/2,s:r.width/dest.width};
      }
      return false;
    }
    function paint(now,dt,side){
      if(quiet())travel=null;
      if(travel?.pos){
        canvas.style.transform="";
        const r=canvas.getBoundingClientRect(),p=travel.pos;
        const target={x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};
        const done=approach(body,p,travel.vel,target,dt);
        travel.x=p.x-target.x;travel.y=p.y-target.y;
        travel.s=p.w/Math.max(1,r.width);travel.sy=p.h/Math.max(1,r.height);
        if(done)travel=null;
      }else if(travel?.from){
        // 切换顶栏、比较栏时容器仍在重排。每帧从屏幕坐标还原剩余偏移。
        canvas.style.transform="";
        const r=canvas.getBoundingClientRect(),o=travel.from;
        const q=Math.pow(Math.min(1,Math.max(0,1-(now-travel.start)/270)),3);
        travel.x=(o.left+o.width/2-r.left-r.width/2)*q;
        travel.y=(o.top+o.height/2-r.top-r.height/2)*q;
        travel.s=1+(o.width/Math.max(1,r.width)-1)*q;
        travel.sy=1+(o.height/Math.max(1,r.height)-1)*q;
        if(!q)travel=null;
      }else if(travel){
        body.resize(travel,speedIn,rest,dt*.75);
        if(Math.hypot(travel.x,travel.y,(1-travel.s)*100)<.15&&Math.hypot(speedIn.x,speedIn.y)<4)travel=null;
      }
      canvas.style.transform=(travel?"translate("+travel.x+"px,"+travel.y+"px) scale("+travel.s+","+(travel.sy??travel.s)+") ":"")+"scaleX("+Math.abs(side)+")";
    }
    return {reset,slide,arrive,paint,get moving(){return !!travel}};
  }
  // 提牌、连续换焦和归位都沿用同一实体和速度。页面提供几何与业务状态的交接点。
  function reader({main,section,shade,lookup,selected,draw,lock,arrive,returned,settled,
                   home=el=>layout.home(main,el),focus=()=>layout.focus(main)}){
    const moving=new Set();
    let pending,last=0;
    function tick(now){
      const dt=Math.max(.002,Math.min(.04,(now-last)/1000));last=now;pending=null;
      for(const el of moving){
        const lead=selected()===el.x.id,p=el.p,target=lead?focus():home(el);
        const done=approach(el.body,p,el.v,target,dt);
        el.node.style.cssText='left:'+(p.x-p.w/2)+'px;top:'+(p.y-p.h/2)+'px;width:'+p.w+'px;height:'+p.h+'px;z-index:'+(lead?7:5);
        draw(el);
        if(!done)continue;
        moving.delete(el);
        if(lead){
          if(arrive(el)!==false)el.face.focus({preventScroll:true});
        }else{
          el.p=null;el.node.classList.remove("flying");el.node.style.cssText="";
          el.home.append(el.node);returned?.(el);
        }
      }
      if(moving.size)pending=next(tick);
      else if(!selected())settled();
    }
    function shift(old,id){
      main.classList.toggle("reading",!!id);shade.inert=!id;section.inert=!!id;
      for(const key of [old,id].filter(Boolean)){
        const el=lookup(key);lock(el);
        el.face.setAttribute("aria-expanded",String(key===id));
        if(!el.p){
          el.p=home(el);el.v={x:0,y:0,w:0,h:0,f:0};
          main.append(el.node);el.node.classList.add("flying");
        }
        moving.add(el);
      }
      if(!pending){last=performance.now();tick(last+1)}
    }
    function resize(){if(selected()){moving.add(lookup(selected()));if(!pending)tick(performance.now())}}
    function dispose(){cancel(pending);moving.clear();stop(main)}
    return {get size(){return moving.size},shift,resize,dispose};
  }
  function flip(el,ink,back,onSide,done){
    let stamp=performance.now(),ticket,shown=back;
    const state={turn:+back,back:!back,spin:0};
    function reset(){
      cancel(ticket);
      el.canvas.style.transform=el.canvas.style.filter="";
      for(const k of ["--edge","--tint","--edge-x"])el.node.style.removeProperty(k);
    }
    function step(now){
      const side=turn(state,Math.min(.04,Math.max(.002,(now-stamp)/1000)),quiet());stamp=now;
      if(shown!==(side<0)){shown=side<0;onSide(shown)}
      const width=Math.abs(side);
      el.canvas.style.transform="scaleX("+width+")";
      el.canvas.style.filter="brightness("+(1-.35*(1-width))+")";
      el.node.style.setProperty("--edge",Math.max(0,1-width/.68)**1.5);
      el.node.style.setProperty("--tint",ink);
      el.node.style.setProperty("--edge-x",((1+(shown?-1:1)*width)*50)+"%");
      if(Math.abs(+state.back-state.turn)<.008){reset();done();return}
      ticket=next(step);
    }
    step(stamp);
    return ticket?reset:null;
  }
  // 与低层绘制共享同一后端，任何入口都不创建第二个时钟或 WebGL 上下文。
  return Object.freeze(Object.assign(Object.create(render),{
    timeline,layout,frame,next,cancel,hold,inspectCSS,detail,reader,flip,cue,stop,draw,turn,
    rewards:createCardRewards(play,stop,()=>quiet(),render),
    setQuiet(fn){quiet=fn;if(quiet())stop()},
    inspect:()=>Array.from(live,({event,channel,node})=>({event,channel,key:node.dataset?.key||node.id}))
  }));
}
