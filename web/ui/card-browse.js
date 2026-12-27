// 跳帧时一次解析最终目标，绝不重复绘制中间详情。
function browseKey(keys,key,delta,blocked){
  let i=keys.indexOf(key),last=key;
  if(i<0||!delta)return last;
  for(let remaining=Math.abs(delta);remaining>0;){
    i+=Math.sign(delta);
    if(i<0||i>=keys.length)break;
    if(!blocked.includes(keys[i])){last=keys[i];remaining--}
  }
  return last;
}
// 一次捕获只读起点、间距和实例顺序。卡片让位不改变手指下面的索引。
function createCardBrowse({stride,change,show,clear}){
  let gesture,frame;
  function stop(){
    CardKit.present.cancel(frame);
    if(gesture?.node)gesture.node.classList.remove("tracking");
    gesture=null;clear();
  }
  function start(row,x,y,rail){
    stop();
    const bounds=row.getBoundingClientRect();
    gesture={row,x,y,start:x,rail,bounds,step:stride(row),index:0};
  }
  function track(g){
    const {row,bounds,x,y}=g;
    const edge=Math.min(35,bounds.width*.12);
    const dx=Math.min(0,x-bounds.left-edge)+Math.max(0,x-bounds.right+edge);
    if(dx)row.scrollLeft+=Math.sign(dx)*Math.min(9,Math.abs(dx)*.28);
    const hit=document.elementFromPoint(x,y)?.closest(".tile");
    if(hit&&hit.parentNode===row&&!hit.group&&hit!==g.node){
      g.node?.classList.remove("tracking");g.node=hit;
      hit.classList.add("tracking");show(hit,bounds);
    }
    if(dx)frame=CardKit.present.next(()=>{if(gesture===g)track(g)});
  }
  function move(x,y){
    const g=gesture;if(!g)return;
    g.x=x;g.y=y;
    CardKit.present.cancel(frame);
    if(!g.rail){track(g);return}
    const raw=(g.start-x)/g.step;
    const index=Math.round(raw);
    if(index!==g.index&&Math.abs(raw-g.index)>.55){
      change(index-g.index);g.index=index;
    }
  }
  function finish(){
    const target=gesture?.node;
    stop();return target;
  }
  return {start,move,stop,finish};
}

// 候选行只有沿牌列的窄方向用于拨牌。斜跨到另一容器时保持抓住的实例。
function railGesture(dx,dy){
  const across=Math.abs(dx),out=Math.abs(dy);
  if(Math.max(across,out)<7)return "pending";
  if(across>=out*3)return "browse";
  if(across<=out*2)return "lift";
  if(across<18)return "pending";
  return out*2.5>across?"lift":"browse";
}
