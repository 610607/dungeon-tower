//! 局面：和 JS 的 `S` 同形（字段名、可省的字段），两边存档能互读。
//! JS 里用到才建的字段（`S.x ??= …`）在这里是 Option，没建时不写进存档。

use crate::data::Map;
use crate::fx::Fx;
use crate::gold::Gold;
use crate::id::{Id, IdMap};
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub type Uid = u32;

/// 装备上的一个词条：天生的、或插进孔里的符文（gid 是拔出来时还原的符文编号）。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Affix {
    pub id: Id,
    pub v: Fx,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub t: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub innate: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gid: Option<Uid>,
    /// 配合符文点名的种类（mob / item）和 id。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub k: Option<Id>,
    #[serde(rename = "ref", skip_serializing_if = "Option::is_none")]
    pub ref_: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock: Option<bool>,
}

/// 符文栏里的一块符文。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Glyph {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub talent: Option<u8>,
    pub uid: Uid,
    /// 三行：效果（`id`）、时机（`when`，`pulse` 是每次发动）、目标（`aim`）。镶在哪个孔就用哪一行。
    pub id: Id,
    pub when: Id,
    pub aim: Id,
    /// 提升稀有度后新出的目标，等玩家换上或留旧的。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offer: Option<Id>,
    pub v: Fx,
    pub t: Fx,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub k: Option<Id>,
    #[serde(rename = "ref", skip_serializing_if = "Option::is_none")]
    pub ref_: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock: Option<bool>,
}

/// 词条句的一个位置：掉落时随机到的默认值，上面可以盖一块符文（卸下恢复默认值）。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Slot {
    /// 默认值：标签、事件、目标或稀有默认值的 id，或空（时机位空着 = 每次发动）。
    pub def: Id,
    /// 默认值的阶（和符文的 v 一样读）。
    pub dv: Fx,
    /// 稀有默认值（只能随机到，界面金色）。
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub rare: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rune: Option<Glyph>,
}

impl Slot {
    /// 在第 `pos` 个位置（0 效果、1 目标、2 时机）现在生效的值：盖着的符文用对应的那一行，没有就是默认值。
    pub fn eff(&self, pos: usize) -> (Id, Fx, bool) {
        match &self.rune {
            Some(g) => ([g.id, g.aim, g.when][pos], g.v, false),
            None => (self.def, self.dv, self.rare),
        }
    }
}

/// 一句词条句：效果、目标、时机三个位置（docs/design/73-target-slot.md）。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Line {
    #[serde(rename = "do")]
    pub do_: Slot,
    /// 目标。存档里沿用旧键 `cond`。
    #[serde(rename = "cond")]
    pub aim: Slot,
    pub when: Slot,
    /// 时机位“每第三次”的计数。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub n: Option<Fx>,
}

impl Line {
    pub fn pos(&self, i: usize) -> &Slot {
        match i {
            0 => &self.do_,
            1 => &self.aim,
            _ => &self.when,
        }
    }
    pub fn pos_mut(&mut self, i: usize) -> &mut Slot {
        match i {
            0 => &mut self.do_,
            1 => &mut self.aim,
            _ => &mut self.when,
        }
    }
}

/// 战绩（每样东西的计数，键如 strike、f:down、rx:fumble）。
pub type Rec = Map<Fx>;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Item {
    pub uid: Uid,
    pub id: Id,
    pub rar: Fx,
    pub enh: Fx,
    /// 词条句（按稀有度 1、1、2、2、3、3 句），每句三个位置。
    pub lines: Vec<Line>,
    pub trig: Fx,
    pub earned: Fx,
    pub lock: bool,
    /// 玩家标的“垃圾”（#269）：分解页有一档只分这些。和锁定互斥。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub junk: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ilvl: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cd_t: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rec: Option<Rec>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_new: Option<bool>,
    /// 换装（界面的记号，跟存档走）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub costumes: Option<Value>,
}

