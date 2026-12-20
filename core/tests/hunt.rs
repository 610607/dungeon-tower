//! 固定一队两人，核对部分拦截、来源、首箱余量与快速全拦。
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::state::tag;

fn duo() -> Game {
    let mut g = Game::from_json(include_str!("../../content/tower.json"), 7).unwrap();
    g.s.parties.clear();
    g.s.visitors.clear();
    g.s.spawn_t = fx(6.);
    g.s.time = fx(10.);
    g.s.region = "trade".into();
    g.spawn_party(false);
    g.s.parties[0].vids.truncate(2);
    g.s.visitors.truncate(2);
    for (v, k) in g.s.visitors.iter_mut().zip(["merchant", "knight"]) {
        v.kind = k.into();
        v.state = "fight".into();
        v.entered = true;
        v.progress = Fx::ONE;
        v.hp = fx(9999.);
        v.hp_max = v.hp;
        v.atk_t = fx(30.);
    }
    g.s.visitors[0].st.set(tag::LADEN, Fx::ONE);
    g
}
#[test]
fn only_stopped_members_contribute_and_leftover_survives() {
    let mut g = duo();
    g.s.pack_t
        .get_or_insert_with(Default::default)
        .insert("trade".into(), fx(0.5));
    for (v, end) in g.s.visitors.iter_mut().zip(["dead", "escaped"]) {
        v.done = true;
        v.end = Some(end.to_string());
    }
    g.step(fx(0.1));
    let r = g.s.recent_parties.last().unwrap();
    assert!(!r.ok);
    assert_eq!(r.stopped, Fx::ONE);
    assert_eq!(r.credit, fx(0.8));
    let pk = g.s.packs.last().unwrap();
    assert_eq!(pk.source.unwrap(), "merchant");
    assert_eq!(g.s.contributions[&g.s.region].len(), 1);
    assert_eq!(g.s.contributions[&g.s.region][&pk.source.unwrap()], fx(0.3));
    let count = g.s.packs.len();
    g.step(fx(0.1));
    assert_eq!(count, g.s.packs.len());
}
#[test]
fn quick_full_stop_brings_next_party_forward() {
    let mut g = duo();
    for v in &mut g.s.visitors {
        v.done = true;
        v.end = Some("fled".to_string());
    }
    g.step(fx(0.1));
    let r = g.s.recent_parties.last().unwrap();
    assert!(r.ok);
    assert_eq!(r.credit, fx(2.6667));
    assert!(g.s.spawn_t < fx(2.));
}
#[test]
// 72-innate-slots 甲：不再只护同队，同层携宝的都护；每层一次不变。
fn cover_is_once_per_floor_and_needs_no_team() {
    for same in [false, true] {
        let mut g = duo();
        g.s.floors[0].boss = None;
        g.s.floors[0].items.fill(None);
        g.s.floors[0].mobs.fill(None);
        let mut mob = g.new_mob("skeleton", Fx::ZERO, vec![]);
        mob.hp = fx(100.);
        g.s.floors[0].mobs[0] = Some(mob.uid);
        g.s.mobs.push(mob);
        if !same {
            g.s.visitors[1].party += 1;
        }
        for _ in 0..2 {
            g.s.mobs.last_mut().unwrap().atk_t = Fx::ZERO;
            g.tick_floor(0, fx(0.1));
        }
        assert_eq!(
            g.drain_fx().iter().filter(|f| f["type"] == "cover").count(),
            1
        );
    }
}
