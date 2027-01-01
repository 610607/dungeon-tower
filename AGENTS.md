# 项目约定

这份文件给所有在这个仓库里干活的代理看（`CLAUDE.md` 只是指到这里）。

这个仓库是 tower（多层地城挂机游戏）。2026-12-13 从 `610607/idle-prototype` 的 `prototypes/dungeon-tower` 带历史搬出来（设计者定：引擎、美术、各游戏各一个仓库）。提交说明和文档里的旧 issue 号（#6xx）指的是老仓库的 issue。

- 引擎（本地化层、引擎层、通用数据层、规则层）：`610607/engine`。
- 美术出图和流程：`610607/art-tools`；素材包、母图、参考图在 Google Drive `/game/art`。
- RPG 线（搁置）和地城卡包版：`610607/idle-prototype`。

## 协作

- 任何布局改动前先对照 [界面和操作的规矩](docs/design/39-ui-patterns.md)，再画新旧操作流程图，逐条对照玩家意图、点击与滚动、返回及选择保留。常用操作保留原有捷径，避免新增步骤。见 [牌桌与仓库](docs/design/30-table.md)。

- **活都在这个仓库的 issue 里。** 开工前先认领；没有 issue 的活先开一个。玩法和界面上的决定归设计者（仓库所有者），拿不准的在 issue 里问，不自己定。
- **同时只留一条写代码的线程。** 方案线程只出文档。要改引擎的，去引擎仓库开 issue，合并、打版本以后再回这里升级。
- **在自己的分支上做，开合并请求**，不直接推 `main`。合并请求里写：关联哪个 issue、改了什么、自己拿主意的地方、检查结果、界面改动附手机宽度的截图。
- **检查绿了就可以合**（项目说明里的合并授权）；结果明显偏离预期或涉及设计决定时先问设计者。
- **系统还没定的先出方案卡或样图**让设计者挑，挑完再写代码。开工先列术语表，用常规 RPG 叫法。
- **截图、画稿、草图不进仓库**，放项目文件夹。买来的素材不进仓库。
- 一个合并请求只做一个 issue 的事。顺手看到的别的问题另开 issue。
- 设计决定记在 `docs/decisions.md`，一行一条，带日期。
- **改玩法先改策划案**（`docs/design/`，设计者 2026-12-14）：分系统的正文、数值表（`data/` 现状，脚本导出；`plan/` 建议）和画曲线的脚本。新系统先在那里写成“建议”，设计者定了再写代码；怎么改见 `docs/design/README.md`。

## 目录

- `content/tables/*.csv`：**数的源头**（设计者 2026-12-14：改表重编就能改平衡）。调数只改这里，`python3 content/tables.py push` 或打包时写回 `content/tower.json`；说明在 `content/tables/README.md`。
- `content/tower.json`：内容和结构（有哪些道具、哪些句子）。里面的数由数值表写出来，不直接改数；加了新东西、新句子以后跑 `python3 content/tables.py pull` 重出表。
- `locales/zh.json`：玩家看得到的文字。代码里不写死文字，文字里不写死数字。
- `core/`：规则（Rust，2026-12-13 从 engine.js 写回）。网页和 node 都跑它编出的 WebAssembly，`web/core.js` 是垫片（界面照旧 `G.xxx`；直接改局面要用 `G.edit`），见 `docs/writeback.md`。`web/ui/`、`web/template.html`：界面。`web/build.py`：打成一个 `dist/index.html`。
- `web/company48/`、`web/*.png`、`web/party48.js`、`web/party-layer.js`、`web/leaders.json`：美术成品包，按 `art.lock` 里的提交号从 `610607/art-tools` 取（`node playtest/art.js fetch <提交号>`），带清单 `web/company48/manifest.sha256`。这里不手改，见 `docs/art.md`。
- `web/preview/`：六人试玩页的名册和开局，`python3 web/build.py --company` 打成 `dist/company.html`。
- `godot/table/base/`：新页面的布局底座（三档尺寸、Theme、换页），新页面都用它，见 `docs/design/118-layout-base.md`。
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
python3 godot/fonts/build.py --check   # 像素字有没有缺字；缺了按脚本开头的说明重裁
# 改了界面再跑，要 Playwright 和 Godot 4.7.2（装法见 docs/design/78-godot.md）。正式入口是 Godot 牌桌 dist/index.html：
node playtest/native-suite.js   # 正式入口：牌桌各场景、触屏、存档、战斗重绘、三档尺寸巡检、布局底座，分组同时跑；后面跟 table、touch、release、refresh、audit、stage 只跑那几项
# 巡检基线 playtest/native-audit.json，有意改了界面用 node playtest/native-audit.js --bless 重记，合并请求里写为什么变
# 改了旧页面（web/ui、web/pages）才跑，先 python3 web/build.py --classic：
node playtest/ui-audit.js    # 旧页面巡检，和 playtest/ui-audit.json 比
node playtest/ui-perf.js     # 旧页面流畅度预算（CPU 降速 4 倍）
node playtest/kit-check.js   # 部件库（web/kit）和老函数画出来一致，预览页 ?kit 打得开
# 嵌入版和 PixiJS 对照（node playtest/table-suite.js）不在自动检查里，2027-01-01 定了迁 Godot，不再追求逐像素一致
(cd core && cargo fmt --check && cargo test --profile fast)
```

要装 Rust 和 `rustup target add wasm32-unknown-unknown`：打包和用到 `playtest/core.js` 的测试会先编 WebAssembly（已是最新时很快；`TOWER_NO_BUILD=1` 跳过）。

机器人只用来看曲线（多久开下一区、钱涨多快）。难不难、好不好懂以模型和设计者的试玩为准。

## 交付

- 交给设计者之前过“看得懂门槛”（`playtest` skill）：新玩家 10 分钟内说得出下一步做什么、为什么输。
- 合并后重发试玩页（`merge-and-trial` skill）。

## 子代理

同时运行的子代理最多 3 个，后台的也算。模型最高用 opus。

## 项目 skill

在 `.claude/skills/`：`merge-and-trial`、`proposal`、`zh-writing`、`incremental-proto`、`playtest`、`web-perf`、`tuning`。
