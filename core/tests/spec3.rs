//! 炎魔、巫妖、幻术师的专精节点（#235，docs/design/25-lord-spec-3.md）：
//! 每个节点一条，同一段输入点亮和没点亮各跑一遍，只差这个节点该有的事。
use tower::fight::{Ev, Unit};
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;
use tower::state::{tag, Uid};

const DATA: &str = include_str!("../../content/tower.json");

/// 第一层换成这位层主，点亮这些节点；两只部下、至少两名冒险者在场，层主不自己出手。
fn lord(id: &str, nodes: &[&str]) -> (Game, Vec<usize>, Uid) {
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
    b.id = Id::of(id);
    b.lv = fx(20.0);
    b.revive = Fx::ZERO;
    b.hp = fx(1.0e6);
    b.cd = fx(1.0e6);
    b.atk_t = fx(1.0e6);
    b.st = Default::default();
    let mut t = tower::id::IdMap::default();
    for n in nodes {
        t.insert(Id::of(n), Fx::ONE);
    }
    b.tal = Some(t);
    g.s.floors[0].souls = Fx::ZERO;
    g.s.floors[0].loot = Fx::ZERO;
    g.s.floors[0].rx_seen.clear();
    for m in g.live_mobs(0) {
        let mx = g.hp_max_of(Unit::Mob(m));
        let m = g.mob_mut(m).unwrap();
        m.st = Default::default();
        m.hp = mx;
        m.atk_t = fx(1.0e6);
    }
    for &vi in &here {
        let v = &mut g.s.visitors[vi];
        v.st = Default::default();
        v.hp_max = fx(1.0e6);
        v.hp = fx(1.0e6);
        v.sp_max = fx(1.0e6);
        v.sp = fx(1.0e6);
        v.atk_t = fx(1.0e6);
    }
    // 只量专精：随机到的词条句不参与
    g.s.items.iter_mut().for_each(|x| x.lines.clear());
    g.s.mobs.iter_mut().for_each(|x| x.lines.clear());
    g.s.visitors.iter_mut().for_each(|x| x.lines.clear());
    g.drain_fx();
    (g, here, uid)
}
fn ev(g: &mut Game, name: &str, u: Unit, by: Option<Unit>, tag: Option<&str>) {
    g.emit(
        Id::of(name),
        Ev {
            u: Some(u),
            by,
            tag: tag.map(Id::of),
            ..Ev::at(0)
        },
    );
}
fn n(g: &Game, u: Unit, t: u32) -> Fx {
    g.layers(u, t)
}
fn add(g: &mut Game, u: Unit, t: u32, k: f64) {
    let p = g.pw();
    g.gain(u, t, fx(k), p, 0);
}
fn mobs(g: &Game) -> (Unit, Unit) {
    let l = g.live_mobs(0);
    (Unit::Mob(l[0]), Unit::Mob(l[1]))
}
fn id_of(u: Unit) -> Uid {
    match u {
        Unit::Mob(m) | Unit::Boss(m) => m,
        Unit::V(_) => unreachable!(),
    }
}
fn ward(g: &Game, u: Unit) -> Fx {
    g.mob_ref(id_of(u)).unwrap().ward.unwrap_or(Fx::ZERO)
}
fn count(fxs: &[serde_json::Value], ty: &str) -> usize {
    fxs.iter().filter(|x| x["type"] == ty).count()
}
/// 同一段输入，点亮和没点亮各跑一遍。
fn both(
    id: &str,
    node: &str,
    f: impl Fn(&mut Game, &[usize], Uid) -> Vec<Fx>,
) -> (Vec<Fx>, Vec<Fx>) {
    let (mut a, ha, ua) = lord(id, &[]);
    let (mut b, hb, ub) = lord(id, &[node]);
    (f(&mut a, &ha, ua), f(&mut b, &hb, ub))
}
const Z: Fx = Fx::ZERO;

// ---------- 炎魔 ----------

