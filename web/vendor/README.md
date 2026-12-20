# 第三方运行库

不走 npm 构建，原样拷进来，`web/build.py` 打包时嵌进页面（#139 第 3 步，设计者 12-14 定用 Preact + htm）。

| 文件 | 来源 | 许可 |
|---|---|---|
| `htm-preact.umd.js` | npm `htm@3.1.1` 的 `preact/standalone.umd.js`（htm 加它自带的一份 Preact 10，带 hooks），全局名 `htmPreact` | htm：Apache-2.0（`LICENSE-htm`）；Preact：MIT（`LICENSE-preact`） |

升级：`npm pack htm@<版本>`，拷 `package/preact/standalone.umd.js` 过来，改上表的版本号，跑 `node playtest/kit-check.js`。

## 交互状态机

`engine-machine.rs` 是引擎 `src/kernel/machine.rs` 的拷贝，和 `core/Cargo.toml` 依赖的那版引擎（0.12.0 起带这个模块）逐字相同；`node playtest/engine-vendor.js` 核对，自动检查也跑，引擎升版本后用 `--write` 重拷。牌桌与 Lab 共用这一份，单独编成一个小的 WebAssembly，避免构建依赖同级目录。联调时设置 `TOWER_ENGINE_DIR` 使用指定引擎源码。更新快照后运行状态机及牌桌用例。
