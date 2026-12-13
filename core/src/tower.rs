//! 整座塔：来客、刷队、每一步、结队、悬赏、宝箱等级、功能开关。照 engine.js 的“来客”“时钟”几段写回。

use crate::fight::at;
use crate::game::Game;
use crate::jsmath::pow;
use crate::state::{Pack, Party, RecentParty, Status, Uid, Visitor};
use crate::util::{max, min, nn, or, r2, round};
use serde_json::json;

/// 天赋解锁的自动化（设置页能关）。
pub const AUTO_FEATS: [&str; 5] = [
    "auto_merge",
    "auto_socket",
    "auto_deploy",
    "auto_raid",
    "auto_region",
];

impl Game {
    /// JS 的 wpick：按第三项的权重抽一个，返回下标。
    pub fn wpick(&mut self, w: &[f64]) -> usize {
        let tot: f64 = w.iter().fold(0.0, |a, x| a + x);
        let mut r = self.rand() * tot;
        for (i, x) in w.iter().enumerate() {
            r -= x;
            if r <= 0.0 {
                return i;
            }
        }
        w.len() - 1
    }
    pub fn heat_cap_of(&self, rid: &str) -> f64 {
        if self.db.c.regions.last().is_some_and(|r| r.id == rid) {
            f64::INFINITY
        } else {
            self.b().heat_cap
        }
    }
    pub fn stops_in(&self, rid: &str) -> f64 {
        self.s
            .stops_in
            .as_ref()
            .and_then(|m| m.get(rid).copied())
            .map_or(0.0, |x| or(Some(x), 0.0))
    }
    pub fn pack_cap(&self) -> f64 {
        self.b().pack_cap + self.stat_sum("pack_stash")
    }
    pub fn pack_cd_of(&self, rid: &str) -> f64 {
        round(self.db.region(rid).pack_cd / (1.0 + self.stat_sum("drop_rate")))
    }
    /// 上阵的部下（含部队里多出来的人）。
    pub fn garrison(&self) -> Vec<Uid> {
        self.s
            .floors
            .iter()
            .flat_map(|f| f.mobs.iter().flatten().copied())
            .collect()
    }

