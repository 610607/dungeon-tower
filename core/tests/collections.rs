use serde_json::json;
use tower::{fx::Fx, Game};
fn game() -> Game {
    Game::from_json(include_str!("../../content/tower.json"), 45).unwrap()
}
#[test]
fn independent_same_name_and_socket() {
    let mut g = game();
    g.s.items.clear();
    g.s.bosses.clear();
    g.s.floors[0].boss = None;
    g.s.mobs.clear();
    let a = g.new_glyph("ice", Fx::from(3usize));
    let b = g.new_glyph("ice", Fx::ONE);
    let k = format!("glyph:{}", a.uid);
    let mut line = tower::state::Line::default();
    line.do_.rune = Some(a);
    let m = g.new_mob("fox", Fx::from(5usize), vec![line]);
    let mk = format!("mob:{}", m.uid);
    g.s.mobs.push(m);
    g.s.glyphs.push(b);
    let before = g.export_save();
    let r = g.card_collection(
        json!({"groups":["kind","tags"],"filters":[{"field":"tags","op":"has","value":"ice"}]}),
    );
    assert_eq!(r["rows"][&k]["location"], "socket");
    assert_eq!(r["rows"][&mk]["empty"], 2);
    assert_eq!(r["tree"]["keys"].as_array().unwrap().len(), 3);
    assert_eq!(r["tree"]["children"].as_array().unwrap().len(), 2);
    let r = g.card_collection(json!({"entries":["missing",k,{"name":"a","entries":[k,mk]}]}));
    assert_eq!(r["tree"]["keys"], json!([k, mk]));
    assert_eq!(r["tree"]["children"][0]["index"], 1);
    assert_eq!(before, g.export_save());
}
#[test]
fn query_rules() {
    let g = game();
    let r=g.card_collection(json!({"filters":[{"field":"attack","op":"min","value":1}],"sort":"attack","groups":["kind","rarity"]}));
    assert!(!r["tree"]["keys"].as_array().unwrap().is_empty());
    for bad in [
        json!({"groups":["kind","kind"]}),
        json!({"sort":"wrong"}),
        json!({"filters":[{"field":"uid","op":"other","value":1}]}),
    ] {
        assert_eq!(g.card_collection(bad)["ok"], false);
    }
}
#[test]
fn transfer_piles() {
    let g = game();
    let key = g.card_collection(json!({}))["tree"]["keys"][0].clone();
    let hand = json!({"entries":[{"name":"a","entries":[key]},{"name":"b","entries":[]}]});
    let move_to = |h: &serde_json::Value, from: &[usize], to: &[usize]| {
        g.move_hand(json!({"hand":h,"from":from,"to":to}))
    };
    let nested = move_to(&hand, &[0], &[1]);
    assert_eq!(
        nested["hand"]["entries"][0]["entries"][0],
        hand["entries"][0]
    );
    let next = &nested["hand"];
    assert_eq!(move_to(next, &[0], &[0, 0])["err"], "cycle");
    let out = move_to(next, &[0, 0, 0], &[]);
    assert_eq!(out["hand"]["entries"][1], key);
    assert_eq!(
        g.move_hand(json!({"hand":out["hand"],"entry":key,"to":[]}))["err"],
        "duplicate"
    );
    assert_eq!(move_to(next, &[0, 0], &[99])["ok"], false);
    assert_eq!(move_to(next, &[0], &[])["hand"], *next);
}
#[test]
fn group_on_card() {
    let g = game();
    let data = g.card_collection(json!({}));
    let k = &data["tree"]["keys"];
    let h = json!({"entries":[k[0],k[1],k[2]]});
    let result = g.move_hand(json!({"hand":h,"from":[0],"to":[],"at":2,"pair":"a"}));
    assert_eq!(
        result["hand"]["entries"],
        json!([k[1],{"name":"a","entries":[k[2],k[0]]}])
    );
    assert_eq!(
        g.move_hand(json!({"hand":h,"entry":k[1],"to":[],"at":1,"pair":"a"}))["err"],
        "duplicate"
    );
}

