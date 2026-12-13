# engine.js 写回 Rust：已写回表

`core/` 是 tower 的 Rust 核心。换芯之前 `web/engine.js` 说了算：玩法线改了下表里的函数，Rust 这边跟上，对照测试（`core/tests/parity_*.rs`）拿同一个种子比整份局面。

| engine.js 的部分 | Rust | 对照 |
|---|---|---|
| 开局、内容表、存档字段 | `state.rs`、`data.rs`、`game.rs` | `parity_start`：四个种子开局；JS 存档读进来再写出去一样 |
| 战斗：出手、句子、反应、连锁、倒下、捕获 | `fight.rs` | `parity_step` 挂机 |
| 整座塔：来客、结算、悬赏升降、讨伐、换区、功能解锁 | `tower.rs` | `parity_step` 挂机 |
| 开宝箱、符文、合成、上阵、首领喂养、天赋树、自动化 | `grow.rs` | `parity_step` 机器人 |
| 机器人（`playtest/policy.js`） | `bot.rs` | `parity_step` 机器人 |
| 其余按钮（分解、洗词条、重铸、提等级、扩格、首领天赋、形态、觉醒、牢房、追踪、各开关）、读档和离线收益、按名字调用的命令入口 `cmd` | `act.rs` | `parity_cmd`：机器人之外每次随手点几下，参数随机，成败也比；中途存档再读回 |
| `Math.pow` | `jsmath.rs`（照 V8 的 fdlibm） | 单元测试 |

还没写回：部队名册（`mob_roster`）和小怪经验（`mob_xp_on`），数据里都关着，代码里是 `todo!`；只给界面看的查询（`regionInfo`、`metrics` 的其余项等）在换芯时随垫片一起补。

长局在本机按需跑：`TOWER_LONG=分钟 cargo test --profile fast`（在 `core/`）。
