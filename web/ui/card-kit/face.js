// 隔离的展示数据，不持有引擎局面。
const places=[txt.when,txt.aimAt,txt.effect];
const numberText=(format,n)=>format.replace("{n}",n);
const W=320,H=448, rows=[298,348,398];
const mixColor=(a,b,u)=>"#"+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-u)+parseInt(b.slice(i,i+2),16)*u).toString(16).padStart(2,"0")).join("");
const nameSize=width=>width*20/112;
// 站位卡的底图缓存：键是底图用到的全部内容，同样内容的卡共用一张，最多留 240 张。
const stationBases=new Map(),stationIds=new WeakMap();
let stationSerial=0;
function stationBase(c,state){
  let portrait="";
  if(c.portrait){
    if(!stationIds.has(c.portrait))stationIds.set(c.portrait,++stationSerial);
    portrait=stationIds.get(c.portrait);
  }
  const key=[c.ink,c.glow,c.kind,+!!c.captain,c.art,c.at,c.sprite,c.itemAt,portrait,c.badge??c.level,c.name,
    state.height,+!!state.battle,+!!state.background,+!!state.formation,+(c.sp!=null)].join("|");
  let plane=stationBases.get(key);
  if(plane){stationBases.delete(key);stationBases.set(key,plane);return plane}
  plane=document.createElement("canvas");
  painter(plane)(c,"station",false,{height:state.height,battle:state.battle,background:state.background,formation:state.formation,baseOnly:true});
  stationBases.set(key,plane);
  if(stationBases.size>240)stationBases.delete(stationBases.keys().next().value);
  return plane;
}
// 名签：高 74（整张 195），和整张出自同一份内容。整张的画布记着自己是用什么画的（recipe），名签照它画，不用每种牌另写一遍。
const tabHeight=74,fullHeight=195;
// grow 从 0（名签）到 1（整张），中途只取六档。每档画一次，按名字缓存在整张的画布上，整张重画就作废。
function tabFace(full,grow=0,name=null){
  const {recipe}=full;
  if(!recipe)return full;
  const step=Math.round(grow*6),key=step+"|"+(name??"");
  if(step===6)return full;
  const cached=(full.tabs??=new Map()).get(key);
  if(cached)return cached;
  let canvas=document.createElement("canvas");
  painter(canvas)(name==null?recipe.c:{...recipe.c,name},"tab",false,{grow:step/6});
  canvas=CardKit.mix({},canvas,full,clamp((step/6-.6)/.4,0,1));
  full.tabs.set(key,canvas);
  return canvas;
}
// 状态图标那一行：在头像和血条之间，不压头像。画和指（status.js 的悬停）用同一套数。
// 一行最多六个，多了按个数缩小。返回第 i 个图标的位置和大小，单位是卡面像素（宽 144）。
// 144 像素原画。状态行下给读数和底边符文留位，点击也读同一坐标。
const statusTop=person=>assets.rail?(person?132:136):(person?107:135);
const statusCell=(count,i,person)=>{
  const cell=cardGeometry("statusCell",[count,i,+!!person,+!!assets.rail]);
  if(cell)return {x:cell[0],y:cell[1],size:cell[2]};
  const size=Math.min(24,Math.floor(124/count)-3);
  return {x:10+i*(size+3),y:statusTop(person)+Math.round((24-size)/2),size};
};
// 只缓存与文字内容无关的测量几何，避免每帧重复跨越渲染边界。
const geometryCache=new Map();
function cardGeometry(op,input){
  if(!CardPhysics.stage)return null;
  const key=op+"/"+input.join("/");
  if(geometryCache.has(key))return geometryCache.get(key);
  const pose=CardPhysics.stage.solve(0,op,input);
  if(geometryCache.size>=512)geometryCache.delete(geometryCache.keys().next().value);
  geometryCache.set(key,pose);
  return pose;
}
const signs=new Map();
// 图标先画成位图存着，卡面重画时不再每次缩放矢量图。
function signOf(k,size){
  const id=k+"/"+size;
  let plane=signs.get(id);
  if(!plane){
    plane=document.createElement("canvas");plane.width=plane.height=size;
    const p=plane.getContext("2d");p.imageSmoothingEnabled=false;p.drawImage(images[k],0,0,size,size);
    signs.set(id,plane);
  }
  return plane;
}
const SKULL="..#######..|.#########.|###.###.###|##...#...##|###.###.###|.####.####.|.#########.|..#.#.#.#..".split("|");
let portraitLayer;
const faceTheme=assets.rail&&typeof CardPhysics!=="undefined"?CardPhysics.stage?.cardTheme:null;
function painter(canvas) {
  const g=canvas.getContext("2d");
  g.imageSmoothingEnabled=false;
  function rect(x,y,w,h,c) {g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
  function statIcon(i,x,y){
    if(CardKit.present.skin("stat",g,i,x,y,statPixels))return;
    for(const [left,top,color] of statPixels[i])rect(x+left,y-11+top,2,2,color)
  }
  // 顶部的名字和等级始终留在手牌露出的部分。
  function wash(x,y,w,h,stops,side=false){
    const a=g.createLinearGradient(x,y,side?x+w:x,side?y:y+h)
    stops.forEach(([f,k])=>a.addColorStop(f,k));rect(x,y,w,h,a)
  }
  function lightPool(x,y,r,k){
    const a=g.createRadialGradient(x,y,0,x,y,r)
    a.addColorStop(0,k);a.addColorStop(1,k.slice(0,7)+"00")
    rect(x-r,y-r,2*r,2*r,a)
  }
  function field(c,w,h,edge){
    const big=w>200,region=c.scene!=null,rune=c.kind==="rune",hot=c.id==="fox"||c.id==="brazier"||c.art==="burn",lord=c.kind==="boss"
    const tone=hot?(faceTheme?.hot??"#ff7630"):lord?(faceTheme?.lord??"#a06bdc"):(c.glow||c.ink)
    const night=mixColor(tone,faceTheme?.night??"#0b0a1b",faceTheme?.nightMix??.91)
    const sky=region?null:cardGeometry("field",[w,edge??-1,+rune]);
    const m=sky?.[0]??(big?6:3)
    g.save();g.beginPath();g.roundRect(m,m,w-2*m,h-2*m,m*(faceTheme?.radius??1.55));g.clip()
    rect(0,0,w,h,night)
    if(region){
      const {size:[tw,th],cols,tiles}=assets.scenes,{at,focus}=tiles[c.scene];
      const crop=cardGeometry("region",[w,h,tw,th,cols,at,focus,1]);
      const sw=crop?.[2]??Math.min(tw,Math.round(th*w/h));
      const sx=clamp(focus-Math.floor(sw/2),0,tw-sw);
      g.drawImage(images.sceneSheet,crop?.[0]??at%cols*tw+sx,crop?.[1]??Math.floor(at/cols)*th,sw,th,0,0,w,h);
      if(c.locked)rect(0,0,w,h,faceTheme?.locked??"#1814286b");
      wash(0,0,w,h,faceTheme?.shade??[[0,"#0d0a1beb"],[.25,"#18132888"],[.45,"#18142300"],[.66,"#18142300"],[.91,"#0f0c20db"],[1,"#0f0c20fa"]])
      wash(0,0,w,h,faceTheme?.side??[[0,"#110e244d"],[.55,"#110e2400"],[1,"#110e2422"]],true)
      g.restore();return
    }
    const u=big?2:1,y=sky?.[1]??edge??(big?218:w===112?145:150)
    const pad=m
    g.beginPath();g.roundRect(pad,pad,w-2*pad,y-pad,0);g.clip()
    if(sky){
      lightPool(sky[2],sky[3],sky[4],tone+(faceTheme?.halo[0]??"59"))
      lightPool(sky[2],sky[3],sky[5],tone+(faceTheme?.halo[1]??"40"))
      for(let i=6;i<sky.length;i+=4)rect(sky[i],sky[i+1],sky[i+2],sky[i+2],tone+sky[i+3].toString(16))
      g.restore();return
    }
    const f=big?134:w===112?92:104
    lightPool(w*.64,f,w*.82,tone+"59")
    lightPool(w*.64,f,w*.44,tone+"40")
    for(let j=0;j<24;j++){
      let x=(j*73+53)%w,b=(j*41+55)%y
      if(b<(big?84:58)||x<w*.09||x>w*.92)continue
      rect(x,b,u,u,tone+"88")
    }
    if(rune){
      const x=w*(big?.62:.55)
      for(let i=0;i<56;i++){
        const a=i*Math.PI/28,r=w*.241,n=i%7?u:2*u
        rect(x+r*Math.cos(a),f+r*Math.sin(a),n,n,tone+(i%7?"60":"bb"))
      }
    }
    g.restore()
  }
  function rule(c,w,y,tag){
    const style=faceTheme?.divider;
    const u=w>200?2:1,x=u*(style?.edge??4),k=mixColor(c.ink,style?.shade??"#171527",style?.mix??.42);
    rect(x,y,w-x*2,u,k);
    for(const dx of [x,w-x])diamond(dx,y,u*(style?.cut??1.6),c.ink);
    if(tag){
      const labels=txt.labels.rail.types;
      const label=c.kind==="boss"?labels.boss:c.captain?labels.captain:labels[c.kind]||labels.unit;
      if(style){
        const chip=([x,dy,w,h,r],color)=>panel(x,y+dy,w,h,color,r);
        chip(style.outer,k);chip(style.inner,style.fill);
        return text(label,style.x,y,style.size,style.ink);
      }
      panel(25,y-14,64,29,k,6)
      panel(27,y-12,60,25,"#19162a",5)
      text(label,57,y,17,"#fff0d4")
    }
  }
  function grounded(c,x,y,size){
    const style=faceTheme?.ground;
    if(style){
      g.save();g.translate(x,y+size*style.height);g.scale(1,style.scale);
      lightPool(0,0,size*style.halo,c.glow+style.haloAlpha);
      lightPool(0,0,size*style.cast,style.castInk);
      g.fillStyle=style.ink;g.beginPath();g.ellipse(0,0,size*style.rx,size*style.ry,0,0,Math.PI*2);g.fill();
      g.restore();
      return lightPool(x,y-size*style.rise,size*style.radius,c.glow+style.backAlpha);
    }
    const yy=y+size*.455
    g.save();g.translate(x,yy);g.scale(1,.21)
    lightPool(0,0,size*.8,c.glow+"68")
    lightPool(0,0,size*.48,"#10081bf5")
    g.fillStyle="#100819af";g.beginPath();g.ellipse(0,0,size*.32,size*.22,0,0,Math.PI*2);g.fill()
    g.restore()
    lightPool(x,y-size*.16,size*.64,c.glow+"88")
  }

  function heading(c,x,y,n,max){
    g.save();g.font=n+"px "+(faceTheme?.font??"pixel,sans-serif");g.textAlign="left";g.textBaseline=faceTheme?.baseline??"middle";
    g.lineJoin="round";g.lineWidth=n*(faceTheme?.titleWidth??.16);g.strokeStyle=faceTheme?.titleStroke??"#100e1fd9";
    g.strokeText(c.name,x,y,max);g.fillStyle=faceTheme?.titleFill??"#fff1d8";g.fillText(c.name,x,y,max);g.restore();
  }
  function panel(x,y,w,h,c,b=4){
    rect(x+b,y,w-2*b,h,c);rect(x,y+b,w,h-2*b,c);
    if(b>=4)rect(x+b/2,y+b/2,w-b,h-b,c);
  }
  function text(s,x,y,n,c=faceTheme?.textInk??"#ffebbf",align="center",max=300){
    g.font=n+"px "+(faceTheme?.font??"pixel,sans-serif");g.textAlign=align;g.textBaseline=faceTheme?.baseline??"middle";
    g.fillStyle=faceTheme?.textShadow??"#0a0817";g.fillText(s,x,y+(faceTheme?.shadowOffset??2),max);g.fillStyle=c;g.fillText(s,x,y,max);
  }
  function diamond(x,y,r,c){
    for(let d=-r;d<=r;d+=2)rect(x-r+Math.abs(d),y+d,2*(r-Math.abs(d))+2,2,c);
  }
  function hole(x,y,r,c){
    for(let j=-r;j<=r;j+=2){
      const dx=2*Math.round(Math.sqrt(r*r-j*j)/2);
      rect(x-dx,y+j,dx*2+2,2,c);
    }
  }
  function frame(c,w,h,u){
    if(assets.rail){
      if(CardKit.present.skin("frame",g,w,h,u,c.ink,mixColor(c.ink,"#262639",.44)))return;
      panel(0,0,w,h,"#070815",6*u);
      panel(u,u,w-2*u,h-2*u,mixColor(c.ink,"#262639",.44),5*u);
      panel(2*u,2*u,w-4*u,h-5*u,"#141323",4*u);
      for(const x of [7*u,w-21*u])for(const y of [u,h-3*u])rect(x,y,14*u,2*u,c.ink);
      for(const x of [u,w-3*u])for(const y of [7*u,h-21*u])rect(x,y,2*u,14*u,c.ink);
      return;
    }

    const dark="#100e20",light=mixColor(c.ink,"#fff6d8",.55);
    panel(0,0,w,h,dark,6*u);
    panel(u,u,w-2*u,h-2*u,mixColor(c.ink,"#261632",.62),5*u);
    panel(u,2*u,w-2*u,h-5*u,light,4*u);
    panel(2*u,3*u,w-4*u,h-6*u,c.ink,3*u);
    panel(3*u,4*u,w-6*u,h-8*u,dark,3*u);
    panel(4*u,5*u,w-8*u,h-10*u,"#211a30",3*u);
    for(const sx of [1,-1])for(const sy of [1,-1]){
      g.save();g.translate(sx<0?w:0,sy<0?h:0);g.scale(sx,sy);
      rect(5*u,2*u,14*u,2*u,c.ink);rect(2*u,5*u,2*u,14*u,c.ink);
      if(c.kind==="item"){
        panel(2*u,2*u,12*u,12*u,c.ink,2*u);
        panel(5*u,5*u,6*u,6*u,dark,2*u);rect(7*u,7*u,2*u,2*u,light);
        rect(2*u,20*u,3*u,h/2-20*u,c.ink);
        g.restore();continue;
      }
      if(c.kind==="rune"){
        diamond(8*u,8*u,6*u,c.ink);diamond(8*u,8*u,4*u,dark);diamond(8*u,8*u,2*u,c.glow);
        for(let j=0;j<3;j++)diamond(4*u,(24+6*j)*u,u,c.glow);
        g.restore();continue;
      }
      for(let i=0;i<6;i++)rect((4+i)*u,(9-i)*u,2*u,u,light);
      rect(8*u,6*u,8*u,u,c.ink);rect(6*u,8*u,u,8*u,c.ink);
      diamond(8*u,8*u,u*2,c.ink);diamond(8*u,8*u,u,dark);
      rect(8*u,8*u,u,u,light);
      g.restore();
    }
  }
  function crest(c,w,u){
    const dark="#100e20",light=mixColor(c.ink,"#fff6d8",.55);
    if(c.kind==="boss"||c.captain){
      const x=w/2,stamp=faceTheme?.stamp;
      if(stamp){
        const glow=mixColor(c.ink,stamp.light,stamp.mix);
        panel(x+stamp.left*u,stamp.y*u,stamp.w*u,stamp.h*u,stamp.shadow,stamp.cut*u);
        const stripe=([l,t,width,height],color)=>rect(x+l*u,t*u,width*u,height*u,color);
        for(const tooth of stamp.teeth)stripe(tooth,glow);
        stripe(stamp.bar,c.ink);
        return diamond(x,stamp.gem[0]*u,stamp.gem[1]*u,glow);
      }
      panel(x-13*u,2*u,26*u,15*u,dark,3*u);
      for(const d of [-1,0,1])rect(x+(d*8-2)*u,(d?6:3)*u,4*u,7*u,light);
      rect(x-10*u,9*u,20*u,5*u,c.ink);
      diamond(x,11*u,2*u,light);
    }
  }
  function art(c,x,y,size){
    if(assets.rail&&c.art==="treasury"&&size>=68)grounded(c.glow?c:{...c,glow:"#eaca88"},x,y,size);
    // 只淡出角色肩部，露出原来的品质底色。道具保留投影，收成小头像时恢复完整轮廓。
    if(!assets.rail||!(c.portrait||c.art==="portrait"||c.art==="party"))return drawArt(g,c,x,y,size);
    const fade=cardGeometry("shoulder",[size]);
    const depth=fade?.[0]??Math.min(size*.32,Math.max(0,size-48)*.65);
    if(!depth)return drawArt(g,c,x,y,size);
    portraitLayer??=document.createElement("canvas");
    const n=fade?.[1]??Math.ceil(size)+2;
    if(portraitLayer.width<n||portraitLayer.height<n)portraitLayer.width=portraitLayer.height=n;
    const ctx=portraitLayer.getContext("2d"),left=Math.floor(x-size/2),top=Math.floor(y-size/2);
    ctx.clearRect(0,0,n,n);
    ctx.save();ctx.imageSmoothingEnabled=false;
    drawArt(ctx,c,x-left,y-top,size);
    const bottom=y-top+size/2;
    const mask=ctx.createLinearGradient(0,bottom-depth,0,bottom);
    if(fade){
      for(let i=2;i<fade.length;i+=2)mask.addColorStop(fade[i],"#000000"+fade[i+1].toString(16).padStart(2,"0"));
    }else{
    mask.addColorStop(0,"#000");
    mask.addColorStop(.25,"#000e");
    mask.addColorStop(.75,"#0002");
    mask.addColorStop(1,"#0000");
    }
    ctx.globalCompositeOperation="destination-in";ctx.fillStyle=mask;ctx.fillRect(0,0,n,n);
    ctx.restore();
    g.drawImage(portraitLayer,0,0,n,n,left,top,n,n);
  }
  function drawArt(g,c,x,y,size){
    if(faceTheme&&!c.portrait){
      const kind=c.art==="portrait"?1:c.art==="party"?2:c.art==="treasury"?3:0;
      if(kind){
        const n=kind===1?c.at??assets.at:kind===2?c.sprite:c.itemAt??assets.brazierAt;
        const [sx,sy,w,h,flip]=cardGeometry("sprite",[kind,n,assets.cols,assets.size]);
        if(flip){g.save();g.translate(x,y);g.scale(-1,1);x=0;y=0}
        g.drawImage(images[c.art],sx,sy,w,h,x-size/2,y-size/2,size,size);
        if(flip)g.restore();
        return;
      }
    }
    if(c.portrait){g.drawImage(c.portrait,x-size/2,y-size/2,size,size)}else if(c.art==="portrait"){
      const {cols,size:n}=assets,at=c.at??assets.at;
      g.save();g.translate(x,y);g.scale(-1,1);
      g.drawImage(images.portrait,at%cols*n,Math.floor(at/cols)*n,n,n,-size/2,-size/2,size,size);g.restore();
    }else if(c.art==="party"){
      g.drawImage(images.party,c.sprite*48,0,48,48,x-size/2,y-size/2,size,size);
    }else if(c.art==="treasury"){
      const n=c.itemAt??assets.brazierAt;
      g.drawImage(images.treasury,n%12*48,Math.floor(n/12)*48,48,48,x-size/2,y-size/2,size,size);
    }else g.drawImage(images[c.art],x-size/2,y-size/2,size,size);
  }
  // 地区牌、营地牌的场景：大牌铺满图窗，小牌对着 focus 取中间一截
  function scene(c,x,y,w,h){
    const {size:[tw,th],cols,tiles}=assets.scenes,{at,focus}=tiles[c.scene];
    const crop=cardGeometry("region",[w,h,tw,th,cols,at,focus,0]);
    const left=Math.min(tw-w,Math.max(0,focus-(w>>1)));
    g.drawImage(images.sceneSheet,crop?.[0]??at%cols*tw+left,crop?.[1]??Math.floor(at/cols)*th,w,h,x,y,w,h);
    if(c.locked){g.fillStyle="#141126a8";g.fillRect(x,y,w,h)}
  }
  function seal(c,x,y,r) {
    const tint=mixColor(c.glow,"#141126",.58);
    for(let i=0;i<32;i++){
      const t=i*Math.PI/16;
      for(let k=r-5;k<r+(i%4===0?15:i%2?2:6);k+=2)
        rect(x+Math.cos(t)*k,y+Math.sin(t)*k,2,2,tint);
    }
    hole(x,y,r,tint);hole(x,y,r-2,"#100f21");
    hole(x,y,r-8,tint);hole(x,y,r-10,mixColor(c.glow,"#17142f",.88));
    for(const a of [-1,1])for(const b of [-1,1])diamond(x+a*r*.77,y+b*r*.77,4,c.glow);
  }
  // 边框和底色跟整张同一套。图缩在左边，名字在右边；长高时图回到中间，名字落到底边。
  function tabCard(c,grow){
    // 图先到位，再和整张叠上；名字在右边淡掉，在底边出来，不拖着走。
    const soon=Math.min(1,grow/.65),at=(a,b)=>a+(b-a)*soon;
    const h=canvas.height=Math.round(tabHeight+(fullHeight-tabHeight)*grow),plate=clamp(grow*3-.8,0,1);
    const squash=h/fullHeight;
    canvas.width=144;g.imageSmoothingEnabled=false;
    const face=c.kind==="reference"?c.cover:c,unit=c.slots||c.kind==="boss";
    frame(c,144,h,1);
    const x=at(34,72),y=unit?at(44,91*squash):at(37,90*squash),sky=g.createRadialGradient(x,y,5,x,y,80);
    sky.addColorStop(0,mixColor(c.glow,"#18122b",.42));sky.addColorStop(1,"#121022");
    panel(7,8,130,h-16,sky,5);
    g.save();g.beginPath();g.rect(8,9,at(48,128),h-18-27*plate);g.clip();
    if(face?.scene)scene(face,8,9,Math.round(at(48,128)),h-18);
    else if(unit)art(face,x,y,at(70,106));
    else{
      if(plate)seal(c,x,y,at(18,42));
      if(face)art(face,x,y,c.kind==="reference"?at(50,90):at(44,62));
    }
    g.restore();
    const badge=c.badge??c.level;
    if(badge!=null){
      const ref=c.kind==="reference",size=Math.round(at(ref?16:19,ref?17:25));
      g.font=size+"px pixel,sans-serif";g.textAlign="center";g.textBaseline="middle";
      const wide=g.measureText(badge).width,bx=at(10+Math.min(45,wide)/2,ref?33:30),by=at(19,ref?19:24);
      // 长的字（未解锁）会盖住小图，名签上不写，长高时再出来。
      if(wide>45)g.globalAlpha=clamp(grow*3-.8,0,1);
      g.lineJoin="round";g.lineWidth=4;g.strokeStyle="#110e1b";
      g.strokeText(badge,bx,by,45);g.fillStyle="#ffe2a0";g.fillText(badge,bx,by,45);g.globalAlpha=1;
    }
    if(plate){
      g.globalAlpha=plate;panel(7,h-36,130,28,"#151126",3);
      text(c.name,72,171*squash,nameSize(144),"#ffebbf","center",124);
    }
    g.globalAlpha=clamp(1-grow*3,0,1);
    // 名字长就缩字号，不压扁。
    let size=nameSize(144);
    do g.font=size+"px pixel,sans-serif";while(g.measureText(c.name).width>80&&--size>16);
    if(g.globalAlpha)text(c.name,97,37,size,"#ffebbf","center",80);
    g.globalAlpha=1;
  }
  function toolFace(c){
    const cover=c.cover||{},ink=c.ink;
    canvas.width=144;canvas.height=195;g.imageSmoothingEnabled=false;
    frame(c,144,195,1);
    const footer=!!c.note||c.slotsView.length>0;
    field({...c,...cover},144,195,footer?150:192);
    if(c.action){
      if(c.action===1){rect(67,80,10,50,ink);rect(47,100,50,10,ink)}
      else{
        diamond(72,105,15,ink);
        for(const [x,y] of [[72,73],[72,137],[40,105],[104,105]]){
          diamond(x,y,8,ink);if(c.action===2)diamond(x,y,4,"#141323");
        }
        if(c.action===3)diamond(72,105,10,"#141323");
      }
    }else if(!cover.scene&&c.cover){
      const n=footer?(c.slotsView.length?100:79):104;
      art(cover,c.slotsView.length?83:74,footer?(cover.art==="portrait"?150-n/2:104):121,n);
    }
    if(footer&&!cover.scene)rule(c,144,150,false);
    heading(c,13,24,22,119);
    if(c.badge)text(c.badge,13,50,15,ink,"left",117);
    if(c.note)text(c.note,13,169,16,"#fff1d0","left",118);
    else if(c.slotsView.length){
      const lines=c.slotsView,step=Math.min(10,30/lines.length);
      const slots=cardGeometry("preset",lines.map(line=>line.length));
      lines.forEach((line,j)=>{
        const dx=slots?.[3*j+1]??Math.min(17,118/line.length);
        if(slots)return line.forEach((on,i)=>rect(15+dx*i,slots[3*j],dx-4,slots[3*j+2],on?ink:"#443a54"));
        line.forEach((on,i)=>rect(15+dx*i,169+(j-(lines.length-1)/2)*step-step/2,dx-4,lines.length===1?12:Math.max(2,step-2),on?ink:"#443a54"));
      });
    }
  }
  // 同一张封面在详情和词条头部之间连续收起。数值、词条和比较色来自正式局面。
  function coverFace(c,state,cap,t,unitFace,wolf,accent){
    const multi=state.layout?state.layout.count>1:c.pages.length;
    const pose=cardGeometry("cover",[t,+!!multi,+!!c.slots,cap,+!!unitFace]);
    const tuck=multi?t:0,fade=pose?.[0]??Math.max(0,1-5*tuck);
    g.save();
    const single=c.slots&&!multi;
    const edge=pose?.[1]??(single?218-43*t:c.slots?218+Math.max(0,cap-218)*clamp(t*4,0,1):218);
    field(c,W,cap,edge);
    if(!state.background){
      if(pose)art(c,pose[2],pose[3],pose[4]);
      else if(single)art(c,199,130-43*t,169-37*t);
      else art(c,32+167*(1-tuck)**2,134-112*tuck*tuck,(unitFace?169:122)-138*tuck);
      g.globalAlpha=fade;rule(c,W,single?edge:218,true);
    }
    g.restore();crest(c,W,2);
    g.save();g.globalAlpha=fade;
    text(c.rank,32,72,18,c.ink,"left");
    if(unitFace)text(numberText(txt.labels.rail.grade,c.level),77,72,17,"#eee3d5","left");
    if(c.condition&&!state.background){
      // 受伤时借用类型铭牌右侧的分隔线，绝不横穿头像。
      rect(96,(single?edge:218)-4,200,10,"#100b1d");
      rect(98,(single?edge:218)-2,196*clamp(c.condition.ratio,0,1),6,"#77de99");
      if(c.condition.label)text(c.condition.label,32,101,15,"#f9ce8c","left",78);
    }
    g.restore();
    if(!state.background)heading(c,pose?.[5]??32+31*Math.min(1,tuck*1.8),pose?.[6]??36-13*tuck,pose?.[7]??30-8*tuck,158);
    if(state.reading)return;
    if(!unitFace){
      text(c.trait||txt.labels.rail.socketable,32,257,18,c.ink,"left",258);
      c.effects.forEach((v,i)=>{
        text(places[i],32,295+45*i,16,"#bcb1ca","left");
        text(v,91,295+45*i,20,state.diff?.includes(i)?"#ffce6a":i===2?c.glow:"#fff1d0","left",201);
      });
      return;
    }
    if(wolf&&fade&&(!single||t<.2)){
      g.save();g.globalAlpha=single?1-t*5:fade;
      const values=[c.condition?.life??c.hp,c.atk,c.delay+txt.labels.sec];
      values.forEach((v,i)=>{
        const x=[28,136,226][i];
        statIcon(i,x,257);
        text(v,x+29,257,21,state.stats?.[["hp","atk","delay"][i]]||"#fff0d5","left",[74,55,48][i]);
      });
      g.restore();
    }
    if(state.background)return;
    if(c.labels){
      c.base.forEach((v,i)=>{
        text(c.labels[i],30,300+43*i,16,"#bcb1ca","left",67);
        text(v,102,300+43*i,19,"#fff1d0","left",187);
      });
      return;
    }
    const [first,second]=c.summary||[c.base.slice(0,2).join("，"),c.base[2]];
    const words=cardGeometry("summary",[single?t:tuck,+!!single,first.length,+!!c.domain,cap,+!!wolf]);
    if(words){
      text(first,words[0],words[1],words[2],single?"#fff0dc":"#f4e9d8","left",words[3]);
      if(single){text(second,words[4],words[5],words[2],accent,"left",words[6]);return}
    }
    if(single){
      const progress=t*t*(3-2*t);
      text(first,30-2*progress,299-90*progress,21-2*progress,"#fff0dc","left",262);
      text(second,30-2*progress,338-99*progress,21-2*progress,accent,"left",262);
      return;
    }
    const q=Math.min(1,tuck*1.6),width=clamp(first.length*16,105,157);
    const y=words?.[1]??(c.domain?294:cap-134+114*tuck-(wolf?0:15)*(1-tuck));
    const size=words?.[2]??Math.round(22-5*tuck);
    if(!words)text(first,30-10*q,y,size,"#f4e9d8","left",260-(260-width)*q);
    const sx=words?.[4]??30+(width-10)*q;
    const clauses=second.split(" · ");
    const lines=!c.domain&&second.length>13?(clauses.length===2?clauses:second.match(/.{1,13}/gu)):[second];
    const split=lines.length===2&&(words?words[7]:tuck<.4);
    (split?lines:[second]).forEach((v,i)=>text(v,sx,(words?.[5]??y+39*clamp((1-tuck)*2.5,0,1))+i*29,size,c.id==="wolf"?"#99d6ff":c.id==="fox"?"#ffad7c":accent,"left",words?.[6]??Math.min(251,300-sx)));
    if(c.domain){
      const words=txt.labels.domain+"  "+c.domain;
      const lines=words.match(/.{1,14}/gu);
      (lines.length<=3?lines:[words.slice(0,14),words.slice(14,28),words.slice(28)]).forEach((v,i)=>text(v,30,365+25*i,17,i?"#eee7de":c.ink,"left",260));
    }
    if(tuck>.78){
      g.save();g.globalAlpha=(tuck-.78)/.22;
      text(txt.labels.rail.close,268,23,15,"#c9bdd6","right");
      for(let j=0;j<5;j++)for(let d of [-1,1])rect(282+d*j*2,18+j*2,3,2,c.ink);
      g.restore();
    }
  }
  const plate=createPlatePainter(g,{frame,field,heading,text,art,crest,rule,wash,rect,diamond,seal,hole,statIcon,panel});
  function paint(c,mode,back,state,view){
    if(["station","small","reference"].includes(mode)){canvas.recipe={c};canvas.tabs=null}
    if(mode==="tab"){
      if(assets.rail){
        canvas.width=144;canvas.height=Math.round(tabHeight+(fullHeight-tabHeight)*state.grow);
        if(plate)return plate(c,state,[Plate.TAB,canvas.height]);
        frame(c,144,canvas.height,1);field(c,144,canvas.height,canvas.height-3);
        heading(c,11,25,26,121);text(c.badge??c.level??c.rank??"",12,54,18,c.ink,"left",116);
      }else tabCard(c,state.grow);
      return;
    }
    const big=mode==="open",mini=mode==="mini",wolf=c.art==="portrait";
    const accent=c.kind==="boss"?mixColor(c.glow,"#fff2db",.48):c.glow;
    const unitFace=c.slots||c.kind==="boss"||c.kind==="visitor";
    const t=big&&c.slots&&!back?state.unfold:0;
    if(mode==="folio"){
      canvas.width=320;canvas.height=426;g.imageSmoothingEnabled=false;
      if(plate)return plate(c,state,[Plate.FOLIO,+!!c.cover.scene]);
      frame(c,320,426,2);
      if(assets.rail){
        field({...c,...c.cover},320,426,198);
        if(!c.cover.scene)art(c.cover,199,128,120);
        wash(6,146,308,274,[[0,"#14132300"],[.25,"#141323"],[1,"#141323"]]);
        heading(c,32,36,30,222);

        rule(c,320,188,false);return;
      }
      panel(11,12,298,401,"#1d182b",6);
      for(let i=0;i<150;i+=3)rect(12,15+i,296,3,mixColor(c.ink,"#1d182b",.76+.23*i/150));
      if(c.cover.scene)scene(c.cover,12,15,296,150);
      else{seal(c,160,86,65);art(c.cover,160,86,106)}
      rect(12,165,296,3,c.ink);
      panel(40,144,240,46,c.ink,7);panel(43,147,234,40,"#251d34",6);
      diamond(55,166,4,c.ink);diamond(265,166,4,c.ink);
      text(c.name,160,167,24,"#ffedc7","center",196);
      return;
    }
    if(mode==="reference"){
      if(plate){
        canvas.width=144;canvas.height=195;g.imageSmoothingEnabled=false;
        const rows=c.slotsView;
        return plate(c,state,[Plate.REFERENCE,+!!c.cover?.scene,c.action||0,+!!c.cover,+(c.cover?.art==="portrait"),
          +!!c.badge,+!!c.note,rows.length,...rows.map(row=>row.length),...rows.flatMap(row=>row.map(v=>+!!v))]);
      }
      if(assets.rail)return toolFace(c);
      canvas.width=144;canvas.height=195;g.imageSmoothingEnabled=false;
      frame(c,144,195,1);
      const tint=mixColor(c.ink,"#181427",.78);
      panel(7,8,130,179,"#161224",5);
      if(c.cover?.scene){scene(c.cover,8,10,128,144);rect(8,154,128,2,c.ink);if(c.badge)panel(10,10,46,18,"#161224",4)}
      else seal(c,72,81,44);
      if(c.cover&&!c.cover.scene)art(c.cover,72,77,90);
      else if(!c.cover){
        for(let j=0;j<3;j++){
          const y=52+j*19;
          panel(48,y,48,16,tint,3);rect(51,y,42,2,c.ink);
          for(const x of [57,69,81])rect(x,y+5,5,7,c.ink);
        }
      }
      if(c.ratio!=null){rect(16,140,112,7,"#0d0916");rect(18,141,Math.round(108*clamp(c.ratio,0,1)),5,c.ink)}
      if(c.badge)text(c.badge,33,19,17,c.ink,"center",42);
      if(c.live){diamond(18,19,6,c.ink);diamond(18,19,2,"#fff6d8")}
      c.slotsView.forEach((line,j)=>line.forEach((on,i)=>{
        const x=72-line.length*8+16*i,y=150-7*(c.slotsView.length-1-j);
        rect(x,y,12,4,on?c.ink:tint);
      }));
      text(c.name,72,172,nameSize(144),"#ffebbf","center",120);
      return;
    }
    if(mode==="leaf"){
      const leafHeight=state.reading?readingLayout.leaf:140;
      canvas.width=leafWidth;canvas.height=leafHeight;
      const ink=mixColor(c.ink,"#655167",.38);
      frame({...c,ink},leafWidth,leafHeight,1);
      g.translate(-8,0);
      const rowY=j=>state.reading?leafHeight/2+(j-1)*readingLayout.spacing:state.fine?65+(j-1)*38:70+(j-1)*spacing;
      if(assets.rail&&!state.reading&&!state.inspect){
        g.globalAlpha*=(state.inkStep??16)/16;const lines=state.pages[state.index],p=state.flow||0
        const echo=state.echo?.group===state.index?state.echo:null
        const returning=Math.floor(state.returnIndex/3)===state.index
        const isHere=returning||state.preview>=0&&Math.floor(state.preview/3)===state.index
        const tone=returning?state.returnCard.glow:isHere?state.rune.glow:echo?.color||c.ink
        const cue=echo?.cue
        const progress=cue?Math.min(1,echo.step*25/cue.profile.fadeMs):echo?.step/24
        const level=isHere?1:echo?1-progress:0
        if(!plate&&level>0){g.save();g.globalAlpha=level;rect(12,15,3,110,tone);g.restore()}
        const words=lines.map((line,j)=>{
          const value=line.phrase||line.text,fmt=txt.labels.rail;
          if(value===txt.lineText.empty)return value;
          return j===0?fmt.eventPart.replace("{when}",value.replace(/，$/,"")):
            j===1?fmt.targetPart.replace("{who}",value.replace(/^对/,"")):
            fmt.resultPart.replace("{value}",value.replace(/。$/,""));
        })
        const measure=(word,n)=>{g.font=n+"px pixel,sans-serif";return g.measureText(word).width}
        const term=state.layout?.terms[state.index];
        const gutter=term?.label?68:0;
        const limit=276-gutter;
        if(!plate&&gutter){
          const color=term.sign>0?"#84edb0":term.sign<0?"#ff9987":"#d8cdeb";
          const settle=(1-state.markStep/8)**2;
          rect(79,30,2,80,mixColor(color,"#211832",.56-.42*settle));
          text(term.label,45,70+Math.round(5*settle),21,color,"center",60);
        }
        let n=22
        const widthsAt=size=>words.map((w,i)=>Math.ceil(measure(w,size))+(lines[i].rune?size+8:0))
        while(n>19 && widthsAt(n)[0]+widthsAt(n)[1]>limit)n--
        const measured=widthsAt(n)
        const phrase=[gutter,+!!term,...measured,n,...lines.map(line=>line.rune?n+8:0)];
        if(plate){
          const slot=value=>(value??-1)-3*state.index;
          const flags=lines.map((line,j)=>{
            const different=term?term.changed?.[j]&&!(j===2&&term.label):state.diff?.includes(3*state.index+j);
            return +!!line.open+2*!!different;
          });
          canvas.seals=[];
          plate(c,state,[Plate.LEAF,...phrase,p,+!!state.fine,state.markStep??8,level,
            slot(state.preview),slot(state.returnIndex),slot(state.lit),echo?.slot??-1,+!!state.ready,...flags,+!!cue?.profile.paint],
            {lines,words,echo,tone,cue,level,progress,term});
        }else{
        const layout=cardGeometry("phrase",phrase)
        let xs=[],ys=[]
        if(layout){
          canvas.seals=lines.map((line,j)=>{
            const [tx,ty,x,y,side,left,width,textWidth]=layout.subarray(8*j,8*j+8)
            xs.push(tx);ys.push(ty)
            return {x,y,side,left,width,textWidth}
          })
        }else{
          const widths=measured.map(w=>Math.min(w,limit))
          const pair=!term&&widths[0]+widths[1]<=limit
          const tail=!term&&!pair&&widths[1]+widths[2]<=limit
          const center=w=>Math.round(160+(gutter-w)/2)
          xs=widths.map(center)
          if(pair){xs[0]=center(widths[0]+widths[1]);xs[1]=xs[0]+widths[0]}
          if(tail){xs[1]=center(widths[1]+widths[2]);xs[2]=xs[1]+widths[1]}
          ys=pair?[50,50,90]:tail?[50,90,90]:[33,70,107]
          canvas.seals=lines.map((line,j)=>{
            const left=xs[j],gap=line.rune?n+8:0
            xs[j]+=gap
            return {x:left+(n+3)/2,y:ys[j]-70,side:n+5,left,width:widths[j],textWidth:widths[j]-gap}
          })
        }
        lines.forEach((line,j)=>{
          const k=3*state.index+j,y=rowY(j),incoming=k===state.returnIndex?state.returnCard:state.rune
          const preview=k===state.preview||k===state.returnIndex,lit=preview||k===state.lit
          const tone=preview?incoming.glow:echo?.color||c.ink
          const changing=echo&&echo.slot===j
          const raw=preview?incoming.effects[j]:line.text
          const dim=state.ready&&!line.open
          g.save()
          if(dim)g.globalAlpha=.57
          if(lit||changing){
            g.save();g.globalAlpha=lit?1:level
            panel(18,y-19,284,38,mixColor(tone,"#161326",.78),5)
            rect(296,y-12,3,24,tone);g.restore()
          }
          g.save()
          if(p>0){
            g.globalAlpha*=Math.max(0,1-2*p)
            g.translate(43,y);g.scale(1-.3*p,1-.3*p);g.translate(-43,-y)
          }
          if(line.open){
            hole(43,y,15,lit?"#fff1ae":line.rune?.glow|| (state.ready?"#f7d695":"#86708a"))
            hole(43,y,13,"#100e20")
            if(k===state.returnIndex){
              rect(37,y,12,2,tone);rect(47,y-6,2,7,tone)
              for(let q=0;q<5;q++){rect(36+q,y-q,2,2,tone);rect(36+q,y+q,2,2,tone)}
            }else if(!line.rune&&!lit){rect(38,y-1,11,2,"#e6c799");rect(42,y-5,2,10,"#e6c799")}
            if(changing&&cue?.profile.paint){
              if(level>0){
                g.save()
                try{
                  g.translate(43,y)
                  g.beginPath();g.rect(-23,-21,46,42);g.clip()
                  cue.profile.paint({g,tone,inward:cue.inward,progress})
                }finally{g.restore()}
              }
            }else if(changing){g.save();g.globalAlpha=level;g.strokeStyle=tone;g.lineWidth=2;g.beginPath();g.arc(43,y,16+5*(1-level),0,Math.PI*2);g.stroke();g.restore()}
          }else{diamond(43,y,6,"#8b809c");diamond(43,y,3,"#191425")}
          g.restore()
          const a=clamp(p*1.65,0,1),b=clamp((p-.38)/.62,0,1)
          if(term?term.changed?.[j]&&!(j===2&&term.label):state.diff?.includes(3*state.index+j))rect(14+gutter,y-9,3,18,"#ffd18a");
          const color=line.rune?.glow||(j===2?c.glow:"#f6ead7")
          if(preview){
            text(places[j],68,y,16,tone,"left")
            text(line.text,110,y-9,13,"#b7adbf","left",180)
            text(raw,110,y+8,18,tone,"left",182)
          }else{
            const offset=changing?Math.round(6*level*level):0
            g.save();g.globalAlpha*=1-a
            text(places[j],68,y,16,lit?tone:"#bbafce","left")
            text(raw,110-18*a+offset,y,18,color,"left",184+18*a-offset)
            g.restore()
            if(b>0){
              g.save();g.globalAlpha*=b
              text(words[j],xs[j]+10*(1-b),ys[j]+(y-ys[j])*(1-b)*.36,n,color,"left",canvas.seals[j].textWidth)
              g.restore()
            }
          }
          g.restore()
        })
        }
      }else if(plate){
        const lines=state.pages[state.index],local=value=>(value??-1)-3*state.index;
        plate(c,state,[Plate.INSET,+!!state.reading,+!!state.fine,readingLayout.spacing,leafHeight,
          local(state.preview),local(state.lit),local(state.source),...lines.map(line=>+!!line.open+2*!!line.rune)],{lines});
      }else state.pages[state.index].forEach((line,j)=>row(rowY(j),j,line,3*state.index+j));
      if(state.inspect||state.insetArt){
        for(const [j,line] of state.pages[state.index].entries()){
          const icon=state.preview===3*state.index+j?state.rune:line.rune;
          if(icon)art(icon,43,rowY(j),20);
        }
        if(!state.inspect)return;
        const scale=state.fine?2:1;
        for(const [i,page] of state.pages.entries()){
          if(!state.fine&&i!==state.index)continue;
          const offset=state.fine?rimX(i,state.pages.length,1)*scale:0;
          g.save();g.translate(160+offset,leafHeight);g.scale(scale,scale);
          ticks(g,page,c.ink,state.lit-i*3);g.restore();
        }
      }
      return;
    }
    // 过渡时两个容器只提供底图，头像与名牌在两端坐标之间只画一次。
    if(mode==="travel"){
      const d=state.detail,full=view.geometry.height,short=state.height;
      const mix=(a,b)=>a+(b-a)*d;
      const pose=assets.rail&&cardGeometry("travel",[d,full,short,+!!state.battle,+!!c.pages.length,state.unfold]);
      const h=canvas.height=pose?pose[0]:Math.round(mix(short*W/144,full));
      canvas.width=W;g.imageSmoothingEnabled=false;
      view.layers??=["station","open"].map(kind=>{
        const plane=document.createElement("canvas");
        return {kind,plane,draw:painter(plane)};
      });
      g.save();
      for(const {kind,plane,draw} of view.layers){
        draw(c,kind,false,{...state,background:true},view);
        g.globalAlpha=kind==="open"?d:1-d;
        g.drawImage(plane,0,0,W,h);
        g.globalCompositeOperation="lighter";
      }
      g.restore();
      if(pose){
        g.save();g.beginPath();g.rect(12,12,296,pose[1]);g.clip();
        art(c,pose[2],pose[3],pose[4]);
        g.globalAlpha=d;rule(c,W,pose[5],false);g.restore();
        heading(c,pose[6],pose[7],pose[8],pose[9]);
        return;
      }
      const stretch=state.battle?1:0,tuck=c.pages.length?state.unfold:0;
      const label=198+((c.pages.length?37:205)-198)*state.unfold;
      if(assets.rail){
        const size=169-121*tuck;
        g.save();g.beginPath();g.rect(12,12,296,mix((short-20-36*stretch)/short,(label+22)/full)*h-12);g.clip();
        art(c,mix(182,199*(1-tuck)+41*tuck),mix(state.battle?90/short:110/195,(label-size/2+21)/full)*h,mix((state.battle?100:118)*W/144,size));
        g.globalAlpha=d;rule(c,W,mix((state.battle?139:168)/short,(label+21)/full)*h,false);g.restore();
        heading(c,mix(29,32+42*tuck),mix(26/short,36/full)*h,Math.round(mix(50,30)),mix(257,178));
        return;
      }
      const size=184-136*tuck;
      const nameY=mix(1-24/short,label/full)*h;
      g.save();
      g.beginPath();g.rect(12,12,296,mix((short-36-22*stretch)/short,(label+26*tuck)/full)*h-12);g.clip();
      art(c,mix(160,160-111*tuck),mix(state.battle?80/short:91/195,(label-size/2+2+22*tuck)/full)*h,
        mix((state.battle?134:106)*W/144,size));
      g.restore();
      const half=mix(144,82),hh=mix(30,20);
      panel(160-half,nameY-hh,half*2,hh*2,c.ink,8);
      panel(163-half,nameY-hh+3,half*2-6,hh*2-6,"#21172d",6);
      text(c.name,160,nameY,Math.round(mix(nameSize(W),26)));
      return;
    }
    if(mode==="station"){
      const h=state.height,stretch=state.battle?1:0;
      canvas.width=144;canvas.height=h;g.imageSmoothingEnabled=false;
      // 卡面分两层：底图（框、头像、等级、名牌）只在内容变了才重画，按内容缓存；
      // 挂件（血条、士气条、冷却条、状态字）画在底图上面，各按自己的节奏变，不带着底图重画。
      if(!state.baseOnly)g.drawImage(stationBase(c,state),0,0);
      else if(plate){
        return plate(c,state,[Plate.STATION,+(c.sp!=null),+!!state.formation,+!!state.battle,+wolf,h,+!!state.background,+(c.level>=100)]);
      }else{
        frame(c,144,h,1);
        if(assets.rail){
          field(c,144,h,h-3);
          if(!state.background){
            const person=c.sp!=null;
            // 画面下沿固定在状态行上方，状态变化时头像不跳动。
            const pose=cardGeometry("portrait",[+person,+!!state.formation,+!!state.battle,+!!wolf,h]);
            const edge=pose?.[0]??(person||state.formation?statusTop(person)-4:h-6);
            const size=person?87:state.formation?94:state.battle?111:128;
            g.save();
            if(person||state.formation){g.beginPath();g.rect(4,5,136,edge-5);g.clip()}
            if(pose)art(c,pose[2],pose[3],pose[1]);
            else art(c,person?85:state.formation&&wolf?81:80,person?84:state.formation?85:state.battle?98:118,size);
            g.restore();
            const fade=pose?.[4]??(person||state.formation?edge-13:h-(state.battle?54:33));
            wash(4,fade,136,h-fade-4,[[0,"#100d2000"],[1,"#100d20ed"]]);
            heading(c,11,25,26,121);
            text(c.badge??c.level,c.level>=100?30:25,54,18,"#ffe2a0","center",45);
          }
          crest(c,144,1);
        }else{
        const sky=g.createRadialGradient(72,69,5,72,69,80);
        sky.addColorStop(0,mixColor(c.glow,"#18122b",.42));sky.addColorStop(1,"#121022");
        panel(7,8,130,h-16,sky,6);
        for(let i=0;i<24;i++)rect(13+(i*71)%118,15+(i*47)%96*(h-50)/96,2,2,mixColor(c.glow,"#241b33",.45));
        // 带状态的单位（战场上的部下、层主、来客）头像让出一行给状态图标。
        if(!state.background){
          if(c.sp!=null)art(c,72,57,96);
          else if(state.formation&&wolf)art(c,72,72,122);
          else art(c,72,state.battle?80:91,106+28*stretch);
        }
        {
          const size=state.battle?18:25,x=state.battle?24:30,y=state.battle?21:24;
          g.font=size+"px pixel,sans-serif";g.textAlign="center";g.textBaseline="middle";
          g.lineJoin="round";g.lineWidth=state.battle?3:4;g.strokeStyle="#110e1b";
          g.strokeText(c.badge??c.level,x,y,45);g.fillStyle="#ffe2a0";g.fillText(c.badge??c.level,x,y,45);
        }
        crest(c,144,1);
        panel(7,h-36,130,28,"#151126",3);if(!state.background)text(c.name,72,h-24,nameSize(144));
        }
        if(!state.formation&&stretch>0){
          g.save();g.beginPath();g.rect(8,0,128,h-36);g.clip();
          g.globalAlpha=stretch;
          g.translate(0,Math.round((stretch-1)*24));
          panel(9,138,126,20,"#0d0a16",4);
          panel(12,141,120,8,"#76d78e",2);rect(14,141,116,2,"#c6ffb0");
          panel(12,152,120,3,c.glow,1);g.restore();
        }
        return;
      }
      const rail=assets.rail?cardGeometry("station",[h,+(c.sp!=null),+!!state.formation,state.meter?.st?.length||0]):null;
      if(assets.rail){
        const bar=(y,value,ink)=>{
          if(CardKit.present.skin("meter",g,y,Math.round(122*clamp(value,0,1)),ink))return;
          rect(10,y,124,7,"#0d0916");
          rect(11,y+1,Math.round(122*clamp(value,0,1)),5,ink);
        };
        const revive=state.meter?.revive;
        if(c.sp!=null)bar(rail?.[0]??h-29,c.sp,"#91b4ff");
        if(c.condition||state.formation&&wolf)bar(rail?.[1]??h-(state.formation?29:20),revive??c.condition?.ratio??1,revive!=null?"#aba0cc":"#76d78e");
      }else if(c.condition&&!state.battle){
        if(c.sp!=null){rect(10,h-54,124,7,"#0d0916");rect(11,h-53,Math.round(122*c.sp),5,"#91b4ff")}
        rect(10,h-46,124,7,"#0d0916");
        rect(11,h-45,Math.round(122*c.condition.ratio),5,"#77de99");
      }
      if(!assets.rail&&state.formation&&wolf){
        // 倒下时血条改成复活进度。
        const {revive}=state.meter||{},hp=Math.round(118*(revive??c.condition?.ratio??1));
        panel(10,161,124,11,"#0d0a16",3);
        if(hp>3)panel(13,164,hp,5,revive!=null?"#aba0cc":"#76d78e",2);
      }
      const meter=state.meter;
      if(meter){
        const y=rail?.[2]??(assets.rail?h-(c.sp!=null?38:20):state.battle?(wolf?174:151):h-62),person=c.sp!=null;
        const statusY=rail?.[3]??statusTop(person);
        if(meter.p>0&&!(rail&&CardKit.present.skin("charge",g,y,meter.p,meter.ink))){
          panel(10,y,124,7,"#0e0b1b",2);
          panel(12,y+1,Math.max(4,Math.round(120*meter.p)),5,meter.ink,2);
        }
        if(meter.fall){
          rect(8,8,128,statusY-10,"#0f0d1c99");
          if(!(rail&&CardKit.present.skin("fallen",g,statusY)))SKULL.forEach((r,j)=>[...r].forEach((ch,i)=>{if(ch==="#")rect(12+i*2,statusY+4+j*2,2,2,"#cfc6e6")}));
        }
        // 层数看亮度：1–4 层暗，5–9 层亮，10 层起描边并一明一暗；加层时弹一下。具体数在悬停的详情里。
        meter.st?.forEach(([k,tier],i)=>{
          const at=4+i*5;
          const {x,y,size}=rail?{x:rail[at],y:rail[at+1],size:rail[at+2]}:statusCell(meter.st.length,i,person),grow=meter.pop===k?3:0;
          rect(x-1,y-1,size+2,size+2,"#100e20");
          g.save();
          if(!tier)g.globalAlpha=.62;
          const top=rail?rail[at+(grow?4:3)]:assets.rail&&person?Math.min(y-grow,h-39-size-2*grow):y-grow;
          g.drawImage(signOf(k,size),x-grow,top,size+2*grow,size+2*grow);
          if(tier===2){
            g.globalAlpha=meter.dim?.4:1;g.strokeStyle=assets.runeGlow[k]||"#ffd376";g.lineWidth=2;
            g.strokeRect(x-1,y-1,size+2,size+2);
          }
          g.restore();
        });
      }
      if(c.slots)paintRim(g,c,state,144,h);
      return;
    }
    const geometry=big&&c.slots&&!back?view.geometry:null;
    const w=big?W:mini?40:112,h=big?Math.round(geometry?.height||(state.reading?readingLayout.height:H)):mini?40:152;
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);
    g.imageSmoothingEnabled=false;
    if(mini){
      if(plate)return plate(c,state,[Plate.MINI]);
      hole(19,19,18,c.ink);hole(19,19,16,"#16122a");hole(19,19,12,mixColor(c.ink,"#16122a",.72));
      art(c,20,20,22);return;
    }
    const cap=Math.round(geometry?.cover||h);
    if(plate&&!big&&!back)return plate(c,state,[Plate.SMALL,+!!state.loose,+(state.count>1),+!!c.trait,+!!c.slots]);
    frame(c,w,cap,big?2:1);
    if(plate&&back){
      const copy=big&&c.domain?plateContent(c,state,Plate.BACK,accent):null;
      return plate(c,state,[Plate.BACK,+big,w,h,copy?.parts.length||0],copy);
    }
    if(back&&big&&c.domain){
      crest(c,w,2);
      text(c.name,w/2,h/2-106,27,c.ink);
      text(txt.labels.domain,w/2,h/2-56,20);
      c.domain.match(/.{1,12}/gu).forEach((line,i)=>text(line,w/2,h/2+i*32,19));
      return;
    }
    if(back){
      const x=w/2,y=h/2;
      for(let j=18;j<h-12;j+=14)for(let i=16;i<w-12;i+=14)diamond(i+(j%28===4?4:0),j,2,"#362944");
      diamond(x,y,big?128:42,c.ink);diamond(x,y,big?124:40,"#1b152d");
      seal(c,x,y,big?74:26);
      for(const sign of [-1,1])diamond(x,y+sign*(big?146:50),big?8:2,c.ink);

      // 背面纹章
      for(const s of [-1,1]){
        for(let i=0;i<7;i++)rect(x+s*(i+1)*(big?5:2),y+(i-2)*(big?4:2),big?5:2,big?14:5,c.ink);
      }
      diamond(x,y,big?12:5,c.glow);return;
    }
    if(!big){
      if(assets.rail){
        field(c,w,h);heading(c,11,21,20,92);
        text(c.rank,11,43,14,c.ink,"left");
        if(state.count>1)text(numberText(txt.coefficient,state.count),100,43,16,"#fff6dc","right");
        art(c,60,state.loose?81:94,state.loose?50:62);
        if(c.trait&&state.loose)text(c.trait,56,126,15,c.ink);
        if(c.slots)paintRim(g,c,state,w,h);
        return;
      }
      if(!c.slots)seal(c,56,state.loose?60:70,state.loose?25:32);art(c,56,state.loose?60:70,c.slots?78:48);
      text(c.rank,state.count>1?40:56,19,14,c.ink);text(c.name,56,126,nameSize(112));
      if(state.count>1)text(numberText(txt.coefficient,state.count),81,20,16,"#fff0cf");
      if(c.trait&&state.loose)text(c.trait,56,103,15,c.ink);
      if(c.slots)paintRim(g,c,state,w,h);
      return;
    }
    const low=c.pages.length?37:205;
    const nameY=Math.round(unitFace?198+(low-198)*t:214);
    g.save();
    if(assets.rail){
      g.beginPath();g.rect(5,5,w-10,cap-10);g.clip();
      if(plate){
        const copy=plateContent(c,state,Plate.COVER,accent);
        plate(c,state,[Plate.COVER,t,+(state.layout?state.layout.count>1:c.pages.length>0),+!!c.slots,cap,
          +!!unitFace,+wolf,+!!state.background,+!!state.reading,c.condition?clamp(c.condition.ratio,0,1):-1,
          +!!c.condition?.label,c.effects?.length||0,c.labels?c.base.length:-1,copy.first.length,
          +(copy.lines.length===2),copy.parts.length],copy);
      }else coverFace(c,state,cap,t,unitFace,wolf,accent);
    }else{
      g.beginPath();g.rect(10,10,w-20,cap-20);g.clip();
      const sky=g.createRadialGradient(160,nameY/2,5,160,nameY/2,159);
      sky.addColorStop(0,mixColor(c.glow,"#211334",.52));sky.addColorStop(1,"#121125");
      const tuck=c.summary||c.pages.length?t:0;
      g.save();g.beginPath();g.rect(14,12,292,nameY-12+26*tuck);g.clip();
      panel(14,12,292,214,sky,8);
      for(let i=0;i<68;i++){
        const x=24+(i*103)%270,y=36+(i*47)%175;
        if(i%13===0)diamond(x,y,3,c.glow);
        else rect(x,y,2,2,mixColor(c.glow,"#18122b",.52));
      }
      if(!unitFace)seal(c,160,110,75);
      const size=unitFace?184-150*tuck:96;
      if(!state.background)art(c,160-127*tuck+(c.summary?22*(1-tuck):0),unitFace?nameY-size/2+2+3*tuck:110,size);
      g.restore();
      crest(c,w,2);
      const fade=c.summary||c.pages.length?Math.max(0,1-1.6*t):1;
      g.save();g.globalAlpha=fade;
      if(c.summary){
        text(c.rank+" · "+numberText(txt.level,c.level),31,67,15,c.ink,"left",109);
      }else text(c.rank,36,36,16,c.ink,"left");
      if(unitFace&&!c.summary)text(numberText(txt.level,c.level),36,58,14,"#e2d9c7","left");
      g.restore();
      if(!tuck&&!state.background)rect(13,nameY-1,294,3,c.ink);
      if(c.condition&&!state.background&&t<.5){
        const y=nameY-29;
        rect(30,y,260,5,"#100b1d");
        rect(30,y,Math.round(260*c.condition.ratio),5,"#77de99");
        if(c.condition.label){
          const w=Math.min(260,c.condition.label.length*15+10);
          panel(26,y-27,w,26,"#140e21ed");
          text(c.condition.label,31,y-14,15,"#f9ce8c","left",w-10);
        }
      }
      if(!state.noFlip){
      g.save();g.translate(0,-5*tuck);
      panel(246,24,24,30,"#9890ad");panel(248,26,20,26,"#1d192d");
      panel(254,30,24,30,c.ink);panel(256,32,20,26,"#242239");diamond(265,44,5,c.ink);
      g.restore();
      }
      if(c.kind==="rune"){
        if(c.trait)text(c.trait,160,251,16,c.ink);
        for(const sign of [-1,1])diamond(160+sign*80,nameY,12,c.ink);
        panel(80,nameY-20,160,40,c.ink,12);panel(83,nameY-17,154,34,"#18132a",10);
      }else if(!state.background){
        const cut=wolf?10:2;
        panel(78,nameY-20,164,41,c.ink,cut);panel(81,nameY-17,158,35,"#24192d",cut);
        for(const x of [92,226])diamond(x,nameY,4,c.ink);
      }
      if(!state.background)text(c.name,160,nameY,26);
    }
    if(!plate&&unitFace&&t<1/1.8&&(state.reading||!assets.rail)){
      g.save();g.globalAlpha=Math.max(0,1-t*1.8);
      if(state.reading){
        if(wolf){
          text(numberText(txt.hp,c.condition?.life??c.hp),90,267,23,state.stats?.hp,"center",138);
          text(numberText(txt.atk,c.atk),225,267,23,state.stats?.atk);
          text(numberText(txt.delay,c.delay),160,305,22,state.stats?.delay);
        }
        c.base.forEach((value,i)=>{
          const y=360+i*99;
          rect(32,y-25,256,1,"#493851");
          diamond(42,y,4,c.ink);
          text((c.labels||[txt.when,txt.affected,txt.effect])[i],61,y,20,"#cdbfd8","left");
          text(value,37,y+40,25,i===2?accent:"#fff1d0","left",246);
        });
      }else{
      if(wolf){
        text(numberText(txt.hp,c.condition?.life??c.hp),72,nameY+50,16,state.stats?.hp,"center",110);text(numberText(txt.atk,c.atk),169,nameY+50,16,state.stats?.atk);text(numberText(txt.delay,c.delay),252,nameY+50,16,state.stats?.delay);
      }
      c.base.forEach((value,i)=>{
        const y=nameY+(wolf?101:84)+i*(wolf?42:49);
        if(i)rect(32,y-21,256,1,"#493851");
        diamond(42,y,4,c.ink);
        text((c.labels||[txt.when,txt.affected,txt.effect])[i],66,y,15,"#bcb1ca","left");
        text(value,111,y,17,i===2?accent:"#fff1d0","left",180);
      });
      }
      g.restore();
    }else if(!unitFace&&!assets.rail){
      for(const sign of [-1,1])rect(160+sign*65-49,251,98,2,mixColor(c.ink,"#211a30",.56));
      if(!c.trait)diamond(160,251,5,c.ink);
    }
    function row(y,i,line,index){
      const preview=state.preview===index,lit=state.lit===index||preview;
      const tall=state.reading&&line;
      if(lit||state.source===index)panel(17,y-(tall?36:19),286,tall?72:38,
        state.source===index?"#273b5c":preview?"#633327":mixColor(c.ink,"#171428",.77),6);
      else if(i)rect(28,y-(tall?readingLayout.spacing:state.fine?38:line?spacing:50)/2,264,1,"#473951");
      if(line?.open){
        hole(43,y,14,lit?"#fff7bb":state.ready?c.ink:"#937350");hole(43,y,12,"#100e1f");
        hole(43,y,8,"#342b43");hole(43,y,6,"#0d0d1a");
        if(!line.rune){rect(40,y,8,2,c.ink);rect(43,y-3,2,8,c.ink)}
      }else diamond(42,y,5,c.ink);
      if(tall){
        text(places[i],69,y-16,19,"#cdbfd8","left");
        text(preview?state.rune.effects[i]:line.text,69,y+13,24,state.diff?.includes(index)?"#ffce6a":preview?state.rune.glow:line.rune?.glow||"#fff1d0","left",226);
        return;
      }
      text(places[i],66,y,15,"#bcb1ca","left");
      text(preview?state.rune.effects[i]:line?.text??c.effects[i],111,y,16,state.diff?.includes(index<0?i:index)?"#ffce6a":preview?state.rune.glow:line?.rune?.glow||"#fff1d0","left",180);
    }
    if(plate){
      plate(c,state,[Plate.FOOT,h,t,+!!c.slots,+(c.kind==="unit"),+!!unitFace,+!!state.reading,c.effects?.length||0,+!!state.noFlip,+!!wolf,c.base?.length||0],{accent});
    }else if(c.slots){
      g.save();g.globalAlpha=Math.max(0,1-t*8);
      const y=h-(c.kind==="unit"?42:31);
      for(const d of [-1,1]){
        rect(160+d*81-52,y,104,2,mixColor(c.ink,"#211a30",.56));
        diamond(160+d*29,y,3,c.ink);
      }
      for(let j=0;j<6;j++)for(const d of [-1,1])rect(158+d*(11-2*j),y+(j-2)*(2-4*t),4,3,c.ink);
      g.restore();
    }else if(!unitFace){
      if(state.reading){
        c.effects.forEach((value,i)=>{
          const y=322+109*i;
          text(places[i],42,y,20,"#cdbfd8","left");
          text(value,42,y+42,24,state.diff?.includes(i)?"#ffce6a":"#fff1d0","left",238);
        });
      }else if(!assets.rail)rows.forEach((y,i)=>row(y,i,null,-2));
      if(!state.noFlip)for(let j=0;j<4;j++)for(const d of [-1,1])rect(158+d*(8-2*j),h-23+j*2,4,3,c.ink);
    }
    g.restore();
    if(geometry&&t>0)drawStack(g,view,state);
    if(geometry)paintRim(g,c,state,w,geometry.base,geometry);
    if(geometry&&assets.rail&&(geometry.reveal?geometry.reveal.icon>0:t>.018)){
      // 单独绘制，避免叶片缓存和底边同时保留一份图标。
      const alpha=geometry.reveal?.icon??runePresentation(t).icon;
      for(const {k,j,icon,at} of gemPositions(t,geometry,view,state)){
        // 让位时图标会超出主卡左沿，交给同一帧的独立画布。
        if(state.visual&&state.preview===3*k+j&&state.rune){
          state.visual.displace(canvas,icon.uid,at,state.slip);
          continue;
        }
        if(state.visual)canvas.drawnRunes.push(icon.uid);
        g.save();g.globalAlpha*=alpha;
        g.translate(at.x,at.y);g.rotate(at.a);g.scale(at.size/40,at.size/40);
        if(plate)plate(icon,state,[Plate.MINI,1]);
        else{
          hole(0,0,18,icon.ink);hole(0,0,16,"#16122a");hole(0,0,12,mixColor(icon.ink,"#16122a",.72));
          art(icon,0,0,22);
        }
        g.restore();
      }
    }
  }
  return (...args)=>{
    paint(...args);
    CardKit.present.painted(canvas,args[1]);
  };
}
