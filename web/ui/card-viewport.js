// 布局和可抓取的实例路径常驻。昂贵的纸张、画布和动画只属于当前可见牌。
function createCardViewport({host,root,mount,protectedView}){
  const live=new Set();
  function show(n){
    if(!n.motion)mount(n);
    live.add(n);
  }
  function hide(n){
    if(!live.has(n)||protectedView(n)||n.motion?.flight||n.motion?.destination)return;
    n.motion?.dispose();
    live.delete(n);
  }
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries){
      if(e.target.parentNode!==host)continue;
      if(e.isIntersecting)show(e.target);else hide(e.target);
    }
  },{root});
  // 滚动刚结束、观察器尚未回调时也允许立即提牌。
  function ensure(e){
    const n=e.target.closest(".tile");
    if(n?.parentNode===host)show(n);
  }
  for(const type of ["pointerenter","pointerdown","focus","click"])host.addEventListener(type,ensure,true);
  function reconcile(rows,make,update){
    const old=new Map(),occurrences=new Map();
    let index=0;
    for(const node of host.children)old.set(node.viewId,{node,index:index++});
    const targets=rows.map(row=>{
      const i=occurrences.get(row.id)||0;
      occurrences.set(row.id,i+1);
      const id=JSON.stringify([row.id,i]),entry=old.get(id);
      old.delete(id);
      return {row,id,node:entry?.node,previous:entry?.index??-1};
    });
    const keep=CardKit.present.layout.retainOrder(targets.map(t=>t.previous));
    for(const {node} of old.values()){
      observer.unobserve(node);live.delete(node);node.remove();
    }
    for(const t of targets){
      const n=t.node??=make(t.row);
      n.viewId=t.id;update(n,t.row);
      if(t.row.key&&t.previous<0)observer.observe(n);
    }
    let cursor=null;
    for(let i=targets.length-1;i>=0;i--){
      const n=targets[i].node;
      if(!keep?.[i]&&(n.parentNode!==host||n.nextElementSibling!==cursor))host.insertBefore(n,cursor);
      cursor=n;
    }
  }
  function snapshot(){
    const positions=new Map();
    for(const n of live){
      const rect=n.getBoundingClientRect();
      for(const key of n.group?.keys||[n.dataset.key])positions.set(key,rect);
    }
    return positions;
  }
  function layout(origins,spawn){
    const bounds=root.getBoundingClientRect(),items=[];
    for(const n of host.children){
      if(!n.dataset.key)continue;
      const r=n.getBoundingClientRect();
      items.push({n,r,from:origins.get(n.dataset.key)||spawn||r});
    }
    const poses=CardKit.present.layout.shelf(bounds,items);
    for(const [i,{n,r,from}] of items.entries()){
      const visible=poses?poses[3*i]:r.bottom>bounds.top&&r.top<bounds.bottom&&r.right>bounds.left&&r.left<bounds.right;
      if(!visible){hide(n);continue}
      show(n);
      n.motion.arrange(poses?.[3*i+1]??from.left-r.left,poses?.[3*i+2]??from.top-r.top,r.width);
    }
  }
  return {snapshot,reconcile,layout};
}
