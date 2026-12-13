//! 开局和 engine.js 一样：同一个种子，Rust 的局面 JSON 和 JS 的 createGame(...).state 逐项相同
//! （lastSeen 是墙上时间，不比）。要本机有 node；没有就跳过。

mod common;

use common::{diff, root};
use serde_json::Value;
use std::process::Command;

const JS: &str = r#"
const fs=require("fs"),path=require("path");
const root=process.argv[1];
const DATA=JSON.parse(fs.readFileSync(path.join(root,"content/tower.json"),"utf8"));
const {createGame}=require(path.join(root,"web/engine.js"));
const g=createGame(DATA,null,{seed:+process.argv[2]});
const s=g.state; delete s.lastSeen;
process.stdout.write(JSON.stringify(s));
"#;

fn js_state(seed: u32) -> Option<Value> {
    let out = Command::new("node")
        .arg("-e")
        .arg(JS)
        .arg(root())
        .arg(seed.to_string())
        .output()
        .ok()?;
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    Some(serde_json::from_slice(&out.stdout).unwrap())
}

#[test]
fn start_matches_js() {
    let json = std::fs::read_to_string(root().join("content/tower.json")).unwrap();
    for seed in [1u32, 7, 12345, 4000000000] {
        let Some(js) = js_state(seed) else {
            eprintln!("没有 node，跳过");
            return;
        };
        let g = tower::Game::from_json(&json, seed).unwrap();
        let mut rs = serde_json::to_value(&g.s).unwrap();
        rs.as_object_mut().unwrap().remove("lastSeen");
        if let Some(d) = diff(&rs, &js, "S") {
            panic!("种子 {seed}：{d}");
        }
    }
}

const JS_RUN: &str = r#"
const fs=require("fs"),path=require("path");
const root=process.argv[1];
const DATA=JSON.parse(fs.readFileSync(path.join(root,"content/tower.json"),"utf8"));
const {createGame}=require(path.join(root,"web/engine.js"));
const g=createGame(DATA,null,{seed:+process.argv[2]});
const act=require(path.join(root,"playtest/policy.js"))(g,DATA);
const mins=+process.argv[3];
for(let t=0;t<mins*600;t++){g.step(0.1);g.drainFx();if(t%150===0)act();}
process.stdout.write(g.exportSave());
"#;

/// 跑了一阵的 JS 存档读进 Rust 局面再写出来，一项不丢、一项不多。
#[test]
fn save_roundtrips() {
    for (seed, mins) in [(7u32, 240), (3, 600)] {
        let out = match Command::new("node")
            .arg("-e")
            .arg(JS_RUN)
            .arg(root())
            .arg(seed.to_string())
            .arg(mins.to_string())
            .output()
        {
            Ok(o) => o,
            Err(_) => return,
        };
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        let v: Value = serde_json::from_slice(&out.stdout).unwrap();
        let js = v["S"].clone();
        let s: tower::state::State =
            serde_json::from_value(js.clone()).unwrap_or_else(|e| panic!("种子 {seed}：{e}"));
        let rs = serde_json::to_value(&s).unwrap();
        if let Some(d) = diff(&rs, &js, "S") {
            panic!("种子 {seed} {mins} 分钟：{d}");
        }
    }
}
