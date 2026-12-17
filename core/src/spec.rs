//! 层主专精的无惩罚重配（#235）：草稿、撤销、取消、应用、换回。
//!
//! 每位层主存三份加点：在用的 `tal`、草稿 `tal_draft`、上一套 `tal_prev`。
//! 改草稿不影响战斗；应用时整套一次换上，不花钱、没有冷却；换回是在用的和上一套对调。
//! 应用和换回不重置冷却、免死、首次免耗，不发登场事件；生命上限变了保留生命比例。
//! 同一套反复应用，局面不变。

use crate::act::TalNode;
use crate::fx::Fx;
use crate::game::Game;
use crate::id::{Id, IdMap};
use crate::state::Uid;
use crate::util::or;
use crate::view::num;
use serde_json::{json, Value};

/// 撤销最多记几步。
const UNDO: usize = 32;

type Tal = IdMap<Fx>;

fn lv(t: &Tal, id: &str) -> Fx {
    t.iter()
        .find(|(k, _)| k.to_string() == id)
        .map_or(Fx::ZERO, |(_, v)| *v)
}
fn set(t: &mut Tal, id: &str, n: Fx) {
    let k: Id = id.into();
    if n > Fx::ZERO {
        t.insert(k, n);
    } else {
        t.shift_remove(&k);
    }
}
/// 两套加点是不是一样（不看顺序，0 级等于没有）。
pub(crate) fn same(a: &Tal, b: &Tal) -> bool {
    let f = |x: &Tal, y: &Tal| {
        x.iter()
            .filter(|(_, v)| **v > Fx::ZERO)
            .all(|(k, v)| y.get(k) == Some(v))
    };
    f(a, b) && f(b, a)
}

