const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
async function test(browser,phone){
  const mode=phone?"phone":"desktop",errors=[];
  const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},hasTouch:phone,isMobile:phone});
  p.on("pageerror",e=>{console.error(e.message);errors.push(e.message)});
  p.setDefaultTimeout(5000);
  await p.goto(process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html");
  await p.waitForSelector("#grid .tile");
  const c=await p.context().newCDPSession(p);
  const touch=(type,x,y)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
  const wait=ms=>p.waitForTimeout(ms);
  const tap=async sel=>{await p.locator(sel).first()[phone?"tap":"click"]();await wait(540)};
  const point=async sel=>{
    const node=p.locator(sel).first();await node.scrollIntoViewIfNeeded();
    const r=await node.boundingBox();
    return [r.x+r.width/2,r.y+r.height/2];
  };
  const shot=async name=>{if(process.env.CARD_SHOTS)await p.screenshot({path:process.env.CARD_SHOTS+"/"+mode+"-"+name+".png"})};
  async function drag(from,to,expected,pull=false){
    const start=await point(from),end=await point(to);
    const free=to==="#dock";
    if(free)end[0]=phone?375:1090;
    async function bottom(sel,point){
      const r=await p.locator(sel).first().boundingBox();
      point[1]=r.y+r.height-4;
    }
    if(pull)await bottom(from,start);
    if(expected==="socket"||expected==="blocked")await bottom(to,end);
    await p.locator(from).first().evaluate(b=>window.beforeLift=b.motion.layers.map(l=>[l.body,l.canvas]));
    if(phone)await touch("touchStart",...start);
    else{await p.mouse.move(...start);await wait(250);await p.mouse.down();if(from.includes("spreadRow"))await p.mouse.move(start[0],start[1]+10)}
    await wait(400);
    // 摊牌抽出后邻牌已归位，重新读取实际落点。
    if(!free&&from.includes("spreadRow")&&!to.includes("spreadRow")){
      const r=await p.locator(to).first().boundingBox();
      end[0]=r.x+r.width/2;
      end[1]=r.y+((expected==="socket"||expected==="blocked")?r.height-4:r.height/2);
    }
    for(let j=1;j<=18;j++){
      const xy=start.map((v,i)=>v+(end[i]-v)*j/18);
      if(phone)await touch("touchMove",...xy);else await p.mouse.move(...xy);
      await wait(22);
    }
    await wait(360);
    if(expected==="socket"){
      const size=await p.evaluate(()=> (drag.cargo||drag.node.motion).layers[0].pos.w);
      if(Math.abs(size-26)>=2){
        const hit=await p.evaluate(()=>{
          const d=drag,top=document.elementFromPoint(d.x,d.pointerY);
          return {source:d.entry,x:d.x,y:d.pointerY,hit:top?.closest(".tile,.fullCard")?.dataset.key,
            target:d.target?.type,snap:d.snap,axis:d.axis,revealed:d.revealed};
        });
        console.error(mode,from,to,size,hit);await shot("socket-miss");
      }
      assert(Math.abs(size-26)<2,"rim preview width "+size);
    }
    const state=await p.evaluate(()=>[drag?.target?.type,drag?.held,document.querySelectorAll("canvas.flying").length,
      drag?.node.motion.layers.every((l,i)=>l.body===beforeLift[i][0]&&l.canvas===beforeLift[i][1])]);
    console.log(mode,from,to,state);
    if(expected)assert.equal(state[0],expected);
    assert(state[1]&&state[2]&&(state[3]||pull));
    if(phone)await touch("touchEnd");else await p.mouse.up();
    await wait(630);
    assert.equal(await p.locator(".flying,.taken,.arriving").count(),0);
    assert.deepEqual(errors,[]);
  }
  const seed=await p.evaluate(()=>JSON.stringify(game.state));
  const hand=()=>p.evaluate(()=>handTree.keys.length);
  const pile=n=>'#dock [data-entry="'+n+'"]';
  const ice='#grid .tile:has-text("冰痕")',fire='#grid .tile:has-text("燃烧")';
  await wait(610);
  assert.equal(await p.evaluate(()=>typeof CardPhysics),"undefined");
  const spread=async sel=>{
    if(phone)await tap(sel);
    else{const [x,y]=await point(sel);await p.mouse.move(x-9,y);await p.mouse.move(x,y);await wait(880)}
    await p.waitForSelector(".spreadRow:not(.folding) .tile");
    assert(await p.locator(sel).first().evaluate(n=>n.motion.layers.every(l=>!l.body.deformed&&!l.body.curl)));
  };
  const first=".spreadRow:not(.folding) .tile:first-child";
  await spread(ice);await shot("open");
  await drag(first,"#dock");
  await spread(fire);await drag(first,pile(0));
  assert.equal(await p.evaluate(()=>hand.entries[0].entries.length),2);
  await spread(pile(0));await shot("pair");
  await drag(first,"#dock");
  assert(await p.evaluate(()=>hand.entries.length===2&&hand.entries.every(e=>typeof e==="string")));
  await p.evaluate(()=>{while(historyMoves.length)undoHand()});
  await wait(400);
  await drag(ice,"#dock");
  assert.equal(await hand(),18);
  assert(await p.evaluate(()=>document.querySelector("#dock .tile").motion.layers[0].body===beforeLift[0][0]));
  await drag(fire,"#dock");
  assert.equal(await hand(),36);
  await shot("pairs");
  await spread('#grid .tile:has-text("火狐")');
  await tap(first);
  const expanded=()=>p.evaluate(()=>$("#read canvas").progress>.5);
  assert.equal(await expanded(),false);
  await tap('.spreadRow:not(.folding) .tile:nth-child(2)');
  assert(await p.evaluate(()=>!shelf.hidden&&focusCards.length===2));
  const anchor=await p.locator("#read canvas").first().getAttribute("data-key");
  await tap('.spreadRow:not(.folding) .tile:nth-child(3)');
  assert.equal(await p.locator("#read canvas").first().getAttribute("data-key"),anchor);
  await shot("compare");
  await tap("#read canvas");await wait(500);
  assert.equal(await expanded(),true);
  await shot("expanded");
  await tap("#read canvas");await wait(500);
  assert.equal(await expanded(),false);
  await drag(first,pile(0),"inside");
  assert.equal(await hand(),37);
  await tap("#trail button");
  await drag(pile(1),pile(0),"inside");
  assert.equal(await hand(),37);
  assert.equal(await p.evaluate(()=>hand.entries[0].entries[0].entries.length),18);
  await spread(pile(0));await shot("nested");
  await tap(first);await shot("inner");
  assert.equal(await p.locator(".spreadRow:not(.folding) .tile").count(),18);
  await drag(first,"#dock","place");
  assert.equal(await p.evaluate(()=>hand.entries[0].entries[0].entries.length),17);
  assert.equal(await hand(),37);
  assert.equal(await p.evaluate(()=>JSON.stringify(game.state)),seed);
  await shot("end");
  await p.reload();await p.waitForSelector("#dock .tile");
  assert.equal(await hand(),37);
  assert.deepEqual(errors,[]);
  await p.evaluate(()=>{hand={entries:[]};handTree=null;showDock()});
  await wait(430);
  const fox='#grid .tile:has-text("火狐")';

  const item='#grid .tile:has-text("火盆")';
  const key=async sel=>p.locator(sel).first().getAttribute('data-key');
  const owner=async k=>p.evaluate(k=>catalog[k].owner,k);
  const uid=async sel=>p.evaluate(k=>catalog[k].uid,await key(sel));
  const foxId=await uid(fox),itemId=await uid(item);
  await spread(ice);
  const rune=await key(first);
  await drag(first,"#dock","place");
  await drag(pile(0),fox,"socket");
  assert.deepEqual(await owner(rune),[foxId,3]);

  await drag(fox,item,"socket",true);
  assert.deepEqual(await owner(rune),[itemId,3]);
  await spread(fire);
  const other=await key(first);
  await drag(first,fox,"socket");
  assert.deepEqual(await owner(other),[foxId,3]);
  await drag(item,fox,"socket",true);
  assert.deepEqual(await owner(other),[itemId,3]);
  assert.deepEqual(await owner(rune),[foxId,3]);
  await drag(fox,"#dock","release",true);
  assert.equal(await owner(rune),null);
  await drag(pile(0),'#grid .tile:has-text("骷髅兵")',"blocked");
  assert.equal(await owner(rune),null);
  await spread(fox);await wait(380);await tap(first);
  await drag(pile(0),"#read canvas","socket");
  assert.deepEqual(await owner(rune),[foxId,3]);
  assert.deepEqual(errors,[]);
  await p.close();
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [true,false])await test(b,phone)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
