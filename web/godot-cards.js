// 输入复用原画师的像素字和图集。只有内容变化时才传入像素。
const cardGPU=createCardSurface((()=>{
  const stage=window.parent.TowerStage;
  const buffer=window.parent.document.getElementById("godot-stage");
  function init(disable){
    if(!stage.active)throw Error(stage.reason);
    buffer.addEventListener("webglcontextlost",()=>disable("context lost"),{once:true});
    return buffer;
  }
  function create(tex){
    const source={
      width:tex.width,height:tex.height,
      resize(w,h){this.width=w;this.height=h},
      update(){this.dirty=true},dirty:true
    };
    return {id:stage.texture(),tex,source};
  }
  // 试验版只读抓取量。释放时跟随纸张已有的阻尼归零，减弱动效时没有抓取量。
  const tactile=buffer.hasAttribute("data-tactile");
  function relief(body){
    if(!tactile||!body||body.grip<.01)return 0;
    return Math.min(1,body.grip);
  }
  // 同一帧按行排入透明画布。重复实体、覆盖纹理和读回操作必须先结清。
  // 逻辑投影沿用原版的扩容顺序。Godot 物理视口固定，超限只分块，不改变采样网格。
  let viewW=320,viewH=448,origin=448,batchOrigin=0;
  function project(width,height){
    viewW=Math.max(viewW,Math.ceil(width/64)*64);
    viewH=Math.max(viewH,Math.ceil(height/64)*64);
    origin=Math.min(viewH,buffer.height);
  }
  function place(input,left=0,base=origin){
    return [...input, left,base-input[11]];
  }
  let batching=false,x=0,y=0,row=0;
  const pending=new Map();
  // 同批多牌只跨一次 WebGL 边界。共享画布不跨帧复用内容，不接管任何卡牌实体。
  let staging;
  function drain(){
    if(!pending.size)return;
    try{
      stage.render(0,"flush",[]);
      let source=buffer;
      if(pending.size>1){
        if(!staging){
          const c=document.createElement("canvas");
          c.id="godot-batch";c.width=buffer.width;c.height=buffer.height;
          staging=c.getContext("2d");staging.globalCompositeOperation="copy";staging.imageSmoothingEnabled=false;
        }
        staging.drawImage(buffer,0,0,buffer.width,buffer.height,0,0,buffer.width,buffer.height);
        stage.counts.batchCopies=(stage.counts.batchCopies||0)+1;
        source=staging.canvas;
      }
      for(const {g,copy,w,h,left,top} of pending.values())
        copy(g,source,w,h,1,0,w,h,left,batchOrigin-top-h,true);
    }finally{pending.clear();x=y=row=0}
  }
  // Web 导出固定视口。大幅面使用同一实体、全图 UV、整数平移分块。
  // 先清空目标一次，后续块不能用 copy 擦掉上一块。其间不推进物理或换面。
  function tiled(g,v,input,pixels){
    drain();
    const {width,height}=g.canvas;
    g.save();
    try{
      g.setTransform(1,0,0,-1,0,height);
      g.globalAlpha=1;g.globalCompositeOperation="source-over";g.imageSmoothingEnabled=false;
      g.clearRect(0,0,width,height);
      for(let top=0;top<height;top+=buffer.height){
        for(let left=0;left<width;left+=buffer.width){
          stage.render(v.id,"mesh",place(input,-left,origin+top),pixels);
          pixels=null;v.source.dirty=false;
          const w=Math.min(buffer.width,width-left),h=Math.min(buffer.height,height-top);
          g.drawImage(buffer,0,origin-h,w,h,left,height-top-h,w,h);
        }
      }
      stage.counts.tiled=(stage.counts.tiled||0)+1;
    }finally{g.restore()}
    return true;
  }
  function batch(fn){
    if(batching)return fn();
    batching=true;
    try{return fn()}finally{batching=false;drain()}
  }
  function before(canvas){
    if(pending.has(canvas))drain();
  }
  function mesh(v,_points,_n,d,pad,w,h,phase,depth,body,bent,g,copy){
    const {tex,source}=v;
    // 同一纹理可在多张牌上使用。未受力的平面反光通过专用的无状态节点提交。
    const id=body?.actorId??0;
    const input=[tex.width,tex.height,phase,w,h,pad,d,+bent,depth,id,viewW,viewH];
    const pixels=source.dirty?tex.getContext("2d").getImageData(0,0,tex.width,tex.height).data:null;
    if(g.canvas.width>buffer.width||g.canvas.height>buffer.height)return tiled(g,v,input,pixels);
    // 提牌和桌面使用同一局部画布。独立 CSS 翻转会在缩放、旋转时二次舍入。
    if(batching&&id&&bent&&pad&&phase<0){
      const {width,height}=g.canvas;
      for(const item of pending.values())if(item.id===id||pixels&&item.v===v){drain();break}
      // 164 像素高的横牌自带 12 像素透明边。额外留 10 像素，三张正好装入一批。
      if(x+width>buffer.width){x=0;y+=row+(row===164&&height===164&&width===328?10:16);row=0}
      if(y+height>batchOrigin)drain();
      if(!pending.size)batchOrigin=height===164&&width===328?buffer.height:origin;
      stage.render(v.id,"queue",place(input,x,batchOrigin-y),pixels);
      pending.set(g.canvas,{g,copy,w:width,h:height,left:x,top:y,id,v});
      x+=width+16;row=Math.max(row,height);
      source.dirty=false;
      return true;
    }
    drain();
    stage.render(v.id,"mesh",place(input),pixels);
    source.dirty=false;
  }
  // 每个颜色和宽度只请求一次原生皮肤。中段只含纵向边线。
  const skins=new Map();
  function atlas(key,data,w,h,y=0){
    if(skins.has(key))return skins.get(key);
    drain();
    stage.render(0,"skin",data);
    const tile=document.createElement("canvas");
    tile.width=w;tile.height=h;
    tile.getContext("2d").drawImage(buffer,0,y,w,h,0,0,w,h);
    if(skins.size>=80)skins.delete(skins.keys().next().value);
    skins.set(key,tile);
    return tile;
  }
  function frame(g,w,h,u,ink,edge){
    if(w>buffer.width||h<44*u||!/^#[0-9a-f]{6}$/i.test(ink))return false;
    const src=atlas([w,u,ink,edge].join("/"),[w,u,parseInt(ink.slice(1),16),parseInt(edge.slice(1),16)],w,96);
    const cap=22*u;
    g.drawImage(src,0,0,w,cap,0,0,w,cap);
    if(h>cap*2)g.drawImage(src,0,cap,w,1,0,cap,w,h-2*cap);
    g.drawImage(src,0,96-cap,w,cap,0,h-cap,w,cap);
    return true;
  }
  let iconInput;
  function stat(g,i,x,y,pixels){
    iconInput??=pixels.flatMap((rows,id)=>rows.flatMap(([x,y,color])=>[x+24*id,y,parseInt(color.slice(1),16)]));
    const src=atlas("stats",iconInput,72,22);
    const left=Math.round(x),top=Math.round(y-11);
    if(g.globalAlpha===1){
      g.drawImage(src,24*i,0,22,22,left,top,22,22);
      return true;
    }
    // 淡出时需要纯色填充的透明度舍入。仅首次读取原生图集，按颜色合并覆盖区域。
    const masks=src.masks??=[];
    if(!masks[i]){
      const data=src.getContext("2d").getImageData(24*i,0,22,22).data;
      const colors=masks[i]=new Map();
      for(let p=0;p<data.length;p+=4){
        if(!data[p+3])continue;
        const ink="rgb("+data[p]+","+data[p+1]+","+data[p+2]+")";
        if(!colors.has(ink))colors.set(ink,new Path2D());
        colors.get(ink).rect(p/4%22,Math.floor(p/4/22),1,1);
      }
    }
    g.save();g.translate(left,top);
    for(const [ink,path] of masks[i]){g.fillStyle=ink;g.fill(path)}
    g.restore();
    return true;
  }
  // 生命、士气、复活、行动与倒下共用同一张透明图集。变化只选择源框。
  const bars=()=>atlas("bars",[],244,360,104);
  function charge(g,y,progress,ink){
    const step=Math.round(progress*40);
    if(step<1||step>40||progress!==step/40||!["#ffd376","#a8dbfa"].includes(ink))return false;
    const src=bars();
    g.drawImage(src,0,32,124,7,10,y,124,7);
    g.drawImage(src,ink==="#a8dbfa"?124:0,40+(step-1)*8,120,5,12,y+1,120,5);
    return true;
  }
  function fallen(g,y){
    g.drawImage(bars(),124,0,22,16,12,y+4,22,16);
    return true;
  }
  function meter(g,y,n,ink){
    const i=["#91b4ff","#76d78e","#aba0cc"].indexOf(ink);
    if(i<0)return false;
    const src=bars();
    g.drawImage(src,0,0,124,7,10,y,124,7);
    if(n>0)g.drawImage(src,0,8+i*8,n,5,11,y+1,n,5);
    return true;
  }
  function rune(g,kind,tone,inward,progress){
    const effect=["ice","burn","poison","fear"].indexOf(kind);
    if(effect<0||!/^#[0-9a-f]{6}$/i.test(tone))return 0;
    drain();
    stage.render(0,"rune",[effect,+!!inward,progress,parseInt(tone.slice(1),16),g.globalAlpha]);
    g.save();
    try{g.globalAlpha=1;g.drawImage(buffer,0,0,48,48,-24,-24,48,48)}finally{g.restore()}
    return stage.marks;
  }
  function particles(g,rects,x,y){
    const input=[];
    for(const [left,top,w,h,c] of rects){
      if(!/^#[0-9a-f]{6}$/i.test(c))return false;
      input.push(left-x,top-y,w,h,parseInt(c.slice(1),16),g.globalAlpha);
    }
    drain();
    stage.render(0,"particles",input);
    return true;
  }
  return {project,get origin(){return origin},rune,frame,meter,charge,fallen,stat,batch,drain,before,name:"godot",nativeMesh:true,relief,init,create,mesh,particles,release:v=>stage.evict(v.id),dispose(){pending.clear();skins.clear()},tiled:true};
})());
