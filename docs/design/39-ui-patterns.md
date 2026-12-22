# 界面和操作的规矩：别的游戏怎么做

设计者 12-18：“需要完整总结一下其他游戏的 ui 和操作设计逻辑，形成文档供以后参考，而不是看到哪里有问题才改哪里。”

这页是改界面前的对照表。改布局、加按钮、加一种操作之前，先按下面的规矩过一遍，再画新旧流程图（[30-table.md](30-table.md)）。和这页冲突的做法，要在合并请求里写为什么。

涉及牌桌时，从[整条操作流和来源目标矩阵](47-card-flows.md)开始。加一个容器，同时检查它作为来源和目标的行为。先给出正向、反向、拒绝、取消、重新进入的路径，再看具体按钮、手势和动效。性能要在这条路径上测。

**证据等级：**【官方】开发者或官方文档原文；【规范】Material、Apple、WCAG、NN/g 这类通用规范；【攻略】第三方攻略、维基；【玩家】论坛、评测里的玩家说法；【惯例】这类游戏常见的做法，我这次没找到成文出处，按经验写。每条都标出来，用的时候要知道它有多硬。

调研的原始笔记在项目文件夹：`tower-stash-layout/research-idle-card.md`（挂机、卡牌）、`research-arpg-guidelines.md`（ARPG、通用规范）。

### 找参考图：OpenGame 界面库

