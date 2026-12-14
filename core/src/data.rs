//! 内容数据：`content/tower.json` 的结构。数一律是 Fx（照 JS 的数），可省的字段是 Option。
//! 读进来以后建按 id 查的表。

use crate::fx::Fx;
pub use crate::id::{Id, IdMap};
use indexmap::IndexMap;
use serde::Deserialize;
use serde_json::Value;

pub type Map<T> = IndexMap<String, T>;

/// 条件（`if`、`need`、`cond`）：一个标签、几个都要、或“不是”。
#[derive(Clone, Debug, Deserialize)]
#[serde(untagged)]
pub enum Need {
    One(Id),
    All(Vec<Need>),
    Not {
        not: Box<Need>,
    },
    /// 别的写法（JS 里当成立）。
    Other(Value),
}

/// 一步效果（道具的 fx、句子的 do、技能的 fx）。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Op {
    pub hit: Option<Id>,
    pub n: Option<Fx>,
    pub pct: Option<Fx>,
    pub tag: Option<Id>,
    #[serde(rename = "if")]
    pub if_: Option<Need>,
    pub then: Vec<Op>,
    #[serde(rename = "else")]
    pub else_: Vec<Op>,
    pub base_x: Option<Fx>,
    pub base: Option<Fx>,
    pub mult: Option<Fx>,
    pub bonus: Option<Id>,
    pub mult_per_burn: Option<Fx>,
    pub fear_per_burn: Option<Fx>,
    pub double_poison: Option<Fx>,
    /// 消耗：对预备的人吃掉一次这个状态（burn、poison），按吃前层数 × n 伤害，再做 then，
    /// 并发一件 consume 事（tag 是这个状态）。不预备就什么都不做。
    pub consume: Option<Id>,
    /// 留痕：在本层留 n 道这种痕（ice），上限看 hold = mark 的标签的 max。
    pub mark: Option<Id>,
    pub emit: Option<Id>,
    pub heal: Option<Id>,
    pub raise: Option<Fx>,
    pub items_again: Option<Fx>,
    // 只在角色技能（act）里用
    pub x: Option<Fx>,
    pub atk: Option<Fx>,
    pub haste: Option<Fx>,
    pub s: Option<Fx>,
    pub self_burn: Option<Fx>,
}

/// 句子：什么时候（at）、对谁（who）、条件（if）、做什么（do）。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Say {
    pub at: Id,
    pub who: Option<Id>,
    #[serde(rename = "do")]
    pub do_: Vec<Op>,
    #[serde(rename = "if")]
    pub if_: Option<Need>,
    #[serde(rename = "self")]
    pub self_: bool,
    pub other: bool,
    pub tag: Option<Id>,
    pub elem: Option<Id>,
    pub nth: Option<Fx>,
    pub fx: Option<Value>,
}

