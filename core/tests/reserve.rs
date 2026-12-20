//! 撤下单位的持续结算（01 号文档的待办）：仓库里的单位跟着游戏时间走，
//! 装卸不重置进度，暂停、倍速、存读档、离线都不多推也不少推。
use serde_json::Value;
use tower::fx::{fx, Fx};
use tower::game::Game;

use tower::state::{tag, Uid};

const DATA: &str = include_str!("../../content/tower.json");
const T0: f64 = 1.0e12;

fn new_game(seed: u32) -> Game {
    Game::from_json(DATA, seed).unwrap()
}
fn run(g: &mut Game, steps: u32) {
    for _ in 0..steps {
        g.step(fx(0.1));
    }
}
/// 仓库里放一名受伤、带状态的部下，再备一名层主。返回（部下，层主）。
fn bench(g: &mut Game) -> (Uid, Uid) {
    let mut m = g.new_mob("skeleton", Fx::ONE, vec![]);
    let cap = g.mob_max(&m).hp;
    m.hp = cap * fx(0.1);
    m.st.set(tag::BURN, fx(5.0));
    m.st.set(tag::POISON, fx(4.0));
    m.st.set(tag::FEAR, fx(3.0));
    let mob = m.uid;
    g.s.mobs.push(m);
    let mut b = g.new_boss("lich");
    b.hp = g.boss_max(&b).hp * fx(0.2);
    let boss = b.uid;
    g.s.bosses.push(b);
    (mob, boss)
}
fn mob(g: &Game, uid: Uid) -> String {
    serde_json::to_string(g.s.mobs.iter().find(|m| m.uid == uid).unwrap()).unwrap()
}
fn boss(g: &Game, uid: Uid) -> String {
    serde_json::to_string(g.s.bosses.iter().find(|b| b.uid == uid).unwrap()).unwrap()
}
fn hp(g: &Game, uid: Uid) -> Fx {
    g.s.mobs.iter().find(|m| m.uid == uid).unwrap().hp
}
fn stacks(g: &Game, uid: Uid, t: u32) -> Fx {
    g.s.mobs.iter().find(|m| m.uid == uid).unwrap().st.n(t)
}
/// 比局面：不看“上次在线”和回归报告。
fn state(g: &Game) -> String {
    let mut v: Value = serde_json::to_value(&g.s).unwrap();
    let o = v.as_object_mut().unwrap();
    o.remove("lastSeen");
    o.remove("offline");
    v.to_string()
}
/// 空着的部下格：先撤下原来站着的，返回（层，格）。
fn free_slot(g: &mut Game) -> (usize, usize) {
    let u = g.s.floors[0].mobs.iter().flatten().copied().next().unwrap();
    let p = g.place_of("mob", u).unwrap();
    assert!(g.uninstall("mob", u));
    (p.fi, p.si)
}

#[test]
fn wounded_unit_heals_by_game_time_only() {
    let mut g = new_game(3);
    let (m, _) = bench(&mut g);
    let cap = g.mob_max(g.s.mobs.iter().find(|x| x.uid == m).unwrap()).hp;
    let rate = g.db.c.balance.mob_regen.unwrap();
    run(&mut g, 100);
    let want = cap * fx(0.1) + cap * rate * fx(10.0);
    assert!(
        (hp(&g, m) - want).abs() < cap * fx(0.001),
        "十秒只回十秒的量"
    );
    assert!(hp(&g, m) < cap);
    // 等够了回满，不超过上限
    run(&mut g, 400);
    assert_eq!(hp(&g, m), cap);
}

#[test]
fn putting_on_and_taking_off_resets_nothing() {
    let mut a = new_game(3);
    let mut b = new_game(3);
    let (m, _) = bench(&mut a);
    assert_eq!(bench(&mut b).0, m);
    let (fi, si) = free_slot(&mut a);
    assert_eq!(free_slot(&mut b), (fi, si));
    for _ in 0..12 {
        run(&mut a, 10);
        run(&mut b, 10);
        // 乙每秒装上再立刻撤下
        let before = mob(&b, m);
        assert_eq!(b.install("mob", m, fi, Some(si))["ok"], true);
        assert_eq!(mob(&b, m), before, "上阵不回血、不清状态");
        assert!(b.uninstall("mob", m));
        assert_eq!(mob(&b, m), before, "撤下不回血、不清状态");
    }
    assert_eq!(mob(&a, m), mob(&b, m), "反复装卸和一直放着一样");
    assert!(stacks(&a, m, tag::BURN) > Fx::ZERO, "状态是一拍一拍消退的");
    assert!(stacks(&a, m, tag::BURN) < fx(5.0));
}

