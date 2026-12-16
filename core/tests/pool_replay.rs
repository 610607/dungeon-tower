//! 反应结算的回放（#235 “一份油能做几件事”）：同一个来客带燃烧 2、中毒 3，再沾油。
//! 结算走引擎的标签池（`engine::rules::pool`），这里钉住现行规则下的结果。
use tower::fight::Unit;
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;
use tower::state::tag;

/// 走到第一层有来客在场，把他身上的状态清空。
fn with_guest(boss: Option<&str>) -> (Game, Unit) {
    let mut g = Game::from_json(include_str!("../../content/tower.json"), 7).unwrap();
    let vi = loop {
        g.step(fx(0.1));
        if let Some(&vi) = g.here(0).first() {
            break vi;
        }
    };
    if let Some(b) = boss {
        let uid = g.s.floors[0].boss.unwrap();
        g.s.bosses.iter_mut().find(|x| x.uid == uid).unwrap().id = Id::of(b);
    }
    g.s.floors[0].rx_seen.clear();
    let u = Unit::V(vi);
    g.s.visitors[vi].st = Default::default();
    g.s.visitors[vi].hp = fx(1e6);
    g.gain(u, tag::BURN, fx(2.0), Fx::ONE, 0);
    g.gain(u, tag::POISON, fx(3.0), Fx::ONE, 0);
    (g, u)
}

fn layers(g: &Game, u: Unit) -> [i64; 3] {
    [tag::OIL, tag::BURN, tag::POISON].map(|t| g.layers(u, t).to_i64())
}

fn fired(g: &Game, id: &str) -> i64 {
    let s = g.s.stat.as_ref().unwrap();
    s.get(&format!("rx:{id}")).map_or(0, |x| x.to_i64())
}

/// 普通楼层：引燃先用掉油，火到 5，毒还是 3，毒油没轮到。
#[test]
fn plain_floor_ignite_takes_the_oil() {
    let (mut g, u) = with_guest(None);
    let (ig, tx) = (fired(&g, "ignite"), fired(&g, "toxic_oil"));
    g.gain(u, tag::OIL, Fx::ONE, Fx::ONE, 0);
    assert_eq!(layers(&g, u), [0, 5, 3]);
    assert_eq!(fired(&g, "ignite") - ig, 1);
    assert_eq!(fired(&g, "toxic_oil") - tx, 0);
}

/// 幻术师的层：引燃第一次不消耗，但加出来的火马上又碰上油，引燃再发生一次，这次照常消耗。
/// 所以油还是没留给毒油（现行规则；总案设想的是油留下、毒翻到 6，要改规则再重记）。
#[test]
fn illusionist_floor_free_ignite_fires_again_on_its_own_fire() {
    let (mut g, u) = with_guest(Some("doppel"));
    let (ig, tx) = (fired(&g, "ignite"), fired(&g, "toxic_oil"));
    g.gain(u, tag::OIL, Fx::ONE, Fx::ONE, 0);
    assert_eq!(layers(&g, u), [0, 8, 3]);
    assert_eq!(fired(&g, "ignite") - ig, 2);
    assert_eq!(fired(&g, "toxic_oil") - tx, 0);
    assert_eq!(g.s.floors[0].rx_seen, [Id::of("ignite")]);
}

/// 到上限以后再加不算增加，不引出反应。
#[test]
fn gaining_at_the_cap_does_not_react() {
    let (mut g, u) = with_guest(None);
    g.gain(u, tag::BURN, fx(50.0), Fx::ONE, 0);
    let top = g.layers(u, tag::BURN);
    g.gain(u, tag::POISON, fx(50.0), Fx::ONE, 0);
    let pb = fired(&g, "plague_blast");
    assert!(top.to_i64() >= 5 && pb >= 1);
    g.gain(u, tag::BURN, fx(3.0), Fx::ONE, 0);
    assert_eq!(fired(&g, "plague_blast"), pb);
}