#[test]
fn bloodfire_burns_a_minion_when_it_rises() {
    let (off, on) = both("salamander", "bloodfire", |g, _, _| {
        let (a, b) = mobs(g);
        ev(g, "rise", a, None, None);
        vec![n(g, a, tag::BURN), n(g, b, tag::BURN)]
    });
    assert_eq!(off, vec![Z, Z]);
    assert!(on[0] > Z, "登场的那只获得燃烧");
    assert_eq!(on[1], Z);
}

#[test]
fn spark_burns_the_front_minion_on_ignite() {
    let (off, on) = both("salamander", "spark", |g, h, _| {
        let (a, b) = mobs(g);
        ev(g, "react", Unit::V(h[0]), None, Some("ignite"));
        let first = n(g, a, tag::BURN);
        ev(g, "react", Unit::V(h[0]), None, Some("slip"));
        vec![first, n(g, a, tag::BURN), n(g, b, tag::BURN)]
    });
    assert_eq!(off, vec![Z, Z, Z]);
    assert_eq!(on, vec![Fx::ONE, Fx::ONE, Z], "只认引燃，只给前位");
}

#[test]
fn legacy_hands_the_fallen_minions_burn_to_its_killer() {
    let (off, on) = both("salamander", "legacy", |g, h, _| {
        let (a, _) = mobs(g);
        add(g, a, tag::BURN, 4.0);
        g.unit_down(a, Some(Unit::V(h[0])), 0);
        vec![
            n(g, Unit::V(h[0]), tag::BURN),
            n(g, Unit::V(h[1]), tag::BURN),
        ]
    });
    assert_eq!(off, vec![Z, Z]);
    assert_eq!(on, vec![fx(4.0), Z]);
}

#[test]
fn afterglow_holds_minion_burn_after_someone_leaves() {
    let (off, on) = both("salamander", "afterglow", |g, h, _| {
        let (a, _) = mobs(g);
        add(g, a, tag::BURN, 6.0);
        ev(g, "leave", Unit::V(h[0]), None, None);
        let mut out = vec![];
        for _ in 0..5 {
            g.beat(0);
            out.push(n(g, a, tag::BURN));
        }
        out
    });
    assert!(off[2] < fx(6.0), "没点亮：三拍里已经在消退 {off:?}");
    assert_eq!(on[..3], [fx(6.0); 3], "点亮：三拍不消退 {on:?}");
    assert!(on[4] < fx(6.0), "之后照常消退 {on:?}");
}

#[test]
fn gale_adds_burn_to_the_oiled_before_the_blaze_lights_the_oil() {
    // 每一次给冒险者加燃烧记一步（层数会顶到上限，所以数步数）
    let (off, on) = both("salamander", "gale", |g, h, uid| {
        g.s.visitors[h[0]].st.set(tag::OIL, Fx::ONE);
        g.set_trace(true);
        ev(g, "cast", Unit::Boss(uid), None, None);
        let facts = g.drain_trace();
        let steps = |vi: usize| {
            let vid = g.s.visitors[vi].id;
            let k = facts
                .iter()
                .filter(|f| {
                    f["type"] == "tag"
                        && f["tag"] == "burn"
                        && f["how"] == "gain"
                        && f["who"]["vid"] == vid
                })
                .count();
            Fx::from(k as i32)
        };
        vec![steps(h[0]), steps(h[1])]
    });
    assert_eq!(on[1], off[1], "没带油的不多");
    assert_eq!(on[0], off[0] + Fx::ONE, "带油的多挨一次：{off:?} {on:?}");
}

#[test]
fn furnace_burns_the_lord_when_it_attacks() {
    let (off, on) = both("salamander", "furnace", |g, h, uid| {
        ev(g, "attack", Unit::V(h[0]), Some(Unit::Boss(uid)), None);
        let (a, _) = mobs(g);
        ev(g, "attack", Unit::V(h[0]), Some(a), None);
        vec![n(g, Unit::Boss(uid), tag::BURN)]
    });
    assert_eq!(off, vec![Z]);
    assert_eq!(on, vec![Fx::ONE], "部下攻击不算");
}

