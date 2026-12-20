//! 冒险者的永久资料独立于宝箱随机序列。编号跨过捕获、收编，战斗状态不随人转移。
use crate::{
    fx::{fx, Fx},
    game::Game,
    id::Id,
    state::{Line, Uid, Visitor},
};
use engine::kernel::rng::Rng;

pub fn unit_scale(rar: Fx) -> Fx {
    Fx::ONE + rar * fx(0.05)
}
pub fn persona(seed: u32, id: Uid) -> Id {
    let mut r = Rng::new((u64::from(seed) << 32) | u64::from(id));
    [
        "plain", "brawler", "greedy", "wary", "timid", "content", "cleric",
    ][r.below(7) as usize]
        .into()
}

impl Game {
    pub(crate) fn individual_lines(&self, id: Uid, rar: Fx) -> Vec<Line> {
        let mut rng = Rng::new(((self.s.seed as u64) << 32 | id as u64) ^ 0x81a3_b578);
        let n = self
            .b()
            .line_n
            .as_ref()
            .and_then(|v| v.get(rar.to_usize()))
            .copied()
            .unwrap_or(Fx::ONE)
            .to_usize();
        let effects = [
            "burn", "poison", "ice", "hurt", "oil", "fear", "enter", "heal",
        ];
        let conditions = [
            "oil", "hurt", "burn", "poison", "ice", "fear", "enter", "leave", "heal",
        ];
        let triggers = ["", "", "", "heal", "rise", "cast", "leave", "down"];
        (0..n)
            .map(|_| {
                let mut l = Line::default();
                for (k, ids) in [
                    effects.as_slice(),
                    conditions.as_slice(),
                    triggers.as_slice(),
                ]
                .iter()
                .enumerate()
                {
                    let slot = l.pos_mut(k);
                    slot.def = ids[rng.below(ids.len() as u32) as usize].into();
                    slot.dv = Fx::ONE;
                }
                l
            })
            .collect()
    }
    pub(crate) fn restore_people(&mut self) {
        for i in 0..self.s.mobs.len() {
            let m = &self.s.mobs[i];
            if let Some(id) = m.visitor_id {
                if m.lines.is_empty() {
                    let lines = self.individual_lines(id, m.rar);
                    self.s.mobs[i].lines = lines;
                }
            }
        }
        for m in &mut self.s.mobs {
            if m.persona.is_empty() {
                m.persona = persona(self.s.seed, m.visitor_id.unwrap_or(m.uid));
            }
        }
        if let Some(mut jail) = self.s.jail.take() {
            for e in &mut jail {
                let id = if e.visitor_id == 0 {
                    e.id
                } else {
                    e.visitor_id
                };
                if e.persona.is_empty() {
                    e.persona = persona(self.s.seed, id);
                }
                if e.lines.is_empty() {
                    e.lines = self.individual_lines(id, e.rar);
                    e.legacy = true;
                }
            }
            self.s.jail = Some(jail);
        }
        for i in 0..self.s.visitors.len() {
            let v = &self.s.visitors[i];
            if v.persona.is_empty() {
                self.s.visitors[i].persona = persona(self.s.seed, v.id);
            }
            let v = &self.s.visitors[i];
            if v.lines.is_empty() {
                let lines = self.individual_lines(v.id, v.rar);
                let lv = self.ilvl_at(Some(&v.region), v.is_raid);
                self.s.visitors[i].lines = lines;
                self.s.visitors[i].ilvl = lv;
            }
        }
    }
    pub(crate) fn set_quality(&self, v: &mut Visitor, rar: Fx) {
        let x = unit_scale(rar) / unit_scale(v.rar);
        v.rar = rar;
        v.hp_max *= x;
        v.hp = v.hp_max;
        v.sp_max *= x;
        v.sp = v.sp_max;
        v.atk *= x;
        v.lines = self.individual_lines(v.id, rar);
    }
    pub(crate) fn wants(&self, v: &Visitor) -> bool {
        self.s.watch == Some(v.id)
            || match self.s.jail_filter {
                6 => false,
                7 => self.db.kind(v.kind).ransom_x.is_none(),
                n => v.rar >= Fx::from(n as usize),
            }
    }
    pub(crate) fn wait_at_exit(&mut self, i: usize, fi: usize) -> bool {
        let v = &self.s.visitors[i];
        if v.solo || v.detached {
            return false;
        }
        let behind = self.s.visitors.iter().any(|a| {
            a.id != v.id
                && a.party == v.party
                && !a.done
                && !a.detached
                && (a.fi < fi || (a.fi == fi && a.door < self.b().door_need && a.waiting.is_none()))
        });
        if !behind {
            return false;
        }
        let delay = match v.persona.as_str() {
            "wary" | "cleric" => fx(2.),
            "plain" => fx(1.),
            _ => Fx::ZERO,
        };
        let now = self.s.time;
        let v = &mut self.s.visitors[i];
        if now - *v.waiting.get_or_insert(now) < delay {
            return true;
        }
        v.detached = true;
        false
    }
}

