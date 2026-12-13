//! 局面：和 JS 的 `S` 同形（字段名、可省的字段），两边存档能互读。
//! JS 里用到才建的字段（`S.x ??= …`）在这里是 Option，没建时不写进存档。

use crate::data::Map;
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub type Uid = u32;

/// 装备上的一个词条：天生的、或插进孔里的符文（gid 是拔出来时还原的符文编号）。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Affix {
    pub id: String,
    pub v: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub t: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub innate: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gid: Option<Uid>,
    /// 配合符文点名的种类（mob / item）和 id。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub k: Option<String>,
    #[serde(rename = "ref", skip_serializing_if = "Option::is_none")]
    pub ref_: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock: Option<bool>,
}

/// 符文栏里的一块符文。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Glyph {
    pub uid: Uid,
    pub id: String,
    pub v: f64,
    pub t: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub k: Option<String>,
    #[serde(rename = "ref", skip_serializing_if = "Option::is_none")]
    pub ref_: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock: Option<bool>,
}

/// 战绩（每样东西的计数，键如 strike、f:down、rx:fumble）。
pub type Rec = Map<f64>;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Item {
    pub uid: Uid,
    pub id: String,
    pub rar: f64,
    pub enh: f64,
    pub affixes: Vec<Affix>,
    pub trig: f64,
    pub earned: f64,
    pub bonus: f64,
    pub lock: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ilvl: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sockets: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub word: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cd_t: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub every_t: Option<f64>,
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
    pub uid: Uid,
    pub id: String,
    pub lv: f64,
    pub xp: f64,
    pub rar: f64,
    pub star: f64,
    pub ilvl: f64,
    pub affixes: Vec<Affix>,
    pub hp: f64,
    pub revive: f64,
    pub atk_t: f64,
    pub hits: f64,
    pub earned: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body: Option<Uid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sockets: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub word: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revive_max: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub floor_aspd_x: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub act_t: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_t: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_x: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nm: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub visitor_id: Option<Uid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock: Option<bool>,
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
    pub id: String,
    pub lv: f64,
    pub souls: f64,
    pub hp: f64,
    pub revive: f64,
    pub atk_t: f64,
    pub cd: f64,
    pub earned: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub xp: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tal: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub aw: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rec: Option<Rec>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exposed: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revive_max: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub act_t: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_t: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_x: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nm: Option<f64>,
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
    pub depth: f64,
    pub items: Vec<Option<Uid>>,
    pub mobs: Vec<Option<Uid>>,
    pub boss: Option<Uid>,
    pub item_buys: f64,
    pub mob_buys: f64,
    pub remains: f64,
}

/// 冒险者身上的状态。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Status {
    pub hurt: bool,
    pub laden: bool,
    pub oil: bool,
    pub dark: bool,
    pub burn: f64,
    pub poison: f64,
    pub hurt_prev: bool,
    /// 表里没写的标签（JS 里 `v.st[key] = true` 什么键都能挂）。
    #[serde(flatten)]
    pub more: Map<Value>,
}

impl Status {
    /// 读一个键：层数或有无，都换成数（有 = 1）。
    pub fn num(&self, key: &str) -> f64 {
        match key {
            "burn" => self.burn,
            "poison" => self.poison,
            "hurt" => self.hurt as u8 as f64,
            "laden" => self.laden as u8 as f64,
            "oil" => self.oil as u8 as f64,
            "dark" => self.dark as u8 as f64,
            "hurtPrev" => self.hurt_prev as u8 as f64,
            _ => match self.more.get(key) {
                Some(Value::Bool(b)) => *b as u8 as f64,
                Some(Value::Number(n)) => n.as_f64().unwrap_or(0.0),
                _ => 0.0,
            },
        }
    }
    pub fn set_num(&mut self, key: &str, n: f64) {
        match key {
            "burn" => self.burn = n,
            "poison" => self.poison = n,
            _ => {
                self.more.insert(key.into(), serde_json::json!(n));
            }
        }
    }
    pub fn set_flag(&mut self, key: &str) {
        match key {
            "hurt" => self.hurt = true,
            "laden" => self.laden = true,
            "oil" => self.oil = true,
            "dark" => self.dark = true,
            "hurtPrev" => self.hurt_prev = true,
            _ => {
                self.more.insert(key.into(), Value::Bool(true));
            }
        }
    }
}

