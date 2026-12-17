//! 整塔预设（#235，docs/design/34-presets.md）。
use serde_json::{json, Value};
use tower::fx::{fx, Fx};
use tower::game::Game;

const DATA: &str = include_str!("../../content/tower.json");

fn run(g: &mut Game, secs: f64) {
    for _ in 0..(secs * 10.0) as usize {
        g.step(fx(0.1));
    }
    g.drain_fx();
}
fn cmd(g: &mut Game, name: &str, args: Value) -> Value {
    g.cmd(name, args.as_array().unwrap())
}
fn ok(v: &Value) -> bool {
    v["ok"] == json!(true)
}
/// 推到塔里有人为止。
fn until_busy(g: &mut Game) {
    for _ in 0..2000 {
        if !g.tower_empty() {
            return;
        }
        g.step(fx(0.1));
    }
    panic!("没有来客");
}
/// 推到塔里没人为止，返回用了几秒。
fn until_empty(g: &mut Game) -> f64 {
    let t0 = g.s.time;
    for _ in 0..20000 {
        if g.s.preset_wait.is_none() {
            return (g.s.time - t0).to_f64();
        }
        g.step(fx(0.1));
    }
    panic!("来客一直没走完");
}
fn layout(g: &Game) -> Value {
    json!(g
        .s
        .floors
        .iter()
        .map(|f| json!([f.boss, f.items, f.mobs]))
        .collect::<Vec<_>>())
}

#[test]
fn first_preset_is_the_opening_layout() {
    let g = Game::from_json(DATA, 7).unwrap();
    let v = g.presets_view();
    let l = v["list"].as_array().unwrap();
    assert_eq!(l.len(), 3);
    assert_eq!(l[0]["saved"], json!(true));
    assert_eq!(l[1]["saved"], json!(false));
    assert_eq!(v["wait"], Value::Null);
}

#[test]
fn empty_slot_cannot_be_switched_to() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    assert!(!ok(&cmd(&mut g, "presetSwitch", json!([1]))));
    assert!(!ok(&cmd(&mut g, "presetPlan", json!([1]))));
    assert!(!ok(&cmd(&mut g, "presetSwitch", json!([9]))));
}

#[test]
fn switch_waits_for_visitors_then_lands_whole() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let a = layout(&g);
    // 换一套：两只部下对调、卸一件道具，存成第二份
    let (m0, m1) = (
        g.s.floors[0].mobs[0].unwrap(),
        g.s.floors[0].mobs[1].unwrap(),
    );
    let it = g.s.floors[0].items[0].unwrap();
    assert!(ok(&cmd(&mut g, "install", json!(["mob", m0, 0, 1]))));
    assert!(ok(&cmd(&mut g, "uninstall", json!(["item", it]))));
    let b = layout(&g);
    assert_ne!(a, b);
    assert_eq!(g.s.floors[0].mobs[0], Some(m1));
    assert!(ok(&cmd(&mut g, "presetSave", json!([1]))));

    until_busy(&mut g);
    // 对照只看不改
    let plan = cmd(&mut g, "presetPlan", json!([0]));
    assert!(ok(&plan), "{plan}");
    assert_eq!(plan["wait"], json!(true));
    assert_eq!(plan["moves"].as_array().unwrap().len(), 3, "{plan}");
    assert_eq!(layout(&g), b);

    let r = cmd(&mut g, "presetSwitch", json!([0]));
    assert_eq!(r["wait"], json!(true));
    assert_eq!(g.s.preset_wait, Some(0));
    // 等的时候布置不变、不放新队、不能动布置
    assert_eq!(layout(&g), b);
    let parties = g.s.pid_seq;
    assert_eq!(
        cmd(&mut g, "install", json!(["item", it, 0]))["err"],
        json!("preset_wait")
    );
    assert!(!ok(&cmd(&mut g, "presetSwitch", json!([1]))));
    let secs = until_empty(&mut g);
    assert!(secs > 0.0);
    assert_eq!(g.s.pid_seq, parties, "等待期间放了新队");
    assert_eq!(layout(&g), a);
    let fx_ = g.drain_fx();
    assert!(fx_
        .iter()
        .any(|e| e["type"] == json!("preset") && e["how"] == json!("switch")));
    // 换完恢复放人
    until_busy(&mut g);
    assert!(g.s.pid_seq > parties);
}

