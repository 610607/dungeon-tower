// 构建后核对选择器、声明顺序、媒体条件和关键帧。无需保存第二份源码。
const fs=require("node:fs"),assert=require("node:assert/strict");
function sheets(file){
  const text=fs.readFileSync(file,"utf8");
  const read=(source,name)=>JSON.parse(source.split(name)[1].split("\n")[0].slice(0,-1));
  const html=read(text,"const tableSource = ");
  const desk=html.split("<style>")[1].split("</style>")[0];
  const tokens=new Map([...desk.matchAll(/--motion-([\w-]+):([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
  const court=read(html,"const courtStyles=");
  const helpers={handMeasure:"position:absolute;visibility:hidden;width:var(--hand-card)",
                 healLayer:"position:fixed;inset:0;pointer-events:none;z-index:12"};
  for(const [name,style] of Object.entries(helpers)){
    assert(desk.includes("."+name+"{"+style+"}")||html.includes('.style.cssText="'+style+'"'),name);
  }
  function normalize(source){
    const frames=[];
    const rules=source.replace(/\/\*[\s\S]*?\*\//g,"")
      .replace(/@keyframes\s+\w+\s*\{(?:[^{}]|\{[^{}]*\})*\}/g,rule=>{frames.push(rule);return ""})
      .replace(/:root\s*\{(?:\s*--motion-[\w-]+:[^;]+;)+\s*\}/g,"")
      .replace(/var\(--motion-([\w-]+)\)/g,(_,name)=>{assert(tokens.has(name),name);return tokens.get(name)})
      .replace(/\.(?:handMeasure|healLayer)\{[^{}]*\}/g,"")
      .replace(/\s*([{};])\s*/g,"$1");
    return {rules,frames:frames.sort()};
  }
  const result={desk:normalize(desk)};
  for(const [group,sheet] of Object.entries(court)){
    if(["shared","host"].includes(group))continue;
    const ledger=["roster","spec","stage"].includes(group)?court.ledger:"";
    result[group]=normalize(court.shared+ledger+sheet+court.host);
  }
  return result;
}
const [before,after="dist/embedded.html"]=process.argv.slice(2);
if(!before)throw Error("请传入迁移前的正式版单文件");
assert.notEqual(fs.realpathSync(before),fs.realpathSync(after));
const a=sheets(before),b=sheets(after);
assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
for(const k in a){
  // 城务各页只比较该页实际引用的关键帧，公共样式可包含其他内页的定义。
  const used=(s)=>s.frames.filter(frame=>s.rules.includes("animation:"+frame.split(/\s+/)[1].split("{")[0]+" "));
  assert.deepEqual(used(a[k]),used(b[k]),k);
  const x=a[k].rules,y=b[k].rules;
  if(x===y)continue;
  let i=0;while(x[i]===y[i])i++;
  throw Error(k+" 样式有差异 "+i+" "+x.slice(i-42,i+76)+" / "+y.slice(i-42,i+76));
}
console.log("布局与动效规则一致",Object.keys(a).join("、"));
