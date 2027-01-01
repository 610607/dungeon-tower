//! 给界面的查询：网页换芯以后，界面的 `G.xxx(...)` 里算数的那些走 `Game::query`。
//! 只是查找（按 uid 找东西、在哪一格、读局面里的一个数）的留在网页垫片里，不进这里。
//! 参数照 JS：东西（道具、部下、首领）给整个对象，界面传什么就按什么算；要在局面里认的按 uid 认。
//! 结果里的无穷大、NaN 写成字符串 "Infinity"、"NaN"，垫片读回成数。

use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::id::IdMapExt;
use crate::state::{Boss, Item, Mob, Uid};
use crate::util::{max, min, or, r2, round};

fn nn_or(x: Option<Fx>, d: Fx) -> Fx {
    x.unwrap_or(d)
}
use serde_json::{json, Value};

/// 数：有限的照写，无穷大和 NaN 写成字符串。
pub fn num(x: Fx) -> Value {
    if x.is_finite() {
        json!(x)
    } else if x.is_nan() {
        json!("NaN")
    } else if x > Fx::ZERO {
        json!("Infinity")
    } else {
        json!("-Infinity")
    }
}
fn opt(x: Option<Fx>) -> Value {
    x.map_or(Value::Null, num)
}

impl Game {
    pub fn stat_max(&self, stat: &str) -> Fx {
        self.db.stat_nodes.at(stat).map_or(Fx::ZERO, |ns| {
            ns.iter().fold(Fx::ZERO, |a, &i| a + self.db.c.runes[i].max)
        })
    }
    pub fn boss_souls_need(&self, b: &Boss) -> Fx {
        if b.lv >= self.boss_lv_max() {
            Fx::MAX
        } else {
            b.lv
        }
    }
    pub fn boss_xp_need(&self, b: &Boss) -> Fx {
        or(self.b().boss_xp_lv, fx(25.0)) * b.lv
    }
    pub fn deploy_count(&self) -> usize {
        ["item", "mob", "boss"].iter().fold(0, |n, &k| {
            let f = self.fill_plan(k);
            n + f.len()
                + if k == "boss" {
                    0
                } else {
                    self.upgrade_plan(k, &f).len()
                }
        })
    }
    pub fn dig_cost(&self) -> Option<Fx> {
        let id = self.next_dig_rune()?;
        if self.rune_req_ok(id) && self.rune_open(id) {
            self.rune_cost(id)
        } else {
            None
        }
    }
    pub fn next_ladder(&self, rid: &str) -> Option<(Fx, String)> {
        let hm = self.heat_max_of(rid);
        let end = min(self.heat_cap_of(rid), hm + fx(40.0));
        let mut lv = hm + Fx::ONE;
        while lv <= end {
            if let Some(k) = self.ladder_at(rid, lv) {
                return Some((lv, k));
            }
            lv += Fx::ONE;
        }
        None
    }
    pub fn metrics(&self) -> Value {
        let rp = &self.s.recent_parties;
        let win = max(fx(10.0), min(fx(60.0), self.s.time));
        let total = Fx::from(rp.len());
        let stopped: Vec<_> = rp.iter().filter(|x| x.ok).collect();
        let packs = rp.iter().fold(Fx::ZERO, |a, x| a + x.packs);
        let n = Fx::from(stopped.len());
        let avg = if n > Fx::ZERO {
            r2(stopped.iter().fold(Fx::ZERO, |a, x| a + x.clear_s) / n)
        } else {
            Fx::ZERO
        };
        let rid = &self.s.region;
        let pack_in = max(
            Fx::ZERO,
            self.s
                .pack_t
                .as_ref()
                .and_then(|p| p.get(rid))
                .copied()
                .unwrap_or(self.b().pack_first_s.unwrap_or(fx(20.0))),
        );
        json!({
            "magicPerMin": num(round(self.magic_per_sec() * fx(60.0))),
            "packsPerMin": num(r2(packs * fx(60.0) / win)),
            "stopsPerMin": num(r2(n * fx(60.0) / win)),
            "stopRate": num(if total > Fx::ZERO { round(n / total * fx(100.0)) } else { fx(100.0) }),
            "avgClearS": num(avg),
            "packIn": num(pack_in),
            "packCd": num(self.pack_cd_of(rid)), "packGoal":num(if self.s.short_boxes.iter().any(|r| r==rid) || self.s.pack_t.as_ref().and_then(|p|p.get(rid)).is_none(){self.b().pack_first_s.unwrap_or(fx(20.0))}else{self.pack_cd_of(rid)}),
            "packCap": num(self.pack_cap()),
        })
    }
    /// 升难度前的试算：拿局面抄一份，在 n 级跑一段，看拦下几成、每分钟多少金币、层主倒没倒。
    /// 抄的那份另起，不碰这一局（随机数也是抄的，同一局面算出来一样）。
    /// 前 `heat_try_warm` 秒不算（换级前已经进门的冒险者还是旧难度），之后 `heat_try_s` 秒计数。
    pub fn heat_try(&self, n: Fx) -> Value {
        let mut g = Game {
            db: self.db.clone(),
            s: self.s.clone(),
            rng: self.rng.clone(),
            fx: Vec::new(),
            cas: engine::rules::chain::Cascade::new(0),
            line_used: Default::default(),
            bands: Default::default(),
            nest: Default::default(),
            trace: Default::default(),
            away: false,
            editing_sockets: false,
            fallen: None,
            rx_count: 0,
            cd_cut: Fx::ZERO,
        };
        let rid = g.s.region.clone();
        let hm = max(g.heat_max_of(&rid), n);
        g.s.heat
            .get_or_insert_with(Default::default)
            .insert(rid.clone(), n);
        g.s.heat_max
            .get_or_insert_with(Default::default)
            .insert(rid, hm);
        g.s.heat_run = Some(Fx::ZERO);
        let warm = nn_or(self.b().heat_try_warm, fx(60.0));
        let span = nn_or(self.b().heat_try_s, fx(240.0));
        let dt = fx(0.1);
        let (t0, mut m0) = (g.s.time, crate::gold::Gold::ZERO);
        let dead = |g: &Game| -> Vec<bool> {
            g.s.floors
                .iter()
                .map(|f| {
                    f.boss
                        .and_then(|u| g.boss_ref(u))
                        .is_some_and(|b| b.revive > Fx::ZERO)
                })
                .collect()
        };
        let mut was = dead(&g);
        let (mut ok, mut all, mut down) = (0u32, 0u32, false);
        while g.s.time - t0 < warm + span {
            g.step(dt);
            g.fx.clear();
            let counted = g.s.time - t0 > warm;
            if !counted {
                m0 = g.s.total_magic;
            }
            for p in g.s.recent_parties.drain(..) {
                if counted {
                    all += 1;
                    ok += p.ok as u32;
                }
            }
            // 层主从站着到倒下算一次（试算开始时正倒着的，复活以后再倒也算）
            if !down {
                let now = dead(&g);
                down = now.iter().zip(&was).any(|(n, b)| *n && !b);
                was = now;
            }
        }
        let rate = if all > 0 {
            round(Fx::from(ok) / Fx::from(all) * fx(100.0))
        } else {
            fx(100.0)
        };
        json!({
            "n": num(n),
            "rate": num(rate),
            "parties": all,
            "magicPerMin": num(round((g.s.total_magic - m0).to_fx() * fx(60.0) / span)),
            "bossDown": down,
        })
    }
    pub fn cube_odds_view(&self, rar: Fx, kind: &str) -> Value {
        let need = self.cube_need(kind);
        let list = self.cube_mergeable(rar, kind);
        let eat: Vec<Uid> = list.iter().take((need).to_usize()).copied().collect();
        let ilvl = if eat.is_empty() {
            Fx::ZERO
        } else {
            eat.iter()
                .map(|&u| {
                    if kind == "mob" {
                        or(Some(self.mob_ref(u).unwrap().ilvl), Fx::ONE)
                    } else {
                        or(self.item_ref(u).unwrap().ilvl, Fx::ONE)
                    }
                })
                .fold(Fx::NEG_INFINITY, max)
        };
        let odds: Vec<Value> = self
            .cube_odds(kind)
            .into_iter()
            .map(|(id, p)| json!({ "id": id, "p": num(p) }))
            .collect();
        json!({ "need": num(need), "have": list.len(), "rar": num(rar + Fx::ONE), "ilvl": num(ilvl), "odds": odds })
    }

