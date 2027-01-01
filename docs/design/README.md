# tower 玩法策划案

**先看** [牌桌和收编：哪些算数](70-status.md)

[统一表现层与原生布局](77-presentation.md) · [逐帧验收矩阵](76-render-acceptance.md)

[视觉反馈规范、Riot VFX 指南摘要与符文动效接口](75-vfx.md)

[悬赏专属装备（建议）](71-bounty-gear.md)

[职业固有槽（建议）](72-innate-slots.md)

[词条句和符文：时机、目标、效果](73-target-slot.md)

[牌桌返回路径与城务交互样机](69-card-return-city.md)

[独立战场](65-battle-layout.md)

[城务牌的展开与收回](62-folding-decks.md)

[正式牌桌与单局运行流程](61-release-table.md)

[全局操作流与状态机精简 · 来源和落点矩阵（评审稿）](58-table-flow.md)

[查看、比较与跨页选牌 · 状态机精简提案](57-focus-selection.md)

[卡牌附属操作栏 · PC 右键与手机长按（方案 B）](51-card-actions.md)

[预设与虚线操作卡的操作流（评审稿）](50-preset-piles.md)

[卡牌状态机与注册接口](49-card-machines.md)

[Godot 构建与验收](78-godot.md) · [原生卡牌与逐帧复核](79-native-card.md) · [Godot 整桌](80-native-table.md) · [城务与整桌复核](81-native-city.md) · [战场来客与手牌](82-encounters.md) · [牌堆与归位](83-pile.md) · [理牌与手牌顺序](84-hand-order.md) · [战场功能牌和来客](85-field-cards.md) · [详情属性和头像](86-face-fidelity.md) · [逐牌归位](87-flight.md) · [战场和符文让位](88-yield.md) · [战位、桌面和符文色](89-surface.md) · [符文回填](90-rune-return.md) · [双牌点击和候选](91-pair-input.md) · [连锁上限提示](92-chain-notice.md) · [符文选中和落点](93-rune-choice.md) · [战斗刷新与符文余辉](94-battle-refresh.md) · [战斗读数](95-battle-view.md) · [战斗反馈与遮挡顺序](96-battle-layers.md) · [桌布、牌影与叠牌](97-table-material.md) · [宝箱发牌与收下](98-loot-stage.md) · [战场计量条与对照牌](99-live-bars.md) · [双牌入场与折页](100-pair-motion.md) · [双牌折页与符文交接](101-pair-leaves.md) · [单牌折页](102-single-fold.md) · [详情重复绘制](103-reader-overdraw.md) · [空手牌落区](104-empty-dock.md) · [已装符文](105-socket-stock.md) · [候选排](106-candidate-strip.md) · [候选牌面](107-candidate-face.md) · [符文飞行](108-rune-flight.md) · [战位归还](109-seat-return.md) · [仓库布局复用](110-stock-layout.md) · [来客横滚](111-encounter-row.md) · [来客行尾与功能牌](112-encounter-tail.md) · [城务归位](113-city-return.md) · [悬赏队列](114-bounty-board.md) · [战报读牌](115-report-folio.md)

[卡牌状态清单与注册边界](48-card-states.md) · [全游戏操作流与交互矩阵](48b-game-flows.md)

[操作流程、系统复盘与改动检查](47-card-flows.md) · [仓库路线](46-warehouse.md)

[卡牌交互规范与 API 手册](44-card-api.md) · [Lab 功能核对与回归记录](44b-card-audit.md)

[卡牌驱动的 UI 重构](43-card-table.md)

**本轮提案**　[非对称背包乱斗 · 冒险者个体化与捕获收编](41-asymmetric.md) · [试算参数](plan/41-visitors.csv)

[整体美术方向讨论稿 · 地下城的宝藏](42-art-direction.md)