/// 钱袋：道具装进去的魔力，可以被下一件刃机关打落。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Purse {
    pub uid: Uid,
    pub fi: usize,
    pub si: Option<usize>,
    pub value: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Visitor {
    pub id: Uid,
    pub kind: String,
    pub party: Uid,
    pub is_raid: bool,
    pub region: String,
    pub elite: bool,
    pub rar: f64,
    pub leader: bool,
    pub nm: Option<f64>,
    pub treasure: bool,
    pub hp_max: f64,
    pub hp: f64,
    pub sp_max: f64,
    pub sp: f64,
    pub atk: f64,
    pub aspd: f64,
    pub armor: f64,
    pub armor_pct: f64,
    pub traits: Vec<String>,
    pub act_t: Map<f64>,
    pub bounty: f64,
    pub st: Status,
    pub base: f64,
    pub mult: f64,
    pub trig: f64,
    pub rx: Map<f64>,
    pub rx_n: f64,
    pub rx_tot: f64,
    pub credit: Vec<String>,
    pub res_n: f64,
    pub mult_got: Map<f64>,
    pub fi: usize,
    pub progress: f64,
    pub entered: bool,
    pub state: String,
    pub fight_t: f64,
    pub atk_t: f64,
    pub tick_t: f64,
    pub done: bool,
    pub end: Option<String>,
    pub gained: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dp: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub purse: Option<Purse>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub seen: Option<Vec<Uid>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub held: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub t0: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kill_by: Option<Uid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_t: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub haste_x: Option<f64>,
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
    pub id: Uid,
    pub region: String,
    pub is_raid: bool,
    pub treasure: bool,
    pub defenders: Vec<Uid>,
    pub vids: Vec<Uid>,
    pub done: bool,
    pub spawn_at: f64,
}

/// 背包里的宝箱。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Pack {
    pub region: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub raid: Option<bool>,
    pub tier: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hunt: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Recent {
    pub t: f64,
    pub m: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct RecentParty {
    pub t: f64,
    pub ok: bool,
    pub packs: f64,
    pub clear_s: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Raid {
    pub party: Uid,
    pub region: String,
}

/// 牢房里的俘虏。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Captive {
    pub id: Uid,
    pub visitor_id: Uid,
    pub kind: String,
    pub rar: f64,
    pub nm: Option<f64>,
    pub ilvl: f64,
    pub bounty: f64,
    pub region: String,
    pub leader: bool,
    pub lv: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct AutoReg {
    pub t: f64,
    pub retry: Map<f64>,
}

/// 整个局面。
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct State {
    pub version: f64,
    pub seed: u32,
    pub time: f64,
    pub uid_seq: Uid,
    pub vid_seq: Uid,
    pub pid_seq: Uid,
    pub magic: f64,
    pub total_magic: f64,
    pub dust: f64,
    pub region: String,
    pub open: Vec<String>,
    pub visited: Vec<String>,
    pub cleared: Vec<String>,
    pub floors: Vec<Floor>,
    pub items: Vec<Item>,
    pub mobs: Vec<Mob>,
    pub bosses: Vec<Boss>,
    pub skills: Vec<String>,
    pub slots: Vec<Option<String>>,
    pub skill_cd: Vec<f64>,
    pub runes: Map<f64>,
    pub auto_open_on: bool,
    pub auto_scrap_on: bool,
    pub no_pack_stops: f64,
    pub recent_parties: Vec<RecentParty>,
    pub auto_feed: Vec<Value>,
    pub packs_per_min_avg: f64,
    pub visitors: Vec<Visitor>,
    pub parties: Vec<Party>,
    pub spawn_t: f64,
    pub pack_cd: Map<f64>,
    pub raid_cd: Map<f64>,
    pub packs: Vec<Pack>,
    pub raid: Option<Raid>,
    pub goals: Map<Map<f64>>,
    pub revive_lv: f64,
    pub digs: f64,
    pub recent: Vec<Recent>,
    pub mps_avg: f64,
    pub last_seen: f64,
    pub kills: f64,
    pub flees: f64,
    pub escapes: f64,
    pub parties_stopped: f64,
    pub parties_lost: f64,
    pub packs_got: f64,
    pub log: Vec<Value>,
    pub glyphs: Vec<Glyph>,
    // ---- 用到才建 ----
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stat: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ev_n: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chain_cut: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heat: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heat_max: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heat_run: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_heat: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ladder: Option<Map<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub boss_pt_bonus: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub souls: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pack_t: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pack_up: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub streak: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wood_run: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub no_gold: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stops_in: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub feats: Option<Map<f64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub feat_t: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_t: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_off: Option<Map<bool>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_reg: Option<AutoReg>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub jail: Option<Vec<Captive>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mrec: Option<Map<Rec>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mform: Option<Map<Option<String>>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bodies: Option<Vec<Mob>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offline: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_scrap_rar: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub packs_lost: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hunt_targets: Option<Map<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hunt_misses: Option<Map<Map<f64>>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finds: Option<Map<Map<f64>>>,
    /// 教学提示看过哪几条（界面的记号，跟存档走）。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub coach: Option<Map<Value>>,
}