#[cfg(feature = "card-lab")]
#[test]
fn glyph_exchange_validates_both_owners_before_writing() {
    let mut g = game();
    g.seed_card_lab();
    let rows = g.card_collection(json!({}))["rows"].clone();
    let slots: Vec<_> = rows
        .as_object()
        .unwrap()
        .values()
        .filter(|r| r["open"][0].is_number())
        .take(2)
        .map(|r| json!([r["uid"], r["open"][0]]))
        .collect();
    let (a, b) = (g.s.glyphs[0].uid, g.s.glyphs[1].uid);
    for (i, id) in [a, b].into_iter().enumerate() {
        assert!(g.transfer_glyph(json!({"uid":id,"to":slots[i]})));
    }
    let old = g.export_save();
    assert!(!g.transfer_glyph(json!({"uid":a,"from":slots[0],"to":slots[1]})));
    assert_eq!(old, g.export_save());
    let swap = json!({"uid":a,"from":slots[0],"to":slots[1],"other":b});
    assert!(g.transfer_glyph(swap.clone()));
    let new = g.export_save();
    assert!(!g.transfer_glyph(swap));
    assert_eq!(new, g.export_save());
    let after = g.card_collection(json!({}));
    assert_eq!(after["rows"][format!("glyph:{a}")]["owner"], slots[1]);
    assert_eq!(after["rows"][format!("glyph:{b}")]["owner"], slots[0]);
}

#[test]
fn peel_pair_and_reorder_without_changing_inventory() {
    let g = game();
    let before = g.export_save();
    let data = g.card_collection(json!({}));
    let k = &data["tree"]["keys"];
    let hand = json!({"entries":[{"name":"pair","entries":[k[0],k[1]]},k[2]]});
    let peel = g.move_hand(json!({"hand":hand,"from":[0,1],"to":[],"at":2,"compact":true}));
    assert_eq!(peel["hand"]["entries"], json!([k[0], k[2], k[1]]));
    let reorder =
        g.move_hand(json!({"hand":peel["hand"],"from":[2],"to":[],"at":1,"compact":true}));
    assert_eq!(reorder["hand"]["entries"], json!([k[0], k[1], k[2]]));
    let overlap = json!({"entries":[{"name":"pair","entries":[k[0],k[1]]},k[0]]});
    let peel = g.move_hand(json!({"hand":overlap,"from":[0,1],"to":[],"compact":true}));
    assert_eq!(peel["hand"]["entries"][0]["entries"], json!([k[0]]));
    assert_eq!(g.export_save(), before);
}

#[test]
fn projection_and_tower_comparison() {
    let mut g = game();
    let m = g.new_mob("fox", Fx::ONE, vec![tower::state::Line::default()]);
    let key = format!("mob:{}", m.uid);
    g.s.mobs.push(m);
    let before = g.export_save();
    let mut request = json!({"query":{"groups":["id"]},"hand":{"entries":[key]}});
    let compact = g.warehouse_projection(request.clone());
    assert!(compact.get("rows").is_none());
    request["includeRows"] = json!(true);
    let view = g.warehouse_projection(request);
    assert_eq!(
        compact["store"],
        g.card_collection(json!({"groups":["id"]}))["tree"]
    );
    assert_eq!(view["store"], compact["store"]);
    assert_eq!(view["hand"]["keys"], json!([key]));
    let page = &view["rows"][&key]["pages"][0];
    assert_eq!(
        [&page[0]["pos"], &page[1]["pos"], &page[2]["pos"]],
        [&json!(2), &json!(1), &json!(0)]
    );
    let result = tower::collections::compare_projected(json!([
        {"stats":{"hp":5,"delay":1},"pages":[[{"id":"x"}]]},
        {"stats":{"hp":9,"delay":2},"pages":[[{"id":"y"}]]}
    ]));
    assert_eq!(
        result["cards"][0],
        json!({"stats":{"hp":-1,"delay":1},"diff":[0]})
    );
    assert_eq!(before, g.export_save());
}

#[cfg(feature = "card-lab")]
#[test]
fn reserve_recovery_uses_elapsed_time_once() {
    let mut g = game();
    g.seed_card_lab();
    let m = g.s.mobs.last().unwrap();
    let uid = m.uid;
    let key = format!("mob:{uid}");
    let before = g.cmd("restLab", &[json!(0)])["units"][&key].clone();
    let after = g.cmd("restLab", &[json!(3)])["units"][&key].clone();
    assert!(after["hp"].as_f64().unwrap() > before["hp"].as_f64().unwrap());
    assert_eq!(after["status"]["burn"], 3.0);
    assert_eq!(after["status"]["poison"], 6.0);
    assert_eq!(g.cmd("restLab", &[json!(0)])["units"][&key], after);
    assert_eq!(
        g.cmd("placeCard", &[json!("mob"), json!(uid), json!(0)])["ok"],
        true
    );
    let field = g.cmd("restLab", &[json!(3)])["units"][&key].clone();
    assert_eq!(field["hp"], after["hp"]);
    assert_eq!(field["status"], after["status"]);
    assert!(g.uninstall("mob", uid));
    let end = g.cmd("restLab", &[json!(60)])["units"][&key].clone();
    assert_eq!(end["hp"], end["max"]);
    assert_eq!(end["status"], json!({}));
    let m = g.s.mobs.last_mut().unwrap();
    m.hp = Fx::ZERO;
    m.revive = Fx::ONE;
    assert_eq!(g.cmd("restLab", &[json!(60)])["units"][&key]["hp"], 0.0);
}

