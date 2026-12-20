// 中期存档，真实鼠标和触控事件。校验卡牌身份及容器里的实际内容。
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { open } = require("./ui-page.js");

async function exercise(browser,viewport) {
  const {p,ctx,errs,tab}=await open(browser,viewport,{dev:false});
  try {
    p.setDefaultTimeout(6500);
    const phone=viewport==="phone", cdp=await ctx.newCDPSession(p);
    const touch=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
    const wait=()=>p.waitForTimeout(500);
    const click=async el=>{if(phone) await el.tap();else await el.click();await wait();};
    async function center(el) {
      if(el.cx!=null) return [el.cx,el.cy];
      const b=await el.boundingBox();
      return [b.x+b.width/2,b.y+b.height/2];
    }
    async function move(source,target,checkFace=false) {
      let face;
      const [x,y]=await center(source), [tx,ty]=await center(target);
      if(phone) {await touch("touchStart",x,y);await p.waitForTimeout(380);}
      else {
        await p.mouse.move(x,y);
        if(checkFace) {
          await p.waitForTimeout(300);
          face=await p.locator("canvas.sheet-face").elementHandle();
        }
        await p.mouse.down();
        if(face) {
          await p.waitForTimeout(240);
          assert(await face.evaluate(el=>el.isConnected),"按下不能销毁悬停的牌面");
        }
      }
      for(let i=1;i<=8;i++) {
        const u=i/8;
        if(phone) await touch("touchMove",x+(tx-x)*u,y+(ty+40-y)*u);
        else await p.mouse.move(x+(tx-x)*u,y+(ty-y)*u);
      }
      await p.waitForTimeout(120);
      assert.equal(await p.locator(".held-card").count(),1);
      if(face) assert(await face.evaluate(el=>el===document.querySelector(".held-card")),"开始拖动要沿用按下的牌面");
      if(phone) await touch("touchEnd"); else await p.mouse.up();
      await wait();
      assert.equal(await p.locator(".held-card").count(),0);
    }
    await tab("here");
    await wait();
    const slot=await p.evaluate(()=>__hits().find(h=>h.kind==="mob" && h.fi===0 && h.si===0));
    const occupant=()=>p.evaluate(()=>__T.state.floors[0].mobs[0]);
    const candidate=p.locator("#dk-grid .cell.c-mob:not(.sel)").nth(1);
    const uid=+await candidate.getAttribute("data-uid");
    assert(await candidate.evaluate(el=>{
      const c=el.querySelector("card-face").shadowRoot.querySelector("canvas");
      const g=c.getContext("2d");
      return g.getImageData(0,0,1,1).data[3]===0 && g.getImageData(c.width/2,c.height/2,1,1).data[3]>0;
    }),"像素切角外透明，牌身有内容");
    await move(candidate,slot,true);
    assert.equal(await occupant(),uid);
    await click(p.locator('[data-dk="item"]').first());
    await move(slot,p.locator("#dk-grid"));
    assert(!await occupant(),"仓库筛选不影响撤下");
    await click(p.locator('[data-dk="mob"]').first());
    const card=p.locator(`#dk-grid [data-uid="${uid}"]`);
    if(!await card.evaluate(el=>el.classList.contains("sel"))) await click(card);
    if(phone) await click(p.locator(".bar-acts [data-do=detail]"));
    const socket=k=>p.locator(`[data-aff][data-socket="${uid}:${k}"]`).first();
    await click(socket(0));
    const gem=p.locator(".wk-pick .cell").first();
    const id=+await gem.getAttribute("data-uid");
    const inBag=()=>p.evaluate(id=>__T.state.glyphs.some(g=>g.uid===id),id);
    const rune=pos=>p.evaluate(({uid,pos})=>__T.state.mobs.find(m=>m.uid===uid).lines[0][pos].rune?.uid,{uid,pos});
    await move(gem,slot);
    assert(await inBag() && !await occupant(),"战场不能接收符文");
    await move(gem,socket(0));
    assert.equal(await rune("do"),id);
    assert(!await inBag());
    const other=+await gem.getAttribute("data-uid");
    await move(gem,socket(1));
    assert.equal(await rune("cond"),other);
    await move(socket(0),socket(1));
    assert(await p.evaluate(u=>__T.state.glyphs.some(g=>g.uid===u),other),"被替换的符文应退回仓库");
    assert.equal(await rune("cond"),id);
    assert(!await rune("do"));
    await move(socket(1),p.locator(".wk-pick"));
    assert(await inBag() && !await rune("cond"));
    // 点到实体牌和落在牌库空白处有不同含义。反向拖放也应交换真实位置。
    await tab("bag");
    await click(p.locator('[data-bk="mob"]').first());
    const stock=p.locator('#wk-grid .cell[data-k="mob"]');
    const first=stock.first();
    const a=+await first.getAttribute("data-uid");
    await move(first,slot);
    assert.equal(await occupant(),a);
    const mate=p.locator(`#wk-grid .cell[data-k="mob"]:not([data-uid="${a}"])`).first();
    const b=+await mate.getAttribute("data-uid");
    const where=u=>p.evaluate(uid=>__T.placeOf("mob",uid)||null,u);
    const prior=await where(b);
    await move(slot,mate);
    assert.equal(await occupant(),b);
    assert.deepEqual(await where(a),prior);
    await move(slot,p.locator(`#wk-grid .cell[data-uid="${b}"]`));
    assert.equal(await occupant(),b,"落在自己的投影上不撤下");
    assert.equal(await p.locator(".card-arriving,.swap-target,.held-card").count(),0);
    // 完成拖放后仍可选择下一张、带着选择回到布置页、再回仓库。
    await click(p.locator(`#wk-grid .cell[data-uid="${a}"]`));
    assert.equal(await p.locator("#wk-grid .sel").getAttribute("data-uid"),String(a));
    await tab("here");
    assert.equal(await p.locator("#page-body").getAttribute("data-page"),"here");
    await tab("bag");
    assert.equal(await p.locator("#page-body").getAttribute("data-page"),"bag");
    assert.equal(await p.locator(".c-sk.txt").count(),0);
    assert.deepEqual(errs,[]);
    console.log(viewport,"上阵、跨筛选撤下、拒收、镶嵌、移槽、退回通过");
  } finally {await ctx.close();}
}
(async()=>{
  const browser=await chromium.launch();
  try {for(const vp of ["desktop","phone"]) await exercise(browser,vp);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
