// 隔离的展示数据，不持有引擎局面。
const places=[txt.when,txt.effect,txt.bonus];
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
const statusTop=person=>person?107:135;
const statusCell=(count,i,person)=>{
  const size=Math.min(24,Math.floor(124/count)-3);
  return {x:10+i*(size+3),y:statusTop(person)+Math.round((24-size)/2),size};
};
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
function painter(canvas) {
  const g=canvas.getContext("2d");
  g.imageSmoothingEnabled=false;
  function rect(x,y,w,h,c) {g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
  function panel(x,y,w,h,c,b=4){
    rect(x+b,y,w-2*b,h,c);rect(x,y+b,w,h-2*b,c);
    if(b>=4)rect(x+b/2,y+b/2,w-b,h-b,c);
  }
  function text(s,x,y,n,c="#ffebbf",align="center",max=300){
    g.font=n+"px pixel,sans-serif";g.textAlign=align;g.textBaseline="middle";
    g.fillStyle="#0a0817";g.fillText(s,x,y+2,max);g.fillStyle=c;g.fillText(s,x,y,max);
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
      const x=w/2;
      panel(x-13*u,2*u,26*u,15*u,dark,3*u);
      for(const d of [-1,0,1])rect(x+(d*8-2)*u,(d?6:3)*u,4*u,7*u,light);
      rect(x-10*u,9*u,20*u,5*u,c.ink);
      diamond(x,11*u,2*u,light);
    }
  }
  function art(c,x,y,size){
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
    const left=Math.min(tw-w,Math.max(0,focus-(w>>1)));
    g.drawImage(images.sceneSheet,at%cols*tw+left,Math.floor(at/cols)*th,w,h,x,y,w,h);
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
  function paint(c,mode,back,state,view){
    if(["station","small","reference"].includes(mode)){canvas.recipe={c};canvas.tabs=null}
    if(mode==="tab"){tabCard(c,state.grow);return}
    const big=mode==="open",mini=mode==="mini",wolf=c.art==="portrait";
    const accent=c.kind==="boss"?mixColor(c.glow,"#fff2db",.48):c.glow;
    const unitFace=c.slots||c.kind==="boss"||c.kind==="visitor";
    const t=big&&c.slots&&!back?state.unfold:0;
    if(mode==="folio"){
      canvas.width=320;canvas.height=426;g.imageSmoothingEnabled=false;
      frame(c,320,426,2);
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
      state.pages[state.index].forEach((line,j)=>row(rowY(j),j,line,3*state.index+j));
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
      const h=canvas.height=Math.round(mix(short*W/144,full));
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
      const stretch=state.battle?1:0,tuck=c.pages.length?state.unfold:0;
      const label=198+((c.pages.length?37:205)-198)*state.unfold;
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
      else{
        frame(c,144,h,1);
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
      if(c.condition&&!state.battle){
        if(c.sp!=null){rect(10,h-54,124,7,"#0d0916");rect(11,h-53,Math.round(122*c.sp),5,"#91b4ff")}
        rect(10,h-46,124,7,"#0d0916");
        rect(11,h-45,Math.round(122*c.condition.ratio),5,"#77de99");
      }
      if(state.formation&&wolf){
        // 倒下时血条改成复活进度。
        const {revive}=state.meter||{},hp=Math.round(118*(revive??c.condition?.ratio??1));
        panel(10,161,124,11,"#0d0a16",3);
        if(hp>3)panel(13,164,hp,5,revive!=null?"#aba0cc":"#76d78e",2);
      }
      const meter=state.meter;
      if(meter){
        const y=state.battle?(wolf?174:151):h-62,person=c.sp!=null;
        if(meter.p>0){
          panel(10,y,124,7,"#0e0b1b",2);
          panel(12,y+1,Math.max(4,Math.round(120*meter.p)),5,meter.ink,2);
        }
        if(meter.fall){
          rect(8,8,128,statusTop(person)-10,"#0f0d1c99");
          SKULL.forEach((r,j)=>[...r].forEach((ch,i)=>{if(ch==="#")rect(12+i*2,statusTop(person)+4+j*2,2,2,"#cfc6e6")}));
        }
        // 层数看亮度：1–4 层暗，5–9 层亮，10 层起描边并一明一暗；加层时弹一下。具体数在悬停的详情里。
        meter.st?.forEach(([k,tier],i)=>{
          const {x,y,size}=statusCell(meter.st.length,i,person),grow=meter.pop===k?3:0;
          rect(x-1,y-1,size+2,size+2,"#100e20");
          g.save();
          if(!tier)g.globalAlpha=.62;
          g.drawImage(signOf(k,size),x-grow,y-grow,size+2*grow,size+2*grow);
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
      hole(19,19,18,c.ink);hole(19,19,16,"#16122a");hole(19,19,12,mixColor(c.ink,"#16122a",.72));
      art(c,20,20,22);return;
    }
    const cap=Math.round(geometry?.cover||h);
    frame(c,w,cap,big?2:1);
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
      if(!c.slots)seal(c,56,state.loose?60:70,state.loose?25:32);art(c,56,state.loose?60:70,c.slots?78:48);
      text(c.rank,state.count>1?40:56,19,14,c.ink);text(c.name,56,126,nameSize(112));
      if(state.count>1)text(numberText(txt.coefficient,state.count),81,20,16,"#fff0cf");
      if(c.trait&&state.loose)text(c.trait,56,103,15,c.ink);
      if(c.slots)paintRim(g,c,state,w,h);
      return;
    }
    g.save();g.beginPath();g.rect(10,10,w-20,cap-20);g.clip();
    const low=c.pages.length?37:205;
    const nameY=Math.round(unitFace?198+(low-198)*t:214);
    const sky=g.createRadialGradient(160,nameY/2,5,160,nameY/2,159);
    sky.addColorStop(0,mixColor(c.glow,"#211334",.52));sky.addColorStop(1,"#121125");
    const tuck=c.pages.length?t:0;
    g.save();g.beginPath();g.rect(14,12,292,nameY-12+26*tuck);g.clip();
    panel(14,12,292,214,sky,8);
    for(let i=0;i<68;i++){
      const x=24+(i*103)%270,y=36+(i*47)%175;
      if(i%13===0)diamond(x,y,3,c.glow);
      else rect(x,y,2,2,mixColor(c.glow,"#18122b",.52));
    }
    if(!unitFace)seal(c,160,110,75);
    const size=unitFace?184-136*tuck:96;
    if(!state.background)art(c,160-111*tuck,unitFace?nameY-size/2+2+22*tuck:110,size);
    g.restore();
    crest(c,w,2);
    const fade=c.pages.length?Math.max(0,1-1.6*t):1;
    g.save();g.globalAlpha=fade;
    text(c.rank,36,36,16,c.ink,"left");
    if(unitFace)text(numberText(txt.level,c.level),36,58,14,"#e2d9c7","left");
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
    if(unitFace&&t<1/1.8){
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
    }else if(!unitFace){
      for(const sign of [-1,1])rect(160+sign*65-49,251,98,2,mixColor(c.ink,"#211a30",.56));
      if(!c.trait)diamond(160,251,5,c.ink);
    }
    function row(y,i,line,index){
      const preview=state.preview===index,lit=state.lit===index||preview;
      const tall=state.reading&&line;
      if(lit)panel(17,y-(tall?36:19),286,tall?72:38,mixColor(c.ink,"#171428",.77),6);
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
    if(c.slots){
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
      }else rows.forEach((y,i)=>row(y,i,null,-2));
      if(!state.noFlip)for(let j=0;j<4;j++)for(const d of [-1,1])rect(158+d*(8-2*j),h-23+j*2,4,3,c.ink);
    }
    g.restore();
    if(geometry&&t>0)drawStack(g,view,state);
    if(geometry)paintRim(g,c,state,w,H,geometry);
  }
  return paint;
}