impl Game {
    /// 一共有几点可分。
    pub fn spec_total(&self, uid: Uid) -> Fx {
        let Some(b) = self.boss_ref(uid) else {
            return Fx::ZERO;
        };
        (b.lv - Fx::ONE) * or(self.b().boss_tal_per_lv, Fx::ONE)
            + or(self.s.boss_pt_bonus, Fx::ZERO)
    }
    /// 一套加点花了几点。
    pub fn spec_spent(&self, uid: Uid, t: &Tal) -> Fx {
        let tree = self.boss_tree(Some(uid));
        t.iter().fold(Fx::ZERO, |a, (k, n)| {
            let id = k.to_string();
            let c = tree.iter().find(|x| x.id == id).map_or(Fx::ONE, |x| x.cost);
            a + *n * c
        })
    }
    /// 草稿（没动过就是在用的那套）。
    pub fn spec_draft(&self, uid: Uid) -> Tal {
        let Some(b) = self.boss_ref(uid) else {
            return Tal::default();
        };
        b.tal_draft
            .clone()
            .or_else(|| b.tal.clone())
            .unwrap_or_default()
    }
    fn req_ok(n: &TalNode, t: &Tal) -> bool {
        n.req.iter().all(|(k, need)| lv(t, k) >= *need)
            && (n.any.is_empty() || n.any.iter().any(|k| lv(t, k) > Fx::ZERO))
    }
    /// 一套加点站不站得住：每个节点不超级数、前置都在、点数够。
    pub fn spec_valid(&self, uid: Uid, t: &Tal) -> bool {
        let tree = self.boss_tree(Some(uid));
        t.iter().filter(|(_, v)| **v > Fx::ZERO).all(|(k, v)| {
            let id = k.to_string();
            tree.iter()
                .find(|n| n.id == id)
                .is_some_and(|n| *v <= n.max && Self::req_ok(n, t))
        }) && self.spec_spent(uid, t) <= self.spec_total(uid)
    }
    /// 这个节点现在不能加的原因（能加是 None）。
    fn spec_why(&self, uid: Uid, t: &Tal, n: &TalNode) -> Option<&'static str> {
        if lv(t, &n.id) >= n.max {
            Some("max")
        } else if !Self::req_ok(n, t) {
            Some("req")
        } else if self.spec_total(uid) - self.spec_spent(uid, t) < n.cost {
            Some("points")
        } else {
            None
        }
    }
    /// 退一级以后的草稿，和跟着断开、一起退掉的节点（连同各退几级）。
    fn spec_after_sub(&self, uid: Uid, id: &str) -> Option<(Tal, Vec<(String, Fx)>)> {
        let mut t = self.spec_draft(uid);
        let have = lv(&t, id);
        if have <= Fx::ZERO {
            return None;
        }
        set(&mut t, id, have - Fx::ONE);
        let tree = self.boss_tree(Some(uid));
        let mut dropped = vec![];
        loop {
            let bad = tree
                .iter()
                .find(|n| lv(&t, &n.id) > Fx::ZERO && !Self::req_ok(n, &t))
                .map(|n| n.id.clone());
            let Some(x) = bad else { break };
            dropped.push((x.clone(), lv(&t, &x)));
            set(&mut t, &x, Fx::ZERO);
        }
        Some((t, dropped))
    }
    fn spec_put(&mut self, uid: Uid, t: Tal) {
        let was = self.spec_draft(uid);
        let Some(b) = self.boss_mut(uid) else { return };
        let u = b.tal_undo.get_or_insert_with(Default::default);
        u.push(was);
        if u.len() > UNDO {
            u.remove(0);
        }
        b.tal_draft = Some(t);
    }
    fn sub_report(&self, uid: Uid, id: &str, t: &Tal, dropped: &[(String, Fx)]) -> Value {
        let refund = self.spec_spent(uid, &self.spec_draft(uid)) - self.spec_spent(uid, t);
        json!({
            "ok": true, "id": id, "refund": num(refund),
            "dropped": dropped.iter().map(|(k, n)| json!({ "id": k, "lv": num(*n) })).collect::<Vec<_>>(),
        })
    }

    // ---------- 改草稿 ----------
    /// 草稿里加一级。
    pub fn spec_add(&mut self, uid: Uid, id: &str) -> Value {
        let t = self.spec_draft(uid);
        let Some(n) = self.boss_tree(Some(uid)).into_iter().find(|n| n.id == id) else {
            return json!({ "ok": false, "why": "node" });
        };
        if let Some(why) = self.spec_why(uid, &t, &n) {
            return json!({ "ok": false, "why": why });
        }
        let mut t = t;
        let now = lv(&t, id) + Fx::ONE;
        set(&mut t, id, now);
        self.spec_put(uid, t);
        json!({ "ok": true, "id": id, "lv": num(now) })
    }
    /// 退一级会怎样（只看不改）：退回几点，哪些节点跟着退。
    pub fn spec_sub_preview(&self, uid: Uid, id: &str) -> Value {
        match self.spec_after_sub(uid, id) {
            Some((t, d)) => self.sub_report(uid, id, &t, &d),
            None => json!({ "ok": false, "why": "none" }),
        }
    }
    /// 草稿里退一级；断开的节点一起退。
    pub fn spec_sub(&mut self, uid: Uid, id: &str) -> Value {
        let Some((t, d)) = self.spec_after_sub(uid, id) else {
            return json!({ "ok": false, "why": "none" });
        };
        let out = self.sub_report(uid, id, &t, &d);
        self.spec_put(uid, t);
        out
    }
    /// 草稿全退（只这一位层主）。
    pub fn spec_clear(&mut self, uid: Uid) -> bool {
        if self.boss_ref(uid).is_none() {
            return false;
        }
        self.spec_put(uid, Tal::default());
        true
    }
    /// 撤销：草稿退回上一步。
    pub fn spec_undo(&mut self, uid: Uid) -> bool {
        let Some(b) = self.boss_mut(uid) else {
            return false;
        };
        let Some(t) = b.tal_undo.as_mut().and_then(|u| u.pop()) else {
            return false;
        };
        b.tal_draft = Some(t);
        true
    }
    /// 取消：丢掉草稿，回到在用的那套。
    pub fn spec_cancel(&mut self, uid: Uid) -> bool {
        let Some(b) = self.boss_mut(uid) else {
            return false;
        };
        let had = b.tal_draft.is_some() || b.tal_undo.is_some();
        b.tal_draft = None;
        b.tal_undo = None;
        had
    }

    // ---------- 生效 ----------
    /// 换上一套加点：生命上限变了保留生命比例，别的战斗状态不动。
    pub(crate) fn spec_set(&mut self, uid: Uid, t: Tal) {
        let old = self.boss_max(self.boss_ref(uid).unwrap()).hp;
        self.boss_mut(uid).unwrap().tal = Some(t);
        let mx = self.boss_max(self.boss_ref(uid).unwrap()).hp;
        let b = self.boss_mut(uid).unwrap();
        if mx != old && old > Fx::ZERO && b.revive <= Fx::ZERO {
            b.hp = (b.hp * mx / old).min(mx);
        }
    }
    /// 应用草稿：整套一次生效，在用的变成上一套。草稿和在用的一样就什么都不变。
    pub fn spec_apply(&mut self, uid: Uid) -> bool {
        let Some(b) = self.boss_ref(uid) else {
            return false;
        };
        let cur = b.tal.clone().unwrap_or_default();
        let t = self.spec_draft(uid);
        if !self.spec_valid(uid, &t) {
            return false;
        }
        let b = self.boss_mut(uid).unwrap();
        b.tal_draft = None;
        b.tal_undo = None;
        if same(&cur, &t) {
            return true;
        }
        b.tal_prev = Some(cur);
        self.spec_set(uid, t);
        self.push_fx(json!({ "type": "spec", "uid": uid, "how": "apply" }));
        true
    }
    /// 换回上一套（再点一次换回来）。只换加点，不回滚战斗、掉落、时间。
    pub fn spec_swap(&mut self, uid: Uid) -> bool {
        let Some(prev) = self.boss_ref(uid).and_then(|b| b.tal_prev.clone()) else {
            return false;
        };
        if !self.spec_valid(uid, &prev) {
            return false;
        }
        let b = self.boss_mut(uid).unwrap();
        let cur = b.tal.clone().unwrap_or_default();
        b.tal_prev = Some(cur);
        b.tal_draft = None;
        b.tal_undo = None;
        self.spec_set(uid, prev);
        self.push_fx(json!({ "type": "spec", "uid": uid, "how": "swap" }));
        true
    }

    /// 要选一个的节点（留手）选哪个。马上生效，不花点，不进草稿。
    pub fn spec_pick(&mut self, uid: Uid, id: &str, pick: &str) -> bool {
        let Some(b) = self.boss_ref(uid) else {
            return false;
        };
        let ok = self.db.boss(b.id).spec.iter().any(|n| {
            n.id == id
                && n.picks
                    .as_ref()
                    .is_some_and(|p| p.iter().any(|x| x == pick))
        });
        if !ok {
            return false;
        }
        let b = self.boss_mut(uid).unwrap();
        b.pick
            .get_or_insert_with(Default::default)
            .insert(id.into(), pick.into());
        true
    }

    /// 给界面的草稿一览：点数、每个节点的级数、能不能加、为什么不能、退一级会带走谁。
    pub fn spec_view(&self, uid: Uid) -> Value {
        let Some(b) = self.boss_ref(uid) else {
            return Value::Null;
        };
        let cur = b.tal.clone().unwrap_or_default();
        let t = self.spec_draft(uid);
        let total = self.spec_total(uid);
        let spec = &self.db.boss(b.id).spec;
        let nodes: Vec<Value> = self
            .boss_tree(Some(uid))
            .iter()
            .map(|n| {
                let sub = self.spec_after_sub(uid, &n.id);
                json!({
                    "id": n.id, "max": num(n.max), "cost": num(n.cost),
                    "lv": num(lv(&t, &n.id)), "cur": num(lv(&cur, &n.id)),
                    "req": n.req.iter().map(|(k, v)| json!({ "id": k, "lv": num(*v) })).collect::<Vec<_>>(),
                    "any": n.any,
                    "picks": spec.iter().find(|x| x.id == n.id.as_str()).and_then(|x| x.picks.clone()),
                    "pick": b.pick.as_ref().and_then(|p| p.iter().find(|(k, _)| k.to_string() == n.id).map(|(_, v)| *v)),
                    "why": self.spec_why(uid, &t, n),
                    "drops": sub.map(|(_, d)| d.into_iter().map(|(k, _)| k).collect::<Vec<_>>()),
                })
            })
            .collect();
        json!({
            "uid": uid, "total": num(total), "left": num(total - self.spec_spent(uid, &t)),
            "dirty": !same(&cur, &t),
            "undo": b.tal_undo.as_ref().map_or(0, |u| u.len()),
            "prev": b.tal_prev.is_some(),
            "nodes": nodes,
        })
    }
}
