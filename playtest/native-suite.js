// 正式入口（dist/index.html）的浏览器回归。先打包，再把各场景分成几组同时跑，自动检查跑的就是这条。
//   node playtest/native-suite.js                 全部
//   node playtest/native-suite.js table audit     只跑点名的（table、touch、release、refresh、audit、stage）
//   SCENES=hand,pile node playtest/native-suite.js table   只跑牌桌的几个场景
// JOBS 是同时开几个浏览器，默认核数减一，最多 4。OUT 放截图和状态，不填写进系统临时目录。
const os=require("node:os"),path=require("node:path"),fs=require("node:fs");
const {spawn}=require("node:child_process");
const root=path.resolve(__dirname,"..");
const SCENES=["hand","pile","field","store","court","pair","bounty","loot","runes","exchange","repeat","roster","prison","actions","workshop",
  "refine","search","guests","longhand","restack","handpile","pilecarry","organize","edgepan","insert","pairTap","runeInterrupt"];
const out=process.env.OUT||fs.mkdtempSync(path.join(os.tmpdir(),"native-suite-"));
const jobs=Math.max(1,Number(process.env.JOBS)||Math.min(4,os.cpus().length-1));
const pick=process.argv.slice(2),known=["table","touch","release","refresh","audit","stage"];
for(const name of pick)if(!known.includes(name)){console.error("没有这一项："+name);process.exit(1)}
if(!fs.existsSync(path.join(root,"dist/index.html"))){console.error("先打包：python3 web/build.py");process.exit(1)}
const want=name=>!pick.length||pick.includes(name);
const list=[];
if(want("table")){
  // 每组开一页，开页要十几秒：组数不宜多，场景轮流分给各组。
  const scenes=process.env.SCENES?process.env.SCENES.split(","):SCENES,n=Math.min(Math.max(2,jobs),scenes.length);
  for(let i=0;i<n;i++)list.push(["native-table",{SCENES:scenes.filter((_,j)=>j%n===i).join(","),OUT:path.join(out,"table-"+i)}]);
}
for(const name of ["touch","release","refresh","audit","stage"])if(want(name))list.push(["native-"+name,{OUT:path.join(out,name)}]);
const bad=[];
function one([name,env]){
  return new Promise(done=>{
    const t=Date.now(),label=name+(env.SCENES?" "+env.SCENES:"");
    fs.mkdirSync(env.OUT,{recursive:true});
    const c=spawn("node",[path.join(__dirname,name+".js")],{cwd:root,env:{...process.env,...env},stdio:["ignore","pipe","pipe"]});
    let log="";
    for(const s of [c.stdout,c.stderr])s.on("data",d=>log+=d);
    const timer=setTimeout(()=>{log+="\n超过 10 分钟，已停掉";c.kill("SIGKILL")},600000);
    c.on("close",code=>{
      clearTimeout(timer);
      fs.writeFileSync(path.join(env.OUT,"log.txt"),log);
      console.log(`${code===0?"过":"不过"}  ${label}（${Math.round((Date.now()-t)/1000)} 秒）`);
      if(code!==0){bad.push(label);console.log(log.slice(-4000))}
      done();
    });
  });
}
(async()=>{
  const queue=list.slice();
  await Promise.all(Array.from({length:jobs},async()=>{while(queue.length)await one(queue.shift())}));
  if(bad.length){console.log(`正式入口回归：${bad.length} 项不过：${bad.join("；")}。记录在 ${out}`);process.exitCode=1}
  else console.log(`正式入口回归通过：${list.length} 组。记录在 ${out}`);
})();
