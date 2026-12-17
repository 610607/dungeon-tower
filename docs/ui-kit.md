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

## 同一种界面改哪里

同一控件在不同页面或尺寸下出现时，入口提供数据和动作，控件统一决定结构。已有互操作约定如下。

| 需要改变的内容 | 修改入口 | 一起检查 |
| --- | --- | --- |
| 物品卡的等级、锁、数量、符文孔 | `web/kit/kit.js` 的 Cell、CellMark、SockPips | 布置、仓库、合成台、分解候选、开箱 |
| 符文卡和镶嵌目标 | 同文件 GlyphCell、GlyphChoices | 仓库、镶嵌、战利品 |
| 品质色、包角和刻纹 | `web/ui/palette.json` 的 r0–r5、`web/stoneart.py` 的 METALS、rim | 库存 CSS 和战斗画布。冒险者的临时档位由 VISITOR_RANK 指定 |
| 分类、排序、页内导航 | Tabs 传 items、value、attr | 仓库窄屏和宽屏，保留 data-* 事件委托 |
| 仓库列和物品详情 | `web/pages/bag-page.js` 的 StoreShelf、StoreTab | 宽屏的 Stash 挂左栏，窄屏的 StoreTab 挂列表与抽屉。任意宽度只有一个 wk-grid |
| 长列表挂载、滚动、选中物品定位 | `web/kit/kit.js` 的 CardGrid | 编队、仓库、合成、分解均按网格实测的列数、行高和间距计算范围 |
| 层主专精和全局天赋 | `web/pages/rune-page.js` 的 TalentPane、Tree、TalentDetail | 保留各自的资源、前置、重置与事件属性。连线按未解锁、可达、已投入分批绘制 |
| 筛选与单选 | Tabs、Toggle、TagFilters | 布置分类、仓库分类和排序、图鉴分组、同名换装、地区难度。Tabs 的选中态同时更新 aria-pressed |
| 图标和进度 | Sprite、Meter | 字符串版 sprite、meter 对接组件。静态图标按图集键与尺寸复用，换装立绘实时生成 |
| 浮层创建、定位、销毁 | `web/ui/surfaces.js` 的 Surface | 卡牌、筹码、仓库预览、词条。技能选择窗沿用同一定位函数 |
| 单位详情、状态行 | `web/ui/inspect.js` 的 InspectCard、StackRows | reserve、unit、chips 三种显示范围，状态行以 id 复用 |
| 筹码颜色、面值和叠放 | `web/ui/cells.js` 的 COIN，`web/ui/chips.js` 的 chipImg、CHIP_BIG | 战斗和浮层共用像素图。颜色还用于词牌和符文孔 |
| 战斗文字和数字 | `web/ui/stage.js` 的 battleLabel、paintBaseline、battleBadge | 楼层名、生命、伤害、开门倒计时、筹码总数 |
| 页面色板、按钮和浮层外框 | `web/ui/palette.json` 的色板、`web/ui/surfaces.css` 的表面规则 | 仓库、布置、目标、连锁、图鉴、天赋、地区、弹窗 |

兼容字符串容器时使用 kitMarkup，参数通过组件属性传入。cellHtml、glyphCell 和 pageStore 已是适配器。kit-check 对这些入口检查序列化后是否一致。实际交互另外跑 `node playtest/ui-surfaces.js`，验证刷新时保留 DOM、关闭预览不更改选中，以及两个布局使用同一仓库路径。布局变更前更新 `docs/design/29-ui-motion.md` 里的流程图。


### 列表和视觉回归

- 超过 60 张卡时，CardGrid 只挂当前视口及上下相邻行。卡高由 CSS 的 grid-auto-rows 决定。滚动时不重新排序。gridSizes 只按网格类型保留一份首屏行列数，窗口尺寸一致时用它估算首屏，再用 ResizeObserver 复核。切换仓库分类重建滚动容器，同一分类更新时保留位置。键盘连续导航时暂时保留所有卡片，防止回收卡片时浏览器失焦。脱离页面的结构对照和字符串容器借助 GridSnapshot 输出完整列表。
- 全局天赋页离开时只保留一棵脱离文档的树，返回时重新计算解锁与费用。层主专精只复用组件，弹窗有独立的容器和选择状态。
- 色板由 stoneart.css() 写入根元素，样式巡检直接读同一份 JSON。常规按钮使用铜灰底，选中项用绯红色和亮边，金色用于主操作。稀有度用独立的 r0–r5 和对应边框，普通档的冒险者仍保留边框。美术专色和已有例外见 playtest/ui-style.json。
- 结构对照无法检验滚动和跨页事件。运行 `node playtest/ui-surfaces.js`，在两种宽度下从仓库滚到底选卡，再换分类、进合成和分解、选天赋、缩放、从层主详情进入专精。另用 ui-perf 测换页，用 ui-audit 查四种宽度。测试以开发构建和固定存档为准。

### 挂机与切页

- 布置和仓库用 `tagOk` 收集可用标签并筛选，`TagFilters` 保留已选项。即使另一类别没有匹配卡片，也能原地取消。选中状态由 `Toggle` 统一设置。
- 仓库首次打开立即更新已读状态，延后 350 毫秒写盘。这期间其他保存、隐藏页面、离开页面均会立即写盘并取消待执行的保存。购买、合成、分解等操作的存档时机不变。
- 战斗文字缓存按设备像素比、字号、颜色、样式和内容区分，最多保留 256 项。筹码落定后复用整摞图像，悬停和层数变化时逐枚绘制。切层和单位离场仍由 chipMotion 负责清理。暂停并且动效结束后，战斗画布每 250 毫秒重绘一次。拖动、筹码悬停、状态改变和恢复战斗时立即刷新。
- 自动检查的换页耗时取三次中位数。ui-perf 单独报告仓库和天赋的首次进入耗时，JSON 的 samples 按测量顺序保留三轮读数。比较两个构建时需使用同一份存档、相同窗口宽度和 CPU 降速倍率。

### 仍分开的部分

- 图鉴能力行、地区热度和连锁伤害条有旧版字符串对照。游戏页面走 web/pages，旧实现承担独立对照。迁移时要补足内容与事件断言，避免只拿同一组件的两次输出作比较。
- 仓库详情与编队详情的装备操作不同。属性、词条文字和卡片已共享，详情标题和动作栏仍分开。设置、换装弹窗与候选抽屉也保留各自的选择和确认行为。
- 战斗画布和 DOM 卡牌共用档位、图案和筹码素材，命中检测与绘制分开。更改坐标、内边距或动效仍需分别检查两条渲染路径。
