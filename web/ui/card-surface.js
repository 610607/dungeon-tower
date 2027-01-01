// 生命周期、裁切、纹理版本、闪光层和降级策略均由卡牌自己管理。
function createCardSurface(driver){
  const {create,release}=driver;
  const active=new Map(),flights=new Set(),cache=new Map();
  let buffer,observer;
  const stats={mode:"starting",direct:0,inPlace:0,blits:0,meshes:0,faces:0,bends:0,particles:0,uploads:0,reuse:0,hits:0,foils:0,reason:""};
  function drop(node){
    active.get(node)?.remove();
    active.delete(node);
  }
  function disable(reason){
    stats.mode="canvas";stats.reason=String(reason);
    window.removeEventListener("resize",flush);observer?.disconnect();driver.dispose();
    for(const v of cache.values())release(v);
    cache.clear();
    for(const node of active.keys())drop(node);
    for(const node of flights)node.classList.remove(driver.name+"Owner");
    flights.clear();
  }
  async function init(){
    try{
      buffer=await driver.init(disable);
      observer=new MutationObserver(flush);
      observer.observe(document.body,{childList:true});
      observer.observe(document.querySelector("#read"),{childList:true,attributes:true,attributeFilter:["hidden"]});
      window.addEventListener("resize",flush);
      stats.mode=driver.name;
    }catch(e){disable(e)}
  }
  function copy(g,src,w,h,scale=1,pad=0,dw=w,dh=h,x=0,y=0,flip=false){
    g.save();
    try{
      g.setTransform(scale,0,0,scale,0,0);g.globalAlpha=1;g.globalCompositeOperation="copy";
      g.imageSmoothingEnabled=false;
      if(flip){g.translate(0,2*pad+dh);g.scale(1,-1)}
      g.drawImage(src,x,y,w,h,pad,pad,dw,dh);
    }finally{g.restore()}
  }
  function transfer(g,width,height){
    if(driver.origin)copy(g,buffer,width,height,1,0,width,height,0,driver.origin-height,true);
    else copy(g,buffer,width,height);
  }
  function surface(g,tex,body,pad=0,w=tex.width,h=tex.height,d=1,phase=-1){
    if(stats.mode!==driver.name)return false;
    try{
      driver.before?.(g.canvas);
      const {width,height}=g.canvas;
      if(!width||!height||!tex.width||!tex.height)return false;
      if(g.canvas.classList.contains("flying")){
        flights.add(g.canvas);g.canvas.classList.add(driver.name+"Owner");stats.meshes++;
      }
      // 画师已在目标上完成的像素无需上传再读回。保留纹理版本供后续闪光取样。
      if(!body&&phase<0&&!pad&&d===1&&width===w&&height===h&&w===tex.width&&h===tex.height){
        if(tex===g.canvas)stats.inPlace++;
        else{copy(g,tex,width,height);stats.direct++}
        return true;
      }
      const relief=driver.relief?.(body)||0;
      const bent=!!(body&&(relief||body.deformed||body.curl>=.002));
      const points=bent&&!driver.nativeMesh?CardKit.paperStrips(body,w):null;
      // 未弯曲的缩略牌只需要邻近采样。直接在宿主内缩放，避免整架牌逐张同步读回。
      // copy 同时擦除透明边距。形变、放大、闪光仍走下方网格。
      if(body&&!bent&&phase<0&&tex!==g.canvas&&w*d<=tex.width+1e-6&&h*d<=tex.height+1e-6){
        copy(g,tex,tex.width,tex.height,d,pad,w,h);
        stats.blits++;
        return true;
      }
      // 提牌过程中尺寸连续增大，按 64 像素扩容，避免逐帧重建绘制缓冲。
      driver.project?.(width,height);
      if(width>buffer.width||height>buffer.height){
        if(!driver.tiled&&!driver.resize(width,height))return false;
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
      const stamp=phase<0&&!bent&&tex!==g.canvas&&width*height<=180000&&[width,height,pad,w,h,d].join("/");
      if(stamp&&v.flat?.stamp===stamp){
        copy(g,v.flat,width,height);stats.hits++;return true;
      }
      const deferred=driver.mesh(v,points,n,d,pad,w,h,phase,relief,body,bent,g,copy);
      if(stamp&&!deferred){
        const flat=v.flat??=document.createElement("canvas");
        flat.width=width;flat.height=height;flat.stamp=stamp;
        transfer(flat.getContext("2d"),width,height);
      }
      if(!deferred)stamp?copy(g,v.flat,width,height):transfer(g,width,height);
      if(bent)stats.bends++;
      stats.faces++;
      return true;
    }catch(e){disable(e);return false}
  }
  function pixels(g,rects){
    if(stats.mode!==driver.name||!rects.length)return false;
    try{
      const x=Math.min(...rects.map(a=>a[0])),y=Math.min(...rects.map(a=>a[1]));
      const w=Math.max(...rects.map(a=>a[0]+a[2]))-x,h=Math.max(...rects.map(a=>a[1]+a[3]))-y;
      if(w>buffer.width||h>buffer.height)return false;
      if(!driver.particles(g,rects,x,y))return false;
      g.save();
      try{g.globalAlpha=1;g.drawImage(buffer,0,0,w,h,x,y,w,h)}finally{g.restore()}
      stats.particles+=rects.length;
      return true;
    }catch(e){disable(e);return false}
  }
  function foil(node,phase){
    if(phase==null||!node.isConnected){drop(node);return}
    if(stats.mode!==driver.name)return;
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
      node.classList.remove(driver.name+"Owner");flights.delete(node);
    }
  }
  function skin(name,...args){
    if(stats.mode!==driver.name||!driver[name])return false;
    try{return driver[name](...args)}catch(error){disable(error);return false}
  }
  function rune(...args){
    const count=skin("rune",...args);
    if(count)stats.particles+=count;
    return !!count;
  }
  return {skin,rune,batch:driver.batch,drain:driver.drain,init,surface,pixels,foil,flush,stats,get count(){return active.size+flights.size}};
}
