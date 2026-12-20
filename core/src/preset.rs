//! 整塔预设（#235，docs/design/34-presets.md）：三份，按实例记整塔的层主、部下、道具、符文和专精。
//!
//! 切换不马上生效：先停止放人，等塔里的来客走完，再整套同时换上；等的时候可以撤销。
//! 实例不在了的格、数量不够的符文留空，在对照里列出来，不找替代品。
//! 切换不重置“第一次”“只一次”这类机会，地面财宝、残魂留在原楼层。

use crate::game::Game;
use crate::state::{Preset, PresetFloor, PresetRune, Uid};
use crate::view::num;
use serde_json::{json, Value};
use std::collections::HashSet;

/// 一共几份。
pub const PRESETS: usize = 3;

impl PresetRune {
    pub(crate) fn matches(&self, r: &crate::state::Glyph) -> bool {
        self.glyph
            .map_or(self.id == r.id && self.t == r.t, |uid| uid == r.uid)
    }
}
impl Game {
    fn presets_mut(&mut self) -> &mut Vec<Preset> {
        let v = self.s.presets.get_or_insert_with(Vec::new);
        while v.len() < PRESETS {
            v.push(Preset::default());
        }
        v
    }
    fn layout(&self) -> Vec<PresetFloor> {
        self.s
            .floors
            .iter()
            .map(|f| PresetFloor {
                boss: f.boss,
                items: f.items.clone(),
                mobs: f.mobs.clone(),
            })
            .collect()
    }
    fn placed_gear(l: &[PresetFloor]) -> Vec<Uid> {
        l.iter()
            .flat_map(|f| f.items.iter().chain(f.mobs.iter()).flatten().copied())
            .collect()
    }
    /// 塔里没有来客了。
    pub fn tower_empty(&self) -> bool {
        self.s.parties.is_empty() && self.s.visitors.iter().all(|v| v.done)
    }

    /// 把当前整塔存进第 `i` 份（覆盖）。等待换装时不能存。
    pub fn preset_save(&mut self, i: usize) -> bool {
        if i >= PRESETS || self.s.preset_wait.is_some() {
            return false;
        }
        let floors = self.layout();
        let mut runes = vec![];
        for u in Self::placed_gear(&floors) {
            let Some(g) = self.find_gear(u) else { continue };
            for (li, l) in self.gear_lines(g).iter().enumerate() {
                for p in 0..3 {
                    if let Some(r) = &l.pos(p).rune {
                        runes.push(PresetRune {
                            glyph: Some(r.uid),
                            uid: u,
                            k: li * 3 + p,
                            id: r.id,
                            t: r.t,
                        });
                    }
                }
            }
        }
        let tal = self
            .s
            .bosses
            .iter()
            .map(|b| (b.uid, b.tal.clone().unwrap_or_default()))
            .collect();
        let at = self.s.time;
        let p = &mut self.presets_mut()[i];
        p.saved = true;
        p.floors = floors;
        p.runes = runes;
        p.tal = tal;
        p.at = at;
        true
    }
    /// 改名（空名 = 用默认的“预设 N”）。
    pub fn preset_name(&mut self, i: usize, name: &str) -> bool {
        if i >= PRESETS {
            return false;
        }
        let name: String = name.trim().chars().take(12).collect();
        self.presets_mut()[i].name = if name.is_empty() { None } else { Some(name) };
        true
    }