#[test]
fn cofire_shares_the_lords_burn_with_the_weakest_minion() {
    let (off, on) = both("salamander", "cofire", |g, _, uid| {
        let (a, b) = mobs(g);
        g.mob_mut(id_of(b)).unwrap().hp = Fx::ONE;
        add(g, Unit::Boss(uid), tag::BURN, 2.0);
        vec![n(g, a, tag::BURN), n(g, b, tag::BURN)]
    });
    assert_eq!(off, vec![Z, Z]);
    assert_eq!(on, vec![Z, Fx::ONE]);
}

#[test]
fn ash_heals_a_minion_when_its_burn_fades() {
    let (off, on) = both("salamander", "ash", |g, h, _| {
        let (a, _) = mobs(g);
        g.mob_mut(id_of(a)).unwrap().hp = Fx::ONE;
        ev(g, "fade", a, None, Some("burn"));
        ev(g, "fade", Unit::V(h[0]), None, Some("burn"));
        ev(g, "fade", a, None, Some("fear"));
        vec![g.hp_of(a), g.s.visitors[h[0]].hp]
    });
    assert_eq!(off[0], Fx::ONE);
    assert!(on[0] > Fx::ONE, "部下回复");
    assert_eq!(on[1], off[1], "冒险者不回复");
}

#[test]
fn sear_hurts_an_adventurer_when_burn_fades_and_adds_no_burn() {
    let (off, on) = both("salamander", "sear", |g, h, _| {
        let hp = g.s.visitors[h[0]].hp;
        ev(g, "fade", Unit::V(h[0]), None, Some("burn"));
        vec![hp - g.s.visitors[h[0]].hp, n(g, Unit::V(h[0]), tag::BURN)]
    });
    assert_eq!(off, vec![Z, Z]);
    assert!(on[0] > Z, "损失生命");
    assert_eq!(on[1], Z, "不把燃烧加回去");
}

#[test]
fn pyre_splits_the_fallen_minions_burn_and_shares_with_legacy() {
    let run = |nodes: &[&str]| {
        let (mut g, h, _) = lord("salamander", nodes);
        let (a, b) = mobs(&g);
        add(&mut g, a, tag::BURN, 5.0);
        g.unit_down(a, Some(Unit::V(h[0])), 0);
        vec![n(&g, b, tag::BURN), n(&g, Unit::V(h[0]), tag::BURN)]
    };
    assert_eq!(run(&[]), vec![Z, Z]);
    assert_eq!(run(&["pyre"]), vec![fx(5.0), Z], "全给其余部下");
    assert_eq!(
        run(&["pyre", "legacy"]),
        vec![fx(2.0), fx(3.0)],
        "祭火先分一半（向下取整），剩下的归遗焰"
    );
}

// ---------- 巫妖 ----------

#[test]
fn lich_wards_the_weakest_minion_when_nobody_is_down() {
    let (mut g, h, uid) = lord("lich", &[]);
    let (a, b) = mobs(&g);
    g.mob_mut(id_of(b)).unwrap().hp = fx(5.0);
    ev(&mut g, "cast", Unit::Boss(uid), None, None);
    assert_eq!(ward(&g, a), Z);
    let w = ward(&g, b);
    assert!(w > Z, "生命最低的部下获得骨盾");
    // 骨盾先挡：挡得住的不掉血；再施法不叠加
    ev(&mut g, "cast", Unit::Boss(uid), None, None);
    assert_eq!(ward(&g, b), w, "不叠加");
    g.harm(b, Fx::ONE, None, Some(Unit::V(h[0])), 0);
    assert_eq!(g.hp_of(b), fx(5.0));
    assert_eq!(ward(&g, b), w - Fx::ONE);
    // 打穿：剩下的才掉血
    g.harm(b, w + Fx::ONE, None, Some(Unit::V(h[0])), 0);
    assert_eq!(ward(&g, b), Z);
    assert_eq!(g.hp_of(b), fx(3.0));
}

