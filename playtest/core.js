// node 里用 Rust 核心：编好 wasm（core/ 下 cargo build，已是最新时很快），载入垫片 web/core.js。
// const { createGame } = require("./core.js");  用法和原来的 engine.js 一样。
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "..");
const WASM = path.join(ROOT, "core/target/wasm32-unknown-unknown/release/tower.wasm");
if (!process.env.TOWER_NO_BUILD) execFileSync("cargo", ["build", "--quiet", "--release", "--target", "wasm32-unknown-unknown", "--lib"], { cwd: path.join(ROOT, "core"), stdio: "inherit" });
const core = require("../web/core.js");
core.initSync(fs.readFileSync(WASM));
module.exports = core;
