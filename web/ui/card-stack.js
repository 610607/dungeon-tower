function createCardStack({fieldHeight=220,material=()=>null,runeTransit=null,runeProfile=()=>null,face,mini,extended,takeFace=null,decorate=(tex)=>tex,reduced=false,onSettle=()=>{},gate=null,form=()=>"full",tab=null,tabRatio=1}){
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
// 每个视图保留自己的纸张、速度和抓点。换容器只改变约束坐标。
const motions=new Set();
let motionFrame=0;
function requestMotion(view){
  motions.add(view);
  if(!motionFrame){gate?.wake();motionFrame=CardKit.present.frame(stepMotions)}
}
// gate 是调用方给的状态机门（wake、check、settle）：帧循环只在“运动”里走，全部停稳就交回“静止”。
function stepMotions(now){
  motionFrame=0;
  gate?.check();
  const placed=new Set();
  if(CardPhysics.stage){
    const values=[],layers=[];
    for(const view of motions){
      if(!view.placing||view.flight||view.destination||!view.node.isConnected)continue;
      const dt=clamp((now-view.time)/1000,.003,.038);
      for(const l of view.layers){
        const {pos:p,vel:v,body,depth:i}=l;
        values.push(dt,body.material.mass,body.material.loss,p.x,v.x,2*i,1,p.y,v.y,-3*i,1,p.a,v.a,.022*i,1,p.w,v.w,p.w,1);
        layers.push(l);
      }
      placed.add(view);
    }
    if(layers.length){
      const out=CardPhysics.stage.solve(0,"arrange",values);
      let k=0;
      for(const {pos,vel} of layers){
        for(const axis of ["x","y","a","w"]){pos[axis]=out[k++];vel[axis]=out[k++]}
      }
    }
  }
  CardKit.present.batch(()=>{for(const view of motions)if(!view.step(now,placed.has(view)))motions.delete(view)});
  if(motionFrame)return;
  if(motions.size)motionFrame=CardKit.present.frame(stepMotions);
  else gate?.settle();
}
// 运动中的牌按牌面原图的宽度画，最多两倍。静止的牌本来就是原图大小，再放大没有更多细节。
const density=(tex,width)=>clamp(tex.width/width,1,2);
// 下层纸张压暗两成，画进画布，不用滤镜。
function dimSheet(canvas){
  const g=canvas.getContext("2d");
  g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation="source-atop";
  g.fillStyle="rgba(0,0,0,.18)";g.fillRect(0,0,canvas.width,canvas.height);g.restore();
}
const centerRect=r=>({x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,a:0});
const zeroPose=()=>({x:0,y:0,w:0,a:0});
class PaperStack{
  static reduce(value){reduced=value}
  constructor(node,keys,pile=false){
    this.pile=pile;
    this.node=node;node.motion=this;
    this.layers=keys.map((key,depth)=>{
      const canvas=document.createElement("canvas");
      node.prepend(canvas);
      if(depth)canvas.className="layer";
      return {canvas,key,depth,body:CardKit.body(material(key)??{}),vel:zeroPose(),pos:null,blend:{t:0,long:+!!node.extended,tab:+(form(node,false)==="tab")},rate:{t:0,long:0,tab:0},shape:{},rise:{}};
    });
    this.time=performance.now();this.u=this.v=.5;
    this.hoverMotion=CardKit.hoverMotion();this.hover=false;this.receiving=false;this.shift=0;
    this.init(true);
  }
  // 观察的是容器分配的牌位。脱离布局的飞行层保留自身尺寸。
  static observe(root){
    const sizes=new ResizeObserver(entries=>{
      for(const {target:n} of entries){
        const v=n.motion;
        if(!v||v.flight||v.destination||!n.offsetWidth)continue;
        if(v.layers.every(l=>!l.pos||l.pos.w===n.offsetWidth))continue;
        for(const l of v.layers){
          if(l.pos){l.pos.w=n.offsetWidth;l.vel.w=0}
        }
        requestMotion(v);
      }
    });
    function visit(node,attach){
      if(node.nodeType!==1)return;
      const update=n=>attach?sizes.observe(n):sizes.unobserve(n);
      if(node.matches(".tile"))update(node);
      node.querySelectorAll(".tile").forEach(update);
    }
    const observer=new MutationObserver(changes=>{
      for(const c of changes){
        c.removedNodes.forEach(n=>visit(n,false));
        c.addedNodes.forEach(n=>visit(n,true));
      }
    });
    visit(root,true);
    observer.observe(root,{childList:true,subtree:true});
    return ()=>{observer.disconnect();sizes.disconnect()};
  }
  init(first=false){
    const row=first&&takeFace&&CardPhysics.stage&&!this.pile&&this.node.parentElement?.classList.contains("spreadRow");
    for(const layer of this.layers){
      // 停着的牌直接用这一态的牌面：名签或整张，由 form 说了算。
      const low=form(this.node,false)==="tab";
      let c=layer.canvas;
      layer.blend.tab=+low;layer.rate.tab=0;
      const tex=decorate(low?tab(layer.key,this.node,layer):this.node.extended?extended(layer.key):face(layer.key),this.node,layer);
      // 摊牌时独占未挂载的静态卡面。首次挂载后画布属于该层，重绘、拖动和归还沿用这个节点。
      if(row&&!layer.depth&&!low&&!this.node.extended&&takeFace(layer.key,tex)){
        c.replaceWith(tex);
        c=layer.canvas=tex;
      }
      CardKit.present.layout.stack.reset(c,low);
      if(c!==tex)CardKit.present.face(c,tex);
      if(layer.depth)dimSheet(c);
      CardKit.present.layout.stack.depth(c,layer.depth);
    }
  }
  refreshFace(){
    if(this.flight||this.destination||this.layers.some(l=>l.canvas.style.width))requestMotion(this);
    else this.init();
  }
  dispose(){
    motions.delete(this);
    for(const l of this.layers)l.canvas.remove();
    if(this.node.motion===this)this.node.motion=null;
  }
  // 整个容器重排只施加平移，继续使用纸张的位姿、速度与阻尼。
  // 受力、触摸或纹理失效会从当下位姿继续完整积分。
  arrange(dx,dy,w){
    if(this.flight||this.destination||reduced)return;
    if(!dx&&!dy)return;
    this.placing=!this.hover&&!this.receiving&&this.layers.every(l=>!l.body.deformed&&!l.body.curl&&!l.canvas.style.width);
    for(const l of this.layers){
      const p=l.pos??={x:2*l.depth,y:-3*l.depth,w,a:.022*l.depth};
      p.x+=clamp(dx,-600,600);p.y+=clamp(dy,-400,400);p.w=w;
    }
    requestMotion(this);
  }
  place(dt,placed){
    let moving=false;
    for(const {body,pos,vel,depth,canvas} of this.layers){
      const x=depth*2,y=-depth*3,a=depth*.022;
      if(!placed)body.resize(pos,vel,{x,y,a,w:pos.w},dt);
      if(Math.abs(pos.x-x)+Math.abs(pos.y-y)+Math.abs(vel.x)+Math.abs(vel.y)<.25){
        Object.assign(pos,{x,y,a});Object.assign(vel,zeroPose());
      }else moving=true;
      CardKit.present.layout.stack.place(canvas,pos);
    }
    this.placing=moving;
    return moving;
  }
  pose(changes){this.placing=false;Object.assign(this,changes);requestMotion(this)}
  fanStep(now,dt,pos,vel,target,width,lift){
    if(this.flight||this.destination)return false;
    const {body,canvas,key}=this.layers[0];
    CardKit.advance(body,pos,vel,target,now,dt,{reduced,lift,u:.5,v:.6,curl:0});
    const height=width*152/112;
    this.fanAngle=pos.a+body.tilt;
    CardKit.present.layout.stack.fan(this.node,width,height,pos,this.fanAngle);
    CardKit.present.draw(canvas.getContext("2d"),face(key),body,0,width,height,Math.ceil(width*2),Math.ceil(height*2),false);
    return body.deformed||Math.abs(body.angle)>.002;
  }
  point(x,y){
    this.placing=false;
    if(this.hoverMotion.sample(x,y))requestMotion(this);
    const r=this.node.getBoundingClientRect();
    this.u=clamp((x-r.left)/r.width,0,1);this.v=clamp((y-r.top)/r.height,0,1);
  }
  refreshState(){
    if(!this.pile&&!reduced){
      for(const {key,body} of this.layers){
        const state=material(key);
        body.load(state);
        body.life(!!state?.revive,performance.now());
      }
    }
    this.pose({});
  }
  strike(direction){
    if(reduced||this.flight||this.destination)return;
    this.layers[0].body.attack(performance.now(),110,direction,0,6);
    this.pose({});
  }
  impact(direction){
    if(reduced||this.flight||this.destination)return;
    this.layers[0].body.hit(performance.now(),direction,0);
    this.pose({});
  }
  travel(dx,dy,angle=0){
    this.placing=false;
    if(reduced)return;
    const w=this.node.offsetWidth;
    for(const l of this.layers)l.pos={x:dx,y:dy,w,a:angle};
    requestMotion(this);
  }
  lift(d){
    const rect=centerRect(this.node.getBoundingClientRect());
    this.point(d.start,d.y);
    if(this.fanAngle!=null)rect.w=this.node.offsetWidth;
    this.runeStyle=d.runeFlight&&!reduced?runeProfile(d.entry):null;
    this.transit=this.runeStyle&&runeTransit?.(d);
    this.flight=d;this.hover=false;this.alignedLanding=false;
    this.node.classList.add("taken");
    CardKit.present.layout.stack.level(this.node,"");
    for(const l of this.layers){
      const p=l.pos||{x:2*l.depth,y:-3*l.depth,w:rect.w,a:.022*l.depth};
      l.pos={...p,x:p.x+rect.x,y:p.y+rect.y,a:p.a+(this.fanAngle||0)};
      l.canvas.classList.add("flying");
      CardKit.present.layout.stack.level(l.canvas,610-l.depth);
      (d.flightRoot||document.body).append(l.canvas);
    }
    requestMotion(this);
  }
  // 从孔内返回的另一张牌沿同一套积分轨迹落位。
  static returnFrom(key,origin,target,point,miniature=true,absorb=true){
    if(reduced)return;
    const node=document.createElement("div");
    const stack=new PaperStack(node,[key]),layer=stack.layers[0];
    layer.pos={x:origin.x,y:origin.y,w:Math.max(origin.w,16),a:0};
    layer.blend.t=+miniature;
    if(origin.socket||point?.socket)stack.runeStyle=runeProfile(key);
    layer.canvas.classList.add("flying");CardKit.present.layout.stack.level(layer.canvas,608);
    document.body.append(layer.canvas);
    stack.land(target,absorb,point);
    if(origin.socket){
      stack.arc=point?.socket?310:370;
      stack.startPoint=origin;
    }
    return stack;
  }
  land(target,absorb=false,point=null){
    this.landingPoint=point;
    this.destination=target;this.absorb=absorb;
    this.flight=null;this.transit=null;this.arrival=performance.now();
    if(!this.alignedLanding)this.time=this.arrival;
    if(target!==this.node&&this.node.isConnected){
      this.node.classList.remove("taken");
      const next=new PaperStack(this.node,this.layers.map(l=>l.key),this.pile);
      if(this.fanAngle==null)next.travel(0,8,.04);else onSettle(this.node);
    }
    requestMotion(this);
  }
  exchange(incoming){
    this.exchangeSide=incoming?1:-1;
    this.exchangeAge=0;
    CardKit.present.layout.stack.level(this.layers[0].canvas,incoming?609:608);
  }
  leaveDetail(canvas){
    CardKit.present.foil(canvas,null);
    this.sheet=canvas;this.sheetStart=performance.now();
  }
  interrupt(){
    const layer=this.layers[0];
    const pose={...layer.pos};
    motions.delete(this);
    for(const l of this.layers)l.canvas.remove();
    if(this.destination===this.node&&this.node.isConnected)this.restoreLayers();
    this.destination?.classList.remove("arriving");
    this.destination=null;
    this.onLanding?.("interrupt");
    return pose;
  }
  restoreLayers(){
    this.node.classList.remove("taken");
    for(const l of this.layers){
      l.pos=null;l.canvas.classList.remove("flying");CardKit.present.layout.stack.reset(l.canvas);
      this.node.prepend(l.canvas);
    }
    this.init();
    onSettle(this.node);
  }
  finishRune(){
    if(!this.runeDone)return;
    const done=this.runeDone;
    this.runeDone=null;
    motions.delete(this);
    for(const l of this.layers)l.canvas.remove();
    this.destination=null;this.landingPoint=null;
    done();
  }
  step(now,placed){
    if(this.runeDone&&!this.destination?.isConnected){this.finishRune();return false}
    const flying=this.flight||this.destination;
    if(!flying&&!this.node.isConnected)return false;
    // 换位中的位置与落位共用同一段时间。首帧仍限制突跳，后续慢帧由 resize 分步追赶。
    const limit=this.exchangeSide&&this.destination&&this.exchangeAge>0 ? .085 : .038;
    const dt=clamp((now-this.time)/1000,.003,limit);this.time=now;
    if(this.placing&&!flying)return this.place(dt,placed);
    const d=this.flight,landing=this.destination;
    // 库存重排可能耗掉整段墙钟时间。落位、纹理交接、淡出共用弹簧实际走过的时间。
    if(this.exchangeSide&&landing)this.exchangeAge+=dt*1000;
    const age=this.exchangeSide?this.exchangeAge:now-this.arrival;
    const anchor=this.landingPoint||(landing?.isConnected?centerRect(landing.getBoundingClientRect()):null);
    // 悬停只保留层级，弯曲与抬升来自最近的指针运动。静止后交还给弹簧。
    const hot=this.receiving||this.hover;
    const activity=this.hoverMotion.strength(now);
    const level=d ? 1 : this.receiving||this.pile&&hot ? .72 : this.hover ? .72*activity : 0;
    const w=d?d.width:anchor?anchor.w:this.node.offsetWidth;
    let moving=!reduced&&!this.pile&&this.hover&&activity>0;
    for(const l of this.layers){
      const {body,vel,depth,canvas}=l;
      const spread=!flying&&hot?2.6:1;
      const dest={x:depth*2*spread+this.shift,y:-depth*3*spread-level*6+(this.rise||0),w,a:depth*.022*spread};
      if(this.yieldPose&&!flying)Object.assign(dest,this.yieldPose);
      const pass=d&&this.transit?.(now,dt);
      const snap=pass?pass.snap:d?.snap;
      const icon=+(!!snap||!!(landing&&this.landingPoint?.socket));
      const mixGoal=!icon&&pass?.crossing ? .34 : icon;
      const style=flying&&this.runeStyle;
      const morphRate=style?(icon?style.inRate:style.outRate):1;
      if(d?.tablePose)Object.assign(dest,d.tablePose);
      else if(snap)Object.assign(dest,{x:snap.x,y:snap.y,w:snap.w,a:0});
      else if(d){
        dest.x+=d.x+(.5-this.u)*w;
        dest.y+=d.pointerY+(.5-this.v)*w*152/112-(d.touch?37:0);
      }else if(anchor){
        dest.x+=anchor.x;dest.y+=anchor.y;
        if(this.absorb&&!this.runeDone){dest.w=Math.min(w*.76,80);dest.y-=3}
      }
      if(pass&&!snap){
        if(pass.crossing)dest.w=Math.min(dest.w,55);
        style.pose?.(dest,Math.sin(Math.min(1,pass.age/185)*Math.PI),pass.age);
      }
      const p=l.pos??={x:2*depth,y:-3*depth,w,a:depth*.022};
      const long=+!!(d?d.target?.type==="deploy"||(!d.tablePose&&d.field):landing?landing.extended:this.node.extended);
      const low=+(form(landing?.motion?landing:this.node,!!d)==="tab");
      let shape,projected;
      if(CardPhysics.stage){
        const {blend,rate}=l,arc=this.arc&&anchor,start=this.startPoint;
        shape=[reduced?-1:dt*morphRate,blend.t,rate.t,reduced?icon:mixGoal,blend.long,rate.long,long,
          blend.tab,rate.tab,low,fieldHeight,tabRatio,age||0,landing?this.exchangeSide||0:0,+!!this.absorb,w,
          this.exchangeSide&&this.sheet?this.sheet.height/this.sheet.width:0,
          arc?clamp((now-this.arrival)/this.arc,0,1):-1,start?.x??0,start?.y??0,start?.w??0,
          anchor?.x??0,anchor?.y??0,anchor?.w??0];
      }
      // 整叠共用刚体位移。只有层间距参与摊开，纸张不受抓取力。
      if(this.pile){
        if(reduced)Object.assign(p,dest);
        else body.resize(p,vel,dest,dt*(d?1.48:1));
      }else projected=CardKit.advance(body,p,vel,dest,now,dt*(d&&!d.tablePose?1.48:1),{
        reduced,lift:level,u:this.u,v:this.v,curl:d?0:level*.45,held:!!d,widthRate:morphRate,shape
      });
      const pad=10;
      let mix,elongation,lowness,width,whole,height;
      if(shape){
        // 静态牌堆与减弱动效不走纸张积分，形态和归还路径仍取自同一原生组件。
        projected??=CardPhysics.stage.solve(0,"shape",shape.concat(body.material.mass,body.material.loss,p.x,p.y,p.w));
        [l.blend.t,l.rate.t,l.blend.long,l.rate.long,l.blend.tab,l.rate.tab,
          p.x,p.y,p.w,this.exchangeOffset,mix,elongation,lowness,width,whole,height]=projected;
      }else{
        // 退回的符文沿弧线落向原槽或符文栏。拖动层仍使用纸张弹簧。
        if(this.arc&&anchor){
          const t=clamp((now-this.arrival)/this.arc,0,1),s=t*t*(3-2*t);
          const start=this.startPoint,h=Math.sin(t*Math.PI);
          p.x=start.x+(anchor.x-start.x)*s-Math.min(32,Math.max(0,start.x-21))*h;
          p.y=start.y+(anchor.y-start.y)*s;
          p.w=start.w+(anchor.w-start.w)*s;
        }
        if(this.exchangeSide&&landing){
          const u=clamp(age/(this.absorb?265:315),0,1);
          // 两条弧线只改变绘制位置，不向物理弹簧累积偏移。
          this.exchangeOffset=this.exchangeSide*Math.sin(Math.PI*u)*Math.min(21,w*.22);
        }
        if(reduced)Object.assign(l.blend,{t:icon,long,tab:low});
        else body.resize(l.blend,l.rate,{t:mixGoal,long,tab:low},dt*morphRate);
        if(Math.abs(l.blend.tab-low)<.004&&Math.abs(l.rate.tab)<.1){l.blend.tab=low;l.rate.tab=0}
        if(Math.abs(l.blend.long-long)<.002&&Math.abs(l.rate.long)<.08){l.blend.long=long;l.rate.long=0}
        if(Math.abs(l.blend.t-mixGoal)<.002&&Math.abs(l.rate.t)<.08){l.blend.t=mixGoal;l.rate.t=0}
        mix=clamp(l.blend.t,0,1);
        elongation=clamp(l.blend.long,0,1);
        lowness=clamp(l.blend.tab,0,1)*(1-mix);
        // 名签和整张上沿对齐，往下长。画布按整张的大小开，中途不改尺寸。
        width=Math.max(1,p.w);
        const ratio=1+(1-mix)*(40/112+elongation*(fieldHeight/144-152/112));
        const unfold=this.exchangeSide&&this.sheet?clamp(1-age/120,0,1):0;
        whole=width*(unfold?ratio+(this.sheet.height/this.sheet.width-ratio)*unfold:ratio);
        height=whole+(width*tabRatio-whole)*lowness;
      }
      const front=decorate(lowness?tab(l.key,this.node,l,1-lowness):face(l.key),this.node,l);
      const base=elongation?CardKit.mix(l.shape,front,extended(l.key),elongation):front;
      let texture=mix?CardKit.mix(l,base,mini(l.key),mix):base;
      // 详情返回时沿用离场画面，随牌宽缩小再交给小牌纹理。
      if(this.sheet){
        const t=clamp((this.exchangeSide?age:now-this.sheetStart)/120,0,1);
        texture=CardKit.mix(l.rise,this.sheet,texture,t);
        if(t===1)this.sheet=null;
      }
      moving||=l.blend.t!==mixGoal||l.blend.long!==long||l.blend.tab!==low;
      const dense=density(front,width);
      const ox=(flying?p.x-width/2:p.x+(this.node.offsetWidth-width)/2)+body.motion.x;
      const oy=flying?p.y-whole/2-(this.exchangeOffset||0):p.y+(this.node.offsetHeight-whole)/2+body.motion.y;
      const aligned=d?.tablePose||landing&&this.alignedLanding;
      CardKit.present.layout.stack.flight(canvas,width,whole,pad,ox,oy,p.a,body,aligned,mix,this,now,landing,age);
      CardKit.present.draw(canvas.getContext("2d"),texture,body,pad,width,height,Math.ceil((width+pad*2)*dense),Math.ceil((whole+pad*2)*dense),false,dense);
      if(depth&&canvas.parentNode===this.node){CardKit.present.drain();dimSheet(canvas)}
      moving||=!reduced&&(body.pending.length>0||Math.abs(body.motion.x)+Math.abs(body.motion.vx)+Math.abs(body.motion.vy)+Math.abs(body.motion.y-3*body.motion.rest)>.1);
      moving||=Object.keys(dest).some(k=>Math.abs(p[k]-dest[k])>.035||Math.abs(vel[k])>.2)||!this.pile&&(body.deformed||(level===0&&Math.abs(body.curl)>.002)||Math.abs(body.lift-level)>.002||Math.abs(body.angle)>.002);
    }
    if(landing&&(reduced||age>(this.arc||(this.absorb?(this.exchangeSide?265:195):315)))){
      this.onLanding?.("settle");
      if(this.runeDone){this.finishRune();return false}
      for(const l of this.layers)l.canvas.remove();
      this.destination=null;this.landingPoint=null;
      if(landing===this.node&&this.node.isConnected){
        this.restoreLayers();
      }
      if(landing.motion&&landing!==this.node&&landing.isConnected){
        const other=landing.motion;
        if(!this.absorb&&landing.classList.contains("arriving")){
          motions.delete(other);
          for(const l of other.layers)l.canvas.remove();
          this.exchangeSide=this.exchangeOffset=0;
          this.node=landing;landing.motion=this;
          for(const l of this.layers){
            l.pos=null;l.canvas.classList.remove("flying");CardKit.present.layout.stack.reset(l.canvas);
            landing.prepend(l.canvas);
          }
          this.init();landing.classList.remove("arriving");
          this.pose({hover:false,shift:0});
          return false;
        }
        if(other.pile)other.travel(0,4,.018);
        else{other.layers[0].body.inertia(0,115,.5,.8);requestMotion(other)}
      }
      return false;
    }
    return !!flying||!reduced&&moving;
  }
}

return PaperStack;
}