    // ---------- 来客 ----------
    #[allow(clippy::too_many_arguments)]
    fn make_visitor(
        &mut self,
        kind_id: &str,
        x: f64,
        is_raid: bool,
        party: Uid,
        leader: bool,
        treasure: bool,
    ) -> Visitor {
        let db = self.db.clone();
        let b = &db.c.balance;
        let k = db.kind(kind_id);
        let r = db.region(&self.s.region);
        let h = if is_raid {
            b.raid_heat
        } else {
            self.heat_of(&r.id)
        };
        let bb = self.bounty_bonus();
        let elite = !is_raid && self.rand() < min(0.45, b.elite_p * (1.0 + bb));
        let rar = if leader {
            3.0
        } else if elite {
            let w = b.elite_rar_w.clone().unwrap_or_else(|| vec![0.0, 1.0]);
            self.wpick(&w) as f64
        } else {
            0.0
        };
        let jit = b.visitor_jitter;
        let rm = if elite {
            at(&b.item_rarity_mult, rar)
        } else {
            1.0
        };
        let s = r.scale * or(Some(x), 1.0) * self.heat_pow(b.heat_hp, b.heat_hp_hi, h) * rm;
        let mut traits: Vec<String> = if r.no_traits {
            vec![]
        } else {
            k.traits.clone()
        };
        if !is_raid && !r.no_traits && self.rand() < b.extra_trait_p {
            let pool: Vec<String> = b
                .extra_traits
                .clone()
                .unwrap_or_default()
                .into_iter()
                .filter(|t| !traits.contains(t))
                .collect();
            if !pool.is_empty() {
                let i = self.below(pool.len());
                traits.push(pool[i].clone());
            }
        }
        let hp = round(k.hp * s * (1.0 + (self.rand() * 2.0 - 1.0) * jit));
        let sp_raw = round(k.sp * s * (1.0 + (self.rand() * 2.0 - 1.0) * jit));
        let sp = if traits.iter().any(|t| t == "brave") {
            round(sp_raw * or(b.brave_sp, 1.5))
        } else {
            sp_raw
        };
        let id = self.s.vid_seq;
        self.s.vid_seq += 1;
        let nm = if rar != 0.0 {
            Some(self.below(10000) as f64)
        } else {
            None
        };
        let atk = max(
            1.0,
            round(k.atk * s / rm * (1.0 + (self.rand() * 2.0 - 1.0) * jit)),
        );
        let bounty = round(
            r.bounty
                * or(k.bounty_x, 1.0)
                * if is_raid { 3.0 } else { 1.0 }
                * self.heat_pow(b.heat_gold, b.heat_gold_hi, h)
                * (1.0 + bb * 0.5)
                * if elite { b.elite_gold } else { 1.0 }
                * (1.0 + (self.rand() * 2.0 - 1.0) * jit),
        );
        Visitor {
            id,
            kind: kind_id.into(),
            party,
            is_raid,
            region: r.id.clone(),
            elite,
            rar,
            leader,
            nm,
            treasure,
            hp_max: hp,
            hp,
            sp_max: sp,
            sp,
            atk,
            aspd: k.aspd,
            armor: 0.0,
            armor_pct: or(Some(at(&b.armor_pct, or(k.armor, 0.0))), 0.0),
            traits,
            bounty,
            st: {
                let mut st = Status::default();
                st.flag(crate::state::tag::LADEN, k.laden || treasure);
                st
            },
            state: "walk".into(),
            atk_t: k.aspd * 0.5,
            tick_t: b.tick_s,
            ..Default::default()
        }
    }
    pub fn spawn_party(&mut self, is_raid: bool) -> Uid {
        let db = self.db.clone();
        let b = &db.c.balance;
        let r = db.region(&self.s.region);
        let members: Vec<(String, f64, bool)> = if is_raid {
            r.raid
                .iter()
                .map(|m| (m.kind.clone(), nn(m.x, f64::NAN), m.leader))
                .collect()
        } else {
            let span = (r.party[1] - r.party[0] + 1.0) as usize;
            let n = r.party[0]
                + self.below(span) as f64
                + (min(self.heat_of(&r.id), nn(b.heat_soft, f64::INFINITY))
                    / or(b.party_heat_step, 1e9))
                .floor();
            (0..n as usize)
                .map(|_| (r.kinds[self.below(r.kinds.len())].clone(), 1.0, false))
                .collect()
        };
        let treasure =
            !is_raid && self.rand() < min(0.3, b.treasure_p * (1.0 + self.bounty_bonus()));
        let pid = self.s.pid_seq;
        self.s.pid_seq += 1;
        let mut p = Party {
            id: pid,
            region: r.id.clone(),
            is_raid,
            treasure,
            defenders: self.garrison(),
            vids: vec![],
            done: false,
            spawn_at: self.s.time,
        };
        for (i, (k, x, leader)) in members.iter().enumerate() {
            let mut v = self.make_visitor(k, *x, is_raid, pid, *leader, treasure);
            self.st("spawn", 1.0);
            self.st("spawnhp", v.hp_max);
            self.st("spawnsp", v.sp_max);
            v.progress = -(i as f64) * 0.22;
            p.vids.push(v.id);
            self.s.visitors.push(v);
            self.reband(self.s.visitors.len() - 1);
        }
        let n = p.vids.len();
        self.s.parties.push(p);
        self.push_fx(
            json!({ "type": "party", "id": pid, "raid": is_raid, "n": n, "treasure": treasure }),
        );
        pid
    }

