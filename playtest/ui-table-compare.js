// 正式版后期档，手牌、仓库牌堆与战场共用双牌对比。
const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const p=await b.newPage({viewport:{width:390,height:844}});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    const tick=n=>p.waitForTimeout(n*20);
    await require("./open-table")(p);await tick(6);
    const f=await (await p.$("#card-table")).contentFrame();
    assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
    await tick(42);
    const pos=async(s,x=.5,y=.45)=>{
      const r=await f.locator(s).first().boundingBox();
      return [r.x+x*r.width,r.y+y*r.height];
    };
    const click=async s=>p.mouse.click(...(typeof s==="string"?await pos(s):s));
    const field=i=>'#formation [data-kind=mob][data-pos="'+i+'"]';
    const seats=()=>f.evaluate(()=>[...formation.querySelectorAll("[data-kind=mob]")].map(n=>n.dataset.key));
    const check=async state=>{
      await tick(26);
      assert.deepEqual(errors,[]);
      assert.equal(await f.evaluate(()=>desk.browse.state),state);
      assert.equal(await f.locator("#read .fullCard").count(),{idle:0,single:1,pair:2}[state]);
    };
    const shot=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+"/"+name+".png"})};
    // 用原档的不同顺序、重复效果、不同条数验证对照，禁止以行号代替效果。
    const pairData=await f.evaluate(()=>{
      const terms=(a,b,base)=>{
        const order=base?[b,a]:[a,b];
        const result=game.compareProjected(order.map(k=>catalog[k]));
        compareTerms(result,order.map(key=>({key})),base);
        const layouts=result.cards.map(c=>c.layout.terms);
        return base?layouts.reverse():layouts;
      };
      const sample=base=>terms("mob:4366","mob:1148",base);
      return [sample(0),sample(1),terms("mob:3048","mob:1076",0),terms("mob:934","mob:4366",0)];
    });
    const [normal,reverse,poison,short]=pairData;
    const positions=sides=>sides.map(rows=>rows.map(t=>t.row));
    assert.deepEqual(positions(normal),positions(reverse));
    assert.equal(normal[0][1].row,normal[1][0].row);
    assert.equal(normal[1][0].label,"-1×");
    assert.equal(reverse[0][1].label,"+1×");
    assert.equal(normal[0][0].sign,-1);
    assert.equal(reverse[0][0].sign,1);
    assert.equal(poison[1].filter(t=>t.changed).length,1);
    assert.equal(poison[1].find(t=>t.changed).label,"-1层");
    assert.equal(short[1].filter(t=>t.sign===1).length,3);
    const before=await seats();
    // 原生摊牌接手尚未挂载的牌面。后续取面必须取得独立画布，不能写到在场实体。
    const native=await f.evaluate(()=>!!parent.TowerStage?.active);
    if(native)await f.evaluate(k=>{
      const key=candidates(k)[0];
      window.checkFaceOwner={key,source:face(key)};
    },before[0]);
    await click(field(0));await check("single");await shot("single");
    if(native)assert.deepEqual(await f.evaluate(()=>{
      const {key,source}=window.checkFaceOwner;
      const card=[...document.querySelectorAll(".spreadRow>.tile")].find(n=>n.dataset.key===key);
      const canvas=card?.motion?.layers[0].canvas;
      const other=face(key);
      delete window.checkFaceOwner;
      return [canvas===source,canvas?.parentNode===card,other!==source,other===face(key),!other.isConnected];
    }),[true,true,true,true,true]);
    await click(".compareCards");await check("pair");await shot("pair");
    assert.equal(await f.locator(".swapIn").count(),1);
    assert(await f.evaluate(()=>[...document.querySelectorAll("#difference span")].every(n=>n.offsetHeight<25)));
    const left="#read .fullCard:first-child",right="#read .fullCard:last-child";
    const aligned=()=>f.evaluate(()=>focusCards.map(c=>{
      const r=c.node.getBoundingClientRect();
      return [r.x,r.y,r.width].map(Math.round);
    }));
    const folded=async open=>{
      await check("pair");
      // 意图应已生效。仅允许两张牌的表现进度继续收敛，不重发点击。
      const state=()=>f.evaluate(()=>[foldGroup.expanded,runeFan.hidden,!!chosen]);
      assert.deepEqual(await state(),[open,true,false]);
      await f.waitForFunction(open=>focusCards.length===2&&
        focusCards.every(c=>Math.abs(c.node.progress-Number(open))<.02),open,{timeout:4000});
      assert.deepEqual(await state(),[open,true,false]);
    };
    const start=await aligned();
    await click(await pos(left,.5,.97));await folded(true);await shot("pair-open");
    assert.deepEqual(await aligned(),start);
    const termRows=()=>f.evaluate(()=>focusCards.map(c=>c.node.termLayout.terms.map(t=>t.row)));
    const originalRows=await termRows();
    await click(".pairRoles button:nth-child(2)");await folded(true);
    assert.deepEqual(await termRows(),originalRows);
    assert(await f.evaluate(()=>focusCards.every((c,i)=>c.node.termLayout.base===(i===1))));
    assert.deepEqual(await aligned(),start);
    assert.equal(await f.evaluate(()=>anchorIndex),1);
    await click(await pos(right,.5,.08));await folded(false);
    await click(".pairRoles button:first-child");await check("pair");
    await click(".pairRoles .leftMenu");await tick(12);
    assert(await f.evaluate(()=>focusCards[0].node.classList.contains("actSource")));
    await p.keyboard.press("Escape");await check("pair");
    await click(".pairFold");await folded(true);
    await p.keyboard.press("Escape");await folded(false);
    const from=await pos(right);
    const prior=await f.evaluate(()=>focusCards.map(c=>c.key));
    await p.mouse.move(...from);await p.mouse.down();
    await p.mouse.move(from[0]-95,from[1],{steps:8});await p.mouse.up();await check("pair");
    const next=await f.evaluate(()=>focusCards.map(c=>c.key));
    assert.equal(next[0],prior[0]);assert.notEqual(next[1],prior[1]);
    await click(right);await check("pair");
    assert.equal(await f.locator(".swapIn").count(),0);
    await click(".endCompare");await check("single");
    assert(await f.evaluate(()=>!focusCards[0].node.termLayout));
    await click([8,500]);await check("idle");
    await click("#grid>.tile");await tick(28);
    await shot("pile");
    // 牌堆有遮挡，选择实际露出牌身的成员。
    const member=await f.evaluate(()=>{
      for(const n of document.querySelectorAll(".spreadRow>.tile")){
        const r=n.getBoundingClientRect(),x=r.x+r.width*.5,y=r.y+r.height*.4;
        if(document.elementFromPoint(x,y)?.closest(".tile")===n)return [x,y];
      }
    });
    assert(member);
    await click(member);await check("single");
    await click(".compareCards");await check("pair");await shot("store");
    await click([8,500]);await check("idle");
    assert.equal(await f.evaluate(()=>desk.pile.state),"open");
    await p.keyboard.press("Escape");await tick(20);
    await f.evaluate(k=>add(candidates(k)[0]),before[0]);
    await tick(24);
    await p.mouse.move(195,832);await tick(25);await shot("dock");await click("#dock>.tile:last-of-type");await check("single");
    await click(".compareCards");await check("pair");await shot("hand");
    const [key,oldKey]=await f.evaluate(()=>focusCards.map(c=>c.key));
    assert.deepEqual(await seats(),before);
    await click(".pairFold");await folded(true);
    await click(".swapIn");await check("idle");await tick(12);
    assert.deepEqual(await seats(),before.map(k=>k===oldKey?key:k));
    assert(await f.evaluate(old=>heldKeys().has(old)&&!tableFlights.size&&
      !document.querySelector(".arriving,.taken,canvas.flying"),oldKey));
    const after=await seats();
    await f.evaluate(()=>add(Object.keys(catalog).find(k=>catalog[k].kind==="glyph"&&!catalog[k].owner&&!loot.holds(k))));
    await tick(24);await p.mouse.move(195,832);await tick(25);
    await click("#dock>.tile:last-of-type");await check("single");
    await click(".compareCards");await check("pair");await shot("glyph");
    assert.equal(await f.locator(".swapIn").count(),0);
    assert(await f.evaluate(()=>!chosen&&focusCards.every(c=>catalog[c.key].kind==="glyph")));
    await click([8,500]);await check("idle");
    assert.deepEqual(await seats(),after);
    assert.equal(await f.evaluate(()=>desk.pile.state),"closed");
  }finally{await b.close()}
})();