#[test]
fn second_chance_is_not_a_fall_and_a_real_revive_resets_it() {
    let (mut g, h, _) = lord("lich", &[]);
    let (a, _) = mobs(&g);
    g.set_trace(true);
    add(&mut g, a, tag::POISON, 3.0);
    g.unit_down(a, Some(Unit::V(h[0])), 0);
    assert!(g.alive(a), "免死：还站着");
    assert_eq!(g.s.floors[0].downs, Z, "不算倒下");
    assert_eq!(n(&g, a, tag::POISON), fx(3.0), "标签还在");
    g.unit_down(a, Some(Unit::V(h[0])), 0);
    assert!(!g.alive(a), "第二次真的倒下");
    let facts = g.drain_trace();
    let evs = |k: &str| {
        facts
            .iter()
            .filter(|f| f["type"] == "ev" && f["ev"] == k)
            .count()
    };
    assert_eq!((evs("second"), evs("down"), evs("rise")), (1, 1, 0));
    g.raise_mob(0, Fx::ONE);
    assert!(g.alive(a));
    assert_eq!(n(&g, a, tag::POISON), Z, "复活清掉标签");
    let facts = g.drain_trace();
    assert_eq!(
        facts
            .iter()
            .filter(|f| f["type"] == "ev" && f["ev"] == "rise")
            .count(),
        1,
        "登场只发一次"
    );
    g.unit_down(a, None, 0);
    assert!(g.alive(a), "免死重置了");
}

#[test]
fn aegis_wards_a_minion_that_cheats_death() {
    let (off, on) = both("lich", "aegis", |g, h, _| {
        let (a, b) = mobs(g);
        g.unit_down(a, Some(Unit::V(h[0])), 0);
        vec![ward(g, a), ward(g, b)]
    });
    assert_eq!(off, vec![Z, Z]);
    assert!(on[0] > Z);
    assert_eq!(on[1], Z);
}

#[test]
fn lastfirst_raises_the_last_one_to_fall() {
    let (off, on) = both("lich", "lastfirst", |g, _, _| {
        let (a, b) = mobs(g);
        for u in [a, a, b, b] {
            g.unit_down(u, None, 0);
        }
        g.raise_mob(0, Fx::ONE);
        vec![Fx::from(g.alive(a) as i32), Fx::from(g.alive(b) as i32)]
    });
    assert_eq!(off, vec![Fx::ONE, Z], "默认按站位从前往后");
    assert_eq!(on, vec![Z, Fx::ONE], "后起：先救最后倒下的");
}

#[test]
fn shelter_wards_the_weakest_mate_when_a_minion_rises() {
    let (off, on) = both("lich", "shelter", |g, _, _| {
        let (a, b) = mobs(g);
        ev(g, "rise", a, None, None);
        vec![ward(g, a), ward(g, b)]
    });
    assert_eq!(off, vec![Z, Z]);
    assert_eq!(on[0], Z, "登场的那只自己不算");
    assert!(on[1] > Z);
}

/// 前位部下换成僵尸（登场句：全场中毒）。
fn zombie_front(g: &mut Game) -> Unit {
    let (a, _) = mobs(g);
    g.mob_mut(id_of(a)).unwrap().id = Id::of("zombie");
    a
}

#[test]
fn recite_replays_the_front_minions_rise_line_without_a_rise_event() {
    let (off, on) = both("lich", "recite", |g, h, uid| {
        zombie_front(g);
        g.set_trace(true);
        ev(g, "cast", Unit::Boss(uid), None, None);
        let rises = g
            .drain_trace()
            .iter()
            .filter(|f| f["type"] == "ev" && f["ev"] == "rise")
            .count();
        vec![n(g, Unit::V(h[0]), tag::POISON), Fx::from(rises as i32)]
    });
    assert_eq!(off, vec![Z, Z]);
    assert!(on[0] > Z, "登场句再触发一次");
    assert_eq!(on[1], Z, "不发登场事件");
}

#[test]
fn rot_poisons_whoever_forces_a_second_chance() {
    let (off, on) = both("lich", "rot", |g, h, _| {
        let (a, _) = mobs(g);
        g.unit_down(a, Some(Unit::V(h[0])), 0);
        vec![
            n(g, Unit::V(h[0]), tag::POISON),
            n(g, Unit::V(h[1]), tag::POISON),
        ]
    });
    assert_eq!(off, vec![Z, Z]);
    assert_eq!(on, vec![fx(2.0), Z]);
}