    /// 界面的查询入口：名字和参数照 JS 版 `G.xxx(...)`。
    pub fn query(&mut self, name: &str, args: &[Value]) -> Value {
        let a = |i: usize| args.get(i).cloned().unwrap_or(Value::Null);
        let s = |i: usize| {
            args.get(i)
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string()
        };
        let f = |i: usize| {
            args.get(i)
                .and_then(Value::as_f64)
                .map(Fx::from_f64)
                .unwrap_or(Fx::NAN)
        };
        let uid_of = |v: &Value| {
            v.as_u64()
                .or_else(|| v.get("uid").and_then(Value::as_u64))
                .map_or(0, |x| x as Uid)
        };
        let u = |i: usize| uid_of(&a(i));
        let item = |i: usize| serde_json::from_value::<Item>(a(i)).unwrap_or_default();
        let mob = |i: usize| serde_json::from_value::<Mob>(a(i)).unwrap_or_default();
        let boss = |i: usize| serde_json::from_value::<Boss>(a(i)).unwrap_or_default();
        let gear = |g: &Game, i: usize| {
            let uid = uid_of(&a(i));
            g.find_gear(uid)
        };
        let uids = |l: Vec<Uid>| json!(l);
        match name {
            "cardCollection" => self.card_collection(a(0)),
            "warehouseProjection" => self.warehouse_projection(a(0)),
            "warehouseFacets" => self.warehouse_facets(),
            "compareProjected" => crate::collections::compare_projected(a(0)),
            "compareCards" => self.compare_cards(a(0)),
            "recipe" => self.recipe(&s(0), &a(1)),
            "workFill" => self.work_fill(&s(0), &a(1), &a(2)),
            "candidates" => self.candidates(&s(0)),
            "growth" => self.growth(&s(0)),
            "cardTerms" => self.card_terms(&s(0)),
            "lineup" => self.lineup(),
            "huntInfo" => self.hunt_info(&s(0)),
            "courtPage" => self.court_page(&s(0), a(1).as_u64().unwrap_or(0) as usize, &s(2)),
            "moveHand" => self.move_hand(a(0)),
            "itemSc" => num(self.item_sc(&item(0))),
            "mobMax" => {
                let m = self.mob_max(&mob(0));
                json!({ "hp": num(m.hp), "atk": num(m.atk), "aspd": num(m.aspd) })
            }
            "bossMax" => {
                let b = self.boss_max(&boss(0));
                json!({ "hp": num(b.hp), "atk": num(b.atk), "aspd": num(b.aspd), "pow": num(b.pow), "cd": num(b.cd) })
            }
            "power" => {
                let k = s(0);
                let uid = u(1);
                let have = match k.as_str() {
                    "item" => self.item_ref(uid).is_some(),
                    "mob" => self.mob_ref(uid).is_some(),
                    _ => self.boss_ref(uid).is_some(),
                };
                num(if have { self.power(&k, uid) } else { Fx::ZERO })
            }
            "socketsOf" => gear(self, 0).map_or(Value::Null, |g| num(self.sockets_of(g))),
            "usedSockets" => gear(self, 0).map_or(json!(0), |g| num(self.used_sockets(g))),
            "ilvlUpCost" => gear(self, 0).map_or(json!(0), |g| num(self.ilvl_up_cost(g))),
            "canBuyRune" => json!(self.can_buy_rune(&s(0))),
            "runeCost" => opt(self.rune_cost(&s(0))),
            "runeReqOk" => json!(self.rune_req_ok(&s(0))),
            "runeOpen" => json!(self.rune_open(&s(0))),
            "runeLv" => num(self.rune_lv(&s(0))),
            "statSum" => num(self.stat_sum(&s(0))),
            "statMax" => num(self.stat_max(&s(0))),
            "statOf" => json!(self.stat_of(&s(0))),
            "unlocked" => json!(self.unlocked(&s(0))),
            "autoOn" => json!(self.auto_on(&s(0))),
            "featOpen" => json!(self.feat_open(&s(0))),
            "autoScrapCap" => num(self.auto_scrap_cap()),
            "tierMax" => num(self.tier_max()),
            "cubeNeed" => num(self.cube_need(&s(0))),
            "pw" => num(self.pw()),
            "troopSize" => num(Fx::ONE + min(fx(2.0), mob(0).rar)),
            "awCost" => opt(self.aw_cost(u(0))),
            "awTier" => json!(self.aw_tier(&boss(0))),
            "bossTalPoints" => num(self.boss_tal_points(u(0))),
            "specDraft" => self.spec_view(u(0)),
            "specSubPreview" => self.spec_sub_preview(u(0), &s(1)),
            "bossTalReqOk" => json!(self.boss_tal_req_ok(u(0), &s(1))),
            "canBossTal" => json!(self.can_boss_tal(u(0), &s(1))),
            "bossSoulsNeed" => num(self.boss_souls_need(&boss(0))),
            "bossXpNeed" => num(self.boss_xp_need(&boss(0))),
            "feedValue" => num(self.feed_value(boss(0).lv)),
            "unitHealth" => self.unit_health(),
            "captureOpen" => json!(self.capture_open()),
            "recruitOpen" => json!(self.recruit_open()),
            "leaderOpen" => json!(self.leader_open()),
            "leaderStats" => {
                let Some(e) = self
                    .s
                    .jail
                    .iter()
                    .flatten()
                    .find(|e| e.id == u(0) && e.leader)
                else {
                    return Value::Null;
                };
                let Some(h) = self.hero_of(&e.kind) else {
                    return Value::Null;
                };
                if self.s.bosses.iter().any(|b| b.id == h.id) || self.recruit_cost(e.id).is_none() {
                    return Value::Null;
                }
                let mx = self.boss_max(&Boss {
                    id: h.id,
                    lv: or(Some(e.lv), Fx::ONE),
                    ..Default::default()
                });
                json!({"hp":mx.hp,"atk":mx.atk,"aspd":mx.aspd,"id":h.id,"level":e.lv})
            }
            "recruitStats" => {
                let Some(e) = self.s.jail.iter().flatten().find(|e| e.id == u(0)) else {
                    return Value::Null;
                };
                if self.recruit_cost(e.id).is_none() {
                    return Value::Null;
                }
                let mx = self.mob_max(&Mob {
                    id: e.kind,
                    lv: Fx::ONE,
                    ilvl: or(Some(e.ilvl), Fx::ONE),
                    rar: e.rar,
                    ..Default::default()
                });
                json!({"hp":mx.hp,"atk":mx.atk,"aspd":mx.aspd})
            }
            "jailCap" => num(self.jail_cap()),
            "cubeMergeable" => {
                let k = if s(1).is_empty() {
                    "item".to_string()
                } else {
                    s(1)
                };
                uids(self.cube_mergeable(f(0), &k))
            }
            "cubeOdds" => {
                let k = if s(1).is_empty() {
                    "item".to_string()
                } else {
                    s(1)
                };
                self.cube_odds_view(f(0), &k)
            }
            "deployCount" => json!(self.deploy_count()),
            "digCost" => opt(self.dig_cost()),
            "floorStatus" => self.floor_status(f(0).to_usize()),
            "digLock" => self.dig_lock(),
            "runesAffordable" => json!(self.runes_affordable()),
            "shelf" => {
                let si = a(2).as_i64().filter(|&x| x >= 0).map(|x| x as usize);
                self.shelf(f(0).to_usize(), &s(1), si, a(3).as_bool().unwrap_or(false))
            }
            "autoPick" => self.auto_pick(f(0).to_usize()),
            "compare" => self.compare(&s(0), u(1), u(2)),
            "upTarget" => self.up_target(&s(0), u(1), f(2).to_usize()),
            "scrapPreview" => self.scrap_preview(f(0), &s(1)),
            "scrapSum" => self.scrap_sum(&a(0)),
            "goals" => self.goals(f(0).to_usize(), a(1).as_bool().unwrap_or(false)),
            "floorReport" => self.floor_report(f(0).to_usize()),
            "presets" => self.presets_view(),
            "floorPower" => num(self.floor_power(f(0).to_usize())),
            "itemSlotCost" => opt(self.item_slot_cost(f(0).to_usize())),
            "mobSlotCost" => opt(self.mob_slot_cost(f(0).to_usize())),
            "bossFood" => {
                let uid = u(0);
                let Some(b) = self.boss_ref(uid) else {
                    return json!([]);
                };
                let id = b.id.clone();
                uids(
                    self.s
                        .bosses
                        .iter()
                        .filter(|x| {
                            x.id == id && x.uid != uid && self.place_of("boss", x.uid).is_none()
                        })
                        .map(|x| x.uid)
                        .collect(),
                )
            }
            "mergeable" => uids(self.mergeable(u(0))),
            "mobMergeable" => uids(self.mob_mergeable(u(0))),

            "floorClear" => json!(self.floor_clear(f(0).to_usize())),
            "formOpen" => {
                // 参数：部下（对象或 uid）或种类 id，形态 id
                let who = match a(0) {
                    Value::String(x) => Value::String(x),
                    v => json!(uid_of(&v)),
                };
                json!(self.form_open_view(&who, &s(1)))
            }
            "goalBonus" => num(self.goal_bonus(&s(0))),
            "goalTier" => num(self.goal_tier(&s(0), &s(1))),
            "heatCapOf" => num(self.heat_cap_of(&s(0))),
            "nextLadder" => self
                .next_ladder(&s(0))
                .map_or(Value::Null, |(lv, k)| json!({ "lv": num(lv), "kind": k })),
            "metrics" => self.metrics(),
            "heatTry" => self.heat_try(f(0)),
            "raidReady" => json!(self.raid_ready()),
            "ilvlTarget" => num(self.ilvl_target()),
            "itemCd" => num(self.item_cd(&item(0).id)),
            "openSlots" => gear(self, 0).map_or(json!([]), |g| json!(self.open_slots(g))),
            "ransomOf" => num(self
                .ransom_of(u(0).max(a(0).get("id").and_then(Value::as_u64).unwrap_or(0) as Uid))),
            "recruitCost" => opt(self.recruit_cost(
                a(0).get("id")
                    .and_then(Value::as_u64)
                    .map_or(u(0), |x| x as Uid),
            )),
            "scrapValue" => num(self.scrap_value(&item(0))),
            "scrapMagic" => num(self.scrap_magic(&item(0))),
            "scrapMobValue" => num(self.scrap_mob_value(&mob(0))),
            "scrapMobMagic" => num(self.scrap_mob_magic(&mob(0))),
            "magicPerSec" => num(self.magic_per_sec()),
            "autoScrapMax" => num(self.auto_scrap_max()),
            _ => json!({ "err": "unknown", "name": name }),
        }
    }

