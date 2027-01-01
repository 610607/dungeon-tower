//! tower 的规则，从 `web/engine.js` 写回 Rust（idle-prototype #653 起，本仓库 #5）。
//!
//! 先照抄 JS 的算法（数用 Fx），让同种子、同操作的参考轨迹两边逐项一致；对上以后再换成
//! 规则层的定点倍率。函数名和 JS 一一对应（驼峰换成下划线），方便对照。

#[macro_use]
pub mod id;
pub mod act;
pub mod away;
pub mod balance;
pub mod bot;
pub mod collections;
pub mod court;
pub mod data;
pub mod fight;
pub mod fx;
pub mod game;
pub mod gold;
pub mod grow;
pub mod line;
pub mod pool;
pub mod preset;
pub mod report;
mod reserve;
pub mod spec;
pub mod state;
pub mod terms;
pub mod tower;
pub mod trace;
pub mod util;
pub mod view;
mod visitors;
pub mod wasm;
pub mod workshop;

pub use game::Game;

mod card_work;
