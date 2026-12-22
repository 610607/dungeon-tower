//! 词条句的时机、目标、效果（docs/design/73-target-slot.md）：一枚符文三行、目标按稀有度、
//! 同一串连锁里一句最多发动一次、旧存档转换。
use serde_json::json;
use tower::fight::{Ev, Unit};
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;
use tower::state::{tag, Glyph, Line, Uid};

const DATA: &str = include_str!("../../content/tower.json");
const LATE: &str = include_str!("../../web/preview/late.save");

/// 第一层至少两名冒险者、两只部下，谁都不自己出手，只留第一件道具上的这几句。
fn floor(lines: Vec<Line>) -> (Game, Vec<usize>, Uid) {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let here = loop {
        g.step(fx(0.1));
        let here = g.here(0);
        if here.len() >= 2 {
            break here;
        }
    };
    g.s.mobs.iter_mut().for_each(|m| {
        m.lines.clear();
        m.st = Default::default();
    });
    g.s.items.iter_mut().for_each(|x| x.lines.clear());
    let item = g.s.floors[0].items[0].unwrap();
    g.s.floors[0].items = vec![Some(item)];
    g.s.items.iter_mut().find(|x| x.uid == item).unwrap().lines = lines;
    let boss = g.s.floors[0].boss.take();
    assert!(boss.is_some());
    for &i in &here {
        let v = &mut g.s.visitors[i];
        v.lines.clear();
        v.st = Default::default();
        v.persona = Default::default();
        (v.hp, v.hp_max, v.sp, v.sp_max) = (fx(1e6), fx(1e6), fx(1e6), fx(1e6));
    }
    g.drain_fx();
    (g, here, item)
}
fn line(when: &str, aim: &str, does: &str) -> Line {
    let mut l = Line::default();
    for (p, id) in [(0, does), (1, aim), (2, when)] {
        l.pos_mut(p).def = Id::of(id);
        l.pos_mut(p).dv = Fx::ONE;
    }
    l
}
fn enter(g: &mut Game, i: usize) {
    g.emit(
        Id::of("enter"),
        Ev {
            u: Some(Unit::V(i)),
            ..Ev::at(0)
        },
    );
}
fn fired(g: &Game) -> i64 {
    g.s.stat
        .as_ref()
        .and_then(|m| m.get("line:item").copied())
        .map_or(0, |x| x.to_i64())
}

#[test]
fn each_hole_reads_its_own_row_of_the_rune() {
    let g = Game::from_json(DATA, 1).unwrap();
    let rune = Glyph {
        uid: 9,
        id: Id::of("ice"),
        when: Id::of("enter"),
        aim: Id::of("foes"),
        v: Fx::ONE,
        t: Fx::ONE,
        ..Default::default()
    };
    let mut l = line("", "self", "burn");
    for p in 0..3 {
        l.pos_mut(p).rune = Some(rune.clone());
    }
    let ids: Vec<Id> = (0..3).map(|p| l.pos(p).eff(p).0).collect();
    assert_eq!(ids, ["ice", "foes", "enter"].map(Id::of));
    let mut rows = g;
    rows.s.glyphs = vec![rune];
    let view = rows.card_collection(json!({"groups":["id"]}));
    assert!(
        view.to_string().contains("gate-frost"),
        "名字是时机类-效果类"
    );
}

#[test]
fn a_line_fires_once_per_chain_however_many_listen() {
    // 每句：进层时，视为进层。以前 5 句一次触发 155 次
    for n in 1..=5 {
        let (mut g, h, _) = floor((0..n).map(|_| line("enter", "self", "enter")).collect());
        let was = fired(&g);
        enter(&mut g, h[0]);
        assert_eq!(fired(&g) - was, n, "{n} 句各发动一次");
        enter(&mut g, h[0]);
        assert_eq!(fired(&g) - was, 2 * n, "下一件事是新的一串");
    }
    // 获得燃烧时，施加燃烧：能拼，不会自己滚下去
    let (mut g, h, _) = floor(vec![line("burn", "self", "burn3")]);
    g.s.items[0].lines[0].do_.rare = true;
    let was = fired(&g);
    let p = g.pw();
    g.gain(Unit::V(h[0]), tag::BURN, Fx::ONE, p, 0);
    assert_eq!(fired(&g) - was, 1);
}

