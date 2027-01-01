// 只传递数值姿态和待处理的冲量。线序对应 paper.gd 的 advance 和 step。
function godotPaper(Body,stage){
  const motion=["x","y","vx","vy","rest","sink","sinkV","drive","shock","wake"];
  return class GodotPaper extends Body {
    get deformed(){return this.leafBent??super.deformed}
    get actorId(){return this.key??=stage.body(this)}
    // 超出设备绘制范围或失去图形上下文，仍沿用卡牌本拍的原生曲线。
    profile(w){
      const coords=stage.solve(this.actorId,"profile",[w]);
      return this.nodes.map((_,i)=>({x:coords[2*i],y:coords[2*i+1]}));
    }
    inertia(ax,ay,u,v){
      stage.solve(this.actorId,"inertia",[ax,ay,u,v]);
    }
    resize(p,v,goal,dt,rate=1){
      const {mass,loss}=this.material;
      const axes=Object.keys(p),input=[dt,mass,loss];
      if(axes.every(k=>p[k]===goal[k]&&v[k]===0))return;
      for(const k of axes)input.push(p[k],v[k],goal[k],k==="w"?rate:1);
      const output=stage.solve(0,"resize",input);
      for(let i=0;i<axes.length;i++){
        p[axes[i]]=output[2*i];v[axes[i]]=output[2*i+1];
      }
    }
    // 同一拍先更新目标位置，再将真实位移交给纸张。材质在两次求解之间推进。
    stride(p,vel,goal,dt,rate,now,up,u,v,curl,held,shape){
      const input=[dt,this.material.mass,this.material.loss];
      for(const k of ["x","y","w","a"])input.push(p[k],vel[k],goal[k],k==="w"?rate:1);
      const out=this.step(now,up,u,v,0,0,curl,held,input,shape);
      let index=out.length-(shape?24:8);
      for(const k of ["x","y","w","a"]){p[k]=out[index++];vel[k]=out[index++]}
      if(shape)return out.subarray(index);
    }
    step(now,up,u,v,dx=0,dy=0,curl=0,held=0,move=null,shape=null){
      const dt=this.advanceMaterial(now);
      const m=this.material,q=this.motion;
      const data=[now,dt,+up,u,v,dx,dy,curl,+held,
        this.u,this.v,m.mass,m.loss,m.rigidity,m.damping,this.forceX,this.forceY,
        ...motion.map(k=>q[k]),+q.free];
      const out=shape?stage.solve(this.actorId,"transport",shape.concat(move,data),this.pending)
        :move?stage.solve(this.actorId,"stride",move.concat(data),this.pending)
        :stage.solve(this.actorId,"step",data,this.pending);
      [this.u,this.v,this.angle,this.lift,this.curl,this.grip]=out;
      this.pending.splice(0,this.pending.length-out[6]);
      let offset=7;
      for(const k of motion)q[k]=out[offset++];
      q.free=!!out[offset++];
      for(let i=0;i<this.nodes.length;i++){
        this.nodes[i].x=out[offset+i];this.nodes[i].y=out[offset+this.nodes.length+i];
      }
      return out;
    }
  }
}
