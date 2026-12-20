  // 手牌正面的材料坐标从左到右固定。每根竖向截线都有惯性，相邻截线相互牵引。
  const CardSheet = (() => {
    const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
    // 同一 UID 在战场、聚焦、抓取和落位期间持有同一个物理体。
    const bodies=new Map();
    function body(key,unit,now) {
      let value=bodies.get(key);
      if(!value) {
        value=new CardPhysics.Body(unit,now);
        if(bodies.size>=128) bodies.delete(bodies.keys().next().value);
        bodies.set(key,value);
      } else if(unit) value.load(unit);
      return value;
    }
    function attack(key,now,target) {
      if(RM || ui.speed>=10) return;
      const origin=cpos[key],item=key[0]==="i";
      const dx=origin&&target?target[0]-origin[0]:item?1:0;
      const dy=origin&&target?target[1]-origin[1]:item?0:key[0]==="v"?1:-1;
      const length=Math.hypot(dx,dy)||1;
      const kind=({b:"boss",m:"mob",v:"visitor",i:"item"})[key[0]];
      body(key,null,now).attack(now,CardMotion.impact[kind],dx/length,dy/length,item?7:clamp(length*.34,16,32));
    }
    function cover(key,at,dir) {
      if(!RM && ui.speed<10) body(key,null,at).impulse(at,dir*360,205,dir*1.2);
    }
    function hit(key,at,source) {
      if(RM || ui.speed>=10) return;
      const target=cpos[key];
      const dx=target&&source?target[0]-source[0]:0,dy=target&&source?target[1]-source[1]:key[0]==="v"?-1:1;
      const length=Math.hypot(dx,dy)||1;
      body(key,null,performance.now()).hit(at,dx/length,dy/length);
    }
    function life(key,down,now,detach=false) {
      if(RM || ui.speed>=10) return;
      body(key,null,now).life(down,now,detach);
    }
    function combat(f,unit,now) {
      if(RM) return;
      const sheet=body(f.key,unit,now);
      f.material=sheet.material;
      if(unit && f.key[0]!=="v") sheet.life(unit.revive>0,now);
      // 走入与恐惧作为外力，仍由同一质量、阻尼和弹簧决定实际位移。
      const visitor=f.key[0]==="v" && unit;
      const walk=visitor && visitor.state==="walk" && !visitor.done ? 1-visitor.progress : 0;
      sheet.forceX=3800*walk+(visitor?.st?.fear?860*Math.sin(now/45+visitor.id):0);
      sheet.forceY=-2800*walk;
      if((drag?.on && drag.motion?.sheet===sheet) || receiving(f.key)) return;
      if(focus?.cell && focus.sheet===sheet) {
        // 同一实例在仓库被查看时仍要响应战斗，浮层只负责抓点。
        if(sheet.time<now) sheet.step(now,focus.pressed ? .30 : focus.up,focus.u,focus.v,0,0,focus.pressed?0:focus.up);
        sheet.pose(f);
        return;
      }
      const point=focus?.key===f.key?focus:null;
      const up=point?.pressed ? .30 : point?.up||0;
      sheet.step(now,up,point?.u??.5,point?.v??.5,0,0,point?.pressed?0:up);
      f.sheet=sheet;
      sheet.pose(f);
    }
    const arrivals=new Set();
    const receiving=key=>arrivals.has(key);
    const square={width:CardFace.stock,height:CardFace.stock,mini:0,battle:0};
    const small={width:CardFace.socket,height:CardFace.socket,mini:1,battle:0};
    function shape(to) {
      if(to?.hit) return {width:to.hit.w,height:to.hit.h,mini:to.kind==="item"?1:0,battle:1};
      return to?.type==="socket"?small:square;
    }
    // 落位跟随新列表里同一 UID 的实际位置，不假定它排在松手的格子。
    function receiver(d,to) {
      if(!to) return {box:d.box,el:d.el===cv?null:d.el,key:d.key};
      if(to.hit) {
        const r=cv.getBoundingClientRect(),h=to.hit;
        return {key:d.kind[0]+d.uid,box:{left:r.left+h.x*ZK,top:r.top+(h.y-ui.activeFi*FH)*ZK,width:h.w*ZK,height:h.h*ZK}};
      }
      const sel=to.type==="socket"?`[data-socket="${to.gear}:${to.pos}"] card-face`
        :to.type==="field"?`[data-slot="${to.kind}:${to.fi}:${to.si}"]`
        :`[data-shelf] .cell[data-uid="${d.uid}"]`;
      for(const el of document.querySelectorAll(sel)) {
        const box=el.getBoundingClientRect();
        const top=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
        if(box.width && top && (el.contains(top)||top.contains(el))) return {box,el};
      }
      return null;
    }
    // 在引擎交换前量取两端。第二张牌沿同一套抓取、变形、落位轨迹返回。
    function exchange(op,d,to) {
      if(!op.outgoing) return null;
      const {incoming,outgoing,reverse,slot}=op;
      const other=reverse?incoming:outgoing;
      const hit=hitList.find(h=>h.kind===slot.kind && h.si===slot.si && h.fi===slot.fi && h.fi===ui.activeFi);
      const field=hit?{...slot,hit}:slot;
      const el=reverse?to.cell:hit?cv:receiver(other,slot)?.el;
      if(!el) return null;
      const box=el===cv?receiver(other,field).box:el.getBoundingClientRect();
      const back=incoming.from;
      const home=back.type==="field" && back.fi===ui.activeFi
        ? {...back,hit:hitList.find(h=>h.kind===back.kind && h.fi===back.fi && h.si===back.si)}
        : Cards.warehouse;
      const second={el,box,card:other,...other,key:el===cv?other.kind[0]+other.uid:null,
        x0:box.left+box.width/2,y0:box.top+box.height/2};
      return {primary:reverse?home:field,launch:()=>hold(second).dock(reverse?field:home)};
    }
    function hold(d) {
      const prior=focus && (d.el===focus.cell || (d.key && d.key===focus.key))?focus:null;
      clear(prior?.floating);
      const box=d.box, {kind,uid,from}=d.card;
      const unit=kind!=="glyph"?findAny(kind,uid):from.type==="socket"?slotAt(G.findGear(from.gear),from.pos).rune:findGlyph(uid);
      const face=d.el.querySelector("card-face")?.faceSpec||CardFace.spec(kind,unit), {host,render}=prior?.floating||CardMotion.floating(face);
      host.classList.add("held-card");
      const inside=d.x0>=box.left && d.x0<=box.left+box.width && d.y0>=box.top && d.y0<=box.top+box.height;
      const u=inside?clamp((d.x0-box.left)/box.width,.05,.95):.5;
      const v=inside?clamp((d.y0-box.top)/box.height,.05,.95):.5;
      const sheet=prior?.sheet||body(kind[0]+uid,unit);
      if(!prior) {sheet.u=u;sheet.v=v;}
      const initial={width:box.width,height:box.height,battle:d.key?1:0,mini:d.mini||d.key&&kind==="item"?1:0};
      const size={...initial},speed={width:0,height:0,battle:0,mini:0};
      let x=box.left+box.width*u,y=box.top+box.height*v,frame,landing;
      function stop() {
        cancelAnimationFrame(frame);
        host.remove();
        landing?.dest?.el?.classList.remove("card-arriving");
        if(landing?.to?.hit || landing?.dest?.key) {
          arrivals.delete(kind[0]+uid);
          settlingUntil=performance.now()+120;
        }
      }
      function dock(to) {
        landing={to,x,y,vx:sheet.vx,vy:sheet.vy,start:performance.now()};
        if(to?.hit) arrivals.add(kind[0]+uid);
        host.classList.remove("held-card");
      }
      function move(now) {
        const dt=clamp((now-sheet.time)/1000,.001,.05);
        let tx=d.lx,ty=d.ly-(d.touch?40*(RM?1:sheet.lift):0);
        let target=shape(d.target);
        if(!d.target && d.key && Math.abs(tx-box.left-box.width/2)<box.width/2 && Math.abs(ty-box.top-box.height/2)<box.height/2) target=initial;
        if(landing) {
          const t=(now-landing.start)/1000;
          if(t>.34) return stop();
          const {to}=landing;
          if(!landing.dest || landing.dest.el && !landing.dest.el.isConnected) {
            landing.dest=receiver(d,to);
            landing.dest?.el?.classList.add("card-arriving");
          }
          target=to?shape(to):initial;
          const r=landing.dest?.box;
          if(r) {
            tx=sheet.released(landing.x,landing.vx,r.left+r.width*u,t);
            ty=sheet.released(landing.y,landing.vy,r.top+r.height*v,t);
          } else host.style.opacity=clamp(1-t*4,0,1);
        }
        const live=kind==="mob" || kind==="boss" ? findAny(kind,uid)||unit : unit;
        sheet.load(live);
        if(RM) Object.assign(size,target);
        else sheet.resize(size,speed,target,dt);
        const pull=RM||landing?1:sheet.grip;
        if(!landing) {
          tx=x+(tx-x)*pull;
          ty=y+(ty-y)*pull;
        }
        sheet.step(now,RM||landing?0:1,u,v,RM?0:tx-x,RM?0:ty-y,0,landing?0:1);
        x=tx;y=ty;
        const angle=sheet.tilt;
        const w=Math.round(size.width),height=Math.round(size.height);
        const battle=clamp(size.battle,0,1),mini=clamp(size.mini,0,1);
        const zoom=sheet.zoom;
        const px=w*(.5-u)*zoom,py=height*(.5-v)*zoom;
        const cx=x+px*Math.cos(angle)-py*Math.sin(angle)+(1-pull)*(w*(.5-u)-px);
        const cy=y+px*Math.sin(angle)+py*Math.cos(angle)+(1-pull)*(height*(.5-v)-py-3*sheet.lift);
        render(sheet,cx,cy,angle,zoom,w,height,{battle,mini,inside:()=>{
          if(battle<.01) return;
          ctx.save();ctx.globalAlpha=battle;
          combatDetails(kind,live,0,kind==="item"?0:height-78,w,w,0,now);
          ctx.restore();
        }});
        frame=requestAnimationFrame(move);
      }
      move(sheet.time);
      return {sheet,dock,stop:()=>{if(!landing) stop();}};
    }
    let focus=null,frame=0;
    function clear(keep) {
      cancelAnimationFrame(frame);
      if (!focus) return;
      focus.observer?.disconnect();
      if(focus.floating!==keep) focus.floating?.host.remove();
      focus.source?.classList.remove("sheet-source");
      focus=null;
    }
    function animate(now) {
      const f=focus;
      if (!f || RM || drag?.on || (f.cell && !f.cell.isConnected)) return clear();
      const up=f.pressed ? .30 : f.up, curl=f.pressed?0:f.up;
      if(f.cell && f.sheet.time<now) f.sheet.step(now,up,f.u,f.v,0,0,curl);
      if(!f.cell && !hitList.some(h=>h.si!=null && h.kind[0]+occOf(h)===f.key || h.kind==="visitor" && "v"+h.v.id===f.key)) return clear();
      const t=f.sheet.lift;
      if(!f.up && t<.005) return clear();
      if(f.cell) {
        const {left,top,width,height}=f.rect;
        f.floating.render(f.sheet,left+width/2,top+height/2-3*t,f.sheet.tilt,f.sheet.zoom,width,height,{mini:f.mini?1:0,hi:f.cell.matches(".sel")?selectedEdge:null});
      } else settlingUntil=now+120;
      if(Math.abs(t-up)+Math.abs(f.sheet.curl-curl/f.sheet.material.rigidity)>.001||Math.abs(f.sheet.u-f.u)+Math.abs(f.sheet.v-f.v)>.002)
        frame=requestAnimationFrame(animate);
    }
    function point(cell,key,rect,e) {
      if (focus?.cell!==cell || focus?.key!==key) {
        clear();
        const kind=cell?.dataset.k,uid=+(cell?.dataset.uid||cell?.dataset.lsock?.split(":")[1]);
        const unit=kind==="mob"||kind==="boss"?findAny(kind,uid):null;
        const id=cell?(kind||"glyph")[0]+(uid||cell.querySelector("card-face").faceSpec.uid||key):key;
        focus={cell,key,rect,sheet:bodies.get(id)||body(id,unit)};
        if(cell) {
          const face=cell.querySelector("card-face");
          focus.mini=face.hasAttribute("mini");
          focus.floating=CardMotion.floating(face.faceSpec);
          focus.source=focus.mini?face:cell;
          focus.source.classList.add("sheet-source");
          focus.observer=new MutationObserver(()=>{if(!cell.isConnected) clear();});
          focus.observer.observe(cell.parentNode,{childList:true});
        }
      }
      focus.up=1;
      focus.u=clamp((e.clientX-rect.left)/rect.width,0,1);
      focus.v=clamp((e.clientY-rect.top)/rect.height,0,1);
      cancelAnimationFrame(frame);frame=requestAnimationFrame(animate);
    }
    function leave() {
      if(!focus?.up) return;
      focus.up=0;cancelAnimationFrame(frame);frame=requestAnimationFrame(animate);
    }
    document.addEventListener("pointermove",e=>{
      if(e.pointerType!=="mouse"||RM||drag?.on) return clear();
      if(e.buttons || focus?.pressed) return;
      const cell=e.target.closest?.("[data-shelf] .cell[data-uid],[data-socket].rn,[data-lsock]");
      const face=cell?.querySelector("card-face");
      if(face?.faceSpec) {
        const rect=face.getBoundingClientRect();
        if(!face.hasAttribute("mini") || (e.clientX>=rect.left && e.clientX<=rect.right && e.clientY>=rect.top && e.clientY<=rect.bottom))
          return point(cell,cell.dataset.uid||cell.dataset.socket||cell.dataset.lsock,rect,e);
      }
      if(e.target===cv) {
        const hit=hitAt(e,true);
        const unit=hit && hit.kind!=="chips" && bpUnit(hit);
        if(unit) {
          const r=cv.getBoundingClientRect();
          return point(null,unit.key,{left:r.left+hit.x*ZK,top:r.top+(hit.y-ui.activeFi*FH)*ZK,width:hit.w*ZK,height:hit.h*ZK},e);
        }
      }
      leave();
    });
    function press(e) {
      if(!focus || e.pointerType!=="mouse" || (e.type!=="pointercancel" && e.button!==0)) return;
      if(e.type==="pointerdown" && !(focus.cell?focus.cell.contains(e.target):e.target===cv)) return leave();
      focus.pressed=e.type==="pointerdown";
      if(!focus.pressed && e.type==="pointercancel") focus.up=0;
      cancelAnimationFrame(frame);frame=requestAnimationFrame(animate);
    }
    for(const type of ["pointerdown","pointerup","pointercancel"]) document.addEventListener(type,press,true);
    document.addEventListener("pointerout",e=>{if(!e.relatedTarget) leave();});
    document.addEventListener("scroll",clear,true);
    window.addEventListener("blur",clear);
    window.addEventListener("resize",clear);
    const active=key=>!RM && key && focus?.key===key && !focus.cell ? focus.sheet : null;
    return {hold,exchange,active,receiving,combat,attack,cover,hit,life};
  })();