[来客、刷宝与符文 · 首轮试玩](40b-hunt.md)
改玩法先改这里，再写代码。总览（给设计者看的一页）在 Claude 文档 [tower 玩法策划案](https://claude.ai/artifact/RMukKoB2sc1QAB2nB8BBVL)；这个目录是分系统的正文、数值表和画曲线的脚本。

玩法实现交接见 [完整文档](32-handoff.md) 与 [Issue #235](https://github.com/610607/dungeon-tower/issues/235)。

当前处于[地下城重构第一步](00c-rebuild.md)，先设计全部系统。视觉试验见[地下城卡牌](31-dungeon.md)。改布局先看[界面和操作的规矩](39-ui-patterns.md)和[操作流程与牌桌](30-table.md)。界面评审见[战斗卡牌与动效](29-ui-motion.md)。当前整合方案见[从第一件掉落到整塔构筑](28-tower-plan.md)，承接[标签与反应](27-tag-reactions.md)、[专精树与免费重配](26-specialization.md)和[四位层主的职业推演](25-lords.md)，沿用[楼层构筑](24-floor-build.md)，暂不考虑房间。[地图与路线](22b-layout.md)比较旧版和几种布局。[房间、队伍和经营界面](23-rooms.md)推演自由挖掘与多房交战，均为讨论稿。

## 怎么读

每条规则标了三种状态之一：

- **已定**：设计者定过，出处是 [../decisions.md](../decisions.md)。
- **建议**：这份策划案提出的，没定。设计者点头以后才写代码，点头时记进 `decisions.md`。
- **待定**：有两种以上做法，列在 [11-open.md](11-open.md)。

每个文件能单独读。数不写在正文里重复：现状的数在 `data/`，建议的数在 `plan/`，正文只写规则、目标和为什么。

## 文件

| 文件 | 内容 |
|---|---|
| [00-pillars.md](00-pillars.md) | 一句话、五条支柱、不做什么、核心循环 |
| [00b-goals.md](00b-goals.md) | 体验目标：六条，每条一个数、一道试玩题；四种玩家；谁定什么 |
| [01-combat.md](01-combat.md) | 战斗规则：两条命、伤害类型、状态、冒险者的对策、守方 |
| [01b-damage.md](01b-damage.md) | 伤害模型和乘区：一次伤害、一笔赏金怎么乘出来；建议的五个乘区 |
| [01c-pool.md](01c-pool.md) | 一层是一个标签池子：载体、制造者、单位，层主是池子的主人（12-14 定的模型） |
| [01e-rules.md](01e-rules.md) | **战斗规则定稿（12-14）**：今天定的规则合在一页，和别的页有出入以它为准 |
| [14-impl.md](14-impl.md) | 实现要改什么：分三批的清单（待设计者认） |
| [01d-prelim.md](01d-prelim.md) | 初步结论：一句话怎么处理冒险者，规则只留六条，模拟读数（建议） |
| [02-sentences.md](02-sentences.md) | 句子：时机、条件、对象、动作，以及怎么定一句的强度 |
| [03-reactions.md](03-reactions.md) | 反应体系：四类反应、六条规矩、整张表、链 |
| [04-builds.md](04-builds.md) | 流派：七套流派各靠什么、缺什么 |
| [21-affinity.md](21-affinity.md) | **相性（12-16 定）**：标签两边一套规则，有相性的单位不受这一系伤害、每层拿好处；没人时标签照常消退 |
| [22-rebuild-audit.md](22-rebuild-audit.md) | **重构总案核对（12-16）**：#235 对着现行规则差在哪，反应结算已走引擎，八条规则差异等设计者定 |
| [23-lord-spec.md](23-lord-spec.md) | **层主专精（12-17 定）**：死神十个新节点的点数和第一版的数，旧节点留作基础强化，免费重配的存法 |
| [24-offline.md](24-offline.md) | **离线照在线规则推进（12-17 定）**：离开的时间按离线倍率折成真推进的时间，随机数位置进存档，装不下的宝箱待领 |
| [25-lord-spec-3.md](25-lord-spec-3.md) | **炎魔、巫妖、幻术师的专精树（12-17 定）**：每位六个入口、四个交叉节点，巫妖三处固有规则和骨盾 |
| [26-content-235.md](26-content-235.md) | **总案里还缺的四件内容（已定，已做）**：炼金术士、女巫、旗手三名部下和道具封蜡瓶的第一版 |
| [33-floor-report.md](33-floor-report.md) | **分层战报（数据已做，界面建议）**：每层最近一段的来客、结局、收益、反应、上下层带来带走的状态和“差一点” |
| [34-presets.md](34-presets.md) | **整塔预设（已定，已做）**：存什么、几份、切换时等来客离塔再整套生效、缺失怎么处理 |
| [35-resonance.md](35-resonance.md) | **彩色格位和共鸣（建议）**：TBH 圣物匣的颜色格、洗色、共鸣查清楚，接进 tower 的三种做法，推荐楼层格位上色、共鸣写在层主卡上 |
| [36-perf.md](36-perf.md) | **性能读数（总案第 5 步）**：后期存档上在线、同时施加、长离线各要多久，连锁多长 |
| [37-goals-round2.md](37-goals-round2.md) | **体验目标第二轮读数（总案第 6 步）**：性格机器人两轮对比、时间表五组对照、挂机为什么落后；这一轮没有改数 |
| [38-late-tiers.md](38-late-tiers.md) | **后两档重排（建议）**：会换装的机器人打后两档太快，试了三组数，建议把困难、噩梦的档内曲线抬到 0.85、0.75 |
| [74-knob-extremes.md](74-knob-extremes.md) | **旋钮极端值测试（12-24 读数）**：哪些旋钮一改就崩、哪些没用，同种子对比什么时候省局数 |
| [40-talent-ring4.md](40-talent-ring4.md) | **第四圈天赋（不加）**：噩梦档里钱没处花，草案再接一圈加成；试跑读数和三个选项 |
| [05-equipment.md](05-equipment.md) | 装备：道具、部下、层主，稀有度、等级、定位 |
| [06-affixes.md](06-affixes.md) | 词条和符文：五个槽、分组、阶、符文组合 |
| [06b-rune-tags.md](06b-rune-tags.md) | 符文统一成标签：状态、事件两族，三个位置的读法，锁死和开放（12-14 定的方向） |
| [07-loot.md](07-loot.md) | 掉落和合成：宝箱、掉落池、合成、分解，产出和消耗 |
| [08-numbers.md](08-numbers.md) | 数值框架：要多强、成长从哪来、时间表、天赋价 |
| [09-progression.md](09-progression.md) | 地区、难度档、冒险者 |
| [10-acceptance.md](10-acceptance.md) | 验收：改完玩法用什么判定行不行 |
| [11-open.md](11-open.md) | 待定问题和实施分批 |
| [15-growth.md](15-growth.md) | 每档的成长来源：现在差多少、TBH 后几档怎么排、补法和时间表（建议） |
| [16-review-1215.md](16-review-1215.md) | 审阅后的四处改动：开局三箱保底、无尽天赋、符文超上限合成、补火油（建议） |
| [19-items-vs-mobs.md](19-items-vs-mobs.md) | 道具和部下怎么分开：撤掉道具的人物化身，6 个做新部下，分工和符文时机位读法（12-16） |
| [20-content-1216.md](20-content-1216.md) | 内容盘点和补内容：冰、毒的件，冒险者补洞（12-16） |
| [18-goals-round1.md](18-goals-round1.md) | 体验目标第一轮读数：四种性格机器人、两局答题试玩、过关线建议 |
| [17-review-1215.md](17-review-1215.md) | 按 12-15 读数回看：推翻的设定、矛盾、缺的部分、时间表、要定的问题（建议） |
| [12-sources.md](12-sources.md) | 写法参考了哪些资料 |
| [13-spire.md](13-spire.md) | 照杀戮尖塔的七条，后续设计要对照 |

## 数值表

分三处，各管一件事：

| 在哪 | 是什么 | 能不能改 |
|---|---|---|
| [`content/tables/`](../../content/tables/README.md) | **源头**。游戏里所有的数：旋钮、难度档、地区、冒险者、道具、部下、层主、句子里的数、反应、符文、天赋 | 改这里，重编生效 |
| `data/` | 给人看的只读表：把句子写成中文、把每一级每一星算出来 | 不手改，脚本导出 |
| `plan/` | 建议的数，还没进游戏 | 手写，设计者定了以后搬进源头 |

调平衡的流程：改 `content/tables/*.csv` → `python3 web/build.py`（或 `python3 content/tables.py push`）→ `python3 docs/design/tools/export.py` 重导只读表 → 要的话 `curves.py` 重画图、`longrun.js` 看机器人读数。自动检查核对三处一致。

### 算出来的曲线表（`data/curves/`）

| 表 | 内容 |
|---|---|
| `data/curves/stages.csv` | 三档 × 五区 × 10 星：血量倍数、赏金底数、掉落等级、装备等级倍数、每队人数 |
| `data/curves/adventurers.csv` | 每一星来的每种冒险者：生命、士气、攻击、赏金；勇者小队单列 |
| `data/curves/equip_level.csv` | 装备等级 1–150：等级倍数、六档稀有度各自的倍数、最早在哪掉 |
| `data/curves/item_power.csv` | 每件道具在几个代表等级和稀有度下打一下的数 |
| `data/curves/mob_level.csv` | 每个部下 1–20 级的生命和攻击 |
| `data/curves/boss_level.csv` | 每个层主 1–20 级的生命、攻击、技能冷却、累计要的魂 |
| `data/curves/talent_cost.csv` | 天赋 271 级按价钱排：每级价钱和累计 |

### 只读表（`data/`）

| 表 | 内容 |
|---|---|
| `data/items.csv` | 道具：伤害类型、定位、每 3 秒做什么、句子、固有句、在哪掉 |
| `data/mobs.csv` | 部下：属性、句子、按稀有度解锁的固有句 |
| `data/bosses.csv` | 层主：属性、技能、专精 |
| `data/adventurers.csv` | 冒险者：属性、特质、自己的句子 |
| `data/reactions.csv` | 反应 |
| `data/affixes.csv`、`data/affix_sets.csv` | 符文和符文组合 |
| `data/talents.csv` | 天赋：按加成合并，级数和点满总价 |
| `data/regions.csv` | 地区：强度、赏金、来的人、特色掉落 |
| `data/rarity.csv` | 稀有度：倍数、孔数、分解所得、各档掉落权重 |
| `data/balance.csv` | 全部旋钮 |
| `data/longrun/seed-*.csv` | 长局机器人每 20 分钟一行的读数 |

`plan/` 是**建议**，手写，设计者定了以后搬进内容表：

| 表 | 内容 |
|---|---|
| `plan/reactions.csv` | 要加的反应，分两批 |
| `plan/reaction_class.csv` | 现有反应各算哪一类 |
| `plan/builds.csv` | 七套流派的铺垫、转化、引爆、传播、加压 |
| `plan/affix_groups.csv` | 符文分组和缺的符文 |
| `plan/power_budget.csv` | 每一档的成长从哪几样来，各占多少 |
| `plan/knobs.csv` | 旋钮的最小、最大值，给极端值测试用；不是建议的数 |
| `plan/schedule.csv` | 时间表：每个节点目标几小时 |

## 脚本

在仓库根目录跑。画图要 `pip install matplotlib`。

```sh
python3 content/tables.py push                 # 改完 content/tables 的数，写回内容表
python3 content/tables.py pull                 # 改了内容表的结构，重出数值表
python3 docs/design/tools/export.py            # 重导 data/ 的只读表和曲线表
python3 docs/design/tools/export.py --check    # 核对（自动检查跑这个）
python3 docs/design/tools/coverage.py          # 反应和流派的覆盖表，打印到屏幕
python3 docs/design/tools/coverage.py --plan 1 # 算上第一批建议
node docs/design/tools/longrun.js 120 7        # 长局机器人：120 小时，种子 7
python3 docs/design/tools/curves.py            # 重画 charts/*.png
node docs/design/tools/arms.js compare balance.ilvl_mult=1.08   # 一套改动对现在的数，同一批种子逐个比（#334）
node docs/design/tools/arms.js extremes        # plan/knobs.csv 里每个旋钮取最小、最大各跑一套
node docs/design/tools/growth_probe.js 120 7    # 长局机器人 + 每样成长来源的倍数，写 data/growth/
python3 docs/design/tools/growth.py            # 每档成长的读数表和 charts/growth-*.png
```

## 怎么改

1. 想改或想加一个系统：先改对应的 md 和 `plan/` 里的表，标“建议”，开合并请求给设计者看。
2. 设计者定了：标“已定”，记进 `decisions.md`，开 issue 写代码。
3. 代码合并后：重导 `data/`，把 `plan/` 里已经做完的行删掉。
4. 机器人读数明显变了（时间表、流派占比）：重跑 `longrun.js` 和 `curves.py`，一起提交。

[天赋树学习与归位](116-talents.md) · [Godot 迁移交接与分工](117-godot-handoff.md) · [Godot 布局底座和场景切换](118-layout-base.md)