    // ── 视图（#139 第 2 步）：界面要显示的结论在这里算，网页和以后的原生版都只管显示 ──

    /// 本层状态一句话：`{kind: ok|half|bad, key, s?, n?}`。key 是文字的键，s 是复活读秒（秒），n 是个数。
    pub fn floor_status(&self, fi: usize) -> Value {
        let Some(fl) = self.s.floors.get(fi) else {
            return Value::Null;
        };
        let boss = fl.boss.and_then(|u| self.boss_ref(u));
        let boss_rev = boss.map_or(Fx::ZERO, |b| b.revive);
        if !fl.mobs.iter().any(Option::is_some) && fl.boss.is_none() {
            return json!({ "kind": "bad", "key": "why_bare" });
        }
        if self.floor_clear(fi) {
            return if boss_rev > Fx::ZERO {
                json!({ "kind": "bad", "key": "why_boss_rev", "s": num(boss_rev) })
            } else {
                json!({ "kind": "bad", "key": "open_floor" })
            };
        }
        // 层主在复活就不算守住；部下还在拦人，只算一半，不报警（#181：拦截率八成多时不该说成出事）
        if boss_rev > Fx::ZERO {
            return json!({ "kind": "half", "key": "why_boss_rev2", "s": num(boss_rev) });
        }
        if fl.mobs.iter().any(Option::is_none)
            && self
                .s
                .mobs
                .iter()
                .any(|m| self.place_of("mob", m.uid).is_none())
        {
            return json!({ "kind": "bad", "key": "why_empty" });
        }
        let dead = fl
            .mobs
            .iter()
            .flatten()
            .filter(|&&u| self.mob_ref(u).is_some_and(|m| m.revive > Fx::ZERO))
            .count();
        if dead > 0 {
            return json!({ "kind": "half", "key": "why_mob_rev", "n": dead });
        }
        json!({ "kind": "ok", "key": "blocked" })
    }

