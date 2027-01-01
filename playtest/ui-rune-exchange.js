// 正式入口，原始后期存档。用真实输入验证预览不写入、取消、提交和逆操作。
const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
async function exercise(browser,width,height){
  const touch=width<700
  const p=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,350))})
  await require("./open-table")(p)
  const f=await (await p.waitForSelector('#card-table')).contentFrame()
  await f.waitForSelector('#grid>*')
  assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync('web/preview/late.save','utf8')))
  const cd=await p.context().newCDPSession(p)
  const wait=(n=580)=>p.waitForTimeout(n)
  const point=async(s,x=.5,y=.35)=>{
    const r=await f.locator(s).first().boundingBox({timeout:4000})
    return [r.x+x*r.width,r.y+y*r.height]
  }
  const tap=async s=>{
    const a=typeof s==='string'?await point(s):s
    if(touch)await p.touchscreen.tap(...a);else await p.mouse.click(...a)
    await wait()
  }
  const slot=async i=>point('#read .fullCard',.135,await f.evaluate(i=>readout.firstChild.slotRows[i],i))
  const ids=()=>f.evaluate(()=>catalog[focusCards[0].key].pages.flat().map(s=>s.rune))
  const send=async(type,x,y)=>{
    if(touch)return cd.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:['Cancel','End'].includes(type)?[]:[{x,y}]})
    if(type==='Start'){await p.mouse.move(x,y);return p.mouse.down()}
    if(type==='Move')return p.mouse.move(x,y)
    if(type==='Cancel')await p.keyboard.press('Escape')
    return p.mouse.up()
  }
  const move=async(a,b,expected)=>{
    const start=await ids()
    await send('Start',...a)
    for(let i=1;i<=9;i++)await send('Move',...a.map((x,j)=>x+(b[j]-x)*i/9))
    await wait(380)
    assert.deepEqual(await ids(),start)
    if(expected)assert.equal(await f.evaluate(()=>drag?.exchange),expected)
  }
  const end=async(action='End')=>{await send(action);await wait(770)}
  const shot=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/rune-'+width+'-'+name+'.png'})}
  await wait(1300)
  await tap('#formation [data-kind=item][data-pos="1"]')
  assert((await f.locator('#read .fullCard').boundingBox()).width<=Math.min(312,width*.75)+1)
  await shot('face')
  await tap('#detailNav button:nth-child(2)')
  // 慢机上固定等待可能停在最后一个插值子步。严格等待原状态机到达端点。
  await f.waitForFunction(()=>readout.firstChild?.slotRows?.length===9&&readout.firstChild.flow===1,null,{timeout:4000})
  await shot('open')
  assert.equal(await f.evaluate(()=>readout.firstChild.flow),1)
  await tap('#detailNav button:nth-child(2)')
  await f.waitForFunction(()=>readout.firstChild?.flow===0,null,{timeout:4000})
  assert.equal(await f.evaluate(()=>readout.firstChild.flow),0)
  await shot('edit')
  const base=await ids()
  await tap(await slot(1))
  await move(await slot(2),await slot(4),'swap')
  await end('Cancel')
  assert.deepEqual(await ids(),base)
  assert.equal(await f.evaluate(()=>chosen?.index),1)
  await tap(await slot(1))
  await move(await slot(2),await slot(4),'swap')
  assert(await f.evaluate(()=>runeMotion.machine.state==='preview'&&!!document.querySelector('.runeAside')))
  await shot('preview');await end()
  assert.equal(await f.locator('.runeAside').count(),0)
  const swapped=base.slice()
  ;[swapped[2],swapped[4]]=[base[4],base[2]]
  assert.deepEqual(await ids(),swapped)
  assert(await f.evaluate(()=>runeMotion.machine.state==='idle'&&!runeMotion.flights.size))
  await tap('.undoRune')
  assert.deepEqual(await ids(),base)
  await tap(await slot(2))
  await tap('#choice button:first-of-type')
  assert.equal((await ids())[2],null)
  await tap('.undoRune')
  assert.deepEqual(await ids(),base)
  await move(await slot(2),[12,22])
  await end();assert.deepEqual(await ids(),base)
  await move(await slot(2),await point('#runeFan'),'remove')
  await end();assert.equal((await ids())[2],null)
  assert.equal(await f.evaluate(()=>runeFan.scrollLeft),0)
  await shot('out')
  await move(await slot(4),await slot(2),'move');await end()
  assert.equal((await ids())[2],base[4])
  await tap('.undoRune')
  const glyph=await f.evaluate(id=>fanDestination('glyph:'+id).dataset.key,base[2])
  assert.equal(glyph,'glyph:'+base[2])
  await move(await point('#runeFan [data-key="'+glyph+'"]'),await slot(2),'insert')
  await end();assert.equal((await ids())[2],Number(glyph.split(':')[1]))
  await move(await point('#runeFan>.tile:first-child').then(async a=>{
    if(a[0]>0)return a
    await f.evaluate(()=>runeFan.scrollLeft=0);await wait()
    return point('#runeFan>.tile:first-child')
  }),await slot(2),'replace')
  await end();assert.notEqual((await ids())[2],base[2])
  await tap(await point('#read .fullCard',.81,.045))
  assert(await f.evaluate(()=>!foldGroup.expanded&&runeFan.hidden&&!!spread.snapshot()))
  await tap('#detailNav button:first-child')
  assert(await f.evaluate(()=>readout.hidden&&runeFan.hidden&&!formation.hidden&&desk.trade.state==='idle'))
  assert.deepEqual(errors,[])
  console.log(width,'ok');await p.close()
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{for(const width of [390,1280])await exercise(browser,width,width===390?844:800)}
 finally{await browser.close()}
})()
