//! 城务各页的视图和操作（#341，docs/view-api.md）：每页照局面列对，列着能做的都做得成，
//! 列着不能做的核心也不收，过时的操作进不来，看一遍不改局面。
use serde_json::{json, Value};
use tower::fx::{fx, Fx};
use tower::game::Game;
use tower::id::Id;
use tower::state::Captive;

const DATA: &str = include_str!("../../content/tower.json");
const LATE: &str = include_str!("../../web/preview/late.save");

fn late() -> Game {
    let mut g = Game::from_json(DATA, 7).unwrap();
    assert!(g.load_save(LATE, Fx::ZERO));
    g
}
/// 牢里有三名首领、钱和令都够、难度全开。
fn rich() -> Game {
    let mut g = late();
    for r in g.db.c.runes.clone() {
        let stat = r.stat.as_ref().map_or(r.id.to_string(), |s| s.to_string());
        if ["capture", "recruit", "jail"]
            .iter()
            .any(|k| stat.starts_with(k))
        {
            g.s.runes.insert(r.id, r.max);
        }
    }
    g.s.magic = Default::default();
    g.s.magic += fx(9.0e12);
    g.s.souls = Some(fx(999.0));
    g.s.map_open = true;
    g.s.maps = 5;
    g.s.tier_max = Some(fx(2.0));
    g.s.jail = Some(
        ["knight", "priest", "mage"]
            .iter()
            .enumerate()
            .map(|(i, k)| Captive {
                id: 9000 + i as u32,
                visitor_id: 9000 + i as u32,
                kind: Id::of(k),
                persona: Id::of("plain"),
                region: g.s.region,
                bounty: fx(1000.0),
                ilvl: fx(10.0),
                lv: fx(3.0),
                rar: fx(i as f64),
                leader: true,
                ..Captive::default()
            })
            .collect(),
    );
    g
}
fn poor() -> Game {
    let mut g = rich();
    g.s.magic = Default::default();
    g.s.souls = Some(Fx::ZERO);
    g.s.maps = 0;
    g
}
fn hunting(order: &[&str]) -> Game {
    let mut g = rich();
    assert_eq!(g.cmd("contract", &[json!("priest"), json!(3)])["ok"], true);
    for o in order {
        assert_eq!(g.cmd("contract", &[json!(o), json!(1)])["ok"], true);
    }
    g
}
fn specced() -> Game {
    let mut g = rich();
    let uid = g.s.bosses[0].uid;
    g.s.bosses[0].lv = fx(20.0);
    let page = g.court_page("spec", 0, &uid.to_string());
    for n in page["nodes"].as_array().unwrap() {
        g.cmd("specAdd", &[json!(uid), n["id"].clone()]);
    }
    g
}
type Named = (&'static str, Game);
fn cases() -> Vec<Named> {
    vec![
        ("新开局", Game::from_json(DATA, 7).unwrap()),
        ("后期", late()),
        ("富", rich()),
        ("穷", poor()),
        ("悬赏排队", hunting(&[])),
        ("悬赏暂停", hunting(&["cancel"])),
        ("专精草稿", specced()),
    ]
}
/// 这个局面里所有能开的页：（页，对象）。
fn pages(g: &Game) -> Vec<(&'static str, String)> {
    let plain = [
        "tree", "goal", "hunt", "report", "region", "expand", "skills", "team", "jail", "codex",
        "chain", "set",
    ];
    let mut out: Vec<_> = plain.iter().map(|p| (*p, String::new())).collect();
    out.extend((0..g.s.floors.len()).map(|i| ("goal", i.to_string())));
    out.extend(
        g.s.bosses
            .iter()
            .take(3)
            .map(|b| ("spec", b.uid.to_string())),
    );
    out.extend(g.s.mobs.iter().take(6).map(|m| ("form", m.uid.to_string())));
    out
}
fn offers<'a>(v: &'a Value, out: &mut Vec<&'a Value>) {
    match v {
        Value::Object(o) if o.contains_key("op") && o.contains_key("can") => out.push(v),
        Value::Object(o) => o.values().for_each(|v| offers(v, out)),
        Value::Array(l) => l.iter().for_each(|v| offers(v, out)),
        _ => {}
    }
}
fn request(page: &str, key: &str, a: &Value) -> Value {
    json!({ "page": page, "fi": 0, "key": key, "op": a["op"], "args": a["args"] })
}
fn find<'a>(page: &'a Value, op: &str) -> &'a Value {
    let mut all = vec![];
    offers(page, &mut all);
    all.into_iter().find(|a| a["op"] == op).expect(op)
}

