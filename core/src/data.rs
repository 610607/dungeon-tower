//! 内容数据：`content/tower.json` 的结构。数一律是 Fx（照 JS 的数），可省的字段是 Option。
//! 读进来以后建按 id 查的表。

use crate::fx::Fx;
use indexmap::IndexMap;
use serde::Deserialize;
use serde_json::Value;

pub type Map<T> = IndexMap<String, T>;

/// 条件（`if`、`need`、`cond`）：一个标签、几个都要、或“不是”。
#[derive(Clone, Debug, Deserialize)]
#[serde(untagged)]
pub enum Need {
    One(String),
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
    pub hit: Option<String>,
    pub n: Option<Fx>,
    pub pct: Option<Fx>,
    pub tag: Option<String>,
    #[serde(rename = "if")]
    pub if_: Option<Need>,
    pub then: Vec<Op>,
    #[serde(rename = "else")]
    pub else_: Vec<Op>,
    pub base_x: Option<Fx>,
    pub base: Option<Fx>,
    pub mult: Option<Fx>,
    pub bonus: Option<String>,
    pub mult_per_burn: Option<Fx>,
    pub fear_per_burn: Option<Fx>,
    pub double_poison: Option<Fx>,
    pub emit: Option<String>,
    pub heal: Option<String>,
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
    pub at: String,
    pub who: Option<String>,
    #[serde(rename = "do")]
    pub do_: Vec<Op>,
    #[serde(rename = "if")]
    pub if_: Option<Need>,
    #[serde(rename = "self")]
    pub self_: bool,
    pub other: bool,
    pub tag: Option<String>,
    pub elem: Option<String>,
    pub nth: Option<Fx>,
    pub fx: Option<Value>,
}