/// 角色技能（冒险者和部下通用）：时机、对谁（相对说法）、做什么。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Act {
    pub id: Option<Id>,
    pub at: Id,
    pub who: Id,
    pub s: Option<Fx>,
    #[serde(rename = "do")]
    pub do_: Vec<Op>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Rune {
    pub id: Id,
    pub stat: Option<Id>,
    pub branch: Id,
    pub max: Fx,
    pub costs: Option<Vec<Fx>>,
    pub base: Option<Fx>,
    pub mult: Option<Fx>,
    pub step: Option<Fx>,
    pub req: Option<IdMap<Fx>>,
    pub open: Option<Id>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Tag {
    pub id: Id,
    pub key: Option<Id>,
    pub hold: Option<Id>,
    pub max: Option<Fx>,
    pub of: Option<Id>,
    pub below: Option<Fx>,
    /// 档位：不超过这个数算这一档（`below` 是上限的几成，这个是绝对数）。
    pub at_most: Option<Fx>,
    /// 这一档就是走人：dead（倒下）、fled（溃逃）。
    pub ends: Option<Id>,
    /// 档位：跨档时发一件 band 事（`tag` 是这个标签，`elem` 是 on 进这档、off 出这档），
    /// 句子写 `"at": "band", "tag": …` 来听。不写的不发（不花时间）。
    pub tell: bool,
    /// 层数：加满时引出的反应键（满毒 → poison_full）。
    pub full: Option<Id>,
    /// 层数：满了还在加时，多出来的怎么办。
    pub over: Option<Over>,
    /// 翻页（离层）时把哪个标签的层数抄过来（上一层受过伤 ← 受伤）。
    pub prev_of: Option<Id>,
    /// 预备（hold = ready）：`of` 的层数到这个数就算预备，按档次（新人、老手、精英）。
    pub prime: Option<Vec<Fx>>,
    /// 预备：按档次能被消耗几次，吃够了层数清零。
    pub eat: Option<Vec<Fx>>,
    /// 痕（hold = mark）：冒险者进层踩到一道，攻击间隔 ÷ slow，持续 secs 秒。
    pub slow: Option<Fx>,
    pub secs: Option<Fx>,
}

/// 层数加过上限时多出来的层数变成惊吓（烈焰惊魂）。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Over {
    /// 记战绩用的名字（rx:名字）。
    pub id: Id,
    /// 要点了哪个天赋才有。
    pub gate: Option<Id>,
    /// 每多一层吓多少（乘这层的强度）。
    pub fear: Fx,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Reaction {
    pub id: Id,
    pub on: Id,
    pub need: Option<Need>,
    pub harm: Option<Fx>,
    pub base: Option<Fx>,
    pub mult: Option<Fx>,
    pub fear: Option<Fx>,
    pub consume: Option<Id>,
    pub burn: Option<Fx>,
    pub all: Option<Fx>,
    pub harm_per: Option<Fx>,
    pub mult_per: Option<Fx>,
    pub harm_burn: Option<Fx>,
    pub burn_all: Option<Fx>,
    pub gate: Option<Id>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Kind {
    pub id: Id,
    pub hp: Fx,
    pub sp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
    pub elem: Option<Id>,
    pub act: Vec<Act>,
    pub innate: Vec<Vec<Act>>,
    pub armor: Option<Fx>,
    pub traits: Vec<Id>,
    pub bounty_x: Option<Fx>,
    pub laden: bool,
    pub ransom_x: Option<Fx>,
    pub taunt: bool,
    pub aim: Option<Id>,
    pub say: Vec<Say>,
    /// 档次：0 新人、1 老手（不写算老手）；精英、领队、勇者小队另算 2。
    pub rank: Option<Fx>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct RaidMember {
    pub kind: Id,
    pub x: Option<Fx>,
    pub leader: bool,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Region {
    pub id: Id,
    pub scale: Fx,
    pub bounty: Fx,
    pub party: Vec<Fx>,
    pub kinds: Vec<Id>,
    pub pack_cd: Fx,
    pub pack_p: Option<Fx>,
    /// 掉落池：[种类, id, 权重]
    pub pool: Vec<(Id, Option<Id>, Fx)>,
    pub raid: Vec<RaidMember>,
    pub raid_boss: Vec<Id>,
    pub unique: Option<Id>,
    pub affix_w: IdMap<Fx>,
    pub flow_cap: Option<Fx>,
    pub raid_stops: Option<Fx>,
    pub no_traits: bool,
    pub unlock: Option<Id>,
    /// 营地（设计者 12-13）：地图上的几处，来的职业和掉落各不同。空的字段用地区自己的。
    pub camps: Vec<Camp>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Camp {
    pub id: Id,
    pub kinds: Vec<Id>,
    pub pool: Vec<(Id, Option<Id>, Fx)>,
    /// 地图上的位置，0–100
    pub pos: Vec<Fx>,
    /// 本区难度开到几级以后能去
    pub open: Option<Fx>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Grow {
    pub on: Id,
    pub v: Fx,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Item {
    pub id: Id,
    pub tag: Option<Id>,
    pub fx: Option<Vec<Op>>,
    pub say: Vec<Say>,
    pub unique: Option<Id>,
    pub innate: Vec<Id>,
    /// 精良及以上自带的句子（每种固定，设计者 12-14）。
    pub rare: Vec<Say>,
    pub cd: Option<Fx>,
    pub grow: Option<Grow>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Affix {
    pub id: Id,
    /// do / if / when / who / pair / special
    pub slot: Id,
    pub op: Option<Op>,
    pub range: Vec<Fx>,
    pub lv: Option<Fx>,
    pub cond: Option<Need>,
    pub only: Option<Id>,
    pub at: Option<Id>,
    pub gate: Option<Id>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Skill {
    pub id: Id,
    pub cd: Fx,
    pub fx: Vec<Op>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct MobSkill {
    pub id: Id,
    pub cd: Option<Fx>,
    pub x: Option<Fx>,
    pub every: Option<Fx>,
    pub poison: Option<Fx>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct FormNeed {
    pub key: Id,
    pub n: Fx,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Form {
    pub id: Id,
    pub need: Option<FormNeed>,
    pub revive: Option<Fx>,
    pub say: Option<Vec<Say>>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Mob {
    pub id: Id,
    /// 收编来的冒险者职业（读同一行角色卡）。
    pub from: Option<Id>,
    pub elem: Id,
    pub hp: Fx,
    pub sp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
    pub armor: Option<Fx>,
    pub traits: Vec<Id>,
    pub skill: MobSkill,
    pub revive: Option<Fx>,
    pub say: Vec<Say>,
    pub forms: Vec<Form>,
    pub innate: Vec<Vec<Say>>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Skill2 {
    pub id: Id,
    pub say: Vec<Say>,
    pub revive_x: Option<Fx>,
    pub aspd_x: Option<Fx>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct RxBonus {
    pub on: Option<Id>,
    pub fear: bool,
    pub mult: Fx,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Awaken {
    pub lv: Fx,
    pub say: Option<Vec<Say>>,
    pub pow_x: Option<Fx>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Boss {
    pub id: Id,
    pub hp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
    pub elem: Id,
    pub skill: MobSkill,
    pub enter_sp: Option<Fx>,
    pub skill2: Skill2,
    pub own: Vec<Id>,
    pub rx_bonus: Vec<RxBonus>,
    pub say: Vec<Say>,
    pub aw: Vec<Awaken>,
    pub armor: Option<Fx>,
    pub traits: Vec<Id>,
    pub from: Option<Id>,
    pub act: Vec<Act>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Word {
    pub id: Id,
    pub need: Vec<Id>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct TalentNode {
    pub id: Id,
    pub branch: Id,
    pub max: Fx,
    pub step: Option<Fx>,
    pub req: Option<IdMap<Fx>>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct OwnNode {
    pub max: Fx,
    pub step: Option<Fx>,
}

/// 功能开关的条件。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct FeatCond {
    pub time: Option<Fx>,
    pub packs: Option<Fx>,
    pub gold: Option<Fx>,
    pub region: Option<Id>,
    pub heat: Option<(Id, Fx)>,
    pub rune: Option<Id>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Start {
    pub region: Id,
    pub items: Vec<(Id, Fx, Vec<Id>)>,
    pub mobs: Vec<Id>,
    pub skills: Vec<Id>,
    pub boss: Option<Id>,
    pub dig_bosses: Vec<Id>,
    pub glyphs: Vec<Id>,
}

/// 整份内容（原样读）。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Content {
    pub version: Fx,
    pub balance: crate::balance::Balance,
    pub runes: Vec<Rune>,
    pub tags: Vec<Tag>,
    pub reactions: Vec<Reaction>,
    pub kinds: Vec<Kind>,
    pub regions: Vec<Region>,
    pub items: Vec<Item>,
    pub affixes: Vec<Affix>,
    pub specials: Vec<Affix>,
    pub mobs: Vec<Mob>,
    pub bosses: Vec<Boss>,
    pub skills: Vec<Skill>,
    pub start: Start,
    pub words: Vec<Word>,
    pub boss_tree: Vec<TalentNode>,
    pub boss_own: IdMap<OwnNode>,
    pub feats: IdMap<FeatCond>,
    /// 道具史诗、传说随机加的句子（开箱时抽，下标记在道具的 `xs`）。
    pub item_extra: Vec<Say>,
    /// 各区都掉的公共池；地区和营地的 `pool` 只写几样特色，权重乘 `spec_w`。
    pub drop_common: Vec<(Id, Option<Id>, Fx)>,
}