    // ---------- 悬赏 ----------
    pub fn set_heat(&mut self, n: f64, auto: bool) -> bool {
        self.s.heat.get_or_insert_with(Default::default);
        self.s.heat_max.get_or_insert_with(Default::default);
        let rid = self.s.region.clone();
        let top = if auto {
            self.heat_cap_of(&rid)
        } else {
            self.heat_max_of(&rid)
        };
        let v = max(0.0, min(top, n));
        if v == self.heat_of(&rid) {
            return false;
        }
        self.s.heat.as_mut().unwrap().insert(rid.clone(), v);
        self.s.heat_run = Some(0.0);
        self.push_fx(json!({ "type": "heat", "region": rid, "n": v, "auto": auto }));
        if v > self.heat_max_of(&rid) {
            let was = self.heat_max_of(&rid);
            self.s.heat_max.as_mut().unwrap().insert(rid.clone(), v);
            self.push_fx(json!({ "type": "heat_open", "region": rid, "n": v }));
            self.heat_rewards(&rid, was, v);
        }
        true
    }
    pub fn ladder_at(&self, rid: &str, lv: f64) -> Option<String> {
        let b = self.b();
        let tab = b.heat_rewards.clone().unwrap_or_default();
        let last = self.db.c.regions.last().is_some_and(|r| r.id == rid);
        let mut k = tab.get(&format!("{lv}")).cloned().filter(|s| !s.is_empty());
        if k.is_none() && last && lv > b.heat_cap {
            k = match &b.heat_endless {
                Some(e) => e
                    .get(((lv - b.heat_cap - 1.0) % e.len() as f64) as usize)
                    .cloned(),
                None => {
                    if lv % 2.0 == 0.0 {
                        Some(
                            if (lv / 2.0) % 2.0 != 0.0 {
                                "chest"
                            } else {
                                "boss_pt"
                            }
                            .into(),
                        )
                    } else {
                        None
                    }
                }
            };
        }
        let top = tab
            .keys()
            .map(|x| x.parse::<f64>().unwrap_or(f64::NAN))
            .fold(0.0, max);
        let every = or(b.heat_step_every, 2.0);
        if k.is_none() && !last && lv > top && lv <= b.heat_cap && (lv - top) % every == 0.0 {
            if let Some(e) = &b.heat_endless {
                k = e
                    .get((((lv - top) / every - 1.0) % e.len() as f64) as usize)
                    .cloned();
            }
        }
        k.filter(|s| !s.is_empty())
    }
    fn heat_rewards(&mut self, rid: &str, from: f64, to: f64) {
        let mut lv = from + 1.0;
        while lv <= to {
            if let Some(k) = self.ladder_at(rid, lv) {
                let key = format!("{rid}:{lv}");
                let ladder = self.s.ladder.get_or_insert_with(Default::default);
                if ladder.get(&key).is_some_and(|s| !s.is_empty()) {
                    lv += 1.0;
                    continue;
                }
                ladder.insert(key, k.clone());
                let mut got = json!({ "kind": k });
                match k.as_str() {
                    "chest" => {
                        self.s.packs.push(Pack {
                            region: rid.into(),
                            raid: None,
                            tier: 3.0,
                            hunt: None,
                        });
                        self.s.packs_got += 1.0;
                    }
                    "boss_pt" => self.s.boss_pt_bonus = Some(or(self.s.boss_pt_bonus, 0.0) + 1.0),
                    "soul" => {
                        self.s.souls = Some(or(self.s.souls, 0.0) + or(self.b().ladder_souls, 2.0))
                    }
                    "skill" => {
                        let left: Vec<String> = self
                            .db
                            .c
                            .skills
                            .iter()
                            .map(|x| x.id.clone())
                            .filter(|id| !self.s.skills.contains(id))
                            .collect();
                        if !left.is_empty() {
                            let id = left[self.below(left.len())].clone();
                            self.s.skills.push(id.clone());
                            got["id"] = json!(id);
                        } else {
                            self.s.packs.push(Pack {
                                region: rid.into(),
                                raid: None,
                                tier: 3.0,
                                hunt: None,
                            });
                            self.s.packs_got += 1.0;
                            got["kind"] = json!("chest");
                        }
                    }
                    _ => {}
                }
                self.push_fx(json!({ "type": "ladder", "region": rid, "n": lv, "got": got }));
            }
            lv += 1.0;
        }
    }

