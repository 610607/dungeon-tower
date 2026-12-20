# 第三方运行库

不走 npm 构建，原样拷进来，`web/build.py` 打包时嵌进页面（#139 第 3 步，设计者 12-14 定用 Preact + htm）。

| 文件 | 来源 | 许可 |
|---|---|---|
| `htm-preact.umd.js` | npm `htm@3.1.1` 的 `preact/standalone.umd.js`（htm 加它自带的一份 Preact 10，带 hooks），全局名 `htmPreact` | htm：Apache-2.0（`LICENSE-htm`）；Preact：MIT（`LICENSE-preact`） |

升级：`npm pack htm@<版本>`，拷 `package/preact/standalone.umd.js` 过来，改上表的版本号，跑 `node playtest/kit-check.js`。

## 交互状态机

`engine-machine.rs` 是引擎提交 `0540c4d` 中 `src/kernel/machine.rs` 的源码快照。当前游戏锁定的引擎版本尚未带此模块。牌桌与 Lab 共用这一份，避免构建依赖同级目录。联调时设置 `TOWER_ENGINE_DIR` 使用指定引擎源码。更新快照后运行状态机及牌桌用例。
