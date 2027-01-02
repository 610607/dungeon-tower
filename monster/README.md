# 魔物培育

新的主线原型：魔王培育魔物，和冒险者小队回合制对战，15 波，击败勇者小队通关。魔物、器官、标签三层，标签在同一个容器里相遇就反应。总策划案是 #368。和 tower 的代码互不引用。

试玩页：https://claude.ai/artifact/9t71qKGUfhCX5dkqVwKXSN

## 文件

- `logic.js`：规则和数据，**只有这一份**。
- `run.js`：整局流程（对手、战利品、商店、招募、存档转换），**只有这一份**。
- `scene.js`：一步一步执行，局面快照和整局记录的读写，临时改数值。
- `bot.js`：会打整局的机器人。等级 0 随手打：只看打完这张牌的即时结果，战利品挑稀有的，商店随便买。等级 1 普通：推算到敌方行动以后，用短模拟选装备。等级 2 熟练：推算更远，试打更多场，会刷新和锁定商店。
- `cli.js`：命令行，交互试玩和批量试玩。
- `check.js`：规则检查。随机阵容、三种打法，每一步查层数、上限、倒下、僵局。它的胜率只用来比较打法。
- `run.test.js`：整局流程测试。
- `play-server.js`：给模型玩家用的网页试玩驱动，用法见 `playtest` skill。
- `demo/`：对外试玩版的成品（单个网页），合并到 `main` 后由 `.github/workflows/pages.yml` 发布到 https://610607.github.io/dungeon-tower/ 。不在这里手改。玩家存档键 `ml-art-run`、`ml-art-meta` 不改名。

网页只有美术版。源码在项目文件夹 `art-restyle/`，其中 `src/core.js` 和 `src/run.js` 由 `tools/core.mjs` 从这里的 `logic.js`、`run.js` 生成，不手改。用 `monster-demo/pack.mjs` 打包后，整份换掉 `demo/`。最简网页 2027-01-02 停止维护，已删。

## 命令

```sh
node monster/check.js 600                 # 规则检查，后面可以再写种子
node --test monster/run.test.js           # 流程测试
node monster/cli.js                       # 全部命令的用法
node monster/cli.js 存档.json new 0       # 交互试玩，种子可以写在魔物号后面
node monster/cli.js auto --seed 5 --level 2 --log 记录.json    # 机器人打一局，逐波摘要
node monster/cli.js replay 记录.json      # 重放，核对最终状态。交互试玩的存档也能重放
node monster/cli.js batch 30 --level 1 --low --set wave.*.life=*1.5 spike.cap=5    # 批量对照
node monster/cli.js scene 局面.json --steps    # 执行一份局面快照里的操作
```

- 不写 `--mon` 时，开局魔物按种子轮流，不含要解锁的炉魔。同种子的 `auto` 和 `batch` 是同一局。
- `--low` 是低收入对照组。`--idle` 是一张牌不出，看牌有没有用。
- `--set` 只改内存，可以写多项：`器官.cap`、`器官.gen`、`wave.波次.life|gear|q|size`（`wave.*` 是全部波次）、`price.slot`（整组）或 `price.slot.0`、`cost.life`、`mon.魔物号.life|slots`、`deck.路线`、`organs.路线`。数前加 `*` 按倍数改。
- `--level 0` 随手打，`1` 每步推算到敌方行动之后，`2` 再多推算一回合。2027-01-02 调数后：随手打 30 局通关 1 局，等级 1 通关约七到八成，等级 1 换装但一张牌不出约三成。平均回合：初期 3.9，普通 5.3，精英 5.8，勇者 10.7。
- 机器人只看曲线和找错。难不难、好不好懂以人的试玩为准。
- 一局用处理器约 1 秒（等级 0）、5 秒（等级 1）、9 秒（等级 2），`batch` 按核数并行。

## 局面快照

一份 JSON，`cli.js scene`、战斗中的 `dump 文件` 和开发调试场用同一种格式：

| 字段 | 内容 |
|---|---|
| `v` | 格式版本，现在是 1 |
| `rule` | 规则版本，等于 `run.js` 的 `VER`，不同时拒绝读取 |
| `st` | 进行到一半的战斗，就是 `logic.js` 的战斗局面原样存下来，包含随机数种子、手牌、抽牌堆和弃牌堆的顺序。停在我方可以出牌的时候 |
| `sides` | 没有 `st` 时用：`[我方, 敌方]`，和 `logic.js` 的 `newGame` 参数相同。读取后直接到我方第 1 回合 |
| `seed`、`ai` | 只配合 `sides`：洗牌种子（默认 1）、敌方等级（默认 1） |
| `actions` | 操作序列，按顺序执行 |

一方写成 `{ units: [{ name, life, innate: [固有能力], organs: [器官或 null] }], deck: [牌] }`，`units` 从前排到后排。器官写 `"spike"` 或 `{ base, out, add: [刻印], name, q: 等级 }`。

操作有四种，后两种只给调试场用，整局记录里没有：

- `{ "c": 牌, "u": 魔物号, "oi": 器官位, "tag": 标签 }`：出牌。`oi` 为 -1 时目标是身体。`tag` 只用于转移，不写时移入层数最多的标签。
- `{ "end": 1 }`：结束回合，结算敌方回合，到我方下一回合开始。
- `{ "phase": "我方结束" }`：只走一个阶段，还有 `"敌方回合"`、`"我方开始"`（回合数 +1）。
- `{ "inject": [side, u, i], "load": { "ice": 2 } }`：注入标签，触发正常反应。`side` 0 我方、1 敌方；`i` 是器官位，`"b"` 是身体，`"w"` 是从外壳打进来。

```json
{ "v": 1, "rule": 2, "seed": 3,
  "sides": [
    { "units": [{ "name": "雪怪", "life": 30, "innate": ["hardy"], "organs": ["frost", "water", "crack"] }], "deck": ["tap", "tap", "chill", "stim"] },
    { "units": [{ "name": "斥候", "life": 30, "organs": ["dagger"] }] }],
  "actions": [{ "c": "stim", "u": 0, "oi": 0 }, { "end": 1 }] }
```

有一步做不成就停下，写明是第几步，退出码为 1。

整局记录（`--log` 和存档）是 `{ v, rule, opt 开局参数, set 改过的数值, ops 全部操作, final 最终的整局状态, st 未打完的战斗 }`。`ops` 里培育室、战利品、招募的操作写成数组，第一项是 `run.js` 里 `A` 的函数名，例如 `["mv", 0, 1, 1, 0]`，开战是 `["fight", 队号]`，战斗里的操作同上。

现在还是原型：文字和数字直接写在 `logic.js` 里。机制定了以后规则搬进 Rust 的游戏层（设计者 2027-01-01），文字到时放进 `locales/`。

2027-01-02 以前的版本、试玩报告、示意图在项目文件夹 `monster-lab/`。
