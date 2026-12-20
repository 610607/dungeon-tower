//! 层里的战斗（2026-12-14 定稿的规则，docs/design/01e-rules.md）。
//!
//! 一层是一个标签池子：冒险者、部下、层主都是载体（`Unit`），标签的效果不分敌我；
//! 道具只制造标签。每拍（`beat_s`）结算持续伤害、消退、门；出手按各自的攻击间隔。
//! 冒险者用 `S.visitors` 的下标（一步之内不删人，下标不变），部下、道具、首领用 uid。
//! 标签和反应在 `pool.rs`，道具和词条句在 `line.rs`。

use crate::data::{self, Need, Op, Say};
use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::id::{Id, IdMapExt, Key};
use crate::state::{tag, Status, TagRule, Uid};
use crate::util::pow;
use crate::util::{max, min, nn, or, round};
use engine::rules::band;
use serde_json::{json, Value};
use std::rc::Rc;

/// 出手的来源（记战绩、记功）。
#[derive(Clone, Debug)]
pub struct Src {
    pub kind: &'static str,
    pub uid: Uid,
    pub si: Option<usize>,
}

/// 冒险者的两条可写的量。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pool {
    Hp,
    Sp,
}

/// 标签的载体：冒险者、部下、层主。
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Unit {
    V(usize),
    Mob(Uid),
    Boss(Uid),
}

/// 效果打到谁：一个载体，或说话的那件东西自己（只用来拉起部下、引出事件）。
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Tg {
    U(Unit),
    Own(Who),
}

/// 说话的一方：冒险者、部下、道具、首领。
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Who {
    V(usize),
    Mob(Uid),
    Item(Uid),
    Boss(Uid),
}

/// 出手的场合：伤害 = 句子里的数 × pow × w × cond × 目标区 × 减免（01b 五个乘区）。
#[derive(Clone, Debug)]
pub struct Ctx {
    pub fi: usize,
    /// 1 点的规模：单位的基础值 × 装备 × 养成。
    pub pow: Fx,
    /// 时机系数。
    pub w: Fx,
    /// 条件区（1 + 各项之和）。
    pub cond: Fx,
    /// 符文特性只影响命中，不改变标签层数或赏金。
    pub hit_bonus: Fx,
    /// 赏金类的规模（金币不吃伤害的乘区）。
    pub gsc: Fx,
    pub src: Src,
    pub by: Option<Unit>,
    pub item: Option<Uid>,
    pub e: Option<Rc<Ev>>,
    /// 这一下护甲失效（稀有默认值“破甲”）。
    pub sunder: bool,
    /// 只打伤害，不附带标签。
    pub bare: bool,
    /// 遗留：这句话每个目标分到几层、按什么强度（`run_say` 先算好）。
    pub share: Option<(Fx, Fx)>,
}

impl Ctx {
    pub fn new(fi: usize, pow: Fx, src: Src) -> Ctx {
        Ctx {
            fi,
            pow,
            w: Fx::ONE,
            cond: Fx::ONE,
            hit_bonus: Fx::ONE,
            gsc: Fx::ONE,
            src,
            by: None,
            item: None,
            e: None,
            sunder: false,
            bare: false,
            share: None,
        }
    }
}

/// 一件事。`u` 是事情发生在谁身上（攻击时是挨打的），`by` 是做的人（攻击者、打倒他的人）。
#[derive(Clone, Debug, Default)]
pub struct Ev {
    pub ev: Id,
    pub fi: usize,
    pub u: Option<Unit>,
    pub by: Option<Unit>,
    pub item: Option<Uid>,
    pub elem: Option<Id>,
    pub tag: Option<Id>,
    /// “视为发生了一次”：只让监听它的句子触发、次数加一，不记战绩。
    pub as_if: bool,
    /// 这件事在事实记录里的编号（没开记录是 0）。
    pub seq: u64,
}

impl Ev {
    pub fn at(fi: usize) -> Ev {
        Ev {
            fi,
            ..Default::default()
        }
    }
    /// 做这件事的人：攻击看攻击者，别的看发生在谁身上。
    pub fn doer(&self) -> Option<Unit> {
        if self.ev == id!("attack") {
            self.by
        } else {
            self.u
        }
    }
}

/// JS 的 `arr[i]`（数）：越界是 undefined，算数时成 NaN。
pub fn at(v: &Option<Vec<Fx>>, i: Fx) -> Fx {
    v.as_ref()
        .and_then(|v| v.get((i).to_usize()))
        .copied()
        .unwrap_or(Fx::NAN)
}

pub(crate) fn tag_stacks(n: Option<Fx>, weight: Fx, condition: Fx) -> Fx {
    max(Fx::ONE, round(or(n, Fx::ONE) * weight * condition))
}

fn src_key(s: &Src) -> String {
    format!("{}:{}", s.kind, s.uid)
}

impl Src {
    pub fn new(kind: &'static str, uid: Uid) -> Src {
        Src {
            kind,
            uid,
            si: None,
        }
    }
    /// 记功只记有 uid 的道具、部下、首领。
    fn creditable(&self) -> bool {
        self.uid != 0 && matches!(self.kind, "item" | "mob" | "boss")
    }
}

/// 战绩记在哪：部下记在种类上，道具、首领记在自己身上。
#[derive(Clone, PartialEq)]
pub(crate) enum Holder {
    Kind(Id),
    Item(Uid),
    Boss(Uid),
}

/// 伤害类型和它对应的状态（燃烧 ↔ 火）。
pub fn elem_tag(e: &str) -> Option<u32> {
    Some(match e {
        "fire" => tag::BURN,
        "poison" => tag::POISON,
        "dark" => tag::FEAR,
        "ice" => tag::ICE,
        "oil" => tag::OIL,
        "gold" => tag::LADEN,
        "blade" => tag::HURT,
        _ => return None,
    })
}
pub fn tag_elem(t: u32) -> Id {
    match t {
        tag::BURN => id!("fire"),
        tag::POISON => id!("poison"),
        tag::FEAR => id!("dark"),
        tag::ICE => id!("ice"),
        tag::OIL => id!("oil"),
        tag::LADEN => id!("gold"),
        _ => id!("blade"),
    }
}

