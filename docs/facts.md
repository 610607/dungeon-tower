# 事实记录

规则里发生的每件事记成一条事实，按先后编号。演出、战报、回放只读它，不回写规则（#235“规则与表现的接口”）。

- 默认关着。开着不动随机数，局面逐字节一样（`core/tests/trace.rs`）。
- 同一个版本、种子、输入、时间，事实逐条相同（`playtest/facts.js` 每次出样本都跑两遍核对）。
- 存档里不存事实。

## 怎么取

```js
g.setTrace(true);        // 开；g.setTrace(false) 关，没取走的丢掉
g.step(0.1);
const rows = g.drainTrace();   // 取走攒着的，按 seq 从小到大
```

最多攒 20000 条，再多从最早的丢（只在一步开头丢）。演出每帧取一次就不会丢。

样本：`node playtest/facts.js [秒=120] [种子=7] [输出=dist/facts-sample.json]`，文件里 `head` 是回放要的输入（游戏提交号、引擎提交号、种子、步长、时长），`end` 是跑完的局面摘要，`count` 是各类条数，`facts` 是全部事实。

## 每条都有的

| 字段 | 意思 |
| --- | --- |
| `at` | 游戏时间，秒 |
| `seq` | 先后编号，一局里只增不减 |
| `by` | 直接原因：它是在办哪一条事实时发生的（那条的 `seq`）。顶层发生的没有这一项 |
| `type` | 哪一类，见下 |

没有值的字段不写。顺着 `by` 往上走到头，就是这条事实的来龙去脉；所有 `by` 等于某条 `seq` 的，是那条直接引出的。

单位的写法（`who`、`from`）：冒险者 `{vid}`，部下 `{uid}`，层主 `{uid, boss: true}`。`fi` 是第几层（从 0 起）。

## 三类新加的

### `tag`：一次层数变化

`fi`、`who`、`tag`（标签名）、`was`、`now`（前后几层）、`how`、`rid`（哪条反应改的，不是反应改的没有）。

| `how` | 意思 |
| --- | --- |
| `gain` | 获得（句子、技能、命中带来的；词条里的翻倍也算，等于再获得同样多层）。只有它会去查反应 |
| `take` | 减少，不查反应：消退、治疗清掉受伤、道具用掉 |
| `eat` | 反应消耗 |
| `add` | 反应增加 |
| `floor` | 反应保底（不足几层的补到几层） |
| `sub` | 反应减少 |
| `mul` | 反应翻倍 |

`was` 到 `now` 就是实际变化：到了上限没加上的不记。从开局记起，把每个单位每个标签的 `tag` 事实依次套上去，得到的就是当前层数。

单位倒下、离场时标签清空，记一条 `tags_clear`（`fi`、`who`、`why`），不逐个标签记。

### `react`：一条反应

反应开始时记下，办完补全。它引出的层数变化、命中、别的反应，`by` 都指着它。

| 字段 | 意思 |
| --- | --- |
| `fi`、`who` | 哪一层，在谁身上 |
| `rid` | 哪条反应 |
| `keep` | 期间有效的那四条（不消耗标签） |
| `free` | 这次免耗（幻术师领域）：该做的照做，标签没被消耗 |
| `spared` | 消耗被挡下了 |
| `eaten` | 实际消耗 `{tag, n}`；没消耗的没有这一项 |
| `n` | 这条反应直接造成的伤害合计 |

免耗和实耗的分辨：`free: true` 的反应下面没有 `how: "eat"` 的 `tag`，也没有 `eaten`。

### `ev`：规则里的一件事

`ev`（进层 `enter`、攻击、施法、获得标签、倒下、登场……；12-17 加了免死 `second`、骨盾被打破 `ward_break`、反应免耗发生 `free`、部下或层主受到普通攻击 `struck`，`free` 的 `tag` 是反应名、`elem` 是本来要消耗的标签）、`fi`、`who`、`from`（谁引起的）、`item`、`elem`、`tag`、`as_if`（“视为”触发的）、`depth`（连锁第几层）。听到这件事的句子做的事，`by` 指着它。

### `say`：一句话发动（2026-12-20，逐事件溯源）

谁的哪一句、哪个槽引出了后面的事。它引出的命中、层数变化、反应，`by` 都指着它（或指着它引出的那条）。什么都没引出的不记。

