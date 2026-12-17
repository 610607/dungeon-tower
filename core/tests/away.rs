//! 离线推进（#235）：照在线规则真推进；连续在线和中途离线是同一条路；装不下的宝箱待领。
use serde_json::Value;
use tower::fx::{fx, Fx};
use tower::game::Game;

const DATA: &str = include_str!("../../content/tower.json");
const T0: f64 = 1.0e12;

fn new_game(seed: u32) -> Game {
    Game::from_json(DATA, seed).unwrap()
}
fn run(g: &mut Game, steps: u32) {
    for _ in 0..steps {
        g.step(fx(0.1));
    }
}
/// 存档，隔 `away_s` 秒再读回来。
fn save_and_come_back(g: &mut Game, seed: u32, away_s: f64, defer: bool) -> Game {
    g.s.last_seen = Fx::from_f64(T0);
    let raw = g.export_save();
    let mut h = new_game(seed + 100);
    assert_eq!(
        h.try_load_save_with(&raw, Fx::from_f64(T0 + away_s * 1000.0), defer),
        Ok(())
    );
    h
}
/// 比局面：不看“上次在线”和回归报告。
fn state(g: &Game) -> String {
    let mut v: Value = serde_json::to_value(&g.s).unwrap();
    let o = v.as_object_mut().unwrap();
    o.remove("lastSeen");
    o.remove("offline");
    v.to_string()
}

#[test]
fn offline_is_the_same_road_as_staying_online() {
    // 一直在线 700 秒
    let mut a = new_game(21);
    run(&mut a, 7000);
    // 在线 400 秒，存档，离开 2400 秒（离线倍率 25% × 时间倍率 0.5 = 推进 300 秒）
    let mut b = new_game(21);
    run(&mut b, 4000);
    assert_eq!(b.offline_rate(), fx(0.25), "这条用例按 25% 写的");
    assert_eq!(
        b.db.c.balance.time_scale,
        Some(fx(0.5)),
        "这条用例按时间倍率 0.5 写的"
    );
    let mut b = save_and_come_back(&mut b, 21, 2400.0, false);
    b.drain_fx();
    a.drain_fx();
    assert_eq!(state(&a), state(&b));
    let o = b.s.offline.clone().unwrap();
    assert_eq!(o["secs"], 2400.0);
    assert_eq!(o["sim"], 300.0);
    // 之后接着在线，还是同一条路
    run(&mut a, 1000);
    run(&mut b, 1000);
    assert_eq!(state(&a), state(&b));
}

#[test]
fn catching_up_in_pieces_ends_where_one_go_ends() {
    let mut g = new_game(5);
    run(&mut g, 3000);
    let mut once = save_and_come_back(&mut g, 5, 4800.0, false);
    let mut bits = save_and_come_back(&mut g, 5, 4800.0, true);
    assert_eq!(bits.s.catch_up, Some(fx(600.0)), "先只记下要推进多久");
    assert!(bits.s.offline.is_none());
    let mut calls = 0;
    while bits.catch_up(fx(37.0)) > Fx::ZERO {
        calls += 1;
        // 中途存档再读（没再离开）：接着推，不丢
        if calls == 5 {
            bits = save_and_come_back(&mut bits, 5, 0.0, true);
        }
    }
    assert!(calls > 10);
    once.drain_fx();
    bits.drain_fx();
    assert_eq!(state(&once), state(&bits));
    assert_eq!(once.s.offline, bits.s.offline);
}

#[test]
fn the_report_counts_what_really_happened() {
    let mut g = new_game(9);
    run(&mut g, 3000);
    let (m0, s0, l0) = (g.s.total_magic, g.s.parties_stopped, g.s.parties_lost);
    let h = save_and_come_back(&mut g, 9, 4.0 * 3600.0, false);
    let o = h.s.offline.clone().unwrap();
    assert_eq!(o["sim"], 1800.0);
    assert_eq!(
        serde_json::to_value(h.s.total_magic - m0).unwrap(),
        o["gain"]
    );
    assert_eq!(o["stopped"], serde_json::json!(h.s.parties_stopped - s0));
    assert_eq!(o["lost"], serde_json::json!(h.s.parties_lost - l0));
    assert!(
        h.s.parties_stopped + h.s.parties_lost > s0 + l0,
        "半小时里来过人"
    );
    assert!(o["stat"]
        .as_object()
        .unwrap()
        .keys()
        .any(|k| k.starts_with("end:")));
    // 离开不到一分钟：不推进
    let h = save_and_come_back(&mut g, 9, 30.0, false);
    assert!(h.s.offline.is_none());
    assert_eq!(h.s.time, g.s.time);
}

#[test]
fn chests_that_do_not_fit_wait_instead_of_being_lost() {
    let mut g = new_game(7);
    run(&mut g, 6000);
    assert!(!g.s.packs.is_empty(), "十分钟里应该掉过宝箱");
    // 把宝箱塞满再离开
    let cap = g.pack_cap().to_i64() as usize;
    let one = g.s.packs[0].clone();
    while g.s.packs.len() < cap {
        g.s.packs.push(one.clone());
    }
    let lost0 = g.s.packs_lost;
    let got0 = g.s.packs_got;
    let mut h = save_and_come_back(&mut g, 7, 8.0 * 3600.0, false);
    let o = h.s.offline.clone().unwrap();
    let pending = h.s.pack_pending.len();
    assert!(pending > 0, "一小时里打出来的宝箱记成待领");
    assert_eq!(h.s.packs_lost, lost0, "一个没丢");
    assert_eq!(o["pending"], pending as f64);
    assert_eq!(
        Fx::from(pending as u32),
        h.s.packs_got - got0 - (Fx::from(h.s.packs.len() as u32) - Fx::from(cap as u32))
    );
    // 在线时腾出空位，待领的补进来
    h.s.packs.truncate(cap - 2);
    run(&mut h, 3);
    assert_eq!(h.s.packs.len(), cap);
    assert_eq!(h.s.pack_pending.len(), pending - 2);
}