/// 部下（小怪），也是部队里多出来的人（body 指向本体）。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Mob {
    pub persona: Id,
    pub last_line: Option<usize>,
    pub uid: Uid,
    pub id: Id,
    pub lv: Fx,
    pub xp: Fx,
    pub rar: Fx,
    pub star: Fx,
    pub ilvl: Fx,
    /// 词条句（和道具同一套）。
    pub lines: Vec<Line>,
    pub hp: Fx,
    /// 倒着（大于 0）：等层主拉起来。
    pub revive: Fx,
    pub atk_t: Fx,
    pub hits: Fx,
    pub earned: Fx,
    /// 身上的标签（池子里不分敌我）。
    pub st: Status,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dp: Option<Map<Fx>>,
    /// 巫妖的领域：已经再站起来过一次。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub half: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body: Option<Uid>,
    /// 骨盾还能挡多少伤害。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ward: Option<Fx>,
    /// 还有几拍不消退（按标签名）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hold: Option<Map<Fx>>,
    /// 第几个倒下的（全塔的倒下次序，后起用）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fell: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revive_max: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub floor_aspd_x: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub act_t: Option<Map<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_t: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_x: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nm: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub visitor_id: Option<Uid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock: Option<bool>,
    /// 玩家标的“垃圾”（#269）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub junk: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_new: Option<bool>,
    /// 换装（界面的记号，跟存档走）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub costumes: Option<Value>,
}

/// 首领（层主）。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Boss {
    pub uid: Uid,
    pub id: Id,
    pub lv: Fx,
    pub souls: Fx,
    pub hp: Fx,
    pub revive: Fx,
    pub atk_t: Fx,
    pub cd: Fx,
    pub earned: Fx,
    /// 身上的标签（池子里不分敌我）。
    pub st: Status,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dp: Option<Map<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub xp: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tal: Option<IdMap<Fx>>,
    /// 专精的草稿：改它不影响战斗，应用时整套换上（`spec.rs`）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tal_draft: Option<IdMap<Fx>>,
    /// 上一套在用的加点，可以换回。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tal_prev: Option<IdMap<Fx>>,
    /// 草稿走过的每一步，撤销用。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tal_undo: Option<Vec<IdMap<Fx>>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub aw: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rec: Option<Rec>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exposed: Option<bool>,
    /// 还有几拍不消退（按标签名）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hold: Option<Map<Fx>>,
    /// 伏笔：技能冷却好了，等到了本层的一次反应，可以放了。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub go: Option<bool>,
    /// 要选一个的专精节点选了什么（节点 → 选项）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pick: Option<IdMap<Id>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revive_max: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub act_t: Option<Map<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_t: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_x: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nm: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub visitor_id: Option<Uid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_new: Option<bool>,
    /// 换装（界面的记号，跟存档走）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub costumes: Option<Value>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Floor {
    pub depth: Fx,
    pub items: Vec<Option<Uid>>,
    pub mobs: Vec<Option<Uid>>,
    pub boss: Option<Uid>,
    pub item_buys: Fx,
    pub mob_buys: Fx,
    pub remains: Fx,
    /// 丢在这层的财宝（份数），下一个进层的人捡走。
    pub loot: Fx,
    /// 这一拍还剩几秒、这一层走过几拍。
    pub beat_t: Fx,
    pub beat_n: Fx,
    /// 残魂（死神的领域）。
    pub souls: Fx,
    /// 本层这一阵倒下的单位数（倒下触发的上限、“每倒下一个增强”）。没人在场时清零。
    pub downs: Fx,
    /// 本层最近一次出手攻击的单位（目标“最近攻击过的单位”）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_atk: Option<(Id, Uid)>,
    /// 本层这一阵发生过的反应（幻术师：第一次不消耗）。
    pub rx_seen: Vec<Id>,
    /// 本层这一阵已经用掉的“只一次”（句子的 `once_floor`）。没人在场时清空。
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub once: Vec<Id>,
    /// 分身：每队来客各自发生过的反应（反应、队伍）。没人在场时清空。
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub rx_seen_p: Vec<(Id, Uid)>,
    /// 对每只部下只一次的记号（记号、部下）。没人在场时清空。
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub once_m: Vec<(Id, Uid)>,
    /// 分层战报：最近一段来客的经过。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub log: Option<crate::report::FloorLog>,
}

/// 封着的一份标签：哪个、几层、施加时的强度。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Sealed {
    pub tag: Id,
    pub n: Fx,
    pub dp: Fx,
}

