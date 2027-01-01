//! 工坊、候选和培养的视图：选料、排序、预留都在这里算，界面只管显示（#341）。
//! 提交时各命令照旧重新校验，这里的结果只是建议。
use crate::{
    fx::{fx, Fx},
    grow::Gear,
    state::Glyph,
    state::Uid,
    util::round,
    view::num,
    Game,
};
use serde_json::{json, Value};
use std::collections::{BTreeSet, HashMap, HashSet};

/// 候选里没上阵的最多列几张。
const BAG: usize = 40;

/// 牌的键 `种类:编号`。
pub(crate) fn split(key: &str) -> Option<(&str, Uid)> {
    let (kind, id) = key.split_once(':')?;
    Some((kind, id.parse().ok()?))
}
fn keys_of(v: &Value) -> Vec<&str> {
    v.as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect()
}

impl Game {
    fn has_card(&self, kind: &str, uid: Uid) -> bool {
        match kind {
            "mob" => self.s.mobs.iter().any(|m| m.uid == uid),
            "item" => self.item_ref(uid).is_some(),
            "boss" => self.boss_ref(uid).is_some(),
            _ => false,
        }
    }
    /// 整塔预设里用着的牌，加上界面自己记的预设（`extra`）。
    fn kept<'a>(&self, extra: &'a Value) -> HashSet<std::borrow::Cow<'a, str>> {
        let mut keep: HashSet<_> = keys_of(extra).into_iter().map(Into::into).collect();
        for f in self.s.presets.iter().flatten().flat_map(|p| &p.floors) {
            keep.extend(
                f.mobs
                    .iter()
                    .flatten()
                    .map(|u| format!("mob:{u}").into())
                    .chain(f.items.iter().flatten().map(|u| format!("item:{u}").into()))
                    .chain(f.boss.map(|u| format!("boss:{u}").into())),
            );
        }
        keep
    }
    fn all_glyphs(&self) -> Vec<Uid> {
        let lines = self
            .s
            .mobs
            .iter()
            .flat_map(|m| &m.lines)
            .chain(self.s.items.iter().flat_map(|i| &i.lines));
        let set = lines.flat_map(|l| (0..3).filter_map(|p| l.pos(p).rune.as_ref().map(|g| g.uid)));
        self.s.glyphs.iter().map(|g| g.uid).chain(set).collect()
    }
    /// 一块符文和它镶在哪（哪件、第几孔），没镶是 None。
    pub(crate) fn glyph_at(&self, uid: Uid) -> Option<(&Glyph, Option<(Uid, usize)>)> {
        if let Some(i) = self.find_glyph(uid) {
            return Some((&self.s.glyphs[i], None));
        }
        let gear = self
            .s
            .mobs
            .iter()
            .map(|m| (m.uid, &m.lines))
            .chain(self.s.items.iter().map(|i| (i.uid, &i.lines)));
        for (host, lines) in gear {
            for (n, line) in lines.iter().enumerate() {
                for p in 0..3 {
                    if let Some(g) = line.pos(p).rune.as_ref().filter(|g| g.uid == uid) {
                        return Some((g, Some((host, n * 3 + p))));
                    }
                }
            }
        }
        None
    }
    /// 符文升阶：`{owner, picks: [{uid, key, points}], cost, need}`，能用的料按点数从多到少。
    /// 刚升完、等着挑目标的回 `{owner, offer, old}`（目标 id）；不能升的回空表。
    /// `keep` 是界面预设里用着的牌，不当料。
    pub fn recipe(&self, key: &str, keep: &Value) -> Value {
        let Some((target, owner)) = split(key)
            .filter(|k| k.0 == "glyph")
            .and_then(|k| self.glyph_at(k.1))
        else {
            return json!({});
        };
        if let Some(offer) = target.offer {
            let aim = |id: crate::id::Id| json!({ "id": id, "n": self.term(id.as_str(), Fx::ONE, 1)["n"] });
            return json!({ "owner": owner, "offer": aim(offer), "old": aim(target.aim) });
        }
        if target.t >= self.tier_max() {
            return json!({});
        }
        let keep = self.kept(keep);
        let mut picks: Vec<(Fx, Uid)> = self
            .s
            .glyphs
            .iter()
            .filter(|g| {
                let d = target.t - g.t;
                g.uid != target.uid
                    && (d == Fx::ZERO || d == Fx::ONE)
                    && !self.protected_glyph(g)
                    && !keep.contains(format!("glyph:{}", g.uid).as_str())
            })
            .map(|g| {
                let same = Fx::from((g.id == target.id) as u8);
                (fx(2.0) - (target.t - g.t) + same, g.uid)
            })
            .collect();
        picks.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap().then(a.1.cmp(&b.1)));
        json!({
            "owner": owner,
            "picks": picks.iter().map(|(n, u)| json!({
                "uid": u, "key": format!("glyph:{u}"), "points": num(*n)
            })).collect::<Vec<_>>(),
            "cost": num(self.b().glyph_dust.unwrap_or(fx(5.0)) * target.t * target.t),
            "need": num(self.b().glyph_points),
        })
    }
    /// 自动选料：从 `from`（界面现在列着的牌，按它的先后）里挑一批能分解或能合成的，回牌的键。
    /// 分解只拿标了垃圾的，装备和符文不混；合成取最低的、凑得满一份的那一档。
    pub fn work_fill(&self, op: &str, from: &Value, keep: &Value) -> Value {
        let keep = self.kept(keep);
        let free: Vec<(&str, &str, Uid)> = keys_of(from)
            .into_iter()
            .filter(|k| !keep.contains(*k))
            .filter_map(|k| split(k).map(|(kind, u)| (k, kind, u)))
            .collect();
        if op == "scrap" {
            // 符文没有垃圾标记，层主不分解
            let junk = |kind: &str, u: Uid| match kind {
                "mob" => self
                    .s
                    .mobs
                    .iter()
                    .any(|m| m.uid == u && m.junk == Some(true) && m.lock != Some(true)),
                "item" => self
                    .item_ref(u)
                    .is_some_and(|i| i.junk == Some(true) && !i.lock),
                _ => false,
            };
            return json!(free
                .iter()
                .filter(|(_, kind, u)| junk(kind, *u) && self.place_of(kind, *u).is_none())
                .map(|x| x.0)
                .collect::<Vec<_>>());
        }
        for kind in ["mob", "item"] {
            let need = self.cube_need(kind).to_usize();
            let mut rar = Fx::ZERO;
            while need > 0 && rar < self.rar_merge_max() {
                let ok: BTreeSet<Uid> = self.cube_mergeable(rar, kind).into_iter().collect();
                let hit: Vec<_> = free
                    .iter()
                    .filter(|x| x.1 == kind && ok.contains(&x.2))
                    .map(|x| x.0)
                    .take(need)
                    .collect();
                if hit.len() == need {
                    return json!(hit);
                }
                rar += Fx::ONE;
            }
        }
        json!([])
    }
    /// 一张牌能拿来比较、替换的同类牌：没上阵的按战力从高到低取前 40，和上阵的。
    /// 自己在阵上时先列没上阵的，否则先列阵上的。
    pub fn candidates(&self, key: &str) -> Value {
        let Some((kind, uid)) = split(key) else {
            return json!([]);
        };
        let mut all: Vec<Uid> = match kind {
            "mob" => self.s.mobs.iter().map(|x| x.uid).collect(),
            "item" => self.s.items.iter().map(|x| x.uid).collect(),
            "boss" => self.s.bosses.iter().map(|x| x.uid).collect(),
            "glyph" => self.all_glyphs(),
            _ => vec![],
        };
        if !all.contains(&uid) {
            return json!([]);
        }
        all.retain(|u| *u != uid);
        // 战力一样时按键的字面先后，和仓库投影的行序一致
        all.sort_by_cached_key(Uid::to_string);
        let (field, mut bag): (Vec<Uid>, Vec<Uid>) = all
            .into_iter()
            .partition(|u| self.place_of(kind, *u).is_some());
        if kind != "glyph" {
            let power: HashMap<Uid, Fx> = bag.iter().map(|u| (*u, self.power(kind, *u))).collect();
            bag.sort_by(|a, b| power[b].partial_cmp(&power[a]).unwrap());
        }
        bag.truncate(BAG);
        let list = if self.place_of(kind, uid).is_some() {
            [bag, field]
        } else {
            [field, bag]
        }
        .concat();
        json!(list
            .iter()
            .map(|u| format!("{kind}:{u}"))
            .collect::<Vec<_>>())
    }
    /// 一张牌现在能做的培养：`{awake?, raise?, refine}`，前两个是价钱（魂、魔石），没有就是不能。
    pub fn growth(&self, key: &str) -> Value {
        let mut out = json!({ "refine": false });
        let Some((kind, uid)) = split(key) else {
            return out;
        };
        let raise = |g: Gear| Some(self.ilvl_up_cost(g)).filter(|c| !c.is_nan() && *c != Fx::ZERO);
        let (name, cost) =
            match kind {
                "boss" => ("awake", self.aw_cost(uid)),
                "mob" if self.has_card(kind, uid) => ("raise", raise(Gear::Mob(uid))),
                "item" if self.has_card(kind, uid) => ("raise", raise(Gear::Item(uid))),
                _ => {
                    out["refine"] =
                        json!(self.glyph_at(uid).is_some_and(|(g, _)| kind == "glyph"
                            && (g.offer.is_some() || g.t < self.tier_max())));
                    return out;
                }
            };
        if let Some(c) = cost {
            out[name] = num(c);
        }
        out
    }
    /// 两张牌的比较：属性、词条配对和取整后的战力。行由界面从同一次投影里给。
    pub fn compare_cards(&self, pair: Value) -> Value {
        let power: Vec<Value> = (0..2)
            .map(|i| {
                let kind = pair[i]["kind"].as_str().unwrap_or("");
                let uid = pair[i]["uid"].as_u64().unwrap_or(0) as Uid;
                num(if self.has_card(kind, uid) {
                    round(self.power(kind, uid))
                } else {
                    Fx::ZERO
                })
            })
            .collect();
        let mut out = crate::collections::compare_projected(pair);
        out["power"] = json!(power);
        out
    }
    /// 各层现在的阵容，按部下、层主、道具的先后列键。界面存预设用。
    pub fn lineup(&self) -> Value {
        json!(self
            .s
            .floors
            .iter()
            .map(|f| {
                f.mobs
                    .iter()
                    .flatten()
                    .map(|u| format!("mob:{u}"))
                    .chain(f.boss.map(|u| format!("boss:{u}")))
                    .chain(f.items.iter().flatten().map(|u| format!("item:{u}")))
                    .collect::<Vec<_>>()
            })
            .collect::<Vec<_>>())
    }
}