    // ---------- 宝箱等级 ----------
    pub fn roll_tier(&mut self, vs: &[usize]) -> f64 {
        let b = self.b().clone_tier();
        let mut w = b.w.clone();
        let good = vs
            .iter()
            .filter(|&&i| {
                let v = &self.s.visitors[i];
                let e = v.end.as_deref();
                e == Some("dual") || e == Some("captured") || (e != Some("escaped") && v.fi >= 1)
            })
            .count() as f64;
        let mut k = min(b.cap, pow(b.boost, good)) * (1.0 + self.stat_sum("pack_luck"));
        if or(self.s.streak, 0.0) >= b.streak_n {
            k *= b.streak_boost;
        }
        w[2] *= k;
        w[3] *= k;
        let mut tier = 0.0;
        let mut r = self.rand() * w.iter().fold(0.0, |a, x| a + x);
        for (i, x) in w.iter().enumerate() {
            r -= x;
            if r <= 0.0 {
                tier = i as f64;
                break;
            }
        }
        if or(self.s.wood_run, 0.0) >= b.pity_wood && tier == 0.0 {
            tier = 1.0;
        }
        if or(self.s.no_gold, 0.0) >= b.pity_gold {
            tier = 3.0;
        }
        self.s.wood_run = Some(if tier == 0.0 {
            or(self.s.wood_run, 0.0) + 1.0
        } else {
            0.0
        });
        self.s.no_gold = Some(if tier == 3.0 {
            0.0
        } else {
            or(self.s.no_gold, 0.0) + 1.0
        });
        tier
    }
    pub fn make_hunt_pack(&self, rid: &str, tier: f64) -> Pack {
        let hunt = self
            .s
            .hunt_targets
            .as_ref()
            .and_then(|h| h.get(rid).cloned())
            .filter(|s| !s.is_empty())
            .unwrap_or_default();
        Pack {
            region: rid.into(),
            raid: Some(false),
            tier,
            hunt: Some(hunt),
        }
    }
    fn should_auto_open(&self, pk: &Pack) -> bool {
        if pk.raid == Some(true) || !self.s.auto_open_on {
            return false;
        }
        self.rune_lv("auto_open") >= 1.0 && or(Some(pk.tier), 0.0) <= 1.0
    }

