// 后期档所有词条逐项核对，防止仓库直读时机、目标、效果时调换孔位或丢失默认值。
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {createGame}=require("./core");
const data=require("../content/tower.json");

test("后期档镶嵌、移除和互换后，仓库轻量投影与完整集合一致",()=>{
  const game=createGame(data,fs.readFileSync(__dirname+"/../web/preview/late.save","utf8"),{now:0,seed:7});
  const query={groups:["id"],sort:"rarity",desc:true,filters:[]};
  const key="item:3163",hand={entries:[key]};
  function check(){
    const before=game.exportSave(0);
    const full=game.cardCollection(query);
    const tree=game.warehouseProjection({query,hand});
    const view=game.warehouseProjection({query,hand,includeRows:true});
    assert.equal(full.ok,true);
    assert.equal(view.ok,true);
    assert.equal(tree.rows,undefined);
    assert.deepEqual(view.store,full.tree);
    assert.deepEqual(view.store,tree.store);
    assert.deepEqual(view.hand,tree.hand);
    assert.deepEqual(Object.keys(full.rows),Object.keys(view.rows));
    for(const [id,raw] of Object.entries(full.rows)){
      const {lines,...base}=raw;
      if(lines)base.pages=lines.map((line,i)=>["when","cond","do"].map((field,j)=>{
        const slot=line[field],pos=3*i+2-j,r=slot.rune;
        return {pos,open:raw.open.includes(pos),id:r?r[["when","aim","id"][j]]:slot.def,
          v:r?r.v:slot.dv,rune:r?.uid??null};
      }));
      assert.deepEqual(view.rows[id],base,id);
    }
    assert.equal(game.exportSave(0),before);
    return view.rows[key];
  }
  const initial=check(),[a,b]=[2,4].map(i=>initial.pages.flat()[i]);
  assert(a.rune&&b.rune);
  const from=[initial.uid,a.pos],to=[initial.uid,b.pos];
  function commit(origin,target,other=null){
    assert(game.transferGlyph({uid:a.rune,from:origin,to:target,other}).ok);
    return check();
  }
  assert.equal(commit(from,null).pages.flat()[2].rune,null);
  assert.deepEqual(commit(null,from),initial);
  assert.equal(commit(from,to,b.rune).pages.flat()[2].rune,b.rune);
  assert.deepEqual(commit(to,from,b.rune),initial);
});
