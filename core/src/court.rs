//! 城务各页的视图和操作（#341）。
//!
//! 每页一个函数，回 id、数值和能做的操作，不回文字；文字、图和按钮叫什么在界面那边定。
//! 操作写成 `{op, args, can, why, cost?, confirm?}`：`op`、`args` 就是核心的命令，
//! `why` 是现在不能做的原因（能做是 null），`confirm` 是做了收不回来、要再点一次的。
//!
//! 界面把 `{page, fi, key, op, args}` 交给命令 `court`。核心照现在的局面把这一页重算一遍，
//! 这页上还列着、还能做才执行，过时的点击、别的楼层的点击都进不来。

use crate::{
    fight::Who,
    fx::Fx,
    game::Game,
    id::IdMapExt,
    state::{Captive, Uid},
    tower::AUTO_FEATS,
    util::or,
    view::num,
};
use serde_json::{json, Value};
use std::collections::HashMap;

/// 悬赏的三种首领和各自的专属装备。
pub(crate) const BOUNTY: [(&str, &str); 3] = [
    ("knight", "tower_shield"),
    ("priest", "censer"),
    ("mage", "prism"),
];
/// 悬赏一次能接几场。
const ROUNDS: [u32; 3] = [1, 3, 5];

fn act(op: &str, args: Value, why: Option<&str>) -> Value {
    json!({ "op": op, "args": args, "can": why.is_none(), "why": why })
}
/// 做了收不回来的，界面要再问一次。
fn ask(mut a: Value) -> Value {
    a["confirm"] = json!(true);
    a
}
fn priced(mut a: Value, cost: Option<Fx>) -> Value {
    a["cost"] = cost.map_or(Value::Null, num);
    a
}
fn when(bad: bool, why: &str) -> Option<&str> {
    bad.then_some(why)
}
/// 两份参数一样。界面那边整数可能写成小数，按数比。
fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => x.as_f64() == y.as_f64(),
        (Value::Array(x), Value::Array(y)) => {
            x.len() == y.len() && x.iter().zip(y).all(|(a, b)| same(a, b))
        }
        _ => a == b,
    }
}
/// 在一页里找这个操作。
fn offer<'a>(page: &'a Value, op: &str, args: &Value) -> Option<&'a Value> {
    match page {
        Value::Object(o) => {
            if o.get("op").and_then(Value::as_str) == Some(op) && same(&page["args"], args) {
                return Some(page);
            }
            o.values().find_map(|v| offer(v, op, args))
        }
        Value::Array(l) => l.iter().find_map(|v| offer(v, op, args)),
        _ => None,
    }
}

impl Game {
    /// 一页城务。`fi` 是现在看的楼层；`key` 是页里的对象（层主、部下的编号，或目标页的楼层）。
    /// 没有这页、或者对象不在了回 null。
    pub fn court_page(&mut self, page: &str, fi: usize, key: &str) -> Value {
        let uid = || key.parse::<Uid>().ok();
        match page {
            "tree" => self.tree_page(),
            "goal" => self.goal_page(fi, key),
            "hunt" => self.hunt_page(),
            "report" => self.report_page(),
            "region" => self.region_page(),
            "expand" => self.expand_page(fi),
            "skills" => self.skills_page(),
            "team" => self.team_page(),
            "form" => uid().map_or(Value::Null, |u| self.form_page(u)),
            "jail" => self.jail_page(),
            "spec" => uid().map_or(Value::Null, |u| self.spec_page(u)),
            "codex" => self.codex_page(),
            "chain" => {
                json!({ "reactions": self.db.c.reactions.iter().map(|r| r.id).collect::<Vec<_>>() })
            }
            "set" => self.set_page(),
            _ => Value::Null,
        }
    }
    /// 做城务页上的一个操作：`{page, fi, key, op, args}`。
    pub fn court_act(&mut self, req: &Value) -> Value {
        let text = |k: &str| req[k].as_str().unwrap_or("").to_string();
        let fi = req["fi"].as_f64().filter(|x| *x >= 0.0).unwrap_or(0.0) as usize;
        let page = self.court_page(&text("page"), fi, &text("key"));
        let op = text("op");
        let Some(found) = offer(&page, &op, &req["args"]) else {
            return json!({ "ok": false, "err": "gone" });
        };
        if found["can"] != true {
            return json!({ "ok": false, "err": found["why"] });
        }
        let args = found["args"].as_array().cloned().unwrap_or_default();
        self.cmd(&op, &args)
    }

