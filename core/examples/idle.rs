//! 挂机跑一段，打出摘要：cargo run --profile fast --example idle -- [种子] [局内分钟]
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let seed: u32 = a.get(1).and_then(|x| x.parse().ok()).unwrap_or(7);
    let min: usize = a.get(2).and_then(|x| x.parse().ok()).unwrap_or(120);
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap();
    let json = std::fs::read_to_string(root.join("content/tower.json")).unwrap();
    let mut g = tower::Game::from_json(&json, seed).unwrap();
    let t0 = std::time::Instant::now();
    for _ in 0..min * 600 {
        g.step(0.1);
        g.drain_fx();
    }
    let s = &g.s;
    println!(
        "{:?} 用时；魔力 {} 累计 {} 击倒 {} 吓跑 {} 逃走 {} 拦下 {} 失守 {} 宝箱 {} 悬赏 {:?}",
        t0.elapsed(),
        s.magic,
        s.total_magic,
        s.kills,
        s.flees,
        s.escapes,
        s.parties_stopped,
        s.parties_lost,
        s.packs.len(),
        s.heat
    );
    println!("事件 {:?}", s.ev_n);
}
