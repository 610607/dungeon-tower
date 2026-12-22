//! 分层战报（#235，docs/design/33-floor-report.md）：每层记最近一段来客的实际结果。
//! 只在进层、反应、结算、下层这几件已有的事上记一笔，不逐拍算，不改战斗结果。
//! 换了这层的层主、部下、道具、符文或专精，这层重新记，旧的一份留作“换之前”。
use crate::fight::Unit;
use crate::fx::Fx;
use crate::game::Game;
use crate::id::{Id, IdMap};
use crate::state::{tag, Uid};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// 一段记几名来客。
const KEEP: usize = 50;

/// 一名来客在这层的经过。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Visit {
    pub vid: Uid,
    /// 结局：倒下 dead、逃跑 fled、被俘 captured、对决 dual、走出去 escaped、下到下一层 pass；还在这层是空。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub end: Option<Id>,
    /// 在这层结算的赏金。
    pub gain: Fx,
    /// 在他身上触发的反应各几次。
    pub rx: IdMap<Fx>,
    /// 其中免耗几次。
    pub free: Fx,
    /// 进层时、离层时身上的状态层数（按标签编号排）。
    pub tin: Vec<Fx>,
    pub tout: Vec<Fx>,
}

/// 一层的战报：现在这一段，和换装之前的那一段。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct FloorLog {
    /// 这层现在的布置（认换没换）。
    pub sig: String,
    pub now: Vec<Visit>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub prev: Option<Vec<Visit>>,
}

impl Game {
    /// 这层的布置：层主和专精、部下、道具，连同各自生效的词条。等级、经验不算。
    /// 每名来客进层都要认一次，所以只算一个指纹，不拼文字。
    fn floor_sig(&self, fi: usize) -> String {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        let fl = &self.s.floors[fi];
        let num =
            |h: &mut std::collections::hash_map::DefaultHasher, x: Fx| x.to_f64().to_bits().hash(h);
        let lines = |h: &mut std::collections::hash_map::DefaultHasher,
                     ls: &[crate::state::Line]| {
            ls.len().hash(h);
            for l in ls {
                for i in 0..3 {
                    let (id, v, _) = l.pos(i).eff(i);
                    id.as_str().hash(h);
                    num(h, v);
                }
            }
        };
        match fl.boss.and_then(|u| self.boss_ref(u)) {
            Some(b) => {
                (b.uid, b.id.as_str()).hash(&mut h);
                let mut tal: Vec<(&str, u64)> = b
                    .tal
                    .iter()
                    .flatten()
                    .filter(|(_, &v)| v > Fx::ZERO)
                    .map(|(k, &v)| (k.as_str(), v.to_f64().to_bits()))
                    .collect();
                tal.sort();
                tal.hash(&mut h);
                let mut pick: Vec<(&str, &str)> = b
                    .pick
                    .iter()
                    .flatten()
                    .map(|(k, v)| (k.as_str(), v.as_str()))
                    .collect();
                pick.sort();
                pick.hash(&mut h);
            }
            None => 0u8.hash(&mut h),
        }
        for u in &fl.mobs {
            match u.and_then(|u| self.mob_ref(u)) {
                Some(m) => {
                    (m.uid, m.id.as_str()).hash(&mut h);
                    lines(&mut h, &m.lines);
                }
                None => 0u8.hash(&mut h),
            }
        }
        for u in &fl.items {
            match u.and_then(|u| self.item_ref(u)) {
                Some(it) => {
                    (it.uid, it.id.as_str()).hash(&mut h);
                    lines(&mut h, &it.lines);
                }
                None => 0u8.hash(&mut h),
            }
        }
        format!("{:016x}", h.finish())
    }
    fn tags_on(&self, vi: usize) -> Vec<Fx> {
        (0..tag::NAMES.len() as u32)
            .map(|t| self.layers(Unit::V(vi), t))
            .collect()
    }
    fn visit_mut(&mut self, vi: usize, fi: usize) -> Option<&mut Visit> {
        let vid = self.s.visitors.get(vi)?.id;
        self.s
            .floors
            .get_mut(fi)?
            .log
            .as_mut()?
            .now
            .iter_mut()
            .rev()
            .find(|x| x.vid == vid && x.end.is_none())
    }
    /// 进层：记下带着什么来的。布置换过就翻页。
    pub(crate) fn report_enter(&mut self, vi: usize, fi: usize) {
        if fi >= self.s.floors.len() {
            return;
        }
        let sig = self.floor_sig(fi);
        let tin = self.tags_on(vi);
        let vid = self.s.visitors[vi].id;
        let log = self.s.floors[fi].log.get_or_insert_with(Default::default);
        if log.sig != sig {
            if !log.now.is_empty() {
                log.prev = Some(std::mem::take(&mut log.now));
            }
            log.sig = sig;
        }
        log.now.push(Visit {
            vid,
            tin,
            ..Default::default()
        });
        if log.now.len() > KEEP {
            let cut = log.now.len() - KEEP;
            log.now.drain(..cut);
        }
    }
    /// 在这名来客身上触发了一次反应。
    pub(crate) fn report_rx(&mut self, vi: usize, fi: usize, rid: Id, free: bool) {
        if let Some(x) = self.visit_mut(vi, fi) {
            *x.rx.entry(rid).or_insert(Fx::ZERO) += Fx::ONE;
            if free {
                x.free += Fx::ONE;
            }
        }
    }
    /// 在这层结束（或下到下一层）：记结局和走的时候身上还剩什么。
    pub(crate) fn report_end(&mut self, vi: usize, fi: usize, end: &str, gain: Fx) {
        let tout = self.tags_on(vi);
        if let Some(x) = self.visit_mut(vi, fi) {
            x.end = Some(end.into());
            x.gain = gain;
            x.tout = tout;
        }
    }
    /// 查询：这层现在的战报和换装之前的那份。
    pub fn floor_report(&self, fi: usize) -> Value {
        let Some(log) = self.s.floors.get(fi).and_then(|f| f.log.as_ref()) else {
            return json!({ "now": Value::Null, "prev": Value::Null });
        };
        json!({ "now": sum(&log.now), "prev": log.prev.as_deref().map(sum) })
    }
}

