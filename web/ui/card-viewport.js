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
    const old=new Map();
    for(const n of host.children)old.set(n.viewId,n);
    let cursor=host.firstElementChild;
    const occurrences=new Map();
    for(const row of rows){
      const i=occurrences.get(row.id)||0;
      occurrences.set(row.id,i+1);
      const id=JSON.stringify([row.id,i]);
      const n=old.get(id)||make(row);
      n.viewId=id;old.delete(id);update(n,row);
      if(n!==cursor)host.insertBefore(n,cursor);
      cursor=n.nextElementSibling;
      if(row.key)observer.observe(n);
    }
    for(const n of old.values()){
      observer.unobserve(n);live.delete(n);n.remove();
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
    const bounds=root.getBoundingClientRect(),visible=[];
    for(const n of host.children){
      if(!n.dataset.key)continue;
      const r=n.getBoundingClientRect();
      if(r.bottom<=bounds.top||r.top>=bounds.bottom||r.right<=bounds.left||r.left>=bounds.right)hide(n);
      else visible.push([n,r]);
    }
    for(const [n,r] of visible){
      show(n);
      const from=origins.get(n.dataset.key)||spawn;
      n.motion.arrange(from.left-r.left,from.top-r.top,r.width);
    }
  }
  return {snapshot,reconcile,layout};
}
