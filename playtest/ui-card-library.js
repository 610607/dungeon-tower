// 用实际输入检验同名牌选择、手动收藏、刷新与删组，不直接写会话或库存。
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
async function run(browser,phone){
  const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},hasTouch:phone,isMobile:phone});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const wait=ms=>page.waitForTimeout(ms);
  const tap=async sel=>{await page.locator(sel).first()[phone?"tap":"click"]();await wait(475)};
  const c=await page.context().newCDPSession(page);
  async function move(type,x,y){
    if(phone)await c.send("Input.dispatchTouchEvent",{type:"touch"+type,touchPoints:type==="End"?[]:[{x,y}]});
    else if(type==="Start"){await page.mouse.move(x,y);await page.mouse.down()}
    else if(type==="End")await page.mouse.up();
    else await page.mouse.move(x,y);
  }
  const center=async selector=>{
    const r=await page.locator(selector).first().boundingBox();
    return [r.x+r.width/2,r.y+r.height*.42];
  };
  await page.goto(process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html?sample=1");
  await page.waitForSelector("#grid .tile");await wait(700);
  const count=()=>page.evaluate(()=>trail[0].node.keys.length);
  const total=await count();
  await tap('#grid .tile:has-text("火狐")');
  const row=".spreadRow:not(.folding) .tile";
  if(phone){
    const [x,y]=await center(row);
    await move("Start",x,y);
    for(let i=1;i<=9;i++)await move("Move",x-i*18,y);
    const id=await page.locator(".tile.tracking").getAttribute("data-key");
    assert.notEqual(id,await page.locator(row).first().getAttribute("data-key"));
    await move("End");await wait(600);
    assert.equal(await page.locator("#read canvas").getAttribute("data-key"),id);
    await tap("#trail button");
  }else await tap("#trail button");
  await page.fill("#search","火狐");await wait(600);
  assert.equal(await count(),9);
  await tap(".newShelf");await tap(".saveTypes button:nth-child(2)");
  await page.fill(".shelfName","九尾");
  await tap("#config .tools .active");
  await tap("#trail button:first-child");
  await tap("#types [data-type=mob]");
  await tap("#layouts .view");await wait(450);
  const wolf='#grid .tile[aria-label="雪狼"]';
  await page.locator(wolf).first().scrollIntoViewIfNeeded();await wait(450);
  const id=await page.locator(wolf).first().getAttribute("data-key");
  const [x,y]=await center(wolf),[u,v]=await center("#trail .manual");
  await move("Start",x,y);await wait(250);
  for(let i=1;i<=14;i++)await move("Move",x+(u-x)*i/14,y+(v-y)*i/14);
  await move("End");await wait(650);
  await tap("#trail .manual");
  assert.equal(await count(),10);
  await page.reload();await page.waitForSelector("#grid .tile");
  assert.equal(await page.evaluate(()=>trail[0].node.keys.at(-1)),id);
  await tap('#trail button:text-is("编辑")');await tap(".editCards button");
  await tap("#config .tools .active");assert.equal(await count(),9);
  await tap('#trail button:text-is("编辑")');await tap(".danger");
  assert.equal(await count(),total);assert.deepEqual(errors,[]);
  console.log(phone?"phone":"desktop","ok");await page.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [true,false])await run(browser,phone)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
