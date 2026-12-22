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

/// 一步效果（道具的固有效果、句子的 do、技能的 fx）。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Op {
    /// 固有槽里的常驻效果（72-innate-slots）：掩护、嘲讽、优先打谁。
    pub cover: Option<Fx>,
    pub taunt: Option<Fx>,
    pub aim: Option<Id>,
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
    pub emit: Option<Id>,
    pub heal: Option<Id>,
    pub raise: Option<Fx>,
    pub items_again: Option<Fx>,
    /// 冻结：目标停几拍（冰棺，12-16 #223）。
    pub stun: Option<Fx>,
    /// 献祭：把本层一个站着的部下剩下的生命 × 这个数，换成对在场冒险者的伤害（平分）。
    pub sac: Option<Fx>,
    /// 立即结算本层已有的残魂。
    pub souls_now: Option<Fx>,
    /// 本层留下几份残魂。
    pub soul: Option<Fx>,
    /// 目标的这个标签接下来 `n` 拍不消退。
    pub hold: Option<Id>,
    /// 把目标这个标签的一部分（`n`，向下取整，至少 1 层）转给同层另一名冒险者；转来的不再转。
    pub pass: Option<Id>,
    /// 目标带走本层还没结算的残魂，到下一层变成自己的惊恐。
    pub carry: Option<Fx>,
    /// 只打伤害（或士气），不附带这一系的标签。
    pub bare: bool,
    /// 骨盾：目标（部下）挡下相当于生命上限几成的伤害，不叠加。成数写在 `pct`。
    pub ward: Option<Fx>,
    /// 遗留：把刚倒下的单位身上还没分走的这个标签给目标，`n` 是分走几成（没写是全部），几个目标平分。
    pub will: Option<Id>,
    /// 重演登场句：`front` 前位部下，`it` 这件事里的单位（每只每阵一次）。只执行句子，不发登场事件。
    pub recite: Option<Id>,
    /// 本层第一件道具对目标触发一次。
    pub item_first: Option<Fx>,
    /// 引毒：目标身上这个标签每层多打 `pct` 倍攻击的同系伤害（不附带标签），然后拿走 `n` 层。
    pub eat: Option<Id>,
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
    /// 这件事发生在哪一类单位身上才算：`mob` 部下、`adv` 冒险者、`boss` 层主。
    pub on: Option<Id>,
    /// 本层这一阵只触发一次（空层后重置）：写一个名字当记号。
    pub once_floor: Option<Id>,
    /// 对每名冒险者在本层只触发一次（进层时重置）：写一个名字当记号。
    pub once_unit: Option<Id>,
    /// 层主的句子：点亮了这个节点才算 / 没点亮才算。
    pub lit: Option<Id>,
    pub unlit: Option<Id>,
    /// 专精节点的句子：排在层主自己的句子前面办（焚风要赶在烈焰点着油之前）。
    pub first: bool,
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
    /// 第二、三圈（15-growth.md）：开到这一档（困难 1、噩梦 2）才长出来
    pub open_tier: Option<Fx>,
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
    /// 档位：跨档时发一件 band 事。
    pub tell: bool,
    /// 易伤（目标区）：带着它的单位受到这种伤害多几成（`all` 是全部伤害）；层数标签按层数乘。
    pub vuln: Option<IdMap<Fx>>,
    /// 每拍掉几层（不写不掉：沾油、冰痕要被消耗）。
    pub decay: Option<Fx>,
    /// 每几拍掉一次（不写是每拍）。
    pub decay_every: Option<Fx>,
    /// 相性的好处（12-16 甲）：带着这种相性的单位身上每有一层，拿多少。
    /// atk 攻击 +几成、heal 每拍回复生命上限的几成、guard 受到的物理伤害 -几成、haste 攻击间隔 -几成、coat 受到攻击时给攻击者叠几层。
    pub aff: Option<IdMap<Fx>>,
}

