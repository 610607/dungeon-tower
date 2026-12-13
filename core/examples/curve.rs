//! 挂机曲线：每局内半小时打一行（JSON），换定点前后对比用。
//! cargo run --profile fast --example curve -- [种子] [局内小时]
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let seed: u32 = a.get(1).and_then(|x| x.parse().ok()).unwrap_or(7);
    let hours: usize = a.get(2).and_then(|x| x.parse().ok()).unwrap_or(15);
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap();
    let json = std::fs::read_to_string(root.join("content/tower.json")).unwrap();
    let mut g = tower::Game::from_json(&json, seed).unwrap();
    let mut bot = tower::bot::Bot::new();
    for t in 0..hours * 36000 {
        g.step(tower::fx::fx(0.1));
        g.drain_fx();
        if t % 150 == 0 {
            bot.act(&mut g);
        }
        if (t + 1) % 18000 == 0 {
            let s = &g.s;
            println!(
                "{}",
                serde_json::json!({
                    "h": (t + 1) as f64 / 36000.0,
                    "magic": s.magic, "total": s.total_magic, "kills": s.kills,
                    "flees": s.flees, "escapes": s.escapes, "stopped": s.parties_stopped,
                    "lost": s.parties_lost, "region": s.region, "open": s.open.len(),
                    "floors": s.floors.len(), "items": s.items.len(), "mobs": s.mobs.len(),
                    "bosses": s.bosses.len(), "glyphs": s.glyphs.len(),
                })
            );
        }
    }
}
