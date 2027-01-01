// 原生布局后端。按调用顺序同步读写，命中检测和同拍的下一次测量必须看到新几何。
function createCardLayout(quiet,stage,timeline){
  const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  const centerRect=r=>({x:r.left+r.width/2,y:r.top+r.height/2});
  const folioPlans=new Map();
  function courtFace(kind,rows,count){
    if(!stage)return null;
    const key=[kind,rows,count].join(",");
    if(!folioPlans.has(key))folioPlans.set(key,stage.solve(0,"courtFace",[kind,rows,count]));
    return folioPlans.get(key);
  }

  function detail({readout,info,shelf,runeFan,pairRoles,formation,railTable,seatY,cards}){
    readout.classList.toggle("withDelta",!info.hidden);
    const box=shelf.getBoundingClientRect();
    const rail=Math.min(box.height,clamp(innerHeight*.16,96,142));
    if(railTable){
      const compare=!info.hidden;
      readout.style.top=(compare?Math.max(48,info.getBoundingClientRect().bottom+5):43)+"px";
      readout.style.height="";
    }
    shelf.style.setProperty("--rail",rail+"px");
    const bottom=box.bottom-rail;
    const reserve=railTable&&document.body.classList.contains("morphFan")?innerHeight-runeFan.offsetHeight:bottom;
    readout.style.setProperty("--closedSpace",bottom+"px");
    readout.style.setProperty("--fanSpace",(reserve-bottom)+"px");
    readout.style.height="max(120px,calc(var(--closedSpace) + var(--fanSpace) * var(--runeFold,0) - "+(readout.getBoundingClientRect().top+6)+"px))";
    if(railTable&&cards.length===2){
      // 按较长一列预留折页，换基准、展开均不改变列宽和标题的坐标。
      const ratio=Math.max(1.4,...cards.map(c=>(c.pages*150+94)/320));
      let side,room,stats,width,top;
      if(stage){
        [side,room,stats,width,top]=stage.solve(0,"pair",[innerWidth,innerHeight,bottom,+info.hidden,info.offsetHeight,ratio]);
      }else{
        side=innerWidth>=560&&innerHeight<=510;
        room=Math.max(110,bottom-6);const minTop=side?3:42;
        stats=info.hidden||side?0:Math.max(innerWidth<530?56:42,info.offsetHeight);
        width=Math.max(36,Math.min(side?innerWidth/2-142:innerWidth*.46,298,(room-minTop-stats-38)/ratio));
        top=Math.max(minTop,(room-stats-38-width*ratio)/2);
      }
      info.style.top=(side?Math.max(4,(room-info.offsetHeight)/2):top)+"px";
      pairRoles.style.top=(top+stats)+"px";
      pairRoles.style.width=(2*width+8)+"px";
      readout.style.setProperty("--pairWidth",width+"px");
      readout.style.top=(top+stats+38)+"px";
      readout.style.height=Math.max(60,room-top-stats-38)+"px";
    }else info.style.top="";
    if(railTable){
      // 用战位中心作锚点，保留定稿版标题到队列的距离。比较和词条展开仍使用可用高度。
      const seat=formation.querySelector(".defenders .tile");
      const offset=seat?.offsetWidth?centerRect(seat.getBoundingClientRect()).y-seatY():0;
      const card=cards[0]?.node,area=readout.getBoundingClientRect();
      let lift=0;
      if(card&&info.hidden){
        if(stage)[lift]=stage.solve(0,"lift",[innerWidth,innerHeight,offset,card.offsetHeight,area.top,area.height]);
        else{
          const w=innerWidth,h=innerHeight-(innerHeight<=510?48:120);
          const scale=Math.min(1.14,(h-104)/(w<690?694:722),w/(w<690?360:760));
          const cy=Math.max(54,(h-54-700*scale)/2)+272*scale;
          const target=cy+offset+(card?.offsetHeight-448*scale)*.41;
          lift=clamp(area.top+area.height/2-target,0,Math.max(0,(area.height-card.offsetHeight)/2-10));
        }
      }
      readout.style.setProperty("--focusLift",lift+"px");
    }
    const narrow=!railTable&&cards.length===2&&readout.clientWidth<530&&readout.clientHeight>readout.clientWidth*1.25;
    for(const c of cards)c.node.readingMode(narrow);
  }

  function hand(dock){
    const nodes=[...dock.querySelectorAll(":scope > [data-entry]")];
    if(!nodes.length||!dock.clientWidth)return;
    const centers=nodes.map(n=>n.offsetLeft+n.offsetWidth/2-dock.scrollLeft);
    if(stage){
      const poses=stage.solve(0,"hand",[dock.clientWidth,nodes[0].offsetWidth,...centers]);
      nodes.forEach((n,i)=>{
        n.style.setProperty("--bow",poses[2*i].toFixed(2)+"px");
        n.style.setProperty("--angle",poses[2*i+1].toFixed(4)+"rad");
      });
      return;
    }
    const left=Math.max(0,centers[0]),right=Math.min(dock.clientWidth,centers.at(-1));
    const mid=(left+right)/2,half=Math.max(1,(right-left)/2);
    const drop=Math.min(nodes[0].offsetWidth*.14,half*.063);
    nodes.forEach((n,i)=>{
      const x=clamp((centers[i]-mid)/half,-1,1);
      n.style.setProperty("--bow",(drop*(x*x-.38)).toFixed(2)+"px");
      n.style.setProperty("--angle",Math.atan(2*drop*x/half).toFixed(4)+"rad");
    });
  }

  function loot(tray,row,field){
    if(stage){
      const out=stage.solve(0,"loot",[innerWidth,innerHeight,field,row.childElementCount,+tray.classList.contains("expanded")]);
      const [top,width,height,left,card,fan]=out;
      tray.classList.toggle("fan",!!fan);
      tray.style.cssText="top:"+top+"px;width:"+width+"px;max-height:"+height+"px;left:"+left+"px";
      tray.style.setProperty("--loot-w",card+"px");
      Array.from(row.children).forEach((v,i)=>{
        v.style.rotate=out[6+i*2]+"deg";v.style.top=out[7+i*2]+"px";
      });
      return;
    }
    const y=Math.min(field,Math.max(0,innerHeight-236)),w=Math.min(550,innerWidth-8);
    const room=innerHeight-y;
    const n=row.childElementCount,fan=n<=3&&!tray.classList.contains("expanded");
    tray.classList.toggle("fan",fan);
    tray.style.cssText="top:"+y+"px;width:"+w+"px;max-height:"+Math.max(180,room-36)+"px;left:"+(innerWidth-w)/2+"px";
    const max=fan?Math.min(126,(w-48)/Math.max(n,1)):Math.min(88,(w-60)/Math.min(n,4));
    tray.style.setProperty("--loot-w",Math.floor(clamp((room-224)*.68,64,max))+"px");
    Array.from(row.children).forEach((v,i)=>{
      const offset=fan?i-(n-1)/2:0;
      v.style.rotate=offset*7+"deg";
      v.style.top=Math.abs(offset)*9+"px";
    });
  }

  function status(paper,node,W,fresh){
    const r=node.getBoundingClientRect(),h=paper.height,s=paper.style;
    let side,x,y;
    if(stage)[side,x,y]=stage.solve(0,"status",[r.left,r.top,r.right,r.bottom,W,h,innerWidth,innerHeight]);
    else{
      side=r.right+10+W<innerWidth-6?1:r.left-10-W>6?-1:0;
      x=side>0?r.right+10:side<0?r.left-10-W:clamp(r.left+r.width/2-W/2,8,innerWidth-W-8);
      y=side?clamp(r.top+r.height*.7-h/2,6,innerHeight-h-8):r.bottom+10+h<innerHeight-8?r.bottom+10:r.top-10-h;
    }
    if(fresh){
      s.setProperty("--dx",side*-40+"px");s.setProperty("--dy",side?"0px":"-40px");
      paper.classList.remove("on");paper.getBoundingClientRect();
    }
    s.setProperty("--x",x+"px");s.setProperty("--y",y+"px");
  }

  function menu(spot,rows,layer,r,w,h){
    const box=(node,x,y)=>{node.style.left=x+"px";node.style.top=y+"px"};
    box(spot,r.left-3,r.top-3);
    spot.style.width=r.width+6+"px";spot.style.height=r.height+6+"px";
    if(stage){
      const glyph=layer.querySelector(".actGlyph");
      const pos=stage.solve(0,"menu",[r.left,r.top,r.right,r.bottom,w,h,glyph?.offsetHeight||0,
        ...rows.flatMap(b=>[b.offsetWidth,b.offsetHeight])]);
      if(glyph)box(glyph,pos[0],pos[1]);
      rows.forEach((b,i)=>box(b,pos[2*i+2],pos[2*i+3]));
      return;
    }
    const x=r.left+r.width/2,above=r.top-8,below=h-r.bottom-8;
    const heights=rows.map(b=>b.offsetHeight),sum=heights.reduce((a,b)=>a+b+6,0);
    const split=above>heights[0]+6&&below>(heights[1]||0)+6;
    let top=above>=sum?above-sum:r.bottom+8;
    if(!split&&Math.max(above,below)<sum)top=clamp((h-sum)/2,6,h-sum-6);
    for(const [i,b] of rows.entries()){
      const width=b.offsetWidth;
      let left=clamp(x-width/2,6,w-width-6),y=split?(i?r.bottom+9:r.top-heights[i]-9):top;
      if(!split&&Math.max(above,below)<sum){
        if(r.left>width+16)left=r.left-width-9;
        else if(w-r.right>width+16)left=r.right+9;
        else y=i?h-heights[i]-7:7;
      }
      box(b,left,y);top+=heights[i]+6;
    }
    const glyph=layer.querySelector(".actGlyph");
    if(glyph)box(glyph,clamp(x-32,5,w-69),clamp(r.top+(r.height-glyph.offsetHeight)/2,5,h-glyph.offsetHeight-5));
  }

  // 与摊牌和符文页共用时钟与阻尼。收栏只保留失去命中能力的最后几帧。
  function slide(bar,opening){
    if(quiet()){if(!opening)bar.remove();return}
    const pos=bar.pose??={y:bar.dir};
    const velocity=bar.velocity??={y:0};
    const target={y:opening?0:bar.dir};
    const spring=CardKit.body();
    let last=performance.now();
    bar.goal=target;
    function tick(now){
      if(!bar.isConnected||bar.goal!==target)return;
      spring.resize(pos,velocity,target,clamp((now-last)/1000,.004,.08));
      last=now;
      bar.style.translate="0 "+pos.y+"px";
      bar.style.opacity=clamp(1-pos.y/bar.dir,0,1);
      if(Math.abs(pos.y-target.y)>.2||Math.abs(velocity.y)>8)CardKit.present.frame(tick);
      else if(!opening)bar.remove();
      else{bar.style.translate="";bar.style.opacity=""}
    }
    tick(last);
  }

  function treeLayout(view,tree,levelsNow,els,paths){
    const poses=stage?.solve(0,"tree",[view.clientWidth,...levelsNow.map(row=>row.length)]);
    const w=poses?.[0]??Math.min(80,(view.clientWidth-46)/4),h=poses?.[1]??w*195/144,gap=30;
    let at=3
    levelsNow.forEach((row,i)=>row.forEach((x,j)=>{
      const el=els[x.id],u=poses?.[at++]??view.clientWidth/2+(j-(row.length-1)/2)*(w+9),t=poses?.[at++]??18+i*(h+gap)
      el.u=u;el.t=t
      el.home.style.cssText='left:'+(u-w/2)+'px;top:'+t+'px;width:'+w+'px;height:'+h+'px'
    }))
    tree.style.height=(poses?.[2]??levelsNow.length*(h+gap)+6)+'px'
    for(const [p,x,line] of paths){
      const a=els[p.id],b=els[x.id],m=b.t-gap/2
      line.setAttribute('d','M'+a.u+' '+(a.t+h)+'C'+a.u+' '+m+' '+b.u+' '+m+' '+b.u+' '+b.t)
    }
  }

  function home(main,el){
    const r=el.home.getBoundingClientRect(),b=main.getBoundingClientRect()
    return {x:r.x-b.x+r.width/2,y:r.y-b.y+r.height/2,w:r.width,h:r.height,f:0}
  }
  function focus(main){
    if(stage){
      const [x,y,w,h]=stage.solve(0,"focus",[main.clientWidth,main.clientHeight]);
      return {x,y,w,h,f:1};
    }
    const w=Math.min(304,main.clientWidth*.72,(main.clientHeight-110)*320/426)
    return {x:main.clientWidth/2,y:main.clientHeight/2,w,h:w*426/320,f:1}
  }

  function bounty(scene,settled){
    let motion,clock=0,startTime=0
    let previous,poses
    function board(now=performance.now()){
      const {tree,els,targets,crew,keyFor,lineup,leaving}=scene()
      motion=0
      const w=tree.clientWidth,h=195/144,dt=clamp((now-clock)/1000,.002,.04),elapsed=now-startTime
      clock=now
      const a=lineup,others=targets.filter(k=>k!==a),base=47
      const rowW=w*.283,leaderW=w*.365,wingW=w*.255
      const lower=base+leaderW*h+89
      let busy=false
      const msg=tree.querySelector('.message')
      const key=[w,targets.indexOf(a),+!!leaving,crew.length]
      if(stage&&previous!==key.join("/")){
        poses=stage.solve(0,"bounty",key)
        previous=key.join("/")
      }
      const statusY=poses?.[0]??(a?base+leaderW*h+13:base+rowW*h*1.78+57)
      if(msg.y==null||quiet()){msg.y=statusY;msg.v=0}
      const pos={y:msg.y},v={y:msg.v}
      els.knight.body.resize(pos,v,{y:statusY},dt*.76)
      msg.y=pos.y;msg.v=v.y
      msg.style.top=msg.y+'px'
      msg.style.opacity=quiet()?1:clamp((elapsed-155)/145,0,1)
      if(Math.abs(msg.y-statusY)>.08||(!quiet()&&elapsed<305))busy=true
      tree.style.height=(poses?.[1]??(a?lower+w*.305*h+22:base+rowW*h*1.78+129))+'px'
      function move(id,x,y,width,z,opacity=1,delay=0){
        const e=els[id],isCrew=crew.includes(id),to={x:x*w,y:y+width*h*.5,w:width,o:opacity}
        const initial=!e.pose
        if(initial){e.pose={...to};e.vel={x:0,y:0,w:0,o:0}}
        let p=e.pose
        if(quiet()||initial){Object.assign(p,to);for(const k in e.vel)e.vel[k]=0}
        else if(elapsed>=delay)e.body.resize(p,e.vel,to,dt*.84)
        if(Object.keys(p).some(k=>Math.abs(p[k]-to[k])>.06||Math.abs(e.vel[k])>1))busy=true
        else Object.assign(p,to)
        const r=e.home
        r.style.cssText='width:'+p.w+'px;transform:translate('+(p.x-p.w/2)+'px,'+(p.y-p.w*h/2)+'px);z-index:'+z+';opacity:'+clamp(p.o,0,1)
        r.inert=isCrew&&(!a||p.o<.65)
        r.style.visibility=isCrew&&p.o<.01?'hidden':'visible'
      }
      const off=leaving?115:0
      for(const [i,k] of targets.entries()){
        const primary=k===a,side=others.indexOf(k),x=!a?[.188,.5,.812][i]:primary?.5:side===0?.157:.843
        const size=!a?rowW:primary?leaderW:w*.176
        const top=!a||primary?base:lower
        const prizeW=!a?rowW*.78:primary?w*.278:w*.12
        const prizeTop=!a?top+size*h+37:primary?lower+7:lower+size*h+11
        if(poses){
          move(k,...poses.subarray(2+i*12,8+i*12))
          move(keyFor(k),...poses.subarray(8+i*12,14+i*12))
        }else{
          move(k,x,top,size,primary?3:2,1,off)
          move(keyFor(k),x,prizeTop,prizeW,1,1,off)
        }
        const l=els[k].pose,r=els[keyFor(k)].pose,line=els[k].link,t=l.y+l.w*h/2
        const len=r.y-r.w*h/2-t
        line.style.cssText='left:'+l.x+'px;top:'+t+'px;height:'+Math.max(0,len)+'px;opacity:'+(a&&primary||len<6||Math.abs(l.x-r.x)>2?0:1)
      }
      for(const [i,k] of crew.entries())if(poses)move(k,...poses.subarray(38+i*6,44+i*6))
      else move(k,a?(i?.83:.17):.5,base+leaderW*h*.5-wingW*h*.5,wingW,1,a?1:0,a?92+i*35:0)
      if(busy)motion=CardKit.present.next(board)
      else settled()
    }
    function redraw(restart=false){
      CardKit.present.cancel(motion)
      if(restart)startTime=performance.now()-(scene().els.knight.pose?0:400)
      board()
    }
    return {redraw,dispose(){CardKit.present.cancel(motion)}}
  }


  function marker(marker,dock,b){
    const r=b.getBoundingClientRect(),bounds=dock.getBoundingClientRect();
    marker.style.left=clamp((b.dataset.entry==null?dock.querySelector(":scope > [data-entry]:nth-last-child(2)")?.getBoundingClientRect().right??bounds.left+bounds.width/2:r.left)-3,bounds.left+3,bounds.right-4)+"px";
    marker.style.top=bounds.top+12+"px";marker.style.height=bounds.height-32+"px";
  }

  function aside(paper,node,at,progress){
    const rect=node.getBoundingClientRect(),scale=rect.width/320;
    if(stage){
      const [x,y,w,a]=stage.solve(0,"aside",[rect.left,rect.top,rect.width,at.x,at.y,progress]);
      Object.assign(paper.style,{left:x+"px",top:y+"px",width:w+"px",rotate:a+"rad"});
      return {x,y,w,socket:true};
    }
    const t=progress*progress*(3-2*progress);
    const x=rect.left+(at.x-39*t)*scale,y=rect.top+(at.y-7*t)*scale,w=(34-7*t)*scale;
    Object.assign(paper.style,{left:x+"px",top:y+"px",width:w+"px",rotate:(-.16*t)+"rad"});
    return {x,y,w,socket:true};
  }

  function preview(a,node,touch){
    if(stage){
      const r=touch?node:node.getBoundingClientRect();
      const [x,y]=stage.solve(0,"preview",[r.left,r.top,innerWidth,innerHeight,+!!touch,
        +(!touch&&node===node.parentElement.firstElementChild),r.right,r.width]);
      a.style.left=x+"px";a.style.top=y+"px";
      return;
    }
    if(touch){
      const bounds=node;
      a.style.left=clamp(bounds.left+bounds.width/2-100,4,innerWidth-204)+"px";
      a.style.top=clamp(bounds.top-277,5,innerHeight-285)+"px";
      return;
    }
    const r=node.getBoundingClientRect();
    const left=r.left>326&&(node===node.parentElement.firstElementChild||r.right+331>=innerWidth);
    a.style.left=clamp(left?r.left-324:r.right+10,4,innerWidth-318)+"px";
    a.style.top=clamp(r.top,5,innerHeight-Math.min(548,innerHeight*.72)-6)+"px";
  }

  function badge(chip,formation,box){
    const f=formation.getBoundingClientRect();
    chip.style.left=box.right-f.left-chip.offsetWidth*.7+"px";chip.style.top=box.top-f.top+formation.scrollTop+(box.height-chip.offsetHeight)/2+"px";
  }

  function tools(nav,s,formation,hidden,x){
    if(hidden)nav.style.top=Math.max(s.top,formation.getBoundingClientRect().bottom)+"px";
    nav.style[x<innerWidth/2?"right":"left"]="12px";
  }

  function origin(node,r,width=r.width,grab){
    const x=grab?grab.x-width/2:r.left,y=grab?grab.y-width*.68:r.top;
    node.style.cssText="left:"+x+"px;top:"+y+"px;width:"+width+"px";
  }
  function actor(node,f){
    node.style.width=(78-36*f)+"%";
    node.style.left=(11+30*f)+"%";
    node.style.bottom=(4+52*f)+"%";
  }
  function caption(copy,f){
    copy.hidden=f<.55;copy.style.opacity=clamp((f-.55)*3,0,1);
  }
  function choices(node,i,count){
    node.style.width=94/count+'%';node.style.left=3+94*i/count+'%';
  }
  function court(root,group,styles){
    timeline?.watch(root);
    const sheet=document.createElement('style');
    const ledger=["roster","spec","stage"].includes(group)?styles.ledger:"";
    sheet.textContent=styles.shared+ledger+(styles[group]||"")+styles.host;
    root.append(sheet);
  }
  function inset(scroller,next,atStart,y){
    scroller.style.setProperty("--field-space",next+"px");
    scroller.scrollTop=atStart?0:next+y;
  }


  // 位置和层级沿用同一张牌的原节点。静止时清除飞行尺寸，展开时先固定可滚动范围。
  const stack=Object.freeze({
    reset(canvas,low=false){canvas.style.cssText=low?"height:auto":""},
    depth(canvas,depth){canvas.style.transform="translate("+depth*2+"px,"+(-3*depth)+"px) rotate("+depth*1.3+"deg)"},
    place(canvas,p){canvas.style.transform='translate('+p.x+'px,'+p.y+'px) rotate('+p.a+'rad)'},
    fan(node,width,height,pos,angle){
      node.style.cssText="width:"+width+"px;height:"+height+"px;transform:translate(-50%,-50%) translate("+pos.x+"px,"+pos.y+"px) rotate("+angle+"rad)";
    },
    level(node,z){node.style.zIndex=z},
  flight(canvas,width,whole,pad,ox,oy,angle,body,aligned,mix,view,now,landing,age){
      canvas.style.width=width+pad*2+"px";canvas.style.height=whole+pad*2+"px";
      canvas.style.transform="translate("+(ox-pad)+"px,"+(oy-pad)+"px) rotate("+(angle+(aligned?0:body.tilt))+"rad) scale("+(aligned?1:1+(body.zoom-1)*(1-mix))+")";
      canvas.style.opacity=view.runeDone?1:view.arc?clamp((view.arc-now+view.arrival)/55,0,1):landing&&view.absorb?clamp(1-(age-(view.exchangeSide?145:75))/115,0,1):1;
    },
    spread(row,host,r,w,h,shape,cards){
      row.style.cssText='left:'+(r.x+host.scrollLeft)+'px;top:'+(r.y+host.scrollTop)+'px;width:'+r.w+'px;height:'+r.h+'px;--card:'+w+'px'+
        // 牌还在飞时位置靠变换挪，浏览器会按挪过的位置缩小可滚范围，把滚动清零。范围由这里定死。
        ';--wide:'+(r.w+(row.panX?shape.overflow:0))+'px;--deep:'+(row.panY?Math.max(r.h,...cards.map(c=>c.y+h+12)):r.h)+'px';
    },
    cell(node,cell){node.style.left=cell.x+"px";node.style.top=cell.y+"px"},
    order(node,order){node.style.setProperty("--depth",String(order))},
    resetLabel(label){label.style.translate=""},
    offset(node,p){
      node.style.transform=p&&(p.x||p.y||p.s!==1||p.a)?'translate('+p.x+'px,'+p.y+'px) rotate('+p.a+'rad) scale('+p.s+')':'';
    }
  });

  function socket(paper,w,h,pad,progress,x,y,side,offset,below,angle){
    paper.style.width=w+2*pad+"px";paper.style.height=h+2*pad+"px";
    paper.style.opacity=progress;
    paper.style.transform="translate("+(x-pad+side*offset)+"px,"+(y-pad+(side?0:below?offset:-offset))+"px) rotate("+angle+"rad)";
  }

  function sample(v,p,b,held,tilt,z,pad,selected,visible,cut,nested){
    const w=p.w,h=p.h,zoom=b.zoom;
    v.paper.style.opacity=v.opacity;
    v.paper.style.clipPath=visible<1?"inset("+cut+"px 0 0)":"none";
    v.hit.style.pointerEvents=nested&&visible<.85?"none":"auto";
    const angle=p.a+b.tilt;
    const transform=`translate(${p.x}px,${p.y-b.lift*7}px) rotate(${angle}rad) scale(${zoom*Math.max(.008,Math.abs(tilt))},${zoom}) translate(-50%,-50%)`;
    const hit=v.hit.style;
    hit.width=w+"px";hit.height=h+"px";hit.transform=`translate(${p.x}px,${p.y}px) rotate(${p.a}rad) translate(-50%,-50%)`;
    hit.zIndex=10+v.z;hit.cursor=held?"grabbing":"grab";
    const style=v.paper.style;
    style.width=w+pad*2+"px";style.height=h+pad*2+"px";style.transform=transform;style.zIndex=z;
    style.filter=`drop-shadow(0 ${5+10*b.lift}px ${2+b.lift*5}px #050312ac)`+(selected?" drop-shadow(0 0 6px #ffd47a)":"");
  }

  return Object.freeze({
    sample,
    yieldPose(dx,dy){
      if(!stage)return {x:.23*dx-.12*dy,y:.23*dy+.12*dx,a:Math.sign(dy||dx)*.055};
      const [x,y,a]=stage.solve(0,"yield",[dx,dy]);
      return {x,y,a};
    },
    baseline(node,y){node.style.top=y+"px"},
    slot(node,p){Object.assign(node.style,{left:p.x-p.w/2+"px",top:p.y-p.h/2+"px",width:p.w+"px",height:p.h+"px"})},
    stack,socket,shape(canvas){canvas.style.setProperty("--shape",canvas.width/canvas.height)},
    ink(node,color){node.style.setProperty("--ink",color)},
    actionInk(node){return node.style.getPropertyValue("--accent")||"#ffc56f"},
    accent(node,color){node.style.setProperty("--accent",color)},
    label(node,color){node.style.color=color},
    marker,aside,preview,badge,tools,origin,actor,caption,choices,court,inset,
    hover(node,parent,row){node.style.zIndex=parent?(row?parent.children.length+10:20):""},
    zoom(tree,scale){tree.style.width=scale+"%"},
    fold(mix){document.body.style.setProperty("--runeFold",mix)},
    center(holder,shelf){holder.style.top=shelf.scrollTop+shelf.clientHeight/2+"px"},
    reserve(slot,dock){slot.style.height=dock.offsetHeight+"px"},
    battle(dialog,y){dialog.style.setProperty("--battle",Math.max(0,Math.min(y,innerHeight-300))+"px")},
    carry(d,t,w,dock,sample,handTarget){
      if(!stage)return null;
      const r=handTarget?dock.getBoundingClientRect():null;
      const peer=handTarget&&t.type!=="place"?t.node:null;
      const cx=peer?centerRect(peer.getBoundingClientRect()).x:r?centerRect(r).x:0;
      const [x,y]=stage.solve(0,"carry",[d.x,d.pointerY,w,d.u,d.downY,+(t.type==="swap"),+!!d.touch,
        +handTarget,cx,+(!!peer||!sample),r?.left||0,r?.right||0,r?.top||0,innerHeight]);
      return {x,y,w,a:0};
    },
    retainOrder(previous){
      return stage&&previous.length?stage.solve(0,"retain_order",previous):null;
    },
    shelf(bounds,items){
      if(!stage)return null;
      const packed=[bounds.left,bounds.top,bounds.right,bounds.bottom];
      for(const {r,from} of items)packed.push(r.left,r.top,r.right,r.bottom,from.left,from.top);
      return items.length?stage.solve(0,"shelf",packed):null;
    },
    courtFace,detail,hand,loot,status,menu,slide,tree:treeLayout,home,focus,bounty,
    deck:(stage,paint)=>createDeckMotion(stage,paint,quiet,clamp,centerRect)});
}