/// 冒险者身上的标签编号（引擎 `rules::tags::Bag` 的键）。存档里还是按名字写，字段名不变。
pub mod tag {
    pub const HURT: u32 = 0;
    pub const LADEN: u32 = 1;
    pub const OIL: u32 = 2;
    pub const FEAR: u32 = 3;
    pub const BURN: u32 = 4;
    pub const POISON: u32 = 5;
    pub const ICE: u32 = 6;
    /// 按编号排的存档名。七种状态（12-14 定稿）：受伤、携宝、沾油、惊恐、燃烧、中毒、冰痕。
    pub const NAMES: [&str; 7] = ["hurt", "laden", "oil", "fear", "burn", "poison", "ice"];
    /// 带层数的（存档里写数，其余写真假）。
    pub fn stacks(t: u32) -> bool {
        matches!(t, LADEN | FEAR | BURN | POISON | ICE)
    }
    pub fn of(key: &str) -> Option<u32> {
        NAMES.iter().position(|&n| n == key).map(|i| i as u32)
    }
    /// 档位标签（内容表第 `ti` 个标签）的编号。由血量、体力算出来，不进存档。
    pub fn band(ti: usize) -> u32 {
        16 + ti as u32
    }
}

/// 标签的规矩：层数上限在 `add_stack` 里按内容表压（超出的要转成别的事），这里不压；
/// 有无的上限 1。
pub struct TagRule;
impl engine::rules::tags::TagRules for TagRule {
    fn cap(&self, t: u32) -> i32 {
        if tag::stacks(t) {
            i32::MAX
        } else {
            1
        }
    }
}

/// 翻页用的规矩：抄给谁按内容表的 `prev_of`（`Db::pages`）。
struct Paging<'a>(&'a [(u32, u32)]);
impl engine::rules::tags::TagRules for Paging<'_> {
    fn cap(&self, t: u32) -> i32 {
        TagRule.cap(t)
    }
    fn prev(&self, t: u32) -> Option<u32> {
        self.0.iter().find(|p| p.0 == t).map(|p| p.1)
    }
}

/// 冒险者身上的状态：标签和层数放在引擎的标签袋里。
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Status {
    pub bag: engine::rules::tags::Bag,
    /// 表里没写的标签（JS 里 `v.st[key] = true` 什么键都能挂）。
    pub more: Map<Value>,
}

impl Status {
    /// 几层（有无的是 0 或 1）。
    #[inline]
    pub fn n(&self, t: u32) -> Fx {
        Fx::from(self.bag.n(t))
    }
    #[inline]
    pub fn on(&self, t: u32) -> bool {
        self.bag.has(t)
    }
    /// 设成几层（层数总是整数）。
    #[inline]
    pub fn set(&mut self, t: u32, n: Fx) {
        debug_assert!(n.fract() == Fx::ZERO, "层数不是整数：{n}");
        self.bag.set(&TagRule, t, (n).to_i64() as i32);
    }
    #[inline]
    pub fn flag(&mut self, t: u32, on: bool) {
        self.bag.set(&TagRule, t, on as i32);
    }
    /// 翻页（离层）：按内容表的 `prev_of` 抄层数（受伤 → 上一层受过伤）。
    pub fn page(&mut self, pages: &[(u32, u32)]) {
        let from: Vec<u32> = pages.iter().map(|p| p.0).collect();
        self.bag.page(&Paging(pages), &from);
    }
    /// 读一个键：层数或有无，都换成数（有 = 1）。
    pub fn num(&self, key: &str) -> Fx {
        match tag::of(key) {
            Some(t) => self.n(t),
            None => match self.more.get(key) {
                Some(Value::Bool(b)) => Fx::from(*b as u8),
                Some(Value::Number(n)) => Fx::from_f64(n.as_f64().unwrap_or(0.0)),
                _ => Fx::ZERO,
            },
        }
    }
    pub fn set_num(&mut self, key: &str, n: Fx) {
        match tag::of(key) {
            Some(t) => self.set(t, n),
            None => {
                self.more.insert(key.into(), serde_json::json!(n));
            }
        }
    }
    pub fn set_flag(&mut self, key: &str) {
        match tag::of(key) {
            Some(t) => self.flag(t, true),
            None => {
                self.more.insert(key.into(), Value::Bool(true));
            }
        }
    }
}