/// 进层触发一次“造成物理伤害”，看谁掉了生命：第几名冒险者、几名自己人。
fn hit(aim: &str, set: impl Fn(&mut Game, &[usize])) -> (Vec<usize>, usize) {
    let (mut g, h, _) = floor(vec![line("enter", aim, "hurt")]);
    set(&mut g, &h);
    let units = g.units_on(0);
    let was: Vec<Fx> = units.iter().map(|&u| g.hp_of(u)).collect();
    enter(&mut g, h[0]);
    let hurt: Vec<Unit> = (0..units.len())
        .filter(|&i| g.hp_of(units[i]) < was[i])
        .map(|i| units[i])
        .collect();
    let vs = (0..h.len())
        .filter(|&k| hurt.contains(&Unit::V(h[k])))
        .collect::<Vec<_>>();
    let ours = hurt.len() - vs.len();
    (vs, ours)
}

#[test]
fn aims_pick_the_units_they_name() {
    let all: Vec<usize> = (0..floor(vec![]).1.len()).collect();
    assert_eq!(hit("self", |_, _| {}), (vec![0], 0));
    let low = |g: &mut Game, h: &[usize]| g.s.visitors[h[1]].hp = fx(1e5);
    assert_eq!(hit("low_hp", low), (vec![1], 0));
    assert_eq!(hit("all_maimed", low), (vec![1], 0));
    assert_eq!(
        hit("low_sp", |g, h| g.s.visitors[h[1]].sp = fx(1e5)),
        (vec![1], 0)
    );
    assert_eq!(
        hit("door", |g, h| g.s.visitors[h[1]].door = fx(3.0)),
        (vec![1], 0)
    );
    let burn = |g: &mut Game, h: &[usize]| {
        let p = g.pw();
        g.gain(Unit::V(h[0]), tag::BURN, fx(2.0), p, 0);
        g.gain(Unit::V(h[1]), tag::BURN, fx(5.0), p, 0);
    };
    assert_eq!(hit("top_burn", burn), (vec![1], 0));
    assert_eq!(hit("all_burn", burn), (vec![0, 1], 0));
    assert_eq!(
        hit("all_burn", |_, _| {}),
        (vec![], 0),
        "没有符合的就不发动"
    );
    assert_eq!(
        hit("all_full", |g, h| {
            let p = g.pw();
            g.gain(Unit::V(h[1]), tag::BURN, fx(99.0), p, 0);
        }),
        (vec![1], 0)
    );
    assert_eq!(
        hit("foes_kinds2", |g, h| {
            let p = g.pw();
            g.gain(Unit::V(h[1]), tag::BURN, fx(1.0), p, 0);
            g.gain(Unit::V(h[1]), tag::FEAR, fx(1.0), p, 0);
        }),
        (vec![1], 0)
    );
    assert_eq!(hit("foes", |_, _| {}), (all, 0), "高稀有度不伤自己人");
    let (v, m) = hit("any2", |_, _| {});
    assert_eq!(v.len() + m, 2);
    let (v, m) = hit("foe1", |_, _| {});
    assert_eq!((v.len(), m), (1, 0));
}

#[test]
fn last_attacker_and_missing_trigger() {
    let (mut g, h, _) = floor(vec![line("enter", "last_atk", "oil")]);
    let m = g.live_mobs(0)[0];
    g.emit(
        Id::of("attack"),
        Ev {
            u: Some(Unit::V(h[1])),
            by: Some(Unit::Mob(m)),
            ..Ev::at(0)
        },
    );
    enter(&mut g, h[0]);
    assert!(g.layers(Unit::Mob(m), tag::OIL) > Fx::ZERO, "攻击的那个");
    // 触发的单位不在了：随机一个
    let (mut g, _, _) = floor(vec![line("down", "self", "oil")]);
    g.emit(Id::of("down"), Ev::at(0));
    let n = g
        .units_on(0)
        .into_iter()
        .filter(|&u| g.layers(u, tag::OIL) > Fx::ZERO)
        .count();
    assert_eq!(n, 1);
}

#[test]
fn ancient_aim_hits_the_weakest_twice() {
    let (mut g, h, _) = floor(vec![line("enter", "foes_plus", "poison")]);
    g.s.visitors[h[1]].hp = fx(1e5);
    enter(&mut g, h[0]);
    let n = |i: usize| g.layers(Unit::V(h[i]), tag::POISON);
    assert!(
        n(0) > Fx::ZERO && n(1) == n(0) * fx(2.0),
        "{} {}",
        n(0),
        n(1)
    );
}