#[test]
fn stillbreath_holds_poison_when_a_minion_rises() {
    let (off, on) = both("lich", "stillbreath", |g, h, _| {
        let (a, _) = mobs(g);
        g.s.floors[0].items.iter_mut().for_each(|m| *m = None);
        add(g, Unit::V(h[0]), tag::POISON, 6.0);
        ev(g, "rise", a, None, None);
        let mut out = vec![];
        for _ in 0..4 {
            g.beat(0);
            out.push(n(g, Unit::V(h[0]), tag::POISON));
        }
        out
    });
    // 中毒每两拍消退一次；点亮以后头两拍那一次被跳过
    assert!(on[1] >= on[0], "点亮：头两拍不消退 {on:?}");
    assert!(on[1] > off[1], "比没点亮多留一层 {off:?} {on:?}");
    assert!(on[3] < on[1], "之后照常消退 {on:?}");
}

#[test]
fn cycle_wards_the_minion_that_rises() {
    let (off, on) = both("lich", "cycle", |g, _, _| {
        let (a, b) = mobs(g);
        g.unit_down(a, None, 0);
        g.unit_down(a, None, 0);
        g.raise_mob(0, Fx::ONE);
        vec![ward(g, a), ward(g, b)]
    });
    assert_eq!(off, vec![Z, Z]);
    assert!(on[0] > Z);
    assert_eq!(on[1], Z);
}

#[test]
fn riposte_costs_morale_when_a_ward_breaks() {
    let (off, on) = both("lich", "riposte", |g, h, _| {
        let (a, _) = mobs(g);
        g.mob_mut(id_of(a)).unwrap().ward = Some(fx(3.0));
        let sp = g.s.visitors[h[0]].sp;
        g.harm(a, Fx::ONE, None, Some(Unit::V(h[0])), 0);
        let mid = sp - g.s.visitors[h[0]].sp;
        g.harm(a, fx(5.0), None, Some(Unit::V(h[0])), 0);
        vec![
            mid,
            sp - g.s.visitors[h[0]].sp,
            n(g, Unit::V(h[0]), tag::FEAR),
        ]
    });
    assert_eq!(off, vec![Z, Z, Z]);
    assert_eq!(on[0], Z, "没打破不算");
    assert!(on[1] > Z, "打破的人损失士气");
    assert_eq!(on[2], Z, "不附带惊恐");
}

#[test]
fn lastword_recites_once_per_minion_when_it_really_falls() {
    let (off, on) = both("lich", "lastword", |g, h, _| {
        let a = zombie_front(g);
        g.unit_down(a, None, 0);
        let at_second = n(g, Unit::V(h[0]), tag::POISON);
        g.unit_down(a, None, 0);
        let first = n(g, Unit::V(h[0]), tag::POISON);
        // 拉起来再倒一次：这一阵不再触发（拉起来时僵尸自己的登场句照常）
        g.raise_mob(0, Fx::ONE);
        let risen = n(g, Unit::V(h[0]), tag::POISON);
        g.unit_down(a, None, 0);
        g.unit_down(a, None, 0);
        vec![at_second, first, n(g, Unit::V(h[0]), tag::POISON) - risen]
    });
    assert_eq!(off, vec![Z, Z, Z]);
    assert_eq!(on[0], Z, "免死不算倒下");
    assert!(on[1] > Z, "真正倒下：登场句触发一次");
    assert_eq!(on[2], Z, "每只每阵一次");
}

#[test]
fn wake_heals_the_others_when_a_minion_really_falls() {
    let (off, on) = both("lich", "wake", |g, _, _| {
        let (a, b) = mobs(g);
        g.mob_mut(id_of(b)).unwrap().hp = Fx::ONE;
        g.unit_down(a, None, 0);
        let at_second = g.hp_of(b);
        g.unit_down(a, None, 0);
        vec![at_second, g.hp_of(b)]
    });
    assert_eq!(off, vec![Fx::ONE, Fx::ONE]);
    assert_eq!(on[0], Fx::ONE, "免死不算");
    assert!(on[1] > Fx::ONE);
}

