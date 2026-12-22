// 战场单位的状态：卡面上一行图标（face.js），指着它从牌边抽出详情，一行一个状态，写层数和效果。
// 状态机 leaf，悬停走决策表 hover 的 gauge 行，手指点走 fieldTap。
const statusLeaf=(()=>{
  const machine=desk.leaf,T=txt.labels.status,W=304,ROW=58;
  const paper=el("canvas",document.body,null,"statusLeaf");
  let at=null,drawn="";
  // 只列有图的状态，true 是没有层数的。
  const of=v=>Object.entries(v?.st||{}).filter(([k,n])=>(n===true||n>0)&&images[k]).map(([k,n])=>[k,n===true?true:Math.ceil(n)]).slice(0,6);
  const tier=n=>n===true?1:n>=10?2:n>=5?1:0;
  function unit(node){
    const id=node.dataset.person,c=catalog[node.dataset.key];
    return id?game.state.visitors.find(v=>String(v.id)===id):c&&(game.findMob(c.uid)||game.findBoss(c.uid));
  }
  function list(node){
    const v=unit(node);
    if(!v)return [];
    if(!(v.revive>0))return of(v);
    const r=healthUnits[node.dataset.key]?.revive;
    return [["down",r?.wait==="lord"?T.waitLord:r?.total>0?T.revive.replace("{n}",Math.ceil(r.left)):T.fallen]];
  }
  // 指针在不在图标那一行上。手指粗，往下多让一点；往上不让，点牌的正中还是打开这张牌。
  function hit(node,e){
    if(!node.isConnected||!formation.contains(node)||node.classList.contains("taken"))return null;
    const r=node.getBoundingClientRect(),k=144/r.width,person=!!node.dataset.person;
    const slack=e.pointerType==="mouse"?1:5,x=(e.clientX-r.left)*k,y=(e.clientY-r.top)*k,top=statusTop(person);
    if(x<0||x>144||y<top-1||y>top+24+slack*k)return null;
    const rows=list(node);
    if(!rows.length)return null;
    const i=rows.findIndex((_,i)=>{const c=statusCell(rows.length,i,person);return x<c.x+c.size+2});
    return {node,rows,hot:rows[i<0?rows.length-1:i][0]};
  }
  function draw({node,rows,hot}){
    const h=18+rows.length*ROW,g=paper.getContext("2d"),ink=node.dataset.person?"#bdb6e0":displayCard(node.dataset.key).card.ink;
    paper.width=W;paper.height=h;g.imageSmoothingEnabled=false;
    const box=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x+2,y,w-4,h);g.fillRect(x,y+2,w,h-4)};
    const write=(s,x,y,n,col,align="left",max=W)=>{
      g.font=n+"px pixel,sans-serif";g.textAlign=align;g.textBaseline="middle";
      g.fillStyle="#0a0817";g.fillText(s,x,y+2,max);g.fillStyle=col;g.fillText(s,x,y,max);
    };
    box(0,0,W,h,"#100e20");box(2,2,W-4,h-4,ink);box(4,4,W-8,h-8,"#211a30");
    rows.forEach(([k,n],i)=>{
      const y=10+i*ROW,glow=assets.runeGlow[k]||"#ffd376";
      if(k===hot&&rows.length>1)box(8,y,W-16,ROW-3,"#3a2f52");
      if(k==="down"){write(T.down,16,y+13,16,"#fff1d0");write(n,16,y+33,13,"#bcb1ca");return}
      g.drawImage(images[k],14,y+10,34,34);
      write(txt.names[k]||k,58,y+13,16,"#fff1d0","left",90);
      if(n!==true){
        for(let s=0;s<10;s++){g.fillStyle=s<n?glow:"#4a3f60";g.fillRect(W-76-(10-s)*9,y+9,7,7)}
        write(T.stacks.replace("{n}",n),W-16,y+13,14,"#cdbfd8","right",54);
      }
      // 说明一行 18 个字，最多两行。
      const lines=(txt.statusNote[k]||"").match(/.{1,18}/gu)||[];
      lines.slice(0,2).forEach((t,j)=>write(t.trim(),58,y+(lines.length>1?30:34)+j*15,13,"#bcb1ca","left",W-70));
    });
  }
  function hide(){
    if(!at)return;
    at=null;drawn="";machine.send("hide");paper.classList.remove("on");
  }
  function show(next){
    const key=JSON.stringify([next.node.dataset.key||next.node.dataset.person,next.hot,next.rows]);
    if(key===drawn)return;
    const fresh=!at||at.node!==next.node;
    draw(next);drawn=key;at=next;
    const r=next.node.getBoundingClientRect(),h=paper.height,s=paper.style;
    const side=r.right+10+W<innerWidth-6?1:r.left-10-W>6?-1:0;
    const x=side>0?r.right+10:side<0?r.left-10-W:clamp(r.left+r.width/2-W/2,8,innerWidth-W-8);
    const y=side?clamp(r.top+r.height*.7-h/2,6,innerHeight-h-8):r.bottom+10+h<innerHeight-8?r.bottom+10:r.top-10-h;
    if(fresh){
      s.setProperty("--dx",side*-40+"px");s.setProperty("--dy",side?"0px":"-40px");
      paper.classList.remove("on");paper.getBoundingClientRect();
    }
    s.setProperty("--x",x+"px");s.setProperty("--y",y+"px");
    machine.send("show");paper.classList.add("on");hidePreview();
  }
  // 局面刷新时跟着改数，状态没了、牌走了就收回。
  function sync(){
    if(!at)return;
    const rows=at.node.isConnected&&!drag?.held?list(at.node):[];
    if(!rows.length)return hide();
    show({...at,rows,hot:rows.some(r=>r[0]===at.hot)?at.hot:rows[0][0]});
  }
  function tap(node,e){
    const next=hit(node,e);
    if(decideInput("fieldTap",{gauge:!!next,touch:e.pointerType!=="mouse"})!=="status")return false;
    // 点的那一下已经先收回了上一张，再点同一个图标就是关掉。
    if(closed!==node.dataset.key+"/"+node.dataset.person+"/"+next.hot)show(next);
    return true;
  }
  let closed="";
  addEventListener("pointerdown",()=>{closed=at?at.node.dataset.key+"/"+at.node.dataset.person+"/"+at.hot:"";hide()},true);
  formation.addEventListener("pointermove",e=>{
    if(e.pointerType!=="mouse")return;
    const node=!e.buttons&&!focusCards.length&&!menu.active&&e.target.closest?.(".tile"),next=node&&hit(node,e);
    if(next)show(next);else hide();
  });
  formation.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")hide()});
  desk.registry.subscribe(batch=>{if(at&&batch.some(e=>e.name==="gauges"&&e.state==="hidden"))hide()});
  return {of,tier,tap,sync,over:(node,e)=>e.pointerType==="mouse"&&!!hit(node,e)};
})();
