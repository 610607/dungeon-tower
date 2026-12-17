//! 总案里补的四件内容（#235，docs/design/26-content-235.md）：炼金术士、女巫、旗手、封蜡瓶。
use tower::fight::{Ev, Unit};
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;
use tower::state::{tag, Uid};

const DATA: &str = include_str!("../../content/tower.json");
const Z: Fx = Fx::ZERO;

/// 第一层：两只部下换成这一种，至少两名冒险者在场，谁都不自己出手。
fn floor(mob: &str, lord: Option<&str>) -> (Game, Vec<usize>, Vec<Uid>) {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let here = loop {
        g.step(fx(0.1));
        let here = g.here(0);
        if here.len() >= 2 {
            break here;
        }
    };
    let bu = g.s.floors[0].boss.unwrap();
    let b = g.s.bosses.iter_mut().find(|x| x.uid == bu).unwrap();
    if let Some(id) = lord {
        b.id = Id::of(id);
    }
    b.revive = Fx::ZERO;
    b.hp = fx(1.0e6);
    b.cd = fx(1.0e6);
    b.atk_t = fx(1.0e6);
    b.st = Default::default();
    let ms = g.live_mobs(0);
    for &m in &ms {
        g.mob_mut(m).unwrap().id = Id::of(mob);
        let mx = g.hp_max_of(Unit::Mob(m));
        let m = g.mob_mut(m).unwrap();
        m.st = Default::default();
        m.hp = mx;
        m.atk_t = fx(1.0e6);
        // 随机出来的词条句不来搅局
        m.lines.clear();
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
    g.s.floors[0].loot = Fx::ZERO;
    g.drain_fx();
    (g, here, ms)
}
fn ev(g: &mut Game, name: &str, u: Unit, by: Option<Unit>) {
    g.emit(
        Id::of(name),
        Ev {
            u: Some(u),
            by,
            ..Ev::at(0)
        },
    );
}
fn add(g: &mut Game, u: Unit, t: u32, k: f64) {
    let p = g.pw();
    g.gain(u, t, fx(k), p, 0);
}

// ---------- 炼金术士 ----------

#[test]
fn alchemist_oils_only_whoever_strikes_it() {
    let (mut g, h, m) = floor("alchemist", None);
    // 没人出手：谁都没有油
    for _ in 0..20 {
        g.step(fx(0.1));
    }
    assert!(h.iter().all(|&v| g.layers(Unit::V(v), tag::OIL) == Z));
    // 一个人出手打到它：只有他沾油
    g.s.visitors[h[0]].atk_t = Z;
    g.s.visitors[h[0]].state = "fight".into();
    for _ in 0..3 {
        g.step(fx(0.1));
        g.s.visitors[h[1]].atk_t = fx(1.0e6);
    }
    let _ = m;
    assert_eq!(g.layers(Unit::V(h[0]), tag::OIL), Fx::ONE, "出手的人沾油");
    assert_eq!(g.layers(Unit::V(h[1]), tag::OIL), Z, "没出手的人没有");
}

// ---------- 女巫 ----------

#[test]
fn witch_spends_poison_for_damage() {
    let hit = |poison: f64| {
        let (mut g, h, m) = floor("witch", None);
        let v = Unit::V(h[0]);
        if poison > 0.0 {
            add(&mut g, v, tag::POISON, poison);
        }
        let hp = g.s.visitors[h[0]].hp;
        ev(&mut g, "attack", v, Some(Unit::Mob(m[0])));
        (hp - g.s.visitors[h[0]].hp, g.layers(v, tag::POISON))
    };
    let (d0, n0) = hit(0.0);
    let (d1, n1) = hit(1.0);
    let (d5, n5) = hit(5.0);
    assert_eq!((d0, n0), (Z, Z), "没有毒：只是普通攻击");
    assert!(d1 > Z);
    assert_eq!(n1, Z, "只有 1 层就消耗 1 层");
    assert!(d5 > d1 * fx(3.0), "毒越多越疼：{d5:?} / {d1:?}");
    assert_eq!(n5, fx(3.0), "消耗 2 层");
}

#[test]
fn witch_eating_poison_is_not_a_reaction() {
    let (mut g, h, m) = floor("witch", None);
    let v = Unit::V(h[0]);
    add(&mut g, v, tag::POISON, 4.0);
    g.drain_fx();
    ev(&mut g, "attack", v, Some(Unit::Mob(m[0])));
    let fxs = g.drain_fx();
    // 拿走的毒不算反应：没有哪条反应消耗了中毒，也不触发免耗
    assert!(fxs.iter().any(|x| x["type"] == "eat"));
    assert!(fxs.iter().all(|x| x["type"] != "free"), "{fxs:?}");
    assert_eq!(g.layers(v, tag::POISON), fx(2.0));
}

// ---------- 旗手 ----------

#[test]
fn bannerman_scares_on_a_real_revive_only() {
    let (mut g, h, m) = floor("bannerman", Some("lich"));
    let fear = |g: &Game| g.layers(Unit::V(h[0]), tag::FEAR);
    let a = Unit::Mob(m[0]);
    // 巫妖的免死：没倒下，不算登场
    g.unit_down(a, Some(Unit::V(h[0])), 0);
    assert!(g.alive(a), "免死");
    assert_eq!(fear(&g), Z);
    // 真的倒下，再被拉起来：在场的人各 2 层惊恐
    let hp = g.hp_of(a);
    g.harm(a, hp * fx(10.0), None, None, 0);
    assert!(!g.alive(a));
    assert_eq!(fear(&g), Z, "倒下不触发");
    g.raise_mob(0, Fx::ONE);
    assert!(g.alive(a));
    assert_eq!(fear(&g), fx(2.0));
    assert_eq!(g.layers(Unit::V(h[1]), tag::FEAR), fx(2.0));
}

// ---------- 封蜡瓶 ----------

/// 两层的塔，封蜡瓶放在第 `at` 层的第一格。
fn bottle(at: usize) -> (Game, Vec<usize>) {
    let (mut g, h, _) = floor("skeleton", None);
    let mut f = g.s.floors[0].clone();
    f.boss = None;
    f.mobs.iter_mut().for_each(|x| *x = None);
    f.items.iter_mut().for_each(|x| *x = None);
    g.s.floors.push(f);
    let u = g.s.floors[0]
        .items
        .iter()
        .flatten()
        .next()
        .copied()
        .unwrap();
    g.s.items.iter_mut().find(|x| x.uid == u).unwrap().id = Id::of("wax_bottle");
    if at == 1 {
        g.s.floors[0].items.iter_mut().for_each(|x| *x = None);
        g.s.floors[1].items[0] = Some(u);
    } else {
        // 只留这一件，别的道具不来搅局
        for x in g.s.floors[0].items.iter_mut() {
            if *x != Some(u) {
                *x = None;
            }
        }
    }
    (g, h)
}

#[test]
fn wax_bottle_holds_the_first_oil_until_the_next_floor() {
    let (mut g, h) = bottle(0);
    let v = Unit::V(h[0]);
    add(&mut g, v, tag::BURN, 3.0);
    let burn = g.layers(v, tag::BURN);
    add(&mut g, v, tag::OIL, 1.0);
    assert_eq!(g.layers(v, tag::OIL), Z, "第一次沾油封着");
    assert_eq!(g.layers(v, tag::BURN), burn, "本层不引燃");
    assert_eq!(g.s.visitors[h[0]].sealed.len(), 1);
    // 下到下一层：解封，照常算一次获得油，有燃烧就引燃
    g.s.visitors[h[0]].fi = 1;
    g.drain_fx();
    g.enter_floor(h[0], 1);
    let fxs = g.drain_fx();
    assert!(g.s.visitors[h[0]].sealed.is_empty());
    assert!(fxs.iter().any(|x| x["type"] == "unseal"));
    assert!(
        fxs.iter()
            .any(|x| x["type"] == "react" && x["rid"] == "ignite"),
        "{fxs:?}"
    );
}

#[test]
fn wax_bottle_only_holds_the_first_time() {
    let (mut g, h) = bottle(0);
    let v = Unit::V(h[0]);
    add(&mut g, v, tag::OIL, 1.0);
    add(&mut g, v, tag::OIL, 1.0);
    assert_eq!(g.layers(v, tag::OIL), Fx::ONE, "第二次照常");
    assert_eq!(g.s.visitors[h[0]].sealed.len(), 1);
    // 另一个人有自己的第一次
    add(&mut g, Unit::V(h[1]), tag::OIL, 1.0);
    assert_eq!(g.layers(Unit::V(h[1]), tag::OIL), Z);
}

#[test]
fn wax_bottle_does_nothing_on_the_bottom_floor() {
    let (mut g, h) = bottle(1);
    // 第一层没有瓶子：照常
    let v = Unit::V(h[0]);
    add(&mut g, v, tag::OIL, 1.0);
    assert_eq!(g.layers(v, tag::OIL), Fx::ONE);
    // 人到了底层，瓶子在底层：也照常
    g.s.visitors[h[1]].fi = 1;
    g.enter_floor(h[1], 1);
    let p = g.pw();
    g.gain(Unit::V(h[1]), tag::OIL, Fx::ONE, p, 1);
    assert_eq!(g.layers(Unit::V(h[1]), tag::OIL), Fx::ONE);
    assert!(g.s.visitors[h[1]].sealed.is_empty());
}

// ---------- 掉落 ----------

#[test]
fn new_pieces_drop_from_their_region_on() {
    let g = Game::from_json(DATA, 7).unwrap();
    let has = |rid: &str, id: &str| {
        g.pool_in(rid, None)
            .iter()
            .any(|e| e.1.is_some_and(|x| x == id))
    };
    assert!(!has("village", "witch") && has("border", "witch"));
    assert!(!has("border", "alchemist") && has("trade", "alchemist"));
    assert!(!has("border", "bannerman") && has("trade", "bannerman"));
    assert!(!has("trade", "wax_bottle") && has("outpost", "wax_bottle"));
}
