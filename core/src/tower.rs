//! 整座塔：来客、刷队、每一步、结队、悬赏、宝箱等级、功能开关。照 engine.js 的“来客”“时钟”几段写回。

use crate::fight::at;
use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::id::{Id, IdMapExt};
use crate::state::{Pack, Party, RecentParty, Status, Uid, Visitor};
use crate::util::pow;
use crate::util::{max, min, nn, or, r2, round};
use serde_json::json;

/// 天赋解锁的自动化（设置页能关）。
pub const AUTO_FEATS: [&str; 4] = ["auto_merge", "auto_socket", "auto_raid", "auto_region"];

impl Game {
    /// JS 的 wpick：按第三项的权重抽一个，返回下标。
    pub fn wpick(&mut self, w: &[Fx]) -> usize {
        let tot: Fx = w.iter().fold(Fx::ZERO, |a, x| a + x);
        let mut r = self.rand() * tot;
        for (i, x) in w.iter().enumerate() {
            r -= x;
            if r <= Fx::ZERO {
                return i;
            }
        }
        w.len() - 1
    }
    /// 最高一档：档位倍数表有几格。
    pub fn tier_top(&self) -> Fx {
        let n = self.b().tier_hp.as_ref().map_or(1, |l| l.len().max(1));
        Fx::from(n - 1)
    }
    /// 区内最多几步：最高一档的最后一区不封顶。
    pub fn heat_cap_of(&self, rid: &str) -> Fx {
        if self.tier() >= self.tier_top() && self.db.c.regions.last().is_some_and(|r| r.id == rid) {
            Fx::MAX
        } else {
            self.b().heat_cap
        }
    }
    pub fn stops_in(&self, rid: &str) -> Fx {
        self.s
            .stops_in
            .as_ref()
            .and_then(|m| m.at(rid).copied())
            .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO))
    }
    pub fn pack_cap(&self) -> Fx {
        self.b().pack_cap + self.stat_sum(id!("pack_stash"))
    }
    pub fn pack_cd_of(&self, rid: &str) -> Fx {
        round(self.db.region(rid).pack_cd / (Fx::ONE + self.stat_sum(id!("drop_rate"))))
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
    pub(crate) fn make_visitor(
        &mut self,
        kind_id: &str,
        x: Fx,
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
        let elite = !is_raid && self.rand() < min(fx(0.45), b.elite_p * (Fx::ONE + bb));
        let rar = if leader {
            nn(b.rar_unique, fx(3.0))
        } else if !is_raid && r.id != "village" {
            let weights = [fx(60.), fx(30.), fx(8.), fx(1.7), fx(0.28), fx(0.02)];
            Fx::from(self.wpick(&weights[..(4 + self.tier().to_usize()).min(6)]))
        } else if elite {
            let w = b
                .elite_rar_w
                .clone()
                .unwrap_or_else(|| vec![Fx::ZERO, Fx::ONE]);
            Fx::from(self.wpick(&w))
        } else {
            Fx::ZERO
        };
        let jit = b.visitor_jitter;
        let rm = crate::visitors::unit_scale(rar);
        let s = r.scale * or(Some(x), Fx::ONE) * self.step_mult(&r.id, h, false) * rm;
        let mut traits: Vec<Id> = if r.no_traits {
            vec![]
        } else {
            k.traits.clone()
        };
        if !is_raid && !r.no_traits && self.rand() < b.extra_trait_p {
            let pool: Vec<Id> = b
                .extra_traits
                .clone()
                .unwrap_or_default()
                .into_iter()
                .filter(|t| !traits.contains(t))
                .collect();
            if !pool.is_empty() {
                let i = self.below(pool.len());
                traits.push(pool[i]);
            }
        }
        let hp = round(k.hp * s * (Fx::ONE + (self.rand() * fx(2.0) - Fx::ONE) * jit));
        let sp_raw = round(k.sp * s * (Fx::ONE + (self.rand() * fx(2.0) - Fx::ONE) * jit));
        let sp = if traits.iter().any(|t| t == "brave") {
            round(sp_raw * or(b.brave_sp, fx(1.5)))
        } else {
            sp_raw
        };
        let id = self.s.vid_seq;
        self.s.vid_seq += 1;
        let nm = if rar != Fx::ZERO {
            Some(Fx::from(self.below(10000)))
        } else {
            Some(Fx::from(
                id.wrapping_mul(7919).wrapping_add(self.s.seed) % 10000,
            ))
        };
        let atk = max(
            Fx::ONE,
            round(k.atk * s * (Fx::ONE + (self.rand() * fx(2.0) - Fx::ONE) * jit)),
        );
        let bounty = round(
            r.bounty
                * or(k.bounty_x, Fx::ONE)
                * if is_raid { fx(3.0) } else { Fx::ONE }
                * self.step_mult(&r.id, h, true)
                * (Fx::ONE + bb * fx(0.5))
                * if elite { b.elite_gold } else { Fx::ONE }
                * (Fx::ONE + (self.rand() * fx(2.0) - Fx::ONE) * jit),
        );
        Visitor {
            lines: self.individual_lines(id, rar),
            ilvl: self.ilvl_at(Some(&r.id), is_raid),
            persona: crate::visitors::persona(self.s.seed, id),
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
            armor: Fx::ZERO,
            armor_pct: or(Some(at(&b.armor_pct, or(k.armor, Fx::ZERO))), Fx::ZERO),
            traits,
            bounty,
            st: {
                let mut st = Status::default();
                st.flag(crate::state::tag::LADEN, k.laden || treasure);
                st
            },
            state: "walk".into(),
            atk_t: k.aspd * fx(0.5),
            tick_t: b.tick_s,
            rank: Some(if elite || leader || is_raid {
                fx(2.0)
            } else {
                k.rank.unwrap_or(Fx::ONE)
            }),
            ..Default::default()
        }
    }
    // 独立演示存档。只布置初始遭遇，之后走普通战斗和结算。
    #[cfg(feature = "card-lab")]
    pub fn seed_encounter(&mut self) -> bool {
        if !self.s.visitors.is_empty() || self.capture_open() || self.s.kills != Fx::ZERO {
            return false;
        }
        for region in [
            self.b().capture_unlock.clone(),
            self.b().leader_unlock.clone(),
        ]
        .into_iter()
        .flatten()
        {
            if !self.s.open.iter().any(|r| r == &region) {
                self.s.open.push(region.into());
            }
        }
        for node in ["capture", "recruit"] {
            self.s.runes.insert(node.into(), Fx::ONE);
        }
        self.s.jail_filter = 6;
        self.s.magic += fx(5000.);
        let pid = self.s.pid_seq;
        self.s.pid_seq += 1;
        let mut party = Party {
            id: pid,
            region: self.s.region,
            defenders: self.garrison(),
            contract: false,
            stream: false,
            treasure: false,
            is_raid: false,
            done: false,
            vids: vec![],
            spawn_at: self.s.time,
        };
        for (kind, leader) in [("novice", false), ("knight", true)] {
            let mut v = self.make_visitor(kind, Fx::ONE, false, pid, leader, false);
            v.sp = v.sp_max / fx(3.);
            if leader {
                // 生命和意志都低于一半：先耗尽哪一项都能降服，随机词条改变不了样本的走向。
                v.hp = v.hp_max * fx(0.45);
                v.sp = v.sp_max / fx(6.);
                v.progress = fx(-0.8);
            }
            party.vids.push(v.id);
            self.s.visitors.push(v);
        }
        self.s.parties.push(party);
        self.reband_all();
        true
    }
    pub fn spawn_party(&mut self, is_raid: bool) -> Uid {
        self.spawn_group(is_raid, false)
    }
    fn spawn_group(&mut self, is_raid: bool, stream: bool) -> Uid {
        let db = self.db.clone();
        let b = &db.c.balance;
        let r = db.region(&self.s.region);
        let members: Vec<(Id, Fx, bool)> = if is_raid {
            r.raid
                .iter()
                .map(|m| (m.kind, nn(m.x, Fx::NAN), m.leader))
                .collect()
        } else {
            let span = (r.party[1] - r.party[0] + Fx::ONE).to_usize();
            let n = r.party[0]
                + Fx::from(self.below(span))
                + (self.heat_of(&r.id) / or(b.party_heat_step, fx(1e9))).floor();
            let n = if stream {
                // 以人数为口径，散客约占六成。固定小队只占一次生成机会。
                let team = n.to_usize().clamp(2, 4);
                let solo =
                    self.rand() < fx(1.5) * Fx::from(team) / (Fx::ONE + fx(1.5) * Fx::from(team));
                let free = 6usize
                    .saturating_sub(
                        self.s
                            .visitors
                            .iter()
                            .filter(|v| !v.done && v.fi == 0)
                            .count(),
                    )
                    .min(
                        12usize.saturating_sub(self.s.visitors.iter().filter(|v| !v.done).count()),
                    );
                Fx::from(if solo { 1usize } else { team.min(free).max(1) })
            } else {
                n
            };
            let kinds = self.kinds_of(&r.id);
            (0..(n).to_usize())
                .map(|_| (kinds[self.below(kinds.len())], Fx::ONE, false))
                .collect()
        };
        let treasure =
            !is_raid && self.rand() < min(fx(0.3), b.treasure_p * (Fx::ONE + self.bounty_bonus()));
        let pid = self.s.pid_seq;
        self.s.pid_seq += 1;
        let mut p = Party {
            contract: false,
            stream,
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
            v.solo = members.len() == 1;
            if !is_raid
                && v.rar >= fx(3.)
                && self
                    .s
                    .visitors
                    .iter()
                    .any(|other| other.party == pid && other.rar >= fx(3.))
            {
                self.set_quality(&mut v, fx(2.));
            }
            self.st("spawn", Fx::ONE);
            self.st("spawnhp", v.hp_max);
            self.st("spawnsp", v.sp_max);
            v.progress = -Fx::from(i) * fx(0.22);
            p.vids.push(v.id);
            self.s.visitors.push(v);
            self.reband(self.s.visitors.len() - 1);
        }
        let n = p.vids.len();
        if stream {
            self.register_people(&p);
        }
        self.s.parties.push(p);
        self.push_fx(
            json!({ "type": "party", "id": pid, "raid": is_raid, "n": n, "treasure": treasure }),
        );
        pid
    }

    // ---------- 悬赏 ----------
    pub fn set_heat(&mut self, n: Fx, auto: bool) -> bool {
        if self.contract_active() {
            return false;
        }
        self.s.heat.get_or_insert_with(Default::default);
        self.s.heat_max.get_or_insert_with(Default::default);
        let rid = self.s.region.clone();
        let top = if auto {
            self.heat_cap_of(&rid)
        } else {
            self.heat_max_of(&rid)
        };
        let v = max(Fx::ZERO, min(top, n));
        if v == self.heat_of(&rid) {
            return false;
        }
        self.s.heat.as_mut().unwrap().insert(rid.clone(), v);
        self.s.heat_run = Some(Fx::ZERO);
        self.push_fx(json!({ "type": "heat", "region": rid, "n": v, "auto": auto }));
        if v > self.heat_max_of(&rid) {
            let was = self.heat_max_of(&rid);
            self.s.heat_max.as_mut().unwrap().insert(rid.clone(), v);
            self.push_fx(json!({ "type": "heat_open", "region": rid, "n": v }));
            self.heat_rewards(&rid, was, v);
        }
        true
    }
    pub fn ladder_at(&self, rid: &str, lv: Fx) -> Option<String> {
        let b = self.b();
        let tab = b.heat_rewards.clone().unwrap_or_default();
        let last =
            self.tier() >= self.tier_top() && self.db.c.regions.last().is_some_and(|r| r.id == rid);
        let mut k = tab.get(&format!("{lv}")).cloned().filter(|s| !s.is_empty());
        if k.is_none() && last && lv > b.heat_cap {
            k = match &b.heat_endless {
                Some(e) => e
                    .get(((lv - b.heat_cap - Fx::ONE) % Fx::from(e.len())).to_usize())
                    .cloned(),
                None => {
                    if lv % fx(2.0) == Fx::ZERO {
                        Some(
                            if (lv / fx(2.0)) % fx(2.0) != Fx::ZERO {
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
            .map(|x| x.parse::<Fx>().unwrap_or(Fx::NAN))
            .fold(Fx::ZERO, max);
        let every = or(b.heat_step_every, fx(2.0));
        if k.is_none() && !last && lv > top && lv <= b.heat_cap && (lv - top) % every == Fx::ZERO {
            if let Some(e) = &b.heat_endless {
                k = e
                    .get((((lv - top) / every - Fx::ONE) % Fx::from(e.len())).to_usize())
                    .cloned();
            }
        }
        k.filter(|s| !s.is_empty())
    }
    fn heat_rewards(&mut self, rid: &str, from: Fx, to: Fx) {
        let mut lv = from + Fx::ONE;
        while lv <= to {
            if let Some(k) = self.ladder_at(rid, lv) {
                let key = format!("{rid}:{lv}");
                let ladder = self.s.ladder.get_or_insert_with(Default::default);
                if ladder.get(&key).is_some_and(|s| !s.is_empty()) {
                    lv += Fx::ONE;
                    continue;
                }
                ladder.insert(key, k.clone());
                let mut got = json!({ "kind": k });
                match k.as_str() {
                    "chest" => {
                        self.s.packs.push(Pack {
                            source: None,
                            region: rid.into(),
                            raid: None,
                            tier: fx(3.0),
                            hunt: None,
                            camp: None,
                        });
                        self.s.packs_got += Fx::ONE;
                    }
                    "boss_pt" => {
                        self.s.boss_pt_bonus = Some(or(self.s.boss_pt_bonus, Fx::ZERO) + Fx::ONE)
                    }
                    "soul" => {
                        self.s.souls =
                            Some(or(self.s.souls, Fx::ZERO) + or(self.b().ladder_souls, fx(2.0)))
                    }
                    "skill" => {
                        let left: Vec<Id> = self
                            .db
                            .c
                            .skills
                            .iter()
                            .map(|x| x.id)
                            .filter(|id| !self.s.skills.contains(id))
                            .collect();
                        if !left.is_empty() {
                            let id = left[self.below(left.len())];
                            self.s.skills.push(id);
                            got["id"] = json!(id);
                        } else {
                            self.s.packs.push(Pack {
                                source: None,
                                region: rid.into(),
                                raid: None,
                                tier: fx(3.0),
                                hunt: None,
                                camp: None,
                            });
                            self.s.packs_got += Fx::ONE;
                            got["kind"] = json!("chest");
                        }
                    }
                    _ => {}
                }
                self.push_fx(json!({ "type": "ladder", "region": rid, "n": lv, "got": got }));
            }
            lv += Fx::ONE;
        }
    }

    // ---------- 宝箱等级 ----------
    pub fn roll_tier(&mut self, vs: &[usize]) -> Fx {
        let b = self.b().clone_tier();
        let mut w = b.w.clone();
        let good = Fx::from(
            vs.iter()
                .filter(|&&i| {
                    let v = &self.s.visitors[i];
                    let e = v.end.as_deref();
                    e == Some("dual")
                        || e == Some("captured")
                        || (e != Some("escaped") && v.fi >= 1)
                })
                .count(),
        );
        let mut k = min(b.cap, pow(b.boost, good)) * (Fx::ONE + self.stat_sum(id!("pack_luck")));
        if or(self.s.streak, Fx::ZERO) >= b.streak_n {
            k *= b.streak_boost;
        }
        w[2] *= k;
        w[3] *= k;
        let mut tier = Fx::ZERO;
        let mut r = self.rand() * w.iter().fold(Fx::ZERO, |a, x| a + x);
        for (i, x) in w.iter().enumerate() {
            r -= x;
            if r <= Fx::ZERO {
                tier = Fx::from(i);
                break;
            }
        }
        if or(self.s.wood_run, Fx::ZERO) >= b.pity_wood && tier == Fx::ZERO {
            tier = Fx::ONE;
        }
        if or(self.s.no_gold, Fx::ZERO) >= b.pity_gold {
            tier = fx(3.0);
        }
        self.s.wood_run = Some(if tier == Fx::ZERO {
            or(self.s.wood_run, Fx::ZERO) + Fx::ONE
        } else {
            Fx::ZERO
        });
        self.s.no_gold = Some(if tier == fx(3.0) {
            Fx::ZERO
        } else {
            or(self.s.no_gold, Fx::ZERO) + Fx::ONE
        });
        tier
    }
    pub fn make_hunt_pack(&self, rid: &str, tier: Fx) -> Pack {
        let hunt = self
            .s
            .hunt_targets
            .as_ref()
            .and_then(|h| h.get(rid).cloned())
            .filter(|s| !s.is_empty())
            .unwrap_or_default();
        Pack {
            source: None,
            region: rid.into(),
            raid: Some(false),
            tier,
            hunt: Some(hunt),
            camp: self.camp_of(rid),
        }
    }

    // ---------- 营地 ----------
    /// 本区选的营地；没选或营地表里没有就是 None（用地区自己的职业和掉落）。
    pub fn camp_of(&self, rid: &str) -> Option<Id> {
        let c = self.s.camp.as_ref().and_then(|m| m.at(rid).copied())?;
        self.db
            .region(rid)
            .camps
            .iter()
            .any(|x| x.id == c)
            .then_some(c)
    }
    fn camp_def(&self, rid: &str, cid: Option<Id>) -> Option<&crate::data::Camp> {
        let c = cid?;
        self.db.region(rid).camps.iter().find(|x| x.id == c)
    }
    pub fn kinds_of(&self, rid: &str) -> Vec<Id> {
        match self.camp_def(rid, self.camp_of(rid)) {
            Some(c) if !c.kinds.is_empty() => c.kinds.clone(),
            _ => self.db.region(rid).kinds.clone(),
        }
    }
    /// 开箱的池子：本区（或营地）的几样特色，权重乘 `spec_w`，加上各区都掉的公共池。
    pub fn pool_in(&self, rid: &str, cid: Option<Id>) -> Vec<(Id, Option<Id>, Fx)> {
        let spec = match self.camp_def(rid, cid) {
            Some(c) if !c.pool.is_empty() => c.pool.clone(),
            _ => self.db.region(rid).pool.clone(),
        };
        let k = nn(self.b().spec_w, Fx::ONE);
        let mut out: Vec<(Id, Option<Id>, Fx)> = spec
            .iter()
            .map(|e| (e.0, e.1, if e.0 == "soul" { e.2 } else { e.2 * k }))
            .collect();
        let here = self.region_idx(rid);
        for e in &self.db.c.drop_common {
            // 有的东西到了某个地区才开始掉
            let from = e.1.and_then(|id| match e.0.as_str() {
                "item" => self.db.item(id).drop_from,
                "mob" => self.db.mob(id).drop_from,
                _ => None,
            });
            if from.is_some_and(|r| self.region_idx(&r) > here) {
                continue;
            }
            if !spec.iter().any(|s| s.0 == e.0 && s.1 == e.1) {
                out.push(e.clone());
            }
        }
        out
    }
    pub fn camp_open(&self, rid: &str, cid: Id) -> bool {
        self.camp_def(rid, Some(cid))
            .is_some_and(|c| c.open.is_none_or(|n| self.heat_max_of(rid) >= n))
    }
    pub fn set_camp(&mut self, cid: &str) -> bool {
        let rid = self.s.region;
        let c: Id = cid.into();
        if !self.camp_open(&rid, c) || self.camp_of(&rid) == Some(c) {
            return false;
        }
        self.s
            .camp
            .get_or_insert_with(Default::default)
            .insert(rid, c);
        self.push_fx(json!({ "type": "camp", "region": rid, "id": c }));
        true
    }
    fn should_auto_open(&self, pk: &Pack) -> bool {
        if pk.raid == Some(true) || !self.s.auto_open_on || self.away {
            return false;
        }
        // 第一级开普通、精良宝箱，第二级连稀有宝箱也开。传说宝箱和讨伐箱留给手开，离线不开。
        let lv = self.rune_lv(id!("auto_open"));
        let top = if lv >= fx(2.0) { fx(2.0) } else { Fx::ONE };
        lv >= Fx::ONE && or(Some(pk.tier), Fx::ZERO) <= top
    }

    // ---------- 结队 ----------
    pub fn award_mob_xp(&mut self, uid: Uid, amount: Fx) {
        if !self.b().mob_xp_on {
            return;
        }
        let (lv_max, base, step) = (
            self.b().mob_lv_max,
            self.b().mob_xp_base,
            self.b().mob_xp_step,
        );
        let Some(m) = self.mob_ref(uid) else { return };
        if amount == Fx::ZERO || amount.is_nan() || m.lv >= lv_max {
            return;
        }
        let gain = max(Fx::ONE, round(amount * self.rune_k(id!("legion_xp"))));
        let old_lv = m.lv;
        let old_hp = self.mob_max(m).hp;
        let need = |lv: Fx| {
            if lv >= lv_max {
                Fx::MAX
            } else {
                base + step * (lv - Fx::ONE)
            }
        };
        let m = self.mob_mut(uid).unwrap();
        m.xp += gain;
        while m.xp >= need(m.lv) {
            m.xp -= need(m.lv);
            m.lv += Fx::ONE;
        }
        if m.lv == lv_max {
            m.xp = Fx::ZERO;
        }
        if m.lv != old_lv {
            let lv = m.lv;
            let m = self.mob_ref(uid).unwrap();
            let mx = self.mob_max(m).hp;
            let m = self.mob_mut(uid).unwrap();
            if m.revive <= Fx::ZERO {
                m.hp = min(mx, m.hp + mx - old_hp);
            }
            self.push_fx(json!({ "type": "levelup", "kind": "mob", "uid": uid, "lv": lv }));
        }
    }
    fn defense_result(&mut self, p: &Party, total: usize, lost: usize, held: Fx, gained: Fx) {
        let xp = if lost == 0 {
            self.b().mob_xp_stop
        } else {
            self.b().mob_xp_defense
        };
        for &u in &p.defenders {
            self.award_mob_xp(u, xp);
        }
        // 连续几队全员走出去：自动退一阶（01e）
        if !p.is_raid {
            if total > 0 && lost == total {
                let n = or(self.s.lost_run, Fx::ZERO) + Fx::ONE;
                self.s.lost_run = Some(n);
                let need = self.b().lost_runs;
                let rid = p.region.clone();
                if need > Fx::ZERO && n >= need && rid == self.s.region {
                    let h = self.heat_of(&rid);
                    if h > Fx::ZERO {
                        self.set_heat(h - Fx::ONE, false);
                        self.push_fx(
                            json!({ "type": "heat_back", "region": rid, "n": h - Fx::ONE }),
                        );
                    }
                    self.s.lost_run = Some(Fx::ZERO);
                }
            } else {
                self.s.lost_run = Some(Fx::ZERO);
            }
        }
        if lost != 0 {
            self.s.parties_lost += Fx::ONE;
            if !p.is_raid {
                self.s.streak = Some(Fx::ZERO);
                self.s.heat_run = Some(Fx::ZERO);
            }

            self.push_fx(json!({ "type": "party_lost", "id": p.id, "raid": p.is_raid, "n":lost, "lost": held }));
        } else {
            self.s.parties_stopped += Fx::ONE;
            self.push_fx(json!({ "type": "party_stop", "id": p.id, "raid": p.is_raid, "gained": gained, "held": held }));
            if p.is_raid {
                self.raid_won(&p.region);
            } else {
                self.s.streak = Some(or(self.s.streak, Fx::ZERO) + Fx::ONE);
                let si = self.stops_in(&p.region) + Fx::ONE;
                self.s
                    .stops_in
                    .get_or_insert_with(Default::default)
                    .insert(p.region.clone(), si);
                let rid = self.s.region.clone();
                // 难度只手动调（设计者 12-13）：停在已开的最高一级连守几队，开下一级
                if p.region == rid
                    && self.heat_of(&rid) == self.heat_max_of(&rid)
                    && self.heat_max_of(&rid) < self.heat_cap_of(&rid)
                {
                    self.s.heat_run = Some(or(self.s.heat_run, Fx::ZERO) + Fx::ONE);
                    if self.s.heat_run.unwrap() >= self.b().heat_auto_run {
                        let was = self.heat_max_of(&rid);
                        self.s
                            .heat_max
                            .get_or_insert_with(Default::default)
                            .insert(rid.clone(), was + Fx::ONE);
                        self.s.heat_run = Some(Fx::ZERO);
                        self.push_fx(
                            json!({ "type": "heat_open", "region": rid, "n": was + Fx::ONE }),
                        );
                        self.heat_rewards(&rid, was, was + Fx::ONE);
                    }
                }
            }
        }
    }
    fn pay_hunt(&mut self, p: &Party, vs: Vec<usize>, esc: Vec<usize>, clear_s: Fx) {
        let mut got_pack = Fx::ZERO;
        let stopped = Fx::from(vs.len() - esc.len());
        let rate = or(self.db.region(&p.region).flow_cap, fx(180.0));
        // 沿用旧档剩余冷却作进度单位，只有真实结算能推进。
        let credit = stopped * fx(60.0) / rate
            * if esc.is_empty() {
                Fx::ONE
            } else {
                self.b().partial_credit
            };
        let cd = self.pack_cd_of(&p.region);
        let first = nn(self.b().pack_first_s, fx(20.0));
        if self
            .s
            .pack_t
            .as_ref()
            .is_none_or(|m| !m.contains_key(&p.region))
        {
            self.s.short_boxes.push(p.region);
        }
        let left = self
            .s
            .pack_t
            .get_or_insert_with(Default::default)
            .entry(p.region)
            .or_insert(first);
        *left = max(Fx::ZERO, *left);
        *left -= credit;
        let ready = stopped > Fx::ZERO && *left <= Fx::ZERO;
        let carry = if ready { -*left } else { Fx::ZERO };
        if ready {
            *left += cd;
            self.s.short_boxes.retain(|r| *r != p.region);
        }
        if !p.stream && esc.is_empty() && p.treasure {
            self.s.pack_up = Some(true);
            self.push_fx(json!({"type":"pack_up","region":p.region}));
        }
        if !p.stream
            && esc.is_empty()
            && clear_s <= self.b().fast_clear_s.unwrap_or(fx(3.0))
            && p.region == self.s.region
        {
            let delay = max(
                self.b().party_gap_s,
                Fx::from(vs.len()) * fx(60.0) / rate / self.b().flow_boost,
            );
            self.s.spawn_t = min(self.s.spawn_t, max(Fx::ZERO, delay - clear_s));
        }
        // 只按真实拦截记贡献。跨过箱线的这一队按比例保留余量。
        let weights = self.s.contributions.entry(p.region).or_default();
        for &i in &vs {
            let v = &self.s.visitors[i];
            if v.end.as_deref() != Some("escaped") {
                *weights.entry(v.kind).or_default() += (credit - carry) / stopped;
            }
        }
        if ready {
            let (kinds, ws): (Vec<_>, Vec<_>) = weights.drain(..).unzip();
            if carry > Fx::ZERO {
                for &i in &vs {
                    let v = &self.s.visitors[i];
                    if v.end.as_deref() != Some("escaped") {
                        *weights.entry(v.kind).or_default() += carry / stopped;
                    }
                }
            }
            let source = kinds.get(self.wpick(&ws)).copied();
            let mut t = self.roll_tier(&vs);
            if self.s.pack_up == Some(true) {
                t = max(fx(2.0), t);
                self.s.pack_up = Some(false);
            }
            let mut pk = self.make_hunt_pack(&p.region, t);
            pk.source = source;
            let cap = self.pack_cap();
            if self.should_auto_open(&pk) {
                self.s.packs_got += Fx::ONE;
                got_pack = Fx::ONE;
                let res = self.open_single_pack(&pk, true);
                self.push_fx(json!({ "type": "pack_auto", "region": p.region, "tier": t, "treasure": p.treasure, "got": res["got"], "scrapped": res["scrapped"] }));
            } else if Fx::from(self.s.packs.len())
                < cap + if p.treasure { fx(4.0) } else { Fx::ZERO }
            {
                self.s.packs.push(pk);
                self.s.packs_got += Fx::ONE;
                got_pack = Fx::ONE;
                self.push_fx(json!({ "type": "pack_drop", "region": p.region, "tier": t, "treasure": p.treasure }));
            } else if self.away {
                // 离线时装不下的不丢：记成待领
                self.s.pack_pending.push(pk);
                self.s.packs_got += Fx::ONE;
                got_pack = Fx::ONE;
            } else {
                self.s.packs_lost = Some(or(self.s.packs_lost, Fx::ZERO) + Fx::ONE);
                self.push_fx(json!({ "type": "pack_lost", "region": p.region, "tier": t, "treasure": p.treasure }));
            }
        }
        let t = self.s.time;
        self.s.recent_parties.push(RecentParty {
            region: p.region,
            stopped,
            total: Fx::from(vs.len()),
            credit,
            t,
            ok: esc.is_empty(),
            packs: got_pack,
            clear_s,
        });
    }

    fn register_people(&mut self, p: &Party) {
        let region = p.region;
        let tier = self.tier();
        let heat = self.heat_of(&region);
        let sizes = &self.db.region(region).party;
        let total = ((sizes[0] + sizes[1]) / fx(2.)).ceil().to_usize().max(1);
        for &id in &p.vids {
            let pos = self.s.windows.iter().position(|w| {
                w.region == region && w.tier == tier && w.heat == heat && w.order.len() < w.total
            });
            let j = pos.unwrap_or_else(|| {
                self.s.windows.push(crate::state::Defense {
                    region,
                    tier,
                    heat,
                    total,
                    ..Default::default()
                });
                self.s.windows.len() - 1
            });
            let w = &mut self.s.windows[j];
            w.order.push(id);
            w.results.push(None);
            for &u in &p.defenders {
                if !w.defenders.contains(&u) {
                    w.defenders.push(u)
                }
            }
        }
    }
    fn pay_people(&mut self) {
        for i in 0..self.s.visitors.len() {
            let v = &self.s.visitors[i];
            if !v.done || v.paid || v.contract || v.is_raid {
                continue;
            }
            let Some(p) = self
                .s
                .parties
                .iter()
                .find(|p| p.stream && p.id == v.party)
                .cloned()
            else {
                continue;
            };
            let stopped = v.end.as_deref() != Some("escaped");
            for w in &mut self.s.windows {
                if let Some(j) = w.order.iter().position(|&uid| uid == v.id) {
                    w.results[j] = Some(stopped);
                    break;
                }
            }
            let elapsed = max(fx(0.5), self.s.time - p.spawn_at);
            let held = or(v.held, Fx::ZERO);
            self.s.visitors[i].paid = true;
            if stopped {
                if held > Fx::ZERO {
                    self.s.magic += held;
                    self.s.total_magic += held;
                    self.s.recent.push(crate::state::Recent {
                        t: self.s.time,
                        m: held,
                    });
                }
                if self.s.map_open && self.rand() < fx(0.0025) {
                    self.s.maps += 1;
                    self.push_fx(json!({"type":"map_found"}));
                }
            }
            self.pay_hunt(&p, vec![i], if stopped { vec![] } else { vec![i] }, elapsed);
        }
        let tier = self.tier();
        let rid = self.s.region;
        while let Some(j) = self
            .s
            .windows
            .iter()
            .position(|w| w.region == rid && w.tier == tier && w.heat == self.heat_of(&rid))
        {
            let w = &self.s.windows[j];
            if w.results.len() < w.total || w.results.contains(&None) {
                break;
            }
            let w = self.s.windows.remove(j);
            let lost = w.results.iter().filter(|x| **x == Some(false)).count();
            self.defense_result(
                &Party {
                    id: w.order[0],
                    region: rid,
                    defenders: w.defenders,
                    ..Default::default()
                },
                w.total,
                lost,
                Fx::ZERO,
                Fx::ZERO,
            );
        }
    }
    fn finish_parties(&mut self) {
        self.pay_people();
        let b = self.b().clone_tier();
        let n = self.s.parties.len();
        for pi in 0..n {
            let vs: Vec<usize> = self.s.parties[pi]
                .vids
                .iter()
                .filter_map(|id| self.s.visitors.iter().position(|v| v.id == *id))
                .collect();
            if self.s.parties[pi].contract {
                if let Some(&i) = vs
                    .iter()
                    .find(|&&i| self.s.visitors[i].target && self.s.visitors[i].done)
                {
                    self.s.parties[pi].done = true;
                    for j in vs {
                        self.s.visitors[j].done = true;
                    }
                    self.end_contract(i);
                }
                continue;
            }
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
            let clear_s = max(fx(0.5), self.s.time - or(Some(p.spawn_at), self.s.time));
            if p.stream {
                if esc.is_empty() && p.treasure {
                    self.s.pack_up = Some(true);
                }
                continue;
            }
            let held = vs
                .iter()
                .fold(Fx::ZERO, |a, &i| a + or(self.s.visitors[i].held, Fx::ZERO));
            if esc.is_empty() && held > Fx::ZERO {
                self.s.magic += held;
                self.s.total_magic += held;
                self.s.recent.push(crate::state::Recent {
                    t: self.s.time,
                    m: held,
                });
                for &i in &vs {
                    let v = &mut self.s.visitors[i];
                    v.gained = or(Some(v.gained), Fx::ZERO) + or(v.held, Fx::ZERO);
                }
            }
            let gained = vs
                .iter()
                .fold(Fx::ZERO, |a, &i| a + self.s.visitors[i].gained);
            self.defense_result(&p, vs.len(), esc.len(), held, gained);
            if !p.is_raid {
                self.pay_hunt(&p, vs, esc.clone(), clear_s);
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
            // 打退最后一区的勇者小队，开下一档
            let last = self.db.c.regions.last().is_some_and(|r| r.id == rid);
            let t = self.tier();
            if last && t < self.tier_top() && or(self.s.tier_max, Fx::ZERO) <= t {
                self.s.tier_max = Some(t + Fx::ONE);
                self.push_fx(json!({ "type": "tier_open", "n": t + Fx::ONE }));
            }
            self.s.souls = Some(or(self.s.souls, Fx::ZERO) + or(self.b().raid_souls, Fx::ZERO));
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
        if Fx::from(self.s.packs.len()) < self.pack_cap() + fx(4.0) {
            self.s.packs.push(Pack {
                source: None,
                region: rid.into(),
                raid: Some(true),
                tier: fx(2.0),
                hunt: None,
                camp: None,
            });
            self.s.packs_got += Fx::ONE;
        } else {
            self.s.packs_lost = Some(or(self.s.packs_lost, Fx::ZERO) + Fx::ONE);
            self.push_fx(json!({ "type": "pack_lost", "region": rid, "tier": 2, "raid": true }));
        }
        let cd = self.b().raid_cd_s;
        self.s.raid_cd.insert(rid.into(), cd);
        self.push_fx(json!({ "type": "raid_win", "region": rid }));
    }

    // ---------- 时钟 ----------
    pub fn magic_per_sec(&self) -> Fx {
        self.s.recent.iter().fold(Fx::ZERO, |a, x| a + x.m)
            / max(fx(5.0), min(fx(30.0), self.s.time))
    }
    pub fn packs_per_min(&self) -> Fx {
        let win = max(fx(10.0), min(fx(60.0), self.s.time));
        let packs = self
            .s
            .recent_parties
            .iter()
            .fold(Fx::ZERO, |a, x| a + x.packs);
        r2(packs * fx(60.0) / win)
    }
    /// 近一分钟拦下的比例（百分数，取整）。
    pub fn stop_rate(&self) -> Fx {
        let rp = &self.s.recent_parties;
        let stopped = Fx::from(rp.iter().filter(|x| x.ok).count());
        if rp.is_empty() {
            fx(100.0)
        } else {
            round(stopped / Fx::from(rp.len()) * fx(100.0))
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
            if self.node_lv(r) <= Fx::ZERO {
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
                .is_some_and(|&x| x != Fx::ZERO);
            if !on && self.feat_cond(c) {
                self.s.feats.as_mut().unwrap().insert(id.clone(), Fx::ONE);
                if !quiet {
                    self.push_fx(json!({ "type": "feat", "id": id }));
                }
            }
        }
    }
    pub fn feat_open(&self, id: &str) -> bool {
        !self.db.c.feats.has(id)
            || self
                .s
                .feats
                .as_ref()
                .and_then(|f| f.at(id))
                .is_some_and(|&x| x != Fx::ZERO)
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
    pub fn step(&mut self, dt: Fx) {
        self.trace_trim();
        // 待领的宝箱：在线时有空位就补一个进来
        if !self.away
            && !self.s.pack_pending.is_empty()
            && Fx::from(self.s.packs.len()) < self.pack_cap()
        {
            let pk = self.s.pack_pending.remove(0);
            self.s.packs.push(pk);
        }
        let t = self.s.time + dt;
        let beat = self.b().beat_s;
        let before = (self.s.time / beat).floor().to_i64();
        let after = (t / beat).floor().to_i64();
        self.advance_reserve(before, after, dt);
        self.s.time = t;
        while self.s.recent.first().is_some_and(|x| t - x.t > fx(30.0)) {
            self.s.recent.remove(0);
        }
        while self
            .s
            .recent_parties
            .first()
            .is_some_and(|x| t - x.t > fx(60.0))
        {
            self.s.recent_parties.remove(0);
        }
        let mps = self.magic_per_sec();
        self.s.mps_avg = if t < fx(60.0) {
            mps
        } else {
            self.s.mps_avg * (Fx::ONE - dt / fx(120.0)) + mps * (dt / fx(120.0))
        };
        let ppm = self.packs_per_min();
        self.s.packs_per_min_avg = if t < fx(60.0) {
            ppm
        } else {
            or(Some(self.s.packs_per_min_avg), ppm) * (Fx::ONE - dt / fx(120.0))
                + ppm * (dt / fx(120.0))
        };
        let rid = self.s.region.clone();
        for (_, v) in self.s.raid_cd.iter_mut() {
            if *v > Fx::ZERO {
                *v -= dt;
            }
        }
        self.begin_contract();
        // 等整塔换装：不放新队，放人的读秒也停着
        let hold = self.s.preset_wait.is_some();
        if !hold {
            self.s.spawn_t -= dt;
        }
        let crowded = self
            .s
            .visitors
            .iter()
            .filter(|v| !v.done && v.fi == 0)
            .count()
            >= 6;
        if self.s.spawn_t <= Fx::ZERO
            && self.s.raid.is_none()
            && !self.s.contract.as_ref().is_some_and(|c| c.active)
            && self.s.visitors.iter().filter(|v| !v.done).count() < 12
            && self.s.parties.len() < 12
            && !crowded
            && !hold
        {
            let pid = self.spawn_group(false, true);
            let n = Fx::from(
                self.s
                    .parties
                    .iter()
                    .find(|p| p.id == pid)
                    .unwrap()
                    .vids
                    .len(),
            );
            let cap = or(self.db.region(&rid).flow_cap, fx(180.0));
            let quick = self.s.recent_parties.iter().rev().take(4).all(|r| {
                r.region == rid && r.ok && r.clear_s <= self.b().fast_clear_s.unwrap_or(fx(3.))
            });
            let boost = if quick && self.s.recent_parties.len() >= 4 {
                self.b().flow_boost
            } else {
                Fx::ONE
            };
            self.s.spawn_t = n * fx(60.) / cap / boost * (fx(0.85) + self.rand() * fx(0.3));
        }
        self.sync_bodies();
        for fi in (0..self.s.floors.len()).rev() {
            self.tick_floor(fi, dt);
        }
        // 连锁外面写的（持续伤害、出手）在这里查一次档
        self.settle_bands();
        self.cast_skills(dt);
        self.finish_parties();
        self.preset_tick();
        self.s.feat_t = Some(nn(self.s.feat_t, Fx::ZERO) - dt);
        if self.s.feat_t.unwrap() <= Fx::ZERO {
            self.s.feat_t = Some(Fx::ONE);
            self.check_feats(false);
        }
        self.s.auto_t = Some(nn(self.s.auto_t, Fx::ZERO) - dt);
        if self.s.auto_t.unwrap() <= Fx::ZERO {
            self.s.auto_t = Some(nn(self.b().auto_every_s, fx(15.0)));
            self.auto_run();
        }
    }
}

struct TierB {
    w: Vec<Fx>,
    cap: Fx,
    boost: Fx,
    streak_n: Fx,
    streak_boost: Fx,
    pity_wood: Fx,
    pity_gold: Fx,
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

#[cfg(test)]
mod tests {
    use super::*;

    /// 自动开箱：第一级到精良，第二级到稀有；传说、讨伐箱和离线都留着。
    #[test]
    fn auto_open_levels() {
        let mut g = Game::from_json(include_str!("../../content/tower.json"), 7).unwrap();
        let opens = |g: &Game| -> Vec<bool> {
            (0..4)
                .map(|t| {
                    g.should_auto_open(&Pack {
                        tier: fx(t as f64),
                        ..Default::default()
                    })
                })
                .collect()
        };
        assert_eq!(opens(&g), [false; 4]);
        g.s.runes.insert("auto_open_1".into(), Fx::ONE);
        assert_eq!(opens(&g), [true, true, false, false]);
        g.s.runes.insert("auto_open_2".into(), Fx::ONE);
        assert_eq!(opens(&g), [true, true, true, false]);
        let raid = Pack {
            raid: Some(true),
            ..Default::default()
        };
        assert!(!g.should_auto_open(&raid));
        g.away = true;
        assert_eq!(opens(&g), [false; 4]);
    }
}
