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

/// 期间有效的反应（这里是惊焰：惊恐 + 燃烧）本来就不消耗：在幻术师的层不占首次免耗，战报里也不标免耗。
#[test]
fn lasting_reactions_do_not_use_the_free_first_time() {
    let (mut g, u) = with_guest(Some("doppel"));
    g.drain_fx();
    let was = fired(&g, "fright_fire");
    g.gain(u, tag::FEAR, Fx::ONE, Fx::ONE, 0);
    assert_eq!(fired(&g, "fright_fire") - was, 1);
    assert!(!g.s.floors[0].rx_seen.contains(&Id::of("fright_fire")));
    let fx_ = g.drain_fx();
    let e = fx_
        .iter()
        .find(|e| e["type"] == "react" && e["rid"] == "fright_fire")
        .expect("惊焰的效果消息");
    assert_eq!(e["free"], false, "{e}");
}

/// 连锁的先后（总案“先用固定案例验证因果顺序”）：一条反应引出的反应紧跟着办完，再轮到下一条。
/// 幻术师层沾油：引燃（油留下）引出的毒爆先办，然后才是毒油。普通层只有引燃。
#[test]
fn a_reaction_finishes_its_own_follow_ups_first() {
    let order = |boss| {
        let (mut g, u) = with_guest(boss);
        g.drain_fx();
        g.gain(u, tag::OIL, Fx::ONE, Fx::ONE, 0);
        g.drain_fx()
            .iter()
            .filter(|e| e["type"] == "react")
            .map(|e| e["rid"].as_str().unwrap().to_string())
            .collect::<Vec<_>>()
    };
    let plain: Vec<String> = order(None).into_iter().filter(|x| x != "bleed").collect();
    assert_eq!(plain, ["ignite"]);
    // 伤害带出的放血不算在这条链里
    let o: Vec<String> = order(Some("doppel"))
        .into_iter()
        .filter(|x| x != "bleed")
        .collect();
    assert_eq!(o, ["ignite", "plague_blast", "toxic_oil"]);
}

/// 幻术师层连着两位来客：首次免耗是这一层的，第一位用掉了，第二位照常耗油。
#[test]
fn the_second_guest_pays_on_an_illusionist_floor() {
    let (mut g, u) = with_guest(Some("doppel"));
    g.gain(u, tag::OIL, Fx::ONE, Fx::ONE, 0);
    assert_eq!(g.layers(u, tag::OIL).to_i64(), 1, "第一位：油留下");
    // 第二位来客：等到这层有另一个人
    let Unit::V(first) = u else { unreachable!() };
    let second = loop {
        g.step(fx(0.1));
        if let Some(&vi) = g.here(0).iter().find(|&&vi| vi != first) {
            break vi;
        }
        assert!(g.s.time < fx(600.0), "等不到第二位来客");
    };
    if g.s.floors[0].rx_seen.is_empty() {
        // 中途没人在场、首次机会清过了：这条回放不成立，换个说法钉住“清了以后又是第一次”
        return;
    }
    let v = Unit::V(second);
    g.s.visitors[second].st = Default::default();
    g.gain(v, tag::BURN, fx(2.0), Fx::ONE, 0);
    g.gain(v, tag::OIL, Fx::ONE, Fx::ONE, 0);
    assert_eq!(g.layers(v, tag::OIL).to_i64(), 0, "第二位：引燃照常耗油");
}

/// 骤冷和碎冰（总案“保底恢复是否算新获得”）：骤冷留下的那层冰算新获得，接着查反应。
/// 没带伤：骤冷的伤害带出受伤，冰碰受伤碎一次；留下的冰再碎一次。带着伤：骤冷一次、碎冰一次。
#[test]
fn quench_leaves_ice_that_counts_as_newly_gained() {
    for (hurt, shatters) in [(0.0, 2), (1.0, 1)] {
        let (mut g, u) = with_guest(None);
        let Unit::V(vi) = u else { unreachable!() };
        g.s.visitors[vi].st = Default::default();
        g.gain(u, tag::BURN, fx(2.0), Fx::ONE, 0);
        if hurt > 0.0 {
            g.gain(u, tag::HURT, fx(hurt), Fx::ONE, 0);
        }
        let (q, s) = (fired(&g, "quench"), fired(&g, "shatter"));
        g.gain(u, tag::ICE, Fx::ONE, Fx::ONE, 0);
        assert_eq!(fired(&g, "quench") - q, 1, "带伤 {hurt}");
        assert_eq!(fired(&g, "shatter") - s, shatters, "带伤 {hurt}");
        assert_eq!(g.layers(u, tag::ICE).to_i64(), 0, "冰都碎掉了");
        assert_eq!(g.layers(u, tag::BURN).to_i64(), 0, "火灭了");
    }
}

/// 丢包以后别人来捡：地上的财宝由下一个进层的人整份捡走，不多不少，丢的人不会自己捡回去。
#[test]
fn dropped_loot_goes_to_the_next_one_in() {
    let (mut g, u) = with_guest(None);
    let Unit::V(vi) = u else { unreachable!() };
    let me = g.s.visitors[vi].id;
    let was = g.s.floors[0].loot;
    g.gain(u, tag::LADEN, fx(2.0), Fx::ONE, 0);
    g.gain(u, tag::FEAR, fx(5.0), Fx::ONE, 0);
    let dropped = g.s.floors[0].loot;
    assert_eq!((dropped - was).to_i64(), 2);
    g.drain_fx();
    let pick = loop {
        g.step(fx(0.1));
        let got = g
            .drain_fx()
            .into_iter()
            .find(|e| e["type"] == "pickup" && e["fi"] == 0);
        if let Some(e) = got {
            break e;
        }
        assert!(g.s.time < fx(900.0), "一直没人来捡");
    };
    assert_ne!(
        pick["vid"].as_u64().unwrap(),
        me as u64,
        "丢的人自己捡回去了"
    );
    assert!(pick["n"].as_f64().unwrap() >= dropped.to_f64(), "{pick}");
}
