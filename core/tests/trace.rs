//! 事实记录（#235 “规则与表现的接口”）：开不开不影响局面；从事实里读得出总案回放表要的东西。
use serde_json::Value;
use tower::fight::Unit;
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;
use tower::state::tag;

fn new_game(seed: u32) -> Game {
    Game::from_json(include_str!("../../content/tower.json"), seed).unwrap()
}

/// 走到第一层有来客在场，清空他们身上的状态，撤掉部下和道具（只看反应本身）。
fn with_guests(boss: Option<&str>, at_least: usize) -> (Game, Vec<Unit>) {
    let mut g = new_game(7);
    let here = loop {
        g.step(fx(0.1));
        let here = g.here(0);
        if here.len() >= at_least {
            break here;
        }
    };
    if let Some(b) = boss {
        let uid = g.s.floors[0].boss.unwrap();
        g.s.bosses.iter_mut().find(|x| x.uid == uid).unwrap().id = Id::of(b);
    }
    g.s.floors[0].rx_seen.clear();
    g.s.floors[0].mobs.iter_mut().for_each(|m| *m = None);
    g.s.floors[0].items.iter_mut().for_each(|m| *m = None);
    for &vi in &here {
        g.s.visitors[vi].st = Default::default();
    }
    g.set_trace(true);
    (g, here.into_iter().map(Unit::V).collect())
}

fn of<'a>(rows: &'a [Value], ty: &str) -> Vec<&'a Value> {
    rows.iter().filter(|r| r["type"] == ty).collect()
}

/// 开着记录和关着记录，同种子同步数，存档逐字节一样；记录里编号只增。
#[test]
fn tracing_does_not_change_the_game() {
    let (mut a, mut b) = (new_game(11), new_game(11));
    b.set_trace(true);
    let mut last = 0;
    let mut n = 0;
    for i in 0..6000 {
        a.step(fx(0.1));
        b.step(fx(0.1));
        if i % 50 == 0 {
            for r in b.drain_trace() {
                let seq = r["seq"].as_u64().unwrap();
                assert!(seq > last);
                assert!(r["by"].as_u64().is_none_or(|by| by < seq));
                last = seq;
                n += 1;
            }
        }
    }
    assert!(n > 1000, "十分钟里应该有不少事：{n}");
    assert_eq!(b.trace_lost(), 0);
    assert_eq!(
        serde_json::to_string(&a.s).unwrap(),
        serde_json::to_string(&b.s).unwrap()
    );
}

/// 把层数变化的事实依次套上去，得到的就是每个人最后身上的层数（出场自带的携宝不算变化，从第一条的 `was` 起算）。
#[test]
fn tag_facts_replay_to_the_final_layers() {
    let mut g = new_game(5);
    g.set_trace(true);
    for _ in 0..1200 {
        g.step(fx(0.1));
    }
    // 提速后两分钟整可能是两队之间。等在场者身上确实有可回放的层数。
    for _ in 0..100 {
        if g.s
            .visitors
            .iter()
            .any(|v| (0..7).any(|t| v.st.bag.n(t) > 0))
        {
            break;
        }
        g.step(fx(0.1));
    }
    let rows = g.drain_trace();
    assert_eq!(g.trace_lost(), 0);
    let mut bags: std::collections::BTreeMap<(u64, u32), i64> = Default::default();
    for r in of(&rows, "tag") {
        let Some(vid) = r["who"]["vid"].as_u64() else {
            continue;
        };
        let t = tag::of(r["tag"].as_str().unwrap()).unwrap();
        let was = r["was"].as_i64().unwrap();
        let had = *bags
            .entry((vid, t))
            .or_insert(if t == tag::LADEN { was } else { 0 });
        assert_eq!(had, was, "{r}");
        assert_ne!(was, r["now"].as_i64().unwrap());
        bags.insert((vid, t), r["now"].as_i64().unwrap());
    }
    assert!(
        bags.len() > 20,
        "两分钟里应该有不少层数变化：{}",
        bags.len()
    );
    let mut checked = 0;
    for v in &g.s.visitors {
        for t in 0..7 {
            if let Some(&n) = bags.get(&(v.id as u64, t)) {
                assert_eq!(n, v.st.bag.n(t) as i64, "vid {} tag {t}", v.id);
                checked += 1;
            }
        }
    }
    assert!(checked > 0);
}