impl Game {
    // ---------- 小工具（地区、档位、金币） ----------
    pub fn pick_idx(&mut self, n: usize) -> usize {
        self.below(n)
    }
    pub fn heat_of(&self, rid: &str) -> Fx {
        self.s
            .heat
            .as_ref()
            .and_then(|h| h.at(rid).copied())
            .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO))
    }
    pub fn heat_max_of(&self, rid: &str) -> Fx {
        self.s
            .heat_max
            .as_ref()
            .and_then(|h| h.at(rid).copied())
            .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO))
    }
    /// 现在的档位（0 普通、1 困难、2 噩梦）。
    pub fn tier(&self) -> Fx {
        or(self.s.tier, Fx::ZERO)
    }
    /// 区内第 h 步（0 起）的血量或赏金倍数：按本区到下一区的比例匀速涨，
    /// 区内步数 `region_steps` 走满正好接上下一区；再乘档位倍数。
    pub fn step_mult(&self, rid: &str, h: Fx, gold: bool) -> Fx {
        let b = self.b();
        let regs = &self.db.c.regions;
        let i = regs.iter().position(|r| r.id == rid).unwrap_or(0);
        let v = |j: usize| if gold { regs[j].bounty } else { regs[j].scale };
        let ratio = if i + 1 < regs.len() {
            v(i + 1) / v(i)
        } else if i > 0 {
            v(i) / v(i - 1)
        } else {
            fx(2.0)
        };
        let n = nn(b.region_steps, fx(5.0));
        let tier = self.tier().to_usize();
        let tm = if gold { &b.tier_gold } else { &b.tier_hp };
        let t = tm
            .as_ref()
            .and_then(|l| l.get(tier).copied())
            .unwrap_or(Fx::ONE);
        let step = pow(ratio, h / n);
        // 档内曲线（15-growth.md）：区倍数（相对第一区）乘步内插，整体取本档的指数；调用的地方还会乘区倍数，这里先除掉
        let c = b
            .tier_curve
            .as_ref()
            .and_then(|l| l.get(tier).copied())
            .unwrap_or(Fx::ONE);
        if c == Fx::ONE {
            return step * t;
        }
        let base = v(i) / v(0);
        pow(base * step, c) / base * t
    }
    /// 本档的值（按档排的表，缺了用最后一格；没有表用 dflt）
    pub fn per_tier(&self, l: &Option<Vec<Fx>>, dflt: Fx) -> Fx {
        l.as_ref()
            .and_then(|l| l.get(self.tier().to_usize()).or(l.last()).copied())
            .unwrap_or(dflt)
    }
    pub fn gold(&self, n: Fx) -> Fx {
        round(
            n * self.db.region(&self.s.region).bounty / fx(5.0)
                * self.step_mult(&self.s.region, self.heat_of(&self.s.region), true),
        )
    }
    pub fn item_sc(&self, it: &crate::state::Item) -> Fx {
        let b = self.b();
        at(&b.item_rarity_mult, it.rar)
            * (Fx::ONE + b.item_enh_step * it.enh)
            * self.ilvl_mul(it.ilvl.unwrap_or(Fx::ZERO))
    }
    pub fn magic_mult(&self) -> Fx {
        self.rune_k(id!("greed_magic"))
    }
    pub fn bounty_bonus(&self) -> Fx {
        self.rune_k(id!("greed_bounty")) - Fx::ONE
    }
    pub fn region_idx(&self, rid: &str) -> Fx {
        self.db
            .c
            .regions
            .iter()
            .position(|r| r.id == rid)
            .map_or(Fx::ZERO, Fx::from)
    }
    pub fn ilvl_at(&self, rid: Option<&str>, raid: bool) -> Fx {
        let b = self.b();
        let rid = rid.unwrap_or(&self.s.region);
        self.region_idx(rid) * or(b.ilvl_per_region, fx(5.0))
            + (self.heat_of(rid) * nn(b.ilvl_heat, Fx::ONE)).floor()
            + b.tier_ilvl
                .as_ref()
                .and_then(|l| l.get(self.tier().to_usize()).copied())
                .unwrap_or(Fx::ZERO)
            + if raid {
                or(b.ilvl_raid, fx(2.0))
            } else {
                Fx::ZERO
            }
            + round(self.stat_sum(id!("legion_xp")))
            + Fx::ONE
    }

    // ---------- 载体 ----------
    /// 倒下、溃逃：看档位标签（内容表没写这两档时直接看数）。
    pub fn is_dead(&self, vi: usize) -> bool {
        let v = &self.s.visitors[vi];
        self.db.dead.map_or(v.hp <= Fx::ZERO, |t| v.st.on(t))
    }
    pub fn is_fled(&self, vi: usize) -> bool {
        let v = &self.s.visitors[vi];
        self.db.fled.map_or(v.sp <= Fx::ZERO, |t| v.st.on(t))
    }
    /// 还在场上：冒险者进了层、没结算；部下、层主站着。
    pub fn alive(&self, u: Unit) -> bool {
        match u {
            Unit::V(i) => {
                let v = &self.s.visitors[i];
                !v.done && v.entered
            }
            Unit::Mob(m) => self
                .mob_ref(m)
                .is_some_and(|m| m.revive <= Fx::ZERO && m.hp > Fx::ZERO),
            Unit::Boss(b) => self
                .boss_ref(b)
                .is_some_and(|b| b.revive <= Fx::ZERO && b.hp > Fx::ZERO),
        }
    }
    pub fn is_ours(u: Unit) -> bool {
        !matches!(u, Unit::V(_))
    }
    pub fn st_of(&self, u: Unit) -> Option<&Status> {
        match u {
            Unit::V(i) => Some(&self.s.visitors[i].st),
            Unit::Mob(m) => self.mob_ref(m).map(|m| &m.st),
            Unit::Boss(b) => self.boss_ref(b).map(|b| &b.st),
        }
    }
    pub fn st_mut(&mut self, u: Unit) -> Option<&mut Status> {
        match u {
            Unit::V(i) => Some(&mut self.s.visitors[i].st),
            Unit::Mob(m) => self.mob_mut(m).map(|m| &mut m.st),
            Unit::Boss(b) => self.boss_mut(b).map(|b| &mut b.st),
        }
    }
    /// 这个标签施加时的强度（持续伤害按它算）。
    pub fn dp_of(&self, u: Unit, t: u32) -> Option<Fx> {
        let k = tag::NAMES[t as usize];
        let dp = match u {
            Unit::V(i) => self.s.visitors[i].dp.as_ref(),
            Unit::Mob(m) => self.mob_ref(m).and_then(|m| m.dp.as_ref()),
            Unit::Boss(b) => self.boss_ref(b).and_then(|b| b.dp.as_ref()),
        };
        dp.and_then(|d| d.get(k).copied())
    }
    pub(crate) fn dp_mut(&mut self, u: Unit) -> Option<&mut data::Map<Fx>> {
        match u {
            Unit::V(i) => Some(self.s.visitors[i].dp.get_or_insert_with(Default::default)),
            Unit::Mob(m) => self
                .mob_mut(m)
                .map(|m| m.dp.get_or_insert_with(Default::default)),
            Unit::Boss(b) => self
                .boss_mut(b)
                .map(|b| b.dp.get_or_insert_with(Default::default)),
        }
    }
    pub fn layers(&self, u: Unit, t: u32) -> Fx {
        self.st_of(u).map_or(Fx::ZERO, |s| s.n(t))
    }
    pub fn hp_of(&self, u: Unit) -> Fx {
        match u {
            Unit::V(i) => self.s.visitors[i].hp,
            Unit::Mob(m) => self.mob_ref(m).map_or(Fx::ZERO, |m| m.hp),
            Unit::Boss(b) => self.boss_ref(b).map_or(Fx::ZERO, |b| b.hp),
        }
    }
    pub fn hp_max_of(&self, u: Unit) -> Fx {
        match u {
            Unit::V(i) => self.s.visitors[i].hp_max,
            Unit::Mob(m) => self.mob_ref(m).map_or(Fx::ONE, |m| self.mob_max(m).hp),
            Unit::Boss(b) => self.boss_ref(b).map_or(Fx::ONE, |b| self.boss_max(b).hp),
        }
    }
    fn traits_of(&self, u: Unit) -> Vec<Id> {
        match u {
            Unit::V(i) => self.s.visitors[i].traits.clone(),
            Unit::Mob(m) => self
                .mob_ref(m)
                .map(|m| self.db.mob(self.own_mob(m).id).traits.clone())
                .unwrap_or_default(),
            Unit::Boss(b) => self
                .boss_ref(b)
                .map(|b| self.db.boss(b.id).traits.clone())
                .unwrap_or_default(),
        }
    }
    /// 相性（12-16 甲）：单位带 `aff_<标签>` 特质，或本层层主领域给我方这一种。冒险者、部下、层主同一套。
    /// 有相性的单位不受这一系的伤害、不吃这个标签的易伤，身上每层拿标签表 `aff` 写的好处。
    pub fn has_aff(&self, u: Unit, t: u32, fi: usize) -> bool {
        let name = tag::NAMES[t as usize];
        if self
            .traits_of(u)
            .iter()
            .any(|x| x.strip_prefix("aff_") == Some(name))
        {
            return true;
        }
        Self::is_ours(u)
            && self
                .dom(fi)
                .and_then(|d| d.immune)
                .is_some_and(|im| im == name)
    }
    /// 相性好处的合计：每种有相性的标签 层数 × 每层的数。
    pub fn aff_sum(&self, u: Unit, key: &str, fi: usize) -> Fx {
        let mut sum = Fx::ZERO;
        for &(t, ti) in &self.db.state_tags {
            let Some(k) = self.db.c.tags[ti]
                .aff
                .as_ref()
                .and_then(|m| m.iter().find(|(k, _)| **k == *key).map(|(_, x)| *x))
            else {
                continue;
            };
            let n = self.layers(u, t);
            if n > Fx::ZERO && self.has_aff(u, t, fi) {
                sum += k * n;
            }
        }
        sum
    }
    /// 相性里“受到攻击时给攻击者叠层”的：(标签, 层数)，按有相性、身上有层的算（每种一次）。
    fn aff_sum_coat(&self, u: Unit, fi: usize) -> Vec<(u32, Fx)> {
        let mut v = vec![];
        for &(t, ti) in &self.db.state_tags {
            let Some(k) = self.db.c.tags[ti]
                .aff
                .as_ref()
                .and_then(|m| m.iter().find(|(k, _)| **k == "coat").map(|(_, x)| *x))
            else {
                continue;
            };
            if self.has_aff(u, t, fi) {
                v.push((t, k));
            }
        }
        v
    }
    /// 相性加的攻击倍数。
    fn aff_atk(&self, u: Unit, fi: usize) -> Fx {
        Fx::ONE + self.aff_sum(u, "atk", fi)
    }
    /// 相性缩短的攻击间隔（最多缩一半）。
    fn aff_aspd(&self, u: Unit, fi: usize, a: Fx) -> Fx {
        let k = min(fx(0.5), self.aff_sum(u, "haste", fi));
        if k > Fx::ZERO {
            a * (Fx::ONE - k)
        } else {
            a
        }
    }
    fn armor_pct_of(&self, u: Unit) -> Fx {
        let arm = |a: Option<Fx>| or(Some(at(&self.b().armor_pct, or(a, Fx::ZERO))), Fx::ZERO);
        match u {
            Unit::V(i) => {
                let v = &self.s.visitors[i];
                if v.sunder {
                    Fx::ZERO
                } else {
                    v.armor_pct
                }
            }
            Unit::Mob(m) => self
                .mob_ref(m)
                .map_or(Fx::ZERO, |m| arm(self.db.mob(self.own_mob(m).id).armor)),
            Unit::Boss(b) => self
                .boss_ref(b)
                .map_or(Fx::ZERO, |b| arm(self.db.boss(b.id).armor)),
        }
    }
    /// 本层在场的冒险者（进了层、没结算）。
    pub fn here(&self, fi: usize) -> Vec<usize> {
        (0..self.s.visitors.len())
            .filter(|&i| {
                let v = &self.s.visitors[i];
                !v.done && v.fi == fi && v.entered
            })
            .collect()
    }
    pub fn fighters(&self, fi: usize) -> Vec<usize> {
        (0..self.s.visitors.len())
            .filter(|&i| {
                let v = &self.s.visitors[i];
                !v.done && v.fi == fi && v.state == "fight"
            })
            .collect()
    }
    pub fn live_mobs(&self, fi: usize) -> Vec<Uid> {
        self.s.floors[fi]
            .mobs
            .iter()
            .flatten()
            .copied()
            .filter(|&u| self.alive(Unit::Mob(u)))
            .collect()
    }
    pub fn live_boss(&self, fi: usize) -> Option<Uid> {
        self.s.floors[fi]
            .boss
            .filter(|&b| self.alive(Unit::Boss(b)))
    }
    /// 本层的所有单位：在场的冒险者、站着的部下、站着的层主。
    pub fn units_on(&self, fi: usize) -> Vec<Unit> {
        if fi >= self.s.floors.len() {
            return vec![];
        }
        let mut v: Vec<Unit> = self.here(fi).into_iter().map(Unit::V).collect();
        v.extend(self.live_mobs(fi).into_iter().map(Unit::Mob));
        v.extend(self.live_boss(fi).map(Unit::Boss));
        v
    }
    pub fn floor_clear(&self, fi: usize) -> bool {
        self.live_mobs(fi).is_empty() && self.live_boss(fi).is_none()
    }
    fn lord_of(&self, fi: usize) -> Option<&crate::state::Boss> {
        self.s
            .floors
            .get(fi)
            .and_then(|f| f.boss)
            .and_then(|b| self.boss_ref(b))
    }
    /// 本层层主的领域：层主站着才生效。
    /// 站着的层主点亮了带这个开关的专精节点：返回开关带的数（没写是 1）。
    pub fn lord_opt(&self, fi: usize, name: &str) -> Option<Fx> {
        let b = self.boss_ref(self.live_boss(fi)?)?;
        self.db
            .boss(b.id)
            .spec
            .iter()
            .find(|n| n.opt.as_deref() == Some(name) && Self::bt_lv(Some(b), n.id) > Fx::ZERO)
            .map(|n| or(n.n, Fx::ONE))
    }
    /// 层主在要选一个的节点上选了什么（没选是第一个）。
    pub fn lord_pick(&self, fi: usize, name: &str) -> Option<Id> {
        let b = self.boss_ref(self.live_boss(fi)?)?;
        let n =
            self.db.boss(b.id).spec.iter().find(|n| {
                n.opt.as_deref() == Some(name) && Self::bt_lv(Some(b), n.id) > Fx::ZERO
            })?;
        let picks = n.picks.as_ref()?;
        b.pick
            .as_ref()
            .and_then(|p| p.get(&n.id).copied())
            .filter(|p| picks.contains(p))
            .or_else(|| picks.first().copied())
    }
    /// 还有几拍不消退的记号（冒险者、部下、层主都有）。
    fn hold_mut(&mut self, u: Unit) -> Option<&mut Option<data::Map<Fx>>> {
        match u {
            Unit::V(vi) => Some(&mut self.s.visitors[vi].hold),
            Unit::Mob(m) => self.mob_mut(m).map(|m| &mut m.hold),
            Unit::Boss(b) => self.boss_mut(b).map(|b| &mut b.hold),
        }
    }
    pub fn dom(&self, fi: usize) -> Option<data::Domain> {
        let b = self.live_boss(fi)?;
        Some(self.db.boss(self.boss_ref(b)?.id).domain.clone())
    }
    pub fn persona(&self, vi: usize) -> &data::Persona {
        let p = self.s.visitors[vi].persona;
        match self.db.personas.at(p) {
            Some(&i) => &self.db.c.personas[i],
            None => &self.db.plain,
        }
    }

    /// 条件读法（`if`）：一个标签、几个都要、或“不是”。冒险者看档位和身份，所有载体看状态。
    pub fn has_u(&self, u: Unit, need: Option<&Need>) -> bool {
        match need {
            None => false,
            Some(Need::All(l)) => l.iter().all(|n| self.has_u(u, Some(n))),
            Some(Need::Not { not }) => !self.has_u(u, Some(not)),
            Some(Need::Other(_)) => true,
            Some(Need::One(id)) => {
                let Some(&ti) = self.db.tags.get(id) else {
                    return self.traits_of(u).iter().any(|t| t == id);
                };
                let t = &self.db.c.tags[ti];
                let key = t.key.as_deref().unwrap_or(id);
                match t.hold.as_deref() {
                    Some("band") => match u {
                        Unit::V(i) => self.s.visitors[i].st.on(tag::band(ti)),
                        _ if t.of.as_deref() == Some("hp") => {
                            let (hp, mx) = (self.hp_of(u), self.hp_max_of(u));
                            match (t.below, t.at_most) {
                                (Some(b), _) => hp < mx * b,
                                (None, Some(n)) => hp <= n,
                                _ => false,
                            }
                        }
                        _ => false,
                    },
                    Some("role") => match u {
                        Unit::V(i) => {
                            let v = &self.s.visitors[i];
                            match key {
                                "isRaid" => v.is_raid,
                                "elite" => v.elite,
                                "leader" => v.leader,
                                "treasure" => v.treasure,
                                _ => false,
                            }
                        }
                        _ => false,
                    },
                    _ => self.st_of(u).is_some_and(|s| s.num(key) > Fx::ZERO),
                }
            }
        }
    }
    pub fn has(&self, vi: usize, need: Option<&Need>) -> bool {
        self.has_u(Unit::V(vi), need)
    }

    // ---------- 写血量、士气 ----------
    /// 冒险者血量、体力的唯一写入口：夹在 0 和上限之间再写，判档、换档位标签。
    pub fn put(&mut self, vi: usize, q: Pool, now: Fx) {
        let v = &mut self.s.visitors[vi];
        let (cur, mx) = match q {
            Pool::Hp => {
                v.hp = min(v.hp_max, max(Fx::ZERO, now));
                (v.hp, v.hp_max)
            }
            Pool::Sp => {
                v.sp = min(v.sp_max, max(Fx::ZERO, now));
                (v.sp, v.sp_max)
            }
        };
        let id = v.id;
        for (bi, b) in self.db.bands.iter().enumerate() {
            if b.pool != q {
                continue;
            }
            let v = &mut self.s.visitors[vi];
            let was = band_of(&v.st, b);
            let now = b.scale.band((cur).to_i64(), (mx).to_i64(), was);
            if self.bands.wrote((id, bi as u16), was, now) {
                band::swap(&mut v.st.bag, &TagRule, &b.tags, was, now);
            }
        }
    }
    /// 不记跨档地重判一个冒险者的档位（新来的、读档、整份换掉局面以后）。
    pub fn reband(&mut self, vi: usize) {
        let v = &mut self.s.visitors[vi];
        for b in self.db.bands.iter() {
            let (cur, mx) = match b.pool {
                Pool::Hp => (v.hp, v.hp_max),
                Pool::Sp => (v.sp, v.sp_max),
            };
            let was = band_of(&v.st, b);
            let now = b.scale.band((cur).to_i64(), (mx).to_i64(), was);
            band::swap(&mut v.st.bag, &TagRule, &b.tags, was, now);
        }
    }
    pub fn reband_all(&mut self) {
        self.bands = Default::default();
        for vi in 0..self.s.visitors.len() {
            self.reband(vi);
        }
    }
    /// 查档点：写过的量里跨了档的，按净变化各发一件 band 事（只发内容表写了 `tell` 的档位）。
    pub fn settle_bands(&mut self) {
        if !self.bands.pending() {
            return;
        }
        let db = self.db.clone();
        let mut out = Vec::new();
        self.bands.settle(|c| {
            let b = &db.bands[c.key.1 as usize];
            if b.tell {
                let on = b.tags.get(c.to as usize).is_some_and(|t| t.is_some());
                out.push((c.key.0, b.id, on));
            }
        });
        for (uid, id, on) in out {
            let Some(vi) = self.s.visitors.iter().position(|v| v.id == uid) else {
                continue;
            };
            let fi = self.s.visitors[vi].fi;
            self.emit(
                id!("band"),
                Ev {
                    u: Some(Unit::V(vi)),
                    tag: Some(id),
                    elem: Some(if on { id!("on") } else { id!("off") }),
                    ..Ev::at(fi)
                },
            );
        }
    }

    /// 目标区：身上的状态让这种伤害多几成（同区相加，有上限）。
    pub fn vuln_k(&self, u: Unit, elem: Option<Id>, fi: usize) -> Fx {
        let Some(st) = self.st_of(u) else {
            return Fx::ONE;
        };
        let mut sum = Fx::ZERO;
        for &(t, ti) in &self.db.state_tags {
            let n = st.n(t);
            if n <= Fx::ZERO || self.has_aff(u, t, fi) {
                continue;
            }
            if let Some(vm) = &self.db.c.tags[ti].vuln {
                for (k, x) in vm {
                    if *k == "all" || Some(*k) == elem {
                        sum += *x * n;
                    }
                }
            }
        }
        Fx::ONE + min(nn(Some(self.b().vuln_cap), fx(3.0)), sum)
    }

    /// 打一个载体的生命：目标区、抗性、护甲（物理）、领域豁免，最少 1 点。生命归零就倒下。
    pub fn harm(&mut self, u: Unit, n: Fx, elem: Option<Id>, by: Option<Unit>, fi: usize) -> Fx {
        if n <= Fx::ZERO || n.is_nan() || !self.alive(u) {
            return Fx::ZERO;
        }
        // 相性：这一系的伤害全免（直接、持续、反应）
        if let Some(t) = elem.as_deref().and_then(elem_tag) {
            if self.has_aff(u, t, fi) {
                return Fx::ZERO;
            }
        }
        let mut val = n * self.vuln_k(u, elem, fi);
        if let Some(e) = elem {
            if self
                .traits_of(u)
                .iter()
                .any(|t| t.strip_prefix("res_") == Some(e.as_str()))
            {
                val *= fx(0.5);
            }
            if e == "blade" {
                val *= Fx::ONE - self.armor_pct_of(u);
                let g = min(fx(0.5), self.aff_sum(u, "guard", fi));
                if g > Fx::ZERO {
                    val *= Fx::ONE - g;
                }
            }
        }
        // 相性（沾油）：受到攻击时给攻击者叠层
        if let Some(by) = by {
            let c = self.aff_sum_coat(u, fi);
            for (t, k) in c {
                if self.alive(by) {
                    self.gain(by, t, k, self.pw(), fi);
                }
            }
        }
        let mut val = max(Fx::ONE, round(val));
        // 骨盾：先挡掉一部分，挡完了才掉血
        let mut broke = false;
        if let Unit::Mob(m) = u {
            if let Some(w) = self
                .mob_ref(m)
                .and_then(|m| m.ward)
                .filter(|&w| w > Fx::ZERO)
            {
                let took = min(w, val);
                broke = took >= w;
                self.mob_mut(m).unwrap().ward = if broke { None } else { Some(w - took) };
                val -= took;
                self.st("ward", took);
                self.push_fx(
                    json!({ "type": "ward", "fi": fi, "uid": m, "n": took, "broke": broke }),
                );
                if broke {
                    self.emit(
                        id!("ward_break"),
                        Ev {
                            u: Some(u),
                            by,
                            ..Ev::at(fi)
                        },
                    );
                }
                if val <= Fx::ZERO || !self.alive(u) {
                    return Fx::ZERO;
                }
            }
        }
        let _ = broke;
        let down = match u {
            Unit::V(vi) => {
                let now = self.s.visitors[vi].hp - val;
                self.put(vi, Pool::Hp, now);
                if let Some(Unit::Mob(k) | Unit::Boss(k)) = by {
                    if self.s.visitors[vi].hp <= Fx::ZERO {
                        self.s.visitors[vi].kill_by.get_or_insert(k);
                    }
                }
                self.s.visitors[vi].hp <= Fx::ZERO
            }
            Unit::Mob(m) => {
                let m = self.mob_mut(m).unwrap();
                m.hp -= val;
                m.hp <= Fx::ZERO
            }
            Unit::Boss(b) => {
                let b = self.boss_mut(b).unwrap();
                b.hp -= val;
                b.hp <= Fx::ZERO
            }
        };
        self.st(&format!("dmgf:{fi}"), val);
        if !down {
            self.gain(u, tag::HURT, Fx::ONE, self.pw(), fi);
        }
        match u {
            Unit::V(vi) => self.check_end(vi, fi),
            _ if down => self.unit_down(u, by, fi),
            _ => {}
        }
        val
    }
    /// 打冒险者的士气（部下和层主没有士气）。性格的 fear_x、目标区的暗易伤都算。
    pub fn scare(&mut self, vi: usize, n: Fx, fi: usize) -> Fx {
        let v = &self.s.visitors[vi];
        if n <= Fx::ZERO || n.is_nan() || v.done {
            return Fx::ZERO;
        }
        let k = self.vuln_k(Unit::V(vi), Some(id!("dark")), fi);
        let val = max(Fx::ONE, round(n * k));
        let now = self.s.visitors[vi].sp - val;
        self.put(vi, Pool::Sp, now);
        self.check_end(vi, fi);
        val
    }
    /// 回复：冒险者在主教的层里回复变成等量伤害（领域）。
    pub fn heal(&mut self, u: Unit, sp: bool, amt: Fx, fi: usize) {
        if amt <= Fx::ZERO || !self.alive(u) {
            return;
        }
        match u {
            Unit::V(vi) => {
                if self.dom(fi).is_some_and(|d| d.heal_hurts) && !sp {
                    self.harm(u, amt, None, None, fi);
                    self.st("heal_hurts", Fx::ONE);
                    return;
                }
                let v = &self.s.visitors[vi];
                if sp {
                    let now = v.sp + round(amt);
                    self.put(vi, Pool::Sp, now);
                } else {
                    let now = v.hp + round(amt);
                    self.put(vi, Pool::Hp, now);
                    let v = &self.s.visitors[vi];
                    if v.hp >= v.hp_max {
                        self.shed(u, tag::HURT, Fx::ONE, fi);
                    }
                }
            }
            Unit::Mob(_) | Unit::Boss(_) => {
                if sp {
                    return;
                }
                let mx = self.hp_max_of(u);
                let full = match u {
                    Unit::Mob(m) => {
                        let m = self.mob_mut(m).unwrap();
                        m.hp = min(mx, m.hp + round(amt));
                        m.hp >= mx
                    }
                    Unit::Boss(b) => {
                        let b = self.boss_mut(b).unwrap();
                        b.hp = min(mx, b.hp + round(amt));
                        b.hp >= mx
                    }
                    Unit::V(_) => false,
                };
                if full {
                    self.shed(u, tag::HURT, Fx::ONE, fi);
                }
            }
        }
        self.emit(
            id!("heal"),
            Ev {
                u: Some(u),
                ..Ev::at(fi)
            },
        );
    }

    /// 部下、层主倒下。巫妖的领域：部下第一次倒下以几成生命再站起来。
    pub fn unit_down(&mut self, u: Unit, by: Option<Unit>, fi: usize) {
        let dom = self.dom(fi);
        let uid = match u {
            Unit::Mob(m) | Unit::Boss(m) => m,
            Unit::V(_) => return,
        };
        if let Unit::Mob(m) = u {
            if let Some(k) = dom.as_ref().and_then(|d| d.second) {
                let mx = self.hp_max_of(u);
                let mm = self.mob_mut(m).unwrap();
                if mm.half != Some(true) {
                    mm.half = Some(true);
                    mm.hp = max(Fx::ONE, round(mx * k));
                    self.st("second", Fx::ONE);
                    self.push_fx(json!({ "type": "second", "fi": fi, "uid": m }));
                    // 免死是一件事（不算倒下，不发倒下、登场，不留残魂）
                    self.emit(
                        id!("second"),
                        Ev {
                            u: Some(u),
                            by,
                            ..Ev::at(fi)
                        },
                    );
                    return;
                }
            }
        }
        let is_boss = matches!(u, Unit::Boss(_));
        match u {
            Unit::Mob(m) => {
                let seq = or(self.s.down_seq, Fx::ZERO) + Fx::ONE;
                self.s.down_seq = Some(seq);
                let m = self.mob_mut(m).unwrap();
                m.hp = Fx::ZERO;
                // 倒着，等层主拉起来（不自己复活）
                m.revive = Fx::ONE;
                m.revive_max = None;
                m.half = None;
                m.ward = None;
                m.hold = None;
                m.fell = Some(seq);
                let st = std::mem::take(&mut m.st);
                let dp = m.dp.clone();
                self.fallen = Some((uid, st, dp));
            }
            Unit::Boss(b) => {
                let rm = pow(self.b().revive_lord_step, self.rune_lv(id!("legion_hp")));
                let bb = self.boss_ref(b).unwrap();
                let t = self.b().boss_revive_s
                    * rm
                    * max(fx(0.2), Fx::ONE - self.bt_k(Some(bb), "revive"));
                let b = self.boss_mut(b).unwrap();
                b.hp = Fx::ZERO;
                b.revive = t;
                b.revive_max = Some(t);
                b.st = Status::default();
            }
            Unit::V(_) => {}
        }
        if let Some(fl) = self.s.floors.get_mut(fi) {
            fl.downs += Fx::ONE;
            if let Some(n) = dom.as_ref().and_then(|d| d.souls) {
                fl.souls += n;
            }
        }
        // 倒下时身上的状态清空
        self.fact(|g| json!({ "type": "tags_clear", "fi": fi, "who": crate::trace::who(g, u), "why": "down" }));
        self.st(if is_boss { "bossdown" } else { "mobdown" }, Fx::ONE);
        self.push_fx(
            json!({ "type": if is_boss { "boss_down" } else { "mob_down" }, "fi": fi, "uid": uid }),
        );
        self.emit(
            id!("down"),
            Ev {
                u: Some(u),
                by,
                ..Ev::at(fi)
            },
        );
        for o in self.ours_live(fi) {
            self.run_acts(o, fi, "ally_down", None);
        }
        if self.fallen.as_ref().is_some_and(|f| f.0 == uid) {
            self.fallen = None;
        }
    }
    /// 拉起本层倒着的部下（层主的技能节拍、招魂一类的句子）。
    pub fn raise_mob(&mut self, fi: usize, n: Fx) -> Fx {
        if fi >= self.s.floors.len() {
            return Fx::ZERO;
        }
        let mut k = Fx::ZERO;
        let mut list: Vec<Uid> = self.s.floors[fi].mobs.iter().flatten().copied().collect();
        // 后起：先救最后倒下的（默认按站位从前往后）
        if self.lord_opt(fi, "raise_last").is_some() {
            let fell = |g: &Game, u: Uid| g.mob_ref(u).and_then(|m| m.fell).unwrap_or(Fx::ZERO);
            list.sort_by(|&a, &b| fell(self, b).partial_cmp(&fell(self, a)).unwrap());
        }
        for uid in list {
            let Some(m) = self.mob_ref(uid) else { continue };
            if m.revive <= Fx::ZERO || k >= n {
                continue;
            }
            let hp = self.mob_max(m).hp;
            let m = self.mob_mut(uid).unwrap();
            m.revive = Fx::ZERO;
            m.hp = hp;
            m.half = None;
            m.ward = None;
            m.hold = None;
            m.fell = None;
            m.st = Status::default();
            k += Fx::ONE;
            self.push_fx(json!({ "type": "revive", "fi": fi, "uid": uid }));
            self.emit(
                id!("rise"),
                Ev {
                    u: Some(Unit::Mob(uid)),
                    ..Ev::at(fi)
                },
            );
            self.run_acts(Unit::Mob(uid), fi, "enter", None);
        }
        self.st("raised", k);
        k
    }
    pub(crate) fn credit_to(&mut self, u: Unit, src: &Src) {
        if let (Unit::V(vi), true) = (u, src.creditable()) {
            let tag = src_key(src);
            let v = &mut self.s.visitors[vi];
            if !v.credit.contains(&tag) {
                v.credit.push(tag);
            }
        }
    }
    /// 同一件东西在同一层对同一个人只给一次（金币、底数翻倍）。
    pub(crate) fn once(&mut self, vi: usize, src: &Src, k: &str) -> bool {
        let key = format!("{}:{k}", src_key(src));
        let v = &mut self.s.visitors[vi];
        if v.mult_got.get(&key).is_some_and(|&x| x != Fx::ZERO) {
            return false;
        }
        v.mult_got.insert(key, Fx::ONE);
        true
    }

    /// 打出一种伤害：数 × 规模 × 时机 × 条件，再按类型叠对应的状态。
    pub fn hit(&mut self, ctx: &Ctx, u: Unit, elem: Id, n: Fx) {
        if !self.alive(u) {
            return;
        }
        let amt = n * ctx.pow * ctx.w * ctx.cond * ctx.hit_bonus;
        let p = ctx.pow;
        let fi = ctx.fi;
        if ctx.sunder {
            if let Unit::V(vi) = u {
                self.s.visitors[vi].sunder = true;
            }
        }
        let mut dealt = Fx::ZERO;
        match elem.as_str() {
            "blade" => dealt = self.harm(u, amt, Some(elem), ctx.by, fi),
            "fire" => {
                dealt = self.harm(u, amt, Some(elem), ctx.by, fi);
                if !ctx.bare {
                    self.gain(u, tag::BURN, Fx::ONE, p, fi);
                }
            }
            "ice" => {
                dealt = self.harm(u, amt, Some(elem), ctx.by, fi);
                if !ctx.bare {
                    self.gain(u, tag::ICE, Fx::ONE, p, fi);
                }
            }
            "dark" => {
                if let Unit::V(vi) = u {
                    dealt = self.scare(vi, amt, fi);
                }
                if !ctx.bare {
                    self.gain(u, tag::FEAR, Fx::ONE, p, fi);
                }
            }
            "poison" => {
                if matches!(ctx.src.kind, "mob" | "boss") {
                    dealt = self.harm(u, amt, Some(elem), ctx.by, fi);
                    if !ctx.bare {
                        self.gain(u, tag::POISON, Fx::ONE, p, fi);
                    }
                } else {
                    let k = max(Fx::ONE, round(n * ctx.w * ctx.cond));
                    self.gain(u, tag::POISON, k, p, fi);
                }
            }
            "oil" => self.gain(u, tag::OIL, Fx::ONE, p, fi),
            "gold" => {
                let Unit::V(vi) = u else { return };
                let gk = self.b().gold_k;
                if self.once(vi, &ctx.src, "gold") {
                    dealt = round(self.s.visitors[vi].bounty * n * ctx.w * ctx.cond * ctx.gsc * gk);
                    self.s.visitors[vi].base += dealt;
                    self.gain(u, tag::LADEN, Fx::ONE, p, fi);
                }
            }
            _ => {}
        }
        self.st(&format!("dmg:{}:{}", ctx.src.kind, elem), dealt);
        self.st(&format!("n:{}:{}", ctx.src.kind, elem), Fx::ONE);
        self.credit_to(u, &ctx.src);
        let (vid, mob) = match u {
            Unit::V(i) => (Some(self.s.visitors[i].id), None),
            Unit::Mob(m) | Unit::Boss(m) => (None, Some(m)),
        };
        self.push_fx(json!({ "type": "hit", "fi": fi, "vid": vid, "to": mob, "elem": elem, "n": dealt, "src": ctx.src.kind, "uid": ctx.src.uid, "si": ctx.src.si }));
    }

    // ---------- 事件 ----------
    pub fn chain_cap(&self) -> Fx {
        nn(self.b().chain_cap, fx(3.0)) + self.rune_lv(id!("chain"))
    }
    /// 一件事进连锁（引擎 `bus::Cascade`）；没在办就从头办完。一件事引出的事深一层，
    /// 超过连锁上限不再引出，记一笔截断。
    pub fn emit(&mut self, ev: Id, mut e: Ev) {
        e.ev = ev;
        let cap = (self.chain_cap().floor().max(Fx::ZERO)).to_i64() as u32;
        self.cas.set_cap(cap);
        e.seq = self.fact(|g| {
            json!({ "type": "ev", "ev": e.ev, "fi": e.fi,
                "who": e.u.map(|u| crate::trace::who(g, u)), "from": e.by.map(|u| crate::trace::who(g, u)),
                "item": e.item, "elem": e.elem, "tag": e.tag, "as_if": e.as_if, "depth": g.cas.depth() + 1 })
        });
        self.count_ev(&e);
        if self.cas.emit(e).is_none() {
            self.s.chain_cut = Some(self.s.chain_cut.unwrap_or(Fx::ZERO) + Fx::ONE);
            return;
        }
        *self
            .s
            .ev_n
            .get_or_insert_with(Default::default)
            .entry(ev)
            .or_insert(Fx::ZERO) += Fx::ONE;
        if self.cas.busy() {
            return;
        }
        self.settle_bands();
        while let Some(x) = self.cas.next() {
            // 办这件事时发生的，直接原因是它
            let seq = x.seq;
            self.trace.enter(seq);
            self.dispatch(x);
            self.settle_bands();
            self.trace.leave(seq);
        }
        self.cas.done();
    }
    /// 事件符文放在条件位按“这一队本次入侵发生过几次”增强：在这里记。
    fn count_ev(&mut self, e: &Ev) {
        let is_ev = self
            .db
            .affix_ix
            .at(e.ev)
            .is_some_and(|&i| self.db.c.affixes[i].fam == "event");
        if !is_ev {
            return;
        }
        let parties: Vec<Uid> = match e.u {
            Some(Unit::V(vi)) => vec![self.s.visitors[vi].party],
            _ => {
                let mut l: Vec<Uid> = self
                    .here(e.fi)
                    .into_iter()
                    .map(|i| self.s.visitors[i].party)
                    .collect();
                l.dedup();
                l
            }
        };
        for p in self
            .s
            .parties
            .iter_mut()
            .filter(|p| parties.contains(&p.id))
        {
            *p.ev.entry(e.ev).or_insert(Fx::ZERO) += Fx::ONE;
        }
    }
    /// 谁接这件事：本层部下、道具（句子和词条句）、层主、在场冒险者的句子。
    fn dispatch(&mut self, e: Ev) {
        let db = self.db.clone();
        if e.fi >= self.s.floors.len() {
            return;
        }
        if !e.as_if {
            self.record(&e);
        }
        let e = Rc::new(e);
        let fi = e.fi;
        // 倒下触发的效果是固定的一小份，有次数上限
        if e.ev == id!("down") && self.s.floors[fi].downs > nn(Some(self.b().down_cap), fx(10.0)) {
            self.st("down_cap", Fx::ONE);
            return;
        }
        for uid in self.s.floors[fi].mobs.clone().into_iter().flatten() {
            let Some(m) = self.mob_ref(uid) else { continue };
            if m.revive > Fx::ZERO && e.u != Some(Unit::Mob(uid)) {
                continue;
            }
            for sy in self.mob_says(&db, uid) {
                if self.say_fits(sy, &e, Who::Mob(uid)) {
                    self.run_say(sy, &e, Who::Mob(uid), None);
                }
            }
            if self.alive(Unit::Mob(uid)) {
                self.lines_hear(&e, Who::Mob(uid));
            }
        }
        let items = self.s.floors[fi].items.clone();
        let skip = self.stripped(fi);
        for (si, uid) in items.iter().enumerate() {
            let Some(uid) = *uid else { continue };
            if self.item_ref(uid).is_none() || skip.contains(&si) {
                continue;
            }
            for sy in db.item(self.item_ref(uid).unwrap().id).say.iter() {
                if self.say_fits(sy, &e, Who::Item(uid)) {
                    self.run_say(sy, &e, Who::Item(uid), Some(si));
                }
            }
            self.lines_hear(&e, Who::Item(uid));
        }
        if let Some(b) = self.s.floors[fi].boss {
            if self.alive(Unit::Boss(b)) || e.u == Some(Unit::Boss(b)) {
                for sy in self.boss_says(&db, b) {
                    if self.say_fits(sy, &e, Who::Boss(b)) {
                        self.run_say(sy, &e, Who::Boss(b), None);
                    }
                }
            }
        }
        for vi in 0..self.s.visitors.len() {
            let v = &self.s.visitors[vi];
            if v.done || v.fi != fi || !v.entered {
                continue;
            }
            if self.alive(Unit::V(vi)) {
                self.lines_hear(&e, Who::V(vi));
            }
            for sy in &db.kind(self.s.visitors[vi].kind).say {
                if self.say_fits(sy, &e, Who::V(vi)) {
                    self.run_say(sy, &e, Who::V(vi), None);
                }
            }
        }
    }
    fn say_fits(&self, sy: &Say, e: &Ev, o: Who) -> bool {
        if sy.at != e.ev {
            return false;
        }
        if sy.elem.is_some() && sy.elem != e.elem {
            return false;
        }
        if sy.tag.is_some() && sy.tag != e.tag {
            return false;
        }
        if let Some(on) = sy.on.as_deref() {
            let k = match e.u {
                Some(Unit::Mob(_)) => "mob",
                Some(Unit::V(_)) => "adv",
                Some(Unit::Boss(_)) => "boss",
                None => "",
            };
            if on != k {
                return false;
            }
        }
        if sy
            .once_floor
            .is_some_and(|k| self.s.floors[e.fi].once.contains(&k))
        {
            return false;
        }
        let me = match o {
            Who::Mob(u) => e.doer() == Some(Unit::Mob(u)),
            Who::V(i) => e.doer() == Some(Unit::V(i)),
            Who::Boss(u) => e.doer() == Some(Unit::Boss(u)),
            Who::Item(u) => e.item == Some(u),
        };
        if sy.self_ && !me {
            return false;
        }
        if let (Who::Boss(b), true) = (o, sy.lit.is_some() || sy.unlit.is_some()) {
            let on = |id: Id| Self::bt_lv(self.boss_ref(b), id) > Fx::ZERO;
            if sy.lit.is_some_and(|x| !on(x)) || sy.unlit.is_some_and(on) {
                return false;
            }
        }
        if sy.other && me {
            return false;
        }
        if let Some(nth) = sy.nth.filter(|&n| n != Fx::ZERO) {
            let hits = match o {
                Who::Mob(u) => self.mob_ref(u).map_or(Fx::ZERO, |m| m.hits),
                _ => Fx::ZERO,
            };
            if hits == Fx::ZERO || hits % nth != Fx::ZERO {
                return false;
            }
        }
        true
    }
    pub(crate) fn say_w_at(&self, at: &str, self_: bool) -> Fx {
        let w = self.b().say_w.as_ref();
        let get = |k: &str| {
            w.and_then(|m| m.get(k).copied())
                .filter(|&x| x != Fx::ZERO && !x.is_nan())
        };
        (if self_ {
            get(&format!("{at}_self"))
        } else {
            None
        })
        .or_else(|| get(at))
        .unwrap_or(Fx::ONE)
    }
    /// 说话的一方的规模：部下按攻击，道具按装备，首领按技能。
    pub(crate) fn speaker_ctx(&self, who: Who, fi: usize, si: Option<usize>) -> Ctx {
        let (kind, uid) = match who {
            Who::V(_) => ("visitor", 0),
            Who::Mob(u) => ("mob", u),
            Who::Item(u) => ("item", u),
            Who::Boss(u) => ("boss", u),
        };
        let mut src = Src::new(kind, uid);
        src.si = si;
        let mut c = Ctx::new(fi, self.pw(), src);
        match who {
            Who::Mob(u) => {
                if let Some(m) = self.mob_ref(u) {
                    c.pow = self.mob_atk_on(m, fi);
                }
                c.by = Some(Unit::Mob(u));
            }
            Who::Item(u) => {
                if let Some(it) = self.item_ref(u) {
                    let pk = self.item_sc(it);
                    c.pow = self.pw() * pk * self.b().item_dmg_k;
                    c.gsc = (pk / self.ilvl_mul(it.ilvl.unwrap_or(Fx::ZERO))).sqrt();
                }
                c.item = Some(u);
            }
            Who::Boss(u) => {
                if let Some(b) = self.boss_ref(u) {
                    let bm = self.boss_max(b);
                    c.pow = bm.atk * self.b().boss_skill_k * bm.pow;
                    c.gsc = bm.pow;
                }
                c.by = Some(Unit::Boss(u));
            }
            Who::V(i) => {
                c.pow = self.s.visitors[i].atk;
                c.by = Some(Unit::V(i));
            }
        }
        c
    }
    fn run_say(&mut self, sy: &Say, e: &Rc<Ev>, who: Who, si: Option<usize>) {
        self.fact_begin(|g| json!({ "type": "say", "via": "say", "fi": e.fi, "from": g.speaker(who), "si": si, "when": e.ev }));
        self.run_say_in(sy, e, who, si);
        self.fact_close_or_drop();
    }
    fn run_say_in(&mut self, sy: &Say, e: &Rc<Ev>, who: Who, si: Option<usize>) {
        let fi = e.fi;
        let alive = |g: &Game, u: Option<Unit>| u.filter(|&u| g.alive(u));
        let mut tg: Vec<Tg> = match sy.who.as_deref() {
            Some("all") => self.units_on(fi).into_iter().map(Tg::U).collect(),
            Some("adv") | Some("fight") => self
                .here(fi)
                .into_iter()
                .map(|i| Tg::U(Unit::V(i)))
                .collect(),
            Some("by") => alive(self, e.by).map(Tg::U).into_iter().collect(),
            // 生命比例最低的冒险者
            Some("low") => {
                let mut best: Option<(usize, Fx)> = None;
                for i in self.here(fi) {
                    let v = &self.s.visitors[i];
                    let r = v.hp / v.hp_max;
                    if best.is_none_or(|(_, x)| r < x) {
                        best = Some((i, r));
                    }
                }
                best.map(|(i, _)| Tg::U(Unit::V(i))).into_iter().collect()
            }
            // 离开门最近的冒险者（门开得最多的；一样多取先来的）
            Some("door") => self
                .door_first(fi)
                .map(|i| Tg::U(Unit::V(i)))
                .into_iter()
                .collect(),
            // 我方部下：前位、生命比例最低、全部；mate 是除了这件事里那只以外的
            Some(k @ ("mob1" | "mob_low" | "mate_low" | "mobs" | "mates")) => {
                let mut l = self.live_mobs(fi);
                if k.starts_with("mate") {
                    l.retain(|&m| e.u != Some(Unit::Mob(m)));
                }
                let l: Vec<Unit> = match k {
                    "mob1" => l.first().copied().into_iter().map(Unit::Mob).collect(),
                    "mob_low" | "mate_low" => {
                        let mut best: Option<(Uid, Fx)> = None;
                        for m in l {
                            let r = self.hp_of(Unit::Mob(m)) / self.hp_max_of(Unit::Mob(m));
                            if best.is_none_or(|(_, x)| r < x) {
                                best = Some((m, r));
                            }
                        }
                        best.map(|(m, _)| Unit::Mob(m)).into_iter().collect()
                    }
                    _ => l.into_iter().map(Unit::Mob).collect(),
                };
                l.into_iter().map(Tg::U).collect()
            }
            Some("self") => vec![match who {
                Who::V(i) => Tg::U(Unit::V(i)),
                Who::Mob(u) if self.alive(Unit::Mob(u)) => Tg::U(Unit::Mob(u)),
                Who::Boss(u) if self.alive(Unit::Boss(u)) => Tg::U(Unit::Boss(u)),
                w => Tg::Own(w),
            }],
            _ => alive(self, e.u).map(Tg::U).into_iter().collect(),
        };
        if let Some(c) = &sy.if_ {
            tg.retain(|t| match *t {
                Tg::U(u) => self.has_u(u, Some(c)),
                Tg::Own(_) => true,
            });
        }
        let mut ctx = self.speaker_ctx(who, fi, si);
        let kind = ctx.src.kind;
        if let Some(k) = sy.once_unit {
            tg.retain(|t| match *t {
                Tg::U(Unit::V(vi)) => self.once(vi, &ctx.src, k.as_str()),
                _ => false,
            });
        }
        if let (Some(k), false) = (sy.once_floor, tg.is_empty()) {
            self.s.floors[fi].once.push(k);
        }
        if tg.is_empty() {
            self.st(&format!("say0:{kind}:{}", sy.at), Fx::ONE);
            return;
        }
        self.st(&format!("say:{kind}:{}", sy.at), Fx::ONE);
        let mut w = self.say_w_at(&sy.at, sy.self_);
        if let Who::Mob(u) = who {
            let lord = self.lord_of(fi);
            if sy.at == "rise" {
                w *= Fx::ONE + self.bt_k(lord, "rise_x");
            }
            let o = self.own_mob(self.mob_ref(u).unwrap());
            let k = match self.form_id_of(&o.id) {
                Some(f) => self
                    .db
                    .mob(o.id)
                    .forms
                    .iter()
                    .position(|x| x.id == f)
                    .map_or(Fx::ZERO, |i| Fx::from(i) + Fx::ONE),
                None => Fx::ZERO,
            };
            w *= Fx::ONE + or(self.b().form_step, Fx::ZERO) * k;
        }
        if let Who::V(_) = who {
            w = Fx::ONE;
        }
        ctx.w = w;
        ctx.e = Some(e.clone());
        // 遗留：刚倒下的那只身上还剩的层数，按这句话的成数平分给各个目标；分走的从剩下的里扣
        if let Some(op) = sy.do_.iter().find(|op| op.will.is_some()) {
            let t = op.will.and_then(|t| tag::of(&t));
            let left = match (&self.fallen, t) {
                (Some((_, st, _)), Some(t)) => st.n(t),
                _ => Fx::ZERO,
            };
            let each = (left * or(op.n, Fx::ONE) / Fx::from(tg.len())).floor();
            if let (Some(t), true) = (t, each > Fx::ZERO) {
                let f = self.fallen.as_mut().unwrap();
                f.1.set(t, left - each * Fx::from(tg.len()));
                let dp =
                    f.2.as_ref()
                        .and_then(|d| d.get(tag::NAMES[t as usize]).copied())
                        .unwrap_or(self.pw());
                ctx.share = Some((each, dp));
            }
        }
        for t in tg {
            if let Tg::U(u) = t {
                if !self.alive(u) {
                    continue;
                }
            }
            self.run_fx(&ctx, t, &sy.do_);
        }
        if let Some(fx) = &sy.fx {
            let mut o = serde_json::Map::new();
            o.insert("fi".into(), json!(fi));
            if kind != "visitor" {
                o.insert("uid".into(), json!(ctx.src.uid));
            }
            if let Value::Object(m) = fx {
                for (k, v) in m {
                    o.insert(k.clone(), v.clone());
                }
            }
            self.push_fx(Value::Object(o));
        }
    }

    /// 一串效果打到一个载体上（或说话的人自己：只拉起部下、引出事件）。
    pub fn run_fx(&mut self, ctx: &Ctx, t: Tg, list: &[Op]) {
        for op in list {
            let u = match t {
                Tg::U(u) => {
                    if !self.alive(u) {
                        return;
                    }
                    Some(u)
                }
                Tg::Own(_) => None,
            };
            if let Some(c) = &op.if_ {
                let ok = u.is_some_and(|u| self.has_u(u, Some(c)));
                self.run_fx(ctx, t, if ok { &op.then } else { &op.else_ });
                continue;
            }
            if let Some(k) = op.sac.filter(|&x| x != Fx::ZERO) {
                self.sacrifice(ctx, k);
                continue;
            }
            if let Some(n) = op.raise.filter(|&x| x != Fx::ZERO) {
                self.raise_mob(ctx.fi, n);
            }
            if op.souls_now.is_some_and(|x| x != Fx::ZERO) {
                let on = self.dom(ctx.fi).is_some();
                self.souls_settle(ctx.fi, on);
            }
            if let Some(n) = op.soul.filter(|&x| x > Fx::ZERO) {
                self.s.floors[ctx.fi].souls += n;
                self.fact(|_| json!({ "type": "soul", "fi": ctx.fi, "n": n, "how": "say" }));
            }
            if let (Some(ev), Some(e)) = (&op.emit, &ctx.e) {
                let mut x = (**e).clone();
                x.as_if = true;
                self.emit(*ev, x);
            }
            if let Some(k) = op.recite {
                self.recite(ctx, k.as_str());
            }
            let Some(u) = u else { continue };
            if let (Some(_), Unit::Mob(m)) = (op.ward, u) {
                let w = round(self.hp_max_of(u) * or(op.pct, fx(0.2)));
                let mm = self.mob_mut(m).unwrap();
                if mm.ward.is_none_or(|x| x < w) {
                    mm.ward = Some(w);
                    self.st("ward_on", Fx::ONE);
                    self.push_fx(json!({ "type": "ward_on", "fi": ctx.fi, "uid": m, "n": w }));
                }
            }
            if let (Some(t), Some((n, dp))) = (op.will.and_then(|t| tag::of(&t)), ctx.share) {
                self.gain(u, t, n, dp, ctx.fi);
                self.credit_to(u, &ctx.src);
            }
            if op.item_first.is_some_and(|x| x != Fx::ZERO) {
                self.item_first(ctx.fi, u, Fx::ONE);
            }
            if let Some(h) = op.hit {
                if let Some(pct) = op.pct.filter(|&x| x != Fx::ZERO) {
                    let rf = if h == "dark" {
                        self.db.ref_sp
                    } else {
                        self.db.ref_hp
                    } * self.pw();
                    let c = Ctx {
                        pow: Fx::ONE,
                        bare: op.bare,
                        ..ctx.clone()
                    };
                    self.hit(&c, u, h, rf * pct);
                } else if op.bare {
                    let c = Ctx {
                        bare: true,
                        ..ctx.clone()
                    };
                    self.hit(&c, u, h, nn(op.n, Fx::ONE));
                } else {
                    self.hit(ctx, u, h, nn(op.n, Fx::ONE));
                }
            }
            if let Some(tid) = op.tag {
                // “ev”：这件事带的那种标签（免耗的反应本来要消耗的）
                let tid = if tid == "ev" {
                    ctx.e.as_ref().and_then(|e| e.elem).unwrap_or(tid)
                } else {
                    tid
                };
                if let Some(t) = tag::of(&tid) {
                    let n = tag_stacks(op.n, ctx.w, ctx.cond);
                    self.gain(u, t, n, ctx.pow, ctx.fi);
                    self.credit_to(u, &ctx.src);
                }
            }
            if let Some(b) = op.stun.filter(|&x| x > Fx::ZERO) {
                self.stun(u, b);
                self.credit_to(u, &ctx.src);
            }
            if let Some(tid) = op.hold {
                let n = or(op.n, Fx::ONE);
                if let Some(h) = self.hold_mut(u) {
                    let h = h.get_or_insert_with(Default::default);
                    let cur = h.get(tid.as_str()).copied().unwrap_or(Fx::ZERO);
                    h.insert(tid.to_string(), max(cur, n));
                    self.fact(|g| json!({ "type": "hold", "fi": ctx.fi, "who": crate::trace::who(g, u), "tag": tid, "n": n }));
                }
            }
            if let (Some(t), Unit::V(vi)) = (op.pass.and_then(|t| tag::of(&t)), u) {
                let other = self.here(ctx.fi).into_iter().find(|&o| o != vi);
                let have = self.layers(u, t);
                let n = max(Fx::ONE, (have * or(op.n, fx(0.5))).floor());
                // 收过转来的人，在本层不再往外转
                let mark = format!("passed:{}", tag::NAMES[t as usize]);
                let got = self.s.visitors[vi].mult_got.contains_key(&mark);
                if let (Some(o), true) = (other, have > Fx::ZERO && !got) {
                    let dp = self.dp_of(u, t).unwrap_or(self.pw());
                    self.shed(u, t, n, ctx.fi);
                    self.s.visitors[o].mult_got.insert(mark, Fx::ONE);
                    self.gain(Unit::V(o), t, n, dp, ctx.fi);
                    self.credit_to(Unit::V(o), &ctx.src);
                }
            }
            if let (Some(_), Unit::V(vi)) = (op.carry.filter(|&x| x != Fx::ZERO), u) {
                let fi = ctx.fi;
                let n = self.s.floors[fi].souls;
                if n > Fx::ZERO && fi + 1 < self.s.floors.len() {
                    self.s.floors[fi].souls = Fx::ZERO;
                    let v = &mut self.s.visitors[vi];
                    v.souls = Some(or(v.souls, Fx::ZERO) + n);
                    let vid = v.id;
                    self.fact(|_| json!({ "type": "soul", "fi": fi, "n": n, "how": "carry", "who": { "vid": vid } }));
                }
            }
            if let (Some(bx), Unit::V(vi)) = (op.base_x.filter(|&x| x != Fx::ZERO), u) {
                if self.once(vi, &ctx.src, "bx") {
                    let v = &mut self.s.visitors[vi];
                    v.base = round(v.base * bx);
                    self.credit_to(u, &ctx.src);
                }
            }
            if let (Some(b), Unit::V(vi)) = (op.base.filter(|&x| x != Fx::ZERO), u) {
                let g = self.gold(b * ctx.gsc);
                self.s.visitors[vi].base += g;
            }
            if let Some(h) = op.heal {
                let amt = if h == "sp" {
                    match u {
                        Unit::V(vi) => self.s.visitors[vi].sp_max * or(op.n, fx(0.1)),
                        _ => Fx::ZERO,
                    }
                } else {
                    self.hp_max_of(u) * op.pct.unwrap_or(or(op.n, fx(0.1)))
                };
                self.heal(u, h == "sp", amt, ctx.fi);
            }
            if let Some(name) = op.eat {
                // 引毒：每层多打一份，然后拿走几层。不算反应。
                if let Some(t) = tag::of(&name) {
                    let have = self.st_of(u).map_or(Fx::ZERO, |s| s.n(t));
                    if have > Fx::ZERO {
                        let mut c = ctx.clone();
                        c.bare = true;
                        // 卡面写的就是每层几成攻击，不再乘时机系数
                        c.w = Fx::ONE;
                        let el = tag_elem(t);
                        self.push_fx(json!({ "type": "eat", "fi": ctx.fi, "tag": name, "n": min(have, or(op.n, Fx::ONE)), "who": crate::trace::who(self, u) }));
                        self.hit(&c, u, el, have * or(op.pct, Fx::ONE));
                        if self.alive(u) {
                            self.shed(u, t, min(have, or(op.n, Fx::ONE)), ctx.fi);
                        }
                    }
                }
            }
            if op.items_again.is_some_and(|x| x != Fx::ZERO) {
                // 聚焦：重放全部打在离门最近的一人身上
                let t = match self.lord_opt(ctx.fi, "again_focus") {
                    Some(_) => self.door_first(ctx.fi).map_or(u, Unit::V),
                    None => u,
                };
                self.items_again(ctx.fi, t);
            }
        }
    }

    /// 离门最近的冒险者（门开得最多的；一样多取先来的）。
    pub(crate) fn door_first(&self, fi: usize) -> Option<usize> {
        let mut best: Option<usize> = None;
        for i in self.here(fi) {
            if best.is_none_or(|b| self.s.visitors[i].door > self.s.visitors[b].door) {
                best = Some(i);
            }
        }
        best
    }
    /// 重演一只部下的登场句：只执行句子，不发登场事件，别的东西听不到。
    fn recite(&mut self, ctx: &Ctx, which: &str) {
        let fi = ctx.fi;
        let m = match which {
            "it" => match ctx.e.as_ref().and_then(|e| e.u) {
                Some(Unit::Mob(m)) => {
                    // 每只每阵一次
                    let key = (id!("recite"), m);
                    if self.s.floors[fi].once_m.contains(&key) {
                        return;
                    }
                    self.s.floors[fi].once_m.push(key);
                    Some(m)
                }
                _ => None,
            },
            _ => self.live_mobs(fi).first().copied(),
        };
        let Some(m) = m else { return };
        let db = self.db.clone();
        let e = Rc::new(Ev {
            ev: id!("rise"),
            u: Some(Unit::Mob(m)),
            as_if: true,
            ..Ev::at(fi)
        });
        self.st("recite", Fx::ONE);
        self.push_fx(json!({ "type": "recite", "fi": fi, "uid": m }));
        for sy in self.mob_says(&db, m) {
            if sy.at == "rise" {
                self.run_say(sy, &e, Who::Mob(m), None);
            }
        }
    }
    /// 献祭：把本层一个站着的部下剩下的生命 × k，平分成对在场冒险者的伤害。
    fn sacrifice(&mut self, ctx: &Ctx, k: Fx) {
        let fi = ctx.fi;
        let here = self.here(fi);
        let Some(&m) = self.live_mobs(fi).first() else {
            return;
        };
        if here.is_empty() {
            return;
        }
        let hp = self.hp_of(Unit::Mob(m));
        let x = hp * k / Fx::from(here.len());
        self.mob_mut(m).unwrap().hp = Fx::ZERO;
        self.st("sac", Fx::ONE);
        self.push_fx(json!({ "type": "sac", "fi": fi, "uid": m, "n": round(x), "item": ctx.item }));
        self.unit_down(Unit::Mob(m), None, fi);
        for vi in here {
            self.harm(Unit::V(vi), x, None, None, fi);
            self.credit_to(Unit::V(vi), &ctx.src);
        }
    }
}