| `via` | 意思 | 字段 |
| --- | --- | --- |
| `pulse` | 道具的固有效果出手 | `from: {item}`、`si`（第几格） |
| `attack` | 普通攻击（部下、层主、冒险者） | `from` |
| `say` | 固定句（道具、部下、层主、冒险者职业听到事件） | `from`、`si`、`when`（听到的事件） |
| `line` | 词条句（随机槽） | `from`、`k`（第几句，从 0 起）、`who`（在谁身上发动） |
| `act` | 职业固有槽 | `from`、`id`（槽名）、`when` |
| `skill` | 玩家技能 | `id`、`slot` |

`from` 的写法：冒险者 `{vid}`，部下 `{uid}`，层主 `{uid, boss: true}`，道具 `{item}`。

查一次命中是谁打的：从那条 `hit` 顺着 `by` 往上，碰到的第一条 `say` 就是。样本（种子 7 十分钟）里 1900 次命中都走得到；获得标签的 1474 条里只有 18 条到不了，是毒按拍发作引出的流血。

## 原样抄来的效果消息

给界面的效果消息（`drainFx`）每条也记一份，字段不变，多了 `at`、`seq`、`by`。常用的：

| `type` | 意思 | 字段 |
| --- | --- | --- |
| `party`、`party_stop` | 一队来客到、走 | `id`、`n`、`raid`、`gained`、`held` |
| `hit` | 命中 | `fi`、`vid` 或 `to`、`elem`、`n`、`src`、`uid`、`si` |
| `mob_atk`、`boss_atk`、`v_atk` | 部下、层主、冒险者出手 | `fi`、`uid`、`vid`、`n` |
| `pulse`、`skip` | 道具发动、没发动 | `fi`、`si`、`uid`、`vid` |
| `cast`、`boss_skill` | 技能 | `fi`、`id`、`slot`、`uid` |
| `pickup` | 冒险者捡起掉落 | `fi`、`vid`、`n` |
| `down`、`escape`、`revive` | 下层、逃脱、复活 | `fi`、`vid`、`uid` |
| `second` | 部下免死（巫妖领域），不算倒下 | `fi`、`uid` |
| `ward_on`、`ward` | 部下获得骨盾；骨盾挡下伤害（`broke` 是打破了） | `fi`、`uid`、`n`、`broke` |
| `recite` | 重演一只部下的登场句（不发登场事件） | `fi`、`uid` |
| `eat` | 引毒（女巫）：按层数多打一下，然后拿走 `n` 层，不算反应 | `fi`、`tag`、`n`、`who` |
| `seal`、`unseal` | 封蜡瓶：这次获得先封存；到下一层解封，照常算一次获得 | `fi`、`vid`、`tag`、`n` |
| `settle` | 一个冒险者结算 | `fi`、`vid`、`kind`、`end`、`gained`、`pile`、`mult` |
| `levelup`、`goal`、`feat`、`heat_open`、`pack_drop` | 升级、目标、解锁、热度、宝箱 | 见样本 |

`react` 类的效果消息不抄（上面那条 `react` 事实已经有了）。

## 例子：层主施法引出毒油

样本（种子 7）里的一段，省掉了 `at`、`fi`：

```
seq 73         ev cast      who 层主 uid 5
seq 74  by 73  tag oil 0→1 gain          who vid 2
seq 75  by 73  react toxic_oil  eaten {oil,1}
seq 76  by 75  tag oil 1→0 eat           rid toxic_oil
seq 77  by 75  tag poison 1→2 mul        rid toxic_oil
seq 78  by 75  react bleed               毒涨了以后再查到的
seq 81  by 73  ev react  tag toxic_oil   给听“发生反应”的句子
```

丢包到拾取：`react` `rid: "drop_loot"` 之后，同一层的 `pickup` 就是谁捡走了（`core/tests/trace.rs` 最后一条）。

## 还没有的

- 消退（`take`）没有来源，本来就是按时间走的。
- 收编以后的部下 `uid` 和当冒险者时的 `vid` 之间的对应，事实里不记；局面里部下的 `visitor_id` 有。

- 开局时来客身上自带的负重直接写进局面，不记 `tag`（第一条 `tag` 的 `was` 就是它）。
- 每层的战报汇总（每分钟几次反应、各反应占多少伤害）没做，要的话从 `react` 的 `n` 自己加。
