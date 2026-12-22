# 数值表

这里的 csv 是游戏里所有数的源头。**调平衡只改这里**，改完重编：

```sh
python3 web/build.py            # 打包；会先把表写回 content/tower.json
# 或只写回、不打包：
python3 content/tables.py push
python3 docs/design/tools/export.py   # 重导策划案的只读表和曲线表（自动检查会核对）
```

用表格软件打开、改数、存成 csv 就行。`名字`、`上下文`、`分组`、`说明` 几列只给人看，改了不起作用（`说明` 可以手写，会留着）。

加新道具、新句子这类**结构**改动不在表里做：改 `content/tower.json`，再跑 `python3 content/tables.py pull` 重出表。

## 有哪些表

| 表 | 一行是什么 | 常改的列 |
|---|---|---|
| `tiers.csv` | 一个难度档 | `tier_hp` 血量倍数、`tier_gold` 赏金倍数（档的起点）、`tier_curve` 档内曲线指数、`tier_boss_lv` 层主等级上限、`tier_glyph_max` 符文最高阶、`tier_ilvl` 掉落等级起点 |
| `regions.csv` | 一个区 | `scale` 血量倍数、`bounty` 赏金、`party` 每队人数、`pack_cd` 宝箱间隔（局内秒） |
| `adventurers.csv` | 一种冒险者 | `hp` 生命、`sp` 士气、`atk` 攻击、`aspd` 攻击间隔、`armor` 护甲档、`bounty_x` 赏金倍数 |
| `items.csv` | 一件道具 | `cd` 冷却；每 3 秒的数在 `sentences.csv` |
| `mobs.csv` | 一个部下 | `hp`、`atk`、`aspd`、`sp`、`armor`、`revive` 复活快慢 |
| `bosses.csv` | 一个层主 | `hp`、`atk`、`aspd`、`skill.cd` 技能冷却 |
| `sentences.csv` | 句子里的一个数 | `值`。`路径` 说它在哪句的哪个位置，`上下文` 是那一句 |
| `reactions.csv` | 一条反应 | `harm` 生命伤害、`fear` 士气伤害、`harm_per` 每层伤害、`burn` 燃烧层数、`mult` 倍率、`mult_per` 每层倍率 |
| `affixes.csv` | 一种状态或事件，提供时机和效果 | `range` 1 阶和满阶的数、`lv` 解锁等级 |
| `aims.csv` | 词条句的一种目标 | `tier` 哪一档稀有度能随机到、`w` 效果系数、`n` 个数 |
| `talents.csv` | 一个天赋节点 | `costs` 每级价钱、`step` 每级加多少 |
| `boss_talents.csv`、`boss_own.csv` | 层主专精 | `max` 级数、`step` 每级加多少 |
| `rarity.csv` | 一档稀有度 | `item_rarity_mult` 倍数、`rarity_w` 掉落权重、`item_sockets`、`mob_sockets` 孔数、`dust_rarity` 分解魔石 |
| `balance.csv` | 一个旋钮 | `值`；按 `分组` 排 |
| `drops.csv` | 公共掉落池的一项 | `权重` |
| `skills.csv` | 一个魔王技能 | `cd` |
| `tags.csv` | 一个状态 | `max` 层数上限 |
| `unlocks.csv` | 一个功能 | 开几个宝箱后开放 |

## 等级和成长的公式

数怎么乘出来的（公式在 `core/src`，旋钮都在上面的表里）：

| 什么 | 公式 |
|---|---|
| 冒险者生命、士气、攻击 | 基础值 × 新手村 `scale` ×（区的 `scale` ÷ 新手村 ×（本区到下一区的比例）^（星 ÷ `region_steps`））^ 档的 `tier_curve` × 档的 `tier_hp` |
| 赏金 | 同样的式子，`scale` 换成 `bounty`，`tier_hp` 换成 `tier_gold`，再乘结局倍数 |
| 掉落等级 | 档的 `tier_ilvl` + 区序 × `ilvl_per_region` + 星 × `ilvl_heat` + 1，上下浮动 `ilvl_spread` |
| 道具的数 | 句子里的数 × 稀有度的 `item_rarity_mult` × `ilvl_mult`^（等级 − 1）×（1 + `item_enh_step` × 强化）× 天赋 |
| 部下生命、攻击 | 基础值 × `mob_lv_step`^（等级 − 1）× 稀有度倍数 × `ilvl_mult`^（装备等级 − 1）× 天赋 |
| 层主生命、攻击 | 基础值 × `boss_lv_step`^（等级 − 1）× 天赋；技能冷却 × 0.95^（等级 − 1） |

改完想看结果：`docs/design/data/curves/` 里是按这些公式算好的表（每档每区每星的冒险者数值、装备等级、部下和层主每一级的数、天赋累计价），`docs/design/charts/` 是图。
