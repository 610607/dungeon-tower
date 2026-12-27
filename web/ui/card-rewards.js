// 只有规则已提交或牌已翻到正面时才调用。反馈绑定现有节点，不持有牌或提交回调。
function createCardRewards(animate,stop,quiet,render){
  function el(tag,node,cls){
    const layer=document.createElement(tag);
    layer.className=cls;layer.setAttribute("aria-hidden","true");node.append(layer);
    return layer;
  }
  const centerRect=r=>({x:r.left+r.width/2,y:r.top+r.height/2});
  function clear(root){
    stop(root,"reward");
    for(const n of root.querySelectorAll(".facedown"))n.classList.remove("facedown");
    for(const n of root.querySelectorAll(".lootSpark,.rewardInk"))n.remove();
  }
  function play(node,event,frames,duration,delay=0,cleanup){
    return animate(node,event,"reward",frames,duration,{delay,fill:"backwards",easing:"cubic-bezier(.2,.65,.3,1)"},cleanup);
  }
  // 亮点只在牌沿和空槽上出现。一次画好整圈像素，后续只改位姿与透明度。
  function sparks(node,ink,event,delay=0){
    const dust=event==="scrap",layer=el("canvas",node,"rewardInk");
    layer.width=96;layer.height=128;
    const rects=[];
    if(dust){
      for(let i=0;i<12;i++){
        const size=i%3+2;
        rects.push([12+(i*31)%70,44+(i*17)%62,size,size,i%3?ink:"#ffe2a0"]);
      }
    }else{
      for(const x of [12,84])for(const y of [19,109]){
        const k=(x<48)===(y<64)?5:3;
        rects.push([x-k,y-1,2*k+1,3,ink],[x-1,y-k-2,3,2*k+5,ink],
          [x-1,y-1,3,3,"#fff8de"],[x+(x<48?-7:5),y+(y<64?9:-11),2,2,ink]);
      }
    }
    render.pixels(layer.getContext("2d"),rects);
    play(layer,event,dust?[
      {opacity:0,transform:"translateY(12%) scale(.65)"},
      {opacity:1,offset:.25},{opacity:0,transform:"translateY(-42%) scale(1.16)"}
    ]:[
      {opacity:0,transform:"scale(.92)"},{opacity:1,transform:"scale(1.12)",offset:.32},
      {opacity:0,transform:"scale(1.34)"}
    ],dust?315:340,delay,()=>layer.remove());
  }
  async function deal(token,slots,source,current){
    const a=source?.offsetWidth?centerRect(source.getBoundingClientRect()):null;
    const play=(node,frames,duration,delay=0)=>animate(node,"deal","reward",frames,duration,{
      delay,easing:"cubic-bezier(.22,.72,.26,1)",fill:"backwards"
    }).finished;
    const order=slots.slice().sort((x,y)=>Number(x.classList.contains("bright"))-Number(y.classList.contains("bright")));
    const targets=slots.map(s=>centerRect(s.getBoundingClientRect()));
    try{
      if(a){
        const flash=el("i",token,"lootSpark");
        flash.style.left=a.x-token.offsetLeft+"px";flash.style.top=a.y-token.offsetTop+"px";
        play(flash,[{opacity:0,scale:".25"},{opacity:1,scale:"1",offset:.28},{opacity:0,scale:"1.65"}],420).catch(()=>{});
      }
      // 只有资源时保留开箱的起拍与落点，重看或跳过不重复播放。
      if(!slots.length){
        await play(token.querySelector(".lootTally"),[
          {opacity:0,transform:"translateY(10px) scale(.8)"},
          {opacity:1,transform:"translateY(-3px) scale(1.08)",offset:.62},
          {opacity:1,transform:"none"}
        ],350,80);
        return;
      }
      await Promise.all(slots.map(async(slot,i)=>{
        const card=slot.classList.contains("lootSlot"),big=slot.classList.contains("bright"),b=targets[i];
        const dx=a?a.x-b.x:0,dy=a?a.y-b.y:-75;
        if(card)slot.classList.add("facedown");
        await play(slot,[
          {transform:'translate('+dx+'px,'+dy+'px) rotate(-14deg) scale(.22)',opacity:0},
          {transform:'translate('+dx*.73+'px,'+(dy*.79-32)+'px) rotate(-7deg) scale(.64)',opacity:1,offset:.27},
          {transform:'translateY(-7px) scale(1.04)',opacity:1,offset:.8},
          {transform:'none',opacity:1}
        ],365,80+Math.min(i,5)*56);
        if(!card||!current())return;
        await play(slot,[{transform:"none"},{transform:"translateY(-7px) scaleX(.015)"}],
          105,Math.max(0,75+order.indexOf(slot)*145-Math.min(i,5)*56+(big?130:0)));
        if(!current())return;
        slot.classList.remove("facedown");
        const beam=el("i",slot,"lootSpark");
        play(beam,[{opacity:.94,scale:".45"},{opacity:0,scale:"1.6"}],big?505:320).catch(()=>{});
        if(big)sparks(slot,slot.style.getPropertyValue("--ink")||"#ffc162","reveal");
        await play(slot,[
          {transform:"translateY(-7px) scaleX(.015)",filter:"brightness(1.9)"},
          {transform:"translateY(-9px) scale("+(big?1.14:1.065)+")",filter:"brightness(1.18)",offset:.58},
          {transform:"none"}
        ],big?360:250);
      }));
    }catch(err){if(err.name!=="AbortError")throw err}
  }
  function settle(recipe,mode,count){
    if(quiet()||!recipe.getClientRects().length)return;
    const nodes=Array.from(recipe.children);
    if(mode==="scrap"){
      for(const [i,n] of nodes.slice(0,Math.min(count,5)).entries())sparks(n,"#c88755","scrap",i*24);
    }else if(mode==="result"){
      // 批量合成只让首张主牌闪一次，其他产物按原顺序跟进。
      for(const [i,n] of nodes.slice(0,5).entries()){
        play(n,"forge",[
          {opacity:0,transform:"translateY(5px) scale(.2,.82)"},
          {opacity:1,transform:"translateY(-2px) scale(1.05)",filter:i?"none":"brightness(1.45)",offset:.58},
          {opacity:1,transform:"none",filter:"none"}
        ],305,i*42);
        if(!i)sparks(n,n.style.getPropertyValue("--ink")||"#ffc162","forge",60);
      }
    }
  }
  function claim(nodes,keys){
    if(quiet())return;
    for(const n of nodes)if(keys.has(n.dataset.key)&&!n.group&&n.motion)n.motion.travel(0,-18,-.035);
  }
  return Object.freeze({clear,deal,settle,claim});
}