// ---------- 幻术师 ----------

/// 本层道具各出手几次，按出手的先后列格子下标。
fn pulses(g: &mut Game) -> Vec<i64> {
    g.drain_fx()
        .iter()
        .filter(|x| x["type"] == "hit" && x["src"] == "item")
        .map(|x| x["si"].as_i64().unwrap())
        .collect()
}
/// 两件不一样的道具：钉板、火盆。
fn two_items(g: &mut Game) {
    let l: Vec<Uid> = g.s.floors[0].items.iter().flatten().copied().collect();
    assert!(l.len() >= 2);
    g.item_mut(l[1]).unwrap().id = Id::of("brazier");
    for &u in &l {
        g.item_mut(u).unwrap().cd_t = Some(fx(1.0e6));
        g.item_mut(u).unwrap().lines.clear();
    }
}

#[test]
fn foreshadow_waits_for_a_reaction_before_casting() {
    let (off, on) = both("doppel", "foreshadow", |g, h, uid| {
        two_items(g);
        g.boss_mut(uid).unwrap().cd = Fx::ZERO;
        g.tick_floor(0, fx(0.01));
        let a = count(&g.drain_fx(), "boss_skill");
        // 冷却好了以后的一次反应
        g.s.visitors[h[0]].st.set(tag::OIL, Fx::ONE);
        add(g, Unit::V(h[0]), tag::ICE, 1.0);
        g.drain_fx();
        g.tick_floor(0, fx(0.01));
        let b = count(&g.drain_fx(), "boss_skill");
        g.tick_floor(0, fx(0.01));
        vec![
            Fx::from(a as i32),
            Fx::from(b as i32),
            Fx::from(count(&g.drain_fx(), "boss_skill") as i32),
        ]
    });
    assert_eq!(off[0], Fx::ONE, "没点亮：冷却好了就放");
    assert_eq!(on, vec![Z, Fx::ONE, Z], "点亮：等到反应才放，放完重新冷却");
}

#[test]
fn reverse_replays_items_back_to_front() {
    let (off, on) = both("doppel", "reverse", |g, h, uid| {
        two_items(g);
        g.s.visitors[h[1]].fi = 9; // 只留一名冒险者，顺序好认
        ev(g, "cast", Unit::Boss(uid), None, None);
        pulses(g).into_iter().map(Fx::from).collect()
    });
    assert_eq!(off.len(), 2);
    let mut r = off.clone();
    r.reverse();
    assert_eq!(on, r);
}

#[test]
fn solo_repeats_the_first_item() {
    let (off, on) = both("doppel", "solo", |g, h, uid| {
        two_items(g);
        g.s.visitors[h[1]].fi = 9;
        ev(g, "cast", Unit::Boss(uid), None, None);
        pulses(g).into_iter().map(Fx::from).collect()
    });
    assert_eq!(off.len(), 2);
    assert_eq!(on, vec![off[0], off[0]], "只出第一件，次数等于件数");
}

#[test]
fn focus_aims_the_whole_replay_at_the_one_nearest_the_door() {
    let (off, on) = both("doppel", "focus", |g, h, uid| {
        two_items(g);
        g.s.visitors[h[1]].door = fx(0.5);
        for &vi in h {
            g.s.visitors[vi].seen = None;
        }
        ev(g, "cast", Unit::Boss(uid), None, None);
        let seen = |g: &Game, vi: usize| {
            Fx::from(g.s.visitors[vi].seen.as_ref().map_or(0, |s| s.len()) as i32)
        };
        vec![seen(g, h[0]), seen(g, h[1])]
    });
    assert_eq!(off[0], off[1], "没点亮：每人一轮");
    assert!(off[0] > Z);
    assert_eq!(on[0], Z);
    assert_eq!(on[1], off[0] + off[1], "全打在离门最近的人身上");
}

