const graph=require("../web/card-lab/interaction-graph");
const fs=require("node:fs"),path=require("node:path");
const file=path.join(__dirname,"../docs/design/53-interaction.generated.md");
function diagrams(){
  const lines=["# 牌桌运行图","","由 `node playtest/interaction-diagrams.js` 从 [运行规则](../../web/card-lab/interaction-graph.js) 生成。修改规则后重新生成，测试会检查差异。","","## 返回顺序","","弹窗与菜单先处理返回。随后从左至右查找首个活动层，每次只退出一层。","","```mermaid","flowchart LR","  "+graph.back.join(" --> "),"```",""];
  for(const [title,rules] of [["点按",graph.tap],["落位",graph.drop]]){
    lines.push("## "+title,"","按顺序取首个命中条件。","","```mermaid","flowchart TD");
    rules.forEach(([fact,result],i)=>{
      lines.push(`  q${i}{${fact}} -->|命中| a_${result}[${result}]`);
      if(i+1<rules.length)lines.push(`  q${i} -->|继续| q${i+1}`);
    });
    lines.push("```","");
  }
  lines.push("需复核的选牌落点包括 "+graph.reviewTargets.join("、")+"。","");
  lines.push("## 来源与容器优先级","","| 来源 | 检查顺序 |","|---|---|");
  for(const [source,route] of Object.entries(graph.routes))lines.push(`| ${source} | ${route.join(" → ")} |`);
  lines.push("","| 容器 | 可接收动作 | 扩展来源 |","|---|---|---|");
  for(const [id,actions] of Object.entries(graph.accepts))lines.push(`| ${id} | ${actions.join("、")} | ${graph.extensions[id]?.join("、")||"基础路由"} |`);
  lines.push("","进入复核的动作包括 "+graph.deferred.join("、")+"。","","## 手势与接收决策","","同一行条件全部满足才命中，按顺序取第一项。感叹号表示取反，星号表示默认结果。","");
  for(const [id,rules] of Object.entries(graph.tables)){
    lines.push("### "+id,"","| 条件 | 动作 |","|---|---|");
    for(const [condition,result] of rules)lines.push("| \`"+condition+"\` | "+result+" |");
    lines.push("");
  }
  lines.push("## 卡牌能力与手势参数","","| 类型 | 能力 |","|---|---|");
  for(const [kind,caps] of Object.entries(graph.capabilities))lines.push("| "+kind+" | "+caps.join("、")+" |");
  lines.push("","| 手势参数 | 值 |","|---|---|");
  for(const [key,value] of Object.entries(graph.timing))lines.push("| "+key+" | "+value+" |");
  lines.push("");
  lines.push("## 同步转移","","同一行所有事件一起提交，任意一步非法则全部撤销。","");
  for(const [name,ops] of Object.entries(graph.transactions))lines.push("- "+name+"　"+ops.map(pair=>pair.join(".")).join(" → "));
  lines.push("");
  lines.push("## 状态和画面","","每个状态看得到什么。转换是原子的：状态变了，画面在同一帧里跟着变。`views.js` 在每次转换后的下一帧核对，对不上就报错。感叹号表示没有。","","| 状态机 | 状态 | 画面 |","|---|---|---|");
  for(const [name,rows] of Object.entries(graph.views))for(const [state,facts] of Object.entries(rows))lines.push("| "+name+" | "+state+" | "+facts+" |");
  lines.push("","过场状态只在一次提交里经过，不会停到下一帧："+Object.entries(graph.fleeting).map(([name,states])=>name+"（"+states.join("、")+"）").join("、")+"。","");
  for(const [name,edges] of Object.entries(graph.machines)){
    lines.push("## "+name,"","```mermaid","stateDiagram-v2","  [*] --> s_"+Object.keys(edges)[0]);
    for(const [source,events] of Object.entries(edges))
      for(const [event,target] of Object.entries(events))lines.push(`  s_${source} --> s_${target}: ${event}`);
    lines.push("```","");
  }
  return lines.join("\n");
}
if(require.main===module)fs.writeFileSync(file,diagrams());
module.exports={file,diagrams};
