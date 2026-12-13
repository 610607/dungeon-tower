# engine.js 写回 Rust：已写回表

`core/` 是 tower 的 Rust 核心。2026-12-13 换芯：网页和 node 都跑 Rust（编成 WebAssembly，`web/core.js` 是垫片），`web/engine.js` 删了，规则只改 `core/`。

| engine.js 的部分 | Rust |
|---|---|
| 开局、内容表、存档字段 | `state.rs`、`data.rs`、`game.rs` |
| 战斗：出手、句子、反应、连锁、倒下、捕获 | `fight.rs` |
| 整座塔：来客、结算、悬赏升降、讨伐、换区、功能解锁 | `tower.rs` |
| 开宝箱、符文、合成、上阵、首领喂养、天赋树、自动化 | `grow.rs` |
| 机器人（`playtest/policy.js`） | `bot.rs` |
| 其余按钮、读档和离线收益、按名字调用的命令入口 `cmd` | `act.rs` |
| 界面用的查询（战力、上限、价格、概率、指标……） | `view.rs`（`Game::query`） |
| 给网页的接口：开局、推进、局面、效果、命令、查询、存读档 | `wasm.rs` |
| `Math.pow` | `jsmath.rs`（照 V8 的 fdlibm） |

还没写回：部队名册（`mob_roster`）和小怪经验（`mob_xp_on`），数据里都关着，代码里是 `todo!`。

## 换芯时怎么对的

换芯前每一步都和 engine.js 同种子逐项对照（开局、挂机、机器人、乱点每个按钮、存档互读、离线，`core/tests/parity_*.rs`，见 PR 7–9）；
换芯时再用 `playtest/swap.test.js` 把界面会调的所有命令和查询经垫片问一遍，3 个种子各 1 小时、种子 3 跑 15 小时，局面和结果逐项一致。
这些对照测试跟 engine.js 一起删了（在 PR 历史里），换成 `playtest/golden.test.js`：同一串操作每分钟的局面和结果算指纹，和 `playtest/golden.json` 比。有意改玩法、改数值时指纹会变，确认后 `GOLDEN_BLESS=1 node --test playtest/golden.test.js` 重记，合并请求里写明为什么变。

## 垫片

- 界面照旧 `G.xxx(...)`、读 `G.state`。命令走 Rust 的 `cmd`，算数的查询走 `query`，只是查找的（按 uid 找、在哪一格）在垫片里对着局面找。
- 推进先攒着，读局面、查询、操作时一次推完。局面每次只拿变了的部分（实体列表只拿变了的那几个），并进原来的对象，界面拿着的对象一直有效；从局面里拿掉的对象不再更新。
- 网页里局面最多 50 毫秒并一次（`createGame(..., { lag: 50 })`），操作以后马上并。查询在局面没动时用上次的答案。
- 测试和调试要直接改局面：`G.edit(s => { ... })`，改完整份写回 Rust。直接改 `G.state` 不会生效。
- 帧耗时：`node web/scripts/perf-late.js`（后期局面，CPU 降速 4 倍）。
