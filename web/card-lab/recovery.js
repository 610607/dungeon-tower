// 只传递样机演练时间。归属、生命上限、衰减和恢复在 Rust 侧计算。
const health=new Map();
// 最近一次从核心读到的全部单位，复活剩余时间也在里面。
let healthUnits={};
function paperState(k){
  if(k.startsWith("person:"))return encounters.material(k);
  const v=health.get(k);
  return v?{st:v.status,revive:+v.down}:null;
}
function syncHealth(seconds=0){
  const changes=new Set();
  const {units}=seconds&&!host?game.restLab(seconds):game.unitHealth();
  healthUnits=units;
  for(const [k,v] of Object.entries(units)){
    const old=health.get(k);
    if(v.hp===old?.hp&&old.max===v.max&&old.down===v.down&&old.resting===v.resting&&same(old.status,v.status))continue;
    const status=Object.entries(v.status).map(([t,n])=>(txt.elements[t]||txt.names[t]||t)+" "+n);
    const active=v.hp<v.max||status.length;
    if(!active&&!old)continue;
    if(active)health.set(k,{...v,label:status.join("  ")||(v.down?L.benchDown:v.resting?L.recovering:""),life:Math.ceil(v.hp)+"/"+Math.ceil(v.max),ratio:v.hp/v.max});
    else health.delete(k);
    changes.add(k);textures.delete(k);textures.delete("long/"+k);
    if(displayCards.has(k))displayCards.get(k).card.condition=health.get(k);
  }
  if(!changes.size)return;
  for(const n of document.querySelectorAll(".tile,.fullCard")){
    if(n.motion?.layers.some(l=>changes.has(l.key)))n.motion.refreshState();
    if(changes.has(n.dataset.key))n.refresh?.();
  }
}
function startHealth(){
  let last=performance.now();
  syncHealth();
  if(host)return;
  setInterval(()=>{
    const elapsed=Math.floor((performance.now()-last)/1000);
    if(elapsed>0){last+=elapsed*1000;if(!skirmish.running())syncHealth(elapsed)}
  },500);
}
