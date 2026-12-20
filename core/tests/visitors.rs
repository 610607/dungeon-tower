//! 个体从入塔到驻守，及悬赏的委托边界。
use tower::{
    fx::{fx, Fx},
    game::Game,
};

fn trade() -> Game {
    let mut g = Game::from_json(include_str!("../../content/tower.json"), 37).unwrap();
    g.s.open.push("trade".into());
    g.s.open.push("outpost".into());
    g.s.region = "trade".into();
    for id in ["capture", "recruit"] {
        g.s.runes.insert(tower::id::Id::of(id), Fx::ONE);
    }
    g.s.visitors.clear();
    g.s.parties.clear();
    g.s.windows.clear();
    g.s.magic = tower::gold::Gold::of(fx(1e8));
    g.s.spawn_t = fx(10.);
    g
}
fn reload(g: &Game) -> Game {
    let mut r = trade();
    assert!(r.load_save(&g.export_save(), Fx::ZERO));
    r
}
#[test]
fn one_person_through_watch_jail_save_and_recruit() {
    let mut g = trade();
    g.spawn_party(false);
    g.s.visitors[0].kind = "priest".into();
    let v = g.s.visitors[0].clone();
    assert!(!v.lines.is_empty());
    g.s.watch = Some(v.id);
    g.s.jail_filter = 6;
    g.s.visitors[0].hp = Fx::ZERO;
    g.s.visitors[0].sp = Fx::ONE;
    g.reband(0);
    g.settle(0, 0, None);
    assert!(g.s.watch.is_none());
    assert_eq!(g.s.maps, 1);
    let mut g = reload(&g);
    let e = g.s.jail.as_ref().unwrap()[0].clone();
    assert_eq!((e.visitor_id, e.persona, e.nm), (v.id, v.persona, v.nm));
    assert_eq!(e.lines, v.lines);
    g.s.magic = tower::gold::Gold::of(Fx::ZERO);
    assert_eq!(g.recruit(e.id)["ok"], false);
    g.s.magic = tower::gold::Gold::of(fx(1e8));
    let got = g.recruit(e.id);
    let m = g.mob_ref(got["uid"].as_u64().unwrap() as u32).unwrap();
    assert_eq!(
        (m.visitor_id, m.persona, m.nm, m.ilvl, m.lock),
        (Some(v.id), v.persona, v.nm, v.ilvl, Some(true))
    );
    assert_eq!(m.lines, v.lines);
    let left = g.s.magic;
    assert_eq!(g.recruit(e.id)["ok"], false);
    assert_eq!(left, g.s.magic);
}
#[test]
fn half_is_not_surrender_and_ransom_filter_respects_a_full_cell() {
    let mut g = trade();
    g.s.jail_filter = 7;
    g.spawn_party(false);
    g.s.visitors[0].hp = Fx::ZERO;
    g.s.visitors[0].sp_max = fx(100.);
    g.s.visitors[0].sp = fx(50.);
    g.reband(0);
    g.settle(0, 0, None);
    assert_eq!(g.s.visitors[0].end.as_deref(), Some("dead"));
    for kind in ["merchant", "priest", "knight"] {
        let i = g.s.visitors.len();
        g.spawn_party(false);
        g.s.visitors[i].kind = kind.into();
        g.settle(i, 0, Some("dual"));
    }
    let jail = g.s.jail.as_ref().unwrap();
    assert_eq!(jail.len(), 1);
    assert_eq!(jail[0].kind, "priest");
    assert_eq!(g.s.missed, 1);
}
#[test]
fn old_captives_get_stable_lines_and_leader_can_stay_a_mob() {
    let mut g = trade();
    g.s.jail = Some(vec![tower::state::Captive {
        id: 81,
        kind: "knight".into(),
        leader: true,
        rar: fx(3.),
        bounty: Fx::ONE,
        ..Default::default()
    }]);
    for m in &mut g.s.mobs {
        m.persona = Default::default();
    }
    let g = reload(&g);
    let e = &g.s.jail.as_ref().unwrap()[0];
    assert!(e.legacy && !e.lines.is_empty() && !e.persona.is_empty());
    assert!(g.s.mobs.iter().all(|m| !m.persona.is_empty()));
    let mut g2 = reload(&g);
    assert_eq!(g.s.jail, g2.s.jail);
    assert_eq!(g2.recruit(81)["kind"], "mob");
}
#[test]
fn retry_reuses_the_crew_and_only_target_pays_once() {
    let mut g = trade();
    g.s.map_open = true;
    g.s.maps = 1;
    assert!(g.contract_cmd("mage", 3));
    assert_eq!(g.s.maps, 0);
    let crew = g.s.contract.as_ref().unwrap().crew.clone();
    assert!(crew[0].rar >= fx(3.) && crew[1..].iter().all(|v| v.rar < fx(3.)));
    assert!(g.contract_cmd("cancel", 0));
    assert_eq!(g.s.maps, 1);
    assert!(g.contract_cmd("retry", 1));
    g.step(fx(0.1));
    assert!(!g.contract_cmd("cancel", 0));
    let n = g.s.items.len();
    g.settle(1, 0, Some("dual"));
    g.settle(0, 0, Some("escaped"));
    g.step(fx(0.1));
    assert_eq!(g.s.items.len(), n);
    assert_eq!(g.s.maps, 0);
    assert!(g.s.jail.iter().flatten().next().is_none());
    let mut g = reload(&g);
    assert!(g.contract_cmd("retry", 1));
    assert_eq!(crew, g.s.contract.as_ref().unwrap().crew);
    g.step(fx(0.1));
    g.settle(0, 0, Some("dual"));
    g.step(fx(0.1));
    g.step(fx(0.1));
    assert!(g.s.contract.is_none());
    assert_eq!(g.s.items.len(), n + 1);
    assert_eq!(g.s.items.last().unwrap().id, "frost");
    assert_eq!(g.s.jail.as_ref().unwrap()[0].visitor_id, crew[0].id);
    assert!(!g.contract_cmd("retry", 1));
}

