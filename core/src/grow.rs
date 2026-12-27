//! 养成和玩家操作：开宝箱、合成、符文镶嵌、上阵、天赋、首领、换区、讨伐、天赋解锁的自动化。
//! 照 engine.js 的“词缀档位”到“城主符文树购买”几段写回。

use crate::fight::at;
use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::id::{Id, IdMapExt};
use crate::state::{Glyph, Item, Line, Mob, Pack, Raid, Uid};
use crate::util::pow;
use crate::util::{max, min, nn, or, round};
use serde_json::{json, Value};
use std::cmp::Ordering;

/// 装备：道具或部下。
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Gear {
    Item(Uid),
    Mob(Uid),
}

/// 放在哪：第几层、第几格。
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Place {
    pub fi: usize,
    pub si: usize,
}

/// 上阵计划的一行。
#[derive(Clone, Debug)]
pub struct Fill {
    pub kind: &'static str,
    pub uid: Uid,
    pub fi: usize,
    pub si: usize,
}

/// JS 比较函数返回的数：负的排前面，0 和 NaN 不动。
pub fn jcmp(x: Fx) -> Ordering {
    if x < Fx::ZERO {
        Ordering::Less
    } else if x > Fx::ZERO {
        Ordering::Greater
    } else {
        Ordering::Equal
    }
}
/// JS 的 `a || b`（比较函数里串起来）：a 是 0 或 NaN 就看 b。
fn jor(a: Fx, b: impl FnOnce() -> Fx) -> Fx {
    if a != Fx::ZERO && !a.is_nan() {
        a
    } else {
        b()
    }
}

impl Game {
    // ---------- 查找 ----------
    pub fn find_gear(&self, uid: Uid) -> Option<Gear> {
        if self.item_ref(uid).is_some() {
            Some(Gear::Item(uid))
        } else if self.mob_ref(uid).is_some() {
            Some(Gear::Mob(uid))
        } else {
            None
        }
    }
    pub(crate) fn gear_lines(&self, g: Gear) -> &Vec<Line> {
        match g {
            Gear::Item(u) => &self.item_ref(u).unwrap().lines,
            Gear::Mob(u) => &self.mob_ref(u).unwrap().lines,
        }
    }
    pub(crate) fn gear_lines_mut(&mut self, g: Gear) -> &mut Vec<Line> {
        match g {
            Gear::Item(u) => &mut self.item_mut(u).unwrap().lines,
            Gear::Mob(u) => &mut self.mob_mut(u).unwrap().lines,
        }
    }
    pub fn place_of(&self, kind: &str, uid: Uid) -> Option<Place> {
        for (fi, f) in self.s.floors.iter().enumerate() {
            match kind {
                "item" => {
                    if let Some(si) = f.items.iter().position(|&x| x == Some(uid)) {
                        return Some(Place { fi, si });
                    }
                }
                "mob" => {
                    if let Some(si) = f.mobs.iter().position(|&x| x == Some(uid)) {
                        return Some(Place { fi, si });
                    }
                }
                _ => {
                    if f.boss == Some(uid) {
                        return Some(Place { fi, si: 0 });
                    }
                }
            }
        }
        None
    }
    pub fn find_glyph(&self, uid: Uid) -> Option<usize> {
        self.s.glyphs.iter().position(|g| g.uid == uid)
    }

    // ---------- 符文（词缀） ----------
    /// 符文最高阶：跟所在档走（06-affixes.md，普通 3、困难 5、噩梦 7）
    pub fn tier_max(&self) -> Fx {
        self.per_tier(&self.b().tier_glyph_max, fx(7.0))
    }
    /// 层主等级上限：跟所在档走（15-growth.md，20 / 30 / 40）
    pub fn boss_lv_max(&self) -> Fx {
        self.per_tier(&self.b().tier_boss_lv, fx(20.0))
    }
    pub fn tier_for(&mut self, rid: Option<&str>, rar: Fx, raid: bool) -> Fx {
        let rid = rid
            .map(str::to_string)
            .unwrap_or_else(|| self.s.region.to_string());
        let mut t = self.region_idx(&rid) + Fx::ONE;
        if rar >= fx(2.0) && self.rand() < fx(0.5) {
            t += Fx::ONE;
        }
        if raid {
            t += Fx::ONE;
        }
        min(self.tier_max(), t)
    }
    /// 开着的位置（句号 × 3 + 位置号；位置按做什么、条件、时机排，按稀有度开，06b）。
    pub fn open_slots(&self, g: Gear) -> Vec<usize> {
        let open = self.line_open(self.gear_rar(g)).min(3);
        (0..self.gear_lines(g).len())
            .flat_map(|li| (0..open).map(move |p| li * 3 + p))
            .collect()
    }
    pub fn sockets_of(&self, g: Gear) -> Fx {
        Fx::from(self.open_slots(g).len())
    }
    pub fn used_sockets(&self, g: Gear) -> Fx {
        Fx::from(
            self.gear_lines(g)
                .iter()
                .flat_map(|l| (0..3).map(move |p| l.pos(p)))
                .filter(|s| s.rune.is_some())
                .count(),
        )
    }
    /// 镶到第一个空着的开放位置。
    pub fn socket_glyph(&mut self, gear_uid: Uid, glyph_uid: Uid) -> bool {
        let Some(g) = self.find_gear(gear_uid) else {
            return false;
        };
        let free = self
            .open_slots(g)
            .into_iter()
            .find(|&k| self.gear_lines(g)[k / 3].pos(k % 3).rune.is_none());
        match free {
            Some(k) => self.socket_at(gear_uid, glyph_uid, k),
            None => false,
        }
    }
    /// 镶到指定位置（句号 × 3 + 位置号）；位置上已有符文的先退回。
    pub fn socket_at(&mut self, gear_uid: Uid, glyph_uid: Uid, k: usize) -> bool {
        let (Some(g), Some(gi)) = (self.find_gear(gear_uid), self.find_glyph(glyph_uid)) else {
            return false;
        };
        if !self.open_slots(g).contains(&k) {
            return false;
        }
        let kind = if matches!(g, Gear::Mob(_)) {
            "mob"
        } else {
            "item"
        };
        let gl = self.s.glyphs.remove(gi);
        let gid = gl.id;
        let old = self.gear_lines_mut(g)[k / 3]
            .pos_mut(k % 3)
            .rune
            .replace(gl);
        if let Some(o) = old {
            self.s.glyphs.push(o);
        }
        self.push_fx(
            json!({ "type": "socket", "kind": kind, "uid": gear_uid, "glyph": gid, "k": k }),
        );
        true
    }
    /// 卸下一个位置上的符文（恢复默认值）。
    pub fn take_rune(&mut self, g: Gear, k: usize) -> Option<Glyph> {
        let lines = self.gear_lines_mut(g);
        lines.get_mut(k / 3)?.pos_mut(k % 3).rune.take()
    }
    /// 装备被合成吃掉或分解时，位置上的符文退回符文栏。
    pub(crate) fn free_glyphs(&mut self, g: Gear) {
        let n = self.gear_lines(g).len() * 3;
        for k in 0..n {
            if let Some(gl) = self.take_rune(g, k) {
                self.s.glyphs.push(gl);
            }
        }
    }
    pub(crate) fn protected_glyph(&self, g: &Glyph) -> bool {
        g.lock == Some(true)
            || self
                .s
                .presets
                .iter()
                .flatten()
                .any(|p| p.runes.iter().any(|r| r.matches(g)))
    }