impl Game {
    // ---------- 战绩 ----------
    pub(crate) fn holder_of(&self, w: Who) -> Option<Holder> {
        match w {
            Who::Mob(u) => {
                let m = self.mob_ref(u)?;
                let o = self.own_mob(m);
                Some(self.holder_for_id(o.id, Holder::Kind(o.id)))
            }
            Who::Item(u) => {
                let it = self.item_ref(u)?;
                Some(self.holder_for_id(it.id, Holder::Item(u)))
            }
            Who::Boss(u) => {
                let b = self.boss_ref(u)?;
                Some(self.holder_for_id(b.id, Holder::Boss(u)))
            }
            Who::V(_) => None,
        }
    }
    /// JS 的 isMobObj：id 是小怪、又不是道具和首领的，记在种类上。
    pub(crate) fn holder_for_id(&self, id: impl Key + Copy, own: Holder) -> Holder {
        if self.db.mob_ix.has(id) && !self.db.items.has(id) && !self.db.bosses.has(id) {
            Holder::Kind(id.key().unwrap())
        } else {
            own
        }
    }
    fn holder_add(&mut self, h: &Holder, k: &str, n: Fx) {
        let rec = match h {
            Holder::Kind(id) => self
                .s
                .mrec
                .get_or_insert_with(Default::default)
                .entry(*id)
                .or_default(),
            Holder::Item(u) => match self.s.items.iter_mut().find(|x| x.uid == *u) {
                Some(it) => it.rec.get_or_insert_with(Default::default),
                None => return,
            },
            Holder::Boss(u) => match self.s.bosses.iter_mut().find(|x| x.uid == *u) {
                Some(b) => b.rec.get_or_insert_with(Default::default),
                None => return,
            },
        };
        crate::util::bump(rec, k, n);
    }
    pub fn rec_add(&mut self, w: Who, k: &str, n: Fx) {
        if let Some(h) = self.holder_of(w) {
            self.holder_add(&h, k, n);
        }
    }
    fn record(&mut self, e: &Ev) {
        if matches!(e.ev.as_str(), "apply" | "band" | "pulse") {
            return;
        }
        let key = e.ev.as_str();
        let fi = e.fi;
        let doer = e.doer();
        let mut seen: Vec<Id> = vec![];
        for uid in self.s.floors[fi].mobs.clone().into_iter().flatten() {
            let Some(m) = self.mob_ref(uid) else { continue };
            let o = self.own_mob(m);
            let (oid, ou) = (o.id, o.uid);
            if doer == Some(Unit::Mob(uid)) {
                self.rec_add(Who::Mob(ou), key, Fx::ONE);
            } else if !seen.contains(&oid) {
                self.rec_add(Who::Mob(ou), &format!("f:{key}"), Fx::ONE);
            }
            seen.push(oid);
        }
        for uid in self.s.floors[fi].items.clone().into_iter().flatten() {
            self.rec_add(Who::Item(uid), &format!("f:{key}"), Fx::ONE);
        }
        if let Some(b) = self.s.floors[fi].boss {
            if self.boss_ref(b).is_some() {
                let k = if doer == Some(Unit::Boss(b)) {
                    key.to_string()
                } else {
                    format!("f:{key}")
                };
                self.rec_add(Who::Boss(b), &k, Fx::ONE);
            }
        }
        let adv = matches!(e.u, Some(Unit::V(_)));
        if adv && (key == "down" || key == "flee") {
            let on: Vec<Uid> = self.s.floors.iter().filter_map(|f| f.boss).collect();
            let (mx, bench) = (self.boss_lv_max(), self.b().boss_xp_bench);
            let need_k = or(self.b().boss_xp_lv, fx(25.0));
            let mut ups = vec![];
            for x in self.s.bosses.iter_mut() {
                if x.lv >= mx {
                    continue;
                }
                x.xp = Some(or(x.xp, Fx::ZERO) + if on.contains(&x.uid) { Fx::ONE } else { bench });
                if x.xp.unwrap() >= need_k * x.lv {
                    x.xp = Some(Fx::ZERO);
                    x.lv += Fx::ONE;
                    ups.push(x.uid);
                }
            }
            for u in ups {
                self.push_fx(json!({ "type": "levelup", "kind": "boss", "uid": u }));
            }
        }
    }
    pub(crate) fn record_rx(&mut self, fi: usize, id: &str) {
        // 每层每种反应触发几次：连锁页按它算每分钟次数（#50）
        self.st(&format!("rxf:{fi}:{id}"), Fx::ONE);
        let fl = &self.s.floors[fi];
        let mut ws: Vec<Who> = fl.mobs.iter().flatten().map(|&u| Who::Mob(u)).collect();
        ws.extend(fl.items.iter().flatten().map(|&u| Who::Item(u)));
        ws.extend(fl.boss.map(Who::Boss));
        let mut hs: Vec<Holder> = vec![];
        for w in ws {
            if let Some(h) = self.holder_of(w) {
                if !hs.contains(&h) {
                    hs.push(h);
                }
            }
        }
        let k = format!("rx:{id}");
        for h in hs {
            self.holder_add(&h, &k, Fx::ONE);
        }
    }

