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
    // 只看反应本身：撤掉部下和道具，免得它们的句子掺进来。
    g.s.floors[0].mobs.iter_mut().for_each(|m| *m = None);
    g.s.floors[0].items.iter_mut().for_each(|m| *m = None);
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

/// 幻术师的层：引燃第一次不消耗，油留下；毒油也是第一次，把毒翻到 6；火毒都过线，接出毒爆，
/// 毒爆也是第一次，毒留着。一条反应不在自己加的层数上重复，所以引燃只发生一次。
#[test]
fn illusionist_floor_keeps_the_oil_for_toxic_oil_then_blasts() {
    let (mut g, u) = with_guest(Some("doppel"));
    let n = |g: &Game| ["ignite", "toxic_oil", "plague_blast"].map(|id| fired(g, id));
    let was = n(&g);
    g.gain(u, tag::OIL, Fx::ONE, Fx::ONE, 0);
    assert_eq!(layers(&g, u), [1, 5, 6]);
    let now = n(&g);
    assert_eq!(
        [now[0] - was[0], now[1] - was[1], now[2] - was[2]],
        [1, 1, 1]
    );
    // 第二个来客（这里还是同一个人再沾一次）：这一层的首次机会用掉了，引燃照常耗油。
    g.gain(u, tag::OIL, Fx::ONE, Fx::ONE, 0);
    assert_eq!(
        g.layers(u, tag::OIL).to_i64(),
        1,
        "油已经在身上，没有实际增加"
    );
}

/// 免耗的丢包：财宝留在身上，地上不多出来；照常消耗时落地的正好是交出来的。
#[test]
fn a_free_drop_does_not_copy_the_loot() {
    for (boss, on_floor, on_guest) in [(Some("doppel"), 0, 2), (None, 2, 0)] {
        let (mut g, u) = with_guest(boss);
        let was = g.s.floors[0].loot;
        g.gain(u, tag::LADEN, fx(2.0), Fx::ONE, 0);
        g.gain(u, tag::FEAR, fx(5.0), Fx::ONE, 0);
        assert_eq!((g.s.floors[0].loot - was).to_i64(), on_floor, "{boss:?}");
        assert_eq!(g.layers(u, tag::LADEN).to_i64(), on_guest, "{boss:?}");
        assert_eq!(g.layers(u, tag::FEAR).to_i64(), 2, "惊恐照减三层");
    }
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