#[test]
fn statuses_fade_on_the_beat_in_the_warehouse() {
    let mut g = new_game(3);
    let (m, _) = bench(&mut g);
    let beat = g.db.c.balance.beat_s;
    assert_eq!(beat, fx(3.0), "这条用例按一拍 3 秒写的");
    // 四拍：燃烧、惊恐每拍消 1，中毒每两拍消 1
    run(&mut g, 120);
    assert_eq!(stacks(&g, m, tag::BURN), fx(1.0));
    assert_eq!(stacks(&g, m, tag::FEAR), Fx::ZERO);
    assert_eq!(stacks(&g, m, tag::POISON), fx(2.0));
}

#[test]
fn lord_revival_keeps_counting_across_the_warehouse() {
    let mut g = new_game(3);
    let lord = g.s.floors[0].boss.unwrap();
    let total = fx(15.0);
    {
        let b = g.s.bosses.iter_mut().find(|b| b.uid == lord).unwrap();
        b.hp = Fx::ZERO;
        b.revive = total;
    }
    // 场上 5 秒，撤下 5 秒，再上场：前后一共还是 15 秒
    run(&mut g, 50);
    let left = g.s.bosses.iter().find(|b| b.uid == lord).unwrap().revive;
    assert!((left - fx(10.0)).abs() < fx(0.2));
    assert!(g.uninstall("boss", lord));
    assert_eq!(
        g.s.bosses.iter().find(|b| b.uid == lord).unwrap().revive,
        left,
        "撤下不重置复活时间"
    );
    run(&mut g, 50);
    assert_eq!(g.install("boss", lord, 0, None)["ok"], true);
    let b = g.s.bosses.iter().find(|b| b.uid == lord).unwrap();
    assert!((b.revive - fx(5.0)).abs() < fx(0.3), "仓库里照样倒数");
    assert_eq!(b.hp, Fx::ZERO, "没到时间不能靠装卸复活");
    run(&mut g, 60);
    let b = g.s.bosses.iter().find(|b| b.uid == lord).unwrap();
    assert_eq!(b.revive, Fx::ZERO);
    assert!(b.hp > Fx::ZERO);
}

#[test]
fn a_downed_mob_gets_up_in_the_warehouse_after_the_base_time() {
    // 设计者 2026-12-20：仓库里会复活，按基础秒数（mob_revive_s），不吃层主加成。
    let mut g = new_game(3);
    let (m, _) = bench(&mut g);
    {
        let x = g.s.mobs.iter_mut().find(|x| x.uid == m).unwrap();
        x.hp = Fx::ZERO;
        x.revive = Fx::ONE;
        x.st.set(tower::state::tag::BURN, fx(3.0));
    }
    let need = g.b().mob_revive_s.to_i64() as u32 * 10;
    run(&mut g, need - 20);
    let x = g.s.mobs.iter().find(|x| x.uid == m).unwrap();
    assert_eq!((x.hp, x.revive), (Fx::ZERO, Fx::ONE), "时间没到还倒着");
    run(&mut g, 40);
    let x = g.s.mobs.iter().find(|x| x.uid == m).unwrap();
    assert_eq!(x.revive, Fx::ZERO);
    assert_eq!(x.hp, g.mob_max(x).hp, "满血站起来");
    assert_eq!(x.st.n(tower::state::tag::BURN), Fx::ZERO, "身上的状态清掉");
    assert!(x.revive_max.is_none());
}

#[test]
fn warehouse_revive_does_not_restart_when_moved_in_and_out() {
    let mut g = new_game(3);
    let (m, _) = bench(&mut g);
    {
        let x = g.s.mobs.iter_mut().find(|x| x.uid == m).unwrap();
        x.hp = Fx::ZERO;
        x.revive = Fx::ONE;
    }
    let need = g.b().mob_revive_s.to_i64() as u32 * 10;
    run(&mut g, need - 40);
    let left = g.s.mobs.iter().find(|x| x.uid == m).unwrap().revive_max;
    assert!(
        left.is_some_and(|l| l > Fx::ZERO && l < fx(5.0)),
        "记着还剩几秒：{left:?}"
    );
    // 存读档接着算
    g.s.last_seen = Fx::from_f64(T0);
    let mut h = new_game(103);
    assert_eq!(
        h.try_load_save_with(&g.export_save(), Fx::from_f64(T0), false),
        Ok(())
    );
    run(&mut h, 60);
    assert_eq!(
        h.s.mobs.iter().find(|x| x.uid == m).unwrap().revive,
        Fx::ZERO
    );
}

