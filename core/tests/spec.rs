//! 无惩罚重配（#235）：草稿不影响战斗，退点带走断开的节点，点数守恒，应用和换回只换加点。
use tower::fx::{fx, Fx};
use tower::game::Game;

const DATA: &str = include_str!("../../content/tower.json");

fn game() -> (Game, u32) {
    let mut g = Game::from_json(DATA, 7).unwrap();
    for _ in 0..300 {
        g.step(fx(0.1));
    }
    let uid = g.s.bosses[0].uid;
    g.s.bosses[0].lv = fx(12.0);
    (g, uid as u32)
}
fn n(v: &serde_json::Value) -> f64 {
    v.as_f64().unwrap()
}

#[test]
fn draft_does_not_touch_the_fight_until_applied() {
    let (mut g, uid) = game();
    let uid = uid as _;
    let before = g.export_save();
    let hp = g.boss_max(&g.s.bosses[0]).hp;
    assert_eq!(g.spec_add(uid, "pow")["ok"], true);
    assert_eq!(g.spec_add(uid, "hp")["ok"], true);
    // 草稿开着：加点没生效
    assert_eq!(g.boss_max(&g.s.bosses[0]).hp, hp);
    assert!(g.spec_cancel(uid));
    assert_eq!(g.export_save(), before, "取消以后和没动过一样");
}

#[test]
fn removing_a_point_drops_what_hung_on_it_and_points_add_up() {
    let (mut g, uid) = game();
    let uid = uid as _;
    let total = n(&g.spec_view(uid)["total"]);
    for id in ["pow", "pow", "cd", "skill2", "hp"] {
        assert_eq!(g.spec_add(uid, id)["ok"], true, "{id}");
    }
    assert_eq!(n(&g.spec_view(uid)["left"]), total - 5.0);
    // 没点前置的加不上
    assert_eq!(g.spec_add(uid, "revive")["why"], "req");
    // 技能强度 2→1：第二技能要 2 级，跟着退；冷却要 1 级，留着
    let pre = g.spec_sub_preview(uid, "pow");
    let out = g.spec_sub(uid, "pow");
    assert_eq!(pre, out, "预览和真退说的一样");
    assert_eq!(
        out["dropped"],
        serde_json::json!([{ "id": "skill2", "lv": 1.0 }])
    );
    assert_eq!(n(&out["refund"]), 2.0);
    assert_eq!(n(&g.spec_view(uid)["left"]), total - 3.0);
    // 撤销回到退之前
    assert!(g.spec_undo(uid));
    assert_eq!(n(&g.spec_view(uid)["left"]), total - 5.0);
    // 全退以后点数全回来，等级不变
    assert!(g.spec_clear(uid));
    assert_eq!(n(&g.spec_view(uid)["left"]), total);
    assert_eq!(g.s.bosses[0].lv, fx(12.0));
}

#[test]
fn apply_takes_effect_at_once_and_swap_brings_the_last_set_back() {
    let (mut g, uid) = game();
    let uid = uid as _;
    let hp0 = g.boss_max(&g.s.bosses[0]).hp;
    g.s.bosses[0].hp = hp0 / fx(2.0);
    g.s.bosses[0].revive = Fx::ZERO;
    let cd = g.s.bosses[0].cd;
    g.spec_add(uid, "hp");
    g.spec_add(uid, "hp");
    assert!(g.spec_apply(uid));
    let hp1 = g.boss_max(&g.s.bosses[0]).hp;
    assert!(hp1 > hp0);
    assert_eq!(g.s.bosses[0].hp, hp1 / fx(2.0), "生命上限变了保留生命比例");
    assert_eq!(g.s.bosses[0].cd, cd, "不重置冷却");
    // 同一套再应用一次：局面不变
    let snap = g.export_save();
    assert!(g.spec_apply(uid));
    g.spec_add(uid, "pow");
    g.spec_sub(uid, "pow");
    assert!(g.spec_apply(uid));
    assert_eq!(g.export_save(), snap);
    // 换回、再换回
    assert!(g.spec_swap(uid));
    assert_eq!(g.boss_max(&g.s.bosses[0]).hp, hp0);
    assert_eq!(g.s.bosses[0].hp, hp0 / fx(2.0));
    assert!(g.spec_swap(uid));
    assert_eq!(g.export_save(), snap, "换回再换回，和原来一样");
}

// ---------- 死神的十个节点：每个一条 ----------
use tower::fight::{Ev, Unit};
use tower::id::Id;
use tower::state::tag;

