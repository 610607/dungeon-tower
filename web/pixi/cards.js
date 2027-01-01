const cardGPU=createCardSurface((()=>{
  let buffer,local,dots;
  const sparks=[];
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
  async function init(disable){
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
      return buffer;
  }
  function release(v){
    v.mesh.destroy();v.geometry.destroy();v.shader.destroy(false);v.source.destroy();
  }
  function resize(width,height){
        local.resize(Math.max(Math.ceil(width/64)*64,buffer.width),Math.max(Math.ceil(height/64)*64,buffer.height));
    return true;
  }
  function mesh(v,points,n,d,pad,w,h,phase){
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
  }
  function particles(g,rects,x,y){
      for(let i=0;i<rects.length;i++){
        const [left,top,width,height,color]=rects[i];
        const sprite=sparks[i]??=dots.addChild(new PIXI.Sprite(PIXI.Texture.WHITE));
        sprite.visible=true;sprite.tint=color;sprite.position.set(left-x,top-y);
        sprite.width=width;sprite.height=height;sprite.alpha=g.globalAlpha;
      }
      for(let i=rects.length;i<sparks.length;i++)sparks[i].visible=false;
      local.render({container:dots,clear:true});
    return true;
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
  return {name:"pixi",init,release,resize,mesh,particles,create,dispose:()=>buffer?.remove()};
})());
