//! 一局 tower：内容、局面、随机、给界面的效果队列。函数照 engine.js 的 createGame 里一个个写回。

use crate::balance::Balance;
use crate::data::{self, Content, Map};
use crate::jsmath::pow;
use crate::state::{self, Affix, Boss, Floor, Item, Mob, State, Uid};
use crate::util::{max, or, round};
use engine::kernel::rng::Rng;
use serde_json::{json, Value};

/// 读进来的内容加上按 id 查的表。
pub struct Db {
    pub c: Content,
    pub items: Map<usize>,
    pub kinds: Map<usize>,
    pub regions: Map<usize>,
    pub skills: Map<usize>,
    pub runes: Map<usize>,
    pub reactions: Map<usize>,
    pub tags: Map<usize>,
    pub bosses: Map<usize>,
    /// 小怪：tower.json 的 mobs，加上能收编的冒险者职业（读同一行角色卡）。
    pub mobs: Vec<data::Mob>,
    pub mob_ix: Map<usize>,
    /// 词条：affixes 加 specials（slot = special）。
    pub affixes: Vec<data::Affix>,
    pub affix_ix: Map<usize>,
    /// 反应按 on 分好（表里的先后）。
    pub rx_by_on: Map<Vec<usize>>,
    /// 天赋加成名 → 节点（表里的先后）。
    pub stat_nodes: Map<Vec<usize>>,
    pub ref_hp: f64,
    pub ref_sp: f64,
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
    pub id: String,
    /// 跨档时发不发事件（内容表 `tell`）。
    pub tell: bool,
}

fn index<T>(v: &[T], id: impl Fn(&T) -> &str) -> Map<usize> {
    let mut m = Map::default();
    for (i, x) in v.iter().enumerate() {
        m.insert(id(x).to_string(), i);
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
            (Some(below), _) => At::Part(Ratio((below * 10000.0).round() as i64)),
            (None, Some(n)) => At::Abs(n.round() as i64),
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
            id: t.id.clone(),
            tell: t.tell,
        });
    }
    out
}

impl Db {
    pub fn new(c: Content) -> Db {
        let b = &c.balance;
        let side_x = or(b.side_x, 1.0);
        let mut mobs = c.mobs.clone();
        let mut mob_ix = index(&mobs, |m| &m.id);
        // 能收编的职业当部下读同一行（商人、贵族这类只换赎金的不收编）
        for k in &c.kinds {
            if k.ransom_x.is_some_and(|x| x != 0.0) || mob_ix.contains_key(&k.id) {
                continue;
            }
            mob_ix.insert(k.id.clone(), mobs.len());
            mobs.push(data::Mob {
                id: k.id.clone(),
                from: Some(k.id.clone()),
                elem: k.elem.clone().unwrap_or_else(|| "blade".into()),
                hp: k.hp * side_x,
                sp: k.sp * side_x,
                atk: k.atk * side_x,
                aspd: k.aspd,
                armor: Some(k.armor.unwrap_or(0.0)),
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
                revive: Some(1.0),
                ..Default::default()
            });
        }
        let mut affixes = c.affixes.clone();
        for s in &c.specials {
            let mut a = s.clone();
            a.slot = "special".into();
            affixes.push(a);
        }
        let affix_ix = index(&affixes, |a| &a.id);
        let mut rx_by_on: Map<Vec<usize>> = Map::default();
        for (i, r) in c.reactions.iter().enumerate() {
            rx_by_on.entry(r.on.clone()).or_default().push(i);
        }
        let mut stat_nodes: Map<Vec<usize>> = Map::default();
        for (i, r) in c.runes.iter().enumerate() {
            let stat = r.stat.clone().unwrap_or_else(|| r.id.clone());
            stat_nodes.entry(stat).or_default().push(i);
        }
        let n = c.kinds.len() as f64;
        let ref_hp = c.kinds.iter().fold(0.0, |a, k| a + k.hp) / n;
        let ref_sp = c.kinds.iter().fold(0.0, |a, k| a + k.sp) / n;
        let bands = band_defs(&c);
        let key = |t: &data::Tag| state::tag::of(t.key.as_deref().unwrap_or(&t.id));
        let pages = c
            .tags
            .iter()
            .filter_map(|t| {
                let from = c.tags.iter().find(|f| Some(&f.id) == t.prev_of.as_ref())?;
                Some((key(from)?, key(t)?))
            })
            .collect();
        let end = |e: &str| {
            c.tags
                .iter()
                .position(|t| t.ends.as_deref() == Some(e) && t.hold.as_deref() == Some("band"))
                .map(state::tag::band)
        };
        let (dead, fled) = (end("dead"), end("fled"));
        Db {
            items: index(&c.items, |x| &x.id),
            kinds: index(&c.kinds, |x| &x.id),
            regions: index(&c.regions, |x| &x.id),
            skills: index(&c.skills, |x| &x.id),
            runes: index(&c.runes, |x| &x.id),
            reactions: index(&c.reactions, |x| &x.id),
            tags: index(&c.tags, |x| &x.id),
            bosses: index(&c.bosses, |x| &x.id),
            mobs,
            mob_ix,
            affixes,
            affix_ix,
            rx_by_on,
            stat_nodes,
            ref_hp,
            ref_sp,
            bands,
            pages,
            dead,
            fled,
            c,
        }
    }