#[test]
fn looking_does_not_move_the_clock() {
    let mut g = new_game(3);
    let (m, b) = bench(&mut g);
    run(&mut g, 30);
    let before = (mob(&g, m), boss(&g, b), g.s.time);
    for _ in 0..50 {
        g.query("unitHealth", &[]);
    }
    assert_eq!(
        (mob(&g, m), boss(&g, b), g.s.time),
        before,
        "暂停时查看不推进"
    );
}

#[test]
fn big_steps_and_small_steps_end_in_the_same_place() {
    // 倍速是一帧里多推几步；步子大小不该改变仓库里的结果。
    let mut a = new_game(3);
    let mut b = new_game(3);
    let (m, lord) = bench(&mut a);
    bench(&mut b);
    run(&mut a, 300);
    for _ in 0..60 {
        b.step(fx(0.5));
    }
    let cap = a.mob_max(a.s.mobs.iter().find(|x| x.uid == m).unwrap()).hp;
    assert!((hp(&a, m) - hp(&b, m)).abs() < cap * fx(0.001));
    for t in [tag::BURN, tag::POISON, tag::FEAR] {
        assert_eq!(stacks(&a, m, t), stacks(&b, m, t));
    }
    let bh = |g: &Game| g.s.bosses.iter().find(|x| x.uid == lord).unwrap().hp;
    assert!((bh(&a) - bh(&b)).abs() < bh(&a) * fx(0.001));
}

#[test]
fn saving_and_loading_midway_changes_nothing() {
    let mut a = new_game(3);
    let (m, lord) = bench(&mut a);
    run(&mut a, 40);
    let mut b = new_game(103);
    a.s.last_seen = Fx::from_f64(T0);
    assert_eq!(
        b.try_load_save_with(&a.export_save(), Fx::from_f64(T0), false),
        Ok(())
    );
    assert_eq!(mob(&a, m), mob(&b, m));
    run(&mut a, 80);
    run(&mut b, 80);
    assert_eq!(mob(&a, m), mob(&b, m));
    assert_eq!(boss(&a, lord), boss(&b, lord));
}

#[test]
fn offline_moves_the_warehouse_exactly_as_online_would() {
    // 在线 340 秒
    let mut a = new_game(3);
    let (m, lord) = bench(&mut a);
    run(&mut a, 3400);
    // 在线 40 秒，离开 2400 秒（离线倍率 25% × 时间倍率 0.5 = 推进 300 秒）
    let mut b = new_game(3);
    bench(&mut b);
    run(&mut b, 400);
    assert_eq!(b.offline_rate(), fx(0.25), "这条用例按 25% 写的");
    assert_eq!(b.db.c.balance.time_scale, Some(fx(0.5)));
    b.s.last_seen = Fx::from_f64(T0);
    let raw = b.export_save();
    let mut b = new_game(103);
    assert_eq!(
        b.try_load_save_with(&raw, Fx::from_f64(T0 + 2400.0 * 1000.0), false),
        Ok(())
    );
    assert_eq!(mob(&a, m), mob(&b, m));
    assert_eq!(boss(&a, lord), boss(&b, lord));
    a.drain_fx();
    b.drain_fx();
    assert_eq!(state(&a), state(&b));
}

#[test]
fn unit_health_tells_how_long_until_a_downed_unit_gets_up() {
    let mut g = new_game(3);
    let (m, lord) = bench(&mut g);
    let health =
        |g: &mut Game, key: String| g.query("unitHealth", &[])["units"][key]["revive"].clone();
    assert!(
        health(&mut g, format!("mob:{m}")).is_null(),
        "站着的没有这一项"
    );
    {
        let x = g.s.mobs.iter_mut().find(|x| x.uid == m).unwrap();
        x.hp = Fx::ZERO;
        x.revive = Fx::ONE;
        let b = g.s.bosses.iter_mut().find(|x| x.uid == lord).unwrap();
        b.hp = Fx::ZERO;
        b.revive = fx(9.0);
        b.revive_max = Some(fx(15.0));
    }
    let total = g.b().mob_revive_s;
    let r = health(&mut g, format!("mob:{m}"));
    assert_eq!(
        (r["left"].as_f64(), r["total"].as_f64()),
        (Some(total.to_f64()), Some(total.to_f64()))
    );
    run(&mut g, 50);
    let r = health(&mut g, format!("mob:{m}"));
    assert!(
        (r["left"].as_f64().unwrap() - (total.to_f64() - 5.0)).abs() < 0.01,
        "{r}"
    );
    let r = health(&mut g, format!("boss:{lord}"));
    assert!(
        (r["left"].as_f64().unwrap() - 4.0).abs() < 0.01 && r["total"].as_f64() == Some(15.0),
        "{r}"
    );
}
