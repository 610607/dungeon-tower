  // 容器只提供空间和附加信息。正面、刻纹、图像、铭牌由这一处排版。
  const CardFace=(()=>{
    const stock=68, socket=28;
    const signs=new Map();
    function spec(kind,o,tag) {
      if(kind==="glyph") return {kind,uid:o.uid,art:"sign-"+o.id,rank:runeRank(o.t),level:runeRarity(o.t),
        name:t("affix_name."+o.id)+(o.talent==null?"":" "+t("trait_name_"+o.talent))};
      return {kind,tag,art:portraitOf(kind,o),rank:rarOf(kind,o),name:nameOf(kind,o),
        level:String(kind==="boss"?o.lv:(o.ilvl||1)),dead:o.revive>0};
    }
    function symbol(key) {
      if(!signs.has(key)) {
        const img=new Image();
        const url=frameStyle.getPropertyValue("--"+key).trim()||frameStyle.getPropertyValue("--icon-glyph").trim();
        img.src=url.replace(/^url\(["']?|["']?\)$/g,"");
        signs.set(key,img);
      }
      return signs.get(key);
    }
    // 冷色反光只落在原有包角和牌边上，保留透明切角。
    function frostRim(g,x,y,w,h,depth) {
      if(!(depth>.01)) return;
      g.save();g.translate(x,y);
      for(const side of [0,1]) {
        g.save();
        if(side) {g.translate(w,h);g.rotate(Math.PI);}
        const span=Math.round(w*(.2+.56*depth));
        g.globalAlpha=.68*depth;g.fillStyle="#7ad9fd";
        g.fillRect(5,2,span,2);g.fillRect(2,5,2,Math.round(span*.7));
        g.globalAlpha=depth;g.fillStyle="#d9faff";
        g.fillRect(4,3,5,1);g.fillRect(3,4,2,4);
        for(let i=9;i<span;i+=7) {
          const n=1+Math.round(depth*(i%5));
          g.fillRect(i,3,3,n);g.fillRect(i+1,3+n,1,2);
        }
        g.restore();
      }
      g.restore();
    }
    function paint(g,face,x,y,w,h,options={}) {
      const prev=ctx;ctx=g;g.save();
      try {
        const {kind,art,rank,name,level,dead}=face;
        const {battle=0,mini=0,hi,inside,visible=w}=options;
        const color=options.color || (kind==="boss"?"#262033":kind==="mob"?"#182e3a":"#151e2b");
        const extra=kind==="item"||kind==="glyph"?0:battle;
        cardBase(x,y,w,h,color,RAR_COL[rank],hi);
        const size=Math.min(48,w-6,h-6), mid=x+w/2;
        g.imageSmoothingEnabled=false;
        if(kind==="glyph" || art?.startsWith("party-")) {
          const im=symbol(art), s=kind==="glyph"?Math.min(32,size):size;
          if(im.naturalWidth) g.drawImage(im,Math.round(mid-s/2),Math.round(y+(kind==="glyph"?h/2-s/2:3)),s,s);
        } else drawFace(options.look,art,mid-size/2,y+3,size,1-.45*(options.sink??Number(!!dead)));
        if(inside) inside();
        cardRim(x,y,w,h,rank);
        frostRim(g,x,y,w,h,options.material?.frost);
        const detail=1-Math.max(battle,mini);
        if(detail>.01) {
          g.globalAlpha=detail;
          const label=battleLabel(level,"#ffdc88",11);
          paintLabel(label,x+6,y+11,"left");
          if(face.tag) {
            const floor=battleLabel(face.tag,"#d0dded",11);
            paintLabel(floor,x+7,y+h-23,"left");
          }
        }
        const caption=1-mini;
        if(caption>.01) {
          g.globalAlpha=caption;
          const bottom=y+h-10;
          g.fillStyle="#101822";g.fillRect(x+5,bottom-6,w-10,12);
          const font=Math.min(Math.round(11-2*extra),Math.max(8,Math.floor((visible-6)/name.length)));
          const label=battleLabel(name,kind==="boss"?"#ffe5a3":kind==="visitor"?"#f0e2d0":"#e4edf5",font);
          const fit=Math.min(1,(visible-6)/label.width);
          g.translate(x+visible/2,bottom);g.scale(fit,1);
          paintLabel(label,0,0);
        }
      } finally {g.restore();ctx=prev;}
    }

    // 页面同时有组件与序列化的详情。自定义元素在两条挂载路径中共用绘制与素材加载。
    class Face extends HTMLElement {
      static get observedAttributes(){return ["face","mini"];}
      connectedCallback(){
        if(!this.canvas) {
          this.canvas=document.createElement("canvas");
          this.attachShadow({mode:"open"}).append(this.canvas);
          this.canvas.style.cssText="display:block;width:100%;height:100%;image-rendering:pixelated";
        }
        this.refresh();
      }
      attributeChangedCallback(){if(this.isConnected && this.canvas) this.refresh();}
      refresh(){
        if(!this.getAttribute("face")) return;
        // face 是组件写入的 JSON 属性，解析后的对象单独保存，避免更新时被字符串覆盖。
        const face=this.faceSpec=JSON.parse(this.getAttribute("face"));
        const mini=this.hasAttribute("mini")?1:0, n=mini?socket:stock;
        const im=face.kind==="glyph" || face.art?.startsWith("party-")?symbol(face.art):face.art?.startsWith("pt.")?PTI:LIBI;
        const draw=()=>{
          if(this.faceSpec!==face || !this.isConnected) return;
          const c=this.canvas;
          c.width=c.height=n*2;
          const g=c.getContext("2d");g.scale(2,2);
          paint(g,face,0,0,n,n,{mini});
        };
        draw();
        if(!im.complete) im.addEventListener("load",draw,{once:true});
        if(!rims[face.rank]?.ready) rimImages[face.rank]?.addEventListener("load",draw,{once:true});
      }
    }
    customElements.define("card-face",Face);
    return {spec,paint,stock,socket};
  })();