    pub fn item(&self, id: &str) -> &data::Item {
        &self.c.items[self.items[id]]
    }
    pub fn kind(&self, id: &str) -> &data::Kind {
        &self.c.kinds[self.kinds[id]]
    }
    pub fn region(&self, id: &str) -> &data::Region {
        &self.c.regions[self.regions[id]]
    }
    pub fn boss(&self, id: &str) -> &data::Boss {
        &self.c.bosses[self.bosses[id]]
    }
    pub fn mob(&self, id: &str) -> &data::Mob {
        &self.mobs[self.mob_ix[id]]
    }
    pub fn affix(&self, id: &str) -> &data::Affix {
        &self.affixes[self.affix_ix[id]]
    }
    pub fn rune(&self, id: &str) -> Option<&data::Rune> {
        self.runes.get(id).map(|&i| &self.c.runes[i])
    }
}

/// 一局。
pub struct Game {
    pub db: std::rc::Rc<Db>,
    pub s: State,
    pub rng: Rng,
    pub(crate) fx: Vec<Value>,
    /// 连锁（emit 进、dispatch 出），引擎的 `bus::Cascade`；办完一串就空，不进存档。
    pub(crate) cas: engine::rules::bus::Cascade<crate::fight::Ev>,
    /// 这件事里写过的带档位的量（冒险者编号、第几个档位），查档点交出跨档。不进存档。
    pub(crate) bands: engine::rules::band::Bands<(Uid, u16)>,
}

/// 和 JS 的 `rng()` 一样：取高 53 位当 [0,1) 的小数。
#[inline]
pub fn unit(r: &mut Rng) -> f64 {
    (r.next_u64() >> 11) as f64 / 9007199254740992.0
}