    // ---------- 各页 ----------
    /// 这个天赋现在不能学的原因：满级、地区没开、前置、金币。
    fn rune_why(&self, id: &str) -> Option<&'static str> {
        let max = self.db.rune(id).map_or(Fx::ZERO, |r| r.max);
        if self.node_lv(id) >= max {
            Some("max")
        } else if !self.rune_open(id) {
            Some("open")
        } else if !self.rune_req_ok(id) {
            Some("req")
        } else if self.rune_cost(id).is_none_or(|c| self.s.magic < c) {
            Some("magic")
        } else {
            None
        }
    }
    /// 天赋树。`seg` 是同一种加成的第几个节点，`sum` 是这种加成现在一共多少，`short` 是还差多少金币。
    fn tree_page(&self) -> Value {
        let mut sums: HashMap<String, Fx> = HashMap::new();
        let magic = self.s.magic.to_fx();
        let nodes: Vec<Value> = self
            .db
            .c
            .runes
            .iter()
            .map(|r| {
                let id = r.id.to_string();
                let stat = self.stat_of(&id);
                let sum = *sums
                    .entry(stat.clone())
                    .or_insert_with(|| self.stat_sum(stat.as_str()));
                let cost = self.rune_cost(&id);
                let seg = r
                    .stat
                    .and_then(|_| id.get(stat.len() + 1..)?.parse::<u32>().ok())
                    .unwrap_or(0);
                let need: Vec<Value> = r
                    .req
                    .iter()
                    .flatten()
                    .filter(|(k, n)| self.node_lv(**k) < **n)
                    .map(|(k, n)| json!({ "id": k, "lv": num(*n) }))
                    .collect();
                json!({
                    "id": r.id, "stat": stat, "seg": seg, "branch": r.branch,
                    "lv": num(self.node_lv(r.id)), "max": num(r.max),
                    "step": num(or(r.step, Fx::ZERO)), "sum": num(sum),
                    "req": r.req.clone().unwrap_or_default(), "need": need, "region": r.open,
                    "short": cost.map(|c| num(c - magic)),
                    "buy": priced(act("buyRune", json!([r.id]), self.rune_why(&id)), cost),
                })
            })
            .collect();
        json!({ "magic": num(magic), "nodes": nodes })
    }
    /// 目标：不给 `key` 是全部，给了就只列那一层的层主和部下。行的格式见 [`Game::goals`]。
    fn goal_page(&mut self, fi: usize, key: &str) -> Value {
        let only = !key.is_empty();
        let fi = if only {
            key.parse().unwrap_or(usize::MAX)
        } else {
            fi
        };
        json!({ "all": !only, "fi": fi, "boss": self.lord_id(fi), "rows": self.goals(fi, only) })
    }
    fn lord_id(&self, fi: usize) -> Value {
        let boss = self.s.floors.get(fi).and_then(|f| f.boss);
        json!(boss.and_then(|u| self.boss_ref(u)).map(|b| b.id))
    }
    /// 悬赏：三名首领各自的状态和能下的令，随从的生命和攻击。
    fn hunt_page(&self) -> Value {
        let s = &self.s;
        let heat = self.heat_of(&s.region);
        let busy = s.raid.is_some() || s.preset_wait.is_some();
        let busy_why = || {
            if s.raid.is_some() {
                Some("raid")
            } else {
                when(s.preset_wait.is_some(), "preset")
            }
        };
        let order = |op: &str, n: u32, why: Option<&str>| act("contract", json!([op, n]), why);
        let c = s.contract.as_ref();
        let lead = c.and_then(|c| c.crew.first()).map(|v| v.kind);
        let here =
            c.is_some_and(|c| c.region == s.region && c.tier == self.tier() && c.heat == heat);
        let targets: Vec<Value> = BOUNTY
            .iter()
            .map(|&(id, reward)| {
                let mut state = "open";
                let mut acts = vec![];
                match c {
                    None => {
                        let shut = if !self.capture_open() {
                            Some("capture")
                        } else if !s.map_open {
                            Some("map")
                        } else {
                            when(s.maps == 0, "maps")
                        };
                        for n in ROUNDS {
                            let why = shut
                                .or_else(|| when(s.maps < n, "rounds"))
                                .or_else(busy_why);
                            acts.push(order(id, n, why));
                        }
                    }
                    Some(c) if lead.is_some_and(|k| k == id) => {
                        if c.active {
                            state = if c.running { "fight" } else { "queue" };
                            if !c.running {
                                acts.push(order("cancel", 1, None));
                            } else if c.left > 1 {
                                acts.push(order("stop", 1, None));
                            }
                        } else {
                            state = if c.attempted { "escaped" } else { "paused" };
                            // 没打过的队，暂停时退了一张令，重来和放弃都要扣回去
                            let owe = !c.attempted && s.maps == 0;
                            let retry = when(!here, "moved")
                                .or_else(|| when(owe, "maps"))
                                .or_else(busy_why);
                            acts.push(order("retry", 1, retry));
                            let drop = busy_why().or_else(|| when(owe, "maps"));
                            acts.push(ask(order("abandon", 1, drop)));
                        }
                    }
                    _ => state = "other",
                }
                json!({ "id": id, "reward": reward, "state": state, "acts": acts })
            })
            .collect();
        json!({
            "region": s.region, "star": num(heat), "maps": s.maps, "busy": busy,
            "capacity": num(self.jail_cap()), "targets": targets,
            "contract": c.map(|c| json!({
                "leader": lead, "here": here, "active": c.active, "running": c.running,
                "attempted": c.attempted, "left": c.left,
                "crew": c.crew.iter().map(|v| json!({
                    "kind": v.kind, "hp": num(v.hp), "atk": num(v.atk)
                })).collect::<Vec<_>>(),
            })),
        })
    }
    /// 战报：每层现在的和换装前的一段汇总，`goals` 是这层还有几条目标。
    fn report_page(&mut self) -> Value {
        let floors: Vec<Value> = (0..self.s.floors.len())
            .map(|i| {
                let mut row = self.floor_report(i);
                row["boss"] = self.lord_id(i);
                row["goals"] = json!(self.goals(i, true).as_array().map_or(0, Vec::len));
                row
            })
            .collect();
        json!({ "floors": floors })
    }
    /// 远征：地区、本区营地、星级、难度、讨伐、掉落追踪。
    fn region_page(&self) -> Value {
        let s = &self.s;
        let rid = s.region;
        let contract = self.contract_active();
        let stay = || when(contract, "contract").or_else(|| when(s.raid.is_some(), "raid"));
        let regions: Vec<Value> = self
            .db
            .c
            .regions
            .iter()
            .map(|r| {
                let open = s.open.contains(&r.id);
                let go = (r.id != rid).then(|| {
                    let why = when(!open, "closed").or_else(stay);
                    ask(act("setRegion", json!([r.id]), why))
                });
                json!({ "id": r.id, "here": r.id == rid, "open": open, "go": go })
            })
            .collect();
        let camps: Vec<Value> = self
            .db
            .region(rid)
            .camps
            .iter()
            .map(|c| {
                let why = when(!self.camp_open(&rid, c.id), "closed")
                    .or_else(|| when(self.camp_of(&rid) == Some(c.id), "current"));
                json!({
                    "id": c.id, "star": num(or(c.open, Fx::ZERO)),
                    "go": act("setCamp", json!([c.id]), why),
                })
            })
            .collect();
        let (v, top) = (self.heat_of(&rid), self.heat_max_of(&rid));
        let heat = |n: Fx, ok: bool| {
            ok.then(|| act("setHeat", json!([num(n)]), when(contract, "contract")))
        };
        let tiers: Vec<Value> = (0..=self.tier_top().to_usize())
            .map(|i| {
                let why = when(Fx::from(i) == self.tier(), "current")
                    .or_else(|| when(Fx::from(i) > or(s.tier_max, Fx::ZERO), "closed"))
                    .or_else(stay);
                ask(act("setTier", json!([i]), why))
            })
            .collect();
        let hunt = self.hunt_info(&rid);
        let on = hunt["key"].as_str().unwrap_or("");
        let tracks: Vec<Value> = hunt["options"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(|k| {
                let next = if k == on { "" } else { k };
                json!({ "key": k, "on": k == on, "go": act("setHunt", json!([rid, next]), None) })
            })
            .collect();
        json!({
            "region": rid, "regions": regions, "camps": camps, "tiers": tiers, "tracks": tracks,
            "heat": {
                "v": num(v), "max": num(top),
                "down": heat(v - Fx::ONE, v > Fx::ZERO), "up": heat(v + Fx::ONE, v < top),
            },
            "raid": ask(act("startRaid", json!([]), self.raid_why())),
        })
    }
    fn raid_why(&self) -> Option<&'static str> {
        let s = &self.s;
        let rid = &s.region;
        if s.raid.is_some() {
            Some("raid")
        } else if self.contract_active() {
            Some("contract")
        } else if s.preset_wait.is_some() {
            Some("preset")
        } else if self.heat_max_of(rid) < self.b().raid_gate {
            Some("star")
        } else if !self.raid_ready() {
            let cd = or(s.raid_cd.get(rid).copied(), Fx::ZERO);
            Some(if cd > Fx::ZERO { "cooldown" } else { "stops" })
        } else {
            None
        }
    }
    /// 一个地区能追踪的掉落：地区（或营地）的特色，加上来客偏好的公共掉落。
    /// 回 `{options, key, sources, count, misses}`，`key` 是现在追踪的，`sources` 是哪些来客带。
    pub fn hunt_info(&self, rid: &str) -> Value {
        let known = self.db.c.regions.iter().any(|r| r.id == rid);
        let camp = self
            .camp_if(known, rid)
            .and_then(|c| self.db.region(rid).camps.iter().find(|x| x.id == c));
        let mut options: Vec<String> = vec![];
        let mut kinds = vec![];
        if known {
            let pool = camp
                .map(|c| &c.pool)
                .filter(|p| !p.is_empty())
                .unwrap_or(&self.db.region(rid).pool);
            options.extend(
                pool.iter()
                    .filter(|e| e.0 == "item" || e.0 == "mob")
                    .filter_map(|e| Some(format!("{}:{}", e.0, e.1?))),
            );
            for k in self.kinds_of(rid) {
                if !kinds.contains(&k) {
                    kinds.push(k);
                }
            }
        }
        let fans = |id: &str| -> Vec<&crate::id::Id> {
            kinds
                .iter()
                .filter(|k| {
                    let pool = self.b().source_pool.get(k.as_str());
                    pool.is_some_and(|p| p[0].iter().any(|x| x == id))
                })
                .collect()
        };
        let index = |id: Option<crate::id::Id>| {
            let at = id.and_then(|id| self.db.c.regions.iter().position(|r| r.id == id));
            at.map_or(-1, |i| i as i64)
        };
        let here = self
            .db
            .c
            .regions
            .iter()
            .position(|r| r.id == rid)
            .map_or(-1, |i| i as i64);
        for (kind, id, _) in &self.db.c.drop_common {
            let Some(id) = id else { continue };
            let name = format!("{kind}:{id}");
            if fans(id).is_empty() || options.contains(&name) {
                continue;
            }
            let from = match kind.as_str() {
                "item" => self.db.item(*id).drop_from,
                "mob" => self.db.mob(*id).drop_from,
                _ => continue,
            };
            if index(from) <= here {
                options.push(name);
            }
        }
        let s = &self.s;
        let key = s.hunt_targets.as_ref().and_then(|m| m.get(rid)).cloned();
        let key = key.unwrap_or_default();
        let sources = key.split_once(':').map_or(vec![], |(_, id)| fans(id));
        let tally = |m: &Option<crate::data::Map<crate::data::Map<Fx>>>| {
            let n = m.as_ref().and_then(|m| m.get(rid)?.get(&key).copied());
            or(n, Fx::ZERO)
        };
        let (count, misses) = (tally(&s.finds), tally(&s.hunt_misses));
        json!({ "options": options, "key": key, "sources": sources, "count": num(count), "misses": num(misses) })
    }
    fn camp_if(&self, known: bool, rid: &str) -> Option<crate::id::Id> {
        known.then(|| self.camp_of(rid)).flatten()
    }
    /// 扩建：开下一层，加这一层的部下位、道具位。到头了或还没解锁的 `cost` 是 null。
    fn expand_page(&self, fi: usize) -> Value {
        let slot = |kind: &str, cost: Option<Fx>| {
            let why = match cost {
                None => Some("max"),
                Some(c) => when(self.s.magic < c, "magic"),
            };
            priced(act("buySlot", json!([fi, kind]), why), cost)
        };
        let dig = match self.next_dig_rune() {
            Some(id) => self.rune_why(id),
            None => Some("max"),
        };
        json!({
            "fi": fi, "magic": num(self.s.magic.to_fx()),
            "dig": priced(act("dig", json!([]), dig), self.dig_cost()),
            "mob": slot("mob", self.mob_slot_cost(fi)),
            "item": slot("item", self.item_slot_cost(fi)),
        })
    }
    /// 技能：槽里装着什么，会的技能各能装到哪个槽。
    fn skills_page(&self) -> Value {
        let s = &self.s;
        let node = self.node_of("skill_slot");
        let why = node.as_deref().map_or(Some("max"), |id| self.rune_why(id));
        let cost = node.as_deref().and_then(|id| self.rune_cost(id));
        let skills: Vec<Value> = s
            .skills
            .iter()
            .map(|id| {
                json!({
                    "id": id, "on": s.slots.iter().flatten().any(|x| x == id),
                    "set": (0..s.slots.len())
                        .map(|i| act("setSkill", json!([i, id]), None))
                        .collect::<Vec<_>>(),
                })
            })
            .collect();
        json!({ "slots": s.slots, "buy": priced(act("buySkillSlot", json!([]), why), cost), "skills": skills })
    }
    /// 名册：层主在前，部下在后。`awaken` 没有就是现在不能觉醒，`forms` 是有没有别的形态。
    fn team_page(&self) -> Value {
        let souls = or(self.s.souls, Fx::ZERO);
        let bosses = self.s.bosses.iter().map(|b| {
            let awaken = self.aw_cost(b.uid).map(|c| {
                let why = when(c.is_nan() || souls < c, "souls");
                ask(priced(act("awaken", json!([b.uid]), why), Some(c)))
            });
            json!({ "kind": "boss", "uid": b.uid, "id": b.id, "lv": num(b.lv), "awaken": awaken })
        });
        let mobs = self.s.mobs.iter().map(|m| {
            json!({
                "kind": "mob", "uid": m.uid, "id": m.id, "lv": num(m.lv), "rar": num(m.rar),
                "forms": !self.db.mob(m.id).forms.is_empty(),
            })
        });
        json!({ "souls": num(souls), "units": bosses.chain(mobs).collect::<Vec<_>>() })
    }
    /// 进阶：一只部下的各个形态，第一个是本相。
    fn form_page(&self, uid: Uid) -> Value {
        let Some(m) = self.s.mobs.iter().find(|m| m.uid == uid) else {
            return Value::Null;
        };
        let now = self
            .s
            .mform
            .as_ref()
            .and_then(|f| f.get(m.id.as_str())?.as_deref());
        let mut forms = vec![json!({
            "id": null, "on": now.is_none(), "go": act("setForm", json!([m.id, null]), None)
        })];
        let rec = self.holder_of(Who::Mob(uid));
        for (i, f) in self.db.mob(m.id).forms.iter().enumerate() {
            let met = self.form_open(rec.clone(), m.id.as_str(), i);
            forms.push(json!({
                "id": f.id, "on": now == Some(f.id.as_str()),
                "go": act("setForm", json!([m.id, f.id]), when(!met, "need")),
            }));
        }
        json!({ "uid": uid, "id": m.id, "rar": num(m.rar), "forms": forms })
    }
    fn captive_row(&self, e: &Captive) -> Value {
        let cost = self.recruit_cost(e.id);
        let why = if !self.recruit_open() {
            Some("recruit")
        } else if cost.is_none() {
            Some("ransom")
        } else {
            when(cost.is_some_and(|c| self.s.magic < c), "magic")
        };
        let lord = e.leader && self.recruit_open() && self.hero_of(&e.kind).is_some();
        json!({
            "id": e.id, "kind": e.kind, "level": num(e.ilvl), "rar": num(e.rar),
            "region": e.region, "leader": e.leader, "ransom": num(self.ransom_of(e.id)),
            "release": ask(act("release", json!([e.id]), None)),
            "recruit": ask(priced(act("recruit", json!([e.id]), why), cost)),
            "convert": lord.then(|| ask(priced(act("convertLeader", json!([e.id]), why), cost))),
        })
    }
    /// 牢房：没学降服时 `open` 是 false，没有人；学了收编 `recruit` 才是 true。
    fn jail_page(&self) -> Value {
        let open = self.capture_open();
        let list: Vec<Value> = self
            .s
            .jail
            .iter()
            .flatten()
            .filter(|_| open)
            .map(|e| self.captive_row(e))
            .collect();
        json!({ "open": open, "recruit": self.recruit_open(), "cap": num(self.jail_cap()), "list": list })
    }
    /// 层主专精：草稿一览（见 [`Game::spec_view`]），加上整套的操作和每个节点的加、退、选。
    /// `depth` 是节点排在第几层（前置的最深一层加一）。
    fn spec_page(&self, uid: Uid) -> Value {
        let mut view = self.spec_view(uid);
        let Some(b) = self.boss_ref(uid) else {
            return view;
        };
        let wait = || when(self.s.preset_wait.is_some(), "preset");
        let bad = |ok: bool| when(!ok, "invalid");
        let whole = |op: &str, why| act(op, json!([uid]), why);
        let dirty = view["dirty"] == true;
        let mut acts = vec![];
        if dirty {
            let why = wait().or_else(|| bad(self.spec_valid(uid, &self.spec_draft(uid))));
            acts.push(ask(whole("specApply", why)));
            acts.push(whole("specCancel", None));
        }
        if view["undo"] != 0 {
            acts.push(whole("specUndo", None));
        }
        if let Some(prev) = b.tal_prev.as_ref().filter(|_| !dirty) {
            acts.push(ask(whole(
                "specSwap",
                wait().or_else(|| bad(self.spec_valid(uid, prev))),
            )));
        }
        acts.push(ask(whole("specClear", None)));
        view["id"] = json!(b.id);
        view["acts"] = json!(acts);
        let mut depth: HashMap<String, usize> = HashMap::new();
        for n in view["nodes"].as_array_mut().into_iter().flatten() {
            let id = n["id"].as_str().unwrap_or("").to_string();
            let above = n["req"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|r| depth.get(r["id"].as_str()?).copied());
            let d = 1 + above.max().unwrap_or(0);
            let why = n["why"].as_str().map(String::from);
            n["depth"] = json!(d);
            n["step"] = num(self.spec_step(&id));
            n["add"] = act("specAdd", json!([uid, id]), why.as_deref());
            n["sub"] = act(
                "specSub",
                json!([uid, id]),
                when(n["drops"].is_null(), "none"),
            );
            let picks: Vec<Value> = n["picks"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|t| json!({ "tag": t, "go": act("specPick", json!([uid, id, t]), None) }))
                .collect();
            n["picks"] = json!(picks);
            depth.insert(id, d);
        }
        view
    }
    fn spec_step(&self, id: &str) -> Fx {
        let tree = self.db.c.boss_tree.iter().find(|n| n.id == id);
        let step = match tree {
            Some(n) => n.step,
            None => self.db.c.boss_own.at(id).and_then(|n| n.step),
        };
        or(step, Fx::ZERO)
    }
    /// 图鉴：全部层主、部下、道具。
    fn codex_page(&self) -> Value {
        let c = &self.db.c;
        json!({
            "bosses": c.bosses.iter().map(|x| x.id).collect::<Vec<_>>(),
            "mobs": c.mobs.iter().map(|x| x.id).collect::<Vec<_>>(),
            "items": c.items.iter().map(|x| x.id).collect::<Vec<_>>(),
        })
    }
    /// 设置：自动化的开关。`open` 是天赋学没学；没学时 `on` 总是 false，拨了要学会才看得到。
    fn set_page(&self) -> Value {
        let row = |id: &str, on: bool, go: Value| json!({ "id": id, "on": on, "open": self.unlocked(id), "go": go });
        let (open, scrap) = (self.s.auto_open_on, self.s.auto_scrap_on);
        let mut list = vec![
            row("auto_open", open, act("setAutoOpen", json!([!open]), None)),
            row(
                "auto_scrap",
                scrap,
                act("setAutoScrap", json!([!scrap]), None),
            ),
        ];
        list.extend(AUTO_FEATS.iter().map(|id| {
            let on = self.auto_on(id);
            row(id, on, act("setAutoFeat", json!([id, !on]), None))
        }));
        json!({ "list": list })
    }
}