/// 反应：两个标签在同一个载体上相遇就发生，对谁都一样（12-14 定稿，plan/pool_reactions.csv）。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Reaction {
    pub id: Id,
    pub a: Id,
    pub b: Id,
    /// 门槛：a、b 要到几层（不写是有就算）。
    pub at_a: Option<Fx>,
    pub at_b: Option<Fx>,
    /// 消耗哪个标签（清零）。
    pub eat: Option<Id>,
    /// 加几层。
    pub add: Option<IdMap<Fx>>,
    /// 减几层。
    pub sub: Option<IdMap<Fx>>,
    /// 层数乘几。
    pub mul: Option<IdMap<Fx>>,
    /// 留下几层（消耗以后）。
    pub leave: Option<IdMap<Fx>>,
    /// 按哪个标签的层数（消耗前）造成伤害，每层 × k × 那个标签施加时的强度。
    pub dmg: Option<Id>,
    pub k: Option<Fx>,
    pub elem: Option<Id>,
    /// 本层护甲失效。
    pub sunder: bool,
    /// 停几拍：不能行动也不能开门。
    pub stun: Option<Fx>,
    /// 立刻再结算一拍这个标签的持续伤害。
    pub tick: Option<Id>,
    /// 财宝留在本层，下一个进层的人捡走。
    pub drop: bool,
    /// 两个标签都在时一直生效：door_half（开门减半）、seal（中毒不消退）、
    /// fear_burn（每拍按燃烧层数多扣士气）、fear_lost（每拍按已损失的生命比例多扣士气）。
    pub keep: Option<Id>,
    pub color: Option<String>,
}

/// 性格：只管移动（什么时候走、等不等队友）和报酬系数。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Persona {
    pub id: Id,
    pub pay: Fx,
    /// 拿够几份财宝就走。
    pub leave_at: Option<Fx>,
    /// 不逃跑。
    pub no_flee: bool,
    /// 逃跑线乘几。
    pub flee_x: Option<Fx>,
    /// 队友落后时在门口等几秒。
    pub wait: Option<Fx>,
}

/// 层主的领域：一条改这一层规则的话（plan/lord_domains.csv）。层主倒下失效。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Domain {
    /// 类：immune 豁免、keep 留存、make 产出、turn 转化、pass 传递（界面分类用）。
    pub cls: Option<Id>,
    /// 本层有单位倒下留下残魂，下一拍变成在场冒险者的惊恐。
    pub souls: Option<Fx>,
    /// 本层我方单位获得这个标签的相性（12-16 甲：炎魔“本层部下获得火相性”）。
    pub immune: Option<Id>,
    /// 部下倒下后以几成生命再站起来一次。
    pub second: Option<Fx>,
    /// 本层这个标签不消退。
    pub hold: Option<Id>,
    /// 本层每种反应第一次发生时不消耗标签。
    pub free_first: bool,
    /// 惊恐到几层的冒险者改成攻击同层的冒险者。
    pub charm: Option<Fx>,
    /// 离层的人把身上的标签传给下一层在场的人。
    pub relay: bool,
    /// 我方受到的反应伤害乘几。
    pub rx_guard: Option<Fx>,
    /// 冒险者在本层受到的回复变成等量伤害。
    pub heal_hurts: bool,
    /// 本层每发生一次反应，所有在场单位叠几层燃烧。
    pub rx_burn: Option<Fx>,
    /// 本层受伤的冒险者每拍叠几层中毒。
    pub hurt_poison: Option<Fx>,
    /// 冰霜巨人：这种反应打在冒险者身上时，同层其他冒险者也受到几成（12-16 #223）。
    pub splash: Option<IdMap<Fx>>,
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

/// 每种道具（和部下）的默认值小池子：做什么、时机各一份，加稀有默认值；目标按稀有度从 `aims` 出（plan/item_pools.csv）。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Pool {
    #[serde(rename = "do")]
    pub do_: Vec<Id>,
    pub when: Vec<Id>,
    /// 做什么、时机的稀有默认值。
    pub rare: Vec<Id>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Item {
    pub id: Id,
    pub tag: Option<Id>,
    /// 固有效果：按节拍对本层所有单位出手一次。
    pub fx: Option<Vec<Op>>,
    /// 固有效果：听事件的句子。
    pub say: Vec<Say>,
    pub unique: Option<Id>,
    pub cd: Option<Fx>,
    pub pool: Pool,
    /// 封存：本层每名冒险者第一次获得这个标签时先封着，到下一层才算获得。全塔只有最上面那件生效。
    pub seal: Option<Id>,
    /// 掉落时最低的稀有度。
    pub rar_min: Option<Fx>,
    /// 从哪个地区起才进公共掉落池。
    pub drop_from: Option<Id>,
}

