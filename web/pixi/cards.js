// 共用一个 WebGL 场景。输入、位姿与生命周期由 CardKit 持有。
const cardGPU=(()=>{
  const stats={mode:"starting",direct:0,inPlace:0,blits:0,meshes:0,faces:0,bends:0,particles:0,uploads:0,reuse:0,hits:0,foils:0,reason:""};
  const vertex=`
    in vec2 aPosition;
    in vec2 aUV;
    out vec2 uv;
    void main(){
      uv=aUV;
      gl_Position=vec4(aPosition,0.,1.);
    }`;
  const fragment=`
    in vec2 uv;
    uniform sampler2D uPaper;
    uniform float uPhase;

    out vec4 finalColor;
    void main(){
      vec4 c=texture(uPaper,uv);
      if(uPhase>=0.){
        vec2 p=floor(uv*vec2(160.,224.))/vec2(160.,224.);
        float edge=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
        float rim=1.-smoothstep(.007,.023,edge);
        float art=smoothstep(.13,.26,p.y)*(1.-smoothstep(.41,.48,p.y))*smoothstep(.12,.52,p.x);
        float d=p.x+.56*p.y-uPhase*2.+.22;
        float beam=1.-smoothstep(.0,.22,abs(d));
        float glint=1.-smoothstep(.0,.024,abs(d));
        vec3 hue=.52+.48*cos(vec3(0.,2.1,4.2)+14.*d+5.*p.y);
        float mask=max(art*.72,rim);
        vec3 light=mask*(beam*(.10+.42*hue)+.22*glint);
        c.rgb=c.a*light;
        c.a=max(c.r,max(c.g,c.b));
      }
      finalColor=c;
    }`;
  // 一个 WebGL 上下文。各牌沿用自身节点的层级、裁切、透明度和交接时机。
  const active=new Map(),flights=new Set(),cache=new Map(),sparks=[];
  let local,buffer,dots,observer;
  function drop(node){
    active.get(node)?.remove();
    active.delete(node);
  }
  function disable(reason){
    stats.mode="canvas";stats.reason=String(reason);
    window.removeEventListener("resize",flush);observer?.disconnect();buffer?.remove();
    for(const v of cache.values())release(v);
    cache.clear();
    for(const node of active.keys())drop(node);
    for(const node of flights)node.classList.remove("pixiOwner");
    flights.clear();
  }
  async function init(){
    try{
      buffer=document.createElement("canvas");
      buffer.id="pixiCards";buffer.hidden=true;
      buffer.addEventListener("webglcontextlost",()=>disable("context lost"));
      local=new PIXI.WebGLRenderer();
      await local.init({canvas:buffer,width:320,height:448,resolution:1,backgroundAlpha:0,antialias:false,events:false});
      dots=new PIXI.Container();
      // 首次创建批处理着色器与纹理。此时缓冲区不可见，随后与美术资源解码并行。
      sparks.push(dots.addChild(new PIXI.Sprite(PIXI.Texture.WHITE)));
      local.render({container:dots,clear:true});
      const seed=document.createElement("canvas");
      seed.width=seed.height=1;
      const warm=create(seed,CardKit.segments);
      try{
        warm.geometry.positions.set([-1,1,-1,0,0,1,0,0]);
        warm.geometry.getBuffer("aPosition").update();
        local.render({container:warm.mesh,clear:true});
      }finally{release(warm)}
      document.body.append(buffer);
      observer=new MutationObserver(flush);
      observer.observe(document.body,{childList:true});
      observer.observe(document.querySelector("#read"),{childList:true,attributes:true,attributeFilter:["hidden"]});
      window.addEventListener("resize",flush);
      stats.mode="pixi";
    }catch(e){disable(e)}
  }
  function release(v){
    v.mesh.destroy();v.geometry.destroy();v.shader.destroy(false);v.source.destroy();
  }
  function copy(g,src,w,h,scale=1,pad=0,dw=w,dh=h){
    g.save();
    try{
      g.setTransform(scale,0,0,scale,0,0);g.globalAlpha=1;g.globalCompositeOperation="copy";
      g.imageSmoothingEnabled=false;
      g.drawImage(src,0,0,w,h,pad,pad,dw,dh);
    }finally{g.restore()}
  }
  function surface(g,tex,body,pad=0,w=tex.width,h=tex.height,d=1,phase=-1){
    if(stats.mode!=="pixi")return false;
    try{
      const {width,height}=g.canvas;
      if(!width||!height||!tex.width||!tex.height)return false;
      if(g.canvas.classList.contains("flying")){
        flights.add(g.canvas);g.canvas.classList.add("pixiOwner");stats.meshes++;
      }
      // 画师已在目标上完成的像素无需上传再读回。保留纹理版本供后续闪光取样。
      if(!body&&phase<0&&!pad&&d===1&&width===w&&height===h&&w===tex.width&&h===tex.height){
        if(tex===g.canvas)stats.inPlace++;
        else{copy(g,tex,width,height);stats.direct++}
        return true;
      }
      const points=body&&(body.deformed||body.curl>=.002)?CardKit.paperStrips(body,w):null;
      // 未弯曲的缩略牌只需要邻近采样。直接在宿主内缩放，避免整架牌逐张同步读回。
      // copy 同时擦除透明边距。形变、放大、闪光仍走下方网格。
      if(body&&!points&&phase<0&&tex!==g.canvas&&w*d<=tex.width+1e-6&&h*d<=tex.height+1e-6){
        copy(g,tex,tex.width,tex.height,d,pad,w,h);
        stats.blits++;
        return true;
      }
      // 提牌过程中尺寸连续增大，按 64 像素扩容，避免逐帧重建绘制缓冲。
      if(width>buffer.width||height>buffer.height){
        local.resize(Math.max(Math.ceil(width/64)*64,buffer.width),Math.max(Math.ceil(height/64)*64,buffer.height));
      }
      // 纹理在平牌和飞行牌之间切换时复用网格，不重建着色器和纹理。
      const n=points?.length??(body?body.nodes.length-1:tex===g.canvas?1:CardKit.segments);
      let v=cache.get(tex);
      cache.delete(tex);
      if(v&&v.segments!==n){release(v);v=null}
      if(!v){
        v=create(tex,n);
        v.segments=n;
        v.revision=tex.cardRevision;
        stats.uploads++;
      }else if(v.revision!==tex.cardRevision||v.source.width!==tex.width||v.source.height!==tex.height){
        v.flat=null;v.source.resize(tex.width,tex.height);
        v.source.update();v.revision=tex.cardRevision;stats.uploads++;
      }else stats.reuse++;
      cache.set(tex,v);
      if(cache.size>80){
        const [old,entry]=cache.entries().next().value;
        cache.delete(old);release(entry);
      }
      // 原位平牌不随位姿重绘。混合纹理、血条和词条变化均使版本失效。
      const stamp=phase<0&&!points&&tex!==g.canvas&&width*height<=180000&&[width,height,pad,w,h,d].join("/");
      if(stamp&&v.flat?.stamp===stamp){
        copy(g,v.flat,width,height);stats.hits++;return true;
      }
      const sx=2*d/buffer.width,sy=2*d/buffer.height;
      if(points||!v.flatPose||v.sx!==sx||v.sy!==sy||v.pad!==pad||v.w!==w||v.h!==h){
        const a=v.geometry.positions;
        for(let i=0;i<n;i++){
          const strip=points?.[i],span=strip?.w??w/n,j=i*8;
          const x=(pad+(strip?.x??i*w/n))*sx-1,y=1-(pad+(strip?.y??0))*sy;
          const endX=x+span*sx,endY=y-(strip?.slope??0)*span*sy;
          a[j]=a[j+2]=x;a[j+1]=y;a[j+3]=y-h*sy;
          a[j+4]=a[j+6]=endX;a[j+5]=endY;a[j+7]=endY-h*sy;
        }
        v.geometry.getBuffer("aPosition").update();
        v.flatPose=!points;v.sx=sx;v.sy=sy;v.pad=pad;v.w=w;v.h=h;
      }
      v.shader.resources.foil.uniforms.uPhase=phase;
      local.render({container:v.mesh,clear:true});
      if(stamp){
        const flat=v.flat??=document.createElement("canvas");
        flat.width=width;flat.height=height;flat.stamp=stamp;
        copy(flat.getContext("2d"),buffer,width,height);
      }
      copy(g,stamp?v.flat:buffer,width,height);
      if(points)stats.bends++;
      stats.faces++;
      return true;
    }catch(e){disable(e);return false}
  }
  function pixels(g,rects){
    if(stats.mode!=="pixi"||!rects.length)return false;
    try{
      const x=Math.min(...rects.map(a=>a[0])),y=Math.min(...rects.map(a=>a[1]));
      const w=Math.max(...rects.map(a=>a[0]+a[2]))-x,h=Math.max(...rects.map(a=>a[1]+a[3]))-y;
      if(w>buffer.width||h>buffer.height)return false;
      for(let i=0;i<rects.length;i++){
        const [left,top,width,height,color]=rects[i];
        const sprite=sparks[i]??=dots.addChild(new PIXI.Sprite(PIXI.Texture.WHITE));
        sprite.visible=true;sprite.tint=color;sprite.position.set(left-x,top-y);
        sprite.width=width;sprite.height=height;sprite.alpha=g.globalAlpha;
      }
      for(let i=rects.length;i<sparks.length;i++)sparks[i].visible=false;
      local.render({container:dots,clear:true});
      g.save();
      try{g.globalAlpha=1;g.drawImage(buffer,0,0,w,h,x,y,w,h)}finally{g.restore()}
      stats.particles+=rects.length;
      return true;
    }catch(e){disable(e);return false}
  }
  function create(tex,n){
    // 两条相邻切片的纹理坐标相接，但像素边界有重叠，不能合并端点。
    const positions=new Float32Array(n*8),uvs=new Float32Array(positions.length);
    const indices=new Uint32Array(n*6);
    for(let i=0;i<n;i++){
      const j=4*i,u=i/n,v=(i+1)/n;
      uvs.set([u,0,u,1,v,0,v,1],8*i);
      indices.set([j,j+1,j+2,j+2,j+1,j+3],6*i);
    }
    const geometry=new PIXI.MeshGeometry({positions,uvs,indices});
    const source=new PIXI.CanvasSource({resource:tex,scaleMode:"nearest"});
    const shader=PIXI.Shader.from({gl:{vertex,fragment},resources:{uPaper:source,
      foil:{uPhase:{value:-1,type:"f32"}}}});
    const mesh=new PIXI.Mesh({geometry,shader});

    const v={mesh,source,shader,geometry};
    return v;
  }
  function foil(node,phase){
    if(phase==null||!node.isConnected){drop(node);return}
    if(stats.mode!=="pixi")return;
    // 仅输出光照。反复写回静止详情会让浏览器切换文字采样方式。
    let light=active.get(node);
    if(!light){
      light=document.createElement("canvas");
      light.style.cssText="position:fixed;pointer-events:none;z-index:91;mix-blend-mode:screen";
      light.setAttribute("aria-hidden","true");
      document.body.append(light);active.set(node,light);
    }
    if(light.width!==node.width)light.width=node.width;
    if(light.height!==node.height)light.height=node.height;
    if(surface(light.getContext("2d"),node,null,0,node.width,node.height,1,phase))stats.foils++;
  }
  function flush(){
    for(const [node,light] of active){
      if(!node.isConnected||!node.getClientRects().length){drop(node);continue}
      const r=node.getBoundingClientRect();
      Object.assign(light.style,{left:r.x+"px",top:r.y+"px",width:r.width+"px",height:r.height+"px"});
    }
    for(const node of flights)if(!node.isConnected||!node.classList.contains("flying")){
      node.classList.remove("pixiOwner");flights.delete(node);
    }
  }
  return {init,surface,pixels,foil,flush,stats,get count(){return active.size+flights.size}};
})();