    /// 整套换上第 `i` 份，返回对照：谁动了、缺什么。不发效果消息（预览也走这里）。
    fn preset_do(&mut self, i: usize) -> Value {
        let p = self.s.presets.as_ref().unwrap()[i].clone();
        let before = self.layout();
        let mut missing = vec![];
        // 先认实例还在不在
        let nf = p.floors.len().min(self.s.floors.len());
        let mut want: Vec<PresetFloor> = vec![];
        for fi in 0..nf {
            let pf = &p.floors[fi];
            let boss = pf.boss.filter(|u| self.boss_ref(*u).is_some());
            if let (Some(u), None) = (pf.boss, boss) {
                missing.push(json!({ "kind": "boss", "fi": fi, "si": 0, "uid": u }));
            }
            let mut row = |kind: &str, src: &Vec<Option<Uid>>, len: usize| -> Vec<Option<Uid>> {
                (0..len)
                    .map(|si| {
                        let u = src.get(si).copied().flatten()?;
                        let ok = if kind == "item" {
                            self.item_ref(u).is_some()
                        } else {
                            self.mob_ref(u).is_some()
                        };
                        if !ok {
                            missing.push(json!({ "kind": kind, "fi": fi, "si": si, "uid": u }));
                        }
                        ok.then_some(u)
                    })
                    .collect()
            };
            let items = row("item", &pf.items, self.s.floors[fi].items.len());
            let mobs = row("mob", &pf.mobs, self.s.floors[fi].mobs.len());
            want.push(PresetFloor { boss, items, mobs });
        }
        // 预设里要的实例先从别处拿下来，再整套写上
        let used: HashSet<Uid> = want
            .iter()
            .flat_map(|f| {
                f.boss
                    .iter()
                    .chain(f.items.iter().flatten())
                    .chain(f.mobs.iter().flatten())
                    .copied()
                    .collect::<Vec<_>>()
            })
            .collect();
        for f in self.s.floors.iter_mut() {
            let drop = |x: &mut Option<Uid>| {
                if x.is_some_and(|u| used.contains(&u)) {
                    *x = None;
                }
            };
            drop(&mut f.boss);
            f.items.iter_mut().for_each(drop);
            f.mobs.iter_mut().for_each(drop);
        }
        for (fi, w) in want.iter().enumerate() {
            let f = &mut self.s.floors[fi];
            f.boss = w.boss;
            f.items = w.items.clone();
            f.mobs = w.mobs.clone();
        }
        let after = self.layout();
        let moves = Self::moves(&before, &after);

        // 符文：预设管着的装备（放在预设那几层上的）照记的镶；位置对、阶对的不动
        let covered = Self::placed_gear(&after[..nf]);
        let placed: HashSet<Uid> = Self::placed_gear(&after).into_iter().collect();
        let (mut moved, mut rune_miss) = (0, vec![]);
        let mut todo: Vec<&PresetRune> = vec![];
        for &u in &covered {
            let Some(g) = self.find_gear(u) else { continue };
            let n = self.gear_lines(g).len() * 3;
            for k in 0..n {
                let t = p.runes.iter().find(|r| r.uid == u && r.k == k);
                let cur = self.gear_lines(g)[k / 3].pos(k % 3).rune.as_ref();
                if t.map_or(cur.is_none(), |want| cur.is_some_and(|r| want.matches(r))) {
                    continue;
                }
                if let Some(r) = self.take_rune(g, k) {
                    self.s.glyphs.push(r);
                    moved += 1;
                }
                if let Some(t) = t {
                    todo.push(t);
                }
            }
        }
        for t in todo {
            let g = self.find_gear(t.uid).unwrap();
            let mut gl = None;
            if self.open_slots(g).contains(&t.k) {
                // 先用符文栏里的，再从没上阵的装备上取
                if let Some(gi) = self.s.glyphs.iter().position(|x| t.matches(x)) {
                    gl = Some(self.s.glyphs.remove(gi));
                } else {
                    let spare: Vec<Uid> = self
                        .s
                        .items
                        .iter()
                        .map(|x| x.uid)
                        .chain(self.s.mobs.iter().map(|x| x.uid))
                        .filter(|u| !placed.contains(u))
                        .collect();
                    'find: for u in spare {
                        let Some(o) = self.find_gear(u) else { continue };
                        for k in 0..self.gear_lines(o).len() * 3 {
                            let hit = self.gear_lines(o)[k / 3]
                                .pos(k % 3)
                                .rune
                                .as_ref()
                                .is_some_and(|r| t.matches(r));
                            if hit {
                                gl = self.take_rune(o, k);
                                break 'find;
                            }
                        }
                    }
                }
            }
            match gl {
                Some(x) => {
                    self.gear_lines_mut(g)[t.k / 3].pos_mut(t.k % 3).rune = Some(x);
                    moved += 1;
                }
                None => {
                    rune_miss.push(json!({ "uid": t.uid, "k": t.k, "id": t.id, "t": num(t.t) }))
                }
            }
        }