/// 回放表第二行：两层火、三层毒，获得油。普通层：引燃消耗油，火到五，毒还是三。
#[test]
fn plain_ignite_shows_what_it_ate() {
    let (mut g, us) = with_guests(None, 1);
    let u = us[0];
    g.gain(u, tag::BURN, fx(2.0), Fx::ONE, 0);
    g.gain(u, tag::POISON, fx(3.0), Fx::ONE, 0);
    g.drain_trace();
    g.gain(u, tag::OIL, Fx::ONE, Fx::ONE, 0);
    let rows = g.drain_trace();
    let rx = of(&rows, "react");
    assert_eq!(rx.len(), 1);
    let r = rx[0];
    assert_eq!(r["rid"], "ignite");
    assert_eq!(r["free"], false);
    assert_eq!(r["eaten"]["tag"], "oil");
    assert_eq!(r["eaten"]["n"], 1);
    // 它引出的层数变化都指着它：油 1→0（消耗），火 2→5（加）
    let kids: Vec<_> = of(&rows, "tag")
        .into_iter()
        .filter(|t| t["by"] == r["seq"])
        .map(|t| {
            (
                t["tag"].as_str().unwrap(),
                t["was"].as_i64().unwrap(),
                t["now"].as_i64().unwrap(),
                t["how"].as_str().unwrap(),
            )
        })
        .collect();
    assert_eq!(kids, [("oil", 1, 0, "eat"), ("burn", 2, 5, "add")]);
}

/// 幻术师层：反应发生了，但没有实际消耗，分得清。
#[test]
fn a_free_reaction_fires_without_eating() {
    let (mut g, us) = with_guests(Some("doppel"), 1);
    let u = us[0];
    g.gain(u, tag::BURN, fx(2.0), Fx::ONE, 0);
    g.gain(u, tag::POISON, fx(3.0), Fx::ONE, 0);
    g.drain_trace();
    g.gain(u, tag::OIL, Fx::ONE, Fx::ONE, 0);
    let rows = g.drain_trace();
    let rx: Vec<_> = of(&rows, "react")
        .into_iter()
        .map(|r| {
            (
                r["rid"].as_str().unwrap(),
                r["free"].as_bool().unwrap(),
                r["eaten"].is_null(),
            )
        })
        .collect();
    assert_eq!(
        &rx[..3],
        [
            ("ignite", true, true),
            ("toxic_oil", true, true),
            ("plague_blast", true, true)
        ]
    );
    assert!(
        of(&rows, "tag").iter().all(|t| t["how"] != "eat"),
        "没有“消耗了油”"
    );
    // 毒 3→6 是毒油乘出来的，毒爆是它引出来的
    let mul = of(&rows, "tag")
        .into_iter()
        .find(|t| t["how"] == "mul")
        .unwrap();
    assert_eq!(
        (
            mul["tag"].as_str(),
            mul["was"].as_i64(),
            mul["now"].as_i64()
        ),
        (Some("poison"), Some(3), Some(6))
    );
    let blast = of(&rows, "react")
        .into_iter()
        .find(|r| r["rid"] == "plague_blast")
        .unwrap();
    let oil = of(&rows, "react")
        .into_iter()
        .find(|r| r["rid"] == "toxic_oil")
        .unwrap();
    assert_eq!(blast["by"], oil["seq"]);
}

