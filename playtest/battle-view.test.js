// The compact read must preserve both visual inputs and the full mirror's next diff.
const assert=require("node:assert/strict"),{test}=require("node:test");
const fs=require("node:fs");
const data=require("../content/tower.json");
const {createGame}=require("./core");
const save=fs.readFileSync(__dirname+"/../web/preview/late.save","utf8");

function checkView(g,fi) {
  const v=g.battleView(fi),s=g.state,f=s.floors[fi];
  for(const k of ["seed","watch","chainCut","kills","region","magic","dust","maps","time","jail"])
    assert.deepEqual(v[k],s[k]??null,k);
  assert.equal(v.packs,s.packs.length);
  assert.deepEqual(v.inventory,[s.items.length,s.mobs.length,s.bosses.length,s.glyphs.length,s.floors.length]);
  assert.deepEqual(v.log,f.log?.now??null);
  assert.deepEqual(v.contract,s.contract?{active:s.contract.active,running:s.contract.running,
    left:s.contract.left,attempted:s.contract.attempted,crew:s.contract.crew.map(x=>x.kind)}:null);
  const seats={};
  for(const [kind,ids,find,keys] of [
    ["mob",f.mobs,g.findMob,["hp","atkT","revive","st"]],
    ["boss",[f.boss],g.findBoss,["hp","atkT","revive","st","cd"]],
    ["item",f.items,g.findItem,["cdT"]]]){
    for(const id of ids){
      if(id==null)continue;
      const row=find(id);
      if(row)seats[kind+":"+id]=Object.fromEntries(keys.map(k=>[k,k==="cdT"?row[k]??null:row[k]]));
    }
  }
  assert.deepEqual(v.seats,seats);
  const guests=s.visitors.filter(x=>!x.done&&x.fi===fi&&x.progress>=0);
  assert.equal(v.visitors.length,guests.length);
  for(const [i,row] of guests.entries()){
    for(const k of ["id","kind","nm","ilvl","rar","persona","lines","hp","hpMax","sp","spMax","st","state","progress","aspd","atkT"])
      assert.deepEqual(v.visitors[i][k],row[k]??null,k);
    for(const k of ["leader","elite"])assert.equal(v.visitors[i][k],!!row[k],k);
  }
}
test("战斗投影覆盖新档与后期所有楼层，换层不借用前一层数据",()=>{
  const g=createGame(data,null,{seed:23});
  try{
    checkView(g,0);
    assert(g.loadSave(save,0));
    for(let step=0;step<6;step++){
      g.step(.1);g.step(.1);
      for(let i=0;i<g.state.floors.length;i++)checkView(g,i);
    }
    for(const i of [-1,1.5,g.state.floors.length,2**32,NaN])assert.equal(g.battleView(i),null);
  }finally{g.free()}
});
test("延后读局面时事件和实体引用仍然完整",()=>{
  const a=createGame(data,null,{seed:5}),b=createGame(data,null,{seed:5});
  try{
    for(const g of [a,b]){assert(g.loadSave(save,0));void g.state}
    const first=a.state.mobs[0],start=a.state.time;
    for(let i=0;i<60;i++){
      for(const g of [a,b]){g.step(.1);g.step(.1)}
      const view=a.battleView(0);
      assert(view.time>start);
      assert.deepEqual(a.drainFx(),b.drainFx());
      assert.equal(view.time,b.state.time);
    }
    assert.deepEqual(a.state,b.state);
    assert.equal(first,a.findMob(first.uid));
  }finally{a.free();b.free()}
});
test("读条和局面对得上：出手、赶路、倒下、自带冷却的道具",()=>{
  const g=createGame(data,null,{seed:9});
  const near=(a,b,say)=>assert(Math.abs(a-Math.min(1,Math.max(0,b)))<2e-4,say+" "+a+" "+b);
  try{
    assert(g.loadSave(save,0));
    let walked=0,fought=0;
    for(let n=0;n<40;n++){
      for(let i=0;i<5;i++)g.step(.1);
      for(let fi=0;fi<g.state.floors.length;fi++){
        const v=g.battleView(fi);
        assert.deepEqual(Object.keys(v.meters).sort(),[...Object.keys(v.seats),...v.visitors.map(x=>"visitor:"+x.id)].sort());
        for(const x of v.visitors){
          const m=v.meters["visitor:"+x.id];
          assert.equal(!!m.walk,x.state==="walk");
          near(m.p,m.walk?x.progress:1-x.atkT/x.aspd,"来客");
          m.walk?walked++:fought++;
        }
      }
    }
    assert(walked&&fought);
    const altar=g.state.items[0].uid,boss=g.state.floors[0].boss,mob=g.state.floors[0].mobs.find(Boolean);
    g.edit(s=>{
      Object.assign(s.items.find(x=>x.uid===altar),{id:"altar",cdT:6});
      for(const f of s.floors)f.items=f.items.map(x=>x===altar?null:x);
      s.floors[0].items[0]=altar;
      Object.assign(s.bosses.find(x=>x.uid===boss),{revive:5,reviveMax:20});
      s.mobs.find(x=>x.uid===mob).revive=1;
    });
    const {meters}=g.battleView(0),cd=data.items.find(x=>x.id==="altar").cd;
    near(meters["item:"+altar].p,1-6/cd,"祭坛");
    assert.deepEqual(meters["boss:"+boss],{p:0,revive:.75});
    assert.deepEqual(meters["mob:"+mob],{p:0,revive:0},"部下等层主拉，没有时间");
  }finally{g.free()}
});
test("牢房满没满、赎金和局面对得上",()=>{
  const g=createGame(data,save,{seed:3});
  try{
    const v=g.battleView(0);
    assert.equal(v.capture,g.captureOpen());assert.equal(v.leader,g.leaderOpen());
    assert.equal(v.full,(g.state.jail||[]).length>=g.jailCap());
    for(const e of g.state.jail||[])assert.equal(v.ransom[e.id],g.ransomOf(e.id));
  }finally{g.free()}
});