    /// 下一层的开掘节点还没学到前置：`{id, need, direct, chain}`。
    /// direct 是开掘节点直接缺的那个，need 是现在就能学的那一步，chain 从 need 排到开掘节点。
    pub fn dig_lock(&self) -> Value {
        let Some(id) = self.next_dig_rune() else {
            return Value::Null;
        };
        if self.db.rune(id).is_none() || self.node_lv(id) > Fx::ZERO || !self.rune_open(id) {
            return Value::Null;
        }
        let mut need = id.to_string();
        let mut direct: Option<String> = None;
        let mut chain = vec![need.clone()];
        for _ in 0..20 {
            let miss = self.db.rune(need.as_str()).and_then(|r| {
                r.req.as_ref().and_then(|req| {
                    req.iter()
                        .find(|(&k, &m)| self.node_lv(k) < m)
                        .map(|(k, _)| k.to_string())
                })
            });
            let Some(m) = miss else { break };
            direct.get_or_insert_with(|| m.clone());
            chain.insert(0, m.clone());
            need = m;
        }
        match direct {
            Some(d) => json!({ "id": id, "need": need, "direct": d, "chain": chain }),
            None => Value::Null,
        }
    }

    /// 目标页的行（主线、层主、部下形态、营地、难度奖励、下一层）。
    /// 每行 `{icon, key, args, v?, max?, go?, need?}`：icon 是 "chest" / "dig" / {boss: uid} / {mob: uid}；
    /// args 里的 region、boss、camp、rune、form、rec、ladder 是 id，rev、cd 是秒，由客户端翻成文字。
    /// only 为真时只列这一层自己的（层主、部下）。
    pub fn goals(&mut self, fi: usize, only: bool) -> Value {
        let Some(fl) = self.s.floors.get(fi).cloned() else {
            return json!([]);
        };
        let mut rows: Vec<Value> = vec![];
        let row = |icon: Value,
                   key: &str,
                   args: Value,
                   v: Option<Fx>,
                   m: Option<Fx>,
                   go: Option<&str>| {
            let mut r = json!({ "icon": icon, "key": key, "args": args });
            if let (Some(v), Some(m)) = (v, m) {
                r["v"] = num(v);
                r["max"] = num(m);
            }
            if let Some(g) = go {
                r["go"] = json!(g);
            }
            r
        };
        let chest = || json!("chest");
        // 主线：本区的勇者小队，排第一条，点了去地区页
        let rid = self.s.region.clone();
        if !only && !self.s.cleared.iter().any(|x| *x == rid) {
            let hm = self.heat_max_of(&rid);
            let need = or(self.db.region(&rid).raid_stops, Fx::ZERO);
            let got = self.stops_in(&rid);
            let gate = self.b().raid_gate;
            if hm < gate {
                rows.push(row(
                    chest(),
                    "goal_main_heat",
                    json!({ "region": rid, "n": num(gate + Fx::ONE), "s": num(need - got) }),
                    Some(self.heat_of(&rid)),
                    Some(gate),
                    Some("region"),
                ));
            } else if got < need {
                rows.push(row(
                    chest(),
                    "goal_main_stops",
                    json!({ "region": rid, "n": num(need - got) }),
                    Some(got),
                    Some(need),
                    Some("region"),
                ));
            } else if self.raid_ready() {
                rows.push(row(
                    chest(),
                    "goal_main_raid",
                    json!({ "region": rid }),
                    None,
                    None,
                    Some("region"),
                ));
            } else if self.s.raid.is_none() {
                let cd = or(self.s.raid_cd.get(&rid).copied(), Fx::ZERO);
                rows.push(row(
                    chest(),
                    "goal_main_cd",
                    json!({ "region": rid, "cd": num(cd) }),
                    None,
                    None,
                    Some("region"),
                ));
            }
        }
        if let Some(b) = fl.boss.and_then(|u| self.boss_ref(u)).cloned() {
            let icon = json!({ "boss": b.uid });
            let points = self.boss_tal_points(b.uid);
            if b.revive > Fx::ZERO {
                rows.push(row(
                    icon.clone(),
                    "dk_sum_boss_dead",
                    json!({ "rev": num(b.revive) }),
                    None,
                    None,
                    None,
                ));
            } else if points > Fx::ZERO {
                rows.push(row(
                    icon.clone(),
                    "lm_pt",
                    json!({ "n": num(points) }),
                    None,
                    None,
                    None,
                ));
            }
            let tier = self
                .db
                .boss(&b.id)
                .aw
                .iter()
                .find(|a| b.lv < a.lv)
                .map(|a| a.lv);
            if let Some(lv) = tier.filter(|_| self.feat_open("awaken")) {
                rows.push(row(
                    icon,
                    "goal_aw",
                    json!({ "boss": b.uid }),
                    Some(b.lv),
                    Some(lv),
                    None,
                ));
            }
        }
        // 部下：每种只列一条，下一个没开的形态
        let mut seen: Vec<String> = vec![];
        for uid in fl.mobs.iter().flatten().copied() {
            let Some(m) = self.mob_ref(uid) else { continue };
            let id = self.own_mob(m).id.to_string();
            if seen.contains(&id) {
                continue;
            }
            seen.push(id.clone());
            let holder = self.holder_of(crate::fight::Who::Mob(uid));
            let db = self.db.clone();
            let forms = &db.mob(id.as_str()).forms;
            let Some(k) = (0..forms.len()).find(|&k| !self.form_open(holder.clone(), &id, k))
            else {
                continue;
            };
            let Some(need) = &forms[k].need else { continue };
            let have = holder.map_or(Fx::ZERO, |h| self.rec_read(h, &need.key));
            rows.push(row(
                json!({ "mob": uid }),
                "goal_form",
                json!({ "form": [id, forms[k].id], "rec": need.key }),
                Some(min(have, need.n)),
                Some(need.n),
                None,
            ));
        }
        if only {
            return json!(rows);
        }
        // 中间的台阶：下一个营地、难度奖励、下一层
        let hm = self.heat_max_of(&rid);
        let camp = self
            .db
            .region(&rid)
            .camps
            .iter()
            .filter(|c| !self.camp_open(&rid, c.id.clone()))
            .min_by(|a, b| {
                or(a.open, Fx::ZERO)
                    .partial_cmp(&or(b.open, Fx::ZERO))
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|c| (c.id.clone(), or(c.open, Fx::ZERO)));
        if let Some((cid, open)) = camp {
            rows.push(row(
                chest(),
                "goal_camp",
                json!({ "camp": cid }),
                Some(hm),
                Some(open),
                Some("region"),
            ));
        }
        if let Some((lv, k)) = self.next_ladder(&rid) {
            rows.push(row(
                chest(),
                "goal_ladder",
                json!({ "ladder": k }),
                Some(hm),
                Some(lv),
                None,
            ));
        }
        let depth = Fx::from(self.s.floors.len() + 1);
        if let Some(cost) = self.dig_cost() {
            rows.push(row(
                json!("dig"),
                "goal_depth",
                json!({ "n": num(depth) }),
                Some(min(cost, self.s.magic.to_fx())),
                Some(cost),
                Some("dig"),
            ));
        } else if let Some(lk) = self.dig_lock().as_object().cloned() {
            // 下一层锁在天赋上：整条链写出来（几步、要学的那个、合计），进度是现在能学的那一步的价钱
            let chain: Vec<String> = lk["chain"].as_array().map_or(vec![], |a| {
                a.iter()
                    .filter_map(|x| x.as_str().map(String::from))
                    .collect()
            });
            let steps: Vec<Fx> = chain.iter().map(|id| self.step_cost(id)).collect();
            let c = steps.first().copied().unwrap_or(Fx::ZERO);
            let total = steps.iter().fold(Fx::ZERO, |a, &x| a + x);
            let mut r = row(
                json!("dig"),
                "dig_chain",
                json!({ "n": num(depth), "k": chain.len(), "rune": lk["need"], "total": num(total) }),
                Some(min(c, self.s.magic.to_fx())),
                Some(c),
                Some("rune"),
            );
            r["need"] = lk["need"].clone();
            rows.push(r);
        }
        json!(rows)
    }
    /// 天赋下一级的价钱（和界面原来读 costs[等级] 一样，没有就 0）
    fn step_cost(&self, id: &str) -> Fx {
        self.db
            .rune(id)
            .and_then(|r| {
                r.costs
                    .as_ref()
                    .and_then(|c| c.get(self.node_lv(id).to_usize()).copied())
            })
            .unwrap_or(Fx::ZERO)
    }

    /// 两件同类比较（层主页对比栏）：`{pw, hp?, atk?, aspd?, lv?, affix?}`，都是 b 减 a。
    /// pw 是两边战力各自取整后的差；aspd 是秒，客户端按时间倍率换算。
    pub fn compare(&self, kind: &str, a: Uid, b: Uid) -> Value {
        let pa = round(self.power_of(kind, Some(a)));
        let pb = round(self.power_of(kind, Some(b)));
        let mut r = json!({ "pw": num(pb - pa) });
        match kind {
            "mob" => {
                if let (Some(x), Some(y)) = (self.mob_ref(a), self.mob_ref(b)) {
                    let (ma, mb) = (self.mob_max(x), self.mob_max(y));
                    r["hp"] = num(mb.hp - ma.hp);
                    r["atk"] = num(mb.atk - ma.atk);
                    r["aspd"] = num(mb.aspd - ma.aspd);
                }
            }
            "boss" => {
                if let (Some(x), Some(y)) = (self.boss_ref(a), self.boss_ref(b)) {
                    r["lv"] = num(y.lv - x.lv);
                }
            }
            _ => {
                if let (Some(x), Some(y)) = (self.item_ref(a), self.item_ref(b)) {
                    r["affix"] = json!(y.lines.len() as i64 - x.lines.len() as i64);
                }
            }
        }
        r
    }

    /// 新拿到的这件该上哪格（开箱结果、仓库的“上阵”）：`{fi, si}` 或 null。
    /// 先看 active 这层，再看别的层；有空格就是空格，否则找战力最低的那格，比它强 cmp_up 倍才算。
    pub fn up_target(&self, kind: &str, uid: Uid, active: usize) -> Value {
        let p = self.power_of(kind, Some(uid));
        let mut order: Vec<usize> = (0..self.s.floors.len()).collect();
        order.sort_by_key(|&i| i != active);
        let mut best: Option<(usize, usize)> = None;
        let mut min_p: Option<Fx> = None;
        for fi in order {
            let fl = &self.s.floors[fi];
            let row: Vec<Option<Uid>> = match kind {
                "boss" => vec![fl.boss],
                "item" => fl.items.clone(),
                _ => fl.mobs.clone(),
            };
            for (si, u) in row.into_iter().enumerate() {
                let Some(u) = u else {
                    return json!({ "fi": fi, "si": si });
                };
                let q = self.power_of(kind, Some(u));
                if min_p.is_none_or(|m| q < m) {
                    min_p = Some(q);
                    best = Some((fi, si));
                }
            }
        }
        match (best, min_p) {
            (Some((fi, si)), Some(m)) if p > m * self.cmp_up() => json!({ "fi": fi, "si": si }),
            _ => Value::Null,
        }
    }

    /// 批量分解预览：`{list: [{k, uid}], n, d, m}`，d 魔尘、m 魔石，和 scrapAll 同一套条件。
    pub fn scrap_preview(&self, max_rar: Fx, kind: &str) -> Value {
        let (mut d, mut m) = (Fx::ZERO, Fx::ZERO);
        let list: Vec<Value> = self
            .scrap_targets(max_rar, kind)
            .into_iter()
            .map(|(k, u)| {
                if k == "item" {
                    let it = self.item_ref(u).unwrap();
                    d += self.scrap_value(it);
                    m += self.scrap_magic(it);
                } else {
                    let mb = self.mob_ref(u).unwrap();
                    d += self.scrap_mob_value(mb);
                    m += self.scrap_mob_magic(mb);
                }
                json!({ "k": k, "uid": u })
            })
            .collect();
        json!({ "n": list.len(), "list": list, "d": num(d), "m": num(m) })
    }

    /// 玩家自己勾的一批（`[{k, uid}]`）分解能得多少：件数、魔石、金币。没有的、上阵的、锁定的不算。
    pub fn scrap_sum(&self, list: &Value) -> Value {
        let (mut n, mut d, mut m) = (0usize, Fx::ZERO, Fx::ZERO);
        for e in list.as_array().into_iter().flatten() {
            let (k, u) = (
                e["k"].as_str().unwrap_or(""),
                e["uid"].as_u64().map_or(0, |x| x as Uid),
            );
            if self.place_of(k, u).is_some() {
                continue;
            }
            if k == "item" {
                if let Some(it) = self.item_ref(u).filter(|x| !x.lock) {
                    n += 1;
                    d += self.scrap_value(it);
                    m += self.scrap_magic(it);
                }
            } else if let Some(mb) = self.mob_ref(u).filter(|x| x.lock != Some(true)) {
                n += 1;
                d += self.scrap_mob_value(mb);
                m += self.scrap_mob_magic(mb);
            }
        }
        json!({ "n": n, "d": num(d), "m": num(m) })
    }

    /// 比现役强多少倍才算“更强”（仓库的 ↑、自动选中、只看更强）。
    fn cmp_up(&self) -> Fx {
        self.b().cmp_up.unwrap_or(fx(1.02))
    }
    fn uids_of(&self, kind: &str) -> Vec<Uid> {
        match kind {
            "item" => self.s.items.iter().map(|x| x.uid).collect(),
            "mob" => self.s.mobs.iter().map(|x| x.uid).collect(),
            "boss" => self.s.bosses.iter().map(|x| x.uid).collect(),
            _ => vec![],
        }
    }
    fn is_new(&self, kind: &str, uid: Uid) -> bool {
        match kind {
            "item" => self.item_ref(uid).and_then(|x| x.is_new),
            "mob" => self.mob_ref(uid).and_then(|x| x.is_new),
            _ => self.boss_ref(uid).and_then(|x| x.is_new),
        }
        .unwrap_or(false)
    }
    fn slot_uid(&self, kind: &str, fi: usize, si: usize) -> Option<Uid> {
        let fl = self.s.floors.get(fi)?;
        match kind {
            "boss" => fl.boss,
            "item" => fl.items.get(si).copied().flatten(),
            _ => fl.mobs.get(si).copied().flatten(),
        }
    }
    fn power_of(&self, kind: &str, uid: Option<Uid>) -> Fx {
        let have = uid.is_some_and(|u| match kind {
            "item" => self.item_ref(u).is_some(),
            "mob" => self.mob_ref(u).is_some(),
            _ => self.boss_ref(u).is_some(),
        });
        if have {
            self.power(kind, uid.unwrap())
        } else {
            Fx::ZERO
        }
    }

    /// 本层战力：道具、部下、层主加起来。
    pub fn floor_power(&self, fi: usize) -> Fx {
        let Some(fl) = self.s.floors.get(fi) else {
            return Fx::ZERO;
        };
        let items = fl
            .items
            .iter()
            .fold(Fx::ZERO, |a, &u| a + self.power_of("item", u));
        let mobs = fl
            .mobs
            .iter()
            .fold(Fx::ZERO, |a, &u| a + self.power_of("mob", u));
        items + mobs + self.power_of("boss", fl.boss)
    }

    /// 层主页的仓库：不在本层的那些，按“没上阵在前、战力高在前”排。
    /// `si` 是选中的这类格位（没选给 None），`only_better` 只列比格位里强的。
    /// 回 `{counts: {mob, item, boss}, cur, curPower, list: [{uid, p, fi, mark, dim}]}`：
    /// fi 是在别的层上阵的层号；mark 是 up（更强）、down（更弱）、new（新得到、没选格位时）。
    pub fn shelf(&self, fi: usize, kind: &str, si: Option<usize>, only_better: bool) -> Value {
        let up = self.cmp_up();
        let cur = si.and_then(|si| self.slot_uid(kind, fi, si));
        let cp = self.power_of(kind, cur);
        let mut counts = serde_json::Map::new();
        let mut list = vec![];
        for k in ["mob", "item", "boss"] {
            let mut n = 0;
            for uid in self.uids_of(k) {
                let pl = self.place_of(k, uid);
                if pl.as_ref().is_some_and(|p| p.fi == fi) {
                    continue;
                }
                n += 1;
                if k == kind {
                    list.push((uid, self.power(k, uid), pl.map(|p| p.fi)));
                }
            }
            counts.insert(k.into(), json!(n));
        }
        list.sort_by(|a, b| {
            a.2.is_some()
                .cmp(&b.2.is_some())
                .then(b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal))
        });
        let stronger = |p: Fx| cur.is_none() || p > cp * up;
        let rows: Vec<Value> = list
            .into_iter()
            .filter(|&(_, p, pl)| !(only_better && cur.is_some()) || (pl.is_none() && p > cp * up))
            .map(|(uid, p, pl)| {
                let (mark, dim) = match (si.is_some(), pl.is_some()) {
                    (false, _) => (if self.is_new(kind, uid) { "new" } else { "" }, false),
                    (true, true) => (
                        if self.is_new(kind, uid) { "new" } else { "" },
                        !(cur.is_some() && p > cp * up),
                    ),
                    (true, false) if stronger(p) => ("up", false),
                    (true, false) => ("down", true),
                };
                json!({ "uid": uid, "p": num(p), "fi": pl, "mark": mark, "dim": dim })
            })
            .collect();
        json!({ "counts": counts, "cur": cur, "curPower": num(cp), "list": rows })
    }