// 布局只读容器的静止坐标，让位的位移与单张纸的弯曲分别积分。
function createSpread({machine,pileMotion,render,blocked,hidePreview,singleRow,topInset=()=>0,bottomInset=()=>0,hostFor=(parent,single)=>single?parent:parent.parentElement,inset=()=>0}){
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  let active,timer,leave,candidate,finishFold;
  // 与定稿牌桌的 cubic-bezier(.22,.69,.31,1) 共用时间曲线。
  function ease(t){
    let lo=0,hi=1;
    for(let i=0;i<12;i++){
      const u=(lo+hi)/2,v=1-u;
      if(u*(.66*v*v+.93*v*u+u*u)<t)lo=u;else hi=u;
    }
    return 1-(1-hi)**2*(1-.07*hi);
  }
  const rest=new WeakMap(),tracks=new Map(),spring=CardKit.body({});
  let frame=0,last=0;
  function move(el,x=0,y=0,s=1,a=0,initial){
    const t=tracks.get(el)||{el,pos:initial||rest.get(el)||{x:0,y:0,s:1,a:0},vel:{x:0,y:0,s:0,a:0}};
    if(el.parentElement?.tablePile){
      t.from={...t.pos};t.start=performance.now();
      t.duration=el.parentElement.classList.contains("folding")?200:235;
      if(initial)CardKit.present.layout.stack.offset(el,initial);
    }
    t.target={x,y,s,a};tracks.set(el,t);
    if(!frame){last=performance.now();frame=CardKit.present.frame(step)}
  }
  function step(now){
    frame=0;
    // resize 内部按 180 Hz 细分，低帧率下也按经过的时间追上落点。
    const dt=clamp((now-last)/1000,.004,.10);last=now;
    const batched=!reduced&&CardPhysics.stage;
    if(batched){
      const values=[dt*.71,spring.material.mass,spring.material.loss],pending=[];
      for(const [el,t] of tracks){
        if(!el.isConnected||t.from)continue;
        for(const k of Object.keys(t.pos)){
          if(t.pos[k]===t.target[k]&&t.vel[k]===0)continue;
          values.push(t.pos[k],t.vel[k],t.target[k]);
          pending.push([t,k]);
        }
      }
      if(pending.length){
        const out=batched.solve(0,"tracks",values);
        let i=0;
        for(const [t,k] of pending){t.pos[k]=out[i++];t.vel[k]=out[i++]}
      }
    }
    for(const [el,t] of tracks){
      if(!el.isConnected){tracks.delete(el);continue}
      const {pos,vel,target}=t;
      const progress=t.from?clamp((now-t.start)/t.duration,0,1):0;
      if(t.from){
        const e=ease(progress);
        for(const k of Object.keys(target))pos[k]=t.from[k]+(target[k]-t.from[k])*e;
      }else if(!reduced&&!batched)spring.resize(pos,vel,target,dt*.71);
      const done=reduced||(t.from?progress===1:Object.keys(pos).every(k=>Math.abs(pos[k]-target[k])<.001&&Math.abs(vel[k])<.04));
      if(done){Object.assign(pos,target);rest.set(el,pos);tracks.delete(el)}
      CardKit.present.layout.stack.offset(el,pos);
    }
    if(tracks.size)frame=CardKit.present.frame(step);
  }
  function close(immediate=false,keepCapture=false){
    machine?.send("close");
    unmount(immediate,keepCapture);
  }
  function unmount(immediate=false,keepCapture=false){
    candidate=null;clearTimeout(timer);clearTimeout(leave);
    const a=active;active=null;
    if(!a)return;
    const {row,base,neighbors}=a;
    a.observer.disconnect();
    hidePreview();
    for(const n of neighbors){
      n.classList.remove("yielding");
      if(immediate||reduced){tracks.delete(n);CardKit.present.layout.stack.offset(n)}
      else move(n);
    }
    base.classList.remove("spreadBase");
    const label=base.querySelector("span");
    if(label)CardKit.present.layout.stack.resetLabel(label);
    if(!base.motion.flight)base.motion.pose({hover:false});
    if(row.tablePile)pileMotion.send("close");
    let timeout,finished=false;
    const finish=()=>{
      if(finished)return;
      finished=true;CardKit.present.cancel(timeout);
      if(row.tablePile){finishFold=null;pileMotion.send("settle")}
      for(const n of row.children)tracks.delete(n);
      if(keepCapture)row.hidden=true;else row.remove();
      if(!active||active.base!==base)base.classList.remove("unpacked");
    };
    if(immediate||reduced||!base.isConnected||(blocked()&&!keepCapture)){finish();return}
    row.classList.add("folding");
    for(const n of row.children){
      if(n.motion.flight||n.motion.destination)continue;
      n.motion.pose({hover:false});
      move(n,n.origin.x+row.scrollLeft,n.origin.y+row.scrollTop,n.origin.s,n.origin.a);
    }
    if(row.tablePile)finishFold=finish;
    timeout=CardKit.present.hold(row.tablePile?"pileClose":"rowClose",finish);
  }
  function schedule(){
    if(active?.locked)return;
    candidate=null;
    clearTimeout(timer);clearTimeout(leave);
    leave=setTimeout(()=>{if(!blocked())close()},145);
  }
  function open(base,duringDrag=false,branch=null){
    if(!base.isConnected||!(branch?.group||base.group)?.keys.length||(!duringDrag&&blocked())||active?.base===base)return;
    // 预热着的牌堆走 warm → open 这一条边，不先合上。
    if(active||!["closed","warm"].includes(machine?.state??"closed"))close(true);else unmount(true);
    if(machine&&!machine.send("open"))return;
    mount(base,branch);
  }
  function mount(base,branch){
    finishFold?.();
    hidePreview();
    const parent=base.parentElement,single=singleRow(parent,branch);
    const host=hostFor(parent,single,branch);
    const row=document.createElement("section");
    row.className="spreadRow";host.append(row);
    const observer=new ResizeObserver(()=>layout());
    active={base,row,neighbors:[],branch,host,single,observer};
    render(row,base,branch);
    if(!row.children.length){close(true);return}
    row.tablePile=!!pileMotion&&machine.state==="open";
    if(row.tablePile){
      pileMotion.send("open");
      const arrive=()=>{if(active?.row===row&&pileMotion.state==="opening")pileMotion.send("arrive")};
      if(reduced)arrive();else CardKit.present.hold("pileOpen",arrive);
    }
    base.classList.add("spreadBase","unpacked");
    layout();
    observer.observe(host);
    row.onpointerenter=()=>clearTimeout(leave);
    row.onpointerleave=e=>{if(e.pointerType==="mouse")schedule()};
    row.onwheel=e=>{
      e.preventDefault();
      const x=e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX,y=e.shiftKey?0:e.deltaY;
      const {panX:horizontal,panY:vertical}=row;
      row.scrollBy(horizontal?x+(vertical?0:y):0,vertical?y+(horizontal?0:x):0);
      hidePreview();
    };
    row.onpointerdown=e=>{
      if(e.target!==row||e.button)return;
      const {clientX:x,clientY:y,pointerId:id}=e,left=row.scrollLeft,top=row.scrollTop;
      row.setPointerCapture(id);
      row.onpointermove=ev=>{if(row.hasPointerCapture(id))row.scrollTo(row.panX?left+x-ev.clientX:0,row.panY?top+y-ev.clientY:0)};
      row.onlostpointercapture=()=>row.onpointermove=null;
    };
    row.onscroll=hidePreview;
  }
  function layout(){
    if(!active)return;
    const {row,base,host,single,neighbors}=active;
    if(!base.isConnected){close(true);return}
    // 从详情提牌时冻结候选行的布局，不能用已隐藏的详情框重新测量。
    if(row.hidden)return;
    const bounds=host.getBoundingClientRect(),b=base.getBoundingClientRect();
    const cx=b.left+b.width/2-bounds.left,cy=b.top+b.height/2-bounds.top;
    const peers=single?[...host.children].filter(n=>n.matches(".tile")):[];
    const nodes=[...row.children],at=peers.indexOf(base),count=nodes.length;
    const selected=nodes.flatMap((n,i)=>n.classList.contains("selected")?[i]:[]);
    const above=single?0:topInset(base);
    const shape=row.tablePile?tableSpreadGeometry(host.clientWidth,host.clientHeight-above-bottomInset(base),cx,cy-above,count,single,b.top-bounds.top):
      spreadGeometry({width:host.clientWidth,height:Math.max(1,host.clientHeight-above-bottomInset(base)),cx,cy:cy-above,
      cardWidth:base.offsetWidth,count,single,selected,left:at,right:peers.length-at-1,inset:single?0:inset()});
    const {rect:r,w,h,cards}=shape,prev=active.shape;
    r.y+=above;
    const priorX=row.scrollLeft,priorY=row.scrollTop;
    const fromRight=prev?Math.max(0,prev.overflow-priorX)/prev.pitch:0;
    active.shape=shape;
    row.panX=shape.panX;row.panY=shape.panY;
    row.classList.toggle("pannable",row.panX||row.panY);
    row.classList.toggle("rail",shape.rail);
    CardKit.present.layout.stack.spread(row,host,r,w,h,shape,cards);
    for(const [i,n] of nodes.entries()){
      const c=cards[i];
      CardKit.present.layout.stack.cell(n,c);
      const depth=row.tablePile?Math.min(i,4):0;
      n.origin={x:cx-r.x-c.x-w/2+2*depth,y:cy-r.y-c.y-h/2-3*depth,
        s:(row.tablePile?base.offsetWidth:b.width)/w,a:depth*.022+(row.tablePile?base.motion.fanAngle||0:0)};
      const raised=n.classList.contains("foremost")?7:n.classList.contains("selected")?4:0;
      const prior=prev?.cards[i];
      CardKit.present.layout.stack.order(n,raised?count+raised:count-i);
      const shifted=prior&&(prior.x!==c.x||prior.y!==c.y||prev.w!==w||prev.rect.x!==r.x||prev.rect.y!==r.y);
      if(shifted){
        const pos=tracks.get(n)?.pos||rest.get(n);
        if(pos){
          pos.x+=prior.x-c.x+prev.rect.x-r.x+(prev.w-w)/2;
          pos.y+=prior.y-c.y+prev.rect.y-r.y+(prev.h-h)/2;
          pos.s*=prev.w/w;
        }
      }
      if(!prev||shifted||raised!==n.raised){
        move(n,0,c.dy-raised,1,raised?0:c.a,prev?undefined:{...n.origin});
        n.raised=raised;
      }
    }
    let scrollX=clamp(shape.overflow-fromRight*shape.pitch,0,shape.overflow);
    let scrollY=prev?priorY/prev.stride*shape.stride:0;
    const top=row.querySelector(".foremost");
    // 只在换牌或可视空间改变时保证可抓，允许用户随后自由拨动。
    if(top&&(top!==active.top||prev?.rect.h!==r.h||prev?.rect.w!==r.w)){
      const reveal=(offset,pos,size,window)=>Math.min(pos-8,Math.max(offset,pos+size+8-window));
      scrollX=reveal(scrollX,top.offsetLeft,w,row.clientWidth);
      if(shape.rail&&prev?.rail&&top!==active.top){
        scrollX=clamp(top.offsetLeft+w/2-row.clientWidth/2,0,shape.overflow);
      }
      scrollY=reveal(scrollY,top.offsetTop,h,row.clientHeight);
    }
    active.top=top;

    row.scrollTo(row.panX?scrollX:0,row.panY?scrollY:0);
    if(prev&&!reduced){
      const dx=row.scrollLeft-priorX,dy=row.scrollTop-priorY;
      if(dx||dy)for(const [i,n] of nodes.entries()){
        const c=cards[i];
        move(n,0,c.dy-n.raised,1,n.raised?0:c.a);
        const {pos}=tracks.get(n);
        pos.x+=dx;pos.y+=dy;
      }
    }
    // 从堆的内缘向外数，避免把首张牌推向整条容器最左侧。
    for(const [i,n] of peers.entries()){
      if(n===base)continue;
      const sign=i<at?-1:1,rank=Math.abs(i-at)-1;
      const edge=sign<0?r.x:r.x+r.w;
      const available=sign<0?edge:bounds.width-edge;
      const spacing=Math.min(w+7,Math.max(0,available-w)/Math.max(1,(sign<0?at:peers.length-at-1)-1));
      const dest=edge+sign*(Math.min(available/2,w/2)+rank*spacing);
      if(!neighbors.includes(n))neighbors.push(n);
      n.classList.add("yielding");
      move(n,dest-(n.offsetLeft-host.scrollLeft+n.offsetWidth/2),0,Math.min(1,available/w));
    }
  }
  function hover(base){
    if(active?.locked||candidate===base)return;
    candidate=base;
    clearTimeout(timer);clearTimeout(leave);
    if(active?.base===base)return;
    if(active)close();
    // 悬停只预热。摊开由点击，或拖着牌停住（决策表 dwell）触发。
    machine?.send("hover");
  }
  // Called after an atomic transition. Never send a second open/close event.
  function present(base,branch){
    unmount(true);
    mount(base,branch);
    if(active)active.locked=true;
  }
  function snapshot(){
    return active?{row:active.row,base:active.base,branch:active.branch,parents:active.parents?.slice(),
      locked:active.locked,x:active.row.scrollLeft,y:active.row.scrollTop}:null;
  }
  function restore(saved){
    present(saved.base,saved.branch);
    if(!active)return;
    active.parents=saved.parents;active.locked=saved.locked;
    active.row.scrollTo(saved.x,saved.y);
  }
  function reconcile(){
    if(machine?.state==="closed"&&active)unmount();
  }
  function toggle(base,branch=null){
    const previous=branch&&active?.base===base?[...(active.parents||[]),active.branch]:[];
    if(active?.base===base){
      if(!branch&&active.locked){close();return}
      if(!branch){active.locked=true;clearTimeout(leave);return}
      close(true);
    }
    open(base,false,branch);
    if(active){active.locked=true;active.parents=previous}
  }
  function back(){
    if(!active)return false;
    const {base,parents}=active;
    if(!parents?.length){close();return true}
    const branch=parents.pop();
    close(true);open(base,false,branch);
    if(active){active.locked=true;active.parents=parents}
    return true;
  }
  function pin(node){
    if(active?.row.contains(node)){active.locked=true;clearTimeout(leave)}
  }
  return {present,snapshot,restore,reconcile,toggle,back,layout,pin,get active(){return !!active},get locked(){return !!active?.locked},open,hover,close,schedule,warms:node=>candidate===node,cancelHover:()=>{if(!active)machine?.send("close");candidate=null;clearTimeout(timer)},owns:node=>active?.base===node||!!active?.row.contains(node)};
}
