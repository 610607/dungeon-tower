# 项目约定

这份文件给所有在这个仓库里干活的代理看（`CLAUDE.md` 只是指到这里）。

主线是魔物培育（`monster/`，设计者 2027-01-01 定），现行总策划案是 #368。tower（多层地城挂机游戏）的代码也在这里，冻结：不删，不加新东西。
2026-12-13 从 `610607/idle-prototype` 的 `prototypes/dungeon-tower` 带历史搬出来。旧 issue 号（#6xx）指老仓库的 issue。

- 引擎（本地化层、引擎层、通用数据层、规则层）：`610607/engine`。
- 美术出图和流程：`610607/art-tools`；素材包、母图、参考图在 Google Drive `/game/art`。
- RPG 线（搁置）和地城卡包版：`610607/idle-prototype`。

## 怎么做一件活

设计者 2027-01-02 定。步骤和例子在 `kickoff` skill，开工时照做。

**先看全局。** 每次修改前先回答：它属于哪个更大的问题或系统？根因在哪一层？是的话，为什么只改这里，不改更大的那个？能从根上改就从根上改；根因超出这次的范围，写明并另开 issue，要改方向的先问设计者。

**再按大小分三级。** 拿不准时按大一级做。

| 级别 | 包括 | 开工前 | 谁定 | 交付前 |
|---|---|---|---|---|
| 小 | 明确的错误、错字、单个数值 | 看全局，查相关代码和决定 | 线程自己定 | 跑检查 |
| 中 | 改已有的玩法、内容、界面，方向已定 | 另查同类，写开工记录 | 线程自己定，写明理由 | 跑检查，按玩家的操作玩一遍 |
| 大 | 新系统、改核心规则、推翻已有决定 | 另出方案（`proposal` skill） | 设计者定了再写代码 | 跑检查，新玩家试玩（`playtest` skill） |

- **查资料**：先项目（`docs/decisions.md`、设计文档、项目记忆、issue、老仓库的旧设计、现成的代码和素材），再网络。没查到也写明查过哪里。
- **交付**：逐条对照开工记录里的“没做好”。没达到的写在回复开头，不算完成。机器人通关率不能代替试玩。
- **反馈**：同一个系统第二次出问题，或设计者说“没用”“不直观”这类感受，停止逐个修改，先统计整个系统，再给一份改法。
- **记录**：设计者定的和否掉的，都在同一个合并请求里写进 `docs/decisions.md`，一行一条，带日期和原因。

## 协作

- **活都在这个仓库的 issue 里。** 没有的先开一个，中级和大级把开工记录写进去。玩法和界面上的方向归设计者，拿不准的先问。
- **同时只留一条写代码的线程。** 方案线程只出文档。要改引擎的，去引擎仓库开 issue，合并、打版本以后再回这里升级。
- **在自己的分支上做，开合并请求**，不直接推 `main`。说明照 `.github/pull_request_template.md` 填，`gate` 检查会核对。一个合并请求只做一个 issue 的事，顺手看到的另开 issue。
- **检查全部跑完并通过才合**（项目说明里的合并授权）；结果明显偏离预期或涉及设计决定时先问设计者。
- **截图、画稿、草图、买来的素材不进仓库**，放项目文件夹。
- **换主线时同一天做完四件事**：改本文件的主线，旧主线的 issue 标“搁置”，更新项目记忆索引，换试玩页链接。
- 改 tower 的玩法先改策划案（`docs/design/README.md`）；改 tower 的布局先对照[界面和操作的规矩](docs/design/39-ui-patterns.md)和[牌桌与仓库](docs/design/30-table.md)。

## 目录

