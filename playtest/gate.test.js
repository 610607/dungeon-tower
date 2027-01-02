const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { check, refs } = require("./gate.js");
const issue = (body = "", o = {}) => ({ number: 1, body, state: "open", isPull: false, labels: [], ...o });
const REC = "- 全局：a\n- 项目：b\n- 同类：c\n- 做法：d\n- 没做好：e\n";
const pr = (lv, test = "跑了检查") => `Refs #1\n\n- 级别：${lv}\n- **全局**：单独问题\n- 实测：${test}\n`;

test("小级不用开工记录", () => assert.deepEqual(check(pr("小"), [issue()]), []));
test("中级要有开工记录", () => {
  assert.equal(check(pr("中"), [issue("- 全局：a\n- 同类：\n")]).length, 1);
  assert.deepEqual(check(pr("中"), [issue(REC)]), []);
});
test("大级要有试玩结论", () => {
  assert.equal(check(pr("大"), [issue(REC)]).length, 1);
  assert.deepEqual(check(pr("大", "新玩家试玩过线"), [issue(REC)]), []);
});
test("空模板过不了", () => {
  const t = fs.readFileSync(path.join(__dirname, "../.github/pull_request_template.md"), "utf8");
  assert.deepEqual(refs(t), []);
  assert.equal(check(t, []).length, 4);
});
test("关了的、等设计者定的 issue 拦住", () => {
  assert.equal(check(pr("小"), [issue("", { state: "closed" })]).length, 1);
  assert.equal(check(pr("小"), [issue("", { labels: ["等设计者定"] })]).length, 1);
});
