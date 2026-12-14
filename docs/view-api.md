# 界面和核心的约定（视图 + 操作）

#139 第 2 步起（设计者 12-14：界面模块化用 Preact + htm；以后要做 Swift 原生版）。

## 为什么

网页界面以后会换成原生（SwiftUI + SpriteKit），网页的界面代码带不过去。能带过去的只有 Rust 核心，和“界面问什么、核心答什么”这层约定。所以：

- **结论在核心算**：这层守不守得住、开下一层还缺哪个天赋、红点亮不亮、哪件更强……都是核心的查询，网页只把结果翻成文字、画出来。
- **文字不在核心**：核心回文字的键（`key`）和参数（秒、个数），翻译和排版在客户端。秒数由客户端按自己的格式写。
- **操作也走核心**：装备、开层、合成等照旧是 `G.xxx()` 命令（`core/src/act.rs`），客户端不直接改局面。

原生版用 UniFFI 把同一个核心编成 Swift 库，调同样的查询；战斗画面吃核心给的特效事件流（`drainFx`）。

## 怎么加一个视图

1. 在 `core/src/view.rs` 的“视图”一节写函数，回 `serde_json::Value`，在 `query` 里登记名字（驼峰）。
2. 在 `web/core.js` 的查询表里加一项。
3. 网页里删掉原来那段算法，改成调它。
4. 写进下表。

## 现有视图

| 查询 | 回什么 | 用在 |
|---|---|---|
| `floorStatus(fi)` | `{kind: ok/half/bad, key, s?, n?}`：本层状态一句话，`s` 复活读秒，`n` 个数 | 层主页标题、战斗画面横幅 |
| `digLock()` | `{id, need, direct, chain}` 或 null：下一层的开掘节点缺哪些前置，`chain` 从现在能学的排到开掘节点 | 层签“＋”锁、目标页 |
| `runesAffordable()` | 买得起的天赋个数 | 底栏红点 |
| `shelf(fi, kind, si, onlyBetter)` | `{counts, cur, curPower, list:[{uid, p, fi, mark, dim}]}`：仓库一栏，没上阵的在前、按战力从高到低；选了槽（`si`，-1 为没选）时比槽里那件强 `cmp_up` 倍以上标 `up`，弱的标 `down` 并压暗，没选槽只标 `new` | 层主页仓库 |
| `autoPick(fi)` | `{kind, si, uid}` 或 null：这层第一个有更强替换的槽和那一件 | 进层主页、换层时自动选中 |
| `floorPower(fi)` | 这层的总战力 | 层主页标题 |
| `goals(fi, only)` | `[{icon, key, args, v?, max?, go?, need?}]`：目标页一层的行（主线、层主、部下形态，only 为假时再加营地、难度奖励、下一层）。`icon` 是 `chest`/`dig`/`{boss}`/`{mob}`；`args` 里 `region`、`boss`、`camp`、`rune`、`form`、`rec`、`ladder` 是 id，`rev`、`cd` 是秒，客户端翻成文字；`go` 是点了去哪（`region`/`rune`/`dig`） | 目标页 |
| `compare(kind, a, b)` | `{pw, hp?, atk?, aspd?, lv?, affix?}`：b 减 a 的差，`pw` 是取整后的战力差，`aspd` 是秒 | 层主页对比栏 |
| `upTarget(kind, uid, fi)` | `{fi, si}` 或 null：这件该上哪格（先看第 fi 层，有空格给空格，否则比最弱那格强 `cmp_up` 倍才给） | 开箱结果、仓库的 ↑ |
| `scrapPreview(r, kind)` | `{list: [{k, uid}], n, d, m}`：批量分解到第 r 档会分掉哪些、得多少魔尘和魔石，和 `scrapAll` 同一套条件 | 分解页 |
| `heatTry(n)` | 在第 n 级难度跑一段模拟的结果 | 地区页预计 |
| `digCost()`、`metrics()`、`power(kind, o)` 等 | 见 `core/src/view.rs` 的 `query` | 各页 |

## 待挪的（第 2 步后续）

- 合成预览（`cubeOdds` 已在核心，合成台的候选排序还在网页）

## 界面状态（`web/ui/store.js`）

局面归核心；“界面怎么看局面”（在哪页、看哪层、选中了什么）收在 `ui` 这一个对象里，代码里一律写 `ui.tab`、`ui.activeFi`、`ui.slotSel`……，不再是散在各文件里的全局变量。字段和说明都在 `store.js`，加新状态先在那里登记；开发版（`build.py --dev`）写错字段名会直接报错。

以后 Preact 组件从 `ui` 读、往 `ui` 写；原生版各自有自己的界面状态，不跨端。

美术包的 `company48/stage.js`（六人试玩页的钩子）还按旧名字读写这些状态，`build.py` 打包时把它改写成 `ui.xxx`；美术仓库改过来以后删掉那段。