仓库的 `.mcp.json` 接了 [OpenGame 界面库](https://opengame.io/gui)（远程 MCP `https://gui.opengame.io/mcp`，不用账号和密钥）。在这个仓库里开的会话按名字 `opengame-gui` 用，本机第一次用要在 `claude` 里点一次同意：`search_screens` 搜单张，`search_sets`、`get_set` 看一整套，`get_screen` 看图，`list_types` 列筛选项。会话里没有这几个工具时，用同一份数据的网址：`https://gui.opengame.io/v1/search?q=balatro&type=hud`，参数见[它的说明](https://github.com/opengamehq/game-ui-database)。

- **图是 AI 画的概念图，不是游戏截图。** 每套注明仿哪款游戏，布局大体像，细节（数字、按钮、多出来的框）会画错。证据等级记【概念图】，排在【惯例】后面：只用来想布局和主次，不能拿来证明“某游戏就是这么做的”。要证明，另找官方资料或实机截图。
- 全是 1920×1080 横屏，没有手机竖屏。手机布局看本页 2.8。
- 按游戏名搜最准（Slay the Spire、Balatro、Marvel Snap、Hearthstone、Teamfight Tactics、Vampire Crawlers、TBH）。按 `idle`、`deck` 这类词搜，多半对不上。
- 图不进仓库，也不进游戏。许可允许免费用，但里面仿的角色和标志是别家的。方案页里引用写明“概念图”和仿的游戏。

## 一、八条总规矩

1. **一屏一个主角。** 当前页签要做的那件事占最大的一块，辅助的东西放旁边或收起来。别把大块给装饰或空着的说明。【规范】Material 的“辅助栏”主区约三分之二；【官方】Diablo Immortal 的 PC 版把 HUD 缩小，给画面让地方。
2. **点了就有反应，结果在原地出现。** 操作的结果显示在操作的地方，不让玩家去别处找。【规范】NN/g 把“系统状态可见”放在游戏启发式第一条；【官方】Hodent（Fortnite 界面负责人）的“标识和反馈”一条。
3. **看和做分开。** 悬停、点选只用来看和选中；改动局面（装上、分解、花钱）要另按一个按钮，或用双击、右键这类明确的快捷操作。【玩家】杀戮尖塔手机版的投诉：点开看卡时误出牌。
4. **不跳页，不丢选中。** 在别的页里点一件东西，原地给小卡，不把玩家拽到别的页。切页回来，选中的那件还在。【规范】Material 的“列表 + 详情”：变宽变窄都保留选中，列表标出当前那项。
5. **一处一排按钮，只有一个主按钮。** 详情卡底一排普通大小的按钮，主操作排第一、用亮色，其余用暗色，危险的排最后。【规范】多家设计规范：每个视图一个主按钮；Apple 说一到两个醒目按钮；【攻略】Melvor 银行：选中一件，侧栏里放这件的详情和全部操作。
6. **常用的有快捷方式，快捷方式不是唯一的路。** 双击装上、右键快速放、拖放、批量操作都给，但每一个都另有按钮能做到。【攻略】Melvor：双击装备，可在设置里关；【攻略】PoE 2：Ctrl 点一件在背包和仓库间移动，Shift 点拆堆。
7. **误操作挡在前面，不靠事后道歉。** 锁定、收藏能挡住批量分解和双击；大件分解点两次。【攻略】Melvor：锁定的东西不能卖，双击也不起作用；【攻略】Diablo 4：“分解全部”不动已装备和收藏的；【玩家】Balatro 玩家要“撤销卖出”，因为点错卖出按钮丢了整局。
8. **按可用宽度换布局，不按设备。** 宽的时候并排，窄的时候一次一块、细节进底部抽屉。任何宽度下都不能伸出屏幕。【规范】Material 宽度分级（紧凑 <600、中等 600–839、展开 840+），Apple 尺寸类。

## 二、分操作的做法

### 2.1 布局和分栏

| 做法 | 出处 |
|---|---|
| 宽屏：列表在一侧，选中那件的详情在另一侧，点列表即换详情 | 【规范】Material 列表-详情；【攻略】Melvor 银行侧栏；【玩家】Last Epoch：仓库、商人、锻造面板在左，背包在右 |
| 窄屏：一次一块，详情从底部抽屉拉起，返回回到列表 | 【规范】Material、Apple（紧凑宽度用 sheet） |
| 工作台（合成、分解）和材料同屏，不来回切 | 【玩家】Last Epoch 锻造开着时背包在旁边；【攻略】Diablo 3 铁匠：配方在左、成品在右 |
| 两栏有最小宽度，窗口再窄就换窄屏布局，不横向溢出 | 【规范】Apple：分栏只在常规宽度用，紧凑环境排不下会截断 |
| 挂机游戏的主画面缩成一条或常驻一角，管理界面拿大块 | 【攻略】TBH：常驻任务栏小窗，开背包时才展开 |

### 2.2 选中、详情和悬停

| 做法 | 出处 |
|---|---|
| 桌面悬停出小卡（只读），移开就收；点一下才钉住，钉住的卡上可以有按钮 | 【官方】Torchlight Infinite PC 版补了悬停提示；【惯例】ARPG 的物品提示 |
| 悬停卡不盖住要比较的东西：放在格子旁边、贴着选中项，不压列表 | 【官方】Torchlight Infinite 补丁：把提示缩小，免得盖住装备列；【玩家】Minecraft：提示盖住快捷栏；No Rest for the Wicked：对比卡离格子太远，要来回看 |
| 详情卡固定一个位置，不跟着内容长短跳 | 【惯例】 |
| Esc 或点外面收起浮层；收起不改局面 | 【惯例】 |

### 2.3 对比

| 做法 | 出处 |
|---|---|
| 选中一件和同格现役的那件比：两张卡并排，现役在左 | 【攻略】Diablo 4：按一个键，同类两件的数值同时出 |
| 差值用数字和符号写明，升绿降红。词条、列表、提示不用装饰竖条。只读内容用文字，可点的孔位用按钮 | 【攻略】Diablo 4 高级对比：词条得失绿加红减 |
| 拖着一件靠近格位时就出对比 | 【攻略】背包设计文章：拖到装备格附近或悬停新物品时显示差值 |
| 越复杂越要对比，不能在复杂的时候藏起来 | 【玩家】Pillars 系玩家：最需要对比的时候它反而不显示 |

### 2.4 按钮

| 做法 | 出处 |
|---|---|
| 按钮跟着它管的那件东西（卡底），不另做一块按钮面板 | 【攻略】Melvor 侧栏；【惯例】Balatro：选中小丑牌，卖出按钮贴在卡边 |
| 一排里一个主按钮（亮色），次要按钮暗色，危险按钮排最后 | 【规范】Visa、Elastic、Apple 等按钮规范 |
| 按钮大小按字宽，不拉满一整条；桌面 32–36 高够用 | 【惯例】 |
| 手机按钮至少 44–48 高、间距 8 | 【规范】Apple 44pt、Android 48dp、WCAG 增强级 44px（tower 现行：手机 40 高 + 透明扩点击区，12-15） |
| 按钮上写结果（“分解 +43”“装到 B1”），不写“确定” | 【规范】NN/g：写清结果的按钮名比泛泛的好懂 |

### 2.5 快捷操作

| 做法 | 出处 |
|---|---|
| 双击 = 默认动作（装上） | 【攻略】Melvor 双击装备 |
| 右键 = 快速动作；有工作台开着时右键改成“放上台” | 【攻略】PoE 2 Ctrl 点；TBH：开着出售窗口时右键放进出售格（单一攻略来源，存疑） |
| 修饰键做批量：Ctrl 点移整组，Shift 点拆、多选 | 【攻略】PoE 2 |
| 快捷键可关，锁定的东西快捷键不起作用 | 【攻略】Melvor |
| 快捷键和别的操作不能撞（PoE 2 的 Shift 同时是翻滚） | 【玩家】PoE 2 论坛 |

### 2.6 批量和整理

| 做法 | 出处 |
|---|---|
| 按稀有度批量分解，最高几档要手点 | 【攻略】Diablo 4：普通到稀有可一键分解，传说要手动 |
| 两种标记：“垃圾”（可批量清）和“收藏/锁定”（批量不碰） | 【攻略】Diablo 4 垃圾和收藏；【攻略】Melvor 锁定 |
| 筛选、排序放一行，在格子上面，不占三行 | 【官方】Marvel Snap PC 版把收藏筛选合成顶部一条 |
| 整理按钮一键排好 | 【攻略】Stardew 手机：背包和箱子都有整理按钮 |

### 2.7 提示条和反馈

| 做法 | 出处 |
|---|---|
| 提示条放顶部中间或顶角，不压底部的操作区 | 【规范】IGDA 无障碍组：底部中间会盖字幕，底角常有重要信息；Xbox 提示位置可选顶部中间 |
| 掉落、获得的流水往一处叠，可滚动，高稀有度加光 | 【攻略】WoW 插件的拾取流水 |
| 结果优先在原地显示（数字飞出、卡上闪一下），提示条只补一句 | 【官方】Hodent：没有反馈时玩家会花好几分钟猜有没有生效 |

### 2.8 手机和桌面的关系

| 做法 | 出处 |
|---|---|
| 一套逻辑，按宽度重排；不做两套独立界面 | 【官方】RuneScape：不做单独的手机模式，因为多数人两端都玩，两套要多一倍检查 |
| 手机先做，桌面补悬停、快捷键、多栏 | 【官方】Diablo Immortal、Torchlight Infinite |
| 手机常用入口在右手一侧，开着大窗口也点得到 | 【官方】OSRS 手机界面开发日志 |
| 桌面版不要照搬手机竖屏（两边留黑边） | 【攻略】Marvel Snap 早期 PC 版，后来重排 |

## 三、tower 现在对得上哪些（12-18 自查以后）

| 规矩 | 现状 | 还差 |
|---|---|---|
| 一屏一个主角（1） | 仓库页格子在右栏 64 格；布置页对比卡在右栏，空闲时放战报（#260） | — |
| 不跳页、不丢选中（4） | 别的页点候选钉小卡；布置和仓库共用选中（#260） | 手机切页还没核对 |
| 一排按钮、一个主按钮（5） | 桌面卡底一排，装备排第一（PR 266）；合成、分解、觉醒的按钮按内容宽、34 高（12-18） | 手机对比栏、合成台的按钮还是整条（手机惯例，留着） |
| 快捷操作（6） | 双击、右键装上，拖放；设置里能关双击、右键（#269） | — |
| 误操作挡在前面（7） | 稀有以上分解点两次；锁定不能分解；能标垃圾，分解有“垃圾”一档（#269） | 自动分解只管新掉的，不看垃圾标记 |
| 宽度换布局（8） | 981 以上两栏，最小宽 960（PR 266）；761–980 的对比栏和详情按手机出（12-18） | — |
| 对比（2.3） | 并排两卡，显示属性差值和连锁变化，标题写新增、失去的条数，部分变化时标出对应行；拖到格位上就出对比（#269） | — |
| 提示条（2.7） | 桌面放顶栏空处，不盖按钮；手机让开底栏和详情的按钮（12-18）；战报下列最近 5 条掉落（#269） | 别的页签看不到掉落流水 |
| 筛选一行（2.6） | 布置页左下一行（#260）；仓库页两行：类别加开关一行，属性一行（12-18） | — |

## 四、改界面前问自己

1. 这一页的主角是什么，它拿到最大的那块了吗？
2. 玩家第一下会点哪里？点了以后结果在哪出现？
3. 有没有一处地方把人带去别的页、或者把选中清掉了？
4. 这一排有几个亮色按钮？超过一个就要说理由。
5. 有没有一个改动局面的操作只靠悬停或单击就触发？
6. 批量和快捷操作能不能误伤锁定、已上阵的东西？
7. 1100、1280、1680 宽和 390 手机各截一张：有没有伸出屏幕、截断、被提示条盖住的？
8. 新加的会动的东西挂在哪台状态机上，哪个状态能更新？见[界面更新的许可](48-card-states.md)。

## 来源

- [Material：窗口大小分级](https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes)、[常用布局（列表-详情、辅助栏）](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts)
- [Apple HIG：布局](https://developer.apple.com/design/human-interface-guidelines/layout)、[分栏](https://developer.apple.com/design/human-interface-guidelines/split-views)、[按钮](https://developer.apple.com/design/human-interface-guidelines/buttons)、[无障碍（点击区）](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- [WCAG 2.2 点击区](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- [NN/g：可用性启发式用在游戏上](https://www.nngroup.com/articles/usability-heuristics-applied-video-games/)
- [Hodent：神经科学和游戏 UX（Creative Bloq）](https://www.creativebloq.com/features/how-neuroscience-and-ux-impacts-video-game-design)
- [按钮层级：Elastic](https://eui.elastic.co/docs/components/navigation/buttons/guidelines)、[Visa](https://design.visa.com/components/button/usage/)
- [Melvor 维基：银行](https://wiki.melvoridle.com/w/Bank)、[v1.2.2 更新（双击可关）](https://news.melvoridle.com/game-update-april-fools-2024)
- [PoE 2 快捷键（Mobalytics）](https://mobalytics.gg/poe-2/guides/hotkeys)、[Shift 冲突（官方论坛）](https://web.poecdn.com/forum/view-thread/3930367)
- [Diablo 4 对比](https://www.gamepressure.com/diablo-iv/how-to-compare-items/z4109c7)、[分解和垃圾标记（GameSpot）](https://Www.gamespot.com/articles/diablo-4-community-warns-that-latest-patch-changed-how-item-salvaging-works/1100-6523489/)
- [Diablo Immortal PC 版](https://news.blizzard.com/en-us/article/23797159/making-diablo-immortal-for-pc)、[Albion 多端架构](https://unity.com/blog/albion-online-cross-platform-pvp-mmo-architecture)
- [OSRS 手机界面开发日志](https://oldschool.runescape.wiki/w/Update:Dev_Blog:_OSRS_Mobile_TLI)、[RuneScape 手机开发日志](https://rs.runescape.com/news/14608-mobile-dev-blog---june)
- [Last Epoch 手柄反馈帖](https://forum.lastepoch.com/t/controller-feedback-suggestions-more/70409)、[提示框观察帖](https://forum.lastepoch.com/t/tooltip-observations/27400)
- [No Rest for the Wicked 宽屏背包建议](https://forum.norestforthewicked.com/t/subject-ui-ux-suggestion-inventory-chest-centralization-for-ultrawide-21-9-monitors/26389)、[背包与合成设计文章](https://www.strayspark.studio/blog/inventory-crafting-system-players-enjoy)
- [Balatro 撤销卖出的请求](https://steamcommunity.com/app/2379780/discussions/0/4293690852344954399)、[杀戮尖塔手机评测](https://www.pocketgamer.com/slay-the-spire/slay-the-spire-review-genre-defining-card-roguelike-finally-goes-mobile/)
- [Marvel Snap PC 版](https://snap.fan/news/marvel-snap-pc-launch-coming-tues-822/)、[Stardew 手机操作](https://stardewvalleywiki.com/Mobile_Controls)
- [IGDA 无障碍：提示位置](https://igda-gasig.org/?p=1419)、[Xbox 提示位置](https://learn.microsoft.com/en-in/gaming/gdk/docs/reference/system/xgameui/enums/xgameuinotificationpositionhint)
- [TBH 出售（单一攻略）](https://xboxplay.games/tbh-task-bar-hero/how-to-sell-items-in-tbh-task-bar-hero-73404)、[TBH 商店页](https://store.steampowered.com/app/3678970/TBH_Task_Bar_Hero)

## #235 从战场到驻守的人物卡

来客为入塔的冒险者，俘虏为已降服的本人。收编进入仓库，布置才替换驻守部下。底词随人物保留，符文可覆盖底词。

旧流程　点敌卡 → 弹窗 → 关注 → 降服通知 → 图鉴滚到牢房 → 收编后卡消失 → 找去布置 → 在全仓库中找选中卡 → 点格。
新流程　点敌卡 → 人物卡关注 → 降服通知 → 本人驻守预览 → 原位收编 → 去布置 → 点部下格或驻守名单 → 本人驻守确认。
- 观察与收编仍各点一次，通知直接选中本人。只切换收押名单不花钱，放人和勇者转化仍二次确认。
- 桌面保留战斗，左下用在岗部下对比替代仓库，仓库节点保留滚动位置。手机保留头像和当前操作，正文单独滚动。短屏也能先看到主操作。选位时手机在姓名下方列出同层部下，点「词条」可查看人物详情再返回名单。括号内显示换人后的生命、攻击和攻击间隔差值。
- 选格可切楼层，取消回到收编结果，返回常规布置后仍选中实际格位。原有仓库和拖动捷径保留在普通布置页。

### 战场与仓库共用卡面

旧流程　点战场格 → 选候选 → 看简卡 → 去仓库 → 牌架换边，手机向下找操作 → 关闭。
新流程　点战场格 → 选候选 → 对比或点格换人。去仓库 → 原分类选中同一件 → 原位处理词条 → 关闭回到原牌架。

- 桌面浏览时战场与牌架在左，详情在右。合成台、分解台保留原有布局。手机选中后留一排可换选的牌，点展开读长词条，短屏优先操作区。关闭只退出当前层。
- 稀有度只作角标和文字，浅青表示选中，金色强调当前操作。战场复活保留原头像，倒计时和名字分行。两处详情用相同头像、名称、品质、等级和所在楼层。
- 点选不花资源。保留拖动、点格上阵、逐孔卸下与提升稀有度，详情正文独立滚动，连续处理时保留选择。
- 层号、人数和复活倒计时由战场显示。仓库右侧的符文孔缩至 6 像素，实心表示已镶嵌，空心表示未镶嵌。

### 战场与分析分开

旧流程　战场 → 常驻连锁条 → 点频率去连锁，或点战报。
新流程　战场 → 右侧战报 → 关闭回原位。底栏连锁 → 每层第一行按每分钟触发次数排序 → 布置。

删去整条常驻栏。战场下方直接接牌架，换装随所选角色进入卡头。保留手机详情和图鉴里的换装、战场点格与拖放，不改卡框。

### 先读牌，再操作

旧流程　点来客 → 底部常驻两句规则。选一张装备 → 阅读三个长句 → 找到要换的孔。
新流程　点来客 → 看卡上的降服状态 → 悬停或点按看条件。选卡 → 按时机、目标、效果读对应数值 → 点孔选中，原位更换、卸下或提升稀有度。

保留头像原稿。卡底和边角承载稀有度，浅青表示选中。查看解释不改变选中、不消耗资源，手机再点关闭。未学降服时来客卡不显示牢房、降服或关注。

职业能力按触发时机分行，同一目标只写一次。收编后沿用这张牌，符文改写过的槽位用浅青标出，默认只显示生效值。展开「天生词条」查看原始三槽。合成和分解时的预览也沿用同一列序。
