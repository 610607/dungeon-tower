# 界面部件库（web/kit）

#139 第 3 步（设计者 12-14：界面模块化用 Preact + htm，“像之前一样做到模块化”）。照老仓库 `idle-prototype` 的 `docs/ui-kit.md` 的做法：先拆出基本部件，页面以后只从这里拿。

- 运行库：`web/vendor/htm-preact.umd.js`（htm 自带 Preact 10 和 hooks，全局名 `htmPreact`），不走 npm 构建，`web/build.py` 直接嵌进页面。版本和许可见 `web/vendor/README.md`。
- 部件：`web/kit/kit.js`，和页面在同一个闭包里，直接用 `html`、`mount`、`useState` 等。
- 预览页：试玩页地址后加 `?kit`（本地 `dist/index.html?kit`，试玩页链接后加 `&kit`）。用当前存档里的真东西，每个部件和它的几种样子摆一份。
- 检查：`node playtest/kit-check.js`。每个部件和对应的老函数（`cellHtml`、`glyphCell`、`sprite`、`meter`、`tierBtn`、目标页一行）在同样的输入下画出来的 DOM 一致，预览页不报错。自动检查也跑。

## 规矩

1. 新界面先从 `kit/` 拿部件；没有的先加进 `kit.js`、在预览页摆一份，再用。不在页面里散写一套。
2. 部件只拼 `web/ui/*.css` 里已有的类，不带自己的颜色。要改样子，改那个类，所有用到的地方一起变。改样子是设计决定，先问设计者。
3. 文字照旧走 `t()`，部件不带文字，由用的地方传进来。
4. 数和结论从核心来（`docs/view-api.md`），界面状态在 `ui`（`web/ui/store.js`）。部件里不算游戏规则。
5. 换用部件是重构：外观和行为不变。有老函数对应的部件，加进 `preview.js` 的 `kitCheck` 对照。

## 部件

| 部件 | 类 | 对应的老函数 | 用途 |
|---|---|---|---|
| `Sprite` | `.art-icon` | `sprite()` | 图集里的一张小图 |
| `Meter` | `.xp-line` | `meter()` | 细进度条 |
| `Cell` | `.cell`（`sel` `dim` `dead`，`c-item` `c-mob` `c-boss`，`r0`–`r5`） | `cellHtml()` | 一件道具、部下、层主的格子；`mark` 给 ↑ ↓ 新 要用，`tag` 层签，`sock` 符文孔，`count` 叠放 |
| `GlyphCell` | `.cell.gl` | `glyphCell()` | 一块符文 |
| `Btn` | `button`（`sm` `gold` `main` `wide`） | — | 按钮 |
| `Tier` | `button.on` `.ready` | `tierBtn()` | 一排档位里选一个 |
| `Toggle` | `.tog` | — | 开关 |
| `Tabs` | `.wk-tabs` | — | 分页签，`dot` 给红点 |
| `Chip` | `.dc-chip.rarN` | — | 稀有度牌 |
| `Milestone` | `.milestone`（`go`） | 目标页的一行 | 图标 + 一句话 + 进度 |
| `Section` | `.milestones` | — | 带标题的一块 |
| `Empty` | `.dk-none` | — | “没有……” |

## 换用进度

第 4 步起逐块换：先左栏本层布置，再逐页（目标、合成、天赋、图鉴、连锁、地区），最后画布缓存。每换一块，用 `playtest/ui-audit.js` 和换前对照。

页面组件放 `web/pages/`，`web/build.py` 排在部件库后面打进去。

- 第 4 步（12-15）：桌面左栏本层布置 `web/pages/floor-pane.js` 的 `FloorPane`（层名一行、连锁条、两排槽、层主座和两边小人）。原来整块 innerHTML 重写，5 秒里重建约 585 个元素；现在只改变了的节点，5 秒 8 个。老的 `hereHtml("floor")` 留着给 kit-check 对照（每层、选中层主、选中部下槽各比一次）。连锁条里的词条小卡还是字符串，连锁页换部件时一起换。
- 第 5 步起逐页：换成组件的页登记在 `navigation.js` 的 `PAGE_COMPONENTS`，`renderPage` 交给 Preact 挂到 `#page-body`（DOM 留着，滚动位置不丢）；没换的页照旧整页 innerHTML。老的拼字符串函数留着给 kit-check 对照，整页换完再删。
  - 目标页 `web/pages/goal-page.js`（`GoalPage`、`GoalSection`，用 `Milestone`、`Section`）。
  - 地区页 `web/pages/region-page.js`（`RegionPage`，分 `HeatBox`、`RaidBox`、`CampMap`、`EffBox`、`HuntBox`、`RegionList`、`KillGoals`；`Box` 是带标题的一块，`TargetShelf` 是追踪掉落，地城页仓库还用老的 `targetShelf()`）。
  - 图鉴页 `web/pages/team-page.js`（`TeamPage`，分 `Codex`、`Jail`、`TeamMob`、`TeamBoss`、`UnitCloset`、`CrewTools`）。“演武”和收编者上阵那一行原来由美术包 stage.js 改写 `pages.team` 加上去，现在是 `CrewTools`，打包时去掉那段改写（art-tools issue 33）。换形态的进化动画放完就摘类名。
  - 部件库加了 `Raw`：还是拼字符串的一小段（效果句、词条小卡）包在一个元素里原样放进去。词条小卡换成部件以后逐个去掉，新代码不用。
  - kit-check 的文字按显示比：连续空白算一个，首尾空白不算（htm 去掉了模板里的换行缩进）。

## 风格闸门（#159）

`playtest/ui-audit.js` 顺带按 #59 的风格规格查每一屏，和基线比，多了就失败：

- `offColor`：令牌外的颜色（背景、有字元素的字色、边框色；半透明也算）。
- `fontSize`：12/24/48 以外的字号。
  这两项随局面变（钱够不够决定按钮灰不灰），不按屏计数：现有的记在 `playtest/ui-style.json` 的 `known`，任何一屏出现清单外的就失败。清掉一种以后跑 `--bless`，它会从清单里消失。
- `thinLine`：每屏几个元素描了 1px 的线。
- `shortBtn`：手机宽度下几个按钮、页签不到 40 高（#155）。
- `emptyArt`：没画出来的小图、图片、空白画布。

12-15 记的现状（cba117c 之后）：令牌外颜色共 98 种、别的字号 10 种（每屏 26–60 种颜色），每屏 6–20 处细线，手机每屏 10–86 个矮按钮，空图 0。往下清颜色、字号是改样子，先问设计者；清完 `--bless` 记新基线。检查判错的写进 `ui-style.json` 的 `waivers`（kind、screen、match、why），不改检查糊过去。
