//! 仓库恢复与战场共用时间。查看生命不推进时钟。
use crate::{
    fx::Fx,
    state::tag,
    util::{max, min},
    Game,
};
use serde_json::{json, Value};

impl Game {
    #[cfg(feature = "card-lab")]
    pub(crate) fn rest_lab(&mut self, seconds: usize) -> Value {
        let beat = self.b().beat_s;
        let start = (self.s.time / beat).floor().to_i64();
        let dt = Fx::from(seconds);
        self.s.time += dt;
        let end = (self.s.time / beat).floor().to_i64();
        self.advance_reserve(start, end, dt);
        self.unit_health()
    }
    pub(crate) fn advance_reserve(&mut self, start: i64, end: i64, dt: Fx) {
        let rate = self.b().mob_regen.unwrap_or_default();
        if dt <= Fx::ZERO {
            return;
        }
        let decay = |st: &mut crate::state::Status, hold: &mut Option<crate::state::Rec>| {
            if end <= start || (hold.is_none() && !(0..tag::NAMES.len()).any(|t| st.on(t as u32))) {
                return;
            }
            for tick in start + 1..=end {
                for d in &self.db.c.tags {
                    let Some(amount) = d.decay.filter(|n| *n > Fx::ZERO) else {
                        continue;
                    };
                    let name = d.id.to_string();
                    let Some(t) = tag::of(&name) else { continue };
                    let interval = d.decay_every.unwrap_or(Fx::ONE).to_i64().max(1);
                    if tick % interval != 0
                        || hold
                            .as_ref()
                            .and_then(|h| h.get(&name))
                            .is_some_and(|v| *v > Fx::ZERO)
                    {
                        continue;
                    }
                    if st.on(t) {
                        st.set(t, max(Fx::ZERO, st.n(t) - amount))
                    }
                }
                if let Some(hold) = hold.as_mut() {
                    hold.retain(|_, v| {
                        *v -= Fx::ONE;
                        *v > Fx::ZERO
                    })
                }
            }
        };
        for i in 0..self.s.mobs.len() {
            let m = &self.s.mobs[i];
            let uid = m.uid;
            if self.place_of("mob", uid).is_some() {
                continue;
            }
            // 倒下的部下在仓库里自己复活（设计者 2026-12-20）：按基础秒数，不吃层主的加成；撤下再放回不重计。
            if m.revive > Fx::ZERO {
                let left = m.revive_max.unwrap_or(self.b().mob_revive_s) - dt;
                let cap = self.mob_max(m).hp;
                let m = &mut self.s.mobs[i];
                if left > Fx::ZERO {
                    m.revive_max = Some(left);
                } else {
                    m.revive = Fx::ZERO;
                    m.revive_max = None;
                    m.hp = cap;
                    m.half = None;
                    m.ward = None;
                    m.hold = None;
                    m.fell = None;
                    m.st = Default::default();
                }
                continue;
            }
            if m.hp <= Fx::ZERO {
                continue;
            }
            let cap = self.mob_max(m).hp;
            let m = &mut self.s.mobs[i];
            m.hp = min(cap, m.hp + cap * rate * dt);
            decay(&mut m.st, &mut m.hold);
        }
        let rate = self.b().boss_regen.unwrap_or_default();
        for i in 0..self.s.bosses.len() {
            let b = &self.s.bosses[i];
            if self.place_of("boss", b.uid).is_some() {
                continue;
            }
            let cap = self.boss_max(b).hp;
            let b = &mut self.s.bosses[i];
            if b.revive > Fx::ZERO {
                b.revive = max(Fx::ZERO, b.revive - dt);
                if b.revive == Fx::ZERO {
                    b.hp = cap
                }
            } else if b.hp > Fx::ZERO {
                b.hp = min(cap, b.hp + cap * rate * dt);
            }
            decay(&mut b.st, &mut b.hold);
        }
    }
    pub(crate) fn unit_health(&self) -> Value {
        let mut results = json!({});
        for m in &self.s.mobs {
            let uid = m.uid;
            let cap = self.mob_max(m).hp;
            let resting =
                self.place_of("mob", uid).is_none() && m.revive <= Fx::ZERO && m.hp > Fx::ZERO;
            let status = visible_status(&m.st);
            // 复活还剩几秒：仓库里按基础秒数倒数；在层上没有时间，等层主拉起来。
            let total = self.b().mob_revive_s;
            let revive = if m.revive <= Fx::ZERO {
                Value::Null
            } else if self.place_of("mob", uid).is_some() {
                json!({ "wait": "lord" })
            } else {
                json!({ "left": m.revive_max.unwrap_or(total), "total": total })
            };
            results[format!("mob:{uid}")] = json!({"hp":m.hp,"max":cap,"status":status,"resting":resting,"down":m.revive>Fx::ZERO,"revive":revive});
        }
        for b in &self.s.bosses {
            let cap = self.boss_max(b).hp;
            let resting = self.place_of("boss", b.uid).is_none();
            results[format!("boss:{}", b.uid)] = json!({
                "hp": b.hp, "max": cap, "status": visible_status(&b.st),
                "resting": resting, "down": b.revive > Fx::ZERO,
                "revive": if b.revive > Fx::ZERO { json!({ "left": b.revive, "total": b.revive_max.unwrap_or(b.revive) }) } else { Value::Null }
            });
        }
        json!({"ok":true,"units":results})
    }
}

fn visible_status(st: &crate::state::Status) -> Value {
    let mut status = json!({});
    for (t, name) in tag::NAMES.iter().enumerate() {
        if st.on(t as u32) {
            status[*name] = json!(st.n(t as u32))
        }
    }
    status
}
