//! 挂机跑一段，打出摘要：cargo run --profile fast --example idle -- [种子] [局内分钟] [bot]
//! 第三个参数写 bot 就让机器人（tower::bot）照 policy.js 操作。
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let seed: u32 = a.get(1).and_then(|x| x.parse().ok()).unwrap_or(7);
    let min: usize = a.get(2).and_then(|x| x.parse().ok()).unwrap_or(120);
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap();
    let json = std::fs::read_to_string(root.join("content/tower.json")).unwrap();
    let mut g = tower::Game::from_json(&json, seed).unwrap();
    let mut bot = (a.get(3).map(String::as_str) == Some("bot")).then(tower::bot::Bot::new);
    let t0 = std::time::Instant::now();
    for t in 0..min * 600 {
        g.step(tower::fx::fx(0.1));
        g.drain_fx();
        if let Some(b) = bot.as_mut().filter(|_| t % 150 == 0) {
            b.act(&mut g);
        }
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
    println!(
        "地区 {} 开了 {:?} 讨平 {:?} 层数 {} 道具 {} 部下 {} 首领 {} 符文 {} 天赋 {:?}",
        s.region,
        s.open,
        s.cleared,
        s.floors.len(),
        s.items.len(),
        s.mobs.len(),
        s.bosses.len(),
        s.glyphs.len(),
        s.runes
    );
    println!("事件 {:?}", s.ev_n);
}
