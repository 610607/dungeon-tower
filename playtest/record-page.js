// 录制前先冻结空白页。宿主繁忙时 install 和 pauseAt 之间可能已过去一秒。
// 此时只重建空白页，不能跳到更晚的时间，也不能重试已经开始的操作。
module.exports=async function recordPage(browser,options){
  const time=new Date("2026-12-24T04:00:00Z");
  for(let i=0;;i++){
    const page=await browser.newPage(options);
    try{
      await page.clock.install({time});
      await page.clock.pauseAt(new Date(+time+1000));
      return page;
    }catch(error){
      await page.close();
      if(i>=2||!String(error).includes("Cannot fast-forward to the past"))throw error;
      console.warn("空白页时钟已越过录制起点，重新建立隔离页面");
    }
  }
};

// 父页面驱动 Godot，子页面驱动输入。长段 runFor 会让两个文档分别跑完一批回调，
// 使导入时的 travel 在旧时间戳下重复启动。每个子步等两个文档都到达这一拍。
module.exports.advance=async function advance(page,ms){
  if(!Number.isFinite(ms)||ms<0)throw RangeError("录制时钟已越过目标");
  while(ms>16){await page.clock.runFor(16);ms-=16}
  if(ms>0)await page.clock.runFor(ms);
};

// 在相同停表时间由原布阵入口重新挂载，避免资源到达时恰好在动画回调内部
// 重建战场，首拍进入 3ms 的下限。录制前还有 960ms 自然停稳时间。
module.exports.mountField=frame=>frame.evaluate(()=>{renderFormation();campaign.update([])});

// 每拍先要求合成器提交画面。互换预热与正式帧走相同的提交顺序。
module.exports.capture=async function capture(session){
  await session.send("Page.captureScreenshot",{clip:{x:0,y:0,width:1,height:1,scale:1}});
  const {data}=await session.send("Page.captureScreenshot",{format:"png",optimizeForSpeed:true});
  return data;
};
