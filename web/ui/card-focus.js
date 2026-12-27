// 只协调详情牌的共享展开意图。单卡自己处理叶片、翻面、行命中与积分。
function createFoldGroup(machine,onChange){
  let expanded=false,hosts=[];
  function set(next){
    if(machine){
      machine.send(next?"open":"close");
      expanded=machine.state==="open";
    }else expanded=!!next;
    for(const host of hosts)host.setFold(expanded);
    onChange?.(expanded);
  }
  function attach(nodes){
    hosts=nodes.filter(n=>n.hasSlots);
    if(!hosts.length)expanded=false;
    set(expanded);
  }
  function scrub(t){for(const host of hosts)host.foldTo(t)}
  return {set,attach,scrub,get expanded(){return expanded}};
}
