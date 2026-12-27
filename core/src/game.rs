//! 一局 tower：内容、局面、随机、给界面的效果队列。函数照 engine.js 的 createGame 里一个个写回。

use crate::balance::Balance;
use crate::data::{self, Content, Map};
use crate::fx::{fx, Fx};
use crate::id::{Id, IdMap, IdMapExt, Key};
use crate::state::{self, Boss, Floor, Item, Line, Mob, State, Uid};
use crate::util::pow;
use crate::util::{max, nn, or, round};
use engine::kernel::rng::Rng;
use serde_json::{json, Value};

/// 读进来的内容加上按 id 查的表。
pub struct Db {
    pub c: Content,
    pub items: IdMap<usize>,
    pub kinds: IdMap<usize>,
    pub regions: IdMap<usize>,
    pub skills: IdMap<usize>,
    pub runes: IdMap<usize>,
    pub reactions: IdMap<usize>,
    pub tags: IdMap<usize>,
    pub bosses: IdMap<usize>,
    /// 小怪：tower.json 的 mobs，加上能收编的冒险者职业（读同一行角色卡）。
    pub mobs: Vec<data::Mob>,
    pub mob_ix: IdMap<usize>,
    /// 符文（标签）按 id 查。
    pub affix_ix: IdMap<usize>,
    /// 稀有默认值按 id 查。
    pub rare_ix: IdMap<usize>,
    /// 反应按参与的标签分好（下标是标签编号，表里的先后）。
    /// 反应表，引擎标签池的写法（`rules::pool`）；第 i 行是内容表的第 `rx_rows[i]` 条反应。
    pub pool: engine::rules::pool::Table,
    pub rx_rows: Vec<usize>,
    /// 七种状态：（标签编号，内容表里的下标）。
    pub state_tags: Vec<(u32, usize)>,
    /// 有没有句子听“自然消退”（没有就不发这件事，省得每拍白跑）。
    pub heard_fade: bool,
    pub personas: IdMap<usize>,
    /// 没写性格的按普通。
    pub plain: data::Persona,
    /// 天赋加成名 → 节点（表里的先后）。
    pub stat_nodes: IdMap<Vec<usize>>,
    /// 同上，直接放（节点 id, 每级加多少），算加成时不用再翻符文表。
    pub stat_steps: IdMap<Vec<(Id, Fx)>>,
    pub ref_hp: Fx,
    pub ref_sp: Fx,
    /// 档位（内容表里 `hold: band` 的标签）：哪个量、几条线、每档挂哪个标签。
    pub bands: Vec<BandDef>,
    /// 翻页时抄层数：（从哪个标签，抄给哪个）。
    pub pages: Vec<(u32, u32)>,
    /// 倒下、溃逃这两档的标签（`ends`）。
    pub dead: Option<u32>,
    pub fled: Option<u32>,
}

/// 一个量上的档位（引擎 `rules::band`）：写这个量时判档、换标签，查档点报跨档。
#[derive(Clone, Debug)]
pub struct BandDef {
    pub pool: crate::fight::Pool,
    pub scale: engine::rules::band::Scale,
    /// 第几档挂哪个标签（袋子里的编号），`None` 是这一档不挂。
    pub tags: Vec<Option<u32>>,
    /// 内容表里的标签 id（报跨档时用）。
    pub id: Id,
    /// 跨档时发不发事件（内容表 `tell`）。
    pub tell: bool,
}

fn index<T>(v: &[T], id: impl Fn(&T) -> Id) -> IdMap<usize> {
    let mut m = IdMap::default();
    for (i, x) in v.iter().enumerate() {
        m.insert(id(x), i);
    }
    m
}

