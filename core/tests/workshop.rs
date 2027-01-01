//! 工坊选料、候选、培养、对比的视图（#341，docs/view-api.md）：选出来的料命令都收，
//! 预设里用着的、锁着的、上阵的不选。
use serde_json::{json, Value};
use tower::fx::{fx, Fx};
use tower::game::Game;

const DATA: &str = include_str!("../../content/tower.json");
const LATE: &str = include_str!("../../web/preview/late.save");

fn late() -> Game {
    let mut g = Game::from_json(DATA, 7).unwrap();
    assert!(g.load_save(LATE, Fx::ZERO));
    g.s.magic = Default::default();
    g.s.magic += fx(9.0e12);
    g.s.dust = fx(1.0e6);
    g
}
/// 仓库里多几只一样的部下，隔一只标成垃圾。返回它们的键。
fn stocked() -> (Game, Vec<String>) {
    let mut g = late();
    let mut m = g.s.mobs[0].clone();
    (m.rar, m.lock, m.lines) = (Fx::ZERO, None, vec![]);
    let keys = (0..8).map(|i| {
        m.uid = 800_000 + i;
        m.junk = (i % 2 == 0).then_some(true);
        g.s.mobs.push(m.clone());
        format!("mob:{}", m.uid)
    });
    let keys = keys.collect();
    (g, keys)
}
fn list(v: &Value) -> Vec<String> {
    v.as_array()
        .unwrap()
        .iter()
        .map(|k| k.as_str().unwrap().into())
        .collect()
}
fn work(g: &mut Game, op: &str, keys: &Value, keep: &Value) -> Value {
    g.cmd(
        "cardWork",
        &[json!({ "op": op, "keys": keys, "protected": keep, "preview": true })],
    )
}

#[test]
fn scrap_takes_loose_junk_only() {
    let (mut g, keys) = stocked();
    let all = json!(keys);
    let pick = g.work_fill("scrap", &all, &json!([]));
    assert_eq!(
        list(&pick),
        [&keys[0], &keys[2], &keys[4], &keys[6]].map(String::from)
    );
    assert_eq!(work(&mut g, "scrap", &pick, &json!([]))["ok"], true);
    // 界面的预设里用着的不选；锁着的、上阵的也不选
    let keep = json!([keys[0]]);
    let n = g.s.mobs.len();
    g.s.mobs[n - 6].lock = Some(true);
    let at = g.s.mobs[n - 4].uid;
    g.s.floors[0].mobs[0] = Some(at);
    assert_eq!(list(&g.work_fill("scrap", &all, &keep)), [keys[6].clone()]);
}

#[test]
fn merge_takes_one_full_set() {
    let (mut g, keys) = stocked();
    let all = json!(keys);
    let pick = g.work_fill("merge", &all, &json!([]));
    let need = g.query("cubeNeed", &[json!("mob")]);
    assert_eq!(Some(list(&pick).len() as f64), need.as_f64());
    assert_eq!(work(&mut g, "merge", &pick, &json!([]))["ok"], true);
    // 凑不齐就一张不选
    let few = json!(keys[..1]);
    assert_eq!(g.work_fill("merge", &few, &json!([])), json!([]));
}

#[test]
fn recipe_picks_refine() {
    let mut g = late();
    let mut tried = 0;
    for glyph in g.s.glyphs.clone() {
        let key = format!("glyph:{}", glyph.uid);
        let r = g.recipe(&key, &json!([]));
        let Some(picks) = r["picks"].as_array() else {
            continue;
        };
        let (mut sum, mut use_) = (0.0, vec![]);
        for p in picks {
            assert_ne!(p["uid"], json!(glyph.uid));
            if sum < r["need"].as_f64().unwrap() {
                sum += p["points"].as_f64().unwrap();
                use_.push(p["uid"].clone());
            }
        }
        if sum < r["need"].as_f64().unwrap() {
            continue;
        }
        // 选过的料被界面的预设用着，就不再选
        let keep = json!([picks[0]["key"]]);
        let again = g.recipe(&key, &keep);
        assert!(!again["picks"].as_array().unwrap().contains(&picks[0]));
        let s = g.s.clone();
        let r = g.cmd(
            "refine",
            &[json!(glyph.uid), json!(0), json!(0), json!(use_)],
        );
        assert_eq!(r["ok"], true, "{key} {r}");
        g.s = s;
        tried += 1;
        if tried == 5 {
            break;
        }
    }
    assert!(tried > 0, "没有一块符文凑得齐料");
    assert_eq!(g.recipe("mob:1", &json!([])), json!({}));
    assert_eq!(g.recipe("glyph:1", &json!([])), json!({}));
}

