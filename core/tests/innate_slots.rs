//! 职业固有槽（docs/design/72-innate-slots.md 甲）：掩护、嘲讽、盯高血量按槽判断，不认职业名。
use tower::fight::Unit;
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;
use tower::state::tag;

const DATA: &str = include_str!("../../content/tower.json");
const Z: Fx = Fx::ZERO;

/// 第一层两名不同队的冒险者：第一个换成 `guard` 职业，第二个携宝。部下马上出手一次。
fn covers(guard: &str) -> usize {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let here = loop {
        g.step(fx(0.1));
        let here = g.fighters(0);
        if here.len() >= 2 {
            break here;
        }
    };
    for (n, &vi) in here.iter().enumerate() {
        let v = &mut g.s.visitors[vi];
        v.st = Default::default();
        v.lines.clear();
        v.hp_max = fx(1.0e6);
        v.hp = fx(1.0e6);
        v.sp_max = fx(1.0e6);
        v.sp = fx(1.0e6);
        v.atk_t = fx(1.0e6);
        v.covered = false;
        // 各自一队：以前只护同队
        v.party = 9000 + n as u32;
        v.kind = Id::of(if n == 0 { guard } else { "novice" });
        v.st.flag(tag::LADEN, n == 1);
    }
    let ms = g.live_mobs(0);
    assert!(!ms.is_empty(), "第一层有部下");
    for (n, m) in ms.into_iter().enumerate() {
        let m = g.mob_mut(m).unwrap();
        m.lines.clear();
        m.atk_t = if n == 0 { Z } else { fx(1.0e6) };
    }
    g.drain_fx();
    g.step(fx(0.05));
    g.drain_fx().iter().filter(|f| f["type"] == "cover").count()
}

#[test]
fn knight_covers_any_laden_ally_on_the_floor() {
    assert_eq!(covers("knight"), 1, "散客骑士也护携宝的路人，每层一次");
}

#[test]
fn cover_follows_the_slot_not_the_job_name() {
    assert_eq!(covers("templar"), 0, "圣殿骑士没有掩护槽");
    assert_eq!(covers("novice"), 0);
}

#[test]
fn passive_slots_are_in_the_job_table() {
    let d: serde_json::Value = serde_json::from_str(DATA).unwrap();
    let has = |kind: &str, op: &str| {
        d["kinds"]
            .as_array()
            .unwrap()
            .iter()
            .find(|k| k["id"] == kind)
            .unwrap()["act"]
            .as_array()
            .unwrap()
            .iter()
            .any(|a| a["do"].as_array().unwrap().iter().any(|o| !o[op].is_null()))
    };
    assert!(has("knight", "taunt") && has("knight", "cover"));
    assert!(has("bounty", "aim"));
    assert!(!has("templar", "cover"));
    for k in d["kinds"].as_array().unwrap() {
        assert!(
            k["taunt"].is_null() && k["aim"].is_null(),
            "职业表不再留开关"
        );
    }
    for p in d["personas"].as_array().unwrap() {
        for f in ["aim", "heal", "strip", "fear_x", "door_hurt", "door_only"] {
            assert!(p[f].is_null(), "性格只管移动：{f}");
        }
    }
}