/// 一段汇总：来客、结局、留下几成、收益、最多的三种反应、带来和带走的状态（平均每人几层）。
fn sum(list: &[Visit]) -> Value {
    if list.is_empty() {
        return Value::Null;
    }
    let n = list.len();
    let mut ends: std::collections::BTreeMap<String, usize> = Default::default();
    let mut rx: std::collections::BTreeMap<String, Fx> = Default::default();
    let (mut gain, mut free, mut here, mut gone, mut held) = (Fx::ZERO, Fx::ZERO, 0, 0, 0);
    let k = tag::NAMES.len();
    let (mut tin, mut tout) = (vec![Fx::ZERO; k], vec![Fx::ZERO; k]);
    for v in list {
        match v.end.as_deref() {
            None => here += 1,
            Some(e) => {
                *ends.entry(e.to_string()).or_default() += 1;
                gone += 1;
                if e != "pass" && e != "escaped" {
                    held += 1;
                }
                for (i, x) in v.tout.iter().enumerate().take(k) {
                    tout[i] += *x;
                }
            }
        }
        gain += v.gain;
        free += v.free;
        for (id, c) in v.rx.iter() {
            *rx.entry(id.to_string()).or_insert(Fx::ZERO) += *c;
        }
        for (i, x) in v.tin.iter().enumerate().take(k) {
            tin[i] += *x;
        }
    }
    let mut top: Vec<(String, Fx)> = rx.into_iter().collect();
    top.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap().then(a.0.cmp(&b.0)));
    top.truncate(3);
    let avg = |v: &[Fx], d: usize| -> Value {
        let mut o = serde_json::Map::new();
        for (i, x) in v.iter().enumerate() {
            if *x > Fx::ZERO && d > 0 {
                o.insert(tag::NAMES[i].into(), json!(*x / Fx::from(d)));
            }
        }
        Value::Object(o)
    };
    json!({
        "n": n, "here": here, "ends": ends, "held": held,
        // 留下几成：已经有结局的人里，没下去也没走出去的
        "stay": if gone > 0 { json!(Fx::from(held) / Fx::from(gone)) } else { Value::Null },
        "gain": gain,
        "gainAvg": if held > 0 { json!(gain / Fx::from(held)) } else { Value::Null },
        "rx": top.iter().map(|(id, c)| json!({ "id": id, "n": c })).collect::<Vec<_>>(),
        "free": free,
        "in": avg(&tin, n), "out": avg(&tout, gone),
    })
}