/// 回放表第一行：同一拍两个人各自毒爆，是两条独立的事实，各有各的目标和伤害。
#[test]
fn two_blasts_keep_their_own_targets() {
    let (mut g, us) = with_guests(None, 2);
    for &u in &us[..2] {
        g.gain(u, tag::BURN, fx(5.0), Fx::ONE, 0);
    }
    g.drain_trace();
    for &u in &us[..2] {
        g.gain(u, tag::POISON, fx(5.0), Fx::ONE, 0);
    }
    let rows = g.drain_trace();
    let blasts: Vec<_> = of(&rows, "react")
        .into_iter()
        .filter(|r| r["rid"] == "plague_blast")
        .collect();
    assert_eq!(blasts.len(), 2);
    assert_ne!(blasts[0]["who"]["vid"], blasts[1]["who"]["vid"]);
    assert_eq!(blasts[0]["at"], blasts[1]["at"]);
    for b in blasts {
        assert!(b["n"].as_f64().unwrap() > 0.0, "实际伤害");
        assert_eq!(b["eaten"]["tag"], "poison");
    }
}

/// 丢包和拾取找得到两端：谁交出几份，落在哪层，后来谁捡走几份。
#[test]
fn dropped_loot_can_be_followed_to_who_picks_it_up() {
    let (mut g, us) = with_guests(None, 1);
    let u = us[0];
    g.gain(u, tag::LADEN, fx(2.0), Fx::ONE, 0);
    g.drain_trace();
    g.gain(u, tag::FEAR, fx(5.0), Fx::ONE, 0);
    let rows = g.drain_trace();
    let drop = of(&rows, "drop")[0];
    let rx = of(&rows, "react")
        .into_iter()
        .find(|r| r["rid"] == "drop_loot")
        .unwrap();
    assert_eq!(drop["by"], rx["seq"]);
    assert_eq!(drop["n"].as_f64(), Some(2.0));
    assert_eq!(rx["eaten"]["tag"], "laden");
    // 往下走，直到有人进这一层捡走
    let mut picked = None;
    for _ in 0..3000 {
        g.step(fx(0.1));
        if let Some(p) = g
            .drain_trace()
            .into_iter()
            .find(|r| r["type"] == "pickup" && r["fi"] == 0)
        {
            picked = Some(p);
            break;
        }
    }
    let p = picked.expect("后来的人捡走");
    assert_eq!(p["n"].as_f64(), Some(2.0));
    assert_ne!(p["vid"], drop["vid"]);
}

/// 逐事件溯源：每次命中、每次因句子获得的标签，顺着 `by` 都走得到一条 `say`，上面写着谁、哪个槽。
#[test]
fn every_hit_can_be_followed_to_the_sentence_behind_it() {
    let mut g = new_game(7);
    g.set_trace(true);
    let mut rows = vec![];
    for _ in 0..3000 {
        g.step(fx(0.1));
        rows.extend(g.drain_trace());
    }
    let by: std::collections::HashMap<u64, &Value> = rows
        .iter()
        .map(|r| (r["seq"].as_u64().unwrap(), r))
        .collect();
    let say_of = |r: &Value| -> Option<Value> {
        let mut seq = r["by"].as_u64();
        while let Some(up) = seq.and_then(|s| by.get(&s)) {
            if up["type"] == "say" {
                return Some((*up).clone());
            }
            seq = up["by"].as_u64();
        }
        None
    };
    let says = of(&rows, "say");
    let hits = of(&rows, "hit");
    assert!(hits.len() > 100 && !says.is_empty());
    for h in &hits {
        let s = say_of(h).unwrap_or_else(|| panic!("这次命中没有来源：{h}"));
        // 玩家技能没有“谁”，写的是技能名
        assert!(s["from"].is_object() || s["via"] == "skill");
    }
    // 没引出任何事的句子不留
    for s in &says {
        let seq = s["seq"].as_u64().unwrap();
        assert!(
            rows.iter().any(|r| r["by"].as_u64() == Some(seq)),
            "空的 say：{s}"
        );
    }
    // 五种来源都出现过：道具固有效果、普通攻击、词条句、固定句、技能
    for via in ["pulse", "attack", "line", "say", "skill"] {
        assert!(says.iter().any(|s| s["via"] == via), "没见到 {via}");
    }
    // 词条句写着第几句
    assert!(says
        .iter()
        .filter(|s| s["via"] == "line")
        .all(|s| s["k"].is_u64()));
}
