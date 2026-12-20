// Ordered references. A whole group stays intact until one of its leaves is removed.
function createCardSelection(machine){
  let groups=[],order=new Map();
  const keys=()=>[...order.keys()];
  const count=list=>list.reduce((n,k)=>n+Number(order.has(k)),0);
  const batch=()=>groups.map(({entry,from})=>({entry,from}));
  function publish(next){
    const event=next.length?(machine.state==="idle"?"select":"edit"):"clear";
    if(!machine.send(event))return false;
    groups=next;
    order=new Map(groups.flatMap(g=>g.leaves).map((v,i)=>[v.entry,{...v,index:i+1}]));
    return true;
  }
  function remove(ids){
    const drop=new Set(ids);
    return publish(groups.flatMap(g=>g.leaves.some(l=>drop.has(l.entry))?
      g.leaves.filter(l=>!drop.has(l.entry)).map(l=>({...l,leaves:[l]})):[g]));
  }
  function toggle(group){
    const unique=new Map(group.leaves.map(l=>[l.entry,l]));
    if(!unique.size)return false;
    const ids=[...unique.keys()];
    if(ids.every(k=>order.has(k)))return remove(ids);
    const add=ids.filter(k=>!order.has(k)).map(k=>unique.get(k));
    const whole=add.length===group.leaves.length&&group.entry!=null;
    return publish(groups.concat(whole?[group]:add.map(l=>({...l,leaves:[l]}))));
  }
  // Re-resolve moved references after unrelated edits. Never guess among aliases.
  function rebase(resolve){
    const moved=v=>v.from?{...v,from:resolve(v.entry,v.from)}:v;
    groups=groups.flatMap(g=>{
      const next=moved(g),leaves=g.leaves.map(moved);
      if(g.from&&!next.from)return leaves.map(l=>({...l,leaves:[l]}));
      return [{...next,leaves}];
    });
    order=new Map(groups.flatMap(g=>g.leaves).map((v,i)=>[v.entry,{...v,index:i+1}]));
  }
  return {keys,count,batch,toggle,remove,rebase,get:k=>order.get(k),clear:()=>publish([]),
    get size(){return order.size},get state(){return machine.state}};
}
if(typeof module!=="undefined"&&module.exports)module.exports={createCardSelection};