#[test]
fn offers_match_what_the_commands_accept() {
    for (name, mut g) in cases() {
        for (page, key) in pages(&g) {
            let view = g.court_page(page, 0, &key);
            assert!(!view.is_null(), "{name} {page}/{key} 是空的");
            let mut all = vec![];
            offers(&view, &mut all);
            let mut seen = std::collections::HashSet::new();
            for a in all {
                assert_eq!(a["can"] == true, a["why"].is_null(), "{a}");
                // 同一种操作、同一个原因试三个就够
                let sort = format!("{}{}{}", a["op"], a["why"], a["args"][0].is_number());
                if !seen.insert((sort.clone(), 0))
                    && !seen.insert((sort.clone(), 1))
                    && !seen.insert((sort, 2))
                {
                    continue;
                }
                let (s, rng) = (g.s.clone(), g.rng.clone());
                let r = g.court_act(&request(page, &key, a));
                if a["can"] == true {
                    assert_eq!(r["ok"], true, "{name} {page}/{key} 能做的没做成：{a} {r}");
                } else {
                    assert_eq!(r, json!({ "ok": false, "err": a["why"] }), "{name} {page}");
                    assert!(g.s == s, "{name} {page} 没做成却改了局面：{a}");
                    // 绕过这页直接发命令，核心自己也不收；选中现在这个不算错
                    if a["why"] != "current" {
                        let args = a["args"].as_array().unwrap().clone();
                        let r = g.cmd(a["op"].as_str().unwrap(), &args);
                        assert_ne!(r["ok"], true, "{name} {page}/{key} 说不能做却做成了：{a}");
                    }
                }
                g.s = s;
                g.rng = rng;
            }
        }
    }
}

#[test]
fn looking_changes_nothing() {
    for (name, mut g) in cases() {
        let raw = g.export_save();
        for (page, key) in pages(&g) {
            g.court_page(page, 0, &key);
            assert!(g.export_save() == raw, "{name}：看 {page}/{key} 改了存档");
        }
    }
}

#[test]
fn stale_or_foreign_requests_are_refused() {
    let mut g = rich();
    let page = g.court_page("jail", 0, "");
    let free = request("jail", "", find(&page, "release"));
    assert_eq!(g.court_act(&free)["ok"], true);
    let s = g.s.clone();
    // 人已经放了；别页的操作；不存在的页；没给页
    for bad in [
        free.clone(),
        json!({ "page": "set", "fi": 0, "key": "", "op": "release", "args": [9001] }),
        json!({ "page": "jail", "fi": 0, "key": "", "op": "dig", "args": [] }),
        json!({ "page": "nope", "fi": 0, "key": "", "op": "dig", "args": [] }),
        json!({ "op": "release", "args": [9001] }),
        json!(null),
    ] {
        assert_eq!(
            g.court_act(&bad),
            json!({ "ok": false, "err": "gone" }),
            "{bad}"
        );
    }
    assert!(g.s == s);
    // 界面交回来的整数会写成小数
    let as_float =
        json!({ "page": "jail", "fi": 0.0, "key": "", "op": "release", "args": [9001.0] });
    assert_eq!(g.court_act(&as_float)["ok"], true);
}

#[test]
fn missing_things_have_no_page() {
    let mut g = late();
    for (page, key) in [
        ("form", "1"),
        ("form", ""),
        ("spec", "1"),
        ("spec", "x"),
        ("nope", ""),
    ] {
        assert!(g.court_page(page, 0, key).is_null(), "{page}/{key}");
    }
    assert_eq!(g.court_page("goal", 0, "99")["rows"], json!([]));
}