/// 油遇到燃烧（引燃，消耗油）：返回还剩几层油。
fn ignite(g: &mut Game, vi: usize) -> Fx {
    g.s.visitors[vi].st.set(tag::OIL, Fx::ONE);
    add(g, Unit::V(vi), tag::BURN, 1.0);
    n(g, Unit::V(vi), tag::OIL)
}

#[test]
fn reserve_keeps_the_free_reaction_for_the_picked_tag() {
    let (off, on) = both("doppel", "reserve", |g, h, _| {
        // 骤冷（冰遇燃烧，消耗燃烧）：没选燃烧时不占免耗
        g.s.visitors[h[0]].st.set(tag::BURN, fx(2.0));
        add(g, Unit::V(h[0]), tag::ICE, 1.0);
        let burn = n(g, Unit::V(h[0]), tag::BURN);
        let oil = ignite(g, h[1]);
        // 改选燃烧：骤冷这一种还没免过，这次免耗
        vec![burn, oil]
    });
    assert_eq!(off, vec![fx(2.0), Fx::ONE], "没点亮：两种反应第一次都免耗");
    assert_eq!(on, vec![Z, Fx::ONE], "默认选油：骤冷照常消耗，引燃免耗");
    // 选了燃烧以后反过来
    let (mut g, h, uid) = lord("doppel", &["reserve"]);
    assert!(g.spec_pick(uid, "reserve", "burn"));
    assert!(!g.spec_pick(uid, "reserve", "fear"), "不在选项里的选不上");
    g.s.visitors[h[0]].st.set(tag::BURN, fx(2.0));
    add(&mut g, Unit::V(h[0]), tag::ICE, 1.0);
    assert_eq!(n(&g, Unit::V(h[0]), tag::BURN), fx(2.0), "骤冷免耗");
    assert_eq!(ignite(&mut g, h[1]), Z, "引燃照常消耗");
}

#[test]
fn double_gives_each_party_its_own_free_reaction() {
    let (off, on) = both("doppel", "double", |g, h, _| {
        g.s.visitors[h[1]].party = g.s.visitors[h[0]].party + 1000;
        let a = ignite(g, h[0]);
        let b = ignite(g, h[1]);
        g.s.visitors[h[0]].st.set(tag::BURN, Z);
        vec![a, b, ignite(g, h[0])]
    });
    assert_eq!(off, vec![Fx::ONE, Z, Z], "没点亮：全层只免一次");
    assert_eq!(on, vec![Fx::ONE, Fx::ONE, Z], "点亮：每队各免一次");
}

#[test]
fn phantom_hits_the_adventurer_whose_reaction_went_free() {
    let (off, on) = both("doppel", "phantom", |g, h, _| {
        let hp = g.s.visitors[h[0]].hp;
        ignite(g, h[0]);
        let first = hp - g.s.visitors[h[0]].hp;
        let hp = g.s.visitors[h[1]].hp;
        ignite(g, h[1]);
        vec![first, hp - g.s.visitors[h[1]].hp]
    });
    assert!(on[0] > off[0], "免耗的那次多挨一下：{off:?} {on:?}");
    assert_eq!(on[1], off[1], "照常消耗的不挨");
}

#[test]
fn forgery_gives_the_front_minion_the_tag_that_was_spared() {
    let (off, on) = both("doppel", "forgery", |g, h, _| {
        let (a, b) = mobs(g);
        ignite(g, h[0]);
        let first = n(g, a, tag::OIL);
        ignite(g, h[1]);
        vec![first, n(g, a, tag::OIL), n(g, b, tag::OIL)]
    });
    assert_eq!(off, vec![Z, Z, Z]);
    assert_eq!(on, vec![Fx::ONE, Fx::ONE, Z], "只在免耗的那次，只给前位");
}

