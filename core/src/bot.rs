//! 机器人的操作：照 playtest/policy.js 写回，只走玩家能点的接口。
//! 用法和 trace.js 一样：每走一步（0.1 局内秒），第 0 步起每 150 步调一次 `act`。

use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::grow::jcmp;
use crate::id::Id;
use crate::state::Uid;
use crate::util::or;
use std::collections::HashMap;

#[derive(Default)]
pub struct Bot {
    region_t: Fx,
    heat_t: Fx,
    retry_t: HashMap<String, Fx>,
}

impl Bot {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn act(&mut self, g: &mut Game) {
        while g.open_pack().is_some() {}
        // 天赋树都是无损的：能点的按价格从低到高点
        let prio: Vec<String> = g.db.c.runes.iter().map(|r| r.id.to_string()).collect();
        for _ in 0..20 {
            let mut avail: Vec<(String, Fx)> = prio
                .iter()
                .filter(|id| g.can_buy_rune(id))
                .map(|id| (id.clone(), g.rune_cost(id).unwrap()))
                .collect();
            if avail.is_empty() {
                break;
            }
            avail.sort_by(|a, b| jcmp(a.1 - b.1));
            g.buy_rune(&avail[0].0);
        }
        g.merge_all();
        for r in 0..3 {
            while g.cube_merge(Fx::from(r), "item").is_some() {}
        }
        g.deploy_all();
        // 符文：同名同档三合一，再按档位从高到低插进上阵装备的空孔
        let gls: Vec<Uid> = g.s.glyphs.iter().map(|x| x.uid).collect();
        for u in gls {
            if g.find_glyph(u).is_some() {
                while g.merge_glyph(u) {}
            }
        }
        g.socket_all();
        // 同名道具换上底数更高的
        for fi in 0..g.s.floors.len() {
            for si in 0..g.s.floors[fi].items.len() {
                let Some(cu) = g.s.floors[fi].items[si] else {
                    continue;
                };
                let Some(cur) = g.item_ref(cu) else { continue };
                let (cid, csc) = (cur.id.clone(), g.item_sc(cur));
                let mut better: Vec<(Uid, Fx)> =
                    g.s.items
                        .iter()
                        .filter(|x| x.id == cid && g.place_of("item", x.uid).is_none())
                        .map(|x| (x.uid, g.item_sc(x)))
                        .filter(|x| x.1 > csc * fx(1.05))
                        .collect();
                better.sort_by(|a, b| jcmp(b.1 - a.1));
                if let Some(&(u, _)) = better.first() {
                    g.install("item", u, fi, Some(si));
                }
            }
        }
        for fi in 0..g.s.floors.len() {
            for si in 0..g.s.floors[fi].mobs.len() {
                let Some(cu) = g.s.floors[fi].mobs[si] else {
                    continue;
                };
                let Some(cur) = g.mob_ref(cu) else { continue };
                let catk = g.mob_max(cur).atk;
                let mut better: Vec<(Uid, Fx)> =
                    g.s.mobs
                        .iter()
                        .filter(|x| g.place_of("mob", x.uid).is_none())
                        .map(|x| (x.uid, g.mob_max(x).atk))
                        .filter(|x| x.1 > catk * fx(1.05))
                        .collect();
                better.sort_by(|a, b| jcmp(b.1 - a.1));
                if let Some(&(u, _)) = better.first() {
                    g.install("mob", u, fi, Some(si));
                }
            }
        }
        for i in 0..g.s.slots.len() {
            let avail =
                g.s.skills
                    .iter()
                    .find(|s| !g.s.slots.iter().any(|x| x.as_ref() == Some(*s)))
                    .cloned();
            if g.s.slots[i].is_none() {
                if let Some(a) = avail {
                    g.set_skill(i, Some(&a));
                }
            }
        }
        let bosses: Vec<Uid> = g.s.bosses.iter().map(|b| b.uid).collect();
        for u in bosses {
            if g.place_of("boss", u).is_some() {
                while g.feed_boss(u) {}
                while g.level_boss(u) {}
            }
        }
        // 换区：新区拦不住就退回上一区刷，过 5 分钟再试
        if g.s.raid.is_none() {
            let order: Vec<Id> =
                g.db.c
                    .regions
                    .iter()
                    .map(|r| r.id)
                    .filter(|id| g.s.open.contains(id))
                    .collect();
            let i = order.iter().position(|x| *x == g.s.region);
            let rate = g.stop_rate();
            let t = g.s.time;
            if let Some(i) = i {
                if t - self.region_t > fx(180.0) && rate < fx(50.0) && i > 0 {
                    self.retry_t.insert(g.s.region.to_string(), t + fx(300.0));
                    g.set_region(&order[i - 1]);
                    self.region_t = t;
                } else if t - self.region_t > fx(60.0)
                    && rate >= fx(85.0)
                    && i + 1 < order.len()
                    && t >= self
                        .retry_t
                        .get(&*order[i + 1])
                        .copied()
                        .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO))
                {
                    g.set_region(&order[i + 1]);
                    self.region_t = t;
                }
            }
        }
        // 难度手动调：拦下九成五以上就往上开一级，不到八成五就降一级（半分钟最多动一次）
        if g.s.raid.is_none() && g.s.time - self.heat_t >= fx(30.0) {
            let rid = g.s.region.to_string();
            let (h, hm, rate) = (g.heat_of(&rid), g.heat_max_of(&rid), g.stop_rate());
            if rate < fx(85.0) && h > Fx::ZERO {
                g.set_heat(h - Fx::ONE, false);
                self.heat_t = g.s.time;
            } else if rate >= fx(95.0) && h < hm {
                g.set_heat(h + Fx::ONE, false);
                self.heat_t = g.s.time;
            }
        }
        if g.raid_ready() && !g.s.cleared.contains(&g.s.region) {
            g.start_raid();
        }
    }
}