    // ---------- 结队 ----------
    pub fn award_mob_xp(&mut self, uid: Uid, amount: f64) {
        if !self.b().mob_xp_on {
            return;
        }
        let (lv_max, base, step) = (
            self.b().mob_lv_max,
            self.b().mob_xp_base,
            self.b().mob_xp_step,
        );
        let Some(m) = self.mob_ref(uid) else { return };
        if amount == 0.0 || amount.is_nan() || m.lv >= lv_max {
            return;
        }
        let gain = max(1.0, round(amount * self.rune_k("legion_xp")));
        let old_lv = m.lv;
        let old_hp = self.mob_max(m).hp;
        let need = |lv: f64| {
            if lv >= lv_max {
                f64::INFINITY
            } else {
                base + step * (lv - 1.0)
            }
        };
        let m = self.mob_mut(uid).unwrap();
        m.xp += gain;
        while m.xp >= need(m.lv) {
            m.xp -= need(m.lv);
            m.lv += 1.0;
        }
        if m.lv == lv_max {
            m.xp = 0.0;
        }
        if m.lv != old_lv {
            let lv = m.lv;
            let m = self.mob_ref(uid).unwrap();
            let mx = self.mob_max(m).hp;
            let m = self.mob_mut(uid).unwrap();
            if m.revive <= 0.0 {
                m.hp = min(mx, m.hp + mx - old_hp);
            }
            self.push_fx(json!({ "type": "levelup", "kind": "mob", "uid": uid, "lv": lv }));
        }
    }
    fn finish_parties(&mut self) {
        let b = self.b().clone_tier();
        let n = self.s.parties.len();
        for pi in 0..n {
            let vs: Vec<usize> = self.s.parties[pi]
                .vids
                .iter()
                .filter_map(|id| self.s.visitors.iter().position(|v| v.id == *id))
                .collect();
            if vs.iter().any(|&i| !self.s.visitors[i].done) {
                continue;
            }
            self.s.parties[pi].done = true;
            let p = self.s.parties[pi].clone();
            let esc: Vec<usize> = vs
                .iter()
                .copied()
                .filter(|&i| self.s.visitors[i].end.as_deref() == Some("escaped"))
                .collect();
            let clear_s = max(0.5, self.s.time - or(Some(p.spawn_at), self.s.time));
            let mut got_pack = 0.0;
            let xp = if esc.is_empty() {
                self.b().mob_xp_stop
            } else {
                self.b().mob_xp_defense
            };
            for &u in &p.defenders {
                self.award_mob_xp(u, xp);
            }
            let held_sum = |g: &Game| {
                vs.iter()
                    .fold(0.0, |a, &i| a + or(g.s.visitors[i].held, 0.0))
            };
            if !esc.is_empty() {
                self.s.parties_lost += 1.0;
                if !p.is_raid {
                    self.s.streak = Some(0.0);
                    self.s.heat_run = Some(0.0);
                    if self.s.auto_heat != Some(false) && p.region == self.s.region {
                        let h = self.heat_of(&self.s.region);
                        self.set_heat(h - 1.0, true);
                    }
                }
                let lost = held_sum(self);
                self.push_fx(json!({ "type": "party_lost", "id": p.id, "raid": p.is_raid, "n": esc.len(), "lost": lost }));
            } else {
                self.s.parties_stopped += 1.0;
                let held = held_sum(self);
                if held > 0.0 {
                    self.s.magic += held;
                    self.s.total_magic += held;
                    let t = self.s.time;
                    self.s.recent.push(crate::state::Recent { t, m: held });
                    for &i in &vs {
                        let v = &mut self.s.visitors[i];
                        v.gained = or(Some(v.gained), 0.0) + or(v.held, 0.0);
                    }
                }
                let gained = vs.iter().fold(0.0, |a, &i| a + self.s.visitors[i].gained);
                self.push_fx(json!({ "type": "party_stop", "id": p.id, "raid": p.is_raid, "gained": gained, "held": held }));
                if p.is_raid {
                    self.raid_won(&p.region);
                } else {
                    self.s.streak = Some(or(self.s.streak, 0.0) + 1.0);
                    let si = self.stops_in(&p.region) + 1.0;
                    self.s
                        .stops_in
                        .get_or_insert_with(Default::default)
                        .insert(p.region.clone(), si);
                    let rid = self.s.region.clone();
                    if p.region == rid
                        && (self.s.auto_heat != Some(false)
                            || self.heat_of(&rid) == self.heat_max_of(&rid))
                    {
                        self.s.heat_run = Some(or(self.s.heat_run, 0.0) + 1.0);
                        if self.s.heat_run.unwrap() >= self.b().heat_auto_run {
                            if self.s.auto_heat != Some(false) {
                                let h = self.heat_of(&rid);
                                self.set_heat(h + 1.0, true);
                            } else if self.heat_max_of(&rid) < self.heat_cap_of(&rid) {
                                let was = self.heat_max_of(&rid);
                                self.s
                                    .heat_max
                                    .get_or_insert_with(Default::default)
                                    .insert(rid.clone(), was + 1.0);
                                self.s.heat_run = Some(0.0);
                                self.push_fx(
                                    json!({ "type": "heat_open", "region": rid, "n": was + 1.0 }),
                                );
                                self.heat_rewards(&rid, was, was + 1.0);
                            }
                        }
                    }
                    let mut drop_tier: Option<f64> = None;
                    if p.treasure {
                        self.s.pack_up = Some(true);
                        self.push_fx(json!({ "type": "pack_up", "region": p.region }));
                    }
                    let pt = self
                        .s
                        .pack_t
                        .get_or_insert_with(Default::default)
                        .get(&p.region)
                        .copied()
                        .unwrap_or(0.0);
                    if pt <= 0.0 {
                        let mut t = self.roll_tier(&vs);
                        if self.s.pack_up == Some(true) {
                            t = max(2.0, t);
                            self.s.pack_up = Some(false);
                        }
                        drop_tier = Some(t);
                        let cd = self.pack_cd_of(&p.region);
                        self.s.pack_t.as_mut().unwrap().insert(p.region.clone(), cd);
                    }
                    if let Some(t) = drop_tier {
                        let pk = self.make_hunt_pack(&p.region, t);
                        let cap = self.pack_cap();
                        if self.should_auto_open(&pk) {
                            self.s.packs_got += 1.0;
                            got_pack = 1.0;
                            let res = self.open_single_pack(&pk, true);
                            self.push_fx(json!({ "type": "pack_auto", "region": p.region, "tier": t, "treasure": p.treasure, "got": res["got"], "scrapped": res["scrapped"] }));
                        } else if (self.s.packs.len() as f64)
                            < cap + if p.treasure { 4.0 } else { 0.0 }
                        {
                            self.s.packs.push(pk);
                            self.s.packs_got += 1.0;
                            got_pack = 1.0;
                            self.push_fx(json!({ "type": "pack_drop", "region": p.region, "tier": t, "treasure": p.treasure }));
                        } else {
                            self.s.packs_lost = Some(or(self.s.packs_lost, 0.0) + 1.0);
                            self.push_fx(json!({ "type": "pack_lost", "region": p.region, "tier": t, "treasure": p.treasure }));
                        }
                    }
                }
            }
            if !p.is_raid {
                let t = self.s.time;
                self.s.recent_parties.push(RecentParty {
                    t,
                    ok: esc.is_empty(),
                    packs: got_pack,
                    clear_s,
                });
            }
            if p.is_raid {
                self.s.raid = None;
                if !esc.is_empty() {
                    let r = self.b().raid_retry_s;
                    self.s.raid_cd.insert(p.region.clone(), r);
                }
            }
        }
        let _ = b;
        self.s.parties.retain(|p| !p.done);
        let live: Vec<Uid> = self.s.parties.iter().map(|p| p.id).collect();
        self.s
            .visitors
            .retain(|v| !v.done || live.contains(&v.party));
    }
    pub fn raid_won(&mut self, rid: &str) {
        if !self.s.cleared.iter().any(|x| x == rid) {
            self.s.cleared.push(rid.into());
            self.s.souls = Some(or(self.s.souls, 0.0) + or(self.b().raid_souls, 0.0));
            let next = self
                .db
                .c
                .regions
                .iter()
                .find(|r| r.unlock.as_deref() == Some(rid))
                .map(|r| r.id.clone());
            if let Some(n) = next {
                if !self.s.open.contains(&n) {
                    self.s.open.push(n.clone());
                    self.push_fx(json!({ "type": "region_open", "id": n }));
                }
            }
        }
        if (self.s.packs.len() as f64) < self.pack_cap() + 4.0 {
            self.s.packs.push(Pack {
                region: rid.into(),
                raid: Some(true),
                tier: 2.0,
                hunt: None,
            });
            self.s.packs_got += 1.0;
        } else {
            self.s.packs_lost = Some(or(self.s.packs_lost, 0.0) + 1.0);
            self.push_fx(json!({ "type": "pack_lost", "region": rid, "tier": 2, "raid": true }));
        }
        let cd = self.b().raid_cd_s;
        self.s.raid_cd.insert(rid.into(), cd);
        self.push_fx(json!({ "type": "raid_win", "region": rid }));
    }