#[test]
fn shadow_fires_the_first_item_at_the_door_when_a_minion_rises() {
    let (off, on) = both("doppel", "shadow", |g, h, _| {
        two_items(g);
        let (a, _) = mobs(g);
        g.s.visitors[h[1]].door = fx(0.5);
        for &vi in h {
            g.s.visitors[vi].seen = None;
        }
        ev(g, "rise", a, None, None);
        let seen = |g: &Game, vi: usize| {
            Fx::from(g.s.visitors[vi].seen.as_ref().map_or(0, |s| s.len()) as i32)
        };
        let mut out = vec![seen(g, h[0]), seen(g, h[1])];
        out.extend(pulses(g).into_iter().map(Fx::from));
        out
    });
    assert_eq!(off, vec![Z, Z]);
    assert_eq!(on[..2], [Z, Fx::ONE], "只对离门最近的人");
    assert_eq!(
        on[2..].iter().filter(|&&s| s != on[2]).count(),
        0,
        "只出第一件"
    );
}

#[test]
fn encore_shortens_the_cooldown_when_the_replay_caused_a_reaction() {
    let run = |nodes: &[&str], oil: bool| {
        let (mut g, h, uid) = lord("doppel", nodes);
        // 隔离重放：来客现在也可能响应施法，独立触发反应。
        for v in &mut g.s.visitors {
            v.lines.clear();
        }
        two_items(&mut g);
        if oil {
            g.s.visitors[h[0]].st.set(tag::OIL, Fx::ONE);
        } else {
            // 没有道具可重放，就没有反应
            g.s.floors[0].items.iter_mut().for_each(|m| *m = None);
        }
        g.boss_mut(uid).unwrap().cd = Fx::ZERO;
        g.tick_floor(0, fx(0.01));
        g.boss_ref(uid).unwrap().cd
    };
    let base = run(&[], true);
    assert!(base > fx(2.0));
    assert_eq!(run(&["encore"], true), base - fx(2.0), "重放里火盆点着了油");
    assert_eq!(run(&["encore"], false), base, "没有反应不缩短");
}

// ---------- 整棵树 ----------

#[test]
fn every_new_tree_adds_up_and_round_trips() {
    for id in ["salamander", "lich", "doppel"] {
        let (mut g, _, uid) = lord(id, &[]);
        g.boss_mut(uid).unwrap().lv = fx(40.0);
        let spec: Vec<(String, f64, bool)> = g.spec_view(uid)["nodes"]
            .as_array()
            .unwrap()
            .iter()
            .map(|n| {
                (
                    n["id"].as_str().unwrap().to_string(),
                    n["cost"].as_f64().unwrap(),
                    !n["any"].as_array().unwrap().is_empty(),
                )
            })
            .collect();
        let total = g.spec_view(uid)["total"].as_f64().unwrap();
        let new: Vec<_> = spec.iter().rev().take(10).rev().cloned().collect();
        assert_eq!(new.iter().filter(|n| !n.2).count(), 6, "{id}：六个入口");
        assert_eq!(
            new.iter().map(|n| n.1).sum::<f64>(),
            14.0,
            "{id}：点满 14 点"
        );
        // 交叉节点没点入口加不上
        for n in new.iter().filter(|n| n.2) {
            assert_eq!(g.spec_add(uid, &n.0)["why"], "req", "{id} {}", n.0);
        }
        for n in new
            .iter()
            .filter(|n| !n.2)
            .chain(new.iter().filter(|n| n.2))
        {
            assert_eq!(g.spec_add(uid, &n.0)["ok"], true, "{id} {}", n.0);
        }
        assert_eq!(g.spec_view(uid)["left"].as_f64().unwrap(), total - 14.0);
        assert!(g.spec_apply(uid));
        let a = g.export_save();
        // 同一套反复应用，局面不变
        assert!(g.spec_apply(uid));
        assert_eq!(g.export_save(), a);
        // 全退、应用、换回：点数对得上
        assert!(g.spec_clear(uid));
        assert!(g.spec_apply(uid));
        assert_eq!(g.spec_view(uid)["left"].as_f64().unwrap(), total);
        assert!(g.spec_swap(uid));
        assert_eq!(g.spec_view(uid)["left"].as_f64().unwrap(), total - 14.0);
        // 点满以后跑一段，不出错、连锁不超限
        for _ in 0..3000 {
            g.step(fx(0.1));
        }
    }
}