    /// 进层主页或换层时自动选中：第一个有更强替换的格位和那件。回 `{kind, si, uid}` 或 null。
    pub fn auto_pick(&self, fi: usize) -> Value {
        let Some(fl) = self.s.floors.get(fi) else {
            return Value::Null;
        };
        let up = self.cmp_up();
        for k in ["item", "mob", "boss"] {
            let slots: Vec<Option<Uid>> = match k {
                "boss" => vec![fl.boss],
                "item" => fl.items.clone(),
                _ => fl.mobs.clone(),
            };
            let pool: Vec<Uid> = self
                .uids_of(k)
                .into_iter()
                .filter(|&u| self.place_of(k, u).is_none())
                .collect();
            let Some(&first) = pool.first() else { continue };
            let best = pool.iter().fold(first, |a, &o| {
                if self.power(k, o) > self.power(k, a) {
                    o
                } else {
                    a
                }
            });
            let bp = self.power(k, best);
            for (si, &cur) in slots.iter().enumerate() {
                if cur.is_none() || bp > self.power_of(k, cur) * up {
                    return json!({ "kind": k, "si": si, "uid": best });
                }
            }
        }
        Value::Null
    }

    /// 现在买得起的天赋有几个（底栏红点）。
    pub fn runes_affordable(&self) -> usize {
        self.db
            .c
            .runes
            .iter()
            .filter(|r| self.can_buy_rune(&r.id))
            .count()
    }

    /// 形态开没开（界面用）：和 setForm 同一套判断。
    pub fn form_open_view(&self, who: &Value, form: &str) -> bool {
        let (mob_id, holder) = if let Some(u) = who
            .as_u64()
            .map(|u| u as Uid)
            .filter(|&u| self.mob_ref(u).is_some())
        {
            let m = self.mob_ref(u).unwrap();
            (
                self.own_mob(m).id.to_string(),
                self.holder_of(crate::fight::Who::Mob(u)),
            )
        } else if let Some(s) = who.as_str().filter(|s| self.db.mob_ix.has(*s)) {
            let h = self.holder_for_id(s, crate::fight::Holder::Item(0));
            (
                s.to_string(),
                if matches!(h, crate::fight::Holder::Kind(_)) {
                    Some(h)
                } else {
                    None
                },
            )
        } else {
            return false;
        };
        let db = self.db.clone();
        match db.mob(&mob_id).forms.iter().position(|f| f.id == form) {
            Some(fi) => self.form_open(holder, &mob_id, fi),
            None => false,
        }
    }
}