impl Game {
    pub(crate) fn cancel_entries(&mut self) {
        for w in &mut self.s.windows {
            for id in (0..w.order.len()).rev() {
                if w.results[id].is_none() {
                    w.order.remove(id);
                    w.results.remove(id);
                }
            }
        }
        self.s.windows.retain(|w| !w.order.is_empty());
        self.s.watch = None;
    }
    pub(crate) fn contract_active(&self) -> bool {
        self.s.contract.as_ref().is_some_and(|c| c.active)
    }
    pub fn contract_cmd(&mut self, action: &str, n: u32) -> bool {
        // 未入场时退回同一张令，保留已生成的委托以免通过取消刷人。
        if action == "cancel" {
            if let Some(c) = self.s.contract.as_mut() {
                if c.active && !c.running {
                    c.active = false;
                    if !c.attempted {
                        self.s.maps += 1;
                    }
                    return true;
                }
            }
            return false;
        }
        if action == "stop" {
            if let Some(c) = self.s.contract.as_mut() {
                c.left = 1;
                return true;
            }
            return false;
        }
        if self.contract_active() || self.s.raid.is_some() || self.s.preset_wait.is_some() {
            return false;
        }
        if action == "abandon" {
            if self.s.contract.as_ref().is_some_and(|c| !c.attempted) {
                if self.s.maps == 0 {
                    return false;
                }
                self.s.maps -= 1;
            }
            return self.s.contract.take().is_some();
        }
        let (tier, heat) = (self.tier(), self.heat_of(&self.s.region));
        if action == "retry" {
            let Some(c) = self.s.contract.as_mut() else {
                return false;
            };
            if c.region != self.s.region || c.tier != tier || c.heat != heat {
                return false;
            }
            if !c.attempted {
                if self.s.maps == 0 {
                    return false;
                }
                self.s.maps -= 1;
            }
            c.active = true;
            c.left = 1;
            return true;
        }
        if !self.s.map_open
            || self.s.contract.is_some()
            || self.s.maps == 0
            || !self.capture_open()
            || !matches!(action, "knight" | "priest" | "mage")
        {
            return false;
        }
        let mut crew = Vec::new();
        for (i, k) in [action, "hunter", "novice"].iter().enumerate() {
            let mut v = self.make_visitor(k, Fx::ONE, false, 0, false, false);
            v.contract = true;
            v.target = i == 0;
            if v.target {
                let r = fx(3.) + Fx::from(self.below(tier.to_usize() + 1));
                self.set_quality(&mut v, r.min(fx(5.)));
                v.elite = true;
                if v.nm.is_none() {
                    v.nm = Some(Fx::from(self.below(10000)));
                }
            }
            if i != 0 && v.rar >= fx(3.) {
                self.set_quality(&mut v, fx(2.));
            }
            v.progress = -Fx::from(i) * fx(0.28);
            crew.push(v);
        }
        self.s.maps -= 1;
        self.s.contract = Some(crate::state::Contract {
            crew,
            tier,
            heat,
            region: self.s.region,
            attempted: false,
            active: true,
            running: false,
            left: n.clamp(1, 10),
        });
        true
    }
    pub(crate) fn begin_contract(&mut self) {
        if !self.s.parties.is_empty() || self.s.raid.is_some() {
            return;
        }
        let Some(c) = self.s.contract.as_mut() else {
            return;
        };
        if !c.active || c.running {
            return;
        }
        c.running = true;
        c.attempted = true;
        let pid = self.s.pid_seq;
        self.s.pid_seq += 1;
        let mut p = crate::state::Party {
            id: pid,
            region: c.region,
            contract: true,
            spawn_at: self.s.time,
            ..Default::default()
        };
        let crew = c.crew.clone();
        for mut v in crew {
            v.party = pid;
            p.vids.push(v.id);
            self.s.visitors.push(v);
            self.reband(self.s.visitors.len() - 1);
        }
        self.s.parties.push(p);
    }
    pub(crate) fn end_contract(&mut self, i: usize) {
        let Some(mut c) = self.s.contract.take() else {
            return;
        };
        let v = &self.s.visitors[i];
        let kind = v.kind;
        if v.end.as_deref() == Some("escaped") {
            c.active = false;
            c.running = false;
            c.left = 1;
            self.s.contract = Some(c);
            self.push_fx(serde_json::json!({"type":"contract_lost","kind":kind}));
            return;
        }
        // 首领奖励只在目标结算后发放，随从不掉票、不推进关底。
        let id = match kind.as_str() {
            "knight" => "tower_shield",
            "mage" => "prism",
            _ => "censer",
        };
        // 装备属性和词条由委托本人决定，重试间隔和日常随机数不会改变结果。
        let seed = ((self.s.seed as u64) << 32 | v.id as u64) ^ 0x96e3_b29c;
        let daily = std::mem::replace(&mut self.rng, Rng::new(seed));
        let mut item = self.roll_item(id, true, false, &c.region);
        self.rng = daily;
        item.is_new = Some(true);
        item.lock = true;
        self.s.items.push(item);
        let mut pack = self.make_hunt_pack(&c.region, fx(2.));
        pack.source = Some(kind);
        if Fx::from(self.s.packs.len()) < self.pack_cap() {
            self.s.packs.push(pack)
        } else {
            self.s.pack_pending.push(pack)
        }
        self.s.packs_got += Fx::ONE;
        self.push_fx(serde_json::json!({"type":"contract_won","kind":kind,"item":id}));
        if c.left > 1 && Fx::from(self.s.jail.as_ref().map_or(0, Vec::len)) < self.jail_cap() {
            self.contract_cmd(&kind, c.left - 1);
        }
    }
}