- `monster/`：魔物培育。规则只有 `logic.js`，整局流程只有 `run.js`，美术版和命令行共用，见 `monster/README.md`。美术版在 `monster/web/`，见它的 README。以下都是 tower 的。
- `content/tables/*.csv`：**数的源头**（设计者 2026-12-14：改表重编就能改平衡）。调数只改这里，`python3 content/tables.py push` 或打包时写回 `content/tower.json`；说明在 `content/tables/README.md`。
- `content/tower.json`：内容和结构（有哪些道具、哪些句子）。里面的数由数值表写出来，不直接改数；加了新东西、新句子以后跑 `python3 content/tables.py pull` 重出表。
- `locales/zh.json`：玩家看得到的文字。代码里不写死文字，文字里不写死数字。
- `core/`：规则（Rust，2026-12-13 从 engine.js 写回）。网页和 node 都跑它编出的 WebAssembly，`web/core.js` 是垫片（界面照旧 `G.xxx`；直接改局面要用 `G.edit`），见 `docs/writeback.md`。`web/ui/`、`web/template.html`：界面。`web/build.py`：打成一个 `dist/index.html`。
- `web/company48/`、`web/*.png`、`web/party48.js`、`web/party-layer.js`、`web/leaders.json`：美术成品包，按 `art.lock` 里的提交号从 `610607/art-tools` 取（`node playtest/art.js fetch <提交号>`），带清单 `web/company48/manifest.sha256`。这里不手改，见 `docs/art.md`。
- `web/preview/`：六人试玩页的名册和开局，`python3 web/build.py --company` 打成 `dist/company.html`。
- `playtest/`：机器人、十分钟回归、参考轨迹，美术的浏览器检查 `art-party.js`、`art-battle.js`。

## 文字

写玩家看得到的文字、方案页、报告、聊天回复，先看 `docs/writing.md`：按 RPG 惯例说，只写效果，短，不要 AI 腔。已定术语在 `docs/decisions.md`。文档和提交说明用中文。

## 检查

开合并请求前、追加提交前在仓库根目录跑一遍，和自动检查（`.github/workflows/check.yml`）是同一套：

```sh
node playtest/manifest.js   # 发布清单核对
node --check web/core.js
node playtest/zh-lint.js     # 文字的 AI 腔检查（禁/限/看上下文），判错的写进 playtest/zh-lint-waivers.json 带理由
python3 content/tables.py check               # 数值表和内容表一致（改了表先 push，改了内容表的结构先 pull）
python3 docs/design/tools/export.py --check   # 策划案的只读表和曲线表；数变了先 python3 docs/design/tools/export.py 重导
python3 web/build.py
node --test playtest/ten-minute.test.js
node playtest/bot.js 5 7
node --test playtest/golden.test.js   # 定型对照；有意改玩法时 GOLDEN_BLESS=1 重记
node --test playtest/late-save.test.js   # 调试用后期存档读得回来；存档版本变了跑 node playtest/late-save.js 重出
node --test playtest/arms.test.js   # 调数对照工具和旋钮表（docs/design/plan/knobs.csv）
node --test playtest/card-lab.test.js playtest/state-registry.test.js   # 牌桌的状态机、判定表、交易门
node playtest/engine-vendor.js   # web/vendor 里的状态机拷贝和引擎依赖的那份一致；引擎升级后 --write 重拷
# 改了界面（web/）再跑这几条，要 Playwright。正式入口是牌桌（dist/index.html）；旧页面打在 dist/classic.html（python3 web/build.py --classic），巡检两页都要：
node playtest/ui-audit.js    # 界面巡检，和 playtest/ui-audit.json 比；有意改了界面 --bless 重记，合并请求里写为什么变
node playtest/ui-perf.js     # 流畅度预算（CPU 降速 4 倍：帧率、主线程、换页毫秒）
node playtest/kit-check.js   # 部件库（web/kit）和老函数画出来一致，预览页 ?kit 打得开
node playtest/table-suite.js   # 牌桌在浏览器里点一遍（自己打包、起服务，约 7 分钟）；后面跟脚本名只跑那几个
(cd core && cargo fmt --check && cargo test --profile fast)
# 改了 monster/ 跑这三条
node monster/check.js 600
node --test monster/run.test.js   # 整局流程
(cd monster/web && npm ci && node tests/run.mjs)   # 美术版，要 Playwright，约 1 分钟
node --test playtest/gate.test.js   # 合并请求关卡
```

要装 Rust 和 `rustup target add wasm32-unknown-unknown`：打包和用到 `playtest/core.js` 的测试会先编 WebAssembly（已是最新时很快；`TOWER_NO_BUILD=1` 跳过）。

## 交付

- 大级的改动，交给设计者之前过“看得懂门槛”（`playtest` skill）：新玩家 10 分钟内说得出下一步做什么、为什么输。
- 合并后重发试玩页（`merge-and-trial` skill）。

## 子代理

同时运行的子代理最多 3 个，后台的也算。模型最高用 opus。

## 项目 skill

在 `.claude/skills/`：`kickoff`（开工）、`merge-and-trial`、`proposal`、`zh-writing`、`incremental-proto`、`playtest`、`web-perf`、`tuning`。