    // ---------- 时钟 ----------
    pub fn magic_per_sec(&self) -> f64 {
        self.s.recent.iter().fold(0.0, |a, x| a + x.m) / max(5.0, min(30.0, self.s.time))
    }
    pub fn packs_per_min(&self) -> f64 {
        let win = max(10.0, min(60.0, self.s.time));
        let packs = self.s.recent_parties.iter().fold(0.0, |a, x| a + x.packs);
        r2(packs * 60.0 / win)
    }
    /// 近一分钟拦下的比例（百分数，取整）。
    pub fn stop_rate(&self) -> f64 {
        let rp = &self.s.recent_parties;
        let stopped = rp.iter().filter(|x| x.ok).count() as f64;
        if rp.is_empty() {
            100.0
        } else {
            round(stopped / rp.len() as f64 * 100.0)
        }
    }
    fn sync_bodies(&mut self) {
        if !self.b().mob_roster {
            return;
        }
        todo!("部队（mob_roster）现在的数据没开，开了再写")
    }
    fn feat_cond(&self, c: &crate::data::FeatCond) -> bool {
        if c.time.is_some_and(|t| self.s.time < t) {
            return false;
        }
        if c.packs.is_some_and(|p| self.s.packs_got < p) {
            return false;
        }
        if c.gold.is_some_and(|g| self.s.total_magic < g) {
            return false;
        }
        if let Some(r) = c.region.as_ref().filter(|r| !r.is_empty()) {
            if !self.s.open.contains(r) {
                return false;
            }
        }
        if let Some((r, n)) = &c.heat {
            if self.heat_max_of(r) < *n {
                return false;
            }
        }
        if let Some(r) = c.rune.as_ref().filter(|r| !r.is_empty()) {
            if self.node_lv(r) <= 0.0 {
                return false;
            }
        }
        true
    }
    pub fn check_feats(&mut self, quiet: bool) {
        let db = self.db.clone();
        self.s.feats.get_or_insert_with(Default::default);
        for (id, c) in &db.c.feats {
            let on = self
                .s
                .feats
                .as_ref()
                .unwrap()
                .get(id)
                .is_some_and(|&x| x != 0.0);
            if !on && self.feat_cond(c) {
                self.s.feats.as_mut().unwrap().insert(id.clone(), 1.0);
                if !quiet {
                    self.push_fx(json!({ "type": "feat", "id": id }));
                }
            }
        }
    }
    pub fn feat_open(&self, id: &str) -> bool {
        !self.db.c.feats.contains_key(id)
            || self
                .s
                .feats
                .as_ref()
                .and_then(|f| f.get(id))
                .is_some_and(|&x| x != 0.0)
    }
    pub fn auto_on(&self, id: &str) -> bool {
        self.unlocked(id)
            && !self
                .s
                .auto_off
                .as_ref()
                .and_then(|m| m.get(id))
                .copied()
                .unwrap_or(false)
    }