/// 死神守第一层，至少两名冒险者在场，身上清空；撤掉道具；只点亮给的节点。
fn shade(nodes: &[&str]) -> (Game, Vec<usize>, u32) {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let here = loop {
        g.step(fx(0.1));
        let here = g.here(0);
        if here.len() >= 2 {
            break here;
        }
    };
    let uid = g.s.floors[0].boss.unwrap();
    let b = g.s.bosses.iter_mut().find(|x| x.uid == uid).unwrap();
    b.id = Id::of("shade");
    b.lv = fx(20.0);
    b.revive = Fx::ZERO;
    b.hp = fx(1.0e6);
    let mut t = tower::id::IdMap::default();
    for n in nodes {
        t.insert(Id::of(n), Fx::ONE);
    }
    b.tal = Some(t);
    g.s.floors[0].items.iter_mut().for_each(|m| *m = None);
    g.s.floors[0].souls = Fx::ZERO;
    g.s.floors[0].loot = Fx::ZERO;
    for &vi in &here {
        let v = &mut g.s.visitors[vi];
        v.st = Default::default();
        v.hp_max = fx(1.0e6);
        v.hp = fx(1.0e6);
        v.sp_max = fx(1.0e6);
        v.sp = fx(1.0e6);
    }
    g.set_trace(true);
    (g, here, uid as u32)
}
fn ev(g: &mut Game, name: &str, u: Unit, tag: Option<&str>) {
    g.emit(
        Id::of(name),
        Ev {
            u: Some(u),
            tag: tag.map(Id::of),
            ..Ev::at(0)
        },
    );
}
fn fear(g: &Game, vi: usize) -> Fx {
    g.layers(Unit::V(vi), tag::FEAR)
}
/// 同一段输入，点亮和没点亮各跑一遍。
fn both(node: &str, f: impl Fn(&mut Game, &[usize], u32) -> Vec<Fx>) -> (Vec<Fx>, Vec<Fx>) {
    let (mut a, ha, ua) = shade(&[]);
    let (mut b, hb, ub) = shade(&[node]);
    (f(&mut a, &ha, ua), f(&mut b, &hb, ub))
}

#[test]
fn chase_hits_the_weakest_after_a_cast() {
    let (off, on) = both("chase", |g, h, uid| {
        g.s.visitors[h[1]].hp = fx(4.0e5);
        ev(g, "cast", Unit::Boss(uid as _), None);
        vec![g.s.visitors[h[0]].hp, g.s.visitors[h[1]].hp]
    });
    assert_eq!(off[0], on[0], "生命比例高的不挨这一下");
    assert!(on[1] < off[1], "生命比例最低的多挨一下：{:?} {:?}", off, on);
}

#[test]
fn knell_settles_souls_at_the_first_minion_down_only() {
    let (off, on) = both("knell", |g, h, _| {
        let m = g.live_mobs(0)[0];
        g.s.floors[0].souls = fx(2.0);
        ev(g, "down", Unit::Mob(m), None);
        let first = (g.s.floors[0].souls, fear(g, h[0]));
        g.s.floors[0].souls = fx(2.0);
        ev(g, "down", Unit::Mob(m), None);
        vec![first.0, first.1, g.s.floors[0].souls, fear(g, h[0])]
    });
    assert_eq!(off, vec![fx(2.0), Fx::ZERO, fx(2.0), Fx::ZERO]);
    assert_eq!(on[0], Fx::ZERO, "第一次倒下：残魂当场结算");
    assert!(on[1] > Fx::ZERO);
    assert_eq!(on[2], fx(2.0), "第二次倒下不再提前结算");
    assert_eq!(on[3], on[1]);
}

#[test]
fn hellfire_adds_fear_to_the_burning() {
    let (off, on) = both("hellfire", |g, h, uid| {
        let p = g.pw();
        g.gain(Unit::V(h[0]), tag::BURN, fx(2.0), p, 0);
        ev(g, "cast", Unit::Boss(uid as _), None);
        vec![fear(g, h[0]), fear(g, h[1])]
    });
    assert_eq!(on[1], off[1], "没燃烧的不多");
    assert!(on[0] > off[0], "燃烧的多挨惊恐：{off:?} {on:?}");
}

#[test]
fn hoard_scares_whoever_picks_up_loot() {
    let (off, on) = both("hoard", |g, h, _| {
        ev(g, "pickup", Unit::V(h[0]), None);
        vec![fear(g, h[0]), fear(g, h[1])]
    });
    assert_eq!(off, vec![Fx::ZERO, Fx::ZERO]);
    assert_eq!(on, vec![fx(2.0), Fx::ZERO]);
}

#[test]
fn chill_holds_fear_for_two_beats() {
    let (off, on) = both("chill", |g, h, uid| {
        // 层主先躺下，不再加惊恐；只看消退
        g.s.bosses
            .iter_mut()
            .find(|b| b.uid == uid as tower::state::Uid)
            .unwrap()
            .cd = fx(1.0e6);
        let p = g.pw();
        g.gain(Unit::V(h[0]), tag::FEAR, fx(6.0), p, 0);
        g.gain(Unit::V(h[0]), tag::ICE, Fx::ONE, p, 0);
        let mut out = vec![];
        for _ in 0..4 {
            g.beat(0);
            out.push(fear(g, h[0]));
        }
        out
    });
    assert!(off[1] < fx(6.0), "没点亮：两拍里已经在消退 {off:?}");
    assert_eq!(on[0], fx(6.0), "点亮：头两拍不消退 {on:?}");
    assert_eq!(on[1], fx(6.0));
    assert!(on[3] < fx(6.0), "两拍以后照常消退 {on:?}");
}