impl Serialize for Status {
    fn serialize<S: serde::Serializer>(&self, se: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        let mut m = se.serialize_map(Some(tag::NAMES.len() + self.more.len()))?;
        for (i, name) in tag::NAMES.iter().enumerate() {
            let t = i as u32;
            if tag::stacks(t) {
                m.serialize_entry(name, &self.n(t))?;
            } else {
                m.serialize_entry(name, &self.on(t))?;
            }
        }
        for (k, v) in &self.more {
            m.serialize_entry(k, v)?;
        }
        m.end()
    }
}

impl<'de> Deserialize<'de> for Status {
    fn deserialize<D: serde::Deserializer<'de>>(de: D) -> Result<Status, D::Error> {
        let raw: Map<Value> = Map::deserialize(de)?;
        let mut st = Status::default();
        for (k, v) in raw {
            match (tag::of(&k), &v) {
                (Some(t), Value::Bool(b)) => st.flag(t, *b),
                (Some(t), Value::Number(n)) => st.set(t, Fx::from_f64(n.as_f64().unwrap_or(0.0))),
                (Some(_), _) => {}
                (None, _) => {
                    st.more.insert(k, v);
                }
            }
        }
        Ok(st)
    }
}

/// 钱袋：道具装进去的魔力，可以被下一件刃机关打落。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Purse {
    pub uid: Uid,
    pub fi: usize,
    pub si: Option<usize>,
    pub value: Fx,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Visitor {
    pub lines: Vec<Line>,
    pub ilvl: Fx,
    pub last_line: Option<usize>,
    pub paid: bool,
    pub solo: bool,
    pub detached: bool,
    pub waiting: Option<Fx>,
    pub target: bool,
    pub contract: bool,
    pub covered: bool,
    pub arrived: Fx,
    pub id: Uid,
    pub kind: Id,
    /// 性格只影响过门时的行动。
    pub persona: Id,
    /// 自己这道门开到哪（到 `door_need` 开）。
    pub door: Fx,
    /// 还要停几拍（滑倒）。
    pub stun: Fx,
    /// 身后那堆赏金：现在倒下能兑多少（界面看）。
    pub pile: Fx,
    /// 本层护甲失效（碎冰、稀有默认值）。
    pub sunder: bool,
    pub party: Uid,
    pub is_raid: bool,
    pub region: Id,
    pub elite: bool,
    pub rar: Fx,
    pub leader: bool,
    pub nm: Option<Fx>,
    pub treasure: bool,
    pub hp_max: Fx,
    pub hp: Fx,
    pub sp_max: Fx,
    pub sp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
    pub armor: Fx,
    pub armor_pct: Fx,
    pub traits: Vec<Id>,
    pub act_t: Map<Fx>,
    pub bounty: Fx,
    pub st: Status,
    pub base: Fx,
    pub mult: Fx,
    pub trig: Fx,
    pub rx: IdMap<Fx>,
    pub rx_n: Fx,
    pub rx_tot: Fx,
    pub credit: Vec<String>,
    pub res_n: Fx,
    pub mult_got: Map<Fx>,
    /// 还有几拍不消退（按标签名）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hold: Option<Map<Fx>>,
    /// 带在身上的残魂（送葬）：到下一层变成自己的惊恐。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub souls: Option<Fx>,
    /// 封着的标签（封蜡瓶）：到下一层才算获得。逃跑、倒下就没了。
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sealed: Vec<Sealed>,
    /// 本层已经封过一次的标签。
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub seal_done: Vec<Id>,
    pub fi: usize,
    pub progress: Fx,
    pub entered: bool,
    pub state: String,
    pub fight_t: Fx,
    pub atk_t: Fx,
    pub tick_t: Fx,
    pub done: bool,
    pub end: Option<String>,
    pub gained: Fx,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dp: Option<Map<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub purse: Option<Purse>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub seen: Option<Vec<Uid>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub held: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub t0: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kill_by: Option<Uid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_t: Option<Fx>,
    /// 档次：0 新人、1 老手、2 精英（预备门槛、能被消耗几次按它）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rank: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_x: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backed: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub settling: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wary_used: Option<bool>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Party {
    pub contract: bool,
    pub stream: bool,
    pub id: Uid,
    pub region: Id,
    pub is_raid: bool,
    pub treasure: bool,
    pub defenders: Vec<Uid>,
    pub vids: Vec<Uid>,
    pub done: bool,
    pub spawn_at: Fx,
}

