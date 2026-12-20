  // 只给变形中的牌做离屏合成。整张牌（图、框、血槽和名字）共用一个弯曲面。
  const CardMotion = (() => {
    const pad=12, scale=2, impact={mob:110,boss:110,visitor:120,item:240};
    function surface(read=false) {
      const el=document.createElement("canvas");
      el.width=208; el.height=256;
      const g=el.getContext("2d",{willReadFrequently:read});
      g.imageSmoothingEnabled=false;
      return g;
    }
    const front=surface();

    // 复用战场的绘图函数，离屏上下文只在这次同步绘制期间有效。
    function imprint(g,x,y,draw) {
      const prev=ctx;
      g.save();
      try {
        g.clearRect(0,0,g.canvas.width,g.canvas.height);
        g.setTransform(scale,0,0,scale,(pad-x)*scale,(pad-y)*scale);
        ctx=g;
        draw();
      } finally { ctx=prev; g.restore(); }
    }

    // 放大牌最后合成，让相邻的牌保持原来的绘制和点击顺序。
    const hovered=surface(true);
    let overlay=null;
    function finishHover(g) {
      if(!overlay) return;
      const {x,y,w,h,sheet,f}=overlay;
      overlay=null;
      const t=sheet.lift;
      g.save();
      g.translate(x+w/2,y+h/2-3*t);
      g.rotate(f.rot);g.scale(f.sc*sheet.zoom,f.sc*sheet.zoom);g.translate(-w/2,-h/2);
      g.shadowColor="#06061199";g.shadowBlur=3*t;g.shadowOffsetY=4*t;
      projectSheet(g,hovered.canvas,w,h,sheet);
      g.restore();
    }
    // 圆柱弯折只作用在靠近指针的三角区。沿对角线按弧长反采样，保留像素原有透明度。
    function curlCorner(texture,w,h,sheet) {
      const sx=sheet.u*2-1,sy=sheet.v*2-1;
      const theta=Math.min(1.05,sheet.curl*Math.abs(sx*sy)*1.45);
      if(theta<.06) return;
      const n=Math.floor(Math.min(w,h)*.38*scale), radius=n*Math.SQRT1_2/theta;
      const x0=(pad+(sx>0?w:0))*scale-(sx>0?n:0);
      const y0=(pad+(sy>0?h:0))*scale-(sy>0?n:0);
      const context=texture.getContext("2d");
      const patch=context.getImageData(x0,y0,n,n), data=patch.data;
      const index=(i,j)=>4*((sy>0?n-1-j:j)*n+(sx>0?n-1-i:i));
      // 由内向外写，待采样的外侧像素还未改动。
      for(let sum=n-1;sum>=0;sum--) {
        const d=(n-sum-1)*Math.SQRT1_2;
        const angle=Math.asin(Math.min(1,d/radius));
        const shift=Math.round((angle*radius-d)*Math.SQRT1_2);
        const light=Math.sin(angle)*.11;
        for(let i=0;i<=sum;i++) {
          const j=sum-i,k=index(i,j);
          if(i<shift || j<shift || angle>theta) {data[k+3]=0;continue;}
          const src=index(i-shift,j-shift);
          data[k+3]=data[src+3];
          for(let c=0;c<3;c++) data[k+c]=data[src+c]+(245-data[src+c])*light;
        }
      }
      context.putImageData(patch,x0,y0);
    }
    function projectSheet(g,texture,w,h,sheet) {
      curlCorner(texture,w,h,sheet);
      if(!sheet.deformed) {
        g.drawImage(texture,pad*scale,pad*scale,w*scale,h*scale,0,0,w,h);
        return;
      }
      const pts=sheet.profile(w);
      for(let i=0;i<pts.length-1;i++) {
        const a=pts[i], b=pts[i+1], step=w/(pts.length-1), sw=b.x-a.x;
        g.save();
        g.transform(1,(b.y-a.y)/sw,0,1,a.x,a.y);
        g.drawImage(texture,(pad+i*step)*scale,pad*scale,step*scale,h*scale,0,0,sw+.35,h);
        g.restore();
      }
    }
    // 悬停、抓起、落位期间只保留一张浮动纸面。每帧按当前尺寸重新排版后再做曲面投影。
    function floating(face) {
      const host=document.createElement("canvas"), material=surface(true);
      host.className="sheet-face"; host.setAttribute("aria-hidden","true");
      host.width=208;host.height=256;
      host.style.cssText="width:104px;height:128px;transform-origin:0 0;image-rendering:pixelated";
      const g=host.getContext("2d");
      g.scale(scale,scale);g.imageSmoothingEnabled=false;
      document.body.append(host);
      function render(sheet,left,top,rot,zoom,w,h,options={}) {
        imprint(material,0,0,()=>CardFace.paint(ctx,face,0,0,w,h,{...options,material:sheet.material}));
        g.clearRect(0,0,104,128);
        g.save();g.translate(pad,pad);
        projectSheet(g,material.canvas,w,h,sheet);
        g.restore();
        host.style.transform=`translate3d(${left}px,${top}px,0) rotate(${rot}rad) scale(${zoom}) translate(${-w/2-pad}px,${-h/2-pad}px)`;
        host.style.filter=`drop-shadow(0 ${sheet.lift*4}px ${sheet.lift*2}px #07081299)`;
      }
      return {host,render};
    }
    function paint(g,f,x,y,w,h,draw) {
      if(CardSheet.receiving(f.key)) return;
      if(drag?.on && drag.key===f.key) {
        imprint(front,x,y,draw);
        g.save(); g.globalAlpha*=.32;
        g.drawImage(front.canvas,pad*scale,pad*scale,w*scale,h*scale,x,y,w,h);g.restore();
        return;
      }
      const sheet=CardSheet.active(f.key);
      if(sheet) {
        imprint(hovered,x,y,draw);
        overlay={x,y,w,h,sheet,f};
      } else if(f.sheet?.deformed || f.opacity!=null && f.sheet) {
        imprint(front,x,y,draw);
        g.save();g.globalAlpha=f.opacity??1;g.translate(x+w/2,y+h/2);g.rotate(f.rot);g.scale(f.sc,f.sc);g.translate(-w/2,-h/2);
        projectSheet(g,front.canvas,w,h,f.sheet);
        g.restore();
      } else if (Math.abs(f.rot)>.0005 || f.sc!==1) {
        g.save();
        g.translate(x+w/2,y+h/2); g.rotate(f.rot); g.scale(f.sc,f.sc);
        g.translate(-x-w/2,-y-h/2);
        try { draw(); } finally { g.restore(); }
      } else draw();
    }

    // 收编时翻到背面。背纹保持镜面对称，翻面时不镜像角色和文字。
    function back(g,x,y,w,h,edge) {
      g.fillStyle="#100f1e"; g.fillRect(x,y,w,h);
      g.fillStyle=edge; g.fillRect(x+2,y+2,w-4,h-4);
      g.fillStyle="#302539"; g.fillRect(x+4,y+4,w-8,h-8);
      g.save(); g.translate(x+w/2,y+h/2); g.scale(1,1.35); g.rotate(Math.PI/4);
      for(const d of [13,10,4]) {
        g.strokeStyle=d===10?"#80504b":"#efc683"; g.lineWidth=2;
        g.strokeRect(-d,-d,d*2,d*2);
      }
      g.restore();
    }

    return { paint, impact, back, floating, finishHover };
  })();