    // ---------- 句子从哪来 ----------
    pub fn form_id_of(&self, mob_id: &str) -> Option<String> {
        self.s
            .mform
            .as_ref()
            .and_then(|m| m.get(mob_id).cloned().flatten())
            .filter(|s| !s.is_empty())
    }
    pub fn form_of<'a>(&self, db: &'a crate::game::Db, mob_id: &str) -> Option<&'a data::Form> {
        let f = self.form_id_of(mob_id)?;
        db.mob(mob_id).forms.iter().find(|x| x.id == f)
    }
    /// 部下的固有效果：本种的句子（有形态读形态的）。
    pub fn mob_says<'a>(&self, db: &'a crate::game::Db, uid: Uid) -> Vec<&'a Say> {
        let Some(m) = self.mob_ref(uid) else {
            return vec![];
        };
        let o = self.own_mob(m);
        match self.form_of(db, &o.id).and_then(|f| f.say.as_ref()) {
            Some(s) => s.iter().collect(),
            None => db.mob(o.id).say.iter().collect(),
        }
    }
    pub fn boss_says<'a>(&self, db: &'a crate::game::Db, uid: Uid) -> Vec<&'a Say> {
        let b = self.boss_ref(uid).unwrap();
        let d = db.boss(b.id);
        let tier = self.aw_tier(b);
        let a = if tier == 0 { None } else { d.aw.get(tier - 1) };
        let mut out: Vec<&Say> = match a.and_then(|a| a.say.as_ref()) {
            Some(s) => s.iter().collect(),
            None => d.say.iter().collect(),
        };
        if Self::bt_lv(Some(b), "skill2") > Fx::ZERO {
            out.extend(d.skill2.say.iter());
        }
        // 点亮的专精节点
        let mut first: Vec<&Say> = vec![];
        for n in &d.spec {
            if Self::bt_lv(Some(b), n.id) > Fx::ZERO {
                first.extend(n.say.iter().filter(|s| s.first));
                out.extend(n.say.iter().filter(|s| !s.first));
            }
        }
        if !first.is_empty() {
            first.extend(out);
            return first;
        }
        out
    }

    // ---------- 进层、结算 ----------
    fn raid_snapshot(&mut self, vi: usize, fi: usize, phase: &str) {
        let v = &self.s.visitors[vi];
        if v.is_raid {
            let o = json!({ "type": "raid_snapshot", "party": v.party, "vid": v.id, "fi": fi, "phase": phase, "hp": v.hp, "sp": v.sp, "hpMax": v.hp_max, "spMax": v.sp_max });
            self.push_fx(o);
        }
    }
    pub fn enter_floor(&mut self, vi: usize, fi: usize) {
        self.report_enter(vi, fi);
        self.raid_snapshot(vi, fi, "enter");
        let t = self.s.time;
        {
            let v = &mut self.s.visitors[vi];
            v.rx = Default::default();
            v.mult_got = Default::default();
            v.entered = true;
            v.covered = false;
            v.arrived = t;
            v.door = Fx::ZERO;
            v.sunder = false;
            if v.t0.is_none() {
                v.t0 = Some(t);
            }
        }
        // 前面的人丢下的财宝，进层的人捡走
        let loot = self.s.floors[fi].loot;
        if loot > Fx::ZERO {
            self.s.floors[fi].loot = Fx::ZERO;
            let p = self.pw();
            self.gain(Unit::V(vi), tag::LADEN, loot, p, fi);
            let vid = self.s.visitors[vi].id;
            self.push_fx(json!({ "type": "pickup", "fi": fi, "vid": vid, "n": loot }));
        }
        // 从上一层带下来的残魂（送葬）：变成自己的惊恐
        if let Some(n) = self.s.visitors[vi].souls.take().filter(|&n| n > Fx::ZERO) {
            let k = min(self.b().soul_cap, n);
            let p = self.pw();
            self.gain(Unit::V(vi), tag::FEAR, k, p, fi);
            let vid = self.s.visitors[vi].id;
            self.push_fx(json!({ "type": "souls", "fi": fi, "n": k, "vid": vid }));
        }
        // 上一层封着的标签（封蜡瓶）：到这一层解封，照常算一次获得
        self.s.visitors[vi].seal_done.clear();
        for sl in std::mem::take(&mut self.s.visitors[vi].sealed) {
            let Some(t) = tag::of(&sl.tag) else { continue };
            let vid = self.s.visitors[vi].id;
            self.push_fx(
                json!({ "type": "unseal", "fi": fi, "vid": vid, "tag": sl.tag, "n": sl.n }),
            );
            self.gain(Unit::V(vi), t, sl.n, sl.dp, fi);
        }
        self.emit(
            id!("enter"),
            Ev {
                u: Some(Unit::V(vi)),
                ..Ev::at(fi)
            },
        );
        // 拾取是一件真实的事：听它的句子（守财之类）靠它触发。排在进层之后
        if loot > Fx::ZERO && self.alive(Unit::V(vi)) {
            self.emit(
                id!("pickup"),
                Ev {
                    u: Some(Unit::V(vi)),
                    ..Ev::at(fi)
                },
            );
        }
        if self.alive(Unit::V(vi)) {
            self.run_acts(Unit::V(vi), fi, "enter", None);
        }
        self.check_end(vi, fi);
    }
    pub fn goal_tier(&self, rid: &str, kind: &str) -> Fx {
        let n = self
            .s
            .goals
            .at(rid)
            .and_then(|g| g.at(kind).copied())
            .map_or(Fx::ZERO, |x| or(Some(x), Fx::ZERO));
        self.b().goal_tiers.as_ref().map_or(Fx::ZERO, |t| {
            Fx::from(t.iter().filter(|&&x| n >= x).count())
        })
    }
    pub fn goal_bonus(&self, rid: &str) -> Fx {
        let mut t = Fx::ZERO;
        if let Some(g) = self.s.goals.at(rid) {
            for n in g.values() {
                t += self.b().goal_tiers.as_ref().map_or(Fx::ZERO, |ts| {
                    Fx::from(ts.iter().filter(|&&x| *n >= x).count())
                });
            }
        }
        t * self.b().goal_bonus
    }
    /// 身后那堆赏金（还没乘结局倍数）：底数 + 加值，乘财宝、层深、反应种类、性格、目标奖励、天赋。
    pub fn pile(&self, vi: usize) -> Fx {
        let b = self.b();
        let v = &self.s.visitors[vi];
        (v.bounty + v.base)
            * (Fx::ONE + b.treasure_k * v.st.n(tag::LADEN))
            * (Fx::ONE + b.depth_k * Fx::from(v.fi))
            * (Fx::ONE + b.rx_k * v.rx_tot)
            * (Fx::ONE + self.goal_bonus(&v.region))
            * self.magic_mult()
    }
    /// 结算一个冒险者：打倒、吓跑、两样都压到一半以下再倒（绝望）兑成钱；走出去的什么都不给。
    pub fn settle(&mut self, vi: usize, fi: usize, force: Option<&'static str>) {
        if self.s.visitors[vi].done {
            return;
        }
        let b = self.b();
        let (dual_k, dead_k, fled_k) = (b.finish_dual_mult, b.finish_dead_mult, b.finish_fled_mult);
        let (dead, fled) = (self.is_dead(vi), self.is_fled(vi));
        let mut end = match force {
            Some(e) => e,
            None => {
                let v = &self.s.visitors[vi];
                if (dead && v.sp * fx(2.0) < v.sp_max) || (fled && v.hp * fx(2.0) < v.hp_max) {
                    "dual"
                } else if dead {
                    "dead"
                } else if fled {
                    "fled"
                } else {
                    "escaped"
                }
            }
        };
        let fin = match end {
            "dual" => dual_k,
            "dead" => dead_k,
            "fled" => fled_k,
            _ => Fx::ZERO,
        };
        if end == "dual"
            && (!self.s.visitors[vi].contract || self.s.visitors[vi].target)
            && self.capture(vi)
        {
            end = "captured";
        }
        let pile = self.pile(vi);
        let t = self.s.time;
        {
            let v = &mut self.s.visitors[vi];
            v.done = true;
            v.end = Some(end.into());
            v.pile = round(pile);
        }
        self.st(&format!("end:{end}"), Fx::ONE);
        self.st(&format!("endfi:{end}:{fi}"), Fx::ONE);
        let t0 = or(self.s.visitors[vi].t0, t);
        self.st("life", t - t0);
        let mut gained = Fx::ZERO;
        if self.s.watch == Some(self.s.visitors[vi].id) {
            self.s.watch = None;
        }
        if end == "escaped" || self.s.visitors[vi].contract {
            self.report_end(vi, fi, end, Fx::ZERO);
        } else if end != "escaped" {
            let v = &self.s.visitors[vi];
            gained = max(Fx::ONE, round(pile * fin));
            let (bounty, base) = (v.bounty, v.base);
            self.report_end(vi, fi, end, gained);
            self.st("inc:bounty", bounty);
            self.st("inc:base", base);
            self.st("inc:pile", pile);
            self.st("inc:fin", fin);
            self.st("inc:n", Fx::ONE);
            self.st("inc:full", gained);
            self.s.magic += gained;
            self.s.total_magic += gained;
            self.s.recent.push(crate::state::Recent { t, m: gained });
            let credit = self.s.visitors[vi].credit.clone();
            let mut sp: Vec<Id> = vec![];
            for c in &credit {
                let (k, u) = c.split_once(':').unwrap();
                if k == "mob" {
                    let u: Uid = u.parse().unwrap_or(0);
                    if let Some(m) = self.mob_ref(u) {
                        let o = self.own_mob(m);
                        let (oid, ou) = (o.id, o.uid);
                        if !sp.contains(&oid) {
                            sp.push(oid);
                            self.rec_add(Who::Mob(ou), "part", Fx::ONE);
                        }
                    }
                }
            }
            let share = if credit.is_empty() {
                Fx::ZERO
            } else {
                gained / Fx::from(credit.len())
            };
            for c in &credit {
                let (k, u) = c.split_once(':').unwrap();
                let u: Uid = u.parse().unwrap_or(0);
                let e = match k {
                    "item" => self.item_mut(u).map(|o| &mut o.earned),
                    "mob" => self.mob_mut(u).map(|o| &mut o.earned),
                    "boss" => self.boss_mut(u).map(|o| &mut o.earned),
                    _ => None,
                };
                if let Some(e) = e {
                    *e = round(or(Some(*e), Fx::ZERO) + share);
                }
            }
            let (rid, kind) = (self.s.visitors[vi].region, self.s.visitors[vi].kind);
            let before = self.goal_tier(&rid, &kind);
            *self
                .s
                .goals
                .entry(rid)
                .or_default()
                .entry(kind)
                .or_insert(Fx::ZERO) += Fx::ONE;
            if self.goal_tier(&rid, &kind) > before {
                self.push_fx(
                    json!({ "type": "goal", "region": rid, "kind": kind, "tier": before + Fx::ONE }),
                );
            }
            if end == "fled" {
                self.s.flees += Fx::ONE;
            } else {
                self.s.kills += Fx::ONE;
            }
        } else {
            self.s.escapes += Fx::ONE;
        }
        self.s.visitors[vi].gained = gained;
        self.raid_snapshot(vi, fi, if end == "escaped" { "pass" } else { "stop" });
        let v = &self.s.visitors[vi];
        let o = json!({ "type": "settle", "fi": fi, "vid": v.id, "kind": v.kind, "end": end, "gained": gained, "raid": v.is_raid, "pile": round(pile), "mult": fin });
        self.push_fx(o);
        if end != "escaped" {
            let by = self.s.visitors[vi].kill_by.and_then(|k| {
                if self.mob_ref(k).is_some() {
                    Some(Unit::Mob(k))
                } else if self.boss_ref(k).is_some() {
                    Some(Unit::Boss(k))
                } else {
                    None
                }
            });
            let ev = if end == "fled" {
                id!("flee")
            } else {
                id!("down")
            };
            if ev == id!("down") {
                if let Some(fl) = self.s.floors.get_mut(fi) {
                    fl.downs += Fx::ONE;
                }
            }
            let souls = self.dom(fi).and_then(|d| d.souls);
            if let (Some(n), Some(fl)) = (souls, self.s.floors.get_mut(fi)) {
                fl.souls += n;
            }
            self.emit(
                ev,
                Ev {
                    u: Some(Unit::V(vi)),
                    by,
                    ..Ev::at(fi)
                },
            );
            for o in self.here(fi) {
                self.run_acts(Unit::V(o), fi, "ally_down", None);
            }
        }
    }
    pub fn capture_open(&self) -> bool {
        self.b()
            .capture_unlock
            .as_ref()
            .is_some_and(|r| !r.is_empty() && self.s.open.iter().any(|o| o == r))
            && self.node_lv(id!("capture")) > Fx::ZERO
    }
    pub fn recruit_open(&self) -> bool {
        self.capture_open() && self.node_lv(id!("recruit")) > Fx::ZERO
    }
    pub fn leader_open(&self) -> bool {
        self.b()
            .leader_unlock
            .as_ref()
            .is_some_and(|r| !r.is_empty() && self.s.open.iter().any(|o| o == r))
    }
    pub fn jail_cap(&self) -> Fx {
        if self.capture_open() {
            or(self.b().jail_cap, Fx::ONE) + self.rune_lv(id!("jail"))
        } else {
            Fx::ZERO
        }
    }
    pub fn hero_of(&self, kind: &str) -> Option<&data::Boss> {
        self.db
            .c
            .bosses
            .iter()
            .find(|b| b.from.as_deref() == Some(kind))
    }
    fn capture(&mut self, vi: usize) -> bool {
        let v = &self.s.visitors[vi];
        if !self.capture_open() || (v.leader && !self.leader_open()) {
            return false;
        }
        if !self.wants(v) {
            return false;
        }
        let n = Fx::from(self.s.jail.get_or_insert_with(Vec::new).len());
        if n >= self.jail_cap() {
            self.s.missed += 1;
            self.st("jail_full", Fx::ONE);
            let v = &self.s.visitors[vi];
            let o = json!({ "type": "jail_full", "vid": v.id, "kind": v.kind });
            self.push_fx(o);
            return false;
        }
        let v = self.s.visitors[vi].clone();
        let hero = v.leader && self.hero_of(&v.kind).is_some();
        let lv = if hero {
            or(
                self.b()
                    .leader_lv
                    .as_ref()
                    .and_then(|l| l.get((self.region_idx(&v.region)).to_usize()).copied()),
                Fx::ONE,
            )
        } else {
            Fx::ZERO
        };
        let ilvl = v.ilvl.max(Fx::ONE);
        let id = self.s.uid_seq;
        self.s.uid_seq += 1;
        if !self.s.map_open && self.db.kind(v.kind).ransom_x.is_none() {
            self.s.map_open = true;
            self.s.maps += 1;
            self.push_fx(json!({"type":"map_found"}));
        }
        let mut lines = v.lines;
        for line in &mut lines {
            line.n = None;
        }
        let e = crate::state::Captive {
            lines,
            persona: v.persona,
            last_line: v.last_line,
            legacy: false,
            id,
            visitor_id: v.id,
            kind: v.kind,
            rar: or(Some(v.rar), Fx::ZERO),
            nm: v.nm,
            ilvl,
            bounty: v.bounty,
            region: v.region,
            leader: hero,
            lv,
        };
        self.s.jail.as_mut().unwrap().push(e);
        self.st("capture", Fx::ONE);
        self.push_fx(json!({ "type": "capture", "vid": v.id, "kind": v.kind, "rar": or(Some(v.rar), Fx::ZERO), "nm": v.nm, "leader": hero }));
        true
    }
    pub fn check_end(&mut self, vi: usize, fi: usize) {
        if self.s.visitors[vi].done {
            return;
        }
        if self.is_dead(vi) || self.is_fled(vi) {
            self.settle(vi, fi, None);
        }
    }
}

