//! Card transactions. Preview never draws loot. A commit must match the exact
//! current plan, including the ordered inputs, amounts and returned sockets.
use crate::{
    fx::Fx,
    state::{PresetFloor, Uid},
    Game,
};
use serde_json::{json, Value};
use std::collections::BTreeSet;

// Keep the authoritative representation across the JS boundary (e.g. 1.0 vs 1).
fn checked_plan(req: &Value, mut plan: Value) -> Option<Value> {
    let snapshot = plan.to_string();
    if req["preview"] != true && req["plan"]["snapshot"].as_str() != Some(&snapshot) {
        return None;
    }
    plan["snapshot"] = json!(snapshot);
    Some(plan)
}

impl Game {
    pub(crate) fn card_work(&mut self, req: &Value) -> Value {
        if self.s.preset_wait.is_some() {
            return json!({"ok":false});
        }
        let before = self.s.clone();
        let rng = self.rng.clone();
        let fx = self.fx.len();
        let out = self.try_work(req);
        if out.is_none() || req["preview"] == true {
            self.s = before;
            self.rng = rng;
            self.fx.truncate(fx);
        }
        out.unwrap_or_else(|| json!({"ok":false}))
    }
    fn try_work(&mut self, req: &Value) -> Option<Value> {
        let op = req["op"].as_str()?;
        if op == "lineup" {
            let start = usize::try_from(req["fi"].as_u64()?).ok()?;
            let groups = req["groups"].as_array()?;
            let capacity = self.s.floors.len().checked_sub(start)?;
            if capacity == 0 || groups.is_empty() {
                return None;
            }
            let mut used = BTreeSet::new();
            let mut layouts = vec![];
            let mut reserve = vec![];
            for (i, group) in groups.iter().enumerate() {
                let floor = self.s.floors.get(start + i);
                let mut mobs = vec![None; floor.map_or(0, |f| f.mobs.len())];
                let mut items = vec![None; floor.map_or(0, |f| f.items.len())];
                let mut boss = [None];
                for key in group.as_array()? {
                    let (kind, raw) = key.as_str()?.split_once(':')?;
                    let uid: Uid = raw.parse().ok()?;
                    let row: &mut [Option<Uid>] = match kind {
                        "mob" if self.mob_ref(uid).is_some() => &mut mobs,
                        "item" if self.item_ref(uid).is_some() => &mut items,
                        "boss" if self.boss_ref(uid).is_some() => &mut boss,
                        _ => return None,
                    };
                    if let Some(slot) = row.iter_mut().find(|v| v.is_none()) {
                        if floor.is_some() && used.insert(uid) {
                            *slot = Some(uid);
                            continue;
                        }
                    }
                    reserve.push(json!({"fi":start+i,"key":key}));
                }
                if floor.is_some() {
                    layouts.push(json!({"mobs":mobs,"items":items,"boss":boss[0]}));
                }
            }
            if used.is_empty() {
                return None;
            }
            let plan = checked_plan(req, json!({"layouts":layouts,"reserve":reserve,"fi":start}))?;
            if req["preview"] != true {
                for (i, slots) in layouts.iter().enumerate() {
                    self.try_work(
                        &json!({"op":"floor","slots":slots,"fi":start+i,"allowEmpty":true}),
                    )?;
                }
            }
            return Some(json!({"ok":true,"plan":plan}));
        }
        if op == "floor" {
            let fi = req["fi"].as_u64()? as usize;
            let f = self.s.floors.get(fi)?;
            let p: PresetFloor = serde_json::from_value(req["slots"].clone()).ok()?;
            if p.items.len() != f.items.len() || p.mobs.len() != f.mobs.len() {
                return None;
            }
            // Clearing the destination first prevents install_card from sending
            // displaced cards back to the donor floor. Failure restores all slots.
            let f = &self.s.floors[fi];
            let remove: Vec<_> = f
                .mobs
                .iter()
                .flatten()
                .map(|u| ("mob", *u))
                .chain(f.items.iter().flatten().map(|u| ("item", *u)))
                .chain(f.boss.map(|u| ("boss", u)))
                .collect();
            for (k, u) in remove {
                self.uninstall(k, u);
            }
            let mut seen = BTreeSet::new();
            for (kind, list) in [
                ("mob", p.mobs.as_slice()),
                ("item", p.items.as_slice()),
                ("boss", &[p.boss][..]),
            ] {
                for (i, uid) in list.iter().enumerate() {
                    if let Some(u) = uid {
                        if !seen.insert(*u)
                            || self.install_card(kind, *u, fi, Some(i), false)["ok"] != true
                        {
                            return None;
                        }
                    }
                }
            }
            if seen.is_empty() && req["allowEmpty"] != true {
                return None;
            }
            let f = &self.s.floors[fi];
            return (f.mobs == p.mobs && f.items == p.items && f.boss == p.boss)
                .then(|| json!({"ok":true}));
        }
        let mut ids = BTreeSet::new();
        let mut cards = vec![];
        for k in req["keys"].as_array()? {
            let (kind, id) = k.as_str()?.split_once(':')?;
            let u: Uid = id.parse().ok()?;
            if !ids.insert(u) {
                continue;
            }
            if op == "lock" || op == "junk" {
                let set = req["set"].as_bool()?;
                let (locked, junk) = match kind {
                    "mob" => {
                        let m = self.mob_ref(u)?;
                        (m.lock == Some(true), m.junk == Some(true))
                    }
                    "item" => {
                        let i = self.item_ref(u)?;
                        (i.lock, i.junk == Some(true))
                    }
                    "glyph" if op == "lock" => {
                        if let Some(i) = self.find_glyph(u) {
                            self.s.glyphs[i].lock = Some(set)
                        } else {
                            let (id, pos): (Uid, usize) =
                                serde_json::from_value(req["owners"][id].clone()).ok()?;
                            let gear = self.find_gear(id)?;
                            let g = self
                                .gear_lines_mut(gear)
                                .get_mut(pos / 3)?
                                .pos_mut(pos % 3)
                                .rune
                                .as_mut()?;
                            if g.uid != u {
                                return None;
                            }
                            g.lock = Some(set);
                        }
                        continue;
                    }
                    _ => return None,
                };
                if op == "lock" && locked != set {
                    if junk || !self.lock_item(u) {
                        return None;
                    }
                } else if op == "junk" && junk != set && (locked || !self.junk_item(u)) {
                    return None;
                }
                continue;
            }
            if req["protected"].as_array()?.contains(k)
                || self.s.presets.iter().flatten().any(|p| {
                    p.floors
                        .iter()
                        .any(|f| f.items.contains(&Some(u)) || f.mobs.contains(&Some(u)))
                })
            {
                return None;
            }
            cards.push((kind, u));
        }
        if ids.is_empty() {
            return None;
        }
        if matches!(op, "lock" | "junk") {
            return Some(json!({"ok":true}));
        }
        if op == "scrap" {
            let (mut dust, mut magic) = (Fx::ZERO, Fx::ZERO);
            let glyphs = self.s.glyphs.len();
            for &(kind, u) in &cards {
                let (d, m) = match kind {
                    "mob" => self.scrap_mob(u)?,
                    "item"
                        if self
                            .db
                            .item(self.item_ref(u)?.id)
                            .unique
                            .as_ref()
                            .is_none_or(|s| s.is_empty()) =>
                    {
                        self.scrap(u)?
                    }
                    "glyph" if cards.iter().all(|c| c.0 == "glyph") => {
                        (self.scrap_glyph(u)?, Fx::ZERO)
                    }
                    _ => return None,
                };
                dust += d;
                magic += m;
            }
            let plan = json!({"ok":true,"cards":cards,"dust":dust,"magic":magic,"returned":self.s.glyphs.len().saturating_sub(glyphs)});
            return checked_plan(req, plan);
        }
        if op != "merge" || !self.feat_open("merge") {
            return None;
        }
        let kind = cards.first()?.0;
        let rar = match kind {
            "mob" => self.mob_ref(cards[0].1)?.rar,
            "item" => self.item_ref(cards[0].1)?.rar,
            _ => return None,
        };
        let need = self.cube_need(kind).to_usize();
        let allowed = self.cube_mergeable(rar, kind);
        if need == 0
            || cards.len() % need != 0
            || cards
                .iter()
                .any(|&(k, u)| k != kind || !allowed.contains(&u))
        {
            return None;
        }
        let plan = json!({"ok":true,"cards":cards,"rarity":rar,"batches":cards.len()/need,"odds":self.cube_odds(kind)});
        let plan = checked_plan(req, plan)?;
        if req["preview"] == true {
            return Some(plan);
        }
        let mut results = vec![];
        for batch in cards.chunks(need) {
            results.push(self.cube_merge_with(
                rar,
                kind,
                &batch.iter().map(|c| c.1).collect::<Vec<_>>(),
            )?);
        }
        Some(json!({"ok":true,"results":results}))
    }
}
