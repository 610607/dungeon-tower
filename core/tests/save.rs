//! 存档（#180）：引擎的存档信封；金币涨过定点上限照常往返；读不成给原因。
use tower::fx::fx;
use tower::game::Game;
use tower::state::SAVE_VERSION;

const DATA: &str = include_str!("../../content/tower.json");

#[test]
fn content_version_matches_save_version() {
    let v: serde_json::Value = serde_json::from_str(DATA).unwrap();
    assert_eq!(
        v["version"].as_u64(),
        Some(SAVE_VERSION as u64),
        "改了存档结构：两处一起加一"
    );
}

#[test]
fn round_trip_with_gold_past_the_fixed_point_cap() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    for _ in 0..2000 {
        g.step(fx(0.1));
    }
    for _ in 0..50 {
        g.s.magic += fx(9.0e14);
        g.s.total_magic += fx(9.0e14);
    }
    let raw = g.export_save();
    assert!(raw.contains("\"format\":\"tower-save\""));
    let mut h = Game::from_json(DATA, 1).unwrap();
    let now = g.s.last_seen;
    assert_eq!(h.try_load_save(&raw, now), Ok(()));
    assert_eq!(h.s.magic, g.s.magic);
    assert!(h.s.magic > fx(9.0e14));
    assert_eq!(h.export_save(), raw);
}

#[test]
fn unreadable_saves_say_why() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let raw = g.export_save();
    let old = raw.replace(
        &format!("\"version\":{SAVE_VERSION}"),
        &format!("\"version\":{}", SAVE_VERSION - 1),
    );
    assert_eq!(g.try_load_save(&old, fx(0.0)), Err("err.save.too_old"));
    assert_eq!(
        g.try_load_save(r#"{"S":{"version":19}}"#, fx(0.0)),
        Err("err.save.too_old")
    );
    assert_eq!(
        g.try_load_save("not json", fx(0.0)),
        Err("err.save.unreadable")
    );
    let tampered = raw.replacen("\"seed\":7", "\"seed\":8", 1);
    assert_ne!(tampered, raw);
    assert_eq!(
        g.try_load_save(&tampered, fx(0.0)),
        Err("err.save.checksum")
    );
}
