//! 分层战报（#235，docs/design/33-floor-report.md）：每层最近一段来客的结果，换装翻页。
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;

const DATA: &str = include_str!("../../content/tower.json");

fn run(g: &mut Game, secs: f64) {
    for _ in 0..(secs * 10.0) as usize {
        g.step(fx(0.1));
    }
    g.drain_fx();
}
fn num(v: &serde_json::Value) -> f64 {
    v.as_f64().unwrap_or(0.0)
}

#[test]
fn report_adds_up_with_the_tower_totals() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    run(&mut g, 300.0);
    let r = g.floor_report(0);
    let now = &r["now"];
    let n = num(&now["n"]);
    assert!(n > 0.0 && n <= 50.0, "{now}");
    // 来的人 = 还在的 + 各种结局
    let ended: f64 = now["ends"].as_object().unwrap().values().map(num).sum();
    assert_eq!(n, num(&now["here"]) + ended);
    // 只有一层：留下的就是没走出去的
    let out = num(&now["ends"]["escaped"]);
    assert_eq!(num(&now["held"]), ended - out);
    assert!(num(&now["gain"]) > 0.0);
    // 每层的反应次数不超过全塔这层记的
    for x in now["rx"].as_array().unwrap() {
        let id = x["id"].as_str().unwrap();
        let all =
            g.s.stat
                .as_ref()
                .and_then(|m| m.get(&format!("rxf:0:{id}")).copied());
        assert!(num(&x["n"]) <= all.map_or(0.0, |v| v.to_f64()), "{id}");
    }
    assert!(r["prev"].is_null(), "没换过装");
}

#[test]
fn report_keeps_the_last_fifty() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    run(&mut g, 1800.0);
    assert_eq!(num(&g.floor_report(0)["now"]["n"]), 50.0);
    assert_eq!(g.s.floors[0].log.as_ref().unwrap().now.len(), 50);
}

#[test]
fn changing_the_floor_turns_the_page() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    run(&mut g, 200.0);
    let before = g.floor_report(0)["now"].clone();
    assert!(num(&before["n"]) > 0.0);
    // 换掉一只部下：下一名来客进层时翻页
    let m = g.s.floors[0].mobs.iter().flatten().next().copied().unwrap();
    g.mob_mut(m).unwrap().id = Id::of("zombie");
    run(&mut g, 200.0);
    let r = g.floor_report(0);
    assert!(num(&r["prev"]["n"]) >= num(&before["n"]), "换之前的留着");
    assert!(num(&r["now"]["n"]) > 0.0);
    // 升级不算换装
    let sig = g.s.floors[0].log.as_ref().unwrap().sig.clone();
    g.mob_mut(m).unwrap().lv += Fx::ONE;
    run(&mut g, 100.0);
    assert_eq!(g.s.floors[0].log.as_ref().unwrap().sig, sig);
}

#[test]
fn report_survives_a_save() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    run(&mut g, 200.0);
    let raw = g.export_save();
    let mut h = Game::from_json(DATA, 1).unwrap();
    h.try_load_save(&raw, Fx::ZERO).unwrap();
    assert_eq!(h.floor_report(0), g.floor_report(0));
}

#[test]
fn report_does_not_change_the_fight() {
    // 同一个种子跑两遍，战报只是旁边记账：结果一样（和定型对照一起看）
    let mut a = Game::from_json(DATA, 11).unwrap();
    let mut b = Game::from_json(DATA, 11).unwrap();
    run(&mut a, 300.0);
    run(&mut b, 300.0);
    assert_eq!(a.s.total_magic, b.s.total_magic);
    assert_eq!(a.floor_report(0), b.floor_report(0));
}
