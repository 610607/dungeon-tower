//! 档位（#15 T4、T5）：写血量时换档位标签，查档点按净变化报跨档，倒下、溃逃看档位标签。

fn game(tell: bool) -> tower::Game {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap();
    let mut c: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(root.join("content/tower.json")).unwrap())
            .unwrap();
    for t in c["tags"].as_array_mut().unwrap() {
        if t["id"] == "maimed" {
            t["tell"] = serde_json::json!(tell);
        }
    }
    let mut g = tower::Game::from_json(&c.to_string(), 7).unwrap();
    g.spawn_party(false);
    g
}

fn bands(g: &tower::Game) -> tower::fx::Fx {
    g.s.ev_n
        .as_ref()
        .and_then(|m| m.get(&tower::id::Id::of("band")).copied())
        .unwrap_or(tower::fx::Fx::ZERO)
}

#[test]
fn crossing_is_told_once_by_net_change() {
    let mut g = game(true);
    let mx = g.s.visitors[0].hp_max;
    // 掉到一半以下又回来：净变化没有，不报
    g.put(0, tower::fight::Pool::Hp, (mx * 0.4).round());
    g.put(0, tower::fight::Pool::Hp, mx);
    g.settle_bands();
    assert_eq!(bands(&g), 0.0);
    // 掉下去两次：报一次，标签挂上
    g.put(0, tower::fight::Pool::Hp, (mx * 0.4).round());
    g.put(0, tower::fight::Pool::Hp, (mx * 0.3).round());
    assert!(g.has(0, Some(&tower::data::Need::One("maimed".into()))));
    g.settle_bands();
    assert_eq!(bands(&g), 1.0);
}

#[test]
fn quiet_bands_still_swap_tags() {
    let mut g = game(false);
    let mx = g.s.visitors[0].hp_max;
    g.put(0, tower::fight::Pool::Hp, (mx * 0.4).round());
    g.settle_bands();
    assert_eq!(bands(&g), 0.0);
    assert!(g.has(0, Some(&tower::data::Need::One("maimed".into()))));
    assert!(!g.is_dead(0));
    g.put(0, tower::fight::Pool::Hp, tower::fx::Fx::ZERO);
    assert!(g.is_dead(0));
}
