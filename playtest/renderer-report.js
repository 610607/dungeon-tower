// 验收离线报告自身的定位、逐帧和掩码。直接读取自包含页面，不启动外部服务。
const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");

async function check(browser,dir){
  const page=await browser.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(String(error)));
  try{
    await page.setContent(fs.readFileSync(path.join(dir,"report.html"),"utf8"));
    await page.waitForFunction(()=>document.querySelector("video").readyState>=2);
    const bar=page.locator("#bar"),chap=page.locator("#chap");
    await page.keyboard.press("ArrowRight");
    assert.equal(await bar.inputValue(),"1");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await bar.inputValue(),"0");
    const index=Math.min(3,await chap.locator("option").count()-1);
    assert(index>0,"没有可切换的动作");
    const target=await chap.locator("option").nth(index).getAttribute("value");
    await chap.selectOption({index});
    assert.equal(await bar.inputValue(),target,"时间轴未对齐所选动作");
    assert.equal(await chap.inputValue(),target,"章节索引与录制列错位");
    await page.locator("#peak").click();
    assert((await page.locator("#extra").textContent()).includes("像素"));
    const next=page.locator("#diff"),mark=page.locator("#mark");
    const scope=page.locator("#scope");
    for(const metric of await scope.count()?["10","7"]:["10"]){
      if(await scope.count())await scope.selectOption(metric);
      if(await next.isDisabled())continue;
      await next.click();
      await mark.click();
      await page.waitForFunction(()=>{
        const mask=document.getElementById("mask");
        return !mask.hidden&&mask.naturalWidth===390&&mask.naturalHeight===844;
      });
      await mark.click();
      assert(await page.locator("#mask").isHidden());
    }
    assert.deepEqual(errors,[]);
    console.log(dir,"报告操作通过");
  }finally{await page.close()}
}
(async()=>{
  assert(process.argv.length>2,"请输入录制目录");
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const dir of process.argv.slice(2))await check(browser,dir)}
  finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
