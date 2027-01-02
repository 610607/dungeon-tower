#!/usr/bin/env node
// 合并请求关卡：说明里关联了 issue，写了级别、全局、实测；中级、大级在 issue 里有开工记录。
// 自动检查里跑（.github/workflows/gate.yml）：PR 是号码，REPO 是仓库，用 gh 读。只看有没有写，写得对不对由人抽查。
const { execFileSync } = require("child_process");

const strip = s => String(s || "").replace(/\r/g, "").replace(/<!--[\s\S]*?-->/g, "");
// 取“- 名字：内容”这一行，名字可以加粗
function field(text, name) {
  const m = new RegExp(`^[ \\t]*(?:[-*][ \\t]+)?(?:\\*\\*)?${name}(?:\\*\\*)?[：:](?:\\*\\*)?[ \\t]*(.*)$`, "m").exec(strip(text));
  const v = m ? m[1].trim() : "";
  return /^(无|略|todo|待补|……|\.\.\.)?[。.]?$/i.test(v) ? "" : v;
}
const refs = body => [...new Set([...strip(body).matchAll(/\b(?:Refs|Closes|Fixes)\s+#(\d+)/gi)].map(m => +m[1]))];

// issues：[{ number, body, state, isPull, labels }]
function check(body, issues) {
  const bad = [];
  if (!issues.length) bad.push("没有关联 issue：写一行 `Refs #号`（玩家看得到的改动）或 `Closes #号`（纯内部的活）。");
  for (const i of issues) {
    if (i.isPull) bad.push(`#${i.number} 是合并请求，不是 issue。`);
    else if (i.state !== "open") bad.push(`#${i.number} 已经关了：重新打开，或另开一个。`);
    if (i.labels.includes("等设计者定")) bad.push(`#${i.number} 带“等设计者定”：设计者定之前不动代码。`);
  }
  const lv = (/^[小中大]/.exec(field(body, "级别")) || [""])[0];
  if (!lv) bad.push("缺“级别”：写小、中或大。");
  if (!field(body, "全局")) bad.push("缺“全局”：属于哪个更大的问题，根因在哪，为什么改这一层。");
  if (!field(body, "实测")) bad.push("缺“实测”：逐条对照“没做好”，小级写跑了什么检查。");
  if (lv === "中" || lv === "大") {
    const need = ["全局", "项目", "同类", "做法", "没做好"];
    const lack = issues.map(i => need.filter(n => !field(i.body, n))).sort((a, b) => a.length - b.length)[0] || need;
    if (lack.length) bad.push(`关联的 issue 里开工记录缺：${lack.join("、")}。`);
    if (lv === "大" && !/试玩/.test(field(body, "实测"))) bad.push("大级的“实测”要写新玩家试玩的结论。");
  }
  return bad;
}
module.exports = { check, field, refs };

if (require.main === module) {
  const { PR, REPO } = process.env;
  const api = p => JSON.parse(execFileSync("gh", ["api", `repos/${REPO}/${p}`], { encoding: "utf8" }));
  const body = api(`pulls/${+PR}`).body;
  const issues = refs(body).map(n => { const i = api(`issues/${n}`); return { number: n, body: i.body, state: i.state, isPull: !!i.pull_request, labels: i.labels.map(l => l.name) }; });
  const bad = check(body, issues);
  if (bad.length) { console.log("合并请求关卡没过（格式见 .claude/skills/kickoff/SKILL.md）：\n" + bad.map(x => "- " + x).join("\n")); process.exit(1); }
  console.log("关卡通过");
}