#[test]
fn tree_says_why_a_talent_is_closed() {
    let mut g = poor();
    let page = g.court_page("tree", 0, "");
    for n in page["nodes"].as_array().unwrap() {
        let id = n["id"].as_str().unwrap();
        match n["buy"]["why"].as_str() {
            Some("max") => assert!(n["lv"].as_f64() >= n["max"].as_f64(), "{id}"),
            Some("req") => assert!(!n["need"].as_array().unwrap().is_empty(), "{id}"),
            Some("magic") => assert_eq!(
                n["short"], n["buy"]["cost"],
                "{id}：一分钱没有，差的就是价钱"
            ),
            Some("open") => assert!(!n["region"].is_null(), "{id}"),
            other => panic!("{id}：没钱还能学 {other:?}"),
        }
    }
}

#[test]
fn hunt_follows_the_contract() {
    let state = |g: &mut Game| {
        let p = g.court_page("hunt", 0, "");
        let of = |i: usize| p["targets"][i]["state"].as_str().unwrap().to_string();
        (of(0), of(1), p["targets"][1]["acts"].clone())
    };
    let why = |g: &mut Game| g.court_page("hunt", 0, "")["targets"][0]["acts"][0]["why"].clone();
    let mut g = rich();
    g.s.maps = 4;
    let (_, open, acts) = state(&mut g);
    assert_eq!(open, "open");
    let whys: Vec<_> = (0..3).map(|i| acts[i]["why"].clone()).collect();
    assert_eq!(
        json!(whys),
        json!([null, null, "rounds"]),
        "4 张令接不了 5 场"
    );
    g.s.maps = 0;
    assert_eq!(why(&mut g), "maps");
    g.s.map_open = false;
    assert_eq!(why(&mut g), "map");
    let mut g = hunting(&[]);
    let (other, queue, acts) = state(&mut g);
    assert_eq!((other.as_str(), queue.as_str()), ("other", "queue"));
    assert_eq!(acts[0]["args"][0], "cancel");
    let mut g = hunting(&["cancel"]);
    let (_, paused, acts) = state(&mut g);
    assert_eq!(paused, "paused");
    assert_eq!(acts[1]["confirm"], true, "放弃要再问一次");
    g.s.maps = 0;
    assert_eq!(state(&mut g).2[0]["why"], "maps");
}

#[test]
fn jail_and_expand_show_prices_or_the_reason() {
    let mut g = poor();
    let p = g.court_page("jail", 0, "");
    assert_eq!(p["list"].as_array().unwrap().len(), 3);
    assert_eq!(p["list"][0]["recruit"]["why"], "magic");
    assert_eq!(p["list"][0]["release"]["can"], true);
    let mut g = Game::from_json(DATA, 7).unwrap();
    assert_eq!(g.court_page("jail", 0, "")["open"], false);
    let p = g.court_page("expand", 0, "");
    for k in ["dig", "mob", "item"] {
        assert_eq!(p[k]["cost"].is_null(), p[k]["why"] == "max", "{k} {p}");
    }
}

#[test]
fn report_has_every_floor_and_codex_everything() {
    let mut g = late();
    let p = g.court_page("report", 0, "");
    assert_eq!(p["floors"].as_array().unwrap().len(), g.s.floors.len());
    for (i, f) in p["floors"].as_array().unwrap().iter().enumerate() {
        let goals = g.court_page("goal", 0, &i.to_string());
        assert_eq!(f["goals"], goals["rows"].as_array().unwrap().len());
        assert_eq!(f["boss"], goals["boss"]);
    }
    let p = g.court_page("codex", 0, "");
    assert_eq!(p["mobs"].as_array().unwrap().len(), g.db.c.mobs.len());
    assert_eq!(p["items"].as_array().unwrap().len(), g.db.c.items.len());
}

#[test]
fn toggles_and_skills_read_back() {
    let mut g = late();
    let n = g.court_page("set", 0, "")["list"].as_array().unwrap().len();
    for i in 0..n {
        let row = g.court_page("set", 0, "")["list"][i].clone();
        if row["open"] != true {
            assert_eq!(row["on"], false, "没学的自动化不会开着：{row}");
            continue;
        }
        assert_eq!(g.court_act(&request("set", "", &row["go"]))["ok"], true);
        assert_ne!(
            g.court_page("set", 0, "")["list"][i]["on"],
            row["on"],
            "{row}"
        );
    }
    let p = g.court_page("skills", 0, "");
    let s = &p["skills"][0];
    assert_eq!(
        g.court_act(&request("skills", "", &s["set"][0]))["ok"],
        true
    );
    assert_eq!(g.court_page("skills", 0, "")["slots"][0], s["id"]);
}