    /// 走一步（局内秒）。
    pub fn step(&mut self, dt: f64) {
        let t = self.s.time + dt;
        self.s.time = t;
        while self.s.recent.first().is_some_and(|x| t - x.t > 30.0) {
            self.s.recent.remove(0);
        }
        while self
            .s
            .recent_parties
            .first()
            .is_some_and(|x| t - x.t > 60.0)
        {
            self.s.recent_parties.remove(0);
        }
        let mps = self.magic_per_sec();
        self.s.mps_avg = if t < 60.0 {
            mps
        } else {
            self.s.mps_avg * (1.0 - dt / 120.0) + mps * (dt / 120.0)
        };
        let ppm = self.packs_per_min();
        self.s.packs_per_min_avg = if t < 60.0 {
            ppm
        } else {
            or(Some(self.s.packs_per_min_avg), ppm) * (1.0 - dt / 120.0) + ppm * (dt / 120.0)
        };
        let rid = self.s.region.clone();
        let first = nn(self.b().pack_first_s, 20.0);
        let pt = self.s.pack_t.get_or_insert_with(Default::default);
        let cur = *pt.entry(rid.clone()).or_insert(first);
        if cur > 0.0 {
            pt.insert(rid.clone(), cur - dt);
        }
        for (_, v) in self.s.raid_cd.iter_mut() {
            if *v > 0.0 {
                *v -= dt;
            }
        }
        self.s.spawn_t -= dt;
        let crowded = self
            .s
            .visitors
            .iter()
            .filter(|v| !v.done && v.fi == 0)
            .count()
            >= 6;
        if self.s.spawn_t <= 0.0
            && self.s.raid.is_none()
            && (self.s.parties.len() as f64) < self.b().max_parties
            && !crowded
        {
            let pid = self.spawn_party(false);
            let n = self
                .s
                .parties
                .iter()
                .find(|p| p.id == pid)
                .unwrap()
                .vids
                .len() as f64;
            let cap = or(self.db.region(&rid).flow_cap, 180.0);
            self.s.spawn_t = max(self.b().party_gap_s, n * 60.0 / cap);
        }
        self.sync_bodies();
        for fi in (0..self.s.floors.len()).rev() {
            self.tick_floor(fi, dt);
        }
        // 连锁外面写的（持续伤害、出手）在这里查一次档
        self.settle_bands();
        self.cast_skills(dt);
        self.finish_parties();
        self.s.feat_t = Some(nn(self.s.feat_t, 0.0) - dt);
        if self.s.feat_t.unwrap() <= 0.0 {
            self.s.feat_t = Some(1.0);
            self.check_feats(false);
        }
        self.s.auto_t = Some(nn(self.s.auto_t, 0.0) - dt);
        if self.s.auto_t.unwrap() <= 0.0 {
            self.s.auto_t = Some(nn(self.b().auto_every_s, 15.0));
            self.auto_run();
        }
    }
}

struct TierB {
    w: Vec<f64>,
    cap: f64,
    boost: f64,
    streak_n: f64,
    streak_boost: f64,
    pity_wood: f64,
    pity_gold: f64,
}
trait CloneTier {
    fn clone_tier(&self) -> TierB;
}
impl CloneTier for crate::balance::Balance {
    fn clone_tier(&self) -> TierB {
        TierB {
            w: self.pack_tier_w.clone().unwrap_or_default(),
            cap: self.pack_tier_boost_cap,
            boost: self.pack_tier_boost,
            streak_n: self.pack_streak_n,
            streak_boost: self.pack_streak_boost,
            pity_wood: self.pack_pity_wood,
            pity_gold: self.pack_pity_gold,
        }
    }
}
