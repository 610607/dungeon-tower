//! 牌面上一行词条的读数，和部下、道具自带的那句（#341）：回写法、id 和数，不回文字。
use crate::{
    data::{Affix, RareDef},
    fx::{fx, Fx},
    grow::Gear,
    id::{Id, IdMapExt},
    util::{or, round},
    view::num,
    workshop::split,
    Game,
};
use serde_json::{json, Value};

impl Game {
    /// 一个位置上的读数。`pos` 0 效果、1 目标、2 时机，`v` 是品阶。
    ///
    /// `form` 是写法：`none` 空着或“每次发动时”，`aim` 目标，`rare` 稀有默认值，其余是
    /// `when_event`、`when_state`、`do_event`、`do_gold`、`do_hit`、`do_tag`。`n` 是倍率或层数，
    /// `x` 是 `n` 按倍率写。`amount` 只在能比大小时有。
    pub fn term(&self, id: &str, v: Fx, pos: usize) -> Value {
        if id.is_empty() || id == "pulse" {
            return json!({ "form": "none" });
        }
        if pos == 1 {
            let aim = self.db.c.aims.iter().find(|a| a.id == id);
            let form = if aim.is_some() { "aim" } else { "none" };
            let n = aim.and_then(|a| a.n).unwrap_or(Fx::ONE);
            return json!({ "form": form, "n": num(n) });
        }
        let grade = if v == Fx::ZERO { Fx::ONE } else { v };
        let scale = Fx::ONE + (grade - Fx::ONE) * or(self.b().tier_step, Fx::ZERO);
        let amount = |n: Option<Fx>, x: bool| {
            let n = or(n, Fx::ONE) * scale;
            num(if x {
                round(n * fx(10.0)) / fx(10.0)
            } else {
                round(n).max(Fx::ONE)
            })
        };
        if let Some(&i) = self.db.affix_ix.at(id) {
            let a: &Affix = &self.db.c.affixes[i];
            let event = a.fam == "event";
            let form = match (pos, event, &a.elem) {
                (2, true, _) => "when_event",
                (2, false, _) => "when_state",
                (_, true, _) => "do_event",
                (_, _, Some(e)) if *e == "gold" => "do_gold",
                (_, _, Some(_)) => "do_hit",
                _ => "do_tag",
            };
            let n = amount(a.n, a.elem.is_some());
            let mut out = json!({ "form": form, "elem": a.elem, "x": a.elem.is_some(), "n": n });
            if !event {
                out["amount"] = n;
            }
            return out;
        }
        let r: Option<&RareDef> = self.db.rare(id);
        let x = r.is_some_and(|r| r.elem.is_some());
        match r.and_then(|r| r.nth) {
            Some(nth) => json!({ "form": "rare", "x": false, "n": num(nth) }),
            None => {
                let n = amount(r.and_then(|r| r.n), x);
                let mut out = json!({ "form": "rare", "x": x, "n": n });
                if r.is_some() {
                    out["amount"] = n;
                }
                out
            }
        }
    }
    /// 一张牌的词条：部下、道具回 `pages`（每句三个位置，时机、目标、效果），
    /// 符文回 `effects`（同样的顺序），别的回 `{}`。
    pub fn card_terms(&self, key: &str) -> Value {
        let Some((kind, uid)) = split(key) else {
            return json!({});
        };
        let gear = match kind {
            "glyph" => {
                let Some((g, _)) = self.glyph_at(uid) else {
                    return json!({});
                };
                let of = |id: Id, pos| {
                    let mut t = self.term(id.as_str(), g.v, pos);
                    (t["id"], t["pos"]) = (json!(id), json!(pos));
                    t
                };
                return json!({ "effects": [of(g.when, 2), of(g.aim, 1), of(g.id, 0)] });
            }
            "mob" if self.mob_ref(uid).is_some() => Gear::Mob(uid),
            "item" if self.item_ref(uid).is_some() => Gear::Item(uid),
            _ => return json!({}),
        };
        let open = self.open_slots(gear);
        let pages: Vec<Value> = self
            .gear_lines(gear)
            .iter()
            .enumerate()
            .map(|(i, line)| {
                let page = [2, 1, 0].map(|pos| {
                    let slot = line.pos(pos);
                    let (id, v, _) = slot.eff(pos);
                    let at = 3 * i + pos;
                    let mut t = self.term(id.as_str(), v, pos);
                    (t["id"], t["pos"], t["v"]) = (json!(id), json!(at), json!(v));
                    t["open"] = json!(open.contains(&at));
                    t["rune"] = json!(slot.rune.as_ref().map(|r| r.uid));
                    t
                });
                json!(page)
            })
            .collect();
        json!({ "pages": pages })
    }
}
