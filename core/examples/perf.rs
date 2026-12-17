//! 性能读数（#235 第 5 步）：后期存档上量在线推进、同时施加、长离线。
//!   cargo run --release --example perf
//! 读 web/preview/late.save。数写进 docs/design/35-perf.md。
use serde_json::Value;
use std::collections::HashMap;
use std::time::Instant;
use tower::fight::Unit;
use tower::fx::{fx, Fx};
use tower::state::tag;
use tower::Game;

fn root() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .to_path_buf()
}
fn late() -> Game {
    let json = std::fs::read_to_string(root().join("content/tower.json")).unwrap();
    let raw = std::fs::read_to_string(root().join("web/preview/late.save")).unwrap();
    let mut g = Game::from_json(&json, 1).unwrap();
    assert!(g.load_save(&raw, Fx::ZERO), "读不回 late.save");
    g.s.catch_up = None;
    g
}
fn peak_mb() -> f64 {
    std::fs::read_to_string("/proc/self/status")
        .ok()
        .and_then(|s| {
            s.lines()
                .find(|l| l.starts_with("VmHWM"))
                .and_then(|l| l.split_whitespace().nth(1)?.parse::<f64>().ok())
        })
        .map_or(0.0, |kb| kb / 1024.0)
}
/// 一批事实里：最长的因果链（顺着 by 往上数）、一条顶层事实带出的最多条数。
fn chains(rows: &[Value]) -> (usize, usize) {
    let mut depth: HashMap<u64, usize> = HashMap::new();
    let mut top: HashMap<u64, u64> = HashMap::new();
    let mut fan: HashMap<u64, usize> = HashMap::new();
    let mut deepest = 0;
    for r in rows {
        let seq = r["seq"].as_u64().unwrap();
        let (d, t) = match r["by"].as_u64() {
            Some(by) => (
                depth.get(&by).copied().unwrap_or(0) + 1,
                top.get(&by).copied().unwrap_or(by),
            ),
            None => (0, seq),
        };
        depth.insert(seq, d);
        top.insert(seq, t);
        *fan.entry(t).or_default() += 1;
        deepest = deepest.max(d);
    }
    (deepest, fan.values().copied().max().unwrap_or(0))
}

fn main() {
    let dt = fx(0.1);

    // ---- 一、在线推进一小时 ----
    let mut g = late();
    let floors = g.s.floors.len();
    let cut0 = g.s.chain_cut.unwrap_or(Fx::ZERO);
    let t0 = Instant::now();
    let mut worst = 0u128;
    for _ in 0..36_000 {
        let t = Instant::now();
        g.step(dt);
        worst = worst.max(t.elapsed().as_micros());
        g.drain_fx();
    }
    let el = t0.elapsed().as_secs_f64();
    println!(
        "在线一小时（{floors} 层）：{el:.2} 秒，每秒 {:.0} 步，最慢一步 {:.2} 毫秒，连锁截断 {} 次",
        36_000.0 / el,
        worst as f64 / 1000.0,
        (g.s.chain_cut.unwrap_or(Fx::ZERO) - cut0).to_i64()
    );

    // ---- 二、开着事实记录的十分钟：连锁多长、一件事带出多少 ----
    g.set_trace(true);
    let t0 = Instant::now();
    let (mut n, mut deep, mut wide, mut most) = (0usize, 0, 0, 0usize);
    for _ in 0..6_000 {
        g.step(dt);
        g.drain_fx();
        let rows = g.drain_trace();
        let (d, w) = chains(&rows);
        n += rows.len();
        most = most.max(rows.len());
        deep = deep.max(d);
        wide = wide.max(w);
    }
    let el2 = t0.elapsed().as_secs_f64();
    g.set_trace(false);
    println!(
        "开事实记录十分钟：{el2:.2} 秒（不开约 {:.2} 秒），共 {n} 条，一步最多 {most} 条，因果链最长 {deep} 环，一件事最多带出 {wide} 条",
        el / 6.0
    );

    // ---- 三、同时施加：一层所有来客同一刻沾油再点火 ----
    let mut g = late();
    let who = loop {
        g.step(dt);
        let fi = (0..g.s.floors.len())
            .max_by_key(|&fi| g.here(fi).len())
            .unwrap();
        if g.here(fi).len() >= 6 {
            break (fi, g.here(fi));
        }
        assert!(g.s.time < fx(1e7), "等不到六个人同层");
    };
    g.drain_fx();
    g.set_trace(true);
    g.drain_trace();
    let p = g.pw();
    let t0 = Instant::now();
    for &vi in &who.1 {
        g.gain(Unit::V(vi), tag::OIL, fx(3.0), p, who.0);
    }
    for &vi in &who.1 {
        g.gain(Unit::V(vi), tag::BURN, fx(3.0), p, who.0);
    }
    let us = t0.elapsed().as_micros();
    let rows = g.drain_trace();
    let (d, w) = chains(&rows);
    let rx = rows.iter().filter(|r| r["type"] == "react").count();
    println!(
        "同时施加（{} 人各沾油 3、燃烧 3）：{:.2} 毫秒（开着记录），{} 条事实，其中反应 {rx} 条，因果链最长 {d} 环，一次施加最多带出 {w} 条",
        who.1.len(),
        us as f64 / 1000.0,
        rows.len()
    );

    // ---- 四、长离线：离开 8 小时、24 小时 ----
    for hours in [8.0, 24.0] {
        let mut g = late();
        g.s.last_seen = Fx::from_f64(1.0e12);
        let raw = g.export_save();
        let json = std::fs::read_to_string(root().join("content/tower.json")).unwrap();
        let mut h = Game::from_json(&json, 2).unwrap();
        h.try_load_save_with(&raw, Fx::from_f64(1.0e12 + hours * 3_600_000.0), true)
            .unwrap();
        let sim = h.s.catch_up.unwrap_or(Fx::ZERO).to_f64();
        let t0 = Instant::now();
        let (mut slices, mut worst) = (0, 0u128);
        loop {
            let t = Instant::now();
            let left = h.catch_up(fx(60.0));
            worst = worst.max(t.elapsed().as_millis());
            slices += 1;
            if left <= Fx::ZERO {
                break;
            }
        }
        println!(
            "离开 {hours} 小时：推进 {:.1} 小时游戏时间，{:.2} 秒，分 {slices} 段，最慢一段（60 秒游戏时间）{worst} 毫秒",
            sim / 3600.0,
            t0.elapsed().as_secs_f64()
        );
    }
    println!("峰值内存 {:.0} MB", peak_mb());
}
