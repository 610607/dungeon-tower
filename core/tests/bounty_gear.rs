//! 悬赏专属装备（docs/design/71-bounty-gear.md）：塔盾、香炉、棱镜。只从悬赏出。
use tower::fight::{Ev, Unit};
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;
use tower::state::tag;

const DATA: &str = include_str!("../../content/tower.json");
const Z: Fx = Fx::ZERO;
const GEAR: [&str; 3] = ["tower_shield", "censer", "prism"];

/// 第一层只留这一件道具，至少两名冒险者在场，谁都不自己出手。
fn floor(item: &str) -> (Game, Vec<usize>) {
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
    b.revive = Z;
    b.hp = fx(1.0e6);
    b.cd = fx(1.0e6);
    b.atk_t = fx(1.0e6);
    b.st = Default::default();
    for m in g.live_mobs(0) {
        let mx = g.hp_max_of(Unit::Mob(m));
        let m = g.mob_mut(m).unwrap();
        m.st = Default::default();
        m.hp = mx;
        m.atk_t = fx(1.0e6);
        m.lines.clear();
    }
    for &vi in &here {
        let v = &mut g.s.visitors[vi];
        v.st = Default::default();
        // 来客自己的随机句不来搅局
        v.lines.clear();
        v.hp_max = fx(1.0e6);
        v.hp = fx(1.0e6);
        v.sp_max = fx(1.0e6);
        v.sp = fx(1.0e6);
        v.atk_t = fx(1.0e6);
    }
    let u = g.s.floors[0]
        .items
        .iter()
        .flatten()
        .next()
        .copied()
        .unwrap();
    let it = g.s.items.iter_mut().find(|x| x.uid == u).unwrap();
    it.id = Id::of(item);
    it.lines.clear();
    for x in g.s.floors[0].items.iter_mut() {
        if *x != Some(u) {
            *x = None;
        }
    }
    g.s.floors[0].loot = Z;
    g.drain_fx();
    (g, here)
}
fn ev(g: &mut Game, name: &str, u: Unit) {
    g.emit(
        Id::of(name),
        Ev {
            u: Some(u),
            ..Ev::at(0)
        },
    );
}

#[test]
fn tower_shield_wounds_whoever_covers() {
    let (mut g, h) = floor("tower_shield");
    let (guard, other) = (Unit::V(h[0]), Unit::V(h[1]));
    let hp = g.s.visitors[h[0]].hp;
    ev(&mut g, "cover", guard);
    assert!(g.s.visitors[h[0]].hp < hp, "掩护的人受到物理伤害");
    assert!(g.layers(guard, tag::HURT) > Z, "并且受伤");
    assert_eq!(g.layers(other, tag::HURT), Z, "被掩护的人没事");
}

#[test]
fn censer_poisons_the_healed_adventurer_only() {
    let (mut g, h) = floor("censer");
    let v = Unit::V(h[0]);
    ev(&mut g, "heal", v);
    // 表里写 4，“回复”的时机系数 0.45，实得 2 层
    assert_eq!(g.layers(v, tag::POISON), fx(2.0));
    assert_eq!(g.layers(Unit::V(h[1]), tag::POISON), Z);
    // 部下、层主被回复不算
    let m = Unit::Mob(g.live_mobs(0)[0]);
    ev(&mut g, "heal", m);
    assert_eq!(g.layers(m, tag::POISON), Z);
}

#[test]
fn prism_frosts_whoever_uses_a_skill() {
    let (mut g, h) = floor("prism");
    let v = Unit::V(h[0]);
    ev(&mut g, "skill", v);
    assert_eq!(g.layers(v, tag::ICE), fx(2.0));
    assert_eq!(g.layers(Unit::V(h[1]), tag::ICE), Z);
    // 层主的“施放”是另一件事
    let b = Unit::Boss(g.s.floors[0].boss.unwrap());
    ev(&mut g, "cast", b);
    assert_eq!(g.layers(v, tag::ICE), fx(2.0));
}

#[test]
fn a_mage_casting_fireball_sets_off_the_prism() {
    // 真跑一遍：法师到点放火球，自己燃烧，棱镜给冰痕，骤冷消耗燃烧。
    let (mut g, h) = floor("prism");
    g.s.visitors[h[0]].kind = Id::of("mage");
    let vid = g.s.visitors[h[0]].id;
    let (mut cast, mut quench) = (false, false);
    for _ in 0..200 {
        g.step(fx(0.1));
        let f = g.drain_fx();
        quench |= f
            .iter()
            .any(|x| x["type"] == "react" && x["rid"] == "quench" && x["vid"] == vid);
        if f.iter().any(|x| x["type"] == "vskill" && x["vid"] == vid) {
            cast = true;
            break;
        }
    }
    assert!(cast, "二十秒内法师放过技能");
    let i = g.s.visitors.iter().position(|v| v.id == vid).unwrap();
    assert!(quench, "冰痕遇上自己的燃烧，出骤冷");
    assert_eq!(g.layers(Unit::V(i), tag::BURN), Z, "燃烧被骤冷消耗");
}

#[test]
fn bounty_gear_is_in_no_chest() {
    let g = Game::from_json(DATA, 7).unwrap();
    for r in &g.db.c.regions {
        let pool = g.pool_in(&r.id, None);
        for id in GEAR {
            assert!(
                !pool.iter().any(|e| e.1.is_some_and(|x| x == id)),
                "{id} 不该进 {} 的宝箱",
                r.id
            );
        }
        assert!(
            r.unique
                .as_ref()
                .is_none_or(|u| !GEAR.iter().any(|x| *u == *x)),
            "也不是地区专属"
        );
    }
}

#[test]
fn each_target_pays_its_own_piece_at_epic_or_better() {
    for (kind, id) in [
        ("knight", "tower_shield"),
        ("priest", "censer"),
        ("mage", "prism"),
    ] {
        let mut g = Game::from_json(DATA, 37).unwrap();
        g.s.open.push("trade".into());
        g.s.region = "trade".into();
        for r in ["capture", "recruit"] {
            g.s.runes.insert(Id::of(r), Fx::ONE);
        }
        g.s.visitors.clear();
        g.s.parties.clear();
        g.s.windows.clear();
        g.s.spawn_t = fx(10.);
        g.s.map_open = true;
        g.s.maps = 1;
        assert!(g.contract_cmd(kind, 1));
        g.step(fx(0.1));
        let n = g.s.items.len();
        g.settle(0, 0, Some("dual"));
        g.step(fx(0.1));
        g.step(fx(0.1));
        assert_eq!(g.s.items.len(), n + 1, "{kind} 成功给一件");
        let it = g.s.items.last().unwrap();
        assert_eq!(it.id, id);
        assert!(it.rar >= fx(3.0), "最低史诗");
        assert!(it.lock);
    }
}
