const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
async function run(browser,phone,late){
 const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:810},isMobile:phone,hasTouch:phone})
 const errors=[]
 p.on('pageerror',e=>{console.error(e.stack?.slice(0,300));errors.push(e.message)})
 p.setDefaultTimeout(15000)
 if(late){
  const g=require('./core.js').createGame(JSON.parse(fs.readFileSync('content/tower.json')),null,{seed:1})
  assert(g.loadSave(fs.readFileSync('web/preview/late.save','utf8'),0))
  g.edit(s=>{s.autoOff={auto_merge:true,auto_socket:true};s.autoScrapOn=false;for(const m of s.mobs.slice(0,35))m.rar=2})
  await p.addInitScript(s=>{if(!localStorage.getItem('dicheng-table-v1'))localStorage.setItem('dicheng-table-v1',s)},g.exportSave(Date.now()))
 }
 await p.route('http://localhost/**',r=>r.fulfill({path:process.env.TABLE_HTML||'dist/index.html',contentType:'text/html'}))
 await p.goto('http://localhost/')
 const f=await (await p.waitForSelector('#card-table')).contentFrame()
 await f.waitForSelector('#grid .tile, #grid .emptyShelf')
 const wait=(ms=340)=>p.waitForTimeout(ms)
 const tap=async s=>{await f.locator(s).first()[phone?'tap':'click']();await wait()}
 const rail=id=>tap('[data-rail='+id+']')
 const shot=async id=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/port-'+id+'.png'})}
 const info=()=>f.evaluate(()=>[tableRail.state,tableRail.count,hand.entries,formation.hidden,desk.trade.state])
 await wait(650)
 // 正式入口直接显示完整牌桌。仅装入工具栏也应当让测试失败。
 assert(await f.evaluate(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect()
   return host.rail && getComputedStyle(document.querySelector('.fieldAnchor')).backgroundImage.includes("data:image/png") &&
     box('.treasury').bottom<=box('#formation').top && box('#formation').bottom<=box('header').top &&
     box('header').bottom<=box('#shelf').top && box('#shelf').bottom<=box('#tableRail').top+1 &&
     document.querySelector('#storeTools').hidden
 }))
 const state=async(mode,count=0)=>assert.deepEqual((await info()).slice(0,2),[mode,count])
 const confirm=()=>tap('#review .active'),cancel=()=>tap('#review button:first-child')
 const apply=()=>tap('.railCommit')
 const boss='#grid .tile[data-key="boss:5"]'
 if(late){
   await rail('merge')
   await tap('.railActions nav button:nth-child(2)')
   await state('merge',3)
   assert.equal(await f.locator('.railRecipe button canvas').count(),3)
   await apply();await cancel();await state('merge',3)
   await apply();await confirm();await state('result')
   await shot('result')
   await apply();await state('idle')
   const key=(await info())[2][0]
   assert.match(key,/^mob:/)
   await rail('scrap')
   if(await f.evaluate(()=>desk.dock.state==='low'))await tap('#dock .tile')
   await tap('#dock .tile')
   await state('scrap',1)
   await apply();await cancel();await state('scrap',1)
   await apply();await confirm();await state('scrap')
   assert(await f.evaluate(k=>!catalog[k]&&!hand.entries.includes(k),key))
 }else{
   await rail('sort');await tap(boss);await state('sort',1)
   await tap('#battleToggle');await state('sort',1)
   await tap('#battleToggle');await state('sort',1)
   await apply();await state('sort')
   assert.equal(await f.locator(boss).count(),0)
   assert(await f.evaluate(()=>!game.state.floors[0].boss&&heldKeys().has('boss:5')))
   await tap('.railActions button:first-child')
   assert(await f.evaluate(()=>game.state.floors[0].boss===5&&!heldKeys().has('boss:5')))
   await tap(boss);await apply()
   await tap('#dock .tile');await state('sort',1);await apply()
   assert.deepEqual((await info())[2],[])
   await tap('.railActions button:first-child')
   assert.deepEqual((await info())[2],['boss:5'])
   await tap('#storeMenu')
   await tap('#layouts .view')
   await tap('#storeMenu')
   await tap('#dock .tile')
   await tap('#grid .tile[data-key^="mob:"]')
   await state('sort',2);await apply()
   const pile=(await info())[2]
   assert.equal(pile.length,1)
   assert.equal(pile[0].entries.length,2)
   await tap('#dock .tile');await apply()
   assert.deepEqual((await info())[2],pile[0].entries)
   await tap('#dock .tile');await rail('plans');await state('idle')
   await shot('plans')
   for(const id of ['floor:0','live']){
     const ref='#plans [data-tool="'+id+'"]'
     await tap(ref);await cancel()
     const n=await f.evaluate(()=>book.plans.length)
     await tap(ref);await confirm()
     assert(await f.evaluate(n=>book.plans.length>n&&!onPlans(),n))
     const plan=await f.evaluate(()=>book.plans.at(-1).id)
     await rail('plans')
     const card=f.locator('#plans [data-tool="'+plan+'"]')
     if(phone){
       await card.scrollIntoViewIfNeeded()
       const {x,y,width,height}=await card.boundingBox()
       const touch=await p.context().newCDPSession(p)
       await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]})
       await f.waitForSelector('.actLayer')
       await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
       await touch.detach()
     }else await card.click({button:'right'})
     await wait()
     const label=await f.evaluate(()=>workText.apply)
     await tap('.actLayer button:text("'+label+'")')
     await confirm()
     if(await f.evaluate(()=>!onPlans()))await rail('plans')
   }
   await rail('sort');await state('sort')
   await tap('#trail button:text("城务")');await state('idle')
   await rail('scrap');await tap('#battleToggle');await state('idle')
   assert(await f.evaluate(()=>!formation.hidden))
   const saved=await f.evaluate(()=>[book.plans,hand.entries])
   await p.reload()
   const frame=await (await p.waitForSelector('#card-table')).contentFrame()
   await frame.waitForSelector('#grid .tile, #grid .emptyShelf')
   assert.deepEqual(await frame.evaluate(()=>[book.plans,hand.entries]),saved)
 }
 assert.deepEqual(errors,[])
 await p.close()
}
;(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await run(b,true,false);await run(b,true,true);await run(b,false,false)}finally{await b.close()}})()