#[test]
fn usher_scares_the_one_nearest_the_door_when_a_minion_rises() {
    let (off, on) = both("usher", |g, h, _| {
        let m = g.live_mobs(0)[0];
        g.s.visitors[h[1]].door = fx(0.5);
        ev(g, "rise", Unit::Mob(m), None);
        vec![fear(g, h[0]), fear(g, h[1])]
    });
    assert_eq!(off, vec![Fx::ZERO, Fx::ZERO]);
    assert_eq!(on, vec![Fx::ZERO, fx(2.0)]);
}

#[test]
fn reave_leaves_a_soul_the_first_time_each_adventurer_is_unnerved() {
    let (off, on) = both("reave", |g, h, _| {
        let p = g.pw();
        let mut out = vec![];
        for &vi in &[h[0], h[0], h[1]] {
            g.gain(Unit::V(vi), tag::HURT, Fx::ONE, p, 0);
            g.gain(Unit::V(vi), tag::FEAR, Fx::ONE, p, 0);
            out.push(g.s.floors[0].souls);
            // 破胆是期间有效的：先让它断开，再成立一次
            g.shed(Unit::V(vi), tag::FEAR, fx(10.0), 0);
        }
        out
    });
    assert_eq!(off, vec![Fx::ZERO, Fx::ZERO, Fx::ZERO]);
    assert_eq!(on, vec![Fx::ONE, Fx::ONE, fx(2.0)], "每人只留一次");
}

#[test]
fn echo_costs_morale_when_fear_fades_on_the_hurt() {
    let (off, on) = both("echo", |g, h, _| {
        let p = g.pw();
        g.gain(Unit::V(h[0]), tag::HURT, Fx::ONE, p, 0);
        let sp = (g.s.visitors[h[0]].sp, g.s.visitors[h[1]].sp);
        ev(g, "fade", Unit::V(h[0]), Some("fear"));
        ev(g, "fade", Unit::V(h[1]), Some("fear"));
        // 反应消耗不是自然消退：不发 fade，这里只验 fade 这件事
        vec![sp.0 - g.s.visitors[h[0]].sp, sp.1 - g.s.visitors[h[1]].sp]
    });
    assert_eq!(off, vec![Fx::ZERO, Fx::ZERO]);
    assert!(on[0] > Fx::ZERO, "受伤的损失士气");
    assert_eq!(on[1], Fx::ZERO, "没受伤的不损失");
}

#[test]
fn doubt_passes_half_the_fear_once_and_it_does_not_bounce() {
    let (off, on) = both("doubt", |g, h, _| {
        let p = g.pw();
        for &vi in h.iter().take(2) {
            g.s.visitors[vi].st.set(tag::LADEN, Fx::ONE);
        }
        g.gain(Unit::V(h[0]), tag::FEAR, fx(2.0), p, 0);
        let a = (fear(g, h[0]), fear(g, h[1]));
        g.gain(Unit::V(h[0]), tag::FEAR, Fx::ONE, p, 0);
        vec![a.0, a.1, fear(g, h[0]), fear(g, h[1])]
    });
    assert_eq!(off, vec![fx(2.0), Fx::ZERO, fx(3.0), Fx::ZERO]);
    assert_eq!(
        on[..2],
        [Fx::ONE, Fx::ONE],
        "一半转给另一人；转来的不再转回"
    );
    assert_eq!(on[2..], [fx(2.0), Fx::ONE], "只在第一次");
}

#[test]
fn funeral_carries_unsettled_souls_down_as_own_fear() {
    let (off, on) = both("funeral", |g, h, _| {
        // 底下再接一层空的
        let mut below = g.s.floors[0].clone();
        below.boss = None;
        below.mobs.iter_mut().for_each(|m| *m = None);
        g.s.floors.push(below);
        g.s.floors[0].souls = fx(3.0);
        ev(g, "leave", Unit::V(h[0]), None);
        let left = g.s.floors[0].souls;
        let carried = g.s.visitors[h[0]].souls.unwrap_or(Fx::ZERO);
        g.s.visitors[h[0]].fi = 1;
        g.enter_floor(h[0], 1);
        vec![
            left,
            carried,
            fear(g, h[0]),
            g.s.visitors[h[0]].souls.unwrap_or(Fx::ZERO),
        ]
    });
    assert_eq!(off, vec![fx(3.0), Fx::ZERO, Fx::ZERO, Fx::ZERO]);
    assert_eq!(on[0], Fx::ZERO, "本层的残魂被带走");
    assert_eq!(on[1], fx(3.0));
    assert!(on[2] > Fx::ZERO, "到了下一层变成自己的惊恐");
    assert_eq!(on[3], Fx::ZERO);
}
