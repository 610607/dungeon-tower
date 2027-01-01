// Exercise the generated offline comparison without reaching any external host.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const {test} = require("node:test");

test("逐帧复核按动作定位，切场景后重置时间轴", {skip: !process.env.REVIEW}, async () => {
  const {chromium} = require("playwright");
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e=>errors.push(e.message));
    await page.route("**/*", r=>r.abort());
    await page.setContent(fs.readFileSync(process.env.REVIEW,"utf8"));
    const ready = ()=>page.waitForFunction(()=>document.querySelector("video").readyState>=2);
    await ready();
    const scenes = await page.locator("#scene option").count();
    assert(scenes>0);
    for (let i=0;i<scenes;i++) {
      if(i)await page.selectOption("#scene", String(i));
      await ready();
      assert.equal(await page.inputValue('input[type=range]'),"0");
      assert(await page.isDisabled("#prev"));
      if(await page.isVisible("#trace")){
        await page.click("#trace");
        const dual=await page.evaluate(()=>Object.values(movies[scene.value].original||{}).some(points=>points[0]));
        assert.equal(await page.locator("#traces circle").count(),dual?4:2);
        if(dual){
          const xs=await page.locator("#traces circle").evaluateAll(nodes=>nodes.map(n=>Number(n.getAttribute("cx"))));
          assert.equal(xs.filter(x=>x<390).length,2);
          assert.match(await page.locator("#coords").textContent(),/中心距离.*px/);
        }
        const first=await page.locator("#coords").textContent();
        assert.match(first,/Godot/);
        for(let j=0;j<24;j++)await page.keyboard.press("ArrowRight");
        assert.equal(await page.inputValue("input"),"24");
        assert.notEqual(await page.locator("#coords").textContent(),first);
        const returning=await page.evaluate(()=>Object.values(movies[scene.value].original||{}).every(path=>path[140]) &&
          Object.keys(movies[scene.value].original||{}).length===2);
        if(returning){
          await page.evaluate(()=>{seek.value=140;seek.dispatchEvent(new Event("input"))});
          assert.equal(await page.locator("#traces circle").count(),4);
          assert.match(await page.locator("#coords").textContent(),/中心距离.*px/);
        }
        await page.click("#trace");
        assert.equal(await page.locator("#traces circle").count(),0);
        assert.equal(await page.inputValue("input"),returning?"140":"24");
      }
      const actions = page.locator("#action option");
      const n = await actions.count();
      assert(n>0);
      const start = await actions.nth(n-1).getAttribute("value");
      await page.selectOption("#action",start);
      assert.equal(await page.inputValue('input[type=range]'),start);
      await page.click("#worst");
      const selected = await page.evaluate(()=>{
        const movie=movies[scene.value],rows=movie.rows.slice(+action.value);
        return {peak:Math.max(...rows.map(row=>+row[4])),selected:+movie.rows[+seek.value][4]};
      });
      assert.equal(selected.selected,selected.peak);
      if(await page.isEnabled("#band")){
        const frame=await page.inputValue("input");
        await page.selectOption("#band","10");
        assert.equal(await page.inputValue("input"),frame);
        await page.click("#worst");
        const field=await page.evaluate(()=>{
          const rows=movies[scene.value].rows;
          return {peak:Math.max(...rows.slice(+action.value).map(row=>+row[10])),
            actual:+rows[+seek.value][10],
            match:rows.every(row=>row.slice(9).reduce((sum,n)=>sum+Number(n),0)===+row[4])};
        });
        assert(field.match);
        assert.equal(field.actual,field.peak);
        assert.match(await page.locator("output").textContent(),/战场差异/);
        await page.selectOption("#band","4");
      }
      await page.click("#chart",{position:{x:1,y:1}});
      assert(+await page.inputValue("input")<2);
      await page.keyboard.press("ArrowRight");
      assert(+await page.inputValue("input")>=1);
    }
    await page.click("#play");
    await page.waitForFunction(()=>document.querySelector("video").currentTime>.1);
    await page.click("#play");
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