impl Game {
    pub fn new(content: Content, seed: u32) -> Game {
        let mut g = Game {
            db: std::rc::Rc::new(Db::new(content)),
            s: State::default(),
            rng: Rng::new(1),
            fx: Vec::new(),
            cas: engine::rules::bus::Cascade::new(0),
            bands: Default::default(),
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
    pub fn rand(&mut self) -> f64 {
        unit(&mut self.rng)
    }
    #[inline]
    pub fn below(&mut self, n: usize) -> usize {
        self.rng.below(n as u32) as usize
    }

    // ---------- 效果队列（给界面） ----------
    pub fn push_fx(&mut self, mut ev: Value) {
        if let Value::Object(m) = &mut ev {
            let mut o = serde_json::Map::new();
            o.insert("at".into(), json!(self.s.time));
            o.extend(std::mem::take(m));
            ev = Value::Object(o);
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
    pub fn st(&mut self, k: &str, n: f64) {
        let o = self.s.stat.get_or_insert_with(Map::default);
        *o.entry(k.to_string()).or_insert(0.0) += n;
    }

    // ---------- 城主天赋 ----------
    pub fn node_lv(&self, id: &str) -> f64 {
        self.s.runes.get(id).copied().unwrap_or(0.0)
    }
    pub fn rune_lv(&self, stat: &str) -> f64 {
        match self.db.stat_nodes.get(stat) {
            Some(ns) => ns
                .iter()
                .fold(0.0, |a, &i| a + self.node_lv(&self.db.c.runes[i].id)),
            None => self.node_lv(stat),
        }
    }
    pub fn stat_sum(&self, stat: &str) -> f64 {
        self.db.stat_nodes.get(stat).map_or(0.0, |ns| {
            ns.iter().fold(0.0, |a, &i| {
                let r = &self.db.c.runes[i];
                a + self.node_lv(&r.id) * r.step.unwrap_or(0.0)
            })
        })
    }
    pub fn rune_k(&self, stat: &str) -> f64 {
        1.0 + self.stat_sum(stat)
    }
    pub fn unlocked(&self, stat: &str) -> bool {
        self.rune_lv(stat) > 0.0
    }
    pub fn hp_mult(&self) -> f64 {
        self.rune_k("legion_hp")
    }
    pub fn atk_mult(&self) -> f64 {
        self.rune_k("legion_atk")
    }
    pub fn pw(&self) -> f64 {
        crate::util::r2(self.rune_k("legion_trap"))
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
    pub fn mob_rar(m: &Mob) -> f64 {
        m.rar
    }

    // ---------- 数值 ----------
    pub fn ilvl_mul(&self, ilvl: f64) -> f64 {
        pow(or(self.b().ilvl_mult, 1.0), or(Some(ilvl), 1.0) - 1.0)
    }
    /// 部下的满值（属性算本体的：部队里多出来的人读本体）。
    pub fn mob_max(&self, m: &Mob) -> MobMax {
        let fa = m.floor_aspd_x;
        let o = self.own_mob(m);
        let d = self.db.mob(&o.id);
        let b = self.b();
        let k =
            pow(b.mob_lv_step, o.lv - 1.0) * rar_mult(b, Self::mob_rar(o)) * self.ilvl_mul(o.ilvl);
        let lich = or(fa, 1.0);
        MobMax {
            hp: round(d.hp * k * self.hp_mult()),
            atk: (round(d.atk * k * self.atk_mult())).max(1.0),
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
    pub fn bt_lv(b: Option<&Boss>, id: &str) -> f64 {
        b.and_then(|b| b.tal.as_ref())
            .and_then(|t| t.get(id).copied())
            .unwrap_or(0.0)
    }
    /// 首领天赋节点（共用两支 + 自己的专属一支）。
    pub fn bt_step(&self, b: Option<&Boss>, id: &str) -> f64 {
        if let Some(n) = self.db.c.boss_tree.iter().find(|n| n.id == id) {
            return n.step.unwrap_or(0.0);
        }
        if let Some(b) = b {
            if self.db.boss(&b.id).own.iter().any(|x| x == id) {
                return self
                    .db
                    .c
                    .boss_own
                    .get(id)
                    .and_then(|n| n.step)
                    .unwrap_or(0.0);
            }
        }
        0.0
    }
    pub fn bt_k(&self, b: Option<&Boss>, id: &str) -> f64 {
        let n = Self::bt_lv(b, id);
        if n != 0.0 {
            n * self.bt_step(b, id)
        } else {
            0.0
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
            (b.aw.unwrap_or(0.0) as usize).min(reached)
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
        let k = pow(bl.boss_lv_step, b.lv - 1.0);
        let awx = or(self.aw_of(b).and_then(|a| a.pow_x), 1.0);
        let cd0 = d.skill.cd.unwrap_or(f64::NAN);
        BossMax {
            hp: round(d.hp * k * self.hp_mult() * (1.0 + self.bt_k(Some(b), "hp"))),
            atk: round(d.atk * k * self.atk_mult()),
            aspd: d.aspd,
            pow: (1.0 + bl.boss_skill_step * (b.lv - 1.0))
                * (1.0 + self.bt_k(Some(b), "pow"))
                * awx,
            cd: cd0 * pow(0.95, b.lv - 1.0) * max(0.3, 1.0 - self.bt_k(Some(b), "cd")),
        }
    }

    // ---------- 开局 ----------
    pub fn new_item(&mut self, id: &str, rar: f64, affixes: Vec<Affix>) -> Item {
        let innate = self.db.item(id).innate.iter().map(|x| Affix {
            id: x.clone(),
            v: 0.0,
            innate: Some(true),
            ..Default::default()
        });
        let mut af = affixes;
        af.extend(innate);
        let uid = self.next_uid();
        Item {
            uid,
            id: id.into(),
            rar,
            affixes: af,
            ..Default::default()
        }
    }
    pub fn new_mob(&mut self, id: &str, rar: f64, affixes: Vec<Affix>) -> Mob {
        let uid = self.next_uid();
        Mob {
            uid,
            id: id.into(),
            lv: 1.0,
            rar,
            star: rar + 1.0,
            ilvl: 1.0,
            affixes,
            ..Default::default()
        }
    }
    pub fn new_boss(&mut self, id: &str) -> Boss {
        let uid = self.next_uid();
        Boss {
            uid,
            id: id.into(),
            lv: 1.0,
            cd: 2.0,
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
        if !self.db.bosses.contains_key(id)
            || self.s.floors.get(fi).is_none_or(|f| f.boss.is_some())
        {
            return;
        }
        let mut b = self.new_boss(id);
        b.hp = self.boss_max(&b).hp;
        let uid = b.uid;
        self.s.bosses.push(b);
        self.s.floors[fi].boss = Some(uid);
    }
    pub fn new_floor(depth: f64, ni: usize, nm: usize) -> Floor {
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
        let (ni, nm) = (b.first_item_slots as usize, b.first_mob_slots as usize);
        self.s = State {
            version: c.version,
            seed,
            uid_seq: 1,
            vid_seq: 1,
            pid_seq: 1,
            magic: b.start_magic,
            region: start.region.clone(),
            open: vec![start.region.clone()],
            visited: vec![start.region.clone()],
            floors: vec![Self::new_floor(1.0, ni, nm)],
            skills: start.skills.clone(),
            slots: vec![start.skills.first().cloned()],
            skill_cd: vec![3.0],
            auto_open_on: true,
            auto_scrap_on: true,
            spawn_t: 0.6,
            ..Default::default()
        };
        for (id, rar, af) in &start.items {
            let af = af
                .iter()
                .map(|x| Affix {
                    id: x.clone(),
                    ..Default::default()
                })
                .collect();
            let it = self.new_item(id, *rar, af);
            self.s.items.push(it);
        }
        self.s.glyphs = Vec::new();
        let sk = self.b().start_sockets;
        if !self.s.items.is_empty() && sk != 0.0 {
            self.s.items[0].sockets = Some(sk);
        }
        for gid in &start.glyphs {
            let g = self.new_glyph(gid, 1.0);
            self.s.glyphs.push(g);
        }
        self.s.floors[0].items = self.s.items.iter().take(ni).map(|x| Some(x.uid)).collect();
        let start_ilvl = or(self.b().start_mob_ilvl, 1.0);
        for id in &start.mobs {
            let mut m = self.new_mob(id, 0.0, Vec::new());
            m.ilvl = start_ilvl;
            m.hp = self.mob_max(&m).hp;
            self.s.mobs.push(m);
        }
        self.s.floors[0].mobs = self.s.mobs.iter().take(nm).map(|x| Some(x.uid)).collect();
        self.give_lord(0, start.boss.as_deref());
        for r in &self.db.c.regions {
            self.s.pack_cd.insert(r.id.clone(), r.pack_cd);
        }
        self.fx.clear();
    }

    // ---------- 符文（新的一块） ----------
    pub fn tier_k(&self, t: f64) -> f64 {
        1.0 + (or(Some(t), 1.0) - 1.0) * or(self.b().tier_step, 0.25)
    }
    pub fn roll_v(&mut self, affix: &str, rar: f64, tier: f64) -> f64 {
        let a = self.db.affix(affix);
        let (lo, hi) = (a.range[0], a.range[1]);
        let slot = a.slot.clone();
        let t = (self.rand() * 0.7 + rar * 0.1).min(1.0);
        let v = lo + (hi - lo) * t;
        let k = self.tier_k(tier);
        match slot.as_str() {
            "do" => round(v * k).max(1.0),
            "if" | "pair" => crate::util::r2(1.0 + (v - 1.0) * k),
            "when" => crate::util::r2((v / k.sqrt()).max(2.0)),
            _ => crate::util::r2(v * k.sqrt()),
        }
    }
    pub fn new_glyph(&mut self, affix: &str, tier: f64) -> state::Glyph {
        let uid = self.next_uid();
        let v = self.roll_v(affix, 0.0, tier);
        state::Glyph {
            uid,
            id: affix.into(),
            v,
            t: tier,
            ..Default::default()
        }
    }

    /// 存档：`{ S }`，和 JS 的 exportSave 同形（lastSeen 由外面给）。
    pub fn export_save(&self) -> String {
        serde_json::to_string(&json!({ "S": self.s })).unwrap()
    }
}

/// 稀有度倍数（普通、精良、稀有、传说）。
pub fn rar_mult(b: &Balance, rar: f64) -> f64 {
    b.item_rarity_mult
        .as_ref()
        .and_then(|v| v.get(rar as usize).copied())
        .unwrap_or(f64::NAN)
}

#[derive(Clone, Copy, Debug)]
pub struct MobMax {
    pub hp: f64,
    pub atk: f64,
    pub aspd: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct BossMax {
    pub hp: f64,
    pub atk: f64,
    pub aspd: f64,
    pub pow: f64,
    pub cd: f64,
}
