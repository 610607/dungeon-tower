//! 垃圾标记（#269）：标上、和锁定互斥、分解页“垃圾”一档只分标过的。
use serde_json::{json, Value};
use tower::fx::fx;
use tower::game::Game;

const DATA: &str = include_str!("../../content/tower.json");

fn cmd(g: &mut Game, name: &str, args: Value) -> Value {
    g.cmd(name, args.as_array().unwrap())
}

/// 推到仓库里有几件没上阵的道具。
fn loot(g: &mut Game) -> Vec<u64> {
    for _ in 0..200000 {
        let free: Vec<u64> =
            g.s.items
                .iter()
                .filter(|it| g.place_of("item", it.uid).is_none())
                .map(|it| it.uid as u64)
                .collect();
        if free.len() >= 3 {
            return free;
        }
        if !g.s.packs.is_empty() {
            cmd(g, "openPack", json!([]));
        }
        g.step(fx(0.1));
    }
    panic!("没开出道具");
}

#[test]
fn junk_tier_scraps_only_marked() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let free = loot(&mut g);
    let (a, b) = (free[0], free[1]);
    assert_eq!(
        g.query("scrapPreview", &[json!(-1), json!("all")])["n"],
        json!(0)
    );
    assert_eq!(cmd(&mut g, "junkItem", json!([a]))["ok"], json!(true));
    let pv = g.query("scrapPreview", &[json!(-1), json!("all")]);
    assert_eq!(pv["n"], json!(1));
    assert_eq!(pv["list"][0]["uid"], json!(a));
    // 锁定会取消垃圾，垃圾会解开锁定
    cmd(&mut g, "lockItem", json!([a]));
    assert_eq!(
        g.query("scrapPreview", &[json!(-1), json!("all")])["n"],
        json!(0)
    );
    cmd(&mut g, "junkItem", json!([a]));
    assert!(!g.s.items.iter().find(|x| x.uid as u64 == a).unwrap().lock);
    cmd(&mut g, "junkItem", json!([b]));
    let r = cmd(&mut g, "scrapAll", json!([-1, "all"]));
    assert_eq!(r["n"], json!(2));
    assert!(g
        .s
        .items
        .iter()
        .all(|x| x.uid as u64 != a && x.uid as u64 != b));
    assert!(g.s.items.iter().any(|x| x.uid as u64 == free[2]));
}
