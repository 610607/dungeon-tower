const test=require("node:test");
const assert=require("node:assert/strict");
const {advance}=require("./record-page");

test("停表复录的每一次推进等待宿主与牌桌完成，尾数不补整帧",async()=>{
  let pending=false;
  const steps=[];
  const page={clock:{async runFor(ms){
    assert.equal(pending,false);
    pending=true;
    await Promise.resolve();
    steps.push(ms);
    pending=false;
  }}};
  await advance(page,0);
  await advance(page,35);
  await advance(page,16);
  assert.deepEqual(steps,[16,16,3,16]);
  for(const bad of [NaN,Infinity,-1])await assert.rejects(advance(page,bad),RangeError);
});

test("互换预热和正式画面均等待合成，保留完整截图",async()=>{
  const calls=[];
  const image=await require("./record-page").capture({async send(method,options){
    assert.equal(method,"Page.captureScreenshot");
    calls.push(options);
    return {data:options.clip?"clip":"full"};
  }});
  assert.equal(image,"full");
  assert.deepEqual(calls,[{clip:{x:0,y:0,width:1,height:1,scale:1}},{format:"png",optimizeForSpeed:true}]);
});