/// 内容表里 `hold: band` 的标签读成档位：`below` 是上限的几成，不超过它算这一档（挂标签），
/// 以上不挂。没写 `below` 的不算档位（原来读的时候和 NaN 比，总是不成立）。
fn band_defs(c: &Content) -> Vec<BandDef> {
    use engine::rules::band::{At, Line, Scale};
    use engine::rules::ratio::Ratio;
    let mut out = Vec::new();
    for (ti, t) in c.tags.iter().enumerate() {
        if t.hold.as_deref() != Some("band") {
            continue;
        }
        let at = match (t.below.filter(|x| x.is_finite()), t.at_most) {
            // 定点数和引擎的万分比是同一个单位
            (Some(below), _) => At::Part(Ratio(below.0)),
            (None, Some(n)) => At::Abs((n.round()).to_i64()),
            _ => continue,
        };
        let pool = match t.of.as_deref() {
            Some("hp") => crate::fight::Pool::Hp,
            Some("sp") => crate::fight::Pool::Sp,
            _ => continue,
        };
        out.push(BandDef {
            pool,
            scale: Scale {
                lines: vec![Line {
                    at,
                    incl: false,
                    back: None,
                }],
            },
            tags: vec![Some(crate::state::tag::band(ti)), None],
            id: t.id,
            tell: t.tell,
        });
    }
    out
}

impl Db {
    pub fn new(c: Content) -> Db {
        let b = &c.balance;
        let side_x = or(b.side_x, Fx::ONE);
        let mut mobs = c.mobs.clone();
        let mut mob_ix = index(&mobs, |m| m.id);
        // 能收编的职业当部下读同一行（商人、贵族这类只换赎金的不收编）
        for k in &c.kinds {
            if k.ransom_x.is_some_and(|x| x != Fx::ZERO) || mob_ix.contains_key(&k.id) {
                continue;
            }
            mob_ix.insert(k.id, mobs.len());
            mobs.push(data::Mob {
                id: k.id.clone(),
                from: Some(k.id.clone()),
                elem: k.elem.unwrap_or_else(|| id!("blade")),
                hp: k.hp * side_x,
                sp: k.sp * side_x,
                atk: k.atk * side_x,
                aspd: k.aspd,
                armor: Some(k.armor.unwrap_or(Fx::ZERO)),
                traits: k
                    .traits
                    .iter()
                    .filter(|t| t.starts_with("res_"))
                    .cloned()
                    .collect(),
                skill: data::MobSkill {
                    id: k.id.clone(),
                    ..Default::default()
                },
                ..Default::default()
            });
        }
        let affix_ix = index(&c.affixes, |a| a.id);
        let rare_ix = index(&c.rare_defs, |a| a.id);
        let (pool, rx_rows) = crate::pool::table(&c.reactions);
        let state_tags = c
            .tags
            .iter()
            .enumerate()
            .filter_map(|(i, t)| {
                let k = t.key.as_deref().unwrap_or(&t.id);
                state::tag::of(k).map(|n| (n, i))
            })
            .collect();
        let mut stat_nodes: IdMap<Vec<usize>> = IdMap::default();
        for (i, r) in c.runes.iter().enumerate() {
            let stat = r.stat.unwrap_or(r.id);
            stat_nodes.entry(stat).or_default().push(i);
        }
        let stat_steps = stat_nodes
            .iter()
            .map(|(&k, ns)| {
                let v = ns
                    .iter()
                    .map(|&i| (c.runes[i].id, c.runes[i].step.unwrap_or(Fx::ZERO)))
                    .collect();
                (k, v)
            })
            .collect();
        let n = Fx::from(c.kinds.len());
        let ref_hp = c.kinds.iter().fold(Fx::ZERO, |a, k| a + k.hp) / n;
        let ref_sp = c.kinds.iter().fold(Fx::ZERO, |a, k| a + k.sp) / n;
        let bands = band_defs(&c);
        let pages = Vec::new();
        let end = |e: &str| {
            c.tags
                .iter()
                .position(|t| t.ends.as_deref() == Some(e) && t.hold.as_deref() == Some("band"))
                .map(state::tag::band)
        };
        let (dead, fled) = (end("dead"), end("fled"));
        Db {
            items: index(&c.items, |x| x.id),
            kinds: index(&c.kinds, |x| x.id),
            regions: index(&c.regions, |x| x.id),
            skills: index(&c.skills, |x| x.id),
            runes: index(&c.runes, |x| x.id),
            reactions: index(&c.reactions, |x| x.id),
            tags: index(&c.tags, |x| x.id),
            bosses: index(&c.bosses, |x| x.id),
            mobs,
            mob_ix,
            affix_ix,
            rare_ix,
            pool,
            rx_rows,
            state_tags,
            heard_fade: c.bosses.iter().any(|b| {
                b.say
                    .iter()
                    .chain(b.spec.iter().flat_map(|n| n.say.iter()))
                    .any(|s| s.at == "fade")
            }),
            personas: index(&c.personas, |x| x.id),
            plain: data::Persona {
                id: id!("plain"),
                pay: Fx::ONE,
                ..Default::default()
            },
            stat_nodes,
            stat_steps,
            ref_hp,
            ref_sp,
            bands,
            pages,
            dead,
            fled,
            c,
        }
    }

