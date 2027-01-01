// 默认保留独立 PNG。低空间复录可对同编号的原始 PNG 保存无损 RGBA 差分。
// 先取得完整截图再编码。每帧保存当前截图的像素摘要，读回不符即失败。
const fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib");
const {createHash}=require("node:crypto");
// 归档可为相同 PNG 使用硬链接。复录只替换当前目录项，不能写穿其他轮次。
function writePng(file,png){
  if(fs.existsSync(file+".delta"))throw Error("目录中已有差分录制 "+file);
  const temp=file+"."+process.pid+".tmp";
  fs.writeFileSync(temp,png,{flag:"wx"});
  fs.renameSync(temp,file);
}
module.exports=function recordFrame(root,dir,index,data){
  const file=path.join(dir,String(index).padStart(4,"0")+".png");
  const png=Buffer.from(data,"base64");
  const base=process.env.FRAME_BASE;
  if(!base)return writePng(file,png);
  if(fs.existsSync(file)||fs.existsSync(file+".delta"))throw Error("请使用新的录制目录 "+file);
  const prior=path.join(base,path.relative(root,file));
  if(!fs.existsSync(prior))return writePng(file,png);
  const {PNG}=require("pngjs");
  const frame=PNG.sync.read(png),before=PNG.sync.read(fs.readFileSync(prior));
  if(before.width!==frame.width||before.height!==frame.height)return writePng(file,png);
  const meta={base:path.relative(dir,prior),width:frame.width,height:frame.height,
    sha256:createHash("sha256").update(frame.data).digest("hex")};
  const bytes=frame.data;
  for(let j=0;j<bytes.length;j++)bytes[j]^=before.data[j];
  const payload=zlib.deflateSync(bytes,{level:2});
  const delta=Buffer.concat([Buffer.from(JSON.stringify(meta)+"\n"),payload]);
  // Capture and encode first. Share storage only for byte-identical immutable
  // deltas whose relative base resolves to the same file from both folders.
  if(process.env.FRAME_TWIN){
    const twin=path.join(process.env.FRAME_TWIN,path.relative(root,file)+".delta");
    if(path.resolve(path.dirname(twin),meta.base)===path.resolve(prior)
      &&fs.existsSync(twin)&&fs.readFileSync(twin).equals(delta)){
      try{return fs.linkSync(twin,file+".delta")}
      catch(e){if(!["EXDEV","EPERM","EMLINK","ENOTSUP"].includes(e.code))throw e}
    }
  }
  fs.writeFileSync(file+".delta",delta,{flag:"wx"});
};
