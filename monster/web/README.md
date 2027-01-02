# 魔物培育：美术版

现在唯一能玩的网页。规则和整局流程来自上一级的 `logic.js`、`run.js`，这里只管画面、操作和存档。2027-01-02 从项目文件夹 `art-restyle/` 搬进来。

```sh
cd monster/web && npm ci
node build.mjs                                   # 正式版 out/main.html，单个网页
DBG=1 DEV=1 node build.mjs src/main.js out/dev.html   # 带调试场，右上角“调试”
node tests/run.mjs                               # 全部检查，约 2 分钟；后面跟名字只跑那几项
```

浏览器检查要 Playwright（`npm install --no-save playwright@1`）。

## 不手改的文件

打包时先生成这三个文件，不提交：

- `src/core.js`、`src/run.js`：由 `tools/core.mjs` 从 `../logic.js`、`../run.js` 生成，加上给演出用的事件。规则改了以后锚点对不上会报错，改 `tools/core.mjs`。
- `src/battle.js`：由 `asm/` 里的分段拼成，战斗画面改 `asm/`。

存档键 `ml-art-run`、`ml-art-meta` 不改名。规则上唯一的差别写在 `tools/core.mjs` 的 `RULE`：除材料牌、外壳牌以外，用在我方的牌打出后局面不变的位置也能选。材料牌和外壳牌的可选位置和规则完全一样。

## 目录

| 位置 | 内容 |
|---|---|
| `src/main.js`、`game.js`、`screens.js` | 入口；存档和接画面；选魔物、培育室、商店、图鉴和拖动 |
| `src/tips.js` | 悬停和长按详情。名词在 `TERM`，标签在 `TAG`，反应在 `RX` |
| `src/beast.js`、`doll.js`、`paper.js` | 魔物、冒险者、部件网格 |
| `src/render.js`、`fx.js`、`art.js`、`cube.js` | 低分辨率渲染和灯光、特效、文字和图标、标签方块 |
| `src/dev.js` | 调试场，正式包里混进它会打包失败 |
| `asm/` | 战斗画面：反应分档 `p3a.js` 的 `tier()`，连锁节奏和引导 `p3d.js`，触发原因文字 `p2.js` 的 `WL`，选目标的框、标签、外壳罩和不可选的原因 `p5c.js`，点击和悬停 `p6.js`。一次操作的步骤只有一份写法 `p2.js` 的 `cells()`、`stepsOf()`，预测和战斗日志都用它；顶上的下拉日志在 `p6.js` 的 `drawDL()` |
| `assets/` | 成品图、像素字。图是 AI 生成后切的，字体是 Fusion Pixel（SIL OFL 1.1） |
| `tools/` | 切图、烤字、打对外试玩包（`pack.mjs`） |
| `tests/` | `run.mjs` 跑的检查，加截图脚本 `sc1.js`、`gal.js`、`h1.js`、`v11-*.js`、`v12-*.js`。`v13-aim.js` 用鼠标和触屏把每种材料牌、外壳牌投给双方，和规则直接算的局面比 |

截图：`Q='#manual' node shot.mjs out/dbg.html tests/<脚本> 1280 720`，图在 `out/shots/`。只看战斗的脚本用 `out/bt.html`。

## 改文字、加内容

- 加了新字：打包一次，跑 `python3 tools/glyphs.py <@fontsource/fusion-pixel-12px-proportional-sc 的 files 目录>` 重烤，再打包。
- 新反应、新名词同时补 `asm/p3d.js` 的 `RXS`、`src/tips.js` 的 `TERM`、`TAG`、`RX`，`src/screens.js` 的 `RX`、`RULE`。

## 母图

母图、出图请求和录像不进仓库，在项目文件夹 `art-restyle/`：`parts-v5/`、`parts-v6/`、`parts-v7/`。切图在本目录跑，参数指过去：

- 冒险者和魔物部件 `tools/parts.py`，器官 `tools/organs.py`，背景和木桌 `tools/stage.py`。
- 图标 `tools/icons.py`（第五版）、`icons7.py`、`icons11.py`、`icons12.py`（按批次）。
- 项目文件夹会给 PNG 加一段元数据，画面不变，从那边拷图时去掉。