    pub fn item(&self, id: impl Key) -> &data::Item {
        &self.c.items[*self.items.at(id).expect("没有这个道具")]
    }
    pub fn kind(&self, id: impl Key) -> &data::Kind {
        &self.c.kinds[*self.kinds.at(id).expect("没有这个职业")]
    }
    pub fn region(&self, id: impl Key) -> &data::Region {
        &self.c.regions[*self.regions.at(id).expect("没有这个地区")]
    }
    pub fn boss(&self, id: impl Key) -> &data::Boss {
        &self.c.bosses[*self.bosses.at(id).expect("没有这个首领")]
    }
    pub fn mob(&self, id: impl Key) -> &data::Mob {
        &self.mobs[*self.mob_ix.at(id).expect("没有这个小怪")]
    }
    pub fn affix(&self, id: impl Key) -> &data::Affix {
        &self.c.affixes[*self.affix_ix.at(id).expect("没有这个符文")]
    }
    pub fn rare(&self, id: impl Key) -> Option<&data::RareDef> {
        self.rare_ix.at(id).map(|&i| &self.c.rare_defs[i])
    }
    pub fn rune(&self, id: impl Key) -> Option<&data::Rune> {
        self.runes.at(id).map(|&i| &self.c.runes[i])
    }
}

/// 一局。
pub struct Game {
    pub db: std::rc::Rc<Db>,
    pub s: State,
    pub rng: Rng,
    pub(crate) fx: Vec<Value>,
    /// 连锁（emit 进、dispatch 出），引擎的 `bus::Cascade`；办完一串就空，不进存档。
    pub(crate) cas: engine::rules::chain::Cascade<crate::fight::Ev>,
    /// 这一串连锁里已经发动过的词条句（谁、编号、第几句）；一串办完清空。
    pub(crate) line_used: engine::rules::uses::Uses<(u8, Uid, u8)>,
    /// 这件事里写过的带档位的量（冒险者编号、第几个档位），查档点交出跨档。不进存档。
    pub(crate) bands: engine::rules::band::Bands<(Uid, u16)>,
    /// 反应引出反应的深度（引擎标签池的嵌套计数，到连锁上限不再引出）。不进存档。
    pub(crate) nest: engine::rules::pool::Nest<(crate::fight::Unit, usize)>,
    /// 事实记录（`trace.rs`）：开着时每件事记一条，给回放和演出读。不进存档，不影响规则。
    pub(crate) trace: crate::trace::Trace,
    /// 正在做离线推进（`away.rs`）：不去新地区、不开箱，装不下的宝箱记成待领。
    pub(crate) away: bool,
    pub(crate) editing_sockets: bool,
    /// 刚倒下的部下身上的标签和强度（遗留一类的句子从这里分）。办完倒下这件事就清掉。
    pub(crate) fallen: Option<(Uid, crate::state::Status, Option<data::Map<Fx>>)>,
    /// 一共发生过几次反应（返场看重放期间有没有反应）。
    pub(crate) rx_count: u64,
    /// 这一次施法以后冷却少几秒（返场）。
    pub(crate) cd_cut: Fx,
}

/// [0,1) 里均匀的一个数，精确到万分之一（取高位乘一万）。
#[inline]
pub fn unit(r: &mut Rng) -> Fx {
    Fx(((r.next_u64() >> 32) * crate::fx::SCALE as u64 >> 32) as i64)
}

