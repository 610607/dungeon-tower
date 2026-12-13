//! 玩家的其余操作（界面上的按钮）、读档和离线收益，以及按名字调用的命令入口 `cmd`。
//! 照 engine.js 写回；网页换芯以后，界面的 `G.xxx(...)` 都走 `cmd`。

use crate::fight::{Holder, Who};
use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::grow::{jcmp, Gear};
use crate::id::{Id, IdMap, IdMapExt, Key};
use crate::state::{Affix, State, Uid};
use crate::tower::AUTO_FEATS;
use crate::util::pow;
use crate::util::{max, min, nn, or, round};
use engine::kernel::rng::Rng;
use serde_json::{json, Value};

/// 首领天赋树上的一个节点（共用的两支或自己专属的一支）。
#[derive(Clone, Debug)]
pub struct TalNode {
    pub id: String,
    pub max: Fx,
    pub req: Vec<(String, Fx)>,
}

impl Game {
    // ---------- 战绩（读的时候也建空表，照 JS 的 recHolder） ----------
    fn rec_read(&mut self, h: Holder, key: &str) -> Fx {
        let rec = match h {
            Holder::Kind(id) => self
                .s
                .mrec
                .get_or_insert_with(Default::default)
                .entry(id.to_string())
                .or_default(),
            Holder::Item(u) => match self.s.items.iter_mut().find(|x| x.uid == u) {
                Some(it) => it.rec.get_or_insert_with(Default::default),
                None => return Fx::ZERO,
            },
            Holder::Boss(u) => match self.s.bosses.iter_mut().find(|x| x.uid == u) {
                Some(b) => b.rec.get_or_insert_with(Default::default),
                None => return Fx::ZERO,
            },
        };
        rec.get(key)
            .copied()
            .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO))
    }

    // ---------- 追踪、锁、新标记、上下阵 ----------
    pub fn set_hunt(&mut self, rid: &str, key: &str) -> bool {
        if !self.s.open.iter().any(|x| x == rid) {
            return false;
        }
        if !key.is_empty() {
            let ok = self
                .db
                .region(rid)
                .pool
                .iter()
                .filter(|e| e.0 == "item" || e.0 == "mob")
                .any(|e| format!("{}:{}", e.0, e.1.as_deref().unwrap_or("undefined")) == key);
            if !ok {
                return false;
            }
        }
        self.s
            .hunt_targets
            .get_or_insert_with(Default::default)
            .insert(rid.into(), key.into());
        true
    }
    pub fn lock_item(&mut self, uid: Uid) -> bool {
        match self.find_gear(uid) {
            Some(Gear::Item(u)) => {
                let it = self.item_mut(u).unwrap();
                it.lock = !it.lock;
            }
            Some(Gear::Mob(u)) => {
                let m = self.mob_mut(u).unwrap();
                m.lock = Some(m.lock != Some(true));
            }
            None => return false,
        }
        true
    }
    pub fn mark_seen(&mut self, uid: Uid) -> bool {
        if let Some(it) = self.item_mut(uid) {
            it.is_new = None;
        } else if let Some(m) = self.mob_mut(uid) {
            m.is_new = None;
        } else if let Some(b) = self.boss_mut(uid) {
            b.is_new = None;
        } else {
            return false;
        }
        true
    }
    pub fn mark_all_seen(&mut self, kind: &str) -> bool {
        if kind != "mob" && kind != "boss" {
            self.s.items.iter_mut().for_each(|x| x.is_new = None);
        }
        if kind != "item" && kind != "boss" {
            self.s.mobs.iter_mut().for_each(|x| x.is_new = None);
        }
        if kind != "item" && kind != "mob" {
            self.s.bosses.iter_mut().for_each(|x| x.is_new = None);
        }
        true
    }
    pub fn uninstall(&mut self, kind: &str, uid: Uid) -> bool {
        let Some(p) = self.place_of(kind, uid) else {
            return false;
        };
        let fl = &mut self.s.floors[p.fi];
        match kind {
            "boss" => fl.boss = None,
            "item" => fl.items[p.si] = None,
            _ => fl.mobs[p.si] = None,
        }
        self.push_fx(
            json!({ "type": "uninstall", "kind": kind, "fi": p.fi, "si": p.si, "uid": uid }),
        );
        true
    }

    // ---------- 分解 ----------
    pub fn scrap(&mut self, uid: Uid) -> Option<(Fx, Fx)> {
        let i = self.s.items.iter().position(|x| x.uid == uid)?;
        if self.s.items[i].lock || self.place_of("item", uid).is_some() {
            return None;
        }
        let it = &self.s.items[i];
        let (d, mg) = (self.scrap_value(it), self.scrap_magic(it));
        self.free_glyphs(Gear::Item(uid));
        self.s.items.retain(|x| x.uid != uid);
        self.s.dust += d;
        self.s.magic += mg;
        self.s.total_magic += mg;
        Some((d, mg))
    }
    /// kind：空 = 道具和部下都分；锁定、上阵、独特的不动。
    pub fn scrap_all(&mut self, max_rar: Fx, kind: &str) -> (usize, Fx, Fx) {
        let (mut n, mut dust, mut magic) = (0, Fx::ZERO, Fx::ZERO);
        if kind != "mob" {
            let l: Vec<Uid> = self.s.items.iter().map(|x| x.uid).collect();
            for u in l {
                let Some(it) = self.item_ref(u) else { continue };
                let uniq = self
                    .db
                    .item(&it.id)
                    .unique
                    .as_ref()
                    .is_some_and(|s| !s.is_empty());
                if !it.lock && it.rar <= max_rar && !uniq && self.place_of("item", u).is_none() {
                    if let Some((d, mg)) = self.scrap(u) {
                        n += 1;
                        dust += d;
                        magic += mg;
                    }
                }
            }
        }
        if kind != "item" {
            let l: Vec<Uid> = self.s.mobs.iter().map(|x| x.uid).collect();
            for u in l {
                let Some(m) = self.mob_ref(u) else { continue };
                if m.lock != Some(true) && m.rar <= max_rar && self.place_of("mob", u).is_none() {
                    if let Some((d, mg)) = self.scrap_mob(u) {
                        n += 1;
                        dust += d;
                        magic += mg;
                    }
                }
            }
        }
        (n, dust, magic)
    }
    /// 分解一块符文，返回得到的魔尘。
    pub fn scrap_glyph(&mut self, uid: Uid) -> Option<Fx> {
        let gi = self.find_glyph(uid)?;
        if self.s.glyphs[gi].lock == Some(true) {
            return None;
        }
        let t = self.s.glyphs[gi].t;
        self.s.glyphs.remove(gi);
        let d = round(
            or(self.b().glyph_dust, fx(5.0)) * t * (Fx::ONE + self.region_idx(&self.s.region)),
        );
        self.s.dust += d;
        Some(d)
    }
    pub fn unsocket_glyph(&mut self, gear_uid: Uid, ai: usize) -> bool {
        let Some(g) = self.find_gear(gear_uid) else {
            return false;
        };
        let Some(a) = self.gear_affixes(g).get(ai).cloned() else {
            return false;
        };
        if !self.is_socket(&a) {
            return false;
        }
        self.gear_affixes_mut(g).remove(ai);
        self.return_glyph(&a);
        self.refresh_word(g);
        let kind = if matches!(g, Gear::Mob(_)) {
            "mob"
        } else {
            "item"
        };
        self.push_fx(json!({ "type": "unsocket", "kind": kind, "uid": gear_uid, "glyph": a.id }));
        true
    }

    // ---------- 同名三合一（merge_same 关着时不合） ----------
    pub fn mergeable(&self, uid: Uid) -> Vec<Uid> {
        let Some(it) = self.item_ref(uid) else {
            return vec![];
        };
        if !self.b().merge_same
            || it.rar >= fx(3.0)
            || self
                .db
                .item(&it.id)
                .unique
                .as_ref()
                .is_some_and(|s| !s.is_empty())
        {
            return vec![];
        }
        let mut l: Vec<(Uid, Fx, Fx)> = self
            .s
            .items
            .iter()
            .filter(|x| x.id == it.id && x.rar == it.rar && x.uid != uid && !x.lock)
            .map(|x| {
                (
                    x.uid,
                    if self.place_of("item", x.uid).is_some() {
                        Fx::ONE
                    } else {
                        Fx::ZERO
                    },
                    x.enh,
                )
            })
            .collect();
        l.sort_by(|a, b| {
            jcmp(if a.1 - b.1 != Fx::ZERO {
                a.1 - b.1
            } else {
                a.2 - b.2
            })
        });
        l.into_iter().take(2).map(|x| x.0).collect()
    }
    /// 合成吃掉场上的那件时，合成结果接它的位置。
    fn take_slot(&mut self, kind: &str, main: Uid, others: &[Uid]) {
        for &o in others {
            let Some(p) = self.place_of(kind, o) else {
                continue;
            };
            let v = if self.place_of(kind, main).is_some() {
                None
            } else {
                Some(main)
            };
            let fl = &mut self.s.floors[p.fi];
            if kind == "item" {
                fl.items[p.si] = v;
            } else {
                fl.mobs[p.si] = v;
            }
        }
    }
    pub fn merge(&mut self, uid: Uid) -> bool {
        let others = self.mergeable(uid);
        if self.item_ref(uid).is_none() || others.len() < 2 {
            return false;
        }
        self.take_slot("item", uid, &others);
        for &o in &others {
            self.free_glyphs(Gear::Item(o));
        }
        let (enh, ilvl) = others
            .iter()
            .fold((Fx::NEG_INFINITY, Fx::NEG_INFINITY), |(e, l), &o| {
                let x = self.item_ref(o).unwrap();
                (max(e, x.enh), max(l, or(x.ilvl, Fx::ONE)))
            });
        self.s.items.retain(|x| !others.contains(&x.uid));
        let it = self.item_mut(uid).unwrap();
        it.rar += Fx::ONE;
        it.sockets = None;
        let rar = it.rar;
        it.enh = max(it.enh, enh);
        it.ilvl = Some(max(or(it.ilvl, Fx::ONE), ilvl));
        self.st(&format!("merge:item:{rar}"), Fx::ONE);
        self.push_fx(json!({ "type": "levelup", "kind": "item", "uid": uid }));
        true
    }
    pub fn mob_mergeable(&self, uid: Uid) -> Vec<Uid> {
        let Some(m) = self.mob_ref(uid) else {
            return vec![];
        };
        if !self.b().merge_same || m.rar >= fx(3.0) {
            return vec![];
        }
        let mut l: Vec<(Uid, Fx, Fx)> = self
            .s
            .mobs
            .iter()
            .filter(|x| x.id == m.id && x.rar == m.rar && x.uid != uid && x.lock != Some(true))
            .map(|x| {
                (
                    x.uid,
                    if self.place_of("mob", x.uid).is_some() {
                        Fx::ONE
                    } else {
                        Fx::ZERO
                    },
                    x.lv,
                )
            })
            .collect();
        l.sort_by(|a, b| {
            jcmp(if a.1 - b.1 != Fx::ZERO {
                a.1 - b.1
            } else {
                a.2 - b.2
            })
        });
        l.into_iter().take(2).map(|x| x.0).collect()
    }
    pub fn merge_mob(&mut self, uid: Uid) -> bool {
        let others = self.mob_mergeable(uid);
        if self.mob_ref(uid).is_none() || others.len() < 2 {
            return false;
        }
        self.take_slot("mob", uid, &others);
        for &o in &others {
            self.free_glyphs(Gear::Mob(o));
        }
        let mut all: Vec<(Fx, Fx)> = std::iter::once(uid)
            .chain(others.iter().copied())
            .map(|u| {
                let x = self.mob_ref(u).unwrap();
                (x.lv, x.xp)
            })
            .collect();
        all.sort_by(|a, b| {
            jcmp(if b.0 - a.0 != Fx::ZERO {
                b.0 - a.0
            } else {
                b.1 - a.1
            })
        });
        let vet = all[0];
        let ilvl = others.iter().fold(Fx::NEG_INFINITY, |l, &o| {
            max(l, or(Some(self.mob_ref(o).unwrap().ilvl), Fx::ONE))
        });
        self.s.mobs.retain(|x| !others.contains(&x.uid));
        let m = self.mob_mut(uid).unwrap();
        m.rar += Fx::ONE;
        let rar = m.rar;
        m.star = rar + Fx::ONE;
        m.lv = vet.0;
        m.xp = vet.1;
        m.ilvl = max(or(Some(m.ilvl), Fx::ONE), ilvl);
        m.sockets = None;
        self.st(&format!("merge:mob:{rar}"), Fx::ONE);
        if self.mob_ref(uid).unwrap().revive <= Fx::ZERO {
            let hp = self.mob_max(self.mob_ref(uid).unwrap()).hp;
            self.mob_mut(uid).unwrap().hp = hp;
        }
        self.push_fx(
            json!({ "type": "levelup", "kind": "mob", "uid": uid, "star": rar + Fx::ONE }),
        );
        true
    }

    // ---------- 洗词条、重铸、提装备等级 ----------
    fn gear_rar(&self, g: Gear) -> Fx {
        match g {
            Gear::Item(u) => self.item_ref(u).unwrap().rar,
            Gear::Mob(u) => self.mob_ref(u).unwrap().rar,
        }
    }
    fn gear_ilvl(&self, g: Gear) -> Fx {
        match g {
            Gear::Item(u) => or(self.item_ref(u).unwrap().ilvl, Fx::ONE),
            Gear::Mob(u) => or(Some(self.mob_ref(u).unwrap().ilvl), Fx::ONE),
        }
    }
    pub fn reroll_cost(&self, g: Gear) -> Fx {
        (self.b().reroll_dust
            * (Fx::ONE + self.gear_rar(g))
            * pow(
                or(self.b().reroll_ilvl_k, Fx::ONE),
                self.gear_ilvl(g) - Fx::ONE,
            ))
        .ceil()
    }
    pub fn reforge_cost(&self, g: Gear) -> Fx {
        (self.reroll_cost(g) * or(self.b().reforge_x, fx(5.0))).ceil()
    }
    pub fn reroll(&mut self, uid: Uid, ai: usize) -> bool {
        let Some(g) = self.find_gear(uid) else {
            return false;
        };
        let Some(a) = self.gear_affixes(g).get(ai).cloned() else {
            return false;
        };
        let has_range = self
            .db
            .affix_ix
            .get(&a.id)
            .is_some_and(|_| !self.db.affix(&a.id).range.is_empty());
        let cost = self.reroll_cost(g);
        if !has_range || self.s.dust < cost {
            return false;
        }
        let rar = self.gear_rar(g);
        self.s.dust -= cost;
        let t = max(or(a.t, Fx::ONE), self.tier_for(None, rar, false));
        let v = self.roll_v(&a.id, rar, t);
        let x = &mut self.gear_affixes_mut(g)[ai];
        x.t = Some(t);
        x.v = v;
        let kind = if matches!(g, Gear::Mob(_)) {
            "mob"
        } else {
            "item"
        };
        self.push_fx(json!({ "type": "levelup", "kind": kind, "uid": uid }));
        true
    }
    pub fn reforge(&mut self, uid: Uid, ai: usize) -> bool {
        let Some(g) = self.find_gear(uid) else {
            return false;
        };
        let Some(a) = self.gear_affixes(g).get(ai).cloned() else {
            return false;
        };
        if !self.db.affix_ix.contains_key(&a.id) {
            return false;
        }
        let db = self.db.clone();
        let def = db.affix(&a.id);
        let cost = self.reforge_cost(g);
        if def.slot == "special" || def.slot == "pair" || self.s.dust < cost {
            return false;
        }
        let owner = if matches!(g, Gear::Mob(_)) {
            "mob"
        } else {
            "item"
        };
        let sock = |s: &str| match s {
            "do" => "do",
            "if" => "if",
            "when" | "who" => "mod",
            _ => "",
        };
        let has: Vec<Id> = self.gear_affixes(g).iter().map(|y| y.id).collect();
        let all: Vec<&crate::data::Affix> =
            db.c.affixes
                .iter()
                .filter(|x| {
                    x.slot != "pair"
                        && x.only.as_ref().is_none_or(|o| o.is_empty() || o == owner)
                        && !has.contains(&x.id)
                })
                .collect();
        let same: Vec<&crate::data::Affix> = all
            .iter()
            .copied()
            .filter(|x| sock(&x.slot) == sock(&def.slot))
            .collect();
        let opts = if !same.is_empty() { same } else { all };
        if opts.is_empty() {
            return false;
        }
        self.s.dust -= cost;
        let rar = self.gear_rar(g);
        let n = opts[self.below(opts.len())];
        let tier = max(or(a.t, Fx::ONE), self.tier_for(None, rar, false));
        let v = self.roll_v(&n.id, rar, tier);
        self.gear_affixes_mut(g)[ai] = Affix {
            id: n.id.clone(),
            v,
            t: Some(tier),
            ..Default::default()
        };
        self.push_fx(json!({ "type": "levelup", "kind": owner, "uid": uid }));
        true
    }
    pub fn ilvl_target(&self) -> Fx {
        self.ilvl_at(None, false)
    }
    pub fn ilvl_up_cost(&self, g: Gear) -> Fx {
        let b = self.b();
        if b.ilvl_dust == Fx::ZERO || b.ilvl_dust.is_nan() {
            return Fx::ZERO;
        }
        let d = self.ilvl_target() - self.gear_ilvl(g);
        let k = b.ilvl_dust * (Fx::ONE + self.gear_rar(g));
        if d > Fx::ZERO {
            (d * k).ceil()
        } else if b.ilvl_over != Fx::ZERO && !b.ilvl_over.is_nan() {
            (k * pow(b.ilvl_over, Fx::ONE - d)).ceil()
        } else {
            Fx::ZERO
        }
    }
    pub fn raise_ilvl(&mut self, uid: Uid) -> bool {
        let g = if self.item_ref(uid).is_some() {
            Gear::Item(uid)
        } else if self.mob_ref(uid).is_some() {
            Gear::Mob(uid)
        } else {
            return false;
        };
        let c = self.ilvl_up_cost(g);
        if c == Fx::ZERO || c.is_nan() || self.s.dust < c {
            return false;
        }
        self.s.dust -= c;
        let target = self.ilvl_target();
        match g {
            Gear::Item(u) => {
                let it = self.item_mut(u).unwrap();
                it.ilvl = Some(max(target, or(it.ilvl, Fx::ONE) + Fx::ONE));
            }
            Gear::Mob(u) => {
                let was = self.mob_max(self.mob_ref(u).unwrap()).hp;
                let m = self.mob_mut(u).unwrap();
                m.ilvl = max(target, or(Some(m.ilvl), Fx::ONE) + Fx::ONE);
                if self.mob_ref(u).unwrap().revive <= Fx::ZERO {
                    let mx = self.mob_max(self.mob_ref(u).unwrap()).hp;
                    let m = self.mob_mut(u).unwrap();
                    m.hp = min(mx, m.hp + mx - was);
                }
            }
        }
        let kind = if matches!(g, Gear::Mob(_)) {
            "mob"
        } else {
            "item"
        };
        self.push_fx(json!({ "type": "levelup", "kind": kind, "uid": uid }));
        true
    }

    // ---------- 扩格、挖层、技能槽 ----------
    pub fn item_slot_cost(&self, fi: usize) -> Option<Fx> {
        let fl = self.s.floors.get(fi)?;
        let b = self.b();
        if Fx::from(fl.items.len()) >= b.item_slot_cap {
            return None;
        }
        Some(round(
            b.item_slot_cost * pow(b.item_slot_mult, fl.item_buys + fl.depth - Fx::ONE),
        ))
    }
    pub fn mob_slot_cost(&self, fi: usize) -> Option<Fx> {
        let fl = self.s.floors.get(fi)?;
        let b = self.b();
        if Fx::from(fl.mobs.len()) >= b.mob_slot_cap {
            return None;
        }
        Some(round(
            b.mob_slot_cost * pow(b.mob_slot_mult, fl.mob_buys + fl.depth - Fx::ONE),
        ))
    }
    pub fn buy_slot(&mut self, fi: usize, kind: &str) -> bool {
        if fi >= self.s.floors.len() {
            return false;
        }
        let c = if kind == "item" {
            self.item_slot_cost(fi)
        } else {
            self.mob_slot_cost(fi)
        };
        let Some(c) = c.filter(|&c| self.s.magic >= c) else {
            return false;
        };
        self.s.magic -= c;
        let fl = &mut self.s.floors[fi];
        if kind == "item" {
            fl.items.push(None);
            fl.item_buys += Fx::ONE;
        } else {
            fl.mobs.push(None);
            fl.mob_buys += Fx::ONE;
        }
        self.push_fx(json!({ "type": "slot", "fi": fi, "kind": kind }));
        true
    }
    pub fn next_dig_rune(&self) -> Option<&'static str> {
        match self.s.floors.len() {
            1 => Some("dig_b2"),
            2 => Some("dig_b3"),
            _ => None,
        }
    }
    pub fn dig(&mut self) -> bool {
        match self.next_dig_rune() {
            Some(id) => self.buy_rune(id),
            None => false,
        }
    }
    pub fn buy_skill_slot(&mut self) -> bool {
        self.buy_rune("skill_slot")
    }

    // ---------- 自动化开关 ----------
    pub fn set_auto_heat(&mut self, on: bool) -> bool {
        self.s.auto_heat = Some(on);
        self.s.heat_run = Some(Fx::ZERO);
        true
    }
    pub fn set_auto_open(&mut self, on: bool) -> bool {
        self.s.auto_open_on = on;
        true
    }
    pub fn set_auto_scrap(&mut self, on: bool, max_rar: Option<Fx>) -> Fx {
        self.s.auto_scrap_on = on;
        if let Some(r) = max_rar {
            let r = if r.is_finite() { r.trunc() } else { Fx::ZERO };
            self.s.auto_scrap_rar = Some(max(Fx::ZERO, min(fx(3.0), r)));
        }
        self.auto_scrap_max()
    }
    pub fn set_auto_feat(&mut self, id: &str, on: bool) -> bool {
        if !AUTO_FEATS.contains(&id) {
            return false;
        }
        self.s
            .auto_off
            .get_or_insert_with(Default::default)
            .insert(id.into(), !on);
        true
    }

    // ---------- 首领天赋 ----------
    pub fn boss_tree(&self, uid: Option<Uid>) -> Vec<TalNode> {
        let mut out: Vec<TalNode> = self
            .db
            .c
            .boss_tree
            .iter()
            .map(|n| TalNode {
                id: n.id.to_string(),
                max: n.max,
                req: n
                    .req
                    .iter()
                    .flatten()
                    .map(|(k, v)| (k.to_string(), *v))
                    .collect(),
            })
            .collect();
        if let Some(b) = uid.and_then(|u| self.boss_ref(u)) {
            let own = &self.db.boss(&b.id).own;
            for (i, id) in own.iter().enumerate() {
                let n = self.db.c.boss_own.get(id);
                out.push(TalNode {
                    id: id.to_string(),
                    max: n.map_or(Fx::NAN, |n| n.max),
                    req: if i > 0 {
                        vec![(own[i - 1].to_string(), Fx::ONE)]
                    } else {
                        vec![]
                    },
                });
            }
        }
        out
    }
    fn bt_node(&self, uid: Option<Uid>, id: &str) -> Option<TalNode> {
        self.boss_tree(uid).into_iter().find(|n| n.id == id)
    }
    pub fn boss_tal_points(&self, uid: Uid) -> Fx {
        let Some(b) = self.boss_ref(uid) else {
            return Fx::ZERO;
        };
        let spent = b
            .tal
            .as_ref()
            .map_or(Fx::ZERO, |t| t.values().fold(Fx::ZERO, |a, n| a + n));
        max(
            Fx::ZERO,
            (b.lv - Fx::ONE) * or(self.b().boss_tal_per_lv, Fx::ONE)
                + or(self.s.boss_pt_bonus, Fx::ZERO)
                - spent,
        )
    }
    fn bt_lv_of(&self, uid: Uid, id: &str) -> Fx {
        let v = Game::bt_lv(self.boss_ref(uid), id);
        or(Some(v), Fx::ZERO)
    }
    pub fn boss_tal_req_ok(&self, uid: Uid, id: &str) -> bool {
        self.bt_node(Some(uid), id)
            .is_none_or(|n| n.req.iter().all(|(k, need)| self.bt_lv_of(uid, k) >= *need))
    }
    pub fn can_boss_tal(&self, uid: Uid, id: &str) -> bool {
        let Some(n) = self.bt_node(Some(uid), id) else {
            return false;
        };
        self.boss_ref(uid).is_some()
            && self.boss_tal_points(uid) > Fx::ZERO
            && self.bt_lv_of(uid, id) < n.max
            && self.boss_tal_req_ok(uid, id)
    }
    pub fn buy_boss_tal(&mut self, uid: Uid, id: &str) -> bool {
        if !self.can_boss_tal(uid, id) {
            return false;
        }
        let old = self.boss_max(self.boss_ref(uid).unwrap()).hp;
        let lv = self.bt_lv_of(uid, id) + Fx::ONE;
        self.boss_mut(uid)
            .unwrap()
            .tal
            .get_or_insert_with(Default::default)
            .insert(id.into(), lv);
        if self.boss_ref(uid).unwrap().revive <= Fx::ZERO {
            let mx = self.boss_max(self.boss_ref(uid).unwrap()).hp;
            let b = self.boss_mut(uid).unwrap();
            b.hp = min(mx, b.hp + mx - old);
        }
        self.push_fx(json!({ "type": "levelup", "kind": "boss", "uid": uid }));
        true
    }
    pub fn reset_boss_tal(&mut self, uid: Uid) -> bool {
        if self.boss_ref(uid).is_none() {
            return false;
        }
        self.boss_mut(uid).unwrap().tal = Some(Default::default());
        if self.boss_ref(uid).unwrap().revive <= Fx::ZERO {
            let mx = self.boss_max(self.boss_ref(uid).unwrap()).hp;
            let b = self.boss_mut(uid).unwrap();
            b.hp = min(b.hp, mx);
        }
        true
    }

    // ---------- 形态、觉醒 ----------
    pub(crate) fn form_open(&mut self, holder: Option<Holder>, mob_id: &str, fi: usize) -> bool {
        let db = self.db.clone();
        let fs = &db.mob(mob_id).forms;
        let f = &fs[fi];
        let Some(need) = &f.need else { return true };
        if fi > 0 && !self.form_open(holder.clone(), mob_id, fi - 1) {
            return false;
        }
        let have = match holder {
            Some(h) => self.rec_read(h, &need.key),
            None => Fx::ZERO,
        };
        have >= need.n
    }
    /// uid 是一只部下，或者直接给小怪的种类 id。id 为空就切回本相。
    pub fn set_form(&mut self, who: &Value, id: Option<&str>) -> bool {
        let (mob_id, holder) = if let Some(u) = who
            .as_u64()
            .map(|u| u as Uid)
            .filter(|&u| self.mob_ref(u).is_some())
        {
            let m = self.mob_ref(u).unwrap();
            let o = self.own_mob(m);
            (o.id.to_string(), self.holder_of(Who::Mob(u)))
        } else if let Some(s) = who.as_str().filter(|s| self.db.mob_ix.has(*s)) {
            let h = self.holder_for_id(s, Holder::Item(0));
            (
                s.to_string(),
                if matches!(h, Holder::Kind(_)) {
                    Some(h)
                } else {
                    None
                },
            )
        } else {
            return false;
        };
        let mform = self.s.mform.get_or_insert_with(Default::default);
        let Some(id) = id.filter(|s| !s.is_empty()) else {
            mform.insert(mob_id, None);
            return true;
        };
        let db = self.db.clone();
        let Some(fi) = db.mob(&mob_id).forms.iter().position(|f| f.id == id) else {
            return false;
        };
        if !self.form_open(holder, &mob_id, fi) {
            return false;
        }
        self.s
            .mform
            .as_mut()
            .unwrap()
            .insert(mob_id, Some(id.into()));
        self.push_fx(json!({ "type": "form", "uid": who, "id": id }));
        true
    }
    pub fn aw_cost(&self, uid: Uid) -> Option<Fx> {
        if !self.feat_open("awaken") {
            return None;
        }
        let b = self.boss_ref(uid)?;
        let i = (or(b.aw, Fx::ZERO)).to_usize();
        let a = self.db.boss(&b.id).aw.get(i)?;
        if b.lv >= a.lv {
            self.b()
                .aw_souls
                .as_ref()
                .map(|s| s.get(i).copied().unwrap_or(Fx::NAN))
        } else {
            None
        }
    }
    pub fn awaken(&mut self, uid: Uid) -> bool {
        let Some(c) = self.aw_cost(uid) else {
            return false;
        };
        if c.is_nan() || or(self.s.souls, Fx::ZERO) < c {
            return false;
        }
        self.s.souls = Some(self.s.souls.unwrap_or(Fx::NAN) - c);
        let b = self.boss_mut(uid).unwrap();
        b.aw = Some(or(b.aw, Fx::ZERO) + Fx::ONE);
        let n = b.aw;
        if b.revive <= Fx::ZERO {
            let hp = self.boss_max(self.boss_ref(uid).unwrap()).hp;
            self.boss_mut(uid).unwrap().hp = hp;
        }
        self.push_fx(json!({ "type": "awaken", "uid": uid, "n": n }));
        true
    }

    // ---------- 牢房：收编、放人 ----------
    fn jail_ix(&self, id: Uid) -> Option<usize> {
        self.s.jail.as_ref()?.iter().position(|e| e.id == id)
    }
    pub fn recruit_cost(&self, id: Uid) -> Option<Fx> {
        let e = &self.s.jail.as_ref()?[self.jail_ix(id)?];
        let k = self.db.c.kinds.get(*self.db.kinds.get(&e.kind)?)?;
        if k.ransom_x.is_some_and(|x| x != Fx::ZERO && !x.is_nan()) {
            return None;
        }
        let x = self.b().recruit_x.clone().unwrap_or_else(|| vec![fx(10.0)]);
        Some(round(
            e.bounty
                * x.get((or(Some(e.rar), Fx::ZERO)).to_usize())
                    .copied()
                    .unwrap_or(Fx::NAN),
        ))
    }
    pub fn ransom_of(&self, id: Uid) -> Fx {
        match self.jail_ix(id) {
            Some(i) => {
                let e = &self.s.jail.as_ref().unwrap()[i];
                round(e.bounty * or(self.b().ransom_k, Fx::ONE) * self.magic_mult())
            }
            None => Fx::ZERO,
        }
    }
    pub fn recruit(&mut self, id: Uid) -> Value {
        let Some(c) = self.recruit_cost(id) else {
            return json!({ "ok": false });
        };
        if self.s.magic < c {
            return json!({ "ok": false });
        }
        self.s.magic -= c;
        let i = self.jail_ix(id).unwrap();
        let e = self.s.jail.as_mut().unwrap().remove(i);
        self.st("recruit", Fx::ONE);
        let vid = if e.visitor_id != 0 {
            e.visitor_id
        } else {
            e.id
        };
        if e.leader {
            let h = self
                .hero_of(&e.kind)
                .map(|h| h.id.clone())
                .unwrap_or_default();
            if let Some(d) = self.s.bosses.iter().find(|b| b.id == h).map(|b| b.uid) {
                self.s.souls =
                    Some(or(self.s.souls, Fx::ZERO) + or(self.b().boss_feed_souls, fx(2.0)));
                self.push_fx(json!({ "type": "recruit", "kind": "soul", "id": h, "uid": d }));
                return json!({ "ok": true, "kind": "soul", "uid": d });
            }
            let mut b = self.new_boss(&h);
            b.lv = or(Some(e.lv), Fx::ONE);
            b.nm = e.nm;
            b.visitor_id = Some(vid);
            b.hp = self.boss_max(&b).hp;
            b.is_new = Some(true);
            let u = b.uid;
            self.s.bosses.push(b);
            self.push_fx(json!({ "type": "recruit", "kind": "boss", "id": h, "uid": u }));
            return json!({ "ok": true, "kind": "boss", "uid": u });
        }
        let mut m = self.new_mob(&e.kind, e.rar, vec![]);
        m.ilvl = or(Some(e.ilvl), Fx::ONE);
        m.nm = e.nm;
        m.visitor_id = Some(vid);
        m.hp = self.mob_max(&m).hp;
        m.is_new = Some(true);
        let u = m.uid;
        self.s.mobs.push(m);
        self.push_fx(json!({ "type": "recruit", "kind": "mob", "id": e.kind, "uid": u }));
        json!({ "ok": true, "kind": "mob", "uid": u })
    }
    pub fn release(&mut self, id: Uid) -> bool {
        let Some(i) = self.jail_ix(id) else {
            return false;
        };
        let g = self.ransom_of(id);
        let e = self.s.jail.as_mut().unwrap().remove(i);
        self.s.magic += g;
        self.s.total_magic += g;
        self.s.recent.push(crate::state::Recent {
            t: self.s.time,
            m: g,
        });
        self.st("ransom", Fx::ONE);
        self.push_fx(json!({ "type": "ransom", "kind": e.kind, "n": g }));
        true
    }

    // ---------- 读档和离线收益 ----------
    pub fn offline_rate(&self) -> Fx {
        self.b().offline_rate + self.stat_sum("greed_offline")
    }
    pub fn offline_cap_s(&self) -> Fx {
        self.b().offline_cap_s
            + self.rune_lv("pack_stash") * nn(self.b().offline_stash_s, fx(1800.0))
    }
    /// 读 JS 或 Rust 存的档（`{ S }`），按离开的时间补离线收益。`now` 是毫秒。
    pub fn load_save(&mut self, raw: &str, now: Fx) -> bool {
        let Ok(d) = serde_json::from_str::<Value>(raw) else {
            return false;
        };
        let Some(sv) = d.get("S") else { return false };
        if sv.get("version").and_then(Value::as_f64) != Some(self.db.c.version.to_f64()) {
            return false;
        }
        let Ok(mut s) = serde_json::from_value::<State>(sv.clone()) else {
            return false;
        };
        if sv.get("autoOpenOn").is_none() {
            s.auto_open_on = true;
        }
        if sv.get("autoScrapOn").is_none() {
            s.auto_scrap_on = true;
        }
        let b = self.db.c.balance.clone();
        for m in s.mobs.iter_mut() {
            if !b.mob_xp_on {
                m.lv = Fx::ONE;
                m.xp = Fx::ZERO;
            }
            m.star = m.rar + Fx::ONE;
            m.ilvl = or(Some(m.ilvl), Fx::ONE);
        }
        self.s = s;
        self.reband_all();
        if self.s.feats.is_none() {
            self.check_feats(true);
        }
        let seed = ((Fx::from(self.s.seed) + (self.s.time * fx(1000.0)).floor())
            .rem_euclid(fx(4294967296.0)))
        .to_i64() as u64;
        self.rng = Rng::new(seed);
        self.fx.clear();
        let ts = or(b.time_scale, Fx::ONE);
        let last = if self.s.last_seen != Fx::ZERO && !self.s.last_seen.is_nan() {
            self.s.last_seen
        } else {
            now
        };
        let away = min(
            self.offline_cap_s(),
            max(Fx::ZERO, (now - last) / fx(1000.0)),
        ) * ts;
        self.s.offline = None;
        if away > fx(60.0) {
            let rate = self.offline_rate();
            let gain = round(self.s.mps_avg * away * rate);
            self.s.magic += gain;
            self.s.total_magic += gain;
            let finished = self.s.parties_stopped + self.s.parties_lost;
            let xp_rate = (self.s.parties_stopped * b.mob_xp_stop
                + self.s.parties_lost * b.mob_xp_defense)
                / max(Fx::ONE, self.s.time);
            let mob_xp = if finished != Fx::ZERO && b.mob_xp_on {
                (xp_rate * away * rate).floor()
            } else {
                Fx::ZERO
            };
            for u in self.garrison() {
                self.award_mob_xp(u, mob_xp);
            }
            let cap = self.pack_cap();
            let rid = self.s.region.clone();
            let ppm = or(
                Some(self.s.packs_per_min_avg),
                if self.stops_in(&rid) > Fx::ZERO {
                    fx(0.5)
                } else {
                    Fx::ZERO
                },
            );
            let mut n = min(
                max(Fx::ZERO, cap - Fx::from(self.s.packs.len())),
                (ppm * (away / fx(60.0)) * rate).floor(),
            );
            if n == Fx::ZERO
                && away >= fx(300.0)
                && self.stops_in(&rid) > Fx::ZERO
                && Fx::from(self.s.packs.len()) < cap
            {
                n = Fx::ONE;
            }
            let mut i = Fx::ZERO;
            while i < n {
                let t = self.roll_tier(&[]);
                let pk = self.make_hunt_pack(&rid, t);
                self.s.packs.push(pk);
                self.s.packs_got += Fx::ONE;
                i += Fx::ONE;
            }
            let hunt = self
                .s
                .hunt_targets
                .as_ref()
                .and_then(|h| h.get(&*rid))
                .is_some_and(|k| !k.is_empty());
            self.s.offline = Some(
                json!({ "secs": round(away / ts), "gain": gain, "mobXp": mob_xp, "packs": n, "huntRegion": if n > Fx::ZERO && hunt { json!(rid) } else { Value::Null } }),
            );
        }
        self.s.last_seen = now;
        self.reopen_regions();
        true
    }
    /// 旧存档打退过的地区后面新加了地区时，补开。
    pub fn reopen_regions(&mut self) {
        let add: Vec<Id> = self
            .db
            .c
            .regions
            .iter()
            .filter(|r| {
                r.unlock
                    .as_ref()
                    .is_some_and(|u| !u.is_empty() && self.s.cleared.contains(u))
                    && !self.s.open.contains(&r.id)
            })
            .map(|r| r.id)
            .collect();
        self.s.open.extend(add);
    }

    // ---------- 命令入口 ----------
    /// 按名字调一个玩家操作，参数和 JS 版 `G.xxx(...)` 一样按位置给。返回 `{ ok, … }`。
    pub fn cmd(&mut self, name: &str, args: &[Value]) -> Value {
        let n = |i: usize| {
            args.get(i)
                .and_then(Value::as_f64)
                .map(Fx::from_f64)
                .unwrap_or(Fx::NAN)
        };
        let u = |i: usize| args.get(i).and_then(Value::as_u64).map_or(0, |x| x as Uid);
        let s = |i: usize| {
            args.get(i)
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string()
        };
        let ix = |i: usize| {
            args.get(i)
                .and_then(Value::as_u64)
                .map_or(usize::MAX, |x| x as usize)
        };
        let on = |i: usize| {
            args.get(i).is_some_and(|v| match v {
                Value::Bool(b) => *b,
                Value::Number(x) => x.as_f64().is_some_and(|x| x != Fx::ZERO),
                Value::String(x) => !x.is_empty(),
                _ => false,
            })
        };
        let ok = |b: bool| json!({ "ok": b });
        match name {
            "openPack" => self.open_pack().unwrap_or_else(|| ok(false)),
            "buyRune" | "dig" | "buySkillSlot" => {
                let id = match name {
                    "buyRune" => s(0),
                    "dig" => match self.next_dig_rune() {
                        Some(x) => x.to_string(),
                        None => return ok(false),
                    },
                    _ => "skill_slot".to_string(),
                };
                let node = self.node_of(&id);
                if !self.buy_rune(&id) {
                    return ok(false);
                }
                let node = node.unwrap();
                json!({ "ok": true, "id": node, "stat": self.stat_of(&node), "lv": self.node_lv(&node) })
            }
            "mergeAll" => {
                let made = self.merge_all();
                json!({ "ok": !made.is_empty(), "n": made.len(), "filled": 0, "made": made })
            }
            "cubeMerge" => {
                let kind = if s(1).is_empty() {
                    "item".to_string()
                } else {
                    s(1)
                };
                self.cube_merge(n(0), &kind).unwrap_or_else(|| ok(false))
            }
            "deployAll" => self.deploy_all(),
            "autoFill" => {
                let kind = match s(0).as_str() {
                    "item" => "item",
                    "boss" => "boss",
                    _ => "mob",
                };
                let plan = self.fill_plan(kind);
                let k = self.apply_fill(&plan);
                json!({ "ok": k > 0, "n": k, "floors": Self::plan_floors(&[&plan]) })
            }
            "install" => {
                let si = match args.get(3) {
                    Some(Value::Number(x)) if x.as_f64().unwrap_or(-1.0) >= 0.0 => {
                        Some(x.as_f64().unwrap() as usize)
                    }
                    _ => None,
                };
                let fi = n(2);
                if fi.is_nan() || fi < Fx::ZERO || fi.fract() != Fx::ZERO {
                    return ok(false);
                }
                self.install(&s(0), u(1), fi.to_usize(), si)
            }
            "uninstall" => ok(self.uninstall(&s(0), u(1))),
            "mergeGlyph" => ok(self.merge_glyph(u(0))),
            "socketGlyph" => {
                if !self.socket_glyph(u(0), u(1)) {
                    return ok(false);
                }
                let w = match self.find_gear(u(0)) {
                    Some(Gear::Item(x)) => self.item_ref(x).unwrap().word.clone(),
                    Some(Gear::Mob(x)) => self.mob_ref(x).unwrap().word.clone(),
                    None => None,
                };
                json!({ "ok": true, "word": w })
            }
            "unsocketGlyph" => {
                if !self.unsocket_glyph(u(0), ix(1)) {
                    return ok(false);
                }
                json!({ "ok": true, "glyph": self.s.glyphs.last() })
            }
            "scrapGlyph" => match self.scrap_glyph(u(0)) {
                Some(d) => json!({ "ok": true, "dust": d }),
                None => ok(false),
            },
            "scrap" | "scrapMob" => {
                let r = if name == "scrap" {
                    self.scrap(u(0))
                } else {
                    self.scrap_mob(u(0))
                };
                match r {
                    Some((d, m)) => json!({ "ok": true, "dust": d, "magic": m }),
                    None => ok(false),
                }
            }
            "scrapAll" => {
                let (k, d, m) = self.scrap_all(n(0), &s(1));
                json!({ "ok": k > 0, "n": k, "dust": d, "magic": m })
            }
            "merge" => ok(self.merge(u(0))),
            "mergeMob" => ok(self.merge_mob(u(0))),
            "reroll" => ok(self.reroll(u(0), ix(1))),
            "reforge" => ok(self.reforge(u(0), ix(1))),
            "raiseIlvl" => {
                let uid = u(0);
                let g = if self.item_ref(uid).is_some() {
                    Some(Gear::Item(uid))
                } else if self.mob_ref(uid).is_some() {
                    Some(Gear::Mob(uid))
                } else {
                    None
                };
                let Some(g) = g else { return ok(false) };
                let c = self.ilvl_up_cost(g);
                if self.raise_ilvl(uid) {
                    ok(true)
                } else {
                    json!({ "ok": false, "need": c })
                }
            }
            "buySlot" => ok(self.buy_slot(ix(0), &s(1))),
            "setSkill" => {
                let id = args
                    .get(1)
                    .and_then(Value::as_str)
                    .filter(|x| !x.is_empty());
                ok(self.set_skill(ix(0), id))
            }
            "feedBoss" => ok(self.feed_boss(u(0))),
            "levelBoss" => ok(self.level_boss(u(0))),
            "buyBossTal" => ok(self.buy_boss_tal(u(0), &s(1))),
            "resetBossTal" => ok(self.reset_boss_tal(u(0))),
            "setForm" => {
                let id = args.get(1).and_then(Value::as_str);
                ok(self.set_form(args.first().unwrap_or(&Value::Null), id))
            }
            "awaken" => ok(self.awaken(u(0))),
            "recruit" => self.recruit(u(0)),
            "release" => {
                let g = self.ransom_of(u(0));
                if self.release(u(0)) {
                    json!({ "ok": true, "magic": g })
                } else {
                    ok(false)
                }
            }
            "setHeat" => ok(self.set_heat(n(0), false)),
            "setAutoHeat" => ok(self.set_auto_heat(on(0))),
            "setAutoOpen" => ok(self.set_auto_open(on(0))),
            "setAutoScrap" => {
                let r = args.get(1).and_then(Value::as_f64).map(Fx::from_f64);
                let m = self.set_auto_scrap(on(0), r);
                json!({ "ok": true, "max": m })
            }
            "setAutoFeat" => ok(self.set_auto_feat(&s(0), on(1))),
            "setHunt" => ok(self.set_hunt(&s(0), &s(1))),
            "lockItem" => ok(self.lock_item(u(0))),
            "markSeen" => ok(self.mark_seen(u(0))),
            "markAllSeen" => ok(self.mark_all_seen(&s(0))),
            "setRegion" => ok(self.set_region(&s(0))),
            "startRaid" => ok(self.start_raid()),
            // 界面自己的记号
            "setCoach" => {
                let v = args
                    .get(1)
                    .cloned()
                    .filter(|v| !v.is_null())
                    .unwrap_or(json!(1));
                self.s
                    .coach
                    .get_or_insert_with(Default::default)
                    .insert(s(0), v);
                ok(true)
            }
            "clearOffline" => {
                self.s.offline = None;
                ok(true)
            }
            "setCostumes" => {
                let v = args
                    .get(2)
                    .cloned()
                    .filter(|v| v.as_object().is_some_and(|o| !o.is_empty()));
                let uid = u(1);
                let slot = match s(0).as_str() {
                    "item" => self.item_mut(uid).map(|x| &mut x.costumes),
                    "mob" => self.mob_mut(uid).map(|x| &mut x.costumes),
                    _ => self.boss_mut(uid).map(|x| &mut x.costumes),
                };
                match slot {
                    Some(c) => {
                        *c = v;
                        ok(true)
                    }
                    None => ok(false),
                }
            }
            _ => json!({ "ok": false, "err": "unknown" }),
        }
    }
}
