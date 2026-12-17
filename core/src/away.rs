//! 离线推进（#235“让玩家放心离开”，`docs/design/24-offline.md`）。
//!
//! 离开的时间乘离线倍率，折成照在线规则真推进的时间：离开 8 小时、倍率 25%，就推进 2 小时。
//! 推进用的就是在线那一个 `step`，金币、宝箱、经验都是打出来的，不估。
//! 推进期间不去新地区、不开箱；宝箱装不下的记成待领，在线时有空位再补进来。
//! 随机数接着存档里的位置走，所以连续在线和中途离线是同一条路（`tests/away.rs`）。

use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::gold::Gold;
use crate::util::{min, or, round};
use serde_json::{json, Value};

/// 推进用的步长（秒），和在线一样。
const DT: f64 = 0.1;
/// 回归页要的计数：反应、每层的反应、来客的结局、每层的结局、来了几个。
const KEEP: [&str; 5] = ["rx:", "rxf:", "end:", "endfi:", "spawn"];

impl Game {
    /// 读档时：记下离开了多久、要推进多久。不到一分钟不算。
    pub(crate) fn away_begin(&mut self, away_s: Fx) {
        let ts = or(self.b().time_scale, Fx::ONE);
        let real = min(self.offline_cap_s(), away_s) * ts;
        if real <= fx(60.0) {
            // 上次没推完的接着推，不丢
            if self.s.catch_up.is_none() {
                self.s.offline = None;
            }
            return;
        }
        let sim = round(real * self.offline_rate());
        let had = or(self.s.catch_up, Fx::ZERO);
        self.s.catch_up = Some(had + sim);
        if self.s.away0.is_none() {
            let stat: serde_json::Map<String, Value> = self
                .s
                .stat
                .iter()
                .flatten()
                .filter(|(k, _)| KEEP.iter().any(|p| k.starts_with(p)))
                .map(|(k, v)| (k.clone(), json!(v)))
                .collect();
            self.s.away0 = Some(json!({
                "secs": 0, "sim": 0,
                "magic": self.s.total_magic,
                "packs": self.s.packs_got,
                "stopped": self.s.parties_stopped,
                "lost": self.s.parties_lost,
                "pending": self.s.pack_pending.len(),
                "stat": stat,
            }));
        }
        if let Some(a) = self.s.away0.as_mut() {
            a["secs"] =
                json!(or(a["secs"].as_f64().map(Fx::from_f64), Fx::ZERO) + round(real / ts));
            a["sim"] = json!(or(a["sim"].as_f64().map(Fx::from_f64), Fx::ZERO) + sim);
        }
        self.s.offline = None;
    }

    /// 推进最多 `budget_s` 秒游戏时间（不给就推完）。返回还剩几秒；推完时写好 `offline`（回归页读）。
    pub fn catch_up(&mut self, budget_s: Fx) -> Fx {
        let Some(mut left) = self.s.catch_up else {
            return Fx::ZERO;
        };
        let dt = fx(DT);
        let mut room = if budget_s.is_nan() {
            left
        } else {
            min(left, budget_s)
        };
        self.away = true;
        let mut n = 0u32;
        while room >= dt {
            self.step(dt);
            room -= dt;
            left -= dt;
            n += 1;
            // 没人看的效果消息不攒
            if n % 64 == 0 {
                self.fx.clear();
            }
        }
        self.fx.clear();
        self.away = false;
        if left < dt {
            self.s.catch_up = None;
            self.away_report();
            return Fx::ZERO;
        }
        self.s.catch_up = Some(left);
        left
    }

    /// 推完以后：和开头的几个数比，写成回归页读的 `offline`。
    fn away_report(&mut self) {
        let Some(a) = self.s.away0.take() else { return };
        let f = |k: &str| or(a[k].as_f64().map(Fx::from_f64), Fx::ZERO);
        let was: Gold = serde_json::from_value(a["magic"].clone()).unwrap_or(self.s.total_magic);
        let gain = self.s.total_magic - was;
        let mut stat = serde_json::Map::new();
        for (k, v) in self.s.stat.iter().flatten() {
            if !KEEP.iter().any(|p| k.starts_with(p)) {
                continue;
            }
            let d = *v - or(a["stat"][k].as_f64().map(Fx::from_f64), Fx::ZERO);
            if d > Fx::ZERO {
                stat.insert(k.clone(), json!(d));
            }
        }
        let pending = Fx::from(self.s.pack_pending.len());
        let packs = self.s.packs_got - f("packs");
        let rid = self.s.region.clone();
        let hunt = self
            .s
            .hunt_targets
            .as_ref()
            .and_then(|h| h.get(&*rid))
            .is_some_and(|k| !k.is_empty());
        self.s.offline = Some(json!({
            // 离开了多久、照在线规则推进了多久（秒）
            "secs": f("secs"), "sim": f("sim"),
            "gain": gain,
            "packs": packs,
            // 装不下、记成待领的（现在一共还有几个）
            "pending": pending,
            "stopped": self.s.parties_stopped - f("stopped"),
            "lost": self.s.parties_lost - f("lost"),
            // 推进期间的计数：rx:反应、rxf:层:反应、end:结局、endfi:结局:层、spawn 来客
            "stat": stat,
            "mobXp": 0,
            // 推进期间换上的整塔预设（没换是空）
            "preset": a["preset"],
            "huntRegion": if packs > Fx::ZERO && hunt { json!(rid) } else { Value::Null },
        }));
    }
}