#[test]
fn candidates_are_the_same_kind_and_sorted() {
    let (g, _) = stocked();
    let home = g.s.floors[0].mobs.iter().flatten().next().copied().unwrap();
    let placed: Vec<String> =
        g.s.floors
            .iter()
            .flat_map(|f| f.mobs.iter().flatten())
            .map(|u| format!("mob:{u}"))
            .collect();
    let on = list(&g.candidates(&format!("mob:{home}")));
    let off = list(&g.candidates("mob:800000"));
    assert!(!on.contains(&format!("mob:{home}")));
    assert!(on.iter().chain(&off).all(|k| k.starts_with("mob:")));
    assert!(!placed.contains(&on[0]), "阵上的先看仓库里的");
    assert!(placed.contains(&off[0]), "仓库里的先看阵上的");
    assert!(on.iter().filter(|k| !placed.contains(k)).count() <= 40);
    assert_eq!(g.candidates("mob:1"), json!([]));
    assert_eq!(g.candidates("?"), json!([]));
}

#[test]
fn growth_compare_and_lineup_follow_the_state() {
    let mut g = late();
    let boss = g.s.bosses[0].uid;
    let can = g.query("awCost", &[json!(boss)]);
    assert_eq!(g.growth(&format!("boss:{boss}"))["awake"], can);
    let keys = list(&g.lineup()[0]);
    assert!(keys.iter().any(|k| k.starts_with("boss:")));
    let f = &g.s.floors[0];
    let n = f.mobs.iter().flatten().count() + f.items.iter().flatten().count();
    assert_eq!(keys.len(), n + 1);
    let all = g.query(
        "warehouseProjection",
        &[json!({ "query": {}, "includeRows": true })],
    );
    let mobs: Vec<&Value> = keys
        .iter()
        .filter(|k| k.starts_with("mob:"))
        .map(|k| &all["rows"][k])
        .collect();
    if let [a, b, ..] = mobs[..] {
        let r = g.query("compareCards", &[json!([a, b])]);
        assert_eq!(r["power"].as_array().unwrap().len(), 2, "{r}");
    }
}

#[test]
fn terms_give_the_form_and_the_number() {
    let g = late();
    let t = |id: &str, v: f64, pos| g.term(id, fx(v), pos);
    let step = g.b().tier_step.unwrap().to_f64();
    // 燃烧带火：倍率，保留一位；中毒不带伤害：层数，取整
    let burn = t("burn", 3.0, 0);
    assert_eq!(burn["form"], "do_hit");
    assert_eq!((&burn["x"], &burn["elem"]), (&json!(true), &json!("fire")));
    assert_eq!(
        burn["n"].as_f64(),
        Some((2.0 * (1.0 + 2.0 * step) * 10.0).round() / 10.0)
    );
    let poison = t("poison", 1.0, 0);
    assert_eq!(
        (&poison["form"], poison["n"].as_f64()),
        (&json!("do_tag"), Some(2.0))
    );
    assert_eq!(t("poison", 1.0, 2)["form"], "when_state");
    assert_eq!(t("attack", 1.0, 2)["form"], "when_event");
    assert_eq!(t("attack", 1.0, 0)["form"], "do_event");
    assert!(
        t("attack", 1.0, 0)["amount"].is_null(),
        "触发别的句子，没有大小可比"
    );
    let any = t("any2", 1.0, 1);
    assert_eq!(
        (&any["form"], any["n"].as_f64()),
        (&json!("aim"), Some(2.0))
    );
    assert_eq!(
        t("nth3", 5.0, 2)["n"].as_f64(),
        Some(3.0),
        "第几次不随品阶变"
    );
    for id in ["", "pulse"] {
        assert_eq!(t(id, 1.0, 2), json!({ "form": "none" }));
    }
}

#[test]
fn card_terms_cover_every_card() {
    let g = late();
    for m in &g.s.mobs {
        let t = g.card_terms(&format!("mob:{}", m.uid));
        let pages = t["pages"].as_array().unwrap();
        assert_eq!(pages.len(), m.lines.len());
        for (i, p) in pages.iter().enumerate() {
            let at: Vec<_> = p
                .as_array()
                .unwrap()
                .iter()
                .map(|q| q["pos"].clone())
                .collect();
            assert_eq!(json!(at), json!([3 * i + 2, 3 * i + 1, 3 * i]));
        }
    }
    for r in &g.s.glyphs {
        let t = g.card_terms(&format!("glyph:{}", r.uid));
        assert_eq!(t["effects"][2]["id"], json!(r.id));
    }
    for none in ["mob:1", "boss:1", "glyph:1", "x"] {
        assert_eq!(g.card_terms(none), json!({}));
    }
}