#[cfg(feature = "card-lab")]
#[test]
fn boss_has_one_seat_and_no_sockets() {
    let mut g = game();
    g.seed_card_lab();
    let first = g.s.floors[0].boss.unwrap();
    let next = g.s.bosses.iter().find(|b| b.uid != first).unwrap().uid;
    let old = format!("boss:{first}");
    let key = format!("boss:{next}");
    assert_eq!(g.install("boss", next, 0, Some(0))["ok"], true);
    let rows = g.card_collection(json!({}))["rows"].clone();
    assert_eq!(rows[&old]["location"], "bag");
    assert_eq!(rows[&key]["place"], json!([0, 0]));
    assert_eq!(rows[&key]["cast"]["effects"][0]["n"].as_f64(), Some(7.0));
    assert!(rows[&key].get("pages").is_none());
    assert!(g.uninstall("boss", next));
    assert_eq!(
        g.card_collection(json!({}))["rows"][&key]["location"],
        "bag"
    );
}

#[cfg(feature = "card-lab")]
mod lab_work {
    use super::*;
    use serde_json::Value;
    fn run(g: &mut Game, req: Value) -> Value {
        g.cmd("cardWork", &[req])
    }

    #[test]
    fn exact_batch_never_fills_from_elsewhere() {
        let mut g = game();
        g.seed_card_lab();
        let ids = g.cube_mergeable(Fx::ONE, "mob");
        let keys: Vec<_> = ids.iter().map(|u| format!("mob:{u}")).collect();
        assert_eq!(keys.len(), 3);
        let before = g.export_save();
        let short = run(
            &mut g,
            json!({"op":"merge","keys":[keys[0],keys[1],keys[0]],"preview":true,"protected":[]}),
        );
        assert_eq!(short["ok"], false);
        let plan = run(
            &mut g,
            json!({"op":"merge","keys":keys,"protected":[],"preview":true}),
        );
        assert_eq!(plan["ok"], true);
        assert_eq!(before, g.export_save());
        let fail = run(
            &mut g,
            json!({"op":"merge","keys":keys,"protected":[keys[2]],"plan":plan}),
        );
        assert_eq!(fail["ok"], false);
        assert_eq!(before, g.export_save());
        let success = run(
            &mut g,
            json!({"op":"merge","keys":keys,"protected":[],"plan":plan}),
        );
        assert_eq!(success["ok"], true);
        assert!(g.s.mobs.iter().all(|m| !ids.contains(&m.uid)));
    }

    #[test]
    fn scrap_stale_or_locked_rolls_back() {
        let mut g = game();
        g.seed_card_lab();
        let keys: Vec<_> =
            g.s.glyphs
                .iter()
                .take(2)
                .map(|r| format!("glyph:{}", r.uid))
                .collect();
        let before = g.export_save();
        let plan = run(
            &mut g,
            json!({"op":"scrap","preview":true,"keys":keys,"protected":[]}),
        );
        assert_eq!(plan["ok"], true);
        assert_eq!(before, g.export_save());
        assert_eq!(
            run(
                &mut g,
                json!({"op":"scrap","keys":[keys[0]],"protected":[],"plan":plan})
            )["ok"],
            false
        );
        assert_eq!(before, g.export_save());
        assert_eq!(
            run(&mut g, json!({"op":"lock","keys":[keys[1]],"set":true}))["ok"],
            true
        );
        let locked = g.export_save();
        assert_eq!(
            run(
                &mut g,
                json!({"op":"scrap","keys":keys,"protected":[],"plan":plan})
            )["ok"],
            false
        );
        assert_eq!(locked, g.export_save());
    }

    #[test]
    fn ordered_lineup_uses_capacity_and_skips_used_cards() {
        let mut g = game();
        g.seed_card_lab();
        let ids: Vec<_> = g.s.mobs.iter().take(4).map(|m| m.uid).collect();
        let keys: Vec<_> = ids.iter().map(|u| format!("mob:{u}")).collect();
        let before = g.export_save();
        let mut req =
            json!({"op":"lineup","fi":0,"preview":true,"groups":[keys,[keys[0],keys[2],keys[3]]]});
        let plan = run(&mut g, req.clone())["plan"].clone();
        assert_eq!(plan["layouts"][0]["mobs"], json!([ids[0], ids[1]]));
        assert_eq!(plan["layouts"][1]["mobs"], json!([ids[2], ids[3]]));
        assert_eq!(plan["reserve"].as_array().unwrap().len(), 3);
        req["preview"] = json!(false);
        assert_eq!(run(&mut g, req.clone())["ok"], false);
        assert_eq!(before, g.export_save());
        req["plan"] = plan;
        assert_eq!(run(&mut g, req)["ok"], true);
        assert_eq!(g.s.floors[1].mobs[0], Some(ids[2]));
    }

