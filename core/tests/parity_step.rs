//! 同一个种子，Rust 和 engine.js 每走一段比一次整份局面，要逐项相同：
//! 只挂机一组，机器人操作（playtest/policy.js 和它的写回 `tower::bot`）一组。
//! 要本机有 node；没有就跳过。

mod common;

use common::{diff, root};
use serde_json::Value;
use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};

const JS: &str = r#"
const fs=require("fs"),path=require("path");
const root=process.argv[1];
const DATA=JSON.parse(fs.readFileSync(path.join(root,"content/tower.json"),"utf8"));
const {createGame}=require(path.join(root,"web/engine.js"));
const g=createGame(DATA,null,{seed:+process.argv[2]});
const steps=+process.argv[3], every=+process.argv[4];
const act=process.argv[5]==="1"?require(path.join(root,"playtest/policy.js"))(g,DATA):null;
for(let t=1;t<=steps;t++){g.step(0.1);g.drainFx();if(act&&(t-1)%150===0)act();if(t%every===0){const s=g.state;const l=s.lastSeen;delete s.lastSeen;process.stdout.write(JSON.stringify(s)+"\n");s.lastSeen=l;}}
"#;

/// 走 `steps` 步（每步 0.1 局内秒），每 `every` 步比一次。
fn run(seed: u32, steps: usize, every: usize, bot: bool) {
    let mut child = match Command::new("node")
        .arg("-e")
        .arg(JS)
        .arg(root())
        .arg(seed.to_string())
        .arg(steps.to_string())
        .arg(every.to_string())
        .arg(if bot { "1" } else { "0" })
        .stdout(Stdio::piped())
        .spawn()
    {
        Ok(c) => c,
        Err(_) => {
            eprintln!("没有 node，跳过");
            return;
        }
    };
    let out = BufReader::new(child.stdout.take().unwrap());
    let json = std::fs::read_to_string(root().join("content/tower.json")).unwrap();
    let mut g = tower::Game::from_json(&json, seed).unwrap();
    let mut b = bot.then(tower::bot::Bot::new);
    let mut t = 0;
    for line in out.lines() {
        let js: Value = serde_json::from_str(&line.unwrap()).unwrap();
        for _ in 0..every {
            g.step(0.1);
            g.drain_fx();
            if let Some(b) = b.as_mut().filter(|_| t % 150 == 0) {
                b.act(&mut g);
            }
            t += 1;
        }
        let mut rs = serde_json::to_value(&g.s).unwrap();
        rs.as_object_mut().unwrap().remove("lastSeen");
        if let Some(d) = diff(&rs, &js, "S") {
            let _ = child.kill();
            panic!(
                "种子 {seed}，第 {t} 步（局内 {:.1} 秒）：{d}",
                t as f64 * 0.1
            );
        }
    }
    assert_eq!(t, steps, "JS 那边没跑完");
}

#[test]
fn idle_matches_js() {
    for seed in [7u32, 1, 12345] {
        // 两个钟头（局内），每 10 秒比一次
        run(seed, 72000, 100, false);
    }
}

#[test]
fn bot_matches_js() {
    for seed in [7u32, 1, 12345] {
        // 两个钟头（局内），每分钟比一次
        run(seed, 72000, 600, true);
    }
}

#[test]
fn long_runs() {
    // 长局只在本机按需跑：TOWER_LONG=分钟
    if let Some(m) = std::env::var("TOWER_LONG")
        .ok()
        .and_then(|x| x.parse::<usize>().ok())
    {
        run(3, m * 600, 6000, false);
        run(3, m * 600, 6000, true);
    }
}