        // 专精：和在用的不一样才换；点数不够、前置断了的不换，列出来
        let mut specs = vec![];
        for (uid, t) in &p.tal {
            let Some(b) = self.boss_ref(*uid) else {
                continue;
            };
            let cur = b.tal.clone().unwrap_or_default();
            if crate::spec::same(&cur, t) {
                continue;
            }
            let ok = self.spec_valid(*uid, t);
            if ok {
                let b = self.boss_mut(*uid).unwrap();
                b.tal_prev = Some(cur);
                b.tal_draft = None;
                b.tal_undo = None;
                self.spec_set(*uid, t.clone());
            }
            specs.push(json!({ "uid": uid, "ok": ok }));
        }
        json!({
            "ok": true, "i": i,
            "moves": moves, "missing": missing,
            "runes": moved, "runesMissing": rune_miss,
            "specs": specs,
        })
    }
    /// 两份布置之间谁换了地方（from、to 是 `{fi, si}`，没有就是仓库）。
    fn moves(a: &[PresetFloor], b: &[PresetFloor]) -> Vec<Value> {
        fn at(l: &[PresetFloor], kind: &str, u: Uid) -> Value {
            for (fi, f) in l.iter().enumerate() {
                let si = match kind {
                    "boss" => (f.boss == Some(u)).then_some(0),
                    "item" => f.items.iter().position(|x| *x == Some(u)),
                    _ => f.mobs.iter().position(|x| *x == Some(u)),
                };
                if let Some(si) = si {
                    return json!({ "fi": fi, "si": si });
                }
            }
            Value::Null
        }
        fn all(l: &[PresetFloor], kind: &str) -> Vec<Uid> {
            l.iter()
                .flat_map(|f| match kind {
                    "boss" => f.boss.into_iter().collect::<Vec<_>>(),
                    "item" => f.items.iter().flatten().copied().collect(),
                    _ => f.mobs.iter().flatten().copied().collect(),
                })
                .collect()
        }
        let mut out = vec![];
        for kind in ["boss", "mob", "item"] {
            let mut us = all(a, kind);
            for u in all(b, kind) {
                if !us.contains(&u) {
                    us.push(u);
                }
            }
            for u in us {
                let (from, to) = (at(a, kind, u), at(b, kind, u));
                if from != to {
                    out.push(json!({ "kind": kind, "uid": u, "from": from, "to": to }));
                }
            }
        }
        out
    }

    fn preset_ok(&self, i: usize) -> bool {
        self.s
            .presets
            .as_ref()
            .and_then(|v| v.get(i))
            .is_some_and(|p| p.saved)
    }
    /// 对照（只看不改）：切到第 `i` 份会动谁、缺什么。
    pub fn preset_plan(&mut self, i: usize) -> Value {
        if !self.preset_ok(i) {
            return json!({ "ok": false, "why": "empty" });
        }
        let keep = self.s.clone();
        let mut r = self.preset_do(i);
        self.s = keep;
        r["wait"] = json!(!self.tower_empty());
        r
    }
    /// 切到第 `i` 份：塔里没人就马上换，有人就停止放人、等他们走完。
    pub fn preset_switch(&mut self, i: usize) -> Value {
        if !self.preset_ok(i) {
            return json!({ "ok": false, "why": "empty" });
        }
        if self.s.preset_wait.is_some() {
            return json!({ "ok": false, "why": "wait" });
        }
        if self.tower_empty() {
            return self.preset_land(i);
        }
        self.s.preset_wait = Some(i);
        self.push_fx(json!({ "type": "preset", "how": "wait", "i": i }));
        json!({ "ok": true, "i": i, "wait": true })
    }
    /// 撤销等待：马上恢复放人，布置不变。
    pub fn preset_cancel(&mut self) -> bool {
        let Some(i) = self.s.preset_wait.take() else {
            return false;
        };
        self.push_fx(json!({ "type": "preset", "how": "cancel", "i": i }));
        true
    }
    fn preset_land(&mut self, i: usize) -> Value {
        let mut r = self.preset_do(i);
        r["wait"] = json!(false);
        let miss = r["missing"].as_array().map_or(0, |a| a.len())
            + r["runesMissing"].as_array().map_or(0, |a| a.len());
        if self.away {
            if let Some(a) = self.s.away0.as_mut() {
                a["preset"] = json!(i);
            }
        }
        self.push_fx(json!({ "type": "preset", "how": "switch", "i": i, "missing": miss }));
        r
    }
    /// 每拍看一眼：在等换装、来客走完了，就整套换上。
    pub(crate) fn preset_tick(&mut self) {
        let Some(i) = self.s.preset_wait else { return };
        if !self.tower_empty() {
            return;
        }
        self.s.preset_wait = None;
        if self.preset_ok(i) {
            self.preset_land(i);
        }
    }
    /// 等换装时不让动的命令（动了就和对照不一致）。
    pub(crate) fn preset_blocks(name: &str) -> bool {
        matches!(
            name,
            "install"
                | "uninstall"
                | "deployAll"
                | "autoFill"
                | "socketGlyph"
                | "transferGlyph"
                | "unsocketGlyph"
                | "specApply"
                | "specSwap"
                | "buyBossTal"
                | "resetBossTal"
                | "startRaid"
                | "presetSave"
        )
    }

    /// 给界面的一览。
    pub fn presets_view(&self) -> Value {
        let list: Vec<Value> = (0..PRESETS)
            .map(|i| {
                let p = self.s.presets.as_ref().and_then(|v| v.get(i));
                json!({
                    "i": i,
                    "name": p.and_then(|p| p.name.clone()),
                    "saved": p.is_some_and(|p| p.saved),
                    "at": p.filter(|p| p.saved).map(|p| num(p.at)),
                    "floors": p.map_or(0, |p| p.floors.len()),
                })
            })
            .collect();
        json!({
            "wait": self.s.preset_wait,
            "here": self.s.visitors.iter().filter(|v| !v.done).count(),
            "list": list,
        })
    }
}