    #[test]
    fn floor_borrow_leaves_donor_empty() {
        let mut g = game();
        g.seed_card_lab();
        let uid = g.s.floors[0].mobs[0].unwrap();
        let before = g.export_save();
        let mut slots = json!({"mobs":[uid,uid],"items":[null,null],"boss":null});
        assert_eq!(
            run(&mut g, json!({"op":"floor","fi":1,"slots":slots}))["ok"],
            false
        );
        assert_eq!(before, g.export_save());
        slots["mobs"][1] = Value::Null;
        assert_eq!(
            run(&mut g, json!({"op":"floor","fi":1,"slots":slots}))["ok"],
            true
        );
        assert_eq!(g.s.floors[0].mobs[0], None);
        assert_eq!(g.s.floors[1].mobs[0], Some(uid));
    }
}

#[test]
fn explicit_refs_batch_remaps_nested_addresses() {
    let g = game();
    let refs = json!(["a", "b", "c", "d"]);
    let h = json!({"entries":["a",{"entries":["b","c"]},{"entries":["d"]}]});
    let projection = g.warehouse_projection(json!({"query":{},"hand":h,"refs":refs}));
    assert_eq!(projection["hand"]["keys"], refs);
    assert!(!projection["store"]["keys"]
        .as_array()
        .unwrap()
        .contains(&json!("a")));
    let mut req = json!({"refs":refs,"hand":h,"batch":[{"from":[1,0],"entry":"b"},{"from":[0],"entry":"a"}],"to":[],"at":0});
    assert_eq!(
        g.move_hand(req.clone())["hand"]["entries"],
        json!(["b","a","c",{"entries":["d"]}])
    );
    req["to"] = json!(null);
    assert_eq!(
        g.move_hand(req.clone())["hand"]["entries"],
        json!(["c",{"entries":["d"]}])
    );
    req["batch"][1]["entry"] = json!("d");
    assert_eq!(g.move_hand(req)["err"], "source");
}

#[cfg(feature = "card-lab")]
#[test]
fn reading_battle_health_includes_lords_without_advancing_time() {
    let mut g = game();
    g.seed_card_lab();
    let b = g.s.bosses.first().unwrap();
    let key = format!("boss:{}", b.uid);
    let hp = json!(b.hp);
    let before = g.export_save();
    let units = g.cmd("restLab", &[json!(0)]);
    assert_eq!(units["units"][&key]["hp"], hp);
    assert!(units["units"][&key]["status"].is_object());
    assert_eq!(before, g.export_save());
}

#[test]
fn reserve_uses_live_clock_without_opening_table() {
    let mut g = game();
    let uid = g.s.floors[0].boss.take().unwrap();
    let b = g.s.bosses.iter_mut().find(|b| b.uid == uid).unwrap();
    b.hp = Fx::ZERO;
    b.revive = Fx::ONE;
    let uid = g.s.floors[0].mobs[0].take().unwrap();
    let m = g.s.mobs.iter_mut().find(|m| m.uid == uid).unwrap();
    m.hp = Fx::ONE;
    g.step(Fx::ONE);
    assert!(g.s.mobs.iter().find(|m| m.uid == uid).unwrap().hp > Fx::ONE);
    assert_eq!(g.s.bosses[0].revive, Fx::ZERO);
    assert!(g.s.bosses[0].hp > Fx::ZERO);
}

#[test]
fn compare_reordered_duplicate_effects_and_missing_rows() {
    let page = |id: &str, when: &str, v: u32| json!([{"id":when},{"id":"one"},{"id":id,"v":v}]);
    let a =
        json!({"uid":1,"pages":[page("burn","hit",1),page("ice","hit",1),page("burn","down",2)]});
    let b = json!({"uid":2,"pages":[page("burn","down",1),page("burn","hit",1)]});
    let compare = |x, y| tower::collections::compare_projected(json!([x, y]));
    let forward = compare(&a, &b);
    let reverse = compare(&b, &a);
    assert_eq!(forward["pairs"], json!([[0, 1], [2, 0]]));
    assert_eq!(reverse["pairs"], json!([[1, 0], [0, 2]]));
    assert_eq!(forward["cards"][0]["diff"], json!([3, 4, 5, 8]));
    assert_eq!(forward["cards"][1]["diff"], json!([2]));
}
