  // 只读取状态和外力。无 DOM、画布、指针事件或游戏命令，时间单位为毫秒。
  const CardPhysics=(()=>{
    const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
    const properties=["mass","rigidity","loss","damping","frost"];
    // 冰痕逐层积累，冻结拍提供饱和覆盖。视觉材料量不反写玩法层数。
    function material(unit) {
      const layers=Math.max(0,unit?.st?.ice||0);
      const frost=Math.max(clamp(unit?.stun||0,0,1),layers/(layers+2));
      const mass=1+1.8*frost,rigidity=1+23*frost*frost;
      return {mass,rigidity,loss:Math.sqrt(mass),damping:Math.sqrt(mass*rigidity),frost};
    }
    const N=18;
    class Body {
      constructor(status,now=performance.now()) {
        this.nodes=Array.from({length:N+1},(_,i)=>({u:i/N,x:0,y:0,vx:0,vy:0}));
        this.time=now;
        this.material=material(status);
        this.target=this.material;
        this.angle=this.spin=0;
        this.down=!!(status?.revive>0);
        this.pending=[];
        this.forceX=this.forceY=0;
        this.motion={x:0,y:this.down?3:0,vx:0,vy:0,rest:+this.down,sink:+this.down,sinkV:0,drive:0,shock:0,wake:0,free:false};
        this.lift=this.speed=this.vx=this.vy=0;
        this.u=this.v=.5;
        this.curl=this.curlSpeed=this.grip=this.gripSpeed=0;
      }
      load(status) { this.target=material(status); }
      // 事件只投递冲量，单位 px/s。时间戳用于与实际命中同步，不覆盖上一击留下的速度。
      impulse(at,x,y,spin=0,kind="") {
        this.pending.push({at,x,y,spin,kind});
        this.pending.sort((a,b)=>a.at-b.at);
      }
      attack(now,hit,ux,uy,reach) {
        const wind=hit*.36;
        this.impulse(now,-ux*reach*5,-uy*reach*5,-ux*2);
        this.impulse(now+wind,ux*reach*37,uy*reach*37,ux*3,"attack");
        this.impulse(now+hit,-ux*reach*9,-uy*reach*9,-ux*2);
      }
      hit(at,ux,uy) {
        this.impulse(at,ux*225,uy*225,ux*3+uy*1.4,"hit");
      }
      life(down,now,detach=false) {
        if(this.down===down && !detach) return;
        this.down=down;
        const contact=this.pending.find(e=>e.kind==="hit");
        const at=Math.max(now,contact?.at||0);
        this.impulse(at,0,down?190:-340,down?3:-2,detach?"fall":down?"down":"rise");
      }
      integrate(now,h) {
        const m=this.material, q=this.motion;
        const oldX=q.vx,oldY=q.vy;
        while(this.pending.length && this.pending[0].at<=now) {
          const e=this.pending.shift();
          if(e.kind==="down"||e.kind==="fall") q.rest=1;
          if(e.kind==="fall") q.free=true;
          if(e.kind==="rise") q.rest=0;
          if(now-e.at>600) continue;
          q.vx+=e.x/m.mass;q.vy+=e.y/m.mass;
          this.spin+=e.spin/m.mass;
          if(e.kind==="attack") q.drive=1;
          if(e.kind==="hit") q.shock=1;
          if(e.kind==="rise") q.wake=1;
        }
        const k=340,c=25*m.loss;
        q.vx=clamp(q.vx,-1350,1350);q.vy=clamp(q.vy,-1350,1350);
        q.vx+=(this.forceX-k*q.x-c*q.vx)*h/m.mass;
        q.vy+=(q.free ? 290-7*q.vy/m.mass : (this.forceY+k*(q.rest*3-q.y)-c*q.vy)/m.mass)*h;
        q.x+=q.vx*h;q.y+=q.vy*h;
        q.sinkV+=(360*(q.rest-q.sink)-28*m.loss*q.sinkV)*h/m.mass;
        q.sink+=q.sinkV*h;
        q.shock*=Math.exp(-14*h/m.loss);
        q.drive*=Math.exp(-10*h/m.loss);
        q.wake*=Math.exp(-6*h/m.loss);
        // 同一加速度驱动抓点两侧的薄片。运动冲量来自战斗或指针，节点不区分来源。
        this.inertia(q.vx-oldX,q.vy-oldY,.5,.5);
      }
      inertia(ax,ay,u,v) {
        this.spin+=((.5-v)*ax-(.5-u)*ay)*.013;
        for(const p of this.nodes) {
          const arm=p.u-u, free=Math.min(1,arm*arm*3.5);
          p.vx-=free*ax*.19;
          p.vy-=free*ay*.34;
        }
      }
      pose(f) {
        const q=this.motion;
        f.dx=q.x;f.dy=q.y;f.rot=this.tilt;
        f.lk=Math.min(1,q.drive*Math.hypot(q.x,q.y)/12*2);
        f.hk=q.shock;f.wake=q.wake;f.sink=clamp(q.sink,0,1);
        f.sc=1+.06*f.lk-.09*f.sink+.045*q.wake;
      }
      get zoom(){return 1+.08*this.lift;}
      get tilt(){return (this.u-.5)*.018*this.curl+.16*Math.tanh(this.angle/.16);}
      advanceMaterial(now) {
        const dt=clamp((now-this.time)/1000,.001,.035);
        this.time=now;
        const m=this.material;
        const mix=1-Math.exp(-dt*14);
        for(const k of properties) m[k]+=(this.target[k]-m[k])*mix;
        return dt;
      }
      step(now,up,u,v,dx=0,dy=0,curl=0,held=0) {
        const dt=this.advanceMaterial(now),m=this.material;
        // 抓点速度发生改变时，材料保持原来的世界速度。匀速、刹车与反向共用同一组方程。
        const vx=clamp(dx/dt,-1500,1500),vy=clamp(dy/dt,-1500,1500);
        const ax=vx-this.vx,ay=vy-this.vy;
        this.inertia(ax,ay,u,v);
        this.vx=vx; this.vy=vy;
        const steps=Math.ceil(dt*240), h=dt/steps;
        for(let i=0;i<steps;i++) {
          this.integrate(now-(steps-1-i)*h*1000,h);
          this.spin-= (350*this.angle+26*m.loss*this.spin)*h/m.mass;
          this.angle+=this.spin*h;
          this.speed+=((up-this.lift)*630-39*m.loss*this.speed)*h/m.mass;
          this.lift+=this.speed*h;
          this.curlSpeed+=(520*(curl-m.rigidity*this.curl)-38*m.damping*this.curlSpeed)*h/m.mass;
          this.curl+=this.curlSpeed*h;
          this.gripSpeed+=((held-this.grip)*1500-65*this.gripSpeed)*h;
          this.grip+=this.gripSpeed*h;
          this.u+=(u-this.u)*h*21; this.v+=(v-this.v)*h*21;
          for(let j=0;j<=N;j++) {
            const p=this.nodes[j], a=this.nodes[j-1]||p, b=this.nodes[j+1]||p;
            const stiffness=440+950*Math.exp(-90*(p.u-u)**2);
            const spring=m.rigidity/m.mass, damping=24*m.damping/m.mass;
            p.vx+=(spring*(1100*(a.x+b.x-2*p.x)-stiffness*p.x)-damping*p.vx)*h;
            p.vy+=(spring*(1100*(a.y+b.y-2*p.y)-stiffness*p.y)-damping*p.vy)*h;
          }
          for(const p of this.nodes) { p.x+=p.vx*h; p.y+=p.vy*h; }
        }
      }
      // 容器给出目标尺寸，材料决定接近它的过程。宽高变化不拉伸图像。
      resize(size,speed,target,dt,widthRate=1) {
        const {mass,loss}=this.material;
        const steps=Math.ceil(dt*180);
        for(const key in size) {
          // 变形速度只影响牌宽，不改变抓点轨迹或落位时钟。
          const scaled=key==="w"&&widthRate!==1;
          const n=scaled?Math.ceil(dt*widthRate*180):steps;
          const h=scaled?dt*widthRate/n:dt/steps;
          for(let i=0;i<n;i++){
            speed[key]+=((target[key]-size[key])*720-speed[key]*43*loss)*h/mass;
            size[key]+=speed[key]*h;
          }
        }
      }
      // 抓点落下时保留释放速度。临界阻尼的解析解，不依赖显示帧率。
      released(start,velocity,end,seconds) {
        const rate=34/Math.sqrt(this.material.mass);
        return end+((start-end)*(1+rate*seconds)+velocity*seconds)*Math.exp(-rate*seconds);
      }
      get deformed() {return this.nodes.some(p=>Math.abs(p.x)+Math.abs(p.y)>.12);}
      profile(w) {
        let last=-Infinity;
        return this.nodes.map(p=>{
          const lag=5*Math.tanh(p.x/5),bend=9*Math.tanh(p.y/9);
          const x=Math.max(last+w/N*.35,p.u*w+lag);
          last=x;
          return {x,y:bend+lag*(p.u-this.u)*1.45};
        });
      }
    }

    const stage=typeof godotPaper==="function"&&window.parent.TowerStage?.active?window.parent.TowerStage:null;
    return {Body:stage?godotPaper(Body,stage):Body,material,segments:N,stage};
  })();
