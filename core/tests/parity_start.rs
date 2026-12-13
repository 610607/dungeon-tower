//! 开局和 engine.js 一样：同一个种子，Rust 的局面 JSON 和 JS 的 createGame(...).state 逐项相同
//! （lastSeen 是墙上时间，不比）。要本机有 node；没有就跳过。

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

fn root() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .to_path_buf()
}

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

/// 找第一处不同，报路径。键两边都看；值为 null 和没有这个键算一样。
fn diff(a: &Value, b: &Value, at: &str) -> Option<String> {
    match (a, b) {
        (Value::Object(x), Value::Object(y)) => {
            for k in x.keys().chain(y.keys()) {
                let p = format!("{at}.{k}");
                match (x.get(k), y.get(k)) {
                    (Some(u), Some(v)) => {
                        if let Some(d) = diff(u, v, &p) {
                            return Some(d);
                        }
                    }
                    // JS 的 null 和没有这一项读起来一样（都走 ?? 和 ||），Rust 都是 None
                    (None, Some(Value::Null)) | (Some(Value::Null), None) => {}
                    (u, v) => return Some(format!("{p}: rust {u:?} / js {v:?}")),
                }
            }
            None
        }
        (Value::Array(x), Value::Array(y)) if x.len() == y.len() => x
            .iter()
            .zip(y)
            .enumerate()
            .find_map(|(i, (u, v))| diff(u, v, &format!("{at}[{i}]"))),
        (Value::Number(x), Value::Number(y)) if x.as_f64() == y.as_f64() => None,
        _ if a == b => None,
        _ => Some(format!("{at}: rust {a} / js {b}")),
    }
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