impl Game {
    // ---------- 出手 ----------
    /// 嘲讽：对方优先打他。
    fn taunt_on(&self, u: Unit) -> bool {
        self.slot_has(u, |op| op.taunt.is_some())
    }
    /// 职业固有槽里有没有这种常驻效果（掩护、嘲讽、优先打谁）。冒险者和收编的部下读同一张表。
    fn slot_has(&self, u: Unit, f: impl Fn(&data::Op) -> bool) -> bool {
        let db = self.db.clone();
        self.kind_row(&db, u).is_some_and(|k| {
            k.act
                .iter()
                .filter(|a| a.at == "passive" || a.at == "ally_hit")
                .flat_map(|a| a.do_.iter())
                .any(f)
        })
    }
    fn aims_top(&self, u: Unit) -> bool {
        self.slot_has(u, |op| op.aim.as_deref() == Some("top"))
    }
    pub fn front_visitor(&self, fi: usize) -> Option<usize> {
        let fs = self.fighters(fi);
        fs.iter()
            .copied()
            .find(|&i| self.taunt_on(Unit::V(i)))
            .or(fs.first().copied())
    }
    fn unit_id(&self, u: Unit) -> Id {
        match u {
            Unit::V(i) => self.s.visitors[i].kind,
            Unit::Mob(m) => self.mob_ref(m).map(|m| m.id).unwrap_or_default(),
            Unit::Boss(b) => self.boss_ref(b).map(|b| b.id).unwrap_or_default(),
        }
    }
    fn is_boss_unit(&self, u: Unit) -> bool {
        !matches!(u, Unit::V(_)) && self.db.bosses.contains_key(&self.unit_id(u))
    }
    fn kind_row<'a>(&self, db: &'a crate::game::Db, u: Unit) -> Option<&'a data::Kind> {
        match u {
            Unit::V(i) => Some(db.kind(self.s.visitors[i].kind)),
            _ => {
                let id = self.unit_id(u);
                db.mob_ix
                    .get(&id)
                    .and_then(|&i| db.mobs[i].from.as_ref())
                    .and_then(|k| db.kinds.get(k))
                    .map(|&i| &db.c.kinds[i])
            }
        }
    }
    fn acts_of<'a>(&self, db: &'a crate::game::Db, u: Unit) -> Vec<&'a data::Act> {
        if self.is_boss_unit(u) {
            return db.boss(self.unit_id(u)).act.iter().collect();
        }
        let Some(k) = self.kind_row(db, u) else {
            return vec![];
        };
        let r = match u {
            Unit::V(i) => or(Some(self.s.visitors[i].rar), Fx::ZERO),
            Unit::Mob(m) => self.own_mob(self.mob_ref(m).unwrap()).rar,
            Unit::Boss(_) => Fx::ZERO,
        };
        let mut out: Vec<&data::Act> = k.act.iter().collect();
        out.extend(k.innate.iter().take((r.max(Fx::ZERO)).to_usize()).flatten());
        out
    }
    fn unit_elem(&self, u: Unit) -> Id {
        match u {
            Unit::V(i) => self
                .db
                .kind(self.s.visitors[i].kind)
                .elem
                .unwrap_or_else(|| id!("blade")),
            _ if self.is_boss_unit(u) => self.db.boss(self.unit_id(u)).elem,
            Unit::Mob(m) => {
                let o = self.own_mob(self.mob_ref(m).unwrap());
                self.db.mob(o.id).elem
            }
            Unit::Boss(_) => id!("blade"),
        }
    }
    /// 部下在这一层的攻击：养成区加上层主专精，再乘相性（每层加几成）。
    pub fn mob_atk_on(&self, m: &crate::state::Mob, fi: usize) -> Fx {
        let o = self.own_mob(m);
        let d = self.db.mob(o.id);
        let (gear, _) = self.mob_parts(o);
        let spec = self.bt_k(self.lord_of(fi), "mob_atk");
        let base = self.mob_max(m).atk + round(d.atk * gear * spec);
        max(Fx::ONE, round(base * self.aff_atk(Unit::Mob(m.uid), fi)))
    }
    fn unit_atk(&self, u: Unit, fi: usize) -> Fx {
        match u {
            Unit::V(i) => round(self.s.visitors[i].atk * self.aff_atk(u, fi)),
            Unit::Boss(b) => {
                round(self.boss_max(self.boss_ref(b).unwrap()).atk * self.aff_atk(u, fi))
            }
            Unit::Mob(m) => self.mob_atk_on(self.mob_ref(m).unwrap(), fi),
        }
    }
    fn ours_live(&self, fi: usize) -> Vec<Unit> {
        if fi >= self.s.floors.len() {
            return vec![];
        }
        let mut v: Vec<Unit> = self.live_mobs(fi).into_iter().map(Unit::Mob).collect();
        v.extend(self.live_boss(fi).map(Unit::Boss));
        v
    }
    /// 稳定排序取生命最高的（同样高取前面的）。
    fn top_hp(&self, l: &[Unit]) -> Option<Unit> {
        let mut best: Option<Unit> = None;
        for &u in l {
            if best.is_none_or(|b| self.hp_of(u) > self.hp_of(b)) {
                best = Some(u);
            }
        }
        best
    }
    fn act_who(&self, who: &str, o: Unit, fi: usize) -> Vec<Unit> {
        let side_v = matches!(o, Unit::V(_));
        let theirs: Vec<Unit> = self.here(fi).into_iter().map(Unit::V).collect();
        let foes = if side_v {
            self.ours_live(fi)
        } else {
            theirs.clone()
        };
        match who {
            "self" => return vec![o],
            "ally" => return if side_v { theirs } else { self.ours_live(fi) },
            "foe" => return foes,
            _ => {}
        }
        if foes.is_empty() {
            return vec![];
        }
        match who {
            "last" => vec![*foes.last().unwrap()],
            "top" => vec![self.top_hp(&foes).unwrap()],
            "lord" => {
                let l = if side_v {
                    self.live_boss(fi).map(Unit::Boss)
                } else {
                    foes.iter()
                        .copied()
                        .find(|&u| matches!(u, Unit::V(i) if self.s.visitors[i].leader))
                };
                vec![l.unwrap_or(foes[0])]
            }
            _ => vec![if side_v {
                foes.iter()
                    .copied()
                    .find(|&u| self.taunt_on(u))
                    .unwrap_or(foes[0])
            } else {
                self.front_visitor(fi).map(Unit::V).unwrap_or(foes[0])
            }],
        }
    }
    fn haste(&mut self, u: Unit, t: Fx, x: Fx) {
        match u {
            Unit::V(i) => {
                let v = &mut self.s.visitors[i];
                v.haste_t = Some(t);
                v.haste_x = Some(x);
            }
            Unit::Mob(m) => {
                if let Some(m) = self.mob_mut(m) {
                    m.haste_t = Some(t);
                    m.haste_x = Some(x);
                }
            }
            Unit::Boss(b) => {
                if let Some(b) = self.boss_mut(b) {
                    b.haste_t = Some(t);
                    b.haste_x = Some(x);
                }
            }
        }
    }
    /// 角色技能（冒险者和部下通用）。
    fn run_acts(&mut self, o: Unit, fi: usize, at: &str, only: Option<&data::Act>) {
        let db = self.db.clone();
        let list: Vec<&data::Act> = match only {
            Some(a) => vec![a],
            None => self.acts_of(&db, o),
        };
        let side_v = matches!(o, Unit::V(_));
        for a in list {
            if a.at != at || !self.alive(o) {
                continue;
            }
            self.fact_begin(|g| json!({ "type": "say", "via": "act", "fi": fi, "from": crate::trace::who(g, o), "id": a.id, "when": at }));
            let atk = self.unit_atk(o, fi);
            let mut any = false;
            for tg in self.act_who(&a.who, o, fi) {
                for op in &a.do_ {
                    if !self.alive(o) || !self.alive(tg) {
                        break;
                    }
                    if let Some(h) = op.hit {
                        if tg == o {
                            continue;
                        }
                        let elem = if h == "own" { self.unit_elem(o) } else { h };
                        let kind = if side_v { "visitor" } else { "mob" };
                        let mut c = Ctx::new(fi, atk, Src::new(kind, 0));
                        c.by = Some(o);
                        self.hit(&c, tg, elem, or(op.x, Fx::ONE));
                        any = true;
                    } else if let Some(h) = op.heal {
                        let amt = if h == "sp" {
                            match tg {
                                Unit::V(ti) => self.s.visitors[ti].sp_max * or(op.n, fx(0.1)),
                                _ => Fx::ZERO,
                            }
                        } else {
                            match op.atk.filter(|&x| x != Fx::ZERO) {
                                Some(k) => atk * k,
                                None => self.hp_max_of(tg) * or(op.n, fx(0.1)),
                            }
                        };
                        self.heal(tg, h == "sp", amt, fi);
                        any = true;
                    } else if let Some(hs) = op.haste.filter(|&x| x != Fx::ZERO) {
                        self.haste(tg, or(op.s, fx(6.0)), Fx::ONE + hs);
                        any = true;
                    } else if let Some(sb) = op.self_burn.filter(|&x| x != Fx::ZERO) {
                        let p = self.pw();
                        self.gain(o, tag::BURN, sb, p, fi);
                    }
                }
            }
            self.fact_close_or_drop();
            if any {
                self.st(
                    &format!("act:{}:{at}", if side_v { "v" } else { "o" }),
                    Fx::ONE,
                );
                if let (Some(id), Unit::V(i)) = (&a.id, o) {
                    let vid = self.s.visitors[i].id;
                    self.push_fx(json!({ "type": "vskill", "fi": fi, "vid": vid, "id": id }));
                    // 冒险者放职业技能：和层主的“施放”分开，是另一件事。
                    if at == "every" {
                        self.emit(
                            id!("skill"),
                            Ev {
                                u: Some(o),
                                ..Ev::at(fi)
                            },
                        );
                    }
                }
            }
        }
    }
    /// 每隔几秒的角色技能：本层有对手才计时。
    fn tick_acts(&mut self, o: Unit, fi: usize, dt: Fx) {
        let db = self.db.clone();
        let ht = match o {
            Unit::V(i) => &mut self.s.visitors[i].haste_t,
            Unit::Mob(m) => &mut self.mob_mut(m).unwrap().haste_t,
            Unit::Boss(b) => &mut self.boss_mut(b).unwrap().haste_t,
        };
        if let Some(t) = ht.filter(|&t| t > Fx::ZERO) {
            *ht = Some(t - dt);
        }
        let list = self.acts_of(&db, o);
        for (i, a) in list.iter().enumerate() {
            if a.at != "every" {
                continue;
            }
            let s = nn(a.s, Fx::NAN);
            let key = i.to_string();
            let t = {
                let act_t = match o {
                    Unit::V(vi) => &mut self.s.visitors[vi].act_t,
                    Unit::Mob(m) => self
                        .mob_mut(m)
                        .unwrap()
                        .act_t
                        .get_or_insert_with(Default::default),
                    Unit::Boss(b) => self
                        .boss_mut(b)
                        .unwrap()
                        .act_t
                        .get_or_insert_with(Default::default),
                };
                let t = act_t.get(&key).copied().unwrap_or(s * fx(0.5)) - dt;
                act_t.insert(key.clone(), t);
                if t <= Fx::ZERO {
                    act_t.insert(key, t + s);
                }
                t
            };
            if t <= Fx::ZERO {
                self.run_acts(o, fi, "every", Some(a));
            }
        }
    }
    fn aspd_of(haste_t: Option<Fx>, haste_x: Option<Fx>, base: Fx) -> Fx {
        if haste_t.is_some_and(|t| t > Fx::ZERO) {
            base / or(haste_x, Fx::ONE)
        } else {
            base
        }
    }
    /// 部下打在场的冒险者（嘲讽的先挨打），挨打的人吃这只部下的攻击词条句。
    // 普攻锁定携宝者时，可由同队骑士接手。嘲讽本已选中骑士时也标明保护对象。
    fn intercept(&mut self, target: usize, fi: usize) -> (usize, bool) {
        let covers = |g: &Self, i: usize| g.slot_has(Unit::V(i), |op| op.cover.is_some());
        let v = &self.s.visitors[target];
        let knight = covers(self, target);
        if !knight && v.st.n(tag::LADEN) <= Fx::ZERO {
            return (target, false);
        }
        let Some(other) = self.fighters(fi).into_iter().find(|&i| {
            let a = &self.s.visitors[i];
            i != target
                && if knight {
                    a.st.n(tag::LADEN) > Fx::ZERO
                } else {
                    covers(self, i) && !a.covered
                }
        }) else {
            return (target, false);
        };
        let (guard, ally) = if knight {
            (target, other)
        } else {
            (other, target)
        };
        if self.s.visitors[guard].covered {
            return (target, false);
        }
        self.s.visitors[guard].covered = true;
        self.push_fx(json!({"type":"cover","fi":fi,"vid":self.s.visitors[guard].id,"ally":self.s.visitors[ally].id,"kind":self.s.visitors[ally].kind}));
        (guard, true)
    }
    fn mob_attack(&mut self, mu: Uid, fi: usize) {
        let db = self.db.clone();
        let m = self.mob_ref(mu).unwrap();
        let own = self.own_mob(m).uid;
        let elem = db.mob(self.own_mob(m).id).elem;
        let v = if self.aims_top(Unit::Mob(own)) {
            let fs: Vec<Unit> = self.fighters(fi).into_iter().map(Unit::V).collect();
            self.top_hp(&fs).map(|u| match u {
                Unit::V(i) => i,
                _ => unreachable!(),
            })
        } else {
            self.front_visitor(fi)
        };
        let Some(vi) = v else { return };
        let (vi, covered) = self.intercept(vi, fi);
        self.mob_mut(mu).unwrap().hits += Fx::ONE;
        let ctx = self.speaker_ctx(Who::Mob(mu), fi, None);
        self.hit(&ctx, Unit::V(vi), elem, Fx::ONE);
        if self.is_dead(vi) {
            self.rec_add(Who::Mob(own), "kill", Fx::ONE);
        }
        let vid = self.s.visitors[vi].id;
        self.push_fx(json!({ "type": "mob_atk", "fi": fi, "uid": mu, "vid": vid }));
        // 掩护是一件事：这一击结算完，掩护的人还在场才发。
        if covered && self.alive(Unit::V(vi)) {
            self.emit(
                id!("cover"),
                Ev {
                    u: Some(Unit::V(vi)),
                    by: Some(Unit::Mob(mu)),
                    ..Ev::at(fi)
                },
            );
        }
        self.emit(
            id!("attack"),
            Ev {
                u: Some(Unit::V(vi)),
                by: Some(Unit::Mob(mu)),
                ..Ev::at(fi)
            },
        );
        self.lines_attack(Who::Mob(mu), Unit::V(vi), fi);
        if self.alive(Unit::Mob(mu)) {
            self.run_acts(Unit::Mob(mu), fi, "strike", None);
        }
    }
    fn boss_attack(&mut self, bu: Uid, fi: usize) {
        let Some(vi) = self.front_visitor(fi) else {
            return;
        };
        let b = self.boss_ref(bu).unwrap();
        let elem = self.db.boss(b.id).elem;
        let atk = round(self.boss_max(b).atk * self.aff_atk(Unit::Boss(bu), fi));
        let mut ctx = Ctx::new(fi, atk, Src::new("boss", bu));
        ctx.by = Some(Unit::Boss(bu));
        self.hit(&ctx, Unit::V(vi), elem, Fx::ONE);
        let vid = self.s.visitors[vi].id;
        self.push_fx(json!({ "type": "boss_atk", "fi": fi, "uid": bu, "vid": vid }));
        self.emit(
            id!("attack"),
            Ev {
                u: Some(Unit::V(vi)),
                by: Some(Unit::Boss(bu)),
                ..Ev::at(fi)
            },
        );
    }
    /// 层主的技能节拍：有部下倒着就拉一个起来（这一拍不放技能），没人倒着才放技能。
    fn lord_beat(&mut self, bu: Uid, fi: usize) -> bool {
        let fallen = self.s.floors[fi]
            .mobs
            .iter()
            .flatten()
            .any(|&u| self.mob_ref(u).is_some_and(|m| m.revive > Fx::ZERO));
        if fallen {
            self.raise_mob(fi, Fx::ONE);
            self.st("lord_raise", Fx::ONE);
            self.push_fx(json!({ "type": "lord_raise", "fi": fi, "uid": bu }));
            return true;
        }
        if self.here(fi).is_empty() {
            return false;
        }
        // 伏笔：冷却好了先不放，等本层下一次反应（`pool.rs` 的 fired 里记）
        if self.lord_opt(fi, "cast_wait").is_some() {
            let b = self.boss_mut(bu).unwrap();
            if b.go != Some(true) {
                return false;
            }
            b.go = None;
        }
        let rx0 = self.rx_count;
        self.emit(
            id!("cast"),
            Ev {
                u: Some(Unit::Boss(bu)),
                ..Ev::at(fi)
            },
        );
        // 返场：这次施法期间发生过反应，冷却缩短
        if let (Some(k), true) = (self.lord_opt(fi, "encore"), self.rx_count > rx0) {
            self.cd_cut = k;
        }
        let id = self.db.boss(self.boss_ref(bu).unwrap().id).skill.id;
        self.push_fx(json!({ "type": "boss_skill", "fi": fi, "uid": bu, "id": id }));
        true
    }
    /// 职业与词条负责战斗，性格只在门前生效。
    fn visitor_act(&mut self, vi: usize, fi: usize) {
        let last = fi + 1 >= self.s.floors.len();
        let aspd = self.s.visitors[vi].aspd;
        // 魅魔的领域：惊恐够了的人改打同层的冒险者
        if let Some(c) = self.dom(fi).and_then(|d| d.charm) {
            if self.layers(Unit::V(vi), tag::FEAR) >= c {
                if let Some(o) = self.here(fi).into_iter().find(|&o| o != vi) {
                    let n = self.unit_atk(Unit::V(vi), fi) * fx(0.5);
                    self.visitor_strike(vi, fi, Unit::V(o), n);
                    self.st("charm", Fx::ONE);
                    return;
                }
            }
        }
        let ms = self.live_mobs(fi);
        let bs = self.live_boss(fi).map(Unit::Boss);
        let tgt = if self.aims_top(Unit::V(vi)) {
            let mut l: Vec<Unit> = ms.iter().map(|&u| Unit::Mob(u)).collect();
            l.extend(bs);
            self.top_hp(&l)
        } else {
            ms.iter()
                .copied()
                .map(Unit::Mob)
                .find(|&u| self.taunt_on(u))
                .or(ms.first().map(|&u| Unit::Mob(u)))
                .or(bs)
        };
        match tgt {
            Some(t) => {
                let n = self.unit_atk(Unit::V(vi), fi);
                self.visitor_strike(vi, fi, t, n);
            }
            None if !last => {
                let k = self.door_k(vi);
                let add = self.b().door_work * aspd / self.b().beat_s * k;
                self.s.visitors[vi].door += add;
                self.door_check(vi, fi);
            }
            None => {}
        }
    }
    fn visitor_strike(&mut self, vi: usize, fi: usize, t: Unit, n: Fx) {
        let elem = self
            .db
            .kind(self.s.visitors[vi].kind)
            .elem
            .unwrap_or_else(|| id!("blade"));
        let vid = self.s.visitors[vi].id;
        let (uid, to) = match t {
            Unit::Mob(u) | Unit::Boss(u) => (Some(u), None),
            Unit::V(o) => (None, Some(self.s.visitors[o].id)),
        };
        self.push_fx(json!({ "type": "v_atk", "fi": fi, "vid": vid, "uid": uid, "to": to, "boss": matches!(t, Unit::Boss(_)), "n": n }));
        self.harm(t, n, Some(elem), Some(Unit::V(vi)), fi);
        self.emit(
            id!("attack"),
            Ev {
                u: Some(t),
                by: Some(Unit::V(vi)),
                ..Ev::at(fi)
            },
        );
        if self.alive(Unit::V(vi)) {
            self.lines_attack(Who::V(vi), t, fi);
        }
        // 挨打：部下、层主受到普通攻击（它自己的句子听这个）
        if !matches!(t, Unit::V(_)) {
            self.emit(
                id!("struck"),
                Ev {
                    u: Some(t),
                    by: Some(Unit::V(vi)),
                    ..Ev::at(fi)
                },
            );
        }
        self.run_acts(Unit::V(vi), fi, "strike", None);
    }
    /// 开门的效率：负重（携宝遇沾油）减半。
    fn door_k(&self, vi: usize) -> Fx {
        if self.keep_on(Unit::V(vi), "door_half").is_some() {
            fx(0.5)
        } else {
            Fx::ONE
        }
    }
    /// 门开了：拿一份财宝；知足的拿够就走，士气见底就逃跑，否则下一层。
    fn door_check(&mut self, vi: usize, fi: usize) {
        let v = &self.s.visitors[vi];
        if v.done || fi + 1 >= self.s.floors.len() || v.door < self.b().door_need {
            return;
        }
        let vid = v.id;
        if self.wait_at_exit(vi, fi) {
            return;
        }
        self.push_fx(json!({ "type": "door", "fi": fi, "vid": vid }));
        self.st("door", Fx::ONE);
        let p = self.pw();
        self.gain(Unit::V(vi), tag::LADEN, Fx::ONE, p, fi);
        if self.s.visitors[vi].done {
            return;
        }
        let per = self.persona(vi).clone();
        let v = &self.s.visitors[vi];
        if per
            .leave_at
            .is_some_and(|n| n > Fx::ZERO && v.st.n(tag::LADEN) >= n)
        {
            self.push_fx(json!({ "type": "escape", "vid": vid, "fi": fi }));
            self.settle(vi, fi, Some("escaped"));
            return;
        }
        let flee = self.b().flee_at * or(per.flee_x, Fx::ONE);
        if !per.no_flee && v.sp < v.sp_max * flee {
            self.settle(vi, fi, Some("escaped"));
            return;
        }
        self.s.visitors[vi].waiting = None;
        self.move_on(vi);
    }
    fn move_on(&mut self, vi: usize) {
        let fi = self.s.visitors[vi].fi;
        self.emit(
            id!("leave"),
            Ev {
                u: Some(Unit::V(vi)),
                ..Ev::at(fi)
            },
        );
        if self.s.visitors[vi].done {
            return;
        }
        // 鼠王的领域：离层的人把身上的标签传给下一层已经在场的人
        if self.dom(fi).is_some_and(|d| d.relay) {
            let st = self.s.visitors[vi].st.clone();
            let tags = self.db.state_tags.clone();
            for o in self.here(fi + 1) {
                for &(t, _) in &tags {
                    let n = st.n(t);
                    let cur = self.s.visitors[o].st.n(t);
                    if n > cur {
                        let dp = self.dp_of(Unit::V(vi), t).unwrap_or(self.pw());
                        self.gain(Unit::V(o), t, n - cur, dp, fi + 1);
                    }
                }
            }
            self.st("relay", Fx::ONE);
        }
        let v = &mut self.s.visitors[vi];
        if v.rx_n > Fx::ZERO {
            v.trig += Fx::ONE;
        }
        v.rx_n = Fx::ZERO;
        self.report_end(vi, fi, "pass", Fx::ZERO);
        self.raid_snapshot(vi, fi, "pass");
        let v = &mut self.s.visitors[vi];
        v.fi += 1;
        v.progress = Fx::ZERO;
        v.entered = false;
        v.state = "walk".into();
        v.fight_t = Fx::ZERO;
        v.door = Fx::ZERO;
        v.stun = Fx::ZERO;
        v.sunder = false;
        let (vid, nfi) = (v.id, v.fi);
        self.push_fx(json!({ "type": "down", "vid": vid, "fi": nfi }));
    }

    /// 残魂变成在场冒险者的惊恐（每拍一次；丧钟提前办一次）。
    pub(crate) fn souls_settle(&mut self, fi: usize, dom_on: bool) {
        let souls = self.s.floors[fi].souls;
        if souls <= Fx::ZERO {
            return;
        }
        self.s.floors[fi].souls = Fx::ZERO;
        if dom_on {
            let k = min(self.b().soul_cap, souls);
            let p = self.pw();
            for vi in self.here(fi) {
                self.gain(Unit::V(vi), tag::FEAR, k, p, fi);
            }
            self.push_fx(json!({ "type": "souls", "fi": fi, "n": k }));
        }
    }
    /// 一拍（`beat_s`）：持续伤害、消退、残魂、牧师、门漏、眩晕。
    pub fn beat(&mut self, fi: usize) {
        let b = self.b().clone();
        self.s.floors[fi].beat_n += Fx::ONE;
        let n = self.s.floors[fi].beat_n;
        let dom = self.dom(fi);
        let units = self.units_on(fi);
        let tags = self.db.state_tags.clone();
        // 持续伤害（不分敌我）
        for &u in &units {
            self.dot(u, tag::BURN, fi);
            self.dot(u, tag::POISON, fi);
            let Unit::V(vi) = u else { continue };
            if !self.alive(u) {
                continue;
            }
            let fear = self.layers(u, tag::FEAR);
            if fear > Fx::ZERO && !self.has_aff(u, tag::FEAR, fi) {
                let dp = self.dp_of(u, tag::FEAR).unwrap_or(self.pw());
                let d = self.scare(vi, fear * dp * b.fear_k, fi);
                self.st("dmg:dot:fear", d);
            }
            if let Some(k) = self.keep_on(u, "fear_burn").map(|r| or(r.k, Fx::ONE)) {
                let dp = self.dp_of(u, tag::BURN).unwrap_or(self.pw());
                let x = self.layers(u, tag::BURN) * k * dp * b.fear_k;
                let d = self.scare(vi, x, fi);
                self.st("dmg:rx:fright_fire", d);
            }
            if let Some(k) = self.keep_on(u, "fear_lost").map(|r| or(r.k, fx(0.3))) {
                let v = &self.s.visitors[vi];
                if v.done {
                    continue;
                }
                let lost = Fx::ONE - v.hp / v.hp_max;
                let x = lost * k * v.sp_max * self.layers(u, tag::FEAR) / self.tag_max(tag::FEAR);
                let d = self.scare(vi, x, fi);
                self.st("dmg:rx:unnerve", d);
            }
        }
        // 相性（中毒）：每拍按层回复生命
        for &u in &units {
            if !self.alive(u) {
                continue;
            }
            let k = self.aff_sum(u, "heal", fi);
            if k > Fx::ZERO {
                let amt = self.hp_max_of(u) * k;
                self.heal(u, false, amt, fi);
            }
        }
        // 消退：离开来源才掉（本层有制造这个标签的道具时不掉）；本层没有冒险者的拍，道具停手，照常消退（12-16 甲）
        let src = if self.here(fi).is_empty() {
            0
        } else {
            self.sources(fi)
        };
        let hold = dom.as_ref().and_then(|d| d.hold).and_then(|h| tag::of(&h));
        for &u in &units {
            if !self.alive(u) {
                continue;
            }
            let sealed = self.keep_on(u, "seal").is_some();
            for &(t, ti) in &tags {
                let d = &self.db.c.tags[ti];
                let Some(k) = d.decay.filter(|&x| x > Fx::ZERO) else {
                    continue;
                };
                if src & (1 << t) != 0 || hold == Some(t) || (t == tag::POISON && sealed) {
                    continue;
                }
                if let Some(e) = d.decay_every.filter(|&x| x > Fx::ONE) {
                    if n % e != Fx::ZERO {
                        continue;
                    }
                }
                // 延迟消退（寒意之类）
                let held = self
                    .hold_mut(u)
                    .and_then(|h| h.as_ref())
                    .and_then(|h| h.get(tag::NAMES[t as usize]).copied())
                    .is_some_and(|x| x > Fx::ZERO);
                if held {
                    continue;
                }
                let was = self.layers(u, t);
                self.shed(u, t, k, fi);
                // 自然消退是一件事：听它的句子（余悸之类）靠它触发。反应消耗不走这里
                if was > self.layers(u, t) && self.db.heard_fade {
                    self.emit(
                        id!("fade"),
                        Ev {
                            u: Some(u),
                            tag: Some(crate::id::Id::of(tag::NAMES[t as usize])),
                            ..Ev::at(fi)
                        },
                    );
                }
            }
            if let Some(slot) = self.hold_mut(u) {
                if let Some(h) = slot.as_mut() {
                    h.retain(|_, x| {
                        *x -= Fx::ONE;
                        *x > Fx::ZERO
                    });
                    if h.is_empty() {
                        *slot = None;
                    }
                }
            }
        }
        let here = self.here(fi);
        // 死神：残魂变成在场冒险者的惊恐
        // 领域按这一拍开头算（这一拍里层主倒下，这一拍的残魂照结）
        self.souls_settle(fi, dom.is_some());
        // 赏金猎人：受伤的冒险者叠中毒
        if let Some(k) = dom.as_ref().and_then(|d| d.hurt_poison) {
            let p = self.pw();
            for &vi in &here {
                if self.layers(Unit::V(vi), tag::HURT) > Fx::ZERO {
                    self.gain(Unit::V(vi), tag::POISON, k, p, fi);
                }
            }
        }
        // 门：守军站着时也每拍开一点；滑倒的这一拍不开
        let last = fi + 1 >= self.s.floors.len();
        for vi in self.fighters(fi) {
            let v = &mut self.s.visitors[vi];
            if v.stun > Fx::ZERO {
                v.stun -= Fx::ONE;
                continue;
            }
            if last {
                continue;
            }
            let k = self.door_k(vi);
            self.s.visitors[vi].door += b.door_leak * k;
            self.door_check(vi, fi);
        }
    }
    /// 持续伤害一跳：层数 × 施加时的强度 × 系数。
    pub(crate) fn dot(&mut self, u: Unit, t: u32, fi: usize) {
        if !self.alive(u) {
            return;
        }
        let n = self.layers(u, t);
        if n <= Fx::ZERO {
            return;
        }
        let b = self.b();
        let k = match t {
            tag::BURN => b.dot_k,
            tag::POISON => b.dot_k * b.poison_k,
            _ => return,
        };
        let dp = self.dp_of(u, t).unwrap_or(self.pw());
        let d = self.harm(u, n * dp * k, Some(tag_elem(t)), None, fi);
        self.st(&format!("dmg:dot:{}", tag::NAMES[t as usize]), d);
    }

    pub fn tick_floor(&mut self, fi: usize, dt: Fx) {
        let lord = self.s.floors[fi]
            .boss
            .filter(|&b| self.boss_ref(b).is_some());
        // 层主自己倒了，过几秒复活；站着时按技能节拍拉部下或放技能
        if let Some(bu) = lord {
            let b = self.boss_mut(bu).unwrap();
            if b.revive > Fx::ZERO {
                b.revive -= dt;
                if b.revive <= Fx::ZERO {
                    b.revive = Fx::ZERO;
                    let hp = self.boss_max(self.boss_ref(bu).unwrap()).hp;
                    self.boss_mut(bu).unwrap().hp = hp;
                    self.push_fx(json!({ "type": "revive", "fi": fi, "uid": bu, "boss": true }));
                    self.emit(
                        id!("rise"),
                        Ev {
                            u: Some(Unit::Boss(bu)),
                            ..Ev::at(fi)
                        },
                    );
                }
            } else {
                b.cd -= dt;
                if b.cd <= Fx::ZERO {
                    let cd = if self.lord_beat(bu, fi) {
                        let cut = std::mem::take(&mut self.cd_cut);
                        max(Fx::ZERO, self.boss_max(self.boss_ref(bu).unwrap()).cd - cut)
                    } else {
                        Fx::ZERO
                    };
                    if let Some(b) = self.boss_mut(bu) {
                        b.cd = cd;
                    }
                }
            }
        }
        let m_reg = or(self.b().mob_regen, Fx::ZERO)
            + self.bt_k(lord.and_then(|b| self.boss_ref(b)), "mob_regen");
        for u in self.live_mobs(fi) {
            let mx = self.mob_max(self.mob_ref(u).unwrap()).hp;
            let m = self.mob_mut(u).unwrap();
            if m.hp < mx {
                m.hp = min(mx, m.hp + mx * m_reg * dt);
            }
        }
        if let Some(bu) = self.live_boss(fi) {
            let b = self.boss_ref(bu).unwrap();
            let mx = self.boss_max(b).hp;
            let k = or(self.b().boss_regen, Fx::ZERO) + self.bt_k(Some(b), "regen");
            let b = self.boss_mut(bu).unwrap();
            if b.hp < mx {
                b.hp = min(mx, b.hp + mx * k * dt);
            }
        }
        // 拍子：标签在没人的时候也照常消退、烧
        let bs = self.b().beat_s;
        let fl = &mut self.s.floors[fi];
        fl.beat_t += dt;
        if fl.beat_t >= bs {
            fl.beat_t -= bs;
            self.beat(fi);
        }
        let vs: Vec<usize> = (0..self.s.visitors.len())
            .filter(|&i| !self.s.visitors[i].done && self.s.visitors[i].fi == fi)
            .collect();
        if vs.is_empty() {
            let fl = &mut self.s.floors[fi];
            fl.downs = Fx::ZERO;
            fl.souls = Fx::ZERO;
            fl.rx_seen.clear();
            fl.once.clear();
            fl.rx_seen_p.clear();
            fl.once_m.clear();
            return;
        }
        self.item_timers(fi, dt);
        if let Some(bu) = self.live_boss(fi) {
            self.tick_acts(Unit::Boss(bu), fi, dt);
            if !self.fighters(fi).is_empty() && self.alive(Unit::Boss(bu)) {
                let b = self.boss_mut(bu).unwrap();
                b.atk_t -= dt;
                if b.atk_t <= Fx::ZERO {
                    let b = self.boss_ref(bu).unwrap();
                    let a = Self::aspd_of(b.haste_t, b.haste_x, self.boss_max(b).aspd);
                    let a = self.aff_aspd(Unit::Boss(bu), fi, a);
                    self.boss_mut(bu).unwrap().atk_t = a;
                    self.fact_begin(|_| json!({ "type": "say", "via": "attack", "fi": fi, "from": { "uid": bu, "boss": true } }));
                    self.boss_attack(bu, fi);
                    self.fact_close_or_drop();
                }
            }
        }
        for mu in self.live_mobs(fi) {
            if !self.alive(Unit::Mob(mu)) {
                continue;
            }
            self.tick_acts(Unit::Mob(mu), fi, dt);
            let m = self.mob_mut(mu).unwrap();
            m.atk_t -= dt;
            if m.atk_t <= Fx::ZERO {
                let m = self.mob_ref(mu).unwrap();
                let a = Self::aspd_of(m.haste_t, m.haste_x, self.mob_max(m).aspd);
                let a = self.aff_aspd(Unit::Mob(mu), fi, a);
                self.mob_mut(mu).unwrap().atk_t = a;
                self.fact_begin(
                    |_| json!({ "type": "say", "via": "attack", "fi": fi, "from": { "uid": mu } }),
                );
                self.mob_attack(mu, fi);
                self.fact_close_or_drop();
            }
        }
        let walk_s = self.b().walk_s;
        let last = fi + 1 >= self.s.floors.len();
        for vi in vs {
            if self.s.visitors[vi].done {
                continue;
            }
            if self.s.visitors[vi].state == "walk" {
                let v = &mut self.s.visitors[vi];
                v.progress += dt / walk_s;
                if !v.entered && v.progress >= fx(0.35) {
                    self.enter_floor(vi, fi);
                }
                let v = &mut self.s.visitors[vi];
                if !v.done && v.progress >= Fx::ONE {
                    v.progress = Fx::ONE;
                    v.state = "fight".into();
                }
                continue;
            }
            // 最底层没有门：层主倒着（或没有层主）时在场的人走出去
            if last && self.live_boss(fi).is_none() {
                let vid = self.s.visitors[vi].id;
                self.push_fx(json!({ "type": "escape", "vid": vid, "fi": fi }));
                self.settle(vi, fi, Some("escaped"));
                continue;
            }
            self.s.visitors[vi].fight_t += dt;
            self.tick_acts(Unit::V(vi), fi, dt);
            if self.s.visitors[vi].done {
                continue;
            }
            let pile = round(self.pile(vi));
            let v = &mut self.s.visitors[vi];
            v.pile = pile;
            v.atk_t -= dt;
            if v.atk_t <= Fx::ZERO {
                let a = Self::aspd_of(v.haste_t, v.haste_x, v.aspd);
                let a = self.aff_aspd(Unit::V(vi), fi, a);
                let v = &mut self.s.visitors[vi];
                v.atk_t = a;
                if v.stun <= Fx::ZERO {
                    self.fact_begin(|g| json!({ "type": "say", "via": "attack", "fi": fi, "from": crate::trace::who(g, Unit::V(vi)) }));
                    self.visitor_act(vi, fi);
                    self.fact_close_or_drop();
                }
            }
        }
    }

    /// 城主技能：冷却好了，打本层人最多的那层。
    pub fn cast_skills(&mut self, dt: Fx) {
        let db = self.db.clone();
        for i in 0..self.s.slots.len() {
            let Some(id) = self.s.slots[i] else {
                continue;
            };
            if self.s.skill_cd.len() <= i {
                self.s.skill_cd.resize(i + 1, Fx::ZERO);
            }
            let cd = self.s.skill_cd[i] - dt;
            self.s.skill_cd[i] = cd;
            if cd > Fx::ZERO {
                continue;
            }
            let mut best: Option<usize> = None;
            let mut bn = 0;
            for fi in 0..self.s.floors.len() {
                let n = self.here(fi).len();
                if n > bn {
                    bn = n;
                    best = Some(fi);
                }
            }
            let Some(best) = best else {
                self.s.skill_cd[i] = Fx::ZERO;
                continue;
            };
            let d = &db.c.skills[db.skills[&id]];
            let ctx = Ctx::new(best, self.pw(), Src::new("skill", 0));
            self.fact_begin(
                |_| json!({ "type": "say", "via": "skill", "fi": best, "id": id, "slot": i }),
            );
            for vi in self.here(best) {
                self.run_fx(&ctx, Tg::U(Unit::V(vi)), &d.fx);
            }
            self.fact_close_or_drop();
            self.s.skill_cd[i] = d.cd;
            self.push_fx(json!({ "type": "cast", "fi": best, "id": id, "slot": i }));
        }
    }
}

/// 现在在哪一档：看挂着哪一档的标签；都没挂的是没有标签的那档。
fn band_of(st: &Status, b: &crate::game::BandDef) -> u8 {
    let mut none = 0;
    for (i, t) in b.tags.iter().enumerate() {
        match t {
            Some(t) if st.on(*t) => return i as u8,
            None => none = i as u8,
            _ => {}
        }
    }
    none
}