    /// 先检查全部选材，再一次性扣费。传入孔位和原件编号，防止换装后误升别的符文。
    pub fn refine(&mut self, uid: Uid, gear: Uid, k: usize, pick: &[Uid]) -> bool {
        let slot = self.find_gear(gear);
        let main = if let Some(g) = slot {
            self.gear_lines(g)
                .get(k / 3)
                .and_then(|l| l.pos(k % 3).rune.as_ref())
        } else if gear == 0 {
            self.s.glyphs.iter().find(|x| x.uid == uid)
        } else {
            None
        };
        let Some(main) = main.filter(|x| x.uid == uid && x.t < self.tier_max()) else {
            return false;
        };
        let cost = self.b().glyph_dust.unwrap_or(fx(5.0)) * main.t * main.t;
        let need = self.b().glyph_points;
        if self.s.dust < cost || pick.len() > need.to_usize() {
            return false;
        }
        let mut points = Fx::ZERO;
        for (i, u) in pick.iter().enumerate() {
            if *u == uid || pick[..i].contains(u) || points >= need {
                return false;
            }
            let Some(mat) = self.s.glyphs.iter().find(|x| x.uid == *u) else {
                return false;
            };
            let diff = main.t - mat.t;
            if self.protected_glyph(mat) || !(diff == Fx::ZERO || diff == Fx::ONE) {
                return false;
            }
            points += fx(2.0) - diff + Fx::from((mat.id == main.id) as u8);
        }
        if points < need {
            return false;
        }
        let next = main.t + Fx::ONE;
        // 时机、效果不变；目标从新的一档出一个，等玩家挑
        let offer = self.roll_aim(next, Fx::MAX);
        let gl = if let Some(g) = slot {
            self.gear_lines_mut(g)[k / 3]
                .pos_mut(k % 3)
                .rune
                .as_mut()
                .unwrap()
        } else {
            self.s.glyphs.iter_mut().find(|x| x.uid == uid).unwrap()
        };
        gl.t = next;
        gl.v = next;
        gl.offer = Some(offer);
        self.s.glyphs.retain(|x| !pick.contains(&x.uid));
        self.s.dust -= cost;
        for p in self.s.presets.iter_mut().flatten() {
            for r in &mut p.runes {
                if r.glyph == Some(uid) {
                    r.t = next;
                }
            }
        }
        self.push_fx(json!({"type":"levelup","kind":"glyph","uid":uid}));
        true
    }
    /// 提升稀有度后新出的目标：换上或留旧的。
    pub fn take_aim(&mut self, uid: Uid, yes: bool) -> bool {
        let s = &mut self.s;
        let socketed = s
            .items
            .iter_mut()
            .map(|x| &mut x.lines)
            .chain(s.mobs.iter_mut().map(|x| &mut x.lines))
            .flatten()
            .flat_map(|l| [&mut l.do_.rune, &mut l.aim.rune, &mut l.when.rune])
            .flatten();
        let Some(g) = s
            .glyphs
            .iter_mut()
            .chain(socketed)
            .find(|g| g.uid == uid && g.offer.is_some())
        else {
            return false;
        };
        let new = g.offer.take().unwrap();
        if yes {
            g.aim = new;
        }
        true
    }
    fn glyph_gate_ok(&self, a: &crate::data::Affix) -> bool {
        a.gate
            .as_ref()
            .is_none_or(|g| g.is_empty() || self.unlocked(g))
    }
    fn roll_glyph(&mut self, rid: &str, raid: bool, source: Option<Id>) -> Option<Uid> {
        if !self.feat_open("glyph") {
            return None;
        }
        let db = self.db.clone();
        let lv = self.ilvl_at(Some(rid), raid);
        let w = &db.region(rid).affix_w;
        let pool: Vec<&crate::data::Affix> =
            db.c.affixes
                .iter()
                .filter(|a| or(a.lv, Fx::ONE) <= lv && self.glyph_gate_ok(a))
                .collect();
        if pool.is_empty() {
            return None;
        }
        let ws: Vec<Fx> = pool
            .iter()
            .map(|a| w.get(&a.id).copied().unwrap_or(Fx::ONE))
            .collect();
        // 来客偏向几个效果类：先挑类，再在类里挑
        let liked: Vec<&String> = source
            .and_then(|k| db.c.balance.source_pool.get(k.as_str()))
            .into_iter()
            .flat_map(|p| &p[1])
            .filter(|c| pool.iter().any(|a| a.ec == **c))
            .collect();
        let a = if !liked.is_empty() && self.rand() < db.c.balance.glyph_focus {
            let class = liked[self.below(liked.len())];
            let group: Vec<_> = pool.iter().filter(|a| a.ec == *class).collect();
            group[self.below(group.len())]
        } else {
            pool[self.wpick(&ws)]
        };
        // 时机另抽：这个等级能出的标签和事件，加上“每次发动”，机会一样
        let wi = self.below(pool.len() + 1);
        let when = pool.get(wi).map_or(id!("pulse"), |a| a.id);
        let tier = self.tier_for(Some(rid), Fx::ONE, raid);
        let mut gl = self.new_glyph(&a.id, tier);
        gl.when = when;
        gl.aim = self.roll_aim(tier, lv);
        gl.talent = Some(self.below(3) as u8);
        let uid = gl.uid;
        self.s.glyphs.push(gl);
        Some(uid)
    }
    // ---------- 掉落 ----------
    fn roll_rar(&mut self, raid: bool, myth: bool, kind: &str) -> Fx {
        let r = self.roll_rar_w(raid, kind);
        let top = nn(self.b().rar_myth, Fx::NAN);
        if !myth && r >= top {
            top - Fx::ONE
        } else {
            r
        }
    }
    fn roll_rar_w(&mut self, raid: bool, kind: &str) -> Fx {
        let b = self.b();
        // 困难、噩梦另有一张表
        let t = self.tier().to_usize();
        let by_tier = if kind == "mob" {
            if raid {
                &b.mob_rarity_w_raid_tier
            } else {
                &b.mob_rarity_w_tier
            }
        } else if raid {
            &b.rarity_w_raid_tier
        } else {
            &b.rarity_w_tier
        };
        let tw = by_tier.as_ref().and_then(|l| l.get(t).cloned());
        let w = if let Some(w) = tw.filter(|_| t > 0) {
            Some(w)
        } else if kind == "mob" {
            (if raid {
                b.mob_rarity_w_raid.clone()
            } else {
                b.mob_rarity_w.clone()
            })
            .or_else(|| {
                if raid {
                    b.rarity_w_raid.clone()
                } else {
                    b.rarity_w.clone()
                }
            })
        } else if raid {
            b.rarity_w_raid.clone()
        } else {
            b.rarity_w.clone()
        }
        .unwrap_or_default();
        // 区内危险度越高，好东西越多
        let k = Fx::ONE + nn(b.step_rar_k, Fx::ZERO) * self.heat_of(&self.s.region);
        let w: Vec<Fx> = w
            .iter()
            .enumerate()
            .map(|(i, x)| *x * pow(k, Fx::from(i)))
            .collect();
        let mut r = self.rand() * w.iter().fold(Fx::ZERO, |a, x| a + x);
        for (i, x) in w.iter().enumerate() {
            r -= x;
            if r <= Fx::ZERO {
                return Fx::from(i);
            }
        }
        Fx::ZERO
    }
    /// 掉落等级：本区等级上下浮动（`ilvl_spread`），最低 1。
    fn roll_ilvl(&mut self, rid: &str, raid: bool) -> Fx {
        let base = self.ilvl_at(Some(rid), raid);
        let sp = self.b().ilvl_spread.clone().unwrap_or_default();
        if sp.len() < 2 || sp[1] < sp[0] {
            return base;
        }
        let span = (sp[1] - sp[0]).to_usize() + 1;
        max(Fx::ONE, base + sp[0] + Fx::from(self.below(span)))
    }
    pub(crate) fn roll_item(&mut self, id: &str, raid: bool, myth: bool, rid: &str) -> Item {
        let uniq = self
            .db
            .item(id)
            .unique
            .as_ref()
            .is_some_and(|s| !s.is_empty());
        let rar = if uniq {
            self.rar_unique()
        } else {
            let lo = or(self.db.item(id).rar_min, Fx::ZERO);
            max(lo, self.roll_rar(raid, myth, "item"))
        };
        let lines = self.roll_lines(id, rar, false);
        let mut it = self.new_item(id, rar, lines);
        it.ilvl = Some(self.roll_ilvl(rid, raid));
        it
    }
    /// 升档以后按新稀有度补齐词条句。
    pub(crate) fn top_up_lines(&mut self, g: Gear) {
        let (id, rar, mob) = match g {
            Gear::Item(u) => {
                let it = self.item_ref(u).unwrap();
                (it.id, it.rar, false)
            }
            Gear::Mob(u) => {
                let m = self.mob_ref(u).unwrap();
                (m.id, m.rar, true)
            }
        };
        let more = match g {
            Gear::Mob(u) if self.mob_ref(u).unwrap().visitor_id.is_some() => {
                self.individual_lines(self.mob_ref(u).unwrap().visitor_id.unwrap(), rar)
            }
            _ => self.roll_lines(id, rar, mob),
        };
        let lines = self.gear_lines_mut(g);
        if more.len() > lines.len() {
            let extra: Vec<Line> = more[lines.len()..].to_vec();
            lines.extend(extra);
        }
    }
    fn roll_mob(&mut self, id: &str, raid: bool, myth: bool, rid: &str) -> Uid {
        let lo = or(self.db.mob(id).rar_min, Fx::ZERO);
        let rar = max(lo, self.roll_rar(raid, myth, "mob"));
        let lines = self.roll_lines(id, rar, true);
        let mut m = self.new_mob(id, rar, lines);
        m.ilvl = self.roll_ilvl(rid, raid);
        let uid = m.uid;
        self.s.mobs.push(m);
        let hp = self.mob_max(self.s.mobs.last().unwrap()).hp;
        self.s.mobs.last_mut().unwrap().hp = hp;
        uid
    }
    pub fn alch_mult(&self) -> Fx {
        self.rune_k(id!("greed_alch"))
    }
    pub fn scrap_value(&self, it: &Item) -> Fx {
        let b = self.b();
        round(
            at(&b.dust_rarity, it.rar)
                * (Fx::ONE + min(it.enh, b.item_enh_magic_max))
                * (Fx::ONE + self.region_idx(&self.s.region))
                * self.alch_mult(),
        )
    }
    pub fn scrap_magic(&self, it: &Item) -> Fx {
        let base = or(Some(at(&self.b().alch_magic_base, it.rar)), fx(10.0));
        round(base * (Fx::ONE + self.region_idx(&self.s.region) * fx(0.6)) * self.alch_mult())
    }
    pub fn scrap_mob_value(&self, m: &Mob) -> Fx {
        round(fx(2.0) * m.lv * (m.rar + Fx::ONE) * self.alch_mult())
    }
    pub fn scrap_mob_magic(&self, m: &Mob) -> Fx {
        round(fx(12.0) * m.lv * (m.rar + Fx::ONE) * self.alch_mult())
    }
    pub fn scrap_mob(&mut self, uid: Uid) -> Option<(Fx, Fx)> {
        let i = self.s.mobs.iter().position(|m| m.uid == uid)?;
        if self.s.mobs[i].lock == Some(true) || self.place_of("mob", uid).is_some() {
            return None;
        }
        let m = &self.s.mobs[i];
        let (d, mg) = (self.scrap_mob_value(m), self.scrap_mob_magic(m));
        self.free_glyphs(Gear::Mob(uid));
        self.s.mobs.retain(|m| m.uid != uid);
        self.s.dust += d;
        self.s.magic += mg;
        self.s.total_magic += mg;
        Some((d, mg))
    }
    pub fn auto_scrap_cap(&self) -> Fx {
        self.rune_lv(id!("auto_scrap")) - Fx::ONE
    }
    pub fn auto_scrap_max(&self) -> Fx {
        let cap = self.auto_scrap_cap();
        if !self.s.auto_scrap_on || cap < Fx::ZERO {
            return -Fx::ONE;
        }
        min(cap, self.s.auto_scrap_rar.unwrap_or(cap))
    }
    fn push_feed(&mut self, entry: Value) {
        let mut o = serde_json::Map::new();
        o.insert("t".into(), json!(self.s.time));
        if let Value::Object(m) = entry {
            o.extend(m);
        }
        self.s.auto_feed.insert(0, Value::Object(o));
        self.s.auto_feed.truncate(10);
    }
    /// 自动分解只分“没有自己词条的”和“已有同款更好的”（设计者 12-14：比身上弱的词条可能不一样，不要分）。
    /// 道具：普通（没有固有句子）随便分；稀有起要有同种、稀有度和等级都不低、随机句子包含它的。
    pub fn item_covered(&self, it: &Item) -> bool {
        let lines = |x: &Item| -> Vec<(Id, Id, Id)> {
            x.lines
                .iter()
                .map(|l| (l.do_.def, l.aim.def, l.when.def))
                .collect()
        };
        if it.rar <= Fx::ZERO {
            return true;
        }
        let mine = lines(it);
        self.s.items.iter().any(|x| {
            x.uid != it.uid
                && x.id == it.id
                && x.rar >= it.rar
                && x.ilvl.unwrap_or(Fx::ONE) >= it.ilvl.unwrap_or(Fx::ONE)
                && mine.iter().all(|k| lines(x).contains(k))
        })
    }
    /// 部下：普通随便分；稀有起（固有按稀有度开）要有同种、稀有度和等级都不低的。
    pub fn mob_covered(&self, uid: Uid) -> bool {
        let Some(m) = self.mob_ref(uid) else {
            return true;
        };
        m.rar <= Fx::ZERO
            || self
                .s
                .mobs
                .iter()
                .any(|x| x.uid != uid && x.id == m.id && x.rar >= m.rar && x.ilvl >= m.ilvl)
    }
    /// 掉落表里的这一项（部下、道具）各区都没掉过。
    pub fn never_found(&self, e: &(Id, Option<Id>, Fx)) -> bool {
        if &*e.0 != "item" && &*e.0 != "mob" {
            return false;
        }
        let key = format!("{}:{}", e.0, e.1.as_deref().unwrap_or(""));
        !self
            .s
            .finds
            .as_ref()
            .is_some_and(|f| f.values().any(|m| m.contains_key(&key)))
    }
    pub fn open_single_pack(&mut self, pk: &Pack, is_auto: bool) -> Value {
        let db = self.db.clone();
        let b = &db.c.balance;
        let r = db.region(&pk.region);
        let mut pool = self.pool_in(&pk.region, pk.camp);
        if let Some(prefs) = pk.source.and_then(|k| b.source_pool.get(k.as_str())) {
            for (kind, id, w) in &mut pool {
                if (*kind == "item" || *kind == "mob")
                    && id.is_some_and(|id| prefs[0].iter().any(|x| id == *x))
                {
                    *w *= b.source_weight;
                }
            }
        }
        let raid = pk.raid == Some(true);
        let mut got: Vec<Value> = vec![];
        let tier = or(Some(pk.tier), Fx::ZERO);
        // 神话只在金箱（最高档宝箱）和勇者小队里掉；噩梦哪都能掉
        let myth = raid || tier >= fx(3.0) || self.tier() >= nn(b.tier_myth, Fx::MAX);
        self.st(&format!("pack:tier{tier}"), Fx::ONE);
        if is_auto {
            self.st("pack:auto", Fx::ONE);
        }
        let picks = at(&b.pack_tier_picks, tier);
        let hunt = pk.hunt.clone().unwrap_or_default();
        let target = if !raid && !hunt.is_empty() {
            pool.iter()
                .find(|e| format!("{}:{}", e.0, e.1.as_deref().unwrap_or("undefined")) == hunt)
                .cloned()
        } else {
            None
        };
        self.s
            .finds
            .get_or_insert_with(Default::default)
            .entry(pk.region.to_string())
            .or_default();
        let mut found = false;
        let misses = self
            .s
            .hunt_misses
            .as_ref()
            .and_then(|m| m.get(&*pk.region))
            .and_then(|m| m.get(&hunt))
            .copied()
            .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO));
        let scrap_max = self.auto_scrap_max();
        let (mut sn, mut sd, mut sm) = (Fx::ZERO, Fx::ZERO, Fx::ZERO);
        let glyph_here = |g: &mut Game, got: &mut Vec<Value>| {
            if let Some(u) = g.roll_glyph(&pk.region, raid, pk.source) {
                let gl = &g.s.glyphs[g.find_glyph(u).unwrap()];
                got.push(json!({ "kind": "glyph", "uid": u, "id": gl.id, "t": gl.t }));
            }
        };
        // 一箱一次，符文不占装备位，自动开箱也走这里。
        if self.feat_open("glyph") {
            self.s.glyph_misses += Fx::ONE;
            if self.s.glyph_misses >= b.glyph_pity || self.rand() < nn(b.glyph_p, fx(0.04)) {
                glyph_here(self, &mut got);
                if !got.is_empty() {
                    self.s.glyph_misses = Fx::ZERO;
                }
            }
        }
        let mut i = Fx::ZERO;
        while i < picks {
            let last = i == picks - Fx::ONE;
            // 没拿到过的种类（各区都没掉过）先出：权重乘 drop_new_w（复试：25 分钟只见四种）
            let new_w = nn(b.drop_new_w, Fx::ONE);
            let ws: Vec<Fx> = pool
                .iter()
                .map(|e| {
                    if self.never_found(e) {
                        e.2 * new_w
                    } else {
                        e.2
                    }
                })
                .collect();
            let mut e = pool[self.wpick(&ws)].clone();
            if let Some(t) = &target {
                if !found && last && (misses >= fx(2.0) || self.rand() < fx(0.35)) {
                    e = t.clone();
                }
            }
            if raid && i == Fx::ZERO {
                e = (
                    "boss".into(),
                    Some(r.raid_boss[self.below(r.raid_boss.len())].clone()),
                    Fx::ONE,
                );
            }
            if raid
                && i == Fx::ONE
                && r.unique.as_ref().is_some_and(|s| !s.is_empty())
                && self.rand() < b.unique_chance
            {
                e = ("item".into(), r.unique.clone(), Fx::ONE);
            }
            let (kind, id) = (e.0.clone(), e.1.clone().unwrap_or_default());
            self.st(&format!("pick:{kind}"), Fx::ONE);
            // 头一回掉的不自动分解
            let hit = (target.is_some() && format!("{kind}:{id}") == hunt) || self.never_found(&e);
            match kind.as_str() {
                "item" => {
                    let mut it = self.roll_item(&id, raid || tier >= fx(2.0), myth, &pk.region);
                    self.st(&format!("drop:item:{}", it.rar), Fx::ONE);
                    let uniq = db.item(&id).unique.as_ref().is_some_and(|s| !s.is_empty());
                    if scrap_max >= Fx::ZERO
                        && it.rar <= scrap_max
                        && !uniq
                        && !hit
                        && self.item_covered(&it)
                    {
                        let (d, mg) = (self.scrap_value(&it), self.scrap_magic(&it));
                        self.s.dust += d;
                        self.s.magic += mg;
                        self.s.total_magic += mg;
                        sn += Fx::ONE;
                        sd += d;
                        sm += mg;
                        self.st("autoscrap", Fx::ONE);
                        got.push(json!({ "kind": "scrapped", "id": id, "rar": it.rar, "dust": d, "magic": mg }));
                    } else {
                        it.is_new =
                            Some(!self.s.items.iter().any(|x| x.id == id && x.rar >= it.rar));
                        got.push(json!({ "kind": kind, "uid": it.uid, "id": id, "rar": it.rar }));
                        self.s.items.push(it);
                    }
                }
                "mob" if b.mob_roster && self.s.mobs.iter().any(|x| x.id == id) => {
                    todo!("部队（mob_roster）现在的数据没开")
                }
                "mob" => {
                    let u = self.roll_mob(&id, raid || tier >= fx(2.0), myth, &pk.region);
                    let rar = self.mob_ref(u).unwrap().rar;
                    self.st(&format!("drop:mob:{rar}"), Fx::ONE);
                    if scrap_max >= Fx::ZERO && rar <= scrap_max && !hit && self.mob_covered(u) {
                        let (d, mg) = self.scrap_mob(u).unwrap_or((Fx::ZERO, Fx::ZERO));
                        sn += Fx::ONE;
                        sd += d;
                        sm += mg;
                        got.push(json!({ "kind": "scrapped", "mob": true, "id": id, "rar": rar, "dust": d, "magic": mg }));
                    } else {
                        let is_new = !self
                            .s
                            .mobs
                            .iter()
                            .any(|x| x.uid != u && x.id == id && x.rar >= rar);
                        self.mob_mut(u).unwrap().is_new = Some(is_new);
                        let dup = self
                            .s
                            .mobs
                            .iter()
                            .filter(|x| x.id == id && x.rar == rar)
                            .count();
                        got.push(
                            json!({ "kind": kind, "uid": u, "id": id, "rar": rar, "dup": dup }),
                        );
                    }
                }
                "boss" if b.boss_roster && self.s.bosses.iter().any(|x| x.id == id) => {
                    let bu = self.s.bosses.iter().find(|x| x.id == id).unwrap().uid;
                    let n = nn(b.boss_feed_souls, Fx::NAN);
                    self.s.souls = Some(or(self.s.souls, Fx::ZERO) + n);
                    got.push(json!({ "kind": "soul", "uid": bu, "id": id, "n": n }));
                }
                "boss" => {
                    let dup = self.s.bosses.iter().any(|x| x.id == id);
                    let mut bo = self.new_boss(&id);
                    bo.hp = self.boss_max(&bo).hp;
                    bo.is_new = Some(true);
                    got.push(json!({ "kind": kind, "uid": bo.uid, "id": id, "dup": dup }));
                    self.s.bosses.push(bo);
                }
                "soul" => {
                    if !self.s.bosses.is_empty() {
                        let bi = self.below(self.s.bosses.len());
                        let (bu, bid) = (self.s.bosses[bi].uid, self.s.bosses[bi].id.clone());
                        self.s.souls = Some(or(self.s.souls, Fx::ZERO) + Fx::ONE);
                        got.push(json!({ "kind": kind, "uid": bu, "id": bid, "n": 1 }));
                    } else {
                        self.s.dust += fx(5.0);
                        got.push(json!({ "kind": "dust", "n": 5 }));
                    }
                }
                "skill" => {
                    if !self.s.skills.contains(&id) {
                        self.s.skills.push(id.clone());
                        got.push(json!({ "kind": kind, "id": id }));
                    } else {
                        self.s.dust += fx(4.0);
                        got.push(json!({ "kind": "dust", "n": 4 }));
                    }
                }
                _ => {}
            }
            if kind == "mob" || kind == "item" {
                let key = format!("{kind}:{id}");
                let finds = self.s.finds.as_mut().unwrap().get_mut(&*pk.region).unwrap();
                let n = finds
                    .get(&key)
                    .copied()
                    .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO))
                    + Fx::ONE;
                finds.insert(key.clone(), n);
                if target.is_some() && key == hunt {
                    found = true;
                    if let Some(g) = got.last_mut() {
                        g["hunt"] = json!({ "region": pk.region, "count": n });
                    }
                }
            }
            i += Fx::ONE;
        }
        if target.is_some() {
            let tr = self
                .s
                .hunt_misses
                .get_or_insert_with(Default::default)
                .entry(pk.region.to_string())
                .or_default();
            tr.insert(
                hunt.clone(),
                if found { Fx::ZERO } else { misses + Fx::ONE },
            );
        }
        let dust = at(&b.pack_tier_dust, tier) * (Fx::ONE + self.region_idx(&pk.region));
        if dust != Fx::ZERO && !dust.is_nan() {
            self.s.dust += dust;
            got.push(json!({ "kind": "dust", "n": dust }));
        }
        let scrapped = json!({ "n": sn, "dust": sd, "magic": sm });
        if is_auto {
            let highlights: Vec<Value> = got
                .iter()
                .filter(|g| {
                    g.get("hunt").is_some()
                        || g["kind"] == "boss"
                        || g["kind"] == "skill"
                        || (g["kind"] == "item" && g["rar"].as_f64().unwrap_or(0.0) >= 2.0)
                })
                .cloned()
                .collect();
            let kept = got
                .iter()
                .filter(|g| g["kind"] == "item" || g["kind"] == "mob")
                .count();
            self.push_feed(json!({ "region": pk.region, "tier": tier, "highlights": highlights, "scrapped": scrapped, "kept": kept }));
        }
        json!({ "ok": true, "got": got, "source":pk.source, "raid": raid, "region": pk.region, "tier": tier, "scrapped": scrapped })
    }
    /// 开最前面的一箱；没有箱子时 None。结果和 JS 的 openPack 同形。
    pub fn open_pack(&mut self) -> Option<Value> {
        if self.s.packs.is_empty() {
            return None;
        }
        let pk = self.s.packs.remove(0);
        let res = self.open_single_pack(&pk, false);
        self.push_fx(json!({ "type": "pack_open", "region": pk.region, "got": res["got"], "tier": res["tier"] }));
        Some(res)
    }

    // ---------- 上阵 ----------
    /// 放上去：`{ ok, swapped }`（swapped 是原来那格的 uid），格子不对是 `{ ok: false, err: "slot_full" }`。
    pub fn install(&mut self, kind: &str, uid: Uid, fi: usize, si: Option<usize>) -> Value {
        self.install_card(kind, uid, fi, si, true)
    }

    pub(crate) fn install_card(
        &mut self,
        kind: &str,
        uid: Uid,
        fi: usize,
        si: Option<usize>,
        inherit: bool,
    ) -> Value {
        let have = match kind {
            "item" => self.item_ref(uid).is_some(),
            "mob" => self.mob_ref(uid).is_some(),
            "boss" => self.boss_ref(uid).is_some(),
            _ => false,
        };
        if fi >= self.s.floors.len() || !have {
            return json!({ "ok": false });
        }
        if kind == "boss" {
            let from = self.place_of("boss", uid);
            let occ = self.s.floors[fi].boss;
            if let Some(p) = from {
                self.s.floors[p.fi].boss = occ;
            }
            self.s.floors[fi].boss = Some(uid);
            self.push_fx(json!({ "type": "install", "kind": kind, "fi": fi, "si": 0, "uid": uid }));
            return json!({ "ok": true, "swapped": occ });
        }
        fn row<'a>(g: &'a mut Game, kind: &str, f: usize) -> &'a mut Vec<Option<Uid>> {
            if kind == "item" {
                &mut g.s.floors[f].items
            } else {
                &mut g.s.floors[f].mobs
            }
        }
        let si = match si {
            Some(s) => s,
            None => match row(self, kind, fi).iter().position(|x| x.is_none()) {
                Some(s) => s,
                None => return json!({ "ok": false, "err": "slot_full" }),
            },
        };
        if si >= row(self, kind, fi).len() {
            return json!({ "ok": false, "err": "slot_full" });
        }
        let from = self.place_of(kind, uid);
        let occ = row(self, kind, fi)[si];
        if let Some(p) = from {
            row(self, kind, p.fi)[p.si] = occ;
        }
        row(self, kind, fi)[si] = Some(uid);
        self.push_fx(json!({ "type": "install", "kind": kind, "fi": fi, "si": si, "uid": uid }));
        // 从仓库装备、换下一件：旧装备上的符文随装备转移（设计者 12-13 #50）
        let (mut moved, mut back) = (0, 0);
        if let (true, None, Some(o)) = (inherit, from, occ) {
            let mk = |u| {
                if kind == "item" {
                    Gear::Item(u)
                } else {
                    Gear::Mob(u)
                }
            };
            (moved, back) = self.move_glyphs(mk(o), mk(uid));
        }
        json!({ "ok": true, "swapped": occ, "moved": moved, "back": back })
    }
    /// 把 from 上的符文搬到 to 的同一位置；位置没开或越界的退回符文栏。返回（转移数，退回数）。
    pub(crate) fn move_glyphs(&mut self, from: Gear, to: Gear) -> (usize, usize) {
        let n = self.gear_lines(from).len() * 3;
        let open = self.open_slots(to);
        let (mut moved, mut back) = (0, 0);
        for k in 0..n {
            let Some(gl) = self.take_rune(from, k) else {
                continue;
            };
            if open.contains(&k) && self.gear_lines(to)[k / 3].pos(k % 3).rune.is_none() {
                self.gear_lines_mut(to)[k / 3].pos_mut(k % 3).rune = Some(gl);
                moved += 1;
            } else {
                self.s.glyphs.push(gl);
                back += 1;
            }
        }
        if moved + back == 0 {
            return (0, 0);
        }
        let uid = match to {
            Gear::Item(u) | Gear::Mob(u) => u,
        };
        self.push_fx(json!({ "type": "glyph_move", "uid": uid, "moved": moved, "back": back }));
        (moved, back)
    }
    fn vacant_slots(&self, kind: &str) -> Vec<Place> {
        let mut out = vec![];
        for (fi, f) in self.s.floors.iter().enumerate() {
            let row: Vec<Option<Uid>> = match kind {
                "boss" => vec![f.boss],
                "item" => f.items.clone(),
                _ => f.mobs.clone(),
            };
            for (si, u) in row.iter().enumerate() {
                if u.is_none() {
                    out.push(Place { fi, si });
                }
            }
        }
        out
    }
    /// 统一强度：一键上阵、“比现役强”都用它。
    pub fn power(&self, kind: &str, uid: Uid) -> Fx {
        match kind {
            "item" => {
                let o = self.item_ref(uid).unwrap();
                let af = Fx::ONE + self.lines_power(&o.lines);
                let uniq = self
                    .db
                    .item(&o.id)
                    .unique
                    .as_ref()
                    .is_some_and(|s| !s.is_empty());
                self.item_sc(o) * af * if uniq { fx(1.5) } else { Fx::ONE }
            }
            "mob" => {
                let o = self.mob_ref(uid).unwrap();
                let af = Fx::ONE + self.lines_power(&o.lines);
                let m = self.mob_max(o);
                (m.hp * m.atk).sqrt() * af
            }
            _ => {
                let b = self.boss_max(self.boss_ref(uid).unwrap());
                (b.hp * b.atk).sqrt() * b.pow
            }
        }
    }
    /// 词条句粗算强度：每个有值的位置按阶加一点。
    fn lines_power(&self, lines: &[Line]) -> Fx {
        lines
            .iter()
            .flat_map(|l| (0..3).map(move |p| l.pos(p).eff(p)))
            .filter(|(id, _, _)| *id != "")
            .fold(Fx::ZERO, |n, (_, v, _)| n + fx(0.15) * self.tier_k(v))
    }
    fn pool_uids(&self, kind: &str) -> Vec<Uid> {
        match kind {
            "boss" => self.s.bosses.iter().map(|x| x.uid).collect(),
            "item" => self.s.items.iter().map(|x| x.uid).collect(),
            _ => self.s.mobs.iter().map(|x| x.uid).collect(),
        }
    }
    fn sort_by_power(&self, kind: &str, l: &mut [Uid]) {
        let p: Vec<(Uid, Fx)> = l.iter().map(|&u| (u, self.power(kind, u))).collect();
        let mut idx: Vec<usize> = (0..l.len()).collect();
        idx.sort_by(|&a, &b| jcmp(p[b].1 - p[a].1));
        let sorted: Vec<Uid> = idx.iter().map(|&i| p[i].0).collect();
        l.copy_from_slice(&sorted);
    }
    pub(crate) fn fill_plan(&self, kind: &'static str) -> Vec<Fill> {
        let slots = self.vacant_slots(kind);
        if slots.is_empty() {
            return vec![];
        }
        let mut pool: Vec<Uid> = self
            .pool_uids(kind)
            .into_iter()
            .filter(|&u| self.place_of(kind, u).is_none())
            .collect();
        self.sort_by_power(kind, &mut pool);
        pool.iter()
            .take(slots.len())
            .enumerate()
            .map(|(i, &uid)| Fill {
                kind,
                uid,
                fi: slots[i].fi,
                si: slots[i].si,
            })
            .collect()
    }
    pub(crate) fn upgrade_plan(&self, kind: &'static str, fill: &[Fill]) -> Vec<Fill> {
        let pool = self.pool_uids(kind);
        let used: Vec<Uid> = fill.iter().map(|r| r.uid).collect();
        let mut idle: Vec<Uid> = pool
            .iter()
            .copied()
            .filter(|&u| self.place_of(kind, u).is_none() && !used.contains(&u))
            .collect();
        self.sort_by_power(kind, &mut idle);
        let mut placed: Vec<(usize, usize, Fx)> = vec![];
        for (fi, f) in self.s.floors.iter().enumerate() {
            let row = if kind == "item" { &f.items } else { &f.mobs };
            for (si, u) in row.iter().enumerate() {
                if let Some(u) = u.filter(|u| pool.contains(u)) {
                    placed.push((fi, si, self.power(kind, u)));
                }
            }
        }
        for r in fill {
            if pool.contains(&r.uid) {
                placed.push((r.fi, r.si, self.power(kind, r.uid)));
            }
        }
        placed.sort_by(|a, b| jcmp(a.2 - b.2));
        let mut plan = vec![];
        for i in 0..idle.len().min(placed.len()) {
            if self.power(kind, idle[i]) <= placed[i].2 * fx(1.02) {
                break;
            }
            plan.push(Fill {
                kind,
                uid: idle[i],
                fi: placed[i].0,
                si: placed[i].1,
            });
        }
        plan
    }
    pub(crate) fn apply_fill(&mut self, plan: &[Fill]) -> usize {
        for r in plan {
            self.install(r.kind, r.uid, r.fi, Some(r.si));
        }
        plan.len()
    }
    /// 计划里动到的层（去重，照先后）。
    pub(crate) fn plan_floors(plans: &[&[Fill]]) -> Vec<usize> {
        let mut out: Vec<usize> = vec![];
        for p in plans {
            for r in p.iter() {
                if !out.contains(&r.fi) {
                    out.push(r.fi);
                }
            }
        }
        out
    }
    /// 机器人用的补位（界面上的一键上阵 12-13 去掉了）：先补空位，再把闲置里更强的换上去。结果和 JS 的 deployAll 同形（n 是动了几件）。
    pub fn deploy_all(&mut self) -> Value {
        let fill: Vec<Fill> = ["item", "mob", "boss"]
            .iter()
            .flat_map(|k| self.fill_plan(k))
            .collect();
        let a = self.apply_fill(&fill);
        let up: Vec<Fill> = ["item", "mob"]
            .iter()
            .flat_map(|k| self.upgrade_plan(k, &[]))
            .collect();
        let b = self.apply_fill(&up);
        json!({ "ok": a > 0 || b > 0, "n": a + b, "filled": a, "swapped": b, "floors": Self::plan_floors(&[&fill, &up]) })
    }

    // ---------- 合成 ----------
    pub fn cube_need(&self, kind: &str) -> Fx {
        if kind == "mob" {
            or(self.b().cube_merge_mob, fx(3.0))
        } else {
            or(self.b().cube_merge_n, fx(5.0))
        }
    }
    pub fn cube_mergeable(&self, rar: Fx, kind: &str) -> Vec<Uid> {
        if rar < Fx::ZERO || rar >= self.rar_merge_max() {
            return vec![];
        }
        if kind == "mob" {
            let mut l: Vec<&Mob> = self
                .s
                .mobs
                .iter()
                .filter(|x| {
                    x.rar == rar
                        && x.lock != Some(true)
                        && self.place_of("mob", x.uid).is_none()
                        && x.body.is_none_or(|b| b == 0)
                })
                .collect();
            l.sort_by(|a, b| {
                jcmp(jor(
                    or(Some(a.ilvl), Fx::ONE) - or(Some(b.ilvl), Fx::ONE),
                    || a.lv - b.lv,
                ))
            });
            return l.iter().map(|x| x.uid).collect();
        }
        let mut l: Vec<&Item> = self
            .s
            .items
            .iter()
            .filter(|x| {
                x.rar == rar
                    && !x.lock
                    && !self
                        .db
                        .item(&x.id)
                        .unique
                        .as_ref()
                        .is_some_and(|s| !s.is_empty())
                    && self.place_of("item", x.uid).is_none()
            })
            .collect();
        l.sort_by(|a, b| {
            jcmp(jor(or(a.ilvl, Fx::ONE) - or(b.ilvl, Fx::ONE), || {
                a.enh - b.enh
            }))
        });
        l.iter().map(|x| x.uid).collect()
    }
    pub fn cube_odds(&self, kind: &str) -> Vec<(String, Fx)> {
        let db = &self.db;
        let pool = self.pool_in(&self.s.region, self.camp_of(&self.s.region));
        let hunt = self
            .s
            .hunt_targets
            .as_ref()
            .and_then(|h| h.get(&*self.s.region).cloned())
            .unwrap_or_default();
        let mut by: crate::data::Map<Fx> = Default::default();
        for e in &pool {
            if e.0 != kind {
                continue;
            }
            let id = e.1.clone().unwrap_or_default();
            if kind == "item" && db.item(&id).unique.as_ref().is_some_and(|s| !s.is_empty()) {
                continue;
            }
            let w = e.2
                * if hunt == format!("{}:{}", e.0, id) {
                    fx(2.0)
                } else {
                    Fx::ONE
                };
            *by.entry(id.to_string()).or_insert(Fx::ZERO) += w;
        }
        let tot = or(Some(by.values().fold(Fx::ZERO, |a, w| a + w)), Fx::ONE);
        let mut odds: Vec<(String, Fx)> = by.into_iter().map(|(id, w)| (id, w / tot)).collect();
        odds.sort_by(|a, b| jcmp(b.1 - a.1));
        odds
    }
    /// 合成一次：`{ ok, kind, uid, id, rar }`；合不了 None。
    pub fn cube_merge(&mut self, rar: Fx, kind: &str) -> Option<Value> {
        self.cube_merge_with(rar, kind, &[])
    }
    /// 和 `cube_merge` 一样，只是先用 `pick` 里能当料的几件（玩家在台上自己换的），不够再按顺序补。
    pub fn cube_merge_with(&mut self, rar: Fx, kind: &str, pick: &[Uid]) -> Option<Value> {
        let need = self.cube_need(kind);
        let mut list = self.cube_mergeable(rar, kind);
        if !pick.is_empty() {
            let mut first: Vec<Uid> = Vec::new();
            for &u in pick {
                if list.contains(&u) && !first.contains(&u) {
                    first.push(u);
                }
            }
            list.retain(|u| !first.contains(u));
            first.extend(list);
            list = first;
        }
        if !self.feat_open("merge") || Fx::from(list.len()) < need {
            return None;
        }
        let odds = self.cube_odds(kind);
        if odds.is_empty() {
            return None;
        }
        let eat: Vec<Uid> = list.into_iter().take((need).to_usize()).collect();
        let ilvl = eat
            .iter()
            .map(|&u| {
                if kind == "mob" {
                    or(Some(self.mob_ref(u).unwrap().ilvl), Fx::ONE)
                } else {
                    or(self.item_ref(u).unwrap().ilvl, Fx::ONE)
                }
            })
            .fold(Fx::NEG_INFINITY, max);
        let ws: Vec<Fx> = odds.iter().map(|o| o.1).collect();
        let id = odds[self.wpick(&ws)].0.clone();
        for &u in &eat {
            self.free_glyphs(if kind == "mob" {
                Gear::Mob(u)
            } else {
                Gear::Item(u)
            });
        }
        let out;
        if kind == "mob" {
            let lv = eat
                .iter()
                .map(|&u| or(Some(self.mob_ref(u).unwrap().lv), Fx::ONE))
                .fold(Fx::NEG_INFINITY, max);
            self.s.mobs.retain(|x| !eat.contains(&x.uid));
            let lines = self.roll_lines(id.as_str(), rar + Fx::ONE, true);
            let mut m = self.new_mob(&id, rar + Fx::ONE, lines);
            m.ilvl = ilvl;
            m.lv = lv;
            out = m.uid;
            self.s.mobs.push(m);
            let hp = self.mob_max(self.s.mobs.last().unwrap()).hp;
            let m = self.s.mobs.last_mut().unwrap();
            m.hp = hp;
            m.is_new = Some(true);
        } else {
            self.s.items.retain(|x| !eat.contains(&x.uid));
            let lines = self.roll_lines(id.as_str(), rar + Fx::ONE, false);
            let mut it = self.new_item(&id, rar + Fx::ONE, lines);
            it.ilvl = Some(ilvl);
            it.is_new = Some(true);
            out = it.uid;
            self.s.items.push(it);
        }
        self.st(&format!("cube:{kind}:{}", rar + Fx::ONE), Fx::ONE);
        self.push_fx(json!({ "type": "levelup", "kind": kind, "uid": out }));
        Some(json!({ "ok": true, "kind": kind, "uid": out, "id": id, "rar": rar + Fx::ONE }))
    }
    /// 一键：能合的都合。返回每次合成的结果。
    pub fn merge_all(&mut self) -> Vec<Value> {
        let mut made = vec![];
        for _ in 0..200 {
            let mut did = false;
            for kind in ["item", "mob"] {
                for r in 0..self.rar_merge_max().to_usize() {
                    let r = Fx::from(r);
                    if Fx::from(self.cube_mergeable(r, kind).len()) >= self.cube_need(kind) {
                        if let Some(m) = self.cube_merge(r, kind) {
                            made.push(m);
                            did = true;
                        }
                    }
                }
            }
            if !did {
                break;
            }
        }
        made
    }

    // ---------- 首领 ----------
    pub fn feed_value(&self, lv: Fx) -> Fx {
        nn(self.b().boss_feed_souls, Fx::NAN) + lv - Fx::ONE
    }
    pub fn feed_boss(&mut self, uid: Uid) -> bool {
        let Some(b) = self.boss_ref(uid) else {
            return false;
        };
        let bid = b.id.clone();
        let mut food: Vec<(Uid, Fx)> = self
            .s
            .bosses
            .iter()
            .filter(|x| x.id == bid && x.uid != uid && self.place_of("boss", x.uid).is_none())
            .map(|x| (x.uid, x.lv))
            .collect();
        food.sort_by(|a, b| jcmp(a.1 - b.1));
        let Some(&(fu, flv)) = food.first() else {
            return false;
        };
        self.s.bosses.retain(|x| x.uid != fu);
        let v = self.feed_value(flv);
        self.boss_mut(uid).unwrap().souls += v;
        self.push_fx(json!({ "type": "levelup", "kind": "boss", "uid": uid, "souls": v }));
        true
    }
    pub fn level_boss(&mut self, uid: Uid) -> bool {
        if self.b().aw_souls.is_some() {
            return false;
        }
        let mx = self.boss_lv_max();
        let Some(b) = self.boss_ref(uid) else {
            return false;
        };
        let need = if b.lv >= mx { Fx::MAX } else { b.lv };
        if b.souls < need {
            return false;
        }
        let b = self.boss_mut(uid).unwrap();
        b.souls -= need;
        b.lv += Fx::ONE;
        if b.revive <= Fx::ZERO {
            let hp = self.boss_max(self.boss_ref(uid).unwrap()).hp;
            self.boss_mut(uid).unwrap().hp = hp;
        }
        self.push_fx(json!({ "type": "levelup", "kind": "boss", "uid": uid }));
        true
    }

    // ---------- 城主技能槽 ----------
    pub fn set_skill(&mut self, i: usize, id: Option<&str>) -> bool {
        if i >= self.s.slots.len() || id.is_some_and(|x| !self.s.skills.iter().any(|s| s == x)) {
            return false;
        }
        let cd_of = |g: &Game, s: &str| g.db.c.skills[*g.db.skills.at(s).unwrap()].cd;
        if let Some(id) = id {
            if let Some(j) = self.s.slots.iter().position(|s| s.is_some_and(|s| s == id)) {
                self.s.slots[j] = self.s.slots[i];
                self.s.skill_cd[j] = match self.s.slots[j] {
                    Some(s) => cd_of(self, &s) * fx(0.5),
                    None => Fx::ZERO,
                };
            }
        }
        self.s.slots[i] = id.map(Id::of);
        self.s.skill_cd[i] = id.map_or(Fx::ZERO, |s| cd_of(self, s) * fx(0.5));
        true
    }

    // ---------- 城主天赋 ----------
    pub fn stat_of(&self, id: &str) -> String {
        self.db
            .rune(id)
            .and_then(|r| r.stat)
            .map_or_else(|| id.to_string(), String::from)
    }
    pub fn rune_req_ok(&self, id: &str) -> bool {
        let Some(r) = self.db.rune(id) else {
            return true;
        };
        r.req
            .as_ref()
            .is_none_or(|req| req.iter().all(|(&k, &need)| self.node_lv(k) >= need))
    }
    /// 地区门槛只在第一档算：打过一档以后，前面各区的节点在后面的档里照样开着。
    pub fn rune_open(&self, id: &str) -> bool {
        let top = max(self.tier(), or(self.s.tier_max, Fx::ZERO));
        self.db.rune(id).is_none_or(|r| {
            r.open
                .as_ref()
                .is_none_or(|o| o.is_empty() || self.s.open.contains(o) || top > Fx::ZERO)
                && r.open_tier.is_none_or(|t| top >= t)
        })
    }
    /// 按加成名点：取这种加成里第一个能点的节点。
    pub fn node_of(&self, id: &str) -> Option<String> {
        if self.db.runes.has(id) {
            return Some(id.into());
        }
        let ns = self.db.stat_nodes.at(id)?;
        let nodes: Vec<&crate::data::Rune> = ns.iter().map(|&i| &self.db.c.runes[i]).collect();
        nodes
            .iter()
            .find(|r| self.node_lv(r.id) < r.max && self.rune_req_ok(&r.id))
            .or_else(|| nodes.iter().find(|r| self.node_lv(r.id) < r.max))
            .map(|r| r.id.to_string())
    }
    pub fn rune_cost(&self, id: &str) -> Option<Fx> {
        let id = self.node_of(id)?;
        let r = self.db.rune(&id)?;
        let lv = self.node_lv(&id);
        if lv >= r.max {
            return None;
        }
        let c = match &r.costs {
            Some(cs) => cs.get((lv).to_usize()).copied()?,
            None => round(nn(r.base, Fx::NAN) * pow(nn(r.mult, Fx::NAN), lv)),
        };
        Some(round(c * nn(self.b().rune_cost_k, Fx::ONE)))
    }
    pub fn can_buy_rune(&self, id: &str) -> bool {
        let Some(id) = self.node_of(id) else {
            return false;
        };
        self.rune_cost(&id)
            .is_some_and(|c| self.rune_req_ok(&id) && self.rune_open(&id) && self.s.magic >= c)
    }
    pub fn buy_rune(&mut self, id: &str) -> bool {
        let Some(id) = self.node_of(id) else {
            return false;
        };
        if !self.can_buy_rune(&id) {
            return false;
        }
        let cost = self.rune_cost(&id).unwrap();
        let stat = self.stat_of(&id);
        let old_hp = self.hp_mult();
        self.s.magic -= cost;
        let lv = self.node_lv(&id) + Fx::ONE;
        self.s.runes.insert(Id::of(&id), lv);
        let b = self.db.c.balance.clone();
        match stat.as_str() {
            "slot_cap" => {
                for fl in self.s.floors.iter_mut() {
                    if Fx::from(fl.items.len()) < b.item_slot_cap {
                        fl.items.push(None);
                    }
                    if Fx::from(fl.mobs.len()) < b.mob_slot_cap {
                        fl.mobs.push(None);
                    }
                }
                self.push_fx(json!({ "type": "slot", "fi": 0, "kind": "both" }));
            }
            "dig_b2" | "dig_b3" => {
                let target = if stat == "dig_b2" { 2 } else { 3 };
                let ni = (min(
                    b.item_slot_cap,
                    b.first_item_slots + self.rune_lv(id!("slot_cap")),
                ))
                .to_usize();
                let nm = (min(
                    b.mob_slot_cap,
                    b.first_mob_slots + self.rune_lv(id!("slot_cap")),
                ))
                .to_usize();
                while self.s.floors.len() < target {
                    let d = Fx::from(self.s.floors.len()) + Fx::ONE;
                    self.s.floors.push(Self::new_floor(d, ni, nm));
                    self.s.digs = Fx::from(self.s.floors.len()) - Fx::ONE;
                    let fi = self.s.floors.len() - 1;
                    let lord = self.db.c.start.dig_bosses.get(fi - 1).cloned();
                    self.give_lord(fi, lord.as_deref());
                    self.push_fx(json!({ "type": "dig", "fi": fi }));
                }
            }
            "skill_slot" => {
                let n = b
                    .skill_slot_costs
                    .as_ref()
                    .map_or(Fx::ZERO, |c| Fx::from(c.len()));
                let target = (min(n, Fx::ONE + self.rune_lv(id!("skill_slot")))).to_usize();
                while self.s.slots.len() < target {
                    self.s.slots.push(None);
                    self.s.skill_cd.push(Fx::ONE);
                }
            }
            "legion_hp" => {
                let ratio = self.hp_mult() / old_hp;
                for i in 0..self.s.mobs.len() {
                    if self.s.mobs[i].revive <= Fx::ZERO {
                        let mx = self.mob_max(&self.s.mobs[i]).hp;
                        let m = &mut self.s.mobs[i];
                        m.hp = min(mx, round(m.hp * ratio));
                    }
                }
                for i in 0..self.s.bosses.len() {
                    if self.s.bosses[i].revive <= Fx::ZERO {
                        let mx = self.boss_max(&self.s.bosses[i]).hp;
                        let x = &mut self.s.bosses[i];
                        x.hp = min(mx, round(x.hp * ratio));
                    }
                }
            }
            _ => {}
        }
        self.push_fx(json!({ "type": "rune", "id": id, "stat": stat, "lv": lv }));
        true
    }

    // ---------- 换区、讨伐 ----------
    /// 换档（普通/困难/噩梦）：本档的地区进度存起来，换上那一档的；那一档没玩过就从第一区开始。
    pub fn set_tier(&mut self, t: Fx) -> bool {
        let cur = self.tier();
        if self.contract_active()
            || t == cur
            || t < Fx::ZERO
            || t > or(self.s.tier_max, Fx::ZERO)
            || self.s.raid.is_some()
        {
            return false;
        }
        let first = self.db.c.regions[0].id;
        self.cancel_entries();
        let s = &mut self.s;
        let save = crate::state::TierSave {
            region: s.region,
            open: std::mem::take(&mut s.open),
            cleared: std::mem::take(&mut s.cleared),
            raid_cd: std::mem::take(&mut s.raid_cd),
            heat: s.heat.take(),
            heat_max: s.heat_max.take(),
            stops_in: s.stops_in.take(),
            ladder: s.ladder.take(),
            camp: s.camp.take(),
        };
        let tiers = s.tiers.get_or_insert_with(Vec::new);
        let (ci, ti) = (cur.to_usize(), t.to_usize());
        while tiers.len() <= ci.max(ti) {
            tiers.push(None);
        }
        tiers[ci] = Some(save);
        let load = tiers[ti].take().unwrap_or_else(|| crate::state::TierSave {
            region: first,
            open: vec![first],
            ..Default::default()
        });
        s.region = load.region;
        s.open = load.open;
        s.cleared = load.cleared;
        s.raid_cd = load.raid_cd;
        s.heat = load.heat;
        s.heat_max = load.heat_max;
        s.stops_in = load.stops_in;
        s.ladder = load.ladder;
        s.camp = load.camp;
        s.tier = Some(t);
        s.heat_run = Some(Fx::ZERO);
        s.parties.clear();
        s.visitors.clear();
        s.spawn_t = fx(1.5);
        let t0 = s.time;
        if let Some(a) = s.auto_reg.as_mut() {
            a.t = t0;
        }
        self.push_fx(json!({ "type": "tier", "n": t }));
        true
    }
    pub fn set_region(&mut self, id: &str) -> bool {
        if self.contract_active()
            || !self.s.open.iter().any(|x| x == id)
            || self.s.raid.is_some()
            || id == self.s.region
        {
            return false;
        }
        if !self.s.visited.iter().any(|x| x == id) {
            self.s.visited.push(id.into());
        }
        self.cancel_entries();
        self.s.region = id.into();
        let t = self.s.time;
        if let Some(a) = self.s.auto_reg.as_mut() {
            a.t = t;
        }
        self.s.parties.clear();
        self.s.visitors.clear();
        self.s.spawn_t = fx(1.5);
        self.push_fx(json!({ "type": "region", "id": id }));
        true
    }
    pub fn raid_ready(&self) -> bool {
        let rid = &self.s.region;
        self.s.raid.is_none()
            && !self.contract_active()
            && self.s.preset_wait.is_none()
            && or(self.s.raid_cd.get(rid).copied(), Fx::ZERO) <= Fx::ZERO
            && self.heat_max_of(rid) >= self.b().raid_gate
            && self.stops_in(rid) >= or(self.db.region(rid).raid_stops, Fx::ZERO)
    }
    pub fn start_raid(&mut self) -> bool {
        if !self.raid_ready() {
            return false;
        }
        let pid = self.spawn_party(true);
        self.s.raid = Some(Raid {
            party: pid,
            region: self.s.region.clone(),
        });
        true
    }

    // ---------- 天赋解锁的自动化 ----------
    pub fn auto_run(&mut self) {
        if self.auto_on("auto_merge") {
            let n = self.merge_all().len();
            if n > 0 {
                self.push_fx(json!({"type":"auto","id":"auto_merge","n":n}));
            }
        }
        if !self.editing_sockets && self.auto_on("auto_socket") && self.s.preset_wait.is_none() {
            let n = self.socket_all();
            if n > 0 {
                self.push_fx(json!({ "type": "auto", "id": "auto_socket", "n": n }));
            }
        }
        if self.auto_on("auto_raid")
            && self.raid_ready()
            && !self.s.cleared.contains(&self.s.region)
        {
            self.start_raid();
            self.push_fx(json!({ "type": "auto", "id": "auto_raid", "n": 1 }));
        }
        if self.auto_on("auto_region") && self.s.raid.is_none() && !self.away {
            let t = self.s.time;
            let b = self.db.c.balance.clone();
            let a = self
                .s
                .auto_reg
                .get_or_insert_with(|| crate::state::AutoReg {
                    t,
                    retry: Default::default(),
                })
                .clone();
            let order: Vec<Id> = self
                .db
                .c
                .regions
                .iter()
                .map(|r| r.id)
                .filter(|id| self.s.open.contains(id))
                .collect();
            let i = order.iter().position(|x| *x == self.s.region);
            let rate = self.stop_rate();
            let mut to = None;
            if let Some(i) = i {
                if t - a.t > nn(b.auto_region_back_s, fx(180.0)) && rate < fx(50.0) && i > 0 {
                    let r = self.s.region;
                    self.s
                        .auto_reg
                        .as_mut()
                        .unwrap()
                        .retry
                        .insert(r, t + nn(b.auto_region_retry_s, fx(300.0)));
                    to = Some(order[i - 1].clone());
                } else if t - a.t > nn(b.auto_region_fwd_s, fx(60.0))
                    && rate >= fx(85.0)
                    && i + 1 < order.len()
                    && t >= a
                        .retry
                        .get(&order[i + 1])
                        .copied()
                        .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO))
                {
                    to = Some(order[i + 1].clone());
                }
            }
            if let Some(to) = to {
                if self.set_region(&to) {
                    self.s.auto_reg.as_mut().unwrap().t = t;
                    self.push_fx(
                        json!({ "type": "auto", "id": "auto_region", "n": 1, "region": to }),
                    );
                }
            }
        }
    }
    /// 把符文按档位从高到低插进上阵装备的空孔（逐层，先道具后部下）。
    pub fn socket_all(&mut self) -> usize {
        let mut n = 0;
        for fi in 0..self.s.floors.len() {
            let f = &self.s.floors[fi];
            let order: Vec<Option<Uid>> = f.items.iter().chain(f.mobs.iter()).copied().collect();
            for u in order.into_iter().flatten() {
                if self
                    .mob_ref(u)
                    .is_some_and(|m| m.visitor_id.is_some() && m.lock == Some(true))
                {
                    continue;
                }
                let Some(g) = self.find_gear(u) else { continue };
                let mut gls: Vec<(Uid, Fx)> = self.s.glyphs.iter().map(|x| (x.uid, x.t)).collect();
                gls.sort_by(|a, b| jcmp(b.1 - a.1));
                for (gu, _) in gls {
                    if self.used_sockets(g) >= self.sockets_of(g) {
                        break;
                    }
                    if self.socket_glyph(u, gu) {
                        n += 1;
                    }
                }
            }
        }
        n
    }
}
