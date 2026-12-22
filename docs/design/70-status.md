# 牌桌和收编：哪些算数（2026-12-20）

40b 到 69 号是两天里边做边写的，现状、建议、评审稿混在一起。这页按每篇自己的说法分个类，新开工的线程先看这页，再去读正文。分类只照各篇开头的标注，没有逐条对过代码；对不上的以代码和测试为准，回来改这页。

## 现在的入口

| 页面 | 怎么打 | 存档键 | 说明 |
|---|---|---|---|
| 牌桌（正式入口） | `python3 web/build.py` → `dist/index.html` | `dicheng-table-v1` | 仓库、手牌、悬浮战场一张桌面；天赋、名册、地区等系统页从城务牌进，沿用旧页面 |
| 旧入口 | `python3 web/build.py --classic` → `dist/classic.html` | `dicheng-tower-idle-v5` | 留到牌桌补齐为止（设计者 2026-12-20），旧页面的巡检和美术检查开这页 |
| 六人试玩页 | `python3 web/build.py --company` → `dist/company.html` | `dicheng-company48-preview-v1` | 美术检查用 |
| 卡牌 Lab | `python3 web/card-lab/build.py` → `dist/card-lab.html` | 独立 | 组件演练 |
| 城务样机 | 先打牌桌，再 `python3 playtest/build-city-demo.py` → `dist/city.html` | `dicheng-civic-69` | 会话样例，没接实际资源、存档和战斗指令 |

## 文档分类

| 类 | 篇 |
|---|---|
| 规则，已做进试玩版 | [71 悬赏专属装备](71-bounty-gear.md)、[72 职业固有槽](72-innate-slots.md)、[40b 首轮试玩](40b-hunt.md)、[41 非对称背包乱斗](41-asymmetric.md)（“试玩版实现记录”一节是现状，其余按篇内标注）、[60 从入侵到上阵](60-visitor-cards.md) |
| 牌桌，现行约定 | [44 交互规范](44-card-api.md)、[45 仓库摊牌](45-warehouse-overlay.md)、[47 操作流](47-card-flows.md)、[52 手牌引用](52-reference-cards.md)、[53 运行图](53-interaction.generated.md)（脚本生成）、[54 接收规则](54-routing.md)、[55 布阵](55-formation.md)、[56 有序预设](56-ordered-plans.md)、[59 从战利品到换防](59-card-play.md)、[61 正式牌桌](61-release-table.md)、[62 城务牌](62-folding-decks.md)、[65 独立战场](65-battle-layout.md) |
| 样机，没接正式数据 | [69 城务交互样机](69-card-return-city.md)、[51 附属操作栏](51-card-actions.md)（多窗口同步没接） |
| 评审稿和提案 | [48 状态清单](48-card-states.md)、[48b 全游戏操作流](48b-game-flows.md)、[49 状态机与注册接口](49-card-machines.md)（篇内写明接口均为提案）、[50 预设操作流](50-preset-piles.md)、[53b 跨页选牌](53b-selection.md) |
| 历史记录，只作对照 | [43 卡牌驱动的 UI 重构](43-card-table.md)、[44b Lab 核对](44b-card-audit.md)、[46 仓库路线](46-warehouse.md)、[57 查看与比较](57-focus-selection.md)、[58 全局操作流](58-table-flow.md) |
| 讨论稿 | [42 美术方向](42-art-direction.md)、[73 词条句：时机和效果自己拼，目标随机](73-target-slot.md)（方向已定，细则等设计者看） |

## 已知没做完的

- 41 号“这版的边界”：从历史战报跳回原卡（界面）。逐事件溯源的数据已有（`docs/facts.md` 的 `say`），界面没接。三种悬赏目标的专属装备（[71](71-bounty-gear.md)）、职业固有槽（[72](72-innate-slots.md)）已做。
- 撤下单位的持续结算：2026-12-20 核对完，`core/tests/reserve.rs` 钉住（暂停、倍速、存读档、离线）。倒下的部下在仓库里按基础时间复活，不吃层主加成（设计者 2026-12-20），见 [01](01-combat.md)。
- 流畅度：41 号记的中期存档降速 4 倍桌面 17.1 帧、手机 22.9 帧，目标 35。
- 数值：宝箱按人结算、符文改成独立判定以后，12-17、12-18 那轮长局读数（[37](37-goals-round2.md)、[38](38-late-tiers.md)）不能直接用，要重量。
- 旧页面有、牌桌还没有的功能清单没列。列完补齐后删旧入口。