#[test]
fn cancel_resumes_without_changing_anything() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let it = g.s.floors[0].items[0].unwrap();
    cmd(&mut g, "uninstall", json!(["item", it]));
    cmd(&mut g, "presetSave", json!([1]));
    let b = layout(&g);
    until_busy(&mut g);
    assert!(ok(&cmd(&mut g, "presetSwitch", json!([0]))));
    assert!(ok(&cmd(&mut g, "presetCancel", json!([]))));
    assert!(!ok(&cmd(&mut g, "presetCancel", json!([]))));
    run(&mut g, 120.0);
    assert_eq!(layout(&g), b);
    assert!(ok(&cmd(&mut g, "install", json!(["item", it, 0]))));
}

#[test]
fn empty_tower_switches_at_once() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let a = layout(&g);
    let it = g.s.floors[0].items[0].unwrap();
    cmd(&mut g, "uninstall", json!(["item", it]));
    assert!(g.tower_empty());
    let r = cmd(&mut g, "presetSwitch", json!([0]));
    assert_eq!(r["wait"], json!(false), "{r}");
    assert_eq!(layout(&g), a);
}

#[test]
fn missing_instances_leave_the_slot_empty_and_are_listed() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let it = g.s.floors[0].items[0].unwrap();
    // 卸下并拿走这件道具（当成分解掉了）
    cmd(&mut g, "uninstall", json!(["item", it]));
    g.s.items.retain(|x| x.uid != it);
    let plan = cmd(&mut g, "presetPlan", json!([0]));
    let miss = plan["missing"].as_array().unwrap();
    assert_eq!(miss.len(), 1, "{plan}");
    assert_eq!(miss[0]["uid"], json!(it));
    let r = cmd(&mut g, "presetSwitch", json!([0]));
    assert!(ok(&r));
    assert_eq!(g.s.floors[0].items[0], None);
}

#[test]
fn runes_follow_the_preset_and_shortfalls_are_listed() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    // 给一件上阵的道具开孔、镶一块符文，存第二份；第一份里它是空的
    let it = g.s.floors[0].items[0].unwrap();
    g.s.items.iter_mut().find(|x| x.uid == it).unwrap().rar = fx(5.0);
    let gl = g.new_glyph("fire", Fx::ONE);
    let gu = gl.uid;
    g.s.glyphs.push(gl);
    assert!(ok(&cmd(&mut g, "socketGlyph", json!([it, gu]))), "镶不上");
    let bag = g.s.glyphs.len();
    cmd(&mut g, "presetSave", json!([1]));
    // 切回第一份：符文退回符文栏
    cmd(&mut g, "presetSwitch", json!([0]));
    assert_eq!(g.s.glyphs.len(), bag + 1);
    // 再切到第二份：镶回去
    let r = cmd(&mut g, "presetSwitch", json!([1]));
    assert_eq!(r["runesMissing"].as_array().unwrap().len(), 0, "{r}");
    assert_eq!(g.s.glyphs.len(), bag);
    // 符文没了：那个孔留空并列出来
    cmd(&mut g, "presetSwitch", json!([0]));
    g.s.glyphs.retain(|x| x.uid != gu);
    let r = cmd(&mut g, "presetSwitch", json!([1]));
    assert_eq!(r["runesMissing"].as_array().unwrap().len(), 1, "{r}");
}

#[test]
fn spec_comes_with_the_preset() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    let b = g.s.floors[0].boss.unwrap();
    g.s.bosses.iter_mut().find(|x| x.uid == b).unwrap().lv = fx(10.0);
    let id = g.boss_tree(Some(b))[0].id.clone();
    assert!(ok(&cmd(&mut g, "specAdd", json!([b, id]))));
    assert!(ok(&cmd(&mut g, "specApply", json!([b]))));
    cmd(&mut g, "presetSave", json!([1]));
    let with = g.boss_ref(b).unwrap().tal.clone();
    let r = cmd(&mut g, "presetSwitch", json!([0]));
    assert_eq!(r["specs"].as_array().unwrap().len(), 1, "{r}");
    assert!(g
        .boss_ref(b)
        .unwrap()
        .tal
        .clone()
        .unwrap_or_default()
        .is_empty());
    cmd(&mut g, "presetSwitch", json!([1]));
    assert_eq!(g.boss_ref(b).unwrap().tal, with);
}

#[test]
fn presets_survive_a_save() {
    let mut g = Game::from_json(DATA, 7).unwrap();
    cmd(&mut g, "presetName", json!([0, "开局"]));
    until_busy(&mut g);
    cmd(&mut g, "presetSwitch", json!([0]));
    let raw = g.export_save();
    let mut h = Game::from_json(DATA, 1).unwrap();
    assert!(h.load_save(&raw, g.s.time));
    assert_eq!(h.s.presets, g.s.presets);
    assert_eq!(h.s.preset_wait, Some(0));
    assert_eq!(h.presets_view()["list"][0]["name"], json!("开局"));
}