/// 背包里的宝箱。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Pack {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<Id>,
    pub region: Id,
    /// 掉这个宝箱时所在的营地，开箱按它的掉落池
    #[serde(skip_serializing_if = "Option::is_none")]
    pub camp: Option<Id>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub raid: Option<bool>,
    pub tier: Fx,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hunt: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Recent {
    pub t: Fx,
    pub m: Fx,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct RecentParty {
    pub region: Id,
    pub stopped: Fx,
    pub total: Fx,
    pub credit: Fx,
    pub t: Fx,
    pub ok: bool,
    pub packs: Fx,
    pub clear_s: Fx,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Raid {
    pub party: Uid,
    pub region: Id,
}

/// 牢房里的俘虏。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Captive {
    pub persona: Id,
    pub lines: Vec<Line>,
    pub last_line: Option<usize>,
    pub legacy: bool,
    pub id: Uid,
    pub visitor_id: Uid,
    pub kind: Id,
    pub rar: Fx,
    pub nm: Option<Fx>,
    pub ilvl: Fx,
    pub bounty: Fx,
    pub region: Id,
    pub leader: bool,
    pub lv: Fx,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct AutoReg {
    pub t: Fx,
    pub retry: IdMap<Fx>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Defense {
    pub region: Id,
    pub tier: Fx,
    pub heat: Fx,
    pub total: usize,
    pub order: Vec<Uid>,
    pub results: Vec<Option<bool>>,
    pub defenders: Vec<Uid>,
}
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Contract {
    pub attempted: bool,
    pub region: Id,
    pub tier: Fx,
    pub heat: Fx,
    pub crew: Vec<Visitor>,
    pub active: bool,
    pub running: bool,
    pub left: u32,
}

/// 存档版本：局面的结构变了就加一，旧存档作废（不写迁移，设计者 12-15）。
/// 和 `content/tower.json` 的 `version` 一致（测试核对）。
pub const SAVE_VERSION: u32 = 21;

impl engine::kernel::save::Saved for State {
    const FORMAT: &'static str = "tower-save";
    const VERSION: u32 = SAVE_VERSION;
    /// 只存一份，不同步：按局内时间（毫秒）当先后。
    fn revision(&self) -> u64 {
        (self.time * crate::fx::fx(1000.0)).to_i64().max(0) as u64
    }
    fn device(&self) -> &str {
        ""
    }
    fn saved_at(&self) -> i64 {
        self.last_seen.to_i64() / 1000
    }
}

/// 整个局面。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct State {
    pub windows: Vec<Defense>,
    pub jail_filter: u32,
    pub watch: Option<Uid>,
    pub missed: u32,
    pub maps: u32,
    pub map_open: bool,
    pub contract: Option<Contract>,
    pub glyph_misses: Fx,
    pub short_boxes: Vec<Id>,
    pub contributions: IdMap<IdMap<Fx>>,
    pub version: Fx,
    pub seed: u32,
    pub time: Fx,
    pub uid_seq: Uid,
    pub vid_seq: Uid,
    pub pid_seq: Uid,
    pub magic: Gold,
    pub total_magic: Gold,
    pub dust: Fx,
    pub region: Id,
    pub open: Vec<Id>,
    pub visited: Vec<Id>,
    pub cleared: Vec<Id>,
    pub floors: Vec<Floor>,
    pub items: Vec<Item>,
    pub mobs: Vec<Mob>,
    pub bosses: Vec<Boss>,
    pub skills: Vec<Id>,
    pub slots: Vec<Option<Id>>,
    pub skill_cd: Vec<Fx>,
    pub runes: IdMap<Fx>,
    pub auto_open_on: bool,
    pub auto_scrap_on: bool,
    pub no_pack_stops: Fx,
    pub recent_parties: Vec<RecentParty>,
    pub auto_feed: Vec<Value>,
    pub packs_per_min_avg: Fx,
    pub visitors: Vec<Visitor>,
    pub parties: Vec<Party>,
    pub spawn_t: Fx,
    pub pack_cd: IdMap<Fx>,
    pub raid_cd: IdMap<Fx>,
    pub packs: Vec<Pack>,
    pub raid: Option<Raid>,
    pub goals: IdMap<IdMap<Fx>>,
    pub revive_lv: Fx,
    pub digs: Fx,
    pub recent: Vec<Recent>,
    pub mps_avg: Fx,
    pub last_seen: Fx,
    pub kills: Fx,
    pub flees: Fx,
    pub escapes: Fx,
    pub parties_stopped: Fx,
    pub parties_lost: Fx,
    pub packs_got: Fx,
    pub log: Vec<Value>,
    pub glyphs: Vec<Glyph>,
    // ---- 用到才建 ----
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stat: Option<Map<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ev_n: Option<IdMap<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chain_cut: Option<Fx>,
    /// 全塔一共倒下过几只部下（给每只记倒下的次序）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub down_seq: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heat: Option<IdMap<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heat_max: Option<IdMap<Fx>>,
    /// 每区选的营地
    #[serde(skip_serializing_if = "Option::is_none")]
    pub camp: Option<IdMap<Id>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heat_run: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    /// 12-13 起不用（难度只手动调），留着是为了存档格式不变。
    pub auto_heat: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ladder: Option<Map<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub boss_pt_bonus: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub souls: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pack_t: Option<IdMap<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pack_up: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub streak: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wood_run: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub no_gold: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stops_in: Option<IdMap<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub feats: Option<IdMap<Fx>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub feat_t: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_t: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_off: Option<Map<bool>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_reg: Option<AutoReg>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub jail: Option<Vec<Captive>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mrec: Option<IdMap<Rec>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mform: Option<Map<Option<String>>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bodies: Option<Vec<Mob>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offline: Option<Value>,
    /// 随机数走到哪（只在存档里写；读档接着走，不重新起头）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rng: Option<String>,
    /// 离线还要推进几秒（`away.rs`）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub catch_up: Option<Fx>,
    /// 这次离线推进开头的几个数（推完算差值，写进 `offline`）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub away0: Option<Value>,
    /// 离线时装不下的宝箱：在线时宝箱有空位就补进来。
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub pack_pending: Vec<Pack>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_scrap_rar: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub packs_lost: Option<Fx>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hunt_targets: Option<Map<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hunt_misses: Option<Map<Map<Fx>>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finds: Option<Map<Map<Fx>>>,
    /// 教学提示看过哪几条（界面的记号，跟存档走）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub coach: Option<Map<Value>>,
    /// 档位：0 普通、1 困难、2 噩梦（套在五个区外面）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tier: Option<Fx>,
    /// 开到哪一档
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tier_max: Option<Fx>,
    /// 不在玩的档位的地区进度（换档时互换）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tiers: Option<Vec<Option<TierSave>>>,
    /// 连续几队有人走出去（到 `lost_runs` 自动退一阶）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lost_run: Option<Fx>,
    /// 整塔预设（`preset.rs`）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub presets: Option<Vec<Preset>>,
    /// 在等来客走完、要换上的那一份。等的时候不放新队。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preset_wait: Option<usize>,
}

/// 预设里的一层：格位上的实例，空格也记。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct PresetFloor {
    pub boss: Option<Uid>,
    pub items: Vec<Option<Uid>>,
    pub mobs: Vec<Option<Uid>>,
}
/// 预设里的一块符文：哪件装备、哪个位置、什么符文、几阶。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct PresetRune {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub glyph: Option<Uid>,
    pub uid: Uid,
    pub k: usize,
    pub id: Id,
    pub t: Fx,
}
/// 一份整塔预设。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Preset {
    /// 玩家起的名字（没起就用默认的）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    pub saved: bool,
    pub at: Fx,
    pub floors: Vec<PresetFloor>,
    pub runes: Vec<PresetRune>,
    pub tal: Vec<(Uid, IdMap<Fx>)>,
}

/// 一档的地区进度：开了哪些区、打退过哪些、各区到第几步、拦下多少队、阶梯奖励领过哪些。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct TierSave {
    pub region: Id,
    pub open: Vec<Id>,
    pub cleared: Vec<Id>,
    pub raid_cd: IdMap<Fx>,
    pub heat: Option<IdMap<Fx>>,
    pub heat_max: Option<IdMap<Fx>>,
    pub stops_in: Option<IdMap<Fx>>,
    pub ladder: Option<Map<String>>,
    pub camp: Option<IdMap<Id>>,
}
