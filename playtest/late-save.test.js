// 调试用后期存档（web/preview/late.save）读得回来：存档版本变了这里会失败，按提示重出
// node --test playtest/late-save.test.js
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/tower.json"), "utf8"));
const { createGame } = require("./core.js");

test("后期存档读得回来", () => {
  const raw = fs.readFileSync(path.join(__dirname, "../web/preview/late.save"), "utf8");
  const g = createGame(DATA, null, { seed: 1 });
  assert.ok(g.loadSave(raw, 0), "读不回 web/preview/late.save：存档版本变了就跑 node playtest/late-save.js 重出");
  assert.ok(g.state.time > 3600 * 20);
});