#[test]
fn aims_follow_rarity() {
    let mut g = Game::from_json(DATA, 3).unwrap();
    let tier = |g: &Game, id: Id| {
        let a = g.db.c.aims.iter().find(|a| a.id == id);
        a.unwrap().tier.to_i64()
    };
    for rar in 0..6 {
        for _ in 0..20 {
            for l in g.roll_lines("spikes", Fx::from(rar as usize), false) {
                assert_eq!(tier(&g, l.aim.def), rar + 1);
            }
        }
    }
    // 提升稀有度：时机、效果不变，新目标等玩家挑
    let mut gl = g.new_glyph("burn", Fx::ONE);
    gl.when = Id::of("enter");
    let (uid, old) = (gl.uid, gl.aim);
    g.s.glyphs = vec![gl];
    for i in 0..5 {
        let m = g.new_glyph(if i % 2 == 0 { "burn" } else { "oil" }, Fx::ONE);
        g.s.glyphs.push(m);
    }
    g.s.dust = fx(1e6);
    let need = g.db.c.balance.glyph_points.to_i64();
    let mut pick = vec![];
    let mut got = 0;
    for x in &g.s.glyphs[1..] {
        if got < need {
            pick.push(x.uid);
            got += 2 + (x.id == "burn") as i64;
        }
    }
    assert!(g.refine(uid, 0, 0, &pick));
    let now = g.s.glyphs.iter().find(|x| x.uid == uid).unwrap().clone();
    assert_eq!(
        (now.id, now.when, now.aim),
        (Id::of("burn"), Id::of("enter"), old)
    );
    let new = now.offer.unwrap();
    assert_eq!(tier(&g, new), 2);
    let mut keep = Game::from_json(DATA, 3).unwrap();
    keep.s.glyphs = vec![now];
    assert_eq!(keep.cmd("takeAim", &[json!(uid), json!(false)])["ok"], true);
    assert_eq!((keep.s.glyphs[0].aim, keep.s.glyphs[0].offer), (old, None));
    assert_eq!(keep.cmd("takeAim", &[json!(uid), json!(true)])["ok"], false);
    assert_eq!(g.cmd("takeAim", &[json!(uid), json!(true)])["ok"], true);
    assert_eq!(g.s.glyphs.iter().find(|x| x.uid == uid).unwrap().aim, new);
}

/// 旧符文只有 `id`，旧词条句的第二个位置是标签。
fn age(g: &mut Game) {
    let old = |r: &mut Glyph| {
        r.when = Id::default();
        r.aim = Id::default();
    };
    g.s.glyphs.iter_mut().for_each(old);
    let lines = g.s.items.iter_mut().flat_map(|x| &mut x.lines);
    for l in lines.chain(g.s.mobs.iter_mut().flat_map(|x| &mut x.lines)) {
        l.aim.def = Id::of("low_hp_old");
        l.aim.rare = true;
        for p in 0..3 {
            if let Some(r) = &mut l.pos_mut(p).rune {
                old(r);
            }
        }
    }
}

#[test]
fn old_saves_convert_the_same_way_every_time() {
    let mut g = Game::from_json(DATA, 1).unwrap();
    g.try_load_save(LATE, Fx::ZERO).unwrap();
    age(&mut g);
    let raw = g.export_save();
    let load = || {
        let mut x = Game::from_json(DATA, 1).unwrap();
        x.try_load_save(&raw, g.s.last_seen).unwrap();
        x
    };
    let (a, b) = (load(), load());
    assert_eq!(json!(a.s.glyphs), json!(b.s.glyphs));
    assert_eq!(json!(a.s.items), json!(b.s.items));
    let known = |id: Id| a.db.c.aims.iter().any(|x| x.id == id);
    let mut runes = 0;
    let mut check = |r: &Glyph| {
        assert_eq!(r.when, r.id, "旧符文的时机和效果都是原来的标签");
        assert!(known(r.aim));
        runes += 1;
    };
    a.s.glyphs.iter().for_each(&mut check);
    for l in
        a.s.items
            .iter()
            .flat_map(|x| &x.lines)
            .chain(a.s.mobs.iter().flat_map(|x| &x.lines))
    {
        assert!(known(l.aim.def) && !l.aim.rare);
        (0..3)
            .filter_map(|p| l.pos(p).rune.as_ref())
            .for_each(&mut check);
    }
    assert!(runes > 0);
    // 再存再读，不再变
    let again = a.export_save();
    let mut c = Game::from_json(DATA, 1).unwrap();
    c.try_load_save(&again, a.s.last_seen).unwrap();
    assert_eq!(json!(a.s.glyphs), json!(c.s.glyphs));
}
