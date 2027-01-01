// 多文件版用真实服务器，正式单文件也可在隔离路由中启动。
module.exports = async function openTable(page, tick) {
  const split=process.env.TABLE_URL?.endsWith("/godot/");
  if(!split){
    const path=process.env.TABLE_HTML||"dist/embedded.html";
    await page.route("http://localhost/**",r=>r.fulfill({path,contentType:"text/html"}));
  }
  await page.goto(split?process.env.TABLE_URL:"http://localhost/");
  if(!await page.evaluate(()=>!!window.TowerStage))return;
  if(tick){
    // 冻结的浏览器时钟也要推进引擎启动帧。就绪后由场景测试接管。
    for(let i=0;i<250;i++){
      if(await page.evaluate(()=>!!document.querySelector("#card-table")))return;
      await tick(1);await page.waitForTimeout(20);
    }
    throw Error("Godot 启动超时");
  }
  await page.waitForSelector("#card-table");
};