/// 符文：一个标签。状态（state）或事件（event）两族，能当时机，也能当效果。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Affix {
    pub id: Id,
    /// state / event
    pub fam: Id,
    /// 做什么位：伤害或层数的底数。
    pub n: Option<Fx>,
    /// 做什么位：顺带的伤害类型（燃烧 → 火）。
    pub elem: Option<Id>,
    /// 当时机用时属于哪一类、当效果用时属于哪一类（符文名 = 时机类·效果类）。
    pub wc: Id,
    pub ec: Id,
    pub lv: Option<Fx>,
    pub gate: Option<Id>,
}

/// 词条句的目标（docs/design/73-target-slot.md）：按稀有度分档，越高越特殊。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Aim {
    pub id: Id,
    /// 第几档才出（1 = 普通……7 = 远古），只在这一档出。
    pub tier: Fx,
    /// 怎么选（`line.rs` 的 `aim_units`）。
    pub op: Id,
    pub tag: Option<Id>,
    pub n: Option<Fx>,
    /// 每个单位受到的效果乘这个系数。
    pub w: Option<Fx>,
}

/// 稀有默认值：只能随机到，没有对应的符文（06b）。字段按位置读。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct RareDef {
    pub id: Id,
    pub pos: Id,
    /// 时机类、效果类（和符文的分类同一套）。
    pub wc: Option<Id>,
    pub ec: Option<Id>,
    // 做什么
    pub elem: Option<Id>,
    pub tag: Option<Id>,
    pub n: Option<Fx>,
    pub sunder: bool,
    pub base_x: Option<Fx>,
    /// 下一次反应不消耗它。
    pub keep: bool,
    /// 层数翻倍的标签。
    pub mul: Option<Id>,
    pub stun: Option<Fx>,
    // 时机
    pub nth: Option<Fx>,
    pub at: Option<Id>,
    pub lord: bool,
    pub w: Option<Fx>,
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
    pub say: Vec<Say>,
    pub forms: Vec<Form>,
    pub pool: Pool,
    /// 掉落时最低的稀有度。
    pub rar_min: Option<Fx>,
    /// 从哪个地区起才进公共掉落池。
    pub drop_from: Option<Id>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Skill2 {
    pub id: Id,
    pub say: Vec<Say>,
    pub aspd_x: Option<Fx>,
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
    pub skill2: Skill2,
    pub own: Vec<Id>,
    pub domain: Domain,
    pub say: Vec<Say>,
    pub aw: Vec<Awaken>,
    pub armor: Option<Fx>,
    pub traits: Vec<Id>,
    pub from: Option<Id>,
    pub act: Vec<Act>,
    /// 专精节点（#235）：每个一级，点亮后它的句子生效。
    pub spec: Vec<SpecNode>,
}

/// 层主的一个专精节点：花几点、从哪些入口能学、点亮后多哪些句子。
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct SpecNode {
    pub id: Id,
    pub cost: Option<Fx>,
    pub any: Option<Vec<Id>>,
    pub say: Vec<Say>,
    /// 改规则的开关：点亮后层主的技能、领域按这个名字换一种做法（`Game::lord_opt`）。
    pub opt: Option<Id>,
    /// 开关带的数。
    pub n: Option<Fx>,
    /// 点亮时要选一个的（留手选标签）。没选用第一个。
    pub picks: Option<Vec<Id>>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct TalentNode {
    pub id: Id,
    pub branch: Id,
    pub max: Fx,
    pub step: Option<Fx>,
    pub req: Option<IdMap<Fx>>,
    /// 一级花几点（不写是 1）。
    pub cost: Option<Fx>,
    /// 这几个里点亮过任意一个就能学（不写就不看）。
    pub any: Option<Vec<Id>>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct OwnNode {
    pub max: Fx,
    pub step: Option<Fx>,
    pub cost: Option<Fx>,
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
    pub personas: Vec<Persona>,
    pub kinds: Vec<Kind>,
    pub regions: Vec<Region>,
    pub items: Vec<Item>,
    pub affixes: Vec<Affix>,
    pub rare_defs: Vec<RareDef>,
    pub aims: Vec<Aim>,
    pub mobs: Vec<Mob>,
    pub bosses: Vec<Boss>,
    pub skills: Vec<Skill>,
    pub start: Start,
    pub boss_tree: Vec<TalentNode>,
    pub boss_own: IdMap<OwnNode>,
    pub feats: IdMap<FeatCond>,
    /// 各区都掉的公共池；地区和营地的 `pool` 只写几样特色，权重乘 `spec_w`。
    pub drop_common: Vec<(Id, Option<Id>, Fx)>,
}
