const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const record=require("./record-frame");

test("复录独立帧不写穿归档硬链接，也不覆盖差分帧",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tower-record-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const base=process.env.FRAME_BASE;
  delete process.env.FRAME_BASE;
  t.after(()=>{if(base!==undefined)process.env.FRAME_BASE=base});
  const file=path.join(dir,"0000.png"),archive=path.join(dir,"archive.png");
  fs.writeFileSync(archive,"old");
  fs.linkSync(archive,file);
  const data=Buffer.from("new").toString("base64");
  record(dir,dir,0,data);
  assert.equal(fs.readFileSync(file,"utf8"),"new");
  assert.equal(fs.readFileSync(archive,"utf8"),"old");
  fs.writeFileSync(path.join(dir,"0001.png.delta"),"archived");
  assert.throws(()=>record(dir,dir,1,data),/已有差分录制/);
  assert(!fs.existsSync(path.join(dir,"0001.png")));
});

test("两轮无损差分只有基图一致且压缩内容一致时才共用文件",t=>{
  let PNG;
  try{({PNG}=require("pngjs"))}catch{return t.skip("可选的无损差分依赖未安装")}
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tower-twins-"));
  const prior={...process.env};
  t.after(()=>{
    for(const k of ["FRAME_BASE","FRAME_TWIN"]){
      if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];
    }
    fs.rmSync(dir,{recursive:true,force:true});
  });
  const [base,first,second]=["base","first","second"].map(k=>fs.mkdirSync(path.join(dir,k),{recursive:true}));
  const bytes=x=>PNG.sync.write({width:1,height:1,data:Buffer.from([x,0,0,255])});
  process.env.FRAME_BASE=base;
  delete process.env.FRAME_TWIN;
  for(let i=0;i<2;i++){
    fs.writeFileSync(path.join(base,"000"+i+".png"),bytes(1));
    record(first,first,i,bytes(2).toString("base64"));
  }
  process.env.FRAME_TWIN=first;
  for(let i=0;i<2;i++)record(second,second,i,bytes(2+i).toString("base64"));
  const ino=(root,i)=>fs.statSync(path.join(root,"000"+i+".png.delta")).ino;
  assert.equal(ino(first,0),ino(second,0));
  assert.notEqual(ino(first,1),ino(second,1));
  assert.throws(()=>record(second,second,0,bytes(7).toString("base64")),/新/);
});