impl Game {
    pub fn new(content: Content, seed: u32) -> Game {
        let mut g = Game {
            db: std::rc::Rc::new(Db::new(content)),
            s: State::default(),
            rng: Rng::new(1),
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
        g.start_new(seed);
        g
    }

    pub fn from_json(json: &str, seed: u32) -> serde_json::Result<Game> {
        Ok(Game::new(serde_json::from_str(json)?, seed))
    }

    #[inline]
    pub fn b(&self) -> &Balance {
        &self.db.c.balance
    }

    // ---------- 随机 ----------
    #[inline]
    pub fn rand(&mut self) -> Fx {
        unit(&mut self.rng)
    }
    #[inline]
    pub fn below(&mut self, n: usize) -> usize {
        self.rng.below(n as u32) as usize
    }

    // ---------- 效果队列（给界面） ----------
    pub fn push_fx(&mut self, mut ev: Value) {
        // 离线推进没人看效果消息，也不开事实记录：不建、不攒
        if self.away && !self.trace.on() {
            return;
        }
        if let Value::Object(m) = &mut ev {
            if m.contains_key("at") {
                let mut o = serde_json::Map::new();
                o.insert("at".into(), json!(self.s.time));
                o.extend(std::mem::take(m));
                ev = Value::Object(o);
            } else {
                // 时间放最前面（和原来新建一个再并进去一样）
                m.shift_insert(0, "at".into(), json!(self.s.time));
            }
        }
        // 反应另有一条更全的事实（pool.rs），这里不重复抄
        if self.trace.on() && ev["type"] != "react" {
            self.trace.put(self.s.time, ev.clone());
        }
        self.fx.push(ev);
        if self.fx.len() > 400 {
            self.fx.remove(0);
        }
    }
    pub fn drain_fx(&mut self) -> Vec<Value> {
        std::mem::take(&mut self.fx)
    }

    /// JS 的 `ST`：统计计数。
    pub fn st(&mut self, k: &str, n: Fx) {
        let o = self.s.stat.get_or_insert_with(Map::default);
        crate::util::bump(o, k, n);
    }

    // ---------- 城主天赋 ----------
    pub fn node_lv(&self, id: impl Key) -> Fx {
        self.s.runes.at(id).copied().unwrap_or(Fx::ZERO)
    }
    pub fn rune_lv(&self, stat: impl Key) -> Fx {
        let Some(stat) = stat.key() else {
            return Fx::ZERO;
        };
        match self.db.stat_nodes.get(&stat) {
            Some(ns) => ns
                .iter()
                .fold(Fx::ZERO, |a, &i| a + self.node_lv(self.db.c.runes[i].id)),
            None => self.node_lv(stat),
        }
    }
    pub fn stat_sum(&self, stat: impl Key) -> Fx {
        self.db.stat_steps.at(stat).map_or(Fx::ZERO, |ns| {
            ns.iter()
                .fold(Fx::ZERO, |a, &(id, step)| a + self.node_lv(id) * step)
        })
    }
    pub fn rune_k(&self, stat: impl Key) -> Fx {
        Fx::ONE + self.stat_sum(stat)
    }
    pub fn unlocked(&self, stat: impl Key) -> bool {
        self.rune_lv(stat) > Fx::ZERO
    }
    pub fn hp_mult(&self) -> Fx {
        self.rune_k(id!("legion_hp"))
    }
    pub fn atk_mult(&self) -> Fx {
        self.rune_k(id!("legion_atk"))
    }
    pub fn pw(&self) -> Fx {
        crate::util::r2(self.rune_k(id!("legion_trap")))
    }

    // ---------- 查找 ----------
    pub fn find_item(&self, uid: Uid) -> Option<usize> {
        self.s.items.iter().position(|x| x.uid == uid)
    }
    pub fn find_boss(&self, uid: Uid) -> Option<usize> {
        self.s.bosses.iter().position(|x| x.uid == uid)
    }
    pub fn item_ref(&self, uid: Uid) -> Option<&Item> {
        self.s.items.iter().find(|x| x.uid == uid)
    }
    pub fn item_mut(&mut self, uid: Uid) -> Option<&mut Item> {
        self.s.items.iter_mut().find(|x| x.uid == uid)
    }
    /// JS 的 findMob：部下，或部队里多出来的人。
    pub fn mob_ref(&self, uid: Uid) -> Option<&Mob> {
        self.s.mobs.iter().find(|x| x.uid == uid).or_else(|| {
            self.s
                .bodies
                .as_ref()
                .and_then(|b| b.iter().find(|x| x.uid == uid))
        })
    }
    pub fn mob_mut(&mut self, uid: Uid) -> Option<&mut Mob> {
        if let Some(i) = self.s.mobs.iter().position(|x| x.uid == uid) {
            return Some(&mut self.s.mobs[i]);
        }
        self.s
            .bodies
            .as_mut()
            .and_then(|b| b.iter_mut().find(|x| x.uid == uid))
    }
    pub fn boss_ref(&self, uid: Uid) -> Option<&Boss> {
        self.s.bosses.iter().find(|x| x.uid == uid)
    }
    pub fn boss_mut(&mut self, uid: Uid) -> Option<&mut Boss> {
        self.s.bosses.iter_mut().find(|x| x.uid == uid)
    }
    /// 本体的 uid（部队里多出来的人读本体）。
    pub fn own_uid(&self, uid: Uid) -> Uid {
        match self.mob_ref(uid) {
            Some(m) => self.own_mob(m).uid,
            None => uid,
        }
    }
    /// 三合一、合成最高合到的稀有度（再往上只能掉）。
    pub fn rar_merge_max(&self) -> Fx {
        nn(self.b().rar_merge_max, fx(3.0))
    }
    /// 唯一道具的稀有度。
    pub fn rar_unique(&self) -> Fx {
        nn(self.b().rar_unique, fx(3.0))
    }
    pub fn mob_rar(m: &Mob) -> Fx {
        m.rar
    }

    // ---------- 数值 ----------
    pub fn ilvl_mul(&self, ilvl: Fx) -> Fx {
        pow(
            or(self.b().ilvl_mult, Fx::ONE),
            or(Some(ilvl), Fx::ONE) - Fx::ONE,
        )
    }
    /// 部下的满值（属性算本体的：部队里多出来的人读本体）。
    /// 部下的装备区（稀有度 × 装备等级）和养成区（1 + 等级加成 + 天赋，同区相加，01b）。
    pub fn mob_parts(&self, o: &Mob) -> (Fx, Fx) {
        let b = self.b();
        let gear = crate::visitors::unit_scale(Self::mob_rar(o)) * self.ilvl_mul(o.ilvl);
        let lv = (o.lv - Fx::ONE) * (b.mob_lv_step - Fx::ONE);
        (gear, Fx::ONE + lv)
    }
    pub fn mob_max(&self, m: &Mob) -> MobMax {
        let fa = m.floor_aspd_x;
        let o = self.own_mob(m);
        let d = self.db.mob(o.id);
        let (gear, grow) = self.mob_parts(o);
        let lich = or(fa, Fx::ONE);
        MobMax {
            hp: round(d.hp * gear * (grow + self.hp_mult() - Fx::ONE)),
            atk: (round(d.atk * gear * (grow + self.atk_mult() - Fx::ONE))).max(Fx::ONE),
            aspd: crate::util::r2(d.aspd * lich),
        }
    }
    /// 部队里多出来的人读本体。
    pub fn own_mob<'a>(&'a self, m: &'a Mob) -> &'a Mob {
        match m.body {
            Some(b) => self.s.mobs.iter().find(|x| x.uid == b).unwrap_or(m),
            None => m,
        }
    }
    pub fn bt_lv(b: Option<&Boss>, id: impl Key) -> Fx {
        b.and_then(|b| b.tal.as_ref())
            .and_then(|t| t.at(id).copied())
            .unwrap_or(Fx::ZERO)
    }
    /// 首领天赋节点（共用两支 + 自己的专属一支）。
    pub fn bt_step(&self, b: Option<&Boss>, id: &str) -> Fx {
        if let Some(n) = self.db.c.boss_tree.iter().find(|n| n.id == id) {
            return n.step.unwrap_or(Fx::ZERO);
        }
        if let Some(b) = b {
            if self.db.boss(&b.id).own.iter().any(|x| x == id) {
                return self
                    .db
                    .c
                    .boss_own
                    .at(id)
                    .and_then(|n| n.step)
                    .unwrap_or(Fx::ZERO);
            }
        }
        Fx::ZERO
    }
    pub fn bt_k(&self, b: Option<&Boss>, id: &str) -> Fx {
        let n = Self::bt_lv(b, id);
        if n != Fx::ZERO {
            n * self.bt_step(b, id)
        } else {
            Fx::ZERO
        }
    }
    pub fn aw_tier(&self, b: &Boss) -> usize {
        let reached = self
            .db
            .boss(&b.id)
            .aw
            .iter()
            .filter(|a| b.lv >= a.lv)
            .count();
        if self.b().aw_souls.is_some() {
            b.aw.unwrap_or(Fx::ZERO).to_usize().min(reached)
        } else {
            reached
        }
    }
    pub fn aw_of<'a>(&'a self, b: &Boss) -> Option<&'a data::Awaken> {
        let t = self.aw_tier(b);
        if t == 0 {
            None
        } else {
            self.db.boss(&b.id).aw.get(t - 1)
        }
    }
    pub fn boss_max(&self, b: &Boss) -> BossMax {
        let d = self.db.boss(&b.id);
        let bl = self.b();
        let lv = (b.lv - Fx::ONE) * (bl.boss_lv_step - Fx::ONE);
        let awx = or(self.aw_of(b).and_then(|a| a.pow_x), Fx::ONE);
        let cd0 = d.skill.cd.unwrap_or(Fx::NAN);
        BossMax {
            hp: round(d.hp * (lv + self.hp_mult() + self.bt_k(Some(b), "hp"))),
            atk: round(d.atk * (lv + self.atk_mult())),
            aspd: d.aspd,
            pow: (Fx::ONE + bl.boss_skill_step * (b.lv - Fx::ONE))
                * (Fx::ONE + self.bt_k(Some(b), "pow"))
                * awx,
            cd: cd0
                * pow(fx(0.95), b.lv - Fx::ONE)
                * max(fx(0.3), Fx::ONE - self.bt_k(Some(b), "cd")),
        }
    }

    // ---------- 开局 ----------
    pub fn new_item(&mut self, id: &str, rar: Fx, lines: Vec<Line>) -> Item {
        let uid = self.next_uid();
        Item {
            uid,
            id: id.into(),
            rar,
            lines,
            ..Default::default()
        }
    }
    pub fn new_mob(&mut self, id: &str, rar: Fx, lines: Vec<Line>) -> Mob {
        let uid = self.next_uid();
        Mob {
            persona: crate::visitors::persona(self.s.seed, uid),
            uid,
            id: id.into(),
            lv: Fx::ONE,
            rar,
            star: rar + Fx::ONE,
            ilvl: Fx::ONE,
            lines,
            ..Default::default()
        }
    }
    pub fn new_boss(&mut self, id: &str) -> Boss {
        let uid = self.next_uid();
        Boss {
            uid,
            id: id.into(),
            lv: Fx::ONE,
            cd: fx(2.0),
            ..Default::default()
        }
    }
    fn next_uid(&mut self) -> Uid {
        let u = self.s.uid_seq;
        self.s.uid_seq += 1;
        u
    }
    /// 层主：开局和每挖开一层送一个 1 级首领放上去。
    pub fn give_lord(&mut self, fi: usize, id: Option<&str>) {
        let Some(id) = id else { return };
        if !self.db.bosses.has(id) || self.s.floors.get(fi).is_none_or(|f| f.boss.is_some()) {
            return;
        }
        let mut b = self.new_boss(id);
        b.hp = self.boss_max(&b).hp;
        let uid = b.uid;
        self.s.bosses.push(b);
        self.s.floors[fi].boss = Some(uid);
    }
    pub fn new_floor(depth: Fx, ni: usize, nm: usize) -> Floor {
        Floor {
            depth,
            items: vec![None; ni],
            mobs: vec![None; nm],
            ..Default::default()
        }
    }

    pub fn start_new(&mut self, seed: u32) {
        self.rng = Rng::new(seed as u64);
        let c = &self.db.c;
        let b = &c.balance;
        let start = c.start.clone();
        let (ni, nm) = (
            (b.first_item_slots).to_usize(),
            (b.first_mob_slots).to_usize(),
        );
        self.s = State {
            version: c.version,
            seed,
            uid_seq: 1,
            vid_seq: 1,
            pid_seq: 1,
            magic: crate::gold::Gold::of(b.start_magic),
            region: start.region.clone(),
            open: vec![start.region.clone()],
            visited: vec![start.region.clone()],
            floors: vec![Self::new_floor(Fx::ONE, ni, nm)],
            skills: start.skills.clone(),
            slots: vec![start.skills.first().cloned()],
            skill_cd: vec![fx(3.0)],
            auto_open_on: true,
            auto_scrap_on: true,
            spawn_t: fx(0.6),
            ..Default::default()
        };
        for (id, rar, _) in &start.items {
            let lines = self.roll_lines(*id, *rar, false);
            let it = self.new_item(id, *rar, lines);
            self.s.items.push(it);
        }
        self.s.glyphs = Vec::new();
        for gid in &start.glyphs {
            let g = self.new_glyph(gid, Fx::ONE);
            self.s.glyphs.push(g);
        }
        self.s.floors[0].items = self.s.items.iter().take(ni).map(|x| Some(x.uid)).collect();
        let start_ilvl = or(self.b().start_mob_ilvl, Fx::ONE);
        for id in &start.mobs {
            let lines = self.roll_lines(*id, Fx::ZERO, true);
            let mut m = self.new_mob(id, Fx::ZERO, lines);
            m.ilvl = start_ilvl;
            m.hp = self.mob_max(&m).hp;
            self.s.mobs.push(m);
        }
        self.s.floors[0].mobs = self.s.mobs.iter().take(nm).map(|x| Some(x.uid)).collect();
        self.give_lord(0, start.boss.as_deref());
        for r in &self.db.c.regions {
            self.s.pack_cd.insert(r.id, r.pack_cd);
        }
        // 第一份预设开局就是当前布置
        self.preset_save(0);
        self.fx.clear();
    }

    // ---------- 符文（新的一块） ----------
    /// 新的一块符文：阶就是它的数。时机和效果同一个标签，目标按编号出；掉落的再各自随机（`roll_glyph`）。
    pub fn new_glyph(&mut self, affix: &str, tier: Fx) -> state::Glyph {
        let uid = self.next_uid();
        let mut g = state::Glyph {
            uid,
            id: affix.into(),
            v: or(Some(tier), Fx::ONE),
            t: or(Some(tier), Fx::ONE),
            ..Default::default()
        };
        self.settle_glyph(&mut g);
        g
    }

    /// 存档：`{ S }`，和 JS 的 exportSave 同形（lastSeen 由外面给）。
    /// 存档：引擎的存档信封（格式标签、版本、校验，#180）。
    pub fn export_save(&self) -> String {
        let mut s = self.s.clone();
        s.rng = serde_json::to_string(&self.rng).ok();
        engine::kernel::save::encode(&s)
    }
}

/// 稀有度倍数（普通、精良、稀有、史诗、传说、神话）。
pub fn rar_mult(b: &Balance, rar: Fx) -> Fx {
    b.item_rarity_mult
        .as_ref()
        .and_then(|v| v.get((rar).to_usize()).copied())
        .unwrap_or(Fx::NAN)
}

#[derive(Clone, Copy, Debug)]
pub struct MobMax {
    pub hp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
}

#[derive(Clone, Copy, Debug)]
pub struct BossMax {
    pub hp: Fx,
    pub atk: Fx,
    pub aspd: Fx,
    pub pow: Fx,
    pub cd: Fx,
}