#[test]
fn daily_party_credits_a_stop_immediately_even_if_another_escapes() {
    let mut g = trade();
    // 走日常调度而非旧档的整队入口。
    for _ in 0..50 {
        g.s.spawn_t = Fx::ZERO;
        g.step(fx(0.1));
        if g.s.visitors.len() >= 2 {
            break;
        }
        g.settle(0, 0, Some("escaped"));
        g.step(fx(0.1));
    }
    assert!(g.s.parties[0].stream);
    let n = g.s.visitors.len();
    assert!(n >= 2);
    g.s.spawn_t = fx(60.);
    g.s.pack_t
        .get_or_insert_with(Default::default)
        .insert("trade".into(), fx(50.));
    let before = g.s.recent_parties.len();
    g.settle(0, 0, Some("dead"));
    g.step(fx(0.1));
    assert!(g.s.visitors[0].paid);
    assert_eq!(g.s.recent_parties.len(), before + 1);
    let credit = g.s.recent_parties.last().unwrap().credit;
    assert_eq!(credit, fx(60.) / g.db.region("trade").flow_cap.unwrap());
    let mut g = reload(&g);
    for i in 1..n {
        g.settle(i, 0, Some("escaped"));
    }
    g.step(fx(0.1));
    g.step(fx(0.1));
    assert_eq!(g.s.recent_parties.len(), before + n);
    assert_eq!(
        g.s.recent_parties
            .iter()
            .skip(before)
            .fold(Fx::ZERO, |a, x| a + x.credit),
        credit
    );
}

#[cfg(feature = "card-lab")]
#[test]
fn leader_offer_matches_the_enlisted_person_and_cannot_be_spent_twice() {
    use serde_json::json;
    let mut g = Game::from_json(include_str!("../../content/tower.json"), 45).unwrap();
    g.seed_card_lab();
    assert!(g.seed_encounter());
    assert!(!g.seed_encounter());
    let vid = g.s.visitors[1].id;
    assert_eq!(g.cmd("watchVisitor", &[json!(vid)])["ok"], true);
    g.s.visitors[1].hp = Fx::ZERO;
    g.reband(1);
    g.settle(1, 0, None);
    let id = g.s.jail.as_ref().unwrap()[0].id;
    let before = g.export_save();
    let preview = g.query("leaderStats", &[json!(id)]);
    assert_eq!(before, g.export_save());
    let got = g.enlist(id, true);
    assert_eq!(got["kind"], "boss");
    let b = g.s.bosses.last().unwrap();
    assert_eq!(b.visitor_id, Some(vid));
    assert_eq!(preview["hp"], json!(b.hp));
    assert_eq!(preview["atk"], json!(g.boss_max(b).atk));
    let left = g.s.magic;
    assert_eq!(g.enlist(id, true)["ok"], false);
    assert_eq!(left, g.s.magic);
}