/// 角色技能（冒险者和部下通用）：时机、对谁（相对说法）、做什么。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Act {
    pub id: Option<String>,
    pub at: String,
    pub who: String,
    pub s: Option<Fx>,
    #[serde(rename = "do")]
    pub do_: Vec<Op>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Rune {
    pub id: String,
    pub stat: Option<String>,
    pub branch: String,
    pub max: Fx,
    pub costs: Option<Vec<Fx>>,
    pub base: Option<Fx>,
    pub mult: Option<Fx>,
    pub step: Option<Fx>,
    pub req: Option<Map<Fx>>,
    pub open: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Tag {
    pub id: String,
    pub key: Option<String>,
    pub hold: Option<String>,
    pub max: Option<Fx>,
    pub of: Option<String>,
    pub below: Option<Fx>,
    /// 档位：不超过这个数算这一档（`below` 是上限的几成，这个是绝对数）。
    pub at_most: Option<Fx>,
    /// 这一档就是走人：dead（倒下）、fled（溃逃）。
    pub ends: Option<String>,
    /// 档位：跨档时发一件 band 事（`tag` 是这个标签，`elem` 是 on 进这档、off 出这档），
    /// 句子写 `"at": "band", "tag": …` 来听。不写的不发（不花时间）。
    pub tell: bool,
    /// 层数：加满时引出的反应键（满毒 → poison_full）。
    pub full: Option<String>,
    /// 层数：满了还在加时，多出来的怎么办。
    pub over: Option<Over>,
    /// 翻页（离层）时把哪个标签的层数抄过来（上一层受过伤 ← 受伤）。
    pub prev_of: Option<String>,
}

/// 层数加过上限时多出来的层数变成惊吓（烈焰惊魂）。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Over {
    /// 记战绩用的名字（rx:名字）。
    pub id: String,
    /// 要点了哪个天赋才有。
    pub gate: Option<String>,
    /// 每多一层吓多少（乘这层的强度）。
    pub fear: Fx,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Reaction {
    pub id: String,
    pub on: String,
    pub need: Option<Need>,
    pub harm: Option<Fx>,
    pub base: Option<Fx>,
    pub mult: Option<Fx>,
    pub fear: Option<Fx>,
    pub consume: Option<String>,
    pub burn: Option<Fx>,
    pub all: Option<Fx>,
    pub harm_per: Option<Fx>,
    pub mult_per: Option<Fx>,
    pub harm_burn: Option<Fx>,
    pub burn_all: Option<Fx>,
    pub gate: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Kind {
    pub id: String,
    pub hp: Fx,
    pub sp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
    pub elem: Option<String>,
    pub act: Vec<Act>,
    pub innate: Vec<Vec<Act>>,
    pub armor: Option<Fx>,
    pub traits: Vec<String>,
    pub bounty_x: Option<Fx>,
    pub laden: bool,
    pub ransom_x: Option<Fx>,
    pub taunt: bool,
    pub aim: Option<String>,
    pub say: Vec<Say>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct RaidMember {
    pub kind: String,
    pub x: Option<Fx>,
    pub leader: bool,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Region {
    pub id: String,
    pub scale: Fx,
    pub bounty: Fx,
    pub party: Vec<Fx>,
    pub kinds: Vec<String>,
    pub pack_cd: Fx,
    pub pack_p: Option<Fx>,
    /// 掉落池：[种类, id, 权重]
    pub pool: Vec<(String, Option<String>, Fx)>,
    pub raid: Vec<RaidMember>,
    pub raid_boss: Vec<String>,
    pub unique: Option<String>,
    pub affix_w: Map<Fx>,
    pub flow_cap: Option<Fx>,
    pub raid_stops: Option<Fx>,
    pub no_traits: bool,
    pub unlock: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Grow {
    pub on: String,
    pub v: Fx,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Item {
    pub id: String,
    pub tag: Option<String>,
    pub fx: Option<Vec<Op>>,
    pub say: Vec<Say>,
    pub unique: Option<String>,
    pub innate: Vec<String>,
    pub cd: Option<Fx>,
    pub grow: Option<Grow>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Affix {
    pub id: String,
    /// do / if / when / who / pair / special
    pub slot: String,
    pub op: Option<Op>,
    pub range: Vec<Fx>,
    pub lv: Option<Fx>,
    pub cond: Option<Need>,
    pub only: Option<String>,
    pub at: Option<String>,
    pub gate: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Skill {
    pub id: String,
    pub cd: Fx,
    pub fx: Vec<Op>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct MobSkill {
    pub id: String,
    pub cd: Option<Fx>,
    pub x: Option<Fx>,
    pub every: Option<Fx>,
    pub poison: Option<Fx>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct FormNeed {
    pub key: String,
    pub n: Fx,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Form {
    pub id: String,
    pub need: Option<FormNeed>,
    pub revive: Option<Fx>,
    pub say: Option<Vec<Say>>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Mob {
    pub id: String,
    /// 收编来的冒险者职业（读同一行角色卡）。
    pub from: Option<String>,
    pub elem: String,
    pub hp: Fx,
    pub sp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
    pub armor: Option<Fx>,
    pub traits: Vec<String>,
    pub skill: MobSkill,
    pub revive: Option<Fx>,
    pub say: Vec<Say>,
    pub forms: Vec<Form>,
    pub innate: Vec<Vec<Say>>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Skill2 {
    pub id: String,
    pub say: Vec<Say>,
    pub revive_x: Option<Fx>,
    pub aspd_x: Option<Fx>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct RxBonus {
    pub on: Option<String>,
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
    pub id: String,
    pub hp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
    pub elem: String,
    pub skill: MobSkill,
    pub enter_sp: Option<Fx>,
    pub skill2: Skill2,
    pub own: Vec<String>,
    pub rx_bonus: Vec<RxBonus>,
    pub say: Vec<Say>,
    pub aw: Vec<Awaken>,
    pub armor: Option<Fx>,
    pub traits: Vec<String>,
    pub from: Option<String>,
    pub act: Vec<Act>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Word {
    pub id: String,
    pub need: Vec<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct TalentNode {
    pub id: String,
    pub branch: String,
    pub max: Fx,
    pub step: Option<Fx>,
    pub req: Option<Map<Fx>>,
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
    pub region: Option<String>,
    pub heat: Option<(String, Fx)>,
    pub rune: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Start {
    pub region: String,
    pub items: Vec<(String, Fx, Vec<String>)>,
    pub mobs: Vec<String>,
    pub skills: Vec<String>,
    pub boss: Option<String>,
    pub dig_bosses: Vec<String>,
    pub glyphs: Vec<String>,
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
    pub boss_own: Map<OwnNode>,
    pub feats: Map<FeatCond>,
}
