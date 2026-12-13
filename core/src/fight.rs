//! 层里的战斗：打出、反应、事件、句子、道具、角色技能、结算。照 engine.js 的“打出、反应”到“战斗”几段写回。
//!
//! JS 里拿对象当引用；这里冒险者用 `S.visitors` 的下标（一步之内不删人，下标不变），
//! 部下、道具、首领用 uid。

use crate::data::{self, Need, Op, Say};
use crate::game::Game;
use crate::jsmath::pow;
use crate::state::{tag, Purse, Status, TagRule, Uid};
use crate::util::{max, min, nn, or, r2, round};
use engine::rules::band;
use serde_json::{json, Value};
use std::rc::Rc;

/// 出手的来源（`ctx.src`）。
#[derive(Clone, Debug)]
pub struct Src {
    pub kind: &'static str,
    pub uid: Uid,
    pub si: Option<usize>,
}

/// 效果打到谁：冒险者，或说话的人自己（“对自己”的句子，只用来招魂、引出事件）。
/// 冒险者的两条可写的量。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pool {
    Hp,
    Sp,
}
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Tg {
    V(usize),
    Own(Who),
}

/// 我方或对方的一个人、一件东西。
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Who {
    V(usize),
    Mob(Uid),
    Item(Uid),
    Boss(Uid),
}

/// 出手的场合（JS 的 ctx）。
#[derive(Clone, Debug)]
pub struct Ctx {
    pub v: Tg,
    pub fi: usize,
    pub sc: f64,
    pub unit: Option<f64>,
    pub pk: Option<f64>,
    pub gsc: Option<f64>,
    pub wt: Option<f64>,
    pub rep: Option<&'static str>,
    pub item: Option<Uid>,
    pub src: Src,
    pub gilded: bool,
    pub e: Option<Rc<Ev>>,
}

impl Ctx {
    pub fn new(v: usize, fi: usize, sc: f64, src: Src) -> Ctx {
        Ctx {
            v: Tg::V(v),
            fi,
            sc,
            unit: None,
            pk: None,
            gsc: None,
            wt: None,
            rep: None,
            item: None,
            src,
            gilded: false,
            e: None,
        }
    }
    fn vi(&self) -> usize {
        match self.v {
            Tg::V(i) => i,
            Tg::Own(_) => panic!("效果打到自己身上，这一步只认冒险者"),
        }
    }
}

/// 一件事。
#[derive(Clone, Debug, Default)]
pub struct Ev {
    pub ev: String,
    pub fi: usize,
    pub v: Option<usize>,
    pub mob: Option<Uid>,
    pub boss: Option<Uid>,
    pub item: Option<Uid>,
    pub by: Option<usize>,
    pub elem: Option<String>,
    pub tag: Option<String>,
    pub ctx: Option<Rc<Ctx>>,
}

impl Ev {
    pub fn at(fi: usize) -> Ev {
        Ev {
            fi,
            ..Default::default()
        }
    }
}

/// 队里的人：冒险者（v）、我方（o，部下或首领）。
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Unit {
    V(usize),
    Mob(Uid),
    Boss(Uid),
}

const MONEY: [&str; 2] = ["gold", "oil"];
fn is_money(e: &str) -> bool {
    MONEY.contains(&e)
}

/// JS 的 `arr[i]`（数）：越界是 undefined，算数时成 NaN。
pub fn at(v: &Option<Vec<f64>>, i: f64) -> f64 {
    v.as_ref()
        .and_then(|v| v.get(i as usize))
        .copied()
        .unwrap_or(f64::NAN)
}

/// `src.kind + ":" + src.uid`：uid 没有时 JS 拼出来是 undefined。
fn src_key(s: &Src) -> String {
    format!("{}:{}", s.kind, s.uid_str())
}

impl Src {
    pub fn new(kind: &'static str, uid: Uid) -> Src {
        Src {
            kind,
            uid,
            si: None,
        }
    }
    /// 冒险者说的句子来源没有 uid（JS 里是 undefined）。
    fn uid_str(&self) -> String {
        if self.kind == "visitor" {
            "undefined".into()
        } else {
            self.uid.to_string()
        }
    }
    /// creditTo 只记有 uid 的（技能、登场是 0，冒险者没有）。
    fn creditable(&self) -> bool {
        self.uid != 0 && self.kind != "visitor"
    }
}

/// 战绩记在哪：部下记在种类上，道具、首领记在自己身上。
#[derive(Clone, PartialEq)]
pub(crate) enum Holder {
    Kind(String),
    Item(Uid),
    Boss(Uid),
}

impl Game {
    // ---------- 小工具 ----------
    pub fn pick_idx(&mut self, n: usize) -> usize {
        self.below(n)
    }
    pub fn heat_of(&self, rid: &str) -> f64 {
        self.s
            .heat
            .as_ref()
            .and_then(|h| h.get(rid).copied())
            .map_or(0.0, |x| or(Some(x), 0.0))
    }
    pub fn heat_max_of(&self, rid: &str) -> f64 {
        self.s
            .heat_max
            .as_ref()
            .and_then(|h| h.get(rid).copied())
            .map_or(0.0, |x| or(Some(x), 0.0))
    }
    /// 悬赏过了 heat_soft 级换一套倍数。
    pub fn heat_pow(&self, base: f64, hi: f64, h: f64) -> f64 {
        let soft = self.b().heat_soft.unwrap_or(f64::INFINITY);
        pow(base, min(h, soft)) * pow(hi, max(0.0, h - soft))
    }
    pub fn gold(&self, n: f64) -> f64 {
        let b = self.b();
        round(
            n * self.db.region(&self.s.region).bounty / 5.0
                * self.heat_pow(b.heat_gold, b.heat_gold_hi, self.heat_of(&self.s.region)),
        )
    }
    pub fn item_sc(&self, it: &crate::state::Item) -> f64 {
        let b = self.b();
        at(&b.item_rarity_mult, it.rar)
            * (1.0 + b.item_enh_step * it.enh)
            * self.ilvl_mul(it.ilvl.unwrap_or(0.0))
    }
    pub fn magic_mult(&self) -> f64 {
        self.rune_k("greed_magic")
    }
    pub fn bounty_bonus(&self) -> f64 {
        self.rune_k("greed_bounty") - 1.0
    }
    pub fn region_idx(&self, rid: &str) -> f64 {
        self.db
            .c
            .regions
            .iter()
            .position(|r| r.id == rid)
            .map_or(0.0, |i| i as f64)
    }
    pub fn ilvl_at(&self, rid: Option<&str>, raid: bool) -> f64 {
        let b = self.b();
        let rid = rid.unwrap_or(&self.s.region);
        self.region_idx(rid) * or(b.ilvl_per_region, 5.0)
            + (self.heat_of(rid) * nn(b.ilvl_heat, 1.0)).floor()
            + if raid { or(b.ilvl_raid, 2.0) } else { 0.0 }
            + round(self.stat_sum("legion_xp"))
            + 1.0
    }
    /// 这个层数标签加满了、内容表又写了满了引出什么，返回那个键。
    fn full_key(&self, vi: usize, id: &str) -> Option<String> {
        let t = &self.db.c.tags[*self.db.tags.get(id)?];
        let k = t.full.as_ref()?;
        (self.s.visitors[vi].st.num(id) >= self.stack_max(id)).then(|| k.clone())
    }
    /// 倒下、溃逃：看档位标签（内容表没写这两档时直接看数）。
    pub fn is_dead(&self, vi: usize) -> bool {
        let v = &self.s.visitors[vi];
        self.db.dead.map_or(v.hp <= 0.0, |t| v.st.on(t))
    }
    pub fn is_fled(&self, vi: usize) -> bool {
        let v = &self.s.visitors[vi];
        self.db.fled.map_or(v.sp <= 0.0, |t| v.st.on(t))
    }
    fn stack_max(&self, id: &str) -> f64 {
        or(
            self.db.tags.get(id).and_then(|&i| self.db.c.tags[i].max),
            10.0,
        )
    }
    fn resisted(&self, vi: usize, tr: &str) -> bool {
        self.s.visitors[vi].traits.iter().any(|t| t == tr)
    }
    pub fn has_sp(it_affixes: &[crate::state::Affix], word: &Option<String>, id: &str) -> bool {
        word.as_deref() == Some(id) || it_affixes.iter().any(|a| a.id == id)
    }
    fn item_has_sp(&self, uid: Uid, id: &str) -> bool {
        self.item_ref(uid)
            .is_some_and(|it| Self::has_sp(&it.affixes, &it.word, id))
    }
    pub fn floor_has(&self, fi: usize, special: &str) -> bool {
        self.s.floors[fi]
            .items
            .iter()
            .flatten()
            .any(|&u| self.item_has_sp(u, special))
    }
    /// 一个冒险者有没有某个标签（条件读法）。
    pub fn has(&self, vi: usize, need: Option<&Need>) -> bool {
        let v = &self.s.visitors[vi];
        match need {
            None => v.traits.iter().any(|t| t == "undefined"),
            Some(Need::All(l)) => l.iter().all(|n| self.has(vi, Some(n))),
            Some(Need::Not { not }) => !self.has(vi, Some(not)),
            Some(Need::Other(_)) => true,
            Some(Need::One(id)) => {
                let Some(&ti) = self.db.tags.get(id) else {
                    return v.traits.iter().any(|t| t == id);
                };
                let t = &self.db.c.tags[ti];
                let key = t.key.as_deref().unwrap_or(id);
                match t.hold.as_deref() {
                    Some("stack") => v.st.num(key) > 0.0,
                    // 档位标签在写血量、体力时就换好了（put），这里只看带没带
                    Some("band") => v.st.on(tag::band(ti)),
                    Some("role") => match key {
                        "isRaid" => v.is_raid,
                        "elite" => v.elite,
                        "leader" => v.leader,
                        "treasure" => v.treasure,
                        _ => false,
                    },
                    _ => v.st.num(key) != 0.0,
                }
            }
        }
    }
    fn pow_of(&self, ctx: &Ctx) -> f64 {
        or(ctx.unit, self.pw())
            * nn(ctx.pk, 1.0)
            * if ctx.src.kind == "item" {
                self.b().item_dmg_k
            } else {
                1.0
            }
    }
    pub fn add_stack(&mut self, vi: usize, id: &str, n: f64, p: f64) {
        let mx = self.stack_max(id);
        let p = or(Some(p), self.pw());
        let cur = self.s.visitors[vi].st.num(id);
        let over = cur + n - mx;
        let v = &mut self.s.visitors[vi];
        v.st.set_num(id, min(mx, cur + n));
        let dp = v.dp.get_or_insert_with(Default::default);
        let was = or(dp.get(id).copied(), 0.0);
        dp.insert(id.into(), max(was, p));
        if over <= 0.0 || self.s.visitors[vi].done {
            return;
        }
        let db = self.db.clone();
        let Some(o) = db.tags.get(id).and_then(|&i| db.c.tags[i].over.as_ref()) else {
            return;
        };
        if o.gate.as_deref().is_none_or(|g| self.unlocked(g)) {
            let n = self.scare(vi, over * p * o.fear);
            self.st("dmg:rx:sp", n);
            self.st(&format!("rx:{}", o.id), 1.0);
        }
    }
    /// 冒险者血量、体力的唯一写入口：夹在 0 和上限之间再写。
    /// 以后判档、换档位标签都在这里做（时序见引擎 docs/timing.md）。
    pub fn put(&mut self, vi: usize, q: Pool, now: f64) {
        let v = &mut self.s.visitors[vi];
        let (cur, mx) = match q {
            Pool::Hp => {
                v.hp = min(v.hp_max, max(0.0, now));
                (v.hp, v.hp_max)
            }
            Pool::Sp => {
                v.sp = min(v.sp_max, max(0.0, now));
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
            let now = b.scale.band(cur as i64, mx as i64, was);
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
            let now = b.scale.band(cur as i64, mx as i64, was);
            band::swap(&mut v.st.bag, &TagRule, &b.tags, was, now);
        }
    }
    pub fn reband_all(&mut self) {
        self.bands = Default::default();
        for vi in 0..self.s.visitors.len() {
            self.reband(vi);
        }
    }
    /// 查档点：上一件事（或顶层那一段）写过的量里跨了档的，按净变化各发一件 band 事
    /// （只发内容表写了 `tell` 的档位）。在连锁里发的比刚办完的那件深一层（时序见引擎 docs/timing.md）。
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
                out.push((c.key.0, b.id.clone(), on));
            }
        });
        for (uid, id, on) in out {
            let Some(vi) = self.s.visitors.iter().position(|v| v.id == uid) else {
                continue;
            };
            let fi = self.s.visitors[vi].fi;
            self.emit(
                "band",
                Ev {
                    v: Some(vi),
                    tag: Some(id),
                    elem: Some(if on { "on" } else { "off" }.into()),
                    ..Ev::at(fi)
                },
            );
        }
    }
    pub fn harm(&mut self, vi: usize, n: f64, elem: Option<&str>) -> f64 {
        let v = &self.s.visitors[vi];
        if n <= 0.0 || v.done {
            return 0.0;
        }
        let mut val = n;
        if let Some(e) = elem {
            if v.traits.iter().any(|t| t.strip_prefix("res_") == Some(e)) {
                val *= 0.5;
            }
        }
        if elem == Some("blade") && v.armor_pct != 0.0 {
            val *= 1.0 - v.armor_pct;
        }
        val = max(1.0, round(val));
        self.put(vi, Pool::Hp, self.s.visitors[vi].hp - val);
        self.s.visitors[vi].st.flag(tag::HURT, true);
        val
    }
    pub fn scare(&mut self, vi: usize, n: f64) -> f64 {
        let v = &mut self.s.visitors[vi];
        if n <= 0.0 || v.done {
            return 0.0;
        }
        let val = max(1.0, round(n));
        let now = v.sp - val;
        self.put(vi, Pool::Sp, now);
        val
    }
    fn add_tag(&mut self, ctx: &Ctx, id: &str, n: f64) {
        let Tg::V(vi) = ctx.v else { return };
        if self.s.visitors[vi].done || n <= 0.0 {
            return;
        }
        let t = self
            .db
            .tags
            .get(id)
            .map(|&i| self.db.c.tags[i].clone())
            .unwrap_or_default();
        let key = t.key.clone().unwrap_or_else(|| id.to_string());
        if t.hold.as_deref() == Some("stack") {
            let p = self.pow_of(ctx);
            self.add_stack(vi, &key, n, p);
        } else {
            self.s.visitors[vi].st.set_flag(&key);
        }
        self.credit_to(vi, &ctx.src);
        self.emit(
            "apply",
            Ev {
                v: Some(vi),
                tag: Some(id.into()),
                ..Ev::at(ctx.fi)
            },
        );
    }
    /// 复活本层一只倒下的部下（招魂一类）。
    pub fn raise_mob(&mut self, fi: usize, n: f64) -> f64 {
        if fi >= self.s.floors.len() {
            return 0.0;
        }
        let mut k = 0.0;
        for uid in self.s.floors[fi].mobs.clone().into_iter().flatten() {
            let Some(m) = self.mob_ref(uid) else { continue };
            if m.revive <= 0.0 || k >= n {
                continue;
            }
            let hp = self.mob_max(m).hp;
            let m = self.mob_mut(uid).unwrap();
            m.revive = 0.0;
            m.hp = hp;
            k += 1.0;
            self.push_fx(json!({ "type": "revive", "fi": fi, "uid": uid }));
            self.emit(
                "rise",
                Ev {
                    mob: Some(uid),
                    ..Ev::at(fi)
                },
            );
        }
        self.st("raiseCall", 1.0);
        self.st("raised", k);
        k
    }
    fn credit_to(&mut self, vi: usize, src: &Src) {
        if src.creditable() {
            let tag = src_key(src);
            let v = &mut self.s.visitors[vi];
            if !v.credit.contains(&tag) {
                v.credit.push(tag);
            }
        }
    }
    fn once(&mut self, vi: usize, ctx: &Ctx, k: &str) -> bool {
        let key = format!("{}:{}{}", src_key(&ctx.src), k, ctx.rep.unwrap_or(""));
        let v = &mut self.s.visitors[vi];
        if v.mult_got.get(&key).is_some_and(|&x| x != 0.0) {
            return false;
        }
        v.mult_got.insert(key, 1.0);
        true
    }

    pub fn hit(&mut self, ctx: &Ctx, elem: &str, n: f64) {
        let vi = ctx.vi();
        if self.s.visitors[vi].done {
            return;
        }
        let raw = n;
        let mut n = n * ctx.sc;
        if ctx.src.kind == "item" && (elem == "blade" || elem == "fire" || elem == "dark") {
            n *= self.b().item_dmg_k;
        }
        let mut dealt = 0.0;
        let mut full = None;
        match elem {
            "blade" => dealt = self.harm(vi, n, Some("blade")),
            "dark" => {
                dealt = self.scare(vi, n);
                self.s.visitors[vi].st.flag(tag::DARK, true);
            }
            "fire" => {
                dealt = self.harm(vi, n, Some("fire"));
                let p = self.pow_of(ctx);
                self.add_stack(vi, "burn", 1.0, p);
            }
            "poison" => {
                if ctx.src.kind == "mob" || ctx.src.kind == "boss" {
                    dealt = self.harm(vi, n, Some("poison"));
                    let p = self.pow_of(ctx);
                    self.add_stack(vi, "poison", 1.0, p);
                } else {
                    dealt = max(1.0, round(raw / or(ctx.unit, self.pw()) * nn(ctx.wt, 1.0)));
                    let p = self.pow_of(ctx);
                    self.add_stack(vi, "poison", dealt, p);
                }
                full = self.full_key(vi, "poison");
            }
            "gold" => {
                let gk = self.b().gold_k;
                dealt = if self.once(vi, ctx, "gold") {
                    round(self.s.visitors[vi].bounty * raw * nn(ctx.gsc, 1.0) * gk)
                } else {
                    0.0
                };
                let v = &mut self.s.visitors[vi];
                v.base += dealt;
                v.st.flag(tag::LADEN, true);
                if let Some(it) = ctx.item {
                    v.purse = Some(Purse {
                        uid: it,
                        fi: ctx.fi,
                        si: ctx.src.si,
                        value: dealt,
                    });
                }
            }
            "oil" => {
                dealt = 0.0;
                self.s.visitors[vi].st.flag(tag::OIL, true);
            }
            _ => {}
        }
        self.st(&format!("dmg:{}:{}", ctx.src.kind, elem), dealt);
        self.st(&format!("n:{}:{}", ctx.src.kind, elem), 1.0);
        self.credit_to(vi, &ctx.src);
        let vid = self.s.visitors[vi].id;
        self.push_fx(json!({ "type": "hit", "fi": ctx.fi, "vid": vid, "elem": elem, "n": dealt, "src": ctx.src.kind, "uid": ctx.src.uid, "si": ctx.src.si }));
        self.react(ctx, elem);
        if ctx.gilded && elem == "gold" {
            self.react(ctx, "blade");
        }
        if let Some(k) = full {
            self.react(ctx, &k);
        }
    }

    // ---------- 事件 ----------
    pub fn chain_cap(&self) -> f64 {
        nn(self.b().chain_cap, 3.0) + self.rune_lv("chain")
    }
    /// 一件事进连锁（引擎 `bus::Cascade`）；没在办就从头办完。一件事引出的事深一层，
    /// 超过连锁上限不再引出，记一笔截断。
    pub fn emit(&mut self, ev: &str, mut e: Ev) {
        e.ev = ev.into();
        let cap = self.chain_cap().floor().max(0.0) as u32;
        self.cas.set_cap(cap);
        if self.cas.emit(e).is_none() {
            self.s.chain_cut = Some(self.s.chain_cut.unwrap_or(0.0) + 1.0);
            return;
        }
        *self
            .s
            .ev_n
            .get_or_insert_with(Default::default)
            .entry(ev.to_string())
            .or_insert(0.0) += 1.0;
        if self.cas.busy() {
            return;
        }
        self.settle_bands();
        while let Some(x) = self.cas.next() {
            self.dispatch(x);
            self.settle_bands();
        }
        self.cas.done();
    }
    fn react(&mut self, ctx: &Ctx, on: &str) {
        let vi = ctx.vi();
        let name = if on == "enter" { "enter" } else { "hit" };
        self.emit(
            name,
            Ev {
                v: Some(vi),
                elem: Some(on.into()),
                ctx: Some(Rc::new(ctx.clone())),
                ..Ev::at(ctx.fi)
            },
        );
    }
    /// 谁接这件事：反应行、本层小怪、道具、首领、在场冒险者的句子。
    fn dispatch(&mut self, e: Ev) {
        let db = self.db.clone();
        let fl_ok = e.fi < self.s.floors.len();
        let key: &str = if e.ev == "hit" {
            e.elem.as_deref().unwrap_or("undefined")
        } else {
            &e.ev
        };
        if let (Some(vi), Some(ctx)) = (e.v, e.ctx.as_ref()) {
            let cap =
                1.0 + if fl_ok && self.floor_has(e.fi, "aftershock") {
                    1.0
                } else {
                    0.0
                } + self.rune_lv("rx_echo");
            if let Some(list) = db.rx_by_on.get(key) {
                for &ri in list {
                    let r = &db.c.reactions[ri];
                    let v = &self.s.visitors[vi];
                    if v.done
                        || r.gate.as_deref().is_some_and(|g| !self.unlocked(g))
                        || or(v.rx.get(&r.id).copied(), 0.0) >= cap
                        || !self.has(vi, r.need.as_ref())
                    {
                        continue;
                    }
                    *self.s.visitors[vi].rx.entry(r.id.clone()).or_insert(0.0) += 1.0;
                    self.fire_rx(ctx, r);
                }
            }
        }
        if !fl_ok {
            return;
        }
        let e = Rc::new(e);
        self.record(&e);
        let fi = e.fi;
        for uid in self.s.floors[fi].mobs.clone().into_iter().flatten() {
            let Some(m) = self.mob_ref(uid) else { continue };
            if m.revive > 0.0 && e.mob != Some(uid) {
                continue;
            }
            for sy in self.mob_says(&db, uid) {
                if self.say_fits(sy, &e, Who::Mob(uid)) {
                    self.run_say(sy, &e, Who::Mob(uid), None);
                }
            }
        }
        let items = self.s.floors[fi].items.clone();
        for (si, uid) in items.iter().enumerate() {
            let Some(uid) = *uid else { continue };
            let Some(it) = self.item_ref(uid) else {
                continue;
            };
            let d = db.item(&it.id);
            for sy in &d.say {
                if self.say_fits(sy, &e, Who::Item(uid)) {
                    self.run_say(sy, &e, Who::Item(uid), Some(si));
                }
            }
            let when = self.item_ref(uid).and_then(|it| self.when_of(&db, it));
            if let Some(w) = when {
                if w.at.as_deref() == Some(e.ev.as_str()) && d.fx.is_some() {
                    let wx = self.say_w_at(&e.ev, false)
                        / or(
                            self.b()
                                .say_w
                                .as_ref()
                                .and_then(|m| m.get("pulse").copied()),
                            1.0,
                        );
                    let here: Vec<usize> = self.here(fi);
                    for vi in here {
                        self.run_item(vi, fi, uid, si, true, Some(wx), None);
                    }
                    self.st(&format!("when:{}", e.ev), 1.0);
                    self.push_fx(
                        json!({ "type": "item_when", "fi": fi, "si": si, "uid": uid, "at": e.ev }),
                    );
                }
            }
        }
        if let Some(b) = self.s.floors[fi].boss {
            if self.boss_ref(b).is_some() {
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
            for sy in &db.kind(&v.kind).say {
                if self.say_fits(sy, &e, Who::V(vi)) {
                    self.run_say(sy, &e, Who::V(vi), None);
                }
            }
        }
    }
    /// 本层在场、没结算的冒险者。
    pub fn here(&self, fi: usize) -> Vec<usize> {
        (0..self.s.visitors.len())
            .filter(|&i| {
                let v = &self.s.visitors[i];
                !v.done && v.fi == fi && v.entered
            })
            .collect()
    }
    fn say_fits(&self, sy: &Say, e: &Ev, o: Who) -> bool {
        if sy.at != e.ev {
            return false;
        }
        if let Some(el) = &sy.elem {
            if Some(el) != e.elem.as_ref() {
                return false;
            }
        }
        let me = match o {
            Who::Mob(u) => e.mob == Some(u),
            Who::V(i) => e.v == Some(i),
            Who::Boss(u) => e.boss == Some(u),
            Who::Item(u) => e.item == Some(u),
        };
        if sy.self_ && !me {
            return false;
        }
        if sy.other && me {
            return false;
        }
        if let Some(nth) = sy.nth.filter(|&n| n != 0.0) {
            let hits = match o {
                Who::Mob(u) => self.mob_ref(u).map_or(0.0, |m| m.hits),
                _ => 0.0,
            };
            if hits == 0.0 || hits % nth != 0.0 {
                return false;
            }
        }
        if let Some(t) = &sy.tag {
            if Some(t) != e.tag.as_ref() {
                return false;
            }
        }
        true
    }
    fn say_w_at(&self, at: &str, self_: bool) -> f64 {
        let w = self.b().say_w.as_ref();
        let get = |k: &str| {
            w.and_then(|m| m.get(k).copied())
                .filter(|&x| x != 0.0 && !x.is_nan())
        };
        (if self_ {
            get(&format!("{at}_self"))
        } else {
            None
        })
        .or_else(|| get(at))
        .unwrap_or(1.0)
    }
    fn run_say(&mut self, sy: &Say, e: &Rc<Ev>, who: Who, si: Option<usize>) {
        let fi = e.fi;
        let alive = |g: &Game, i: usize| !g.s.visitors[i].done;
        let mut tg: Vec<Tg> = match sy.who.as_deref() {
            Some("all") => self.here(fi).into_iter().map(Tg::V).collect(),
            Some("fight") => self.fighters(fi).into_iter().map(Tg::V).collect(),
            Some("by") => {
                e.by.filter(|&i| alive(self, i))
                    .into_iter()
                    .map(Tg::V)
                    .collect()
            }
            Some("party") => match who {
                Who::V(w) => {
                    let p = self.s.visitors[w].party;
                    self.here(fi)
                        .into_iter()
                        .filter(|&i| self.s.visitors[i].party == p)
                        .map(Tg::V)
                        .collect()
                }
                _ => vec![],
            },
            Some("self") => vec![match who {
                Who::V(i) => Tg::V(i),
                w => Tg::Own(w),
            }],
            _ => {
                e.v.filter(|&i| alive(self, i))
                    .into_iter()
                    .map(Tg::V)
                    .collect()
            }
        };
        if let Some(c) = &sy.if_ {
            tg.retain(|t| match *t {
                Tg::V(i) => self.has(i, Some(c)),
                Tg::Own(_) => true,
            });
        }
        let kind = match who {
            Who::V(_) => "visitor",
            Who::Mob(_) => "mob",
            Who::Item(_) => "item",
            Who::Boss(_) => "boss",
        };
        if tg.is_empty() {
            self.st(&format!("say0:{kind}:{}", sy.at), 1.0);
            return;
        }
        self.st(&format!("say:{kind}:{}", sy.at), 1.0);
        self.st(&format!("sayT:{kind}:{}", sy.at), tg.len() as f64);
        let mut unit = self.pw();
        let mut pk = 1.0;
        let mut w = self.say_w_at(&sy.at, sy.self_);
        let mut gsc_item = None;
        match who {
            Who::Mob(u) => {
                let lord = self.s.floors[fi].boss.and_then(|b| self.boss_ref(b));
                let m = self.mob_ref(u).unwrap();
                unit = self.mob_max(m).atk * (1.0 + self.bt_k(lord, "mob_atk"));
                if sy.at == "rise" {
                    w *= 1.0 + self.bt_k(lord, "rise_x");
                }
                let o = self.own_mob(m);
                let k = match self.form_id_of(&o.id) {
                    Some(f) => self
                        .db
                        .mob(&o.id)
                        .forms
                        .iter()
                        .position(|x| x.id == f)
                        .map_or(0.0, |i| i as f64 + 1.0),
                    None => 0.0,
                };
                w *= 1.0 + or(self.b().form_step, 0.0) * k;
            }
            Who::Item(u) => {
                let it = self.item_ref(u).unwrap();
                pk = self.item_sc(it);
                gsc_item = Some((pk / self.ilvl_mul(it.ilvl.unwrap_or(0.0))).sqrt());
            }
            Who::Boss(u) => {
                let bm = self.boss_max(self.boss_ref(u).unwrap());
                unit = bm.atk * self.b().boss_skill_k;
                pk = bm.pow;
            }
            Who::V(_) => w = 1.0,
        }
        let sc = pk * w;
        let gsc = w * gsc_item.unwrap_or(1.0);
        let src = Src {
            kind,
            uid: match who {
                Who::Mob(u) | Who::Item(u) | Who::Boss(u) => u,
                Who::V(_) => 0,
            },
            si,
        };
        let item = if let Who::Item(u) = who {
            Some(u)
        } else {
            None
        };
        for t in tg {
            if let Tg::V(i) = t {
                if self.s.visitors[i].done {
                    continue;
                }
            }
            let ctx = Ctx {
                v: t,
                fi,
                sc,
                unit: Some(unit),
                pk: Some(pk),
                gsc: Some(gsc),
                wt: Some(w),
                rep: None,
                item,
                src: src.clone(),
                gilded: false,
                e: Some(e.clone()),
            };
            self.run_fx(&ctx, &sy.do_);
            if let Tg::V(i) = t {
                self.check_end(i, fi);
            }
        }
        if let Some(fx) = &sy.fx {
            let mut o = serde_json::Map::new();
            o.insert("fi".into(), json!(fi));
            if kind != "visitor" {
                o.insert("uid".into(), json!(src.uid));
            }
            if let Value::Object(m) = fx {
                for (k, v) in m {
                    o.insert(k.clone(), v.clone());
                }
            }
            self.push_fx(Value::Object(o));
        }
    }
    fn fire_rx(&mut self, ctx: &Ctx, r: &data::Reaction) {
        let vi = ctx.vi();
        let s0 = self.pow_of(ctx);
        let (dp_burn, dp_poison) = {
            let dp = self.s.visitors[vi].dp.as_ref();
            (
                dp.and_then(|d| d.get("burn").copied()),
                dp.and_then(|d| d.get("poison").copied()),
            )
        };
        let s = if r.on == "enter" { or(dp_burn, s0) } else { s0 };
        let mut mult = or(r.mult, 0.0);
        if r.consume.as_deref() == Some("oil") {
            self.s.visitors[vi].st.flag(tag::OIL, false);
        }
        if let Some(hp) = r.harm_per.filter(|&x| x != 0.0) {
            let p = self.s.visitors[vi].st.bag.drain(tag::POISON) as f64;
            let d = self.harm(vi, p * hp * max(s, or(dp_poison, 0.0)), Some("poison"));
            self.st("dmg:rx:hp", d);
            mult += p * or(r.mult_per, 0.0);
        }
        let harm = nn(r.harm, f64::NAN);
        if r.harm.is_some_and(|x| x != 0.0) {
            let d = self.harm(vi, harm * s, None);
            self.st("dmg:rx:hp", d);
        }
        if r.harm_burn.is_some_and(|x| x != 0.0) {
            let b = self.s.visitors[vi].st.n(tag::BURN);
            let d = self.harm(vi, (b + or(r.burn, 0.0)) * s, Some("fire"));
            self.st("dmg:rx:hp", d);
        }
        if let Some(b) = r.burn.filter(|&x| x != 0.0) {
            self.add_stack(vi, "burn", b, s);
        }
        if let Some(a) = r.all.filter(|&x| x != 0.0) {
            for oi in 0..self.s.visitors.len() {
                let o = &self.s.visitors[oi];
                if oi != vi && !o.done && o.fi == ctx.fi && o.entered {
                    self.add_stack(oi, "burn", a, s);
                    let d = self.harm(oi, harm * s * 0.5, Some("fire"));
                    self.st("dmg:rx:hp", d);
                }
            }
        }
        if let Some(a) = r.burn_all.filter(|&x| x != 0.0) {
            for oi in 0..self.s.visitors.len() {
                let o = &self.s.visitors[oi];
                if oi != vi && !o.done && o.fi == ctx.fi && o.entered {
                    self.add_stack(oi, "burn", a, s);
                }
            }
        }
        if let Some(f) = r.fear.filter(|&x| x != 0.0) {
            let d = self.scare(vi, f * s);
            self.st("dmg:rx:sp", d);
        }
        let fl_ok = ctx.fi < self.s.floors.len();
        let boss = if fl_ok { self.live_boss(ctx.fi) } else { None };
        if let Some(bu) = boss {
            let b = self.boss_ref(bu).unwrap();
            let tier = self.aw_tier(b) as f64;
            let fear = r.fear.is_some_and(|x| x != 0.0);
            for x in &self.db.boss(&b.id).rx_bonus {
                if x.on.as_deref().is_some_and(|o| o == r.on) || (x.fear && fear) {
                    mult += x.mult * (1.0 + or(self.b().rx_bonus_aw, 0.0) * tier);
                }
            }
        }
        let gk = self.b().gold_k;
        {
            let v = &mut self.s.visitors[vi];
            v.base += round(v.bounty * or(r.base, 0.0) * gk);
            v.mult += mult;
            v.rx_n += 1.0;
            v.rx_tot = or(Some(v.rx_tot), 0.0) + 1.0;
        }
        if fl_ok {
            self.record_rx(ctx.fi, &r.id);
        }
        self.st(&format!("rx:{}", r.id), 1.0);
        if fl_ok {
            for uid in self.s.floors[ctx.fi].items.clone().into_iter().flatten() {
                let Some(it) = self.item_ref(uid) else {
                    continue;
                };
                if let Some(g) = &self.db.item(&it.id).grow {
                    if g.on == r.id {
                        let gv = g.v;
                        let it = self.item_mut(uid).unwrap();
                        it.bonus = r2(or(Some(it.bonus), 0.0) + gv);
                    }
                }
            }
        }
        self.credit_to(vi, &ctx.src);
        let purse = self.s.visitors[vi].purse.clone();
        let mut spill = 0.0;
        if let (true, Some(item), Some(p)) = (r.id == "fumble", ctx.item, purse.as_ref()) {
            if p.uid != item {
                let v = &mut self.s.visitors[vi];
                spill = min(v.base, p.value);
                v.purse = None;
                v.base -= spill;
                self.s.magic += spill;
                self.s.total_magic += spill;
                let t = self.s.time;
                self.s.recent.push(crate::state::Recent { t, m: spill });
                let has_source = self.item_ref(p.uid).is_some();
                let assisted = if has_source {
                    (spill / 2.0).floor()
                } else {
                    0.0
                };
                if let Some(src) = self.item_mut(p.uid) {
                    src.earned += assisted;
                }
                if let Some(it) = self.item_mut(item) {
                    it.earned += spill - assisted;
                }
            }
        }
        let vid = self.s.visitors[vi].id;
        let sp = spill != 0.0;
        self.push_fx(json!({ "type": "react", "fi": ctx.fi, "vid": vid, "rid": r.id, "mult": r2(mult), "spill": spill,
            "fromFi": if sp { purse.as_ref().map(|p| json!(p.fi)) } else { None }, "fromSlot": if sp { purse.as_ref().map(|p| json!(p.si)) } else { None } }));
        if fl_ok {
            let items = self.s.floors[ctx.fi].items.clone();
            for (si, u) in items.iter().enumerate() {
                let Some(u) = *u else { continue };
                if self.item_ref(u).is_none()
                    || !self.item_has_sp(u, "resonance")
                    || self.s.visitors[vi].res_n >= 3.0
                    || self.s.visitors[vi].done
                {
                    continue;
                }
                self.s.visitors[vi].res_n += 1.0;
                self.run_item(vi, ctx.fi, u, si, true, None, None);
            }
        }
        self.check_end(vi, ctx.fi);
    }

    pub fn run_fx(&mut self, ctx: &Ctx, list: &[Op]) {
        for op in list {
            let vi = match ctx.v {
                Tg::V(i) => {
                    if self.s.visitors[i].done {
                        return;
                    }
                    Some(i)
                }
                Tg::Own(_) => None,
            };
            if let Some(c) = &op.if_ {
                // “对自己”的句子不带条件
                let ok = vi.is_some_and(|i| self.has(i, Some(c)));
                self.run_fx(ctx, if ok { &op.then } else { &op.else_ });
                continue;
            }
            let Some(vi) = vi else {
                // 说话的首领、小怪、道具自己：只会招魂、引出事件
                if let (Some(ev), Some(e)) = (&op.emit, &ctx.e) {
                    self.emit(ev, (**e).clone());
                }
                if let Some(n) = op.raise.filter(|&x| x != 0.0) {
                    self.raise_mob(ctx.fi, n);
                }
                continue;
            };
            if let Some(h) = &op.hit {
                if let Some(pct) = op.pct.filter(|&x| x != 0.0) {
                    let rf = if h == "dark" {
                        self.db.ref_sp
                    } else {
                        self.db.ref_hp
                    } * self.pw();
                    self.hit(ctx, h, rf * pct / ctx.sc);
                } else {
                    let k = if is_money(h) { 1.0 } else { or(ctx.unit, 1.0) };
                    self.hit(ctx, h, nn(op.n, f64::NAN) * k);
                }
                continue;
            }
            if op.base_x.is_some_and(|x| x != 0.0) && self.once(vi, ctx, "bx") {
                let v = &mut self.s.visitors[vi];
                v.base = round(v.base * op.base_x.unwrap());
                self.credit_to(vi, &ctx.src);
            }
            if let Some(b) = op.base.filter(|&x| x != 0.0) {
                let g = self.gold(b * ctx.sc);
                self.s.visitors[vi].base += g;
            }
            if let Some(m) = op.mult.filter(|&x| x != 0.0) {
                let key = format!("{}{}", src_key(&ctx.src), ctx.rep.unwrap_or(""));
                let v = &mut self.s.visitors[vi];
                if !v.mult_got.get(&key).is_some_and(|&x| x != 0.0) {
                    v.mult_got.insert(key, 1.0);
                    v.mult += m * nn(ctx.gsc, 1.0);
                    self.credit_to(vi, &ctx.src);
                }
            }
            if let (Some(bk), Some(iu)) = (&op.bonus, ctx.item) {
                let b = self.item_ref(iu).map_or(0.0, |it| or(Some(it.bonus), 0.0));
                match bk.as_str() {
                    "base" => {
                        let g = self.gold(b);
                        self.s.visitors[vi].base += g;
                    }
                    "mult" => self.s.visitors[vi].mult += b,
                    "fear" => {
                        let p = self.pw();
                        self.scare(vi, b * p);
                    }
                    _ => {}
                }
            }
            if let Some(m) = op.mult_per_burn.filter(|&x| x != 0.0) {
                if self.s.visitors[vi].st.n(tag::BURN) != 0.0 && self.once(vi, ctx, "mpb") {
                    let v = &mut self.s.visitors[vi];
                    v.mult += m * v.st.n(tag::BURN) * nn(ctx.gsc, 1.0);
                    self.credit_to(vi, &ctx.src);
                }
            }
            if let Some(f) = op.fear_per_burn.filter(|&x| x != 0.0) {
                let n = self.s.visitors[vi].st.n(tag::BURN) * f * ctx.sc * self.pw();
                self.scare(vi, n);
                self.react(ctx, "dark");
            }
            if let Some(d) = op.double_poison.filter(|&x| x != 0.0) {
                let n = min(d, self.s.visitors[vi].st.n(tag::POISON));
                let p = self.pow_of(ctx);
                self.add_stack(vi, "poison", n, p);
            }
            if let Some(t) = &op.tag {
                let n = max(1.0, round(or(op.n, 1.0) * nn(ctx.wt, 1.0)));
                self.add_tag(ctx, t, n);
            }
            if let (Some(ev), Some(e)) = (&op.emit, &ctx.e) {
                self.emit(ev, (**e).clone());
            }
            if let Some(h) = &op.heal {
                let n = or(op.n, 0.1);
                let v = &self.s.visitors[vi];
                if h == "sp" {
                    let now = v.sp + round(v.sp_max * n);
                    self.put(vi, Pool::Sp, now);
                } else {
                    let now = v.hp + round(v.hp_max * n);
                    self.put(vi, Pool::Hp, now);
                }
                self.emit(
                    "heal",
                    Ev {
                        v: Some(vi),
                        ..Ev::at(ctx.fi)
                    },
                );
            }
            if let Some(n) = op.raise.filter(|&x| x != 0.0) {
                self.raise_mob(ctx.fi, n);
            }
            if let Some(w) = op.items_again.filter(|&x| x != 0.0) {
                self.items_fx(vi, ctx.fi, true, Some("+"), Some(w));
            }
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
                Some(self.holder_for_id(&o.id, Holder::Kind(o.id.clone())))
            }
            Who::Item(u) => {
                let it = self.item_ref(u)?;
                Some(self.holder_for_id(&it.id, Holder::Item(u)))
            }
            Who::Boss(u) => {
                let b = self.boss_ref(u)?;
                Some(self.holder_for_id(&b.id, Holder::Boss(u)))
            }
            Who::V(_) => None,
        }
    }
    /// JS 的 isMobObj：id 是小怪、又不是道具和首领的，记在种类上。
    pub(crate) fn holder_for_id(&self, id: &str, own: Holder) -> Holder {
        if self.db.mob_ix.contains_key(id)
            && !self.db.items.contains_key(id)
            && !self.db.bosses.contains_key(id)
        {
            Holder::Kind(id.into())
        } else {
            own
        }
    }
    fn holder_add(&mut self, h: &Holder, k: &str, n: f64) {
        let rec = match h {
            Holder::Kind(id) => self
                .s
                .mrec
                .get_or_insert_with(Default::default)
                .entry(id.clone())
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
        *rec.entry(k.into()).or_insert(0.0) += n;
    }
    pub fn rec_add(&mut self, w: Who, k: &str, n: f64) {
        if let Some(h) = self.holder_of(w) {
            self.holder_add(&h, k, n);
        }
    }
    fn record(&mut self, e: &Ev) {
        if e.ev == "hit" {
            return;
        }
        let key = e.ev.as_str();
        let fi = e.fi;
        let mut seen: Vec<String> = vec![];
        for uid in self.s.floors[fi].mobs.clone().into_iter().flatten() {
            let Some(m) = self.mob_ref(uid) else { continue };
            let o = self.own_mob(m);
            let (oid, ou) = (o.id.clone(), o.uid);
            if e.mob == Some(uid) {
                self.rec_add(Who::Mob(ou), key, 1.0);
            } else if !seen.contains(&oid) {
                self.rec_add(Who::Mob(ou), &format!("f:{key}"), 1.0);
            }
            seen.push(oid);
        }
        for uid in self.s.floors[fi].items.clone().into_iter().flatten() {
            self.rec_add(Who::Item(uid), &format!("f:{key}"), 1.0);
        }
        if let Some(b) = self.s.floors[fi].boss {
            if self.boss_ref(b).is_some() {
                let k = if e.boss == Some(b) {
                    key.to_string()
                } else {
                    format!("f:{key}")
                };
                self.rec_add(Who::Boss(b), &k, 1.0);
            }
        }
        if key == "down" || key == "flee" {
            let on: Vec<Uid> = self.s.floors.iter().filter_map(|f| f.boss).collect();
            let (mx, bench) = (self.b().boss_lv_max, self.b().boss_xp_bench);
            let need_k = or(self.b().boss_xp_lv, 25.0);
            let mut ups = vec![];
            for x in self.s.bosses.iter_mut() {
                if x.lv >= mx {
                    continue;
                }
                x.xp = Some(or(x.xp, 0.0) + if on.contains(&x.uid) { 1.0 } else { bench });
                if x.xp.unwrap() >= need_k * x.lv {
                    x.xp = Some(0.0);
                    x.lv += 1.0;
                    ups.push(x.uid);
                }
            }
            for u in ups {
                self.push_fx(json!({ "type": "levelup", "kind": "boss", "uid": u }));
            }
        }
    }
    fn record_rx(&mut self, fi: usize, id: &str) {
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
            self.holder_add(&h, &k, 1.0);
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
    fn mob_innate<'a>(&self, db: &'a crate::game::Db, o: &crate::state::Mob) -> Vec<&'a Say> {
        let r = o.rar;
        let inn = &db.mob(&o.id).innate;
        if self.b().innate_stack {
            inn.iter().take(r.max(0.0) as usize).flatten().collect()
        } else if r > 0.0 {
            inn.get(r as usize - 1)
                .map(|l| l.iter().collect())
                .unwrap_or_default()
        } else {
            vec![]
        }
    }
    pub fn mob_says<'a>(&self, db: &'a crate::game::Db, uid: Uid) -> Vec<&'a Say> {
        let Some(m) = self.mob_ref(uid) else {
            return vec![];
        };
        let o = self.own_mob(m);
        let form = self.form_of(db, &o.id);
        if self.b().n_mob_say == Some(false) && o.rar == 0.0 && form.is_none() {
            return vec![];
        }
        let base: Vec<&Say> = match form.and_then(|f| f.say.as_ref()) {
            Some(s) => s.iter().collect(),
            None => db.mob(&o.id).say.iter().collect(),
        };
        let mut out = base;
        out.extend(self.mob_innate(db, o));
        out
    }
    pub fn boss_says<'a>(&self, db: &'a crate::game::Db, uid: Uid) -> Vec<&'a Say> {
        let b = self.boss_ref(uid).unwrap();
        let d = db.boss(&b.id);
        let tier = self.aw_tier(b);
        let a = if tier == 0 { None } else { d.aw.get(tier - 1) };
        let mut out: Vec<&Say> = match a.and_then(|a| a.say.as_ref()) {
            Some(s) => s.iter().collect(),
            None => d.say.iter().collect(),
        };
        if Self::bt_lv(Some(b), "skill2") > 0.0 {
            out.extend(d.skill2.say.iter());
        }
        out
    }
    pub fn when_of<'a>(
        &self,
        db: &'a crate::game::Db,
        it: &crate::state::Item,
    ) -> Option<&'a data::Affix> {
        it.affixes.iter().find_map(|x| {
            db.affix_ix
                .get(&x.id)
                .map(|&i| &db.affixes[i])
                .filter(|a| a.at.is_some())
        })
    }

    // ---------- 道具 ----------
    pub fn pair_on(&self, fi: usize, a: &crate::state::Affix) -> bool {
        let fl = &self.s.floors[fi];
        let r = a.ref_.as_deref();
        if a.k.as_deref() == Some("mob") {
            fl.mobs.iter().flatten().any(|&u| {
                self.mob_ref(u)
                    .is_some_and(|m| Some(m.id.as_str()) == r && m.revive <= 0.0)
            })
        } else {
            fl.items
                .iter()
                .flatten()
                .any(|&u| self.item_ref(u).is_some_and(|x| Some(x.id.as_str()) == r))
        }
    }
    fn cond_sc(&mut self, vi: usize, fi: usize, affixes: &[crate::state::Affix]) -> f64 {
        let mut sc = 1.0;
        let mut n = 0;
        for a in affixes {
            let aa = self.db.affix(&a.id);
            if (aa.slot == "if" && self.has(vi, aa.cond.as_ref()))
                || (aa.slot == "pair" && self.pair_on(fi, a))
            {
                sc *= a.v;
                n += 1;
            }
        }
        if n >= 2 && self.unlocked("syn_and") {
            sc *= nn(self.b().syn_and_x, 1.5);
            self.st("syn:and", 1.0);
        }
        sc
    }
    /// 道具出手：底版句 + 词缀句。
    #[allow(clippy::too_many_arguments)]
    pub fn run_item(
        &mut self,
        vi: usize,
        fi: usize,
        uid: Uid,
        si: usize,
        again: bool,
        wx: Option<f64>,
        rep: Option<&'static str>,
    ) {
        let db = self.db.clone();
        let it = self.item_ref(uid).unwrap().clone();
        let d = db.item(&it.id);
        let mut sc = self.item_sc(&it);
        sc *= self.cond_sc(vi, fi, &it.affixes);
        let base = self.item_sc(&it);
        let cond = sc / base;
        let wx = or(wx, 1.0);
        sc *= wx;
        let ctx = Ctx {
            v: Tg::V(vi),
            fi,
            sc,
            unit: Some(self.pw()),
            pk: Some(base),
            gsc: Some((base / self.ilvl_mul(it.ilvl.unwrap_or(0.0))).sqrt() * cond * wx),
            wt: Some(wx),
            rep,
            item: Some(uid),
            src: Src {
                kind: "item",
                uid,
                si: Some(si),
            },
            gilded: Self::has_sp(&it.affixes, &it.word, "gilded"),
            e: None,
        };
        self.item_mut(uid).unwrap().trig += 1.0;
        self.s.visitors[vi]
            .seen
            .get_or_insert_with(Vec::new)
            .push(uid);
        let fx: &[Op] = d.fx.as_deref().unwrap_or(&[]);
        self.run_fx(&ctx, fx);
        for a in &it.affixes {
            let aa = db.affix(&a.id);
            if aa.slot == "do" && !self.s.visitors[vi].done {
                let h = aa
                    .op
                    .as_ref()
                    .and_then(|o| o.hit.clone())
                    .unwrap_or_default();
                let k = if is_money(&h) { 1.0 } else { self.pw() };
                self.hit(&ctx, &h, a.v * k);
            }
        }
        if let Some(sp) = it.affixes.iter().find(|a| a.id == "splash") {
            if !again {
                for oi in 0..self.s.visitors.len() {
                    let o = &self.s.visitors[oi];
                    if oi != vi && !o.done && o.fi == fi && o.entered {
                        let c2 = Ctx {
                            v: Tg::V(oi),
                            sc: sc * sp.v,
                            ..ctx.clone()
                        };
                        self.run_fx(&c2, fx);
                    }
                }
            }
        }
        self.check_end(vi, fi);
    }
    pub fn item_cd(&self, id: &str) -> f64 {
        self.db.item(id).cd.or(self.b().item_cd_s).unwrap_or(0.0)
    }
    fn items_fx(
        &mut self,
        vi: usize,
        fi: usize,
        again: bool,
        rep: Option<&'static str>,
        wx: Option<f64>,
    ) {
        let mut skipped = false;
        let items = self.s.floors[fi].items.clone();
        for (si, u) in items.iter().enumerate() {
            let Some(u) = *u else { continue };
            if self.item_ref(u).is_none() || self.s.visitors[vi].done {
                continue;
            }
            if !again && !skipped && self.resisted(vi, "wary") && !self.item_has_sp(u, "decoy") {
                skipped = true;
                let vid = self.s.visitors[vi].id;
                self.push_fx(json!({ "type": "skip", "fi": fi, "si": si, "vid": vid }));
                continue;
            }
            self.run_item(vi, fi, u, si, again, Some(or(wx, 1.0)), rep);
        }
    }
    /// 道具是定时的群体效果：冷却好了、本层有人，就对本层所有人出手一次；带“每隔”的另有计时器。
    fn item_timers(&mut self, fi: usize, dt: f64) {
        let db = self.db.clone();
        let here = self.here(fi);
        let items = self.s.floors[fi].items.clone();
        for (si, u) in items.iter().enumerate() {
            let Some(u) = *u else { continue };
            let Some(it) = self.item_mut(u) else { continue };
            if let Some(c) = it.cd_t.filter(|&c| c > 0.0) {
                it.cd_t = Some(max(0.0, c - dt));
            }
            let id = it.id.clone();
            let cooling = it.cd_t.is_some_and(|c| c > 0.0);
            let d = db.item(&id);
            if d.fx.is_none()
                && d.say.iter().any(|x| x.at == "pulse")
                && !cooling
                && !here.is_empty()
            {
                let cd = self.item_cd(&id);
                self.item_mut(u).unwrap().cd_t = Some(cd);
                self.emit(
                    "pulse",
                    Ev {
                        item: Some(u),
                        ..Ev::at(fi)
                    },
                );
                continue;
            }
            if d.fx.is_none() || self.when_of(&db, self.item_ref(u).unwrap()).is_some() {
                continue;
            }
            if !cooling && !here.is_empty() {
                let cd = self.item_cd(&id);
                self.item_mut(u).unwrap().cd_t = Some(cd);
                for &vi in &here {
                    if self.s.visitors[vi].done {
                        continue;
                    }
                    if self.resisted(vi, "wary")
                        && !self.item_has_sp(u, "decoy")
                        && self.s.visitors[vi].wary_used != Some(true)
                    {
                        self.s.visitors[vi].wary_used = Some(true);
                        let vid = self.s.visitors[vi].id;
                        self.push_fx(json!({ "type": "skip", "fi": fi, "si": si, "vid": vid }));
                        continue;
                    }
                    self.run_item(vi, fi, u, si, false, None, None);
                }
            }
        }
        let items = self.s.floors[fi].items.clone();
        for (si, u) in items.iter().enumerate() {
            let Some(u) = *u else { continue };
            let Some(it) = self.item_mut(u) else { continue };
            let Some(av) = it.affixes.iter().find(|x| x.id == "every").map(|a| a.v) else {
                continue;
            };
            let t = it.every_t.unwrap_or(av) - dt;
            it.every_t = Some(t);
            if t > 0.0 {
                continue;
            }
            it.every_t = Some(av);
            for vi in 0..self.s.visitors.len() {
                let v = &self.s.visitors[vi];
                if !v.done && v.fi == fi && v.entered {
                    self.run_item(vi, fi, u, si, true, None, None);
                }
            }
        }
    }

    // ---------- 进层、结算 ----------
    fn raid_snapshot(&mut self, vi: usize, fi: usize, phase: &str) {
        let v = &self.s.visitors[vi];
        if v.is_raid {
            let o = json!({ "type": "raid_snapshot", "party": v.party, "vid": v.id, "fi": fi, "phase": phase, "hp": v.hp, "sp": v.sp, "hpMax": v.hp_max, "spMax": v.sp_max });
            self.push_fx(o);
        }
    }
    fn enter_floor(&mut self, vi: usize, fi: usize) {
        self.raid_snapshot(vi, fi, "enter");
        let t = self.s.time;
        {
            let v = &mut self.s.visitors[vi];
            v.rx = Default::default();
            v.res_n = 0.0;
            v.mult_got = Default::default();
            v.entered = true;
            if v.t0.is_none() {
                v.t0 = Some(t);
            }
        }
        let ctx = Ctx::new(vi, fi, 1.0, Src::new("enter", 0));
        self.emit(
            "enter",
            Ev {
                v: Some(vi),
                ctx: Some(Rc::new(ctx)),
                ..Ev::at(fi)
            },
        );
        if self.s.floors[fi].remains > 0.0 {
            self.s.floors[fi].remains -= 1.0;
            let n = self.s.visitors[vi].hp_max * 0.1;
            self.harm(vi, n, None);
            let vid = self.s.visitors[vi].id;
            self.push_fx(json!({ "type": "remains", "fi": fi, "vid": vid }));
        }
        if !self.s.visitors[vi].done {
            self.run_acts(Unit::V(vi), fi, "enter", None);
        }
        self.check_end(vi, fi);
    }
    pub fn goal_tier(&self, rid: &str, kind: &str) -> f64 {
        let n = self
            .s
            .goals
            .get(rid)
            .and_then(|g| g.get(kind).copied())
            .map_or(0.0, |x| or(Some(x), 0.0));
        self.b()
            .goal_tiers
            .as_ref()
            .map_or(0.0, |t| t.iter().filter(|&&x| n >= x).count() as f64)
    }
    pub fn goal_bonus(&self, rid: &str) -> f64 {
        let mut t = 0.0;
        if let Some(g) = self.s.goals.get(rid) {
            for n in g.values() {
                t += self
                    .b()
                    .goal_tiers
                    .as_ref()
                    .map_or(0.0, |ts| ts.iter().filter(|&&x| *n >= x).count() as f64);
            }
        }
        t * self.b().goal_bonus
    }
    fn settle(&mut self, vi: usize, fi: usize) {
        if self.s.visitors[vi].done {
            return;
        }
        let b = self.b().clone_finish();
        let (dead, fled) = (self.is_dead(vi), self.is_fled(vi));
        let (mut end, fin) = {
            let v = &self.s.visitors[vi];
            if (dead && v.sp * 4.0 <= v.sp_max) || (fled && v.hp * 4.0 <= v.hp_max) {
                ("dual", b.0)
            } else if dead {
                ("dead", b.1)
            } else if fled {
                ("fled", b.2)
            } else {
                ("escaped", 0.0)
            }
        };
        if end != "escaped" && fi < self.s.floors.len() {
            self.s.visitors[vi].settling = Some(true);
            let items = self.s.floors[fi].items.clone();
            for (si, u) in items.iter().enumerate() {
                let Some(u) = *u else { continue };
                if self.item_ref(u).is_some()
                    && !self.s.visitors[vi]
                        .seen
                        .as_ref()
                        .is_some_and(|s| s.contains(&u))
                {
                    self.run_item(vi, fi, u, si, true, None, None);
                }
            }
            self.s.visitors[vi].settling = Some(false);
        }
        if end == "dual" {
            let db = self.db.clone();
            let gk = self.b().gold_k;
            for &ri in db
                .rx_by_on
                .get("finish")
                .map(|v| v.as_slice())
                .unwrap_or(&[])
            {
                let r = &db.c.reactions[ri];
                let v = &mut self.s.visitors[vi];
                v.base += round(v.bounty * or(r.base, 0.0) * gk);
                v.mult += or(r.mult, 0.0);
                let vid = v.id;
                self.push_fx(json!({ "type": "react", "fi": fi, "vid": vid, "rid": r.id, "mult": or(r.mult, 0.0) }));
            }
            if self.capture(vi) {
                end = "captured";
            }
        }
        let t = self.s.time;
        {
            let v = &mut self.s.visitors[vi];
            v.done = true;
            v.end = Some(end.into());
        }
        self.st(&format!("end:{end}"), 1.0);
        self.st(&format!("endfi:{end}:{fi}"), 1.0);
        let t0 = or(self.s.visitors[vi].t0, t);
        self.st("life", t - t0);
        let mut gained = 0.0;
        if end != "escaped" {
            let bl = self.b();
            let v = &self.s.visitors[vi];
            let cross = 1.0 + bl.cross_rx_step * min(bl.cross_rx_cap, or(Some(v.rx_tot), 0.0));
            let full = max(
                1.0,
                round(
                    (v.bounty + v.base)
                        * (1.0 + v.mult)
                        * cross
                        * fin
                        * (1.0 + self.goal_bonus(&v.region))
                        * self.magic_mult(),
                ),
            );
            let (bounty, base, multsum, is_raid) = (v.bounty, v.base, v.mult, v.is_raid);
            self.st("inc:bounty", bounty);
            self.st("inc:base", base);
            self.st("inc:multsum", multsum);
            self.st("inc:cross", cross);
            self.st("inc:fin", fin);
            self.st("inc:n", 1.0);
            self.st("inc:full", full);
            gained = if is_raid {
                full
            } else {
                max(1.0, round(full * self.b().party_hold_k))
            };
            self.s.visitors[vi].held = Some(full - gained);
            self.s.magic += gained;
            self.s.total_magic += gained;
            self.s.recent.push(crate::state::Recent { t, m: gained });
            let credit = self.s.visitors[vi].credit.clone();
            let mut sp: Vec<String> = vec![];
            for c in &credit {
                let (k, u) = c.split_once(':').unwrap();
                if k == "mob" {
                    let u: Uid = u.parse().unwrap_or(0);
                    if let Some(m) = self.mob_ref(u) {
                        let o = self.own_mob(m);
                        let (oid, ou) = (o.id.clone(), o.uid);
                        if !sp.contains(&oid) {
                            sp.push(oid);
                            self.rec_add(Who::Mob(ou), "part", 1.0);
                        }
                    }
                }
            }
            let share = if credit.is_empty() {
                0.0
            } else {
                gained / credit.len() as f64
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
                    *e = round(or(Some(*e), 0.0) + share);
                }
            }
            let (rid, kind) = (
                self.s.visitors[vi].region.clone(),
                self.s.visitors[vi].kind.clone(),
            );
            let before = self.goal_tier(&rid, &kind);
            *self
                .s
                .goals
                .entry(rid.clone())
                .or_default()
                .entry(kind.clone())
                .or_insert(0.0) += 1.0;
            if self.goal_tier(&rid, &kind) > before {
                self.push_fx(
                    json!({ "type": "goal", "region": rid, "kind": kind, "tier": before + 1.0 }),
                );
            }
            if fled {
                self.s.flees += 1.0;
            } else {
                self.s.kills += 1.0;
            }
            if fi < self.s.floors.len() {
                if dead && self.floor_has(fi, "remains") {
                    let f = &mut self.s.floors[fi];
                    f.remains = min(3.0, f.remains + 1.0);
                }
                for u in self.s.floors[fi].items.clone().into_iter().flatten() {
                    let Some(it) = self.item_ref(u) else { continue };
                    if let Some(g) = &self.db.item(&it.id).grow {
                        if (g.on == "dead" && dead) || (g.on == "fled" && fled) {
                            let gv = g.v;
                            let it = self.item_mut(u).unwrap();
                            it.bonus = r2(or(Some(it.bonus), 0.0) + gv);
                        }
                    }
                }
            }
        } else {
            self.s.escapes += 1.0;
        }
        self.s.visitors[vi].gained = gained;
        self.raid_snapshot(vi, fi, if end == "escaped" { "pass" } else { "stop" });
        let v = &self.s.visitors[vi];
        let o = json!({ "type": "settle", "fi": fi, "vid": v.id, "kind": v.kind, "end": end, "gained": gained, "raid": v.is_raid, "mult": r2((1.0 + v.mult) * fin) });
        self.push_fx(o);
        if end != "escaped" {
            self.emit(
                if dead { "down" } else { "flee" },
                Ev {
                    v: Some(vi),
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
            .is_some_and(|r| !r.is_empty() && self.s.open.contains(r))
    }
    pub fn leader_open(&self) -> bool {
        self.b()
            .leader_unlock
            .as_ref()
            .is_some_and(|r| !r.is_empty() && self.s.open.contains(r))
    }
    pub fn jail_cap(&self) -> f64 {
        if self.capture_open() {
            or(self.b().jail_cap, 1.0) + self.rune_lv("jail")
        } else {
            0.0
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
        let n = self.s.jail.get_or_insert_with(Vec::new).len() as f64;
        if n >= self.jail_cap() {
            self.st("jail_full", 1.0);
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
                    .and_then(|l| l.get(self.region_idx(&v.region) as usize).copied()),
                1.0,
            )
        } else {
            0.0
        };
        let ilvl = self.ilvl_at(Some(&v.region), v.is_raid);
        let id = self.s.uid_seq;
        self.s.uid_seq += 1;
        let e = crate::state::Captive {
            id,
            visitor_id: v.id,
            kind: v.kind.clone(),
            rar: or(Some(v.rar), 0.0),
            nm: v.nm,
            ilvl,
            bounty: v.bounty,
            region: v.region.clone(),
            leader: hero,
            lv,
        };
        self.s.jail.as_mut().unwrap().push(e);
        self.st("capture", 1.0);
        self.push_fx(json!({ "type": "capture", "vid": v.id, "kind": v.kind, "rar": or(Some(v.rar), 0.0), "nm": v.nm, "leader": hero }));
        true
    }
    pub fn check_end(&mut self, vi: usize, fi: usize) {
        let (dead, fled) = (self.is_dead(vi), self.is_fled(vi));
        let v = &self.s.visitors[vi];
        if v.done || v.settling == Some(true) || (!dead && !fled) {
            return;
        }
        if fled
            && !dead
            && fi > 0
            && v.backed != Some(true)
            && fi < self.s.floors.len()
            && self.floor_has(fi, "backtrack")
        {
            self.raid_snapshot(vi, fi, "stop");
            let v = &mut self.s.visitors[vi];
            v.backed = Some(true);
            let now = round(v.sp_max * 0.3);
            v.fi = fi - 1;
            v.progress = 0.0;
            v.entered = false;
            v.state = "walk".into();
            v.fight_t = 0.0;
            let vid = v.id;
            self.put(vi, Pool::Sp, now);
            self.push_fx(json!({ "type": "backtrack", "fi": fi, "vid": vid }));
            return;
        }
        self.settle(vi, fi);
    }
}

trait Finish {
    fn clone_finish(&self) -> (f64, f64, f64);
}
impl Finish for crate::balance::Balance {
    fn clone_finish(&self) -> (f64, f64, f64) {
        (
            self.finish_dual_mult,
            self.finish_dead_mult,
            self.finish_fled_mult,
        )
    }
}

impl Game {
    // ---------- 战斗 ----------
    pub fn live_mobs(&self, fi: usize) -> Vec<Uid> {
        self.s.floors[fi]
            .mobs
            .iter()
            .flatten()
            .copied()
            .filter(|&u| self.mob_ref(u).is_some_and(|m| m.revive <= 0.0))
            .collect()
    }
    pub fn live_boss(&self, fi: usize) -> Option<Uid> {
        self.s.floors[fi]
            .boss
            .filter(|&b| self.boss_ref(b).is_some_and(|b| b.revive <= 0.0))
    }
    pub fn floor_clear(&self, fi: usize) -> bool {
        self.live_mobs(fi).is_empty() && self.live_boss(fi).is_none()
    }
    pub fn fighters(&self, fi: usize) -> Vec<usize> {
        (0..self.s.visitors.len())
            .filter(|&i| {
                let v = &self.s.visitors[i];
                !v.done && v.fi == fi && v.state == "fight"
            })
            .collect()
    }
    /// 嘲讽：对方优先打他。
    fn taunt_on(&self, u: Unit) -> bool {
        let kind = match u {
            Unit::V(i) => Some(self.s.visitors[i].kind.clone()),
            Unit::Mob(m) => self.mob_ref(m).and_then(|m| {
                self.db
                    .mob_ix
                    .get(&m.id)
                    .and_then(|&i| self.db.mobs[i].from.clone())
            }),
            Unit::Boss(b) => self.boss_ref(b).and_then(|b| {
                self.db
                    .mob_ix
                    .get(&b.id)
                    .and_then(|&i| self.db.mobs[i].from.clone())
            }),
        };
        kind.and_then(|k| self.db.kinds.get(&k).map(|&i| self.db.c.kinds[i].taunt))
            .unwrap_or(false)
    }
    pub fn front_visitor(&self, fi: usize) -> Option<usize> {
        let fs = self.fighters(fi);
        fs.iter()
            .copied()
            .find(|&i| self.taunt_on(Unit::V(i)))
            .or(fs.first().copied())
    }
    fn unit_id(&self, u: Unit) -> String {
        match u {
            Unit::V(i) => self.s.visitors[i].kind.clone(),
            Unit::Mob(m) => self.mob_ref(m).map(|m| m.id.clone()).unwrap_or_default(),
            Unit::Boss(b) => self.boss_ref(b).map(|b| b.id.clone()).unwrap_or_default(),
        }
    }
    /// JS 的 `BOSSES[o.id]`（我方那一边）。
    fn is_boss_unit(&self, u: Unit) -> bool {
        !matches!(u, Unit::V(_)) && self.db.bosses.contains_key(&self.unit_id(u))
    }
    fn kind_row<'a>(&self, db: &'a crate::game::Db, u: Unit) -> Option<&'a data::Kind> {
        match u {
            Unit::V(i) => Some(db.kind(&self.s.visitors[i].kind)),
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
            return db.boss(&self.unit_id(u)).act.iter().collect();
        }
        let Some(k) = self.kind_row(db, u) else {
            return vec![];
        };
        let r = match u {
            Unit::V(i) => or(Some(self.s.visitors[i].rar), 0.0),
            Unit::Mob(m) => self.own_mob(self.mob_ref(m).unwrap()).rar,
            Unit::Boss(_) => 0.0,
        };
        let mut out: Vec<&data::Act> = k.act.iter().collect();
        out.extend(k.innate.iter().take(r.max(0.0) as usize).flatten());
        out
    }
    fn unit_elem(&self, u: Unit) -> String {
        match u {
            Unit::V(i) => self
                .db
                .kind(&self.s.visitors[i].kind)
                .elem
                .clone()
                .unwrap_or_else(|| "blade".into()),
            _ if self.is_boss_unit(u) => self.db.boss(&self.unit_id(u)).elem.clone(),
            Unit::Mob(m) => {
                let o = self.own_mob(self.mob_ref(m).unwrap());
                self.db.mob(&o.id).elem.clone()
            }
            Unit::Boss(_) => unreachable!(),
        }
    }
    fn lord_of(&self, fi: usize) -> Option<&crate::state::Boss> {
        self.s
            .floors
            .get(fi)
            .and_then(|f| f.boss)
            .and_then(|b| self.boss_ref(b))
    }
    fn unit_atk(&self, u: Unit, fi: usize) -> f64 {
        match u {
            Unit::V(i) => self.s.visitors[i].atk,
            Unit::Boss(b) => self.boss_max(self.boss_ref(b).unwrap()).atk,
            Unit::Mob(m) => {
                self.mob_max(self.mob_ref(m).unwrap()).atk
                    * (1.0 + self.bt_k(self.lord_of(fi), "mob_atk"))
            }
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
    fn unit_hp(&self, u: Unit) -> f64 {
        match u {
            Unit::V(i) => self.s.visitors[i].hp,
            Unit::Mob(m) => self.mob_ref(m).map_or(f64::NAN, |m| m.hp),
            Unit::Boss(b) => self.boss_ref(b).map_or(f64::NAN, |b| b.hp),
        }
    }
    /// 稳定排序取生命最高的（同样高取前面的）。
    fn top_hp(&self, l: &[Unit]) -> Option<Unit> {
        let mut best: Option<Unit> = None;
        for &u in l {
            if best.is_none_or(|b| self.unit_hp(u) > self.unit_hp(b)) {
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
    fn max_hp_of(&self, u: Unit) -> f64 {
        match u {
            Unit::V(i) => self.s.visitors[i].hp_max,
            _ if self.is_boss_unit(u) => match u {
                Unit::Boss(b) => self.boss_max(self.boss_ref(b).unwrap()).hp,
                _ => f64::NAN,
            },
            Unit::Mob(m) => self.mob_max(self.mob_ref(m).unwrap()).hp,
            Unit::Boss(b) => self.boss_max(self.boss_ref(b).unwrap()).hp,
        }
    }
    fn haste(&mut self, u: Unit, t: f64, x: f64) {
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
    fn run_acts(&mut self, o: Unit, fi: usize, at: &str, only: Option<&data::Act>) {
        let db = self.db.clone();
        let list: Vec<&data::Act> = match only {
            Some(a) => vec![a],
            None => self.acts_of(&db, o),
        };
        let side_v = matches!(o, Unit::V(_));
        for a in list {
            if a.at != at {
                continue;
            }
            let atk = self.unit_atk(o, fi);
            let mut any = false;
            for tg in self.act_who(&a.who, o, fi) {
                if let Unit::V(i) = o {
                    if self.s.visitors[i].done {
                        continue;
                    }
                }
                for op in &a.do_ {
                    if let Some(h) = &op.hit {
                        let elem = if h == "own" {
                            self.unit_elem(o)
                        } else {
                            h.clone()
                        };
                        let n = atk * or(op.x, 1.0);
                        if tg == o {
                            continue;
                        }
                        if let Unit::V(by) = o {
                            let is_boss = self.is_boss_unit(tg);
                            self.hurt_ours(tg, n, &elem, is_boss, fi, by);
                        } else if let Unit::V(ti) = tg {
                            if !self.s.visitors[ti].done {
                                let kind = if self.is_boss_unit(o) { "boss" } else { "mob" };
                                let uid = match o {
                                    Unit::Mob(u) | Unit::Boss(u) => u,
                                    _ => 0,
                                };
                                let mut ctx = Ctx::new(ti, fi, 1.0, Src::new(kind, uid));
                                ctx.unit = Some(atk);
                                self.hit(&ctx, &elem, n);
                                self.check_end(ti, fi);
                            }
                        }
                        any = true;
                    } else if let Some(h) = &op.heal {
                        if h == "sp" {
                            if let Unit::V(ti) = tg {
                                let v = &self.s.visitors[ti];
                                if !v.done {
                                    let now = v.sp + round(v.sp_max * or(op.n, 0.1));
                                    self.put(ti, Pool::Sp, now);
                                    any = true;
                                }
                            }
                            continue;
                        }
                        let amt = round(match op.atk.filter(|&x| x != 0.0) {
                            Some(k) => atk * k,
                            None => self.max_hp_of(tg) * or(op.n, 0.1),
                        });
                        match tg {
                            Unit::V(ti) => {
                                if self.s.visitors[ti].done {
                                    continue;
                                }
                                let now = self.s.visitors[ti].hp + amt;
                                self.put(ti, Pool::Hp, now);
                                self.emit(
                                    "heal",
                                    Ev {
                                        v: Some(ti),
                                        ..Ev::at(fi)
                                    },
                                );
                            }
                            Unit::Mob(m) => {
                                let mx = self.max_hp_of(tg);
                                let m = self.mob_mut(m).unwrap();
                                if m.revive <= 0.0 {
                                    m.hp = min(mx, m.hp + amt);
                                }
                            }
                            Unit::Boss(b) => {
                                let mx = self.max_hp_of(tg);
                                let b = self.boss_mut(b).unwrap();
                                if b.revive <= 0.0 {
                                    b.hp = min(mx, b.hp + amt);
                                }
                            }
                        }
                        any = true;
                    } else if let Some(hs) = op.haste.filter(|&x| x != 0.0) {
                        self.haste(tg, or(op.s, 6.0), 1.0 + hs);
                        any = true;
                    } else if let (Some(sb), Unit::V(i)) = (op.self_burn.filter(|&x| x != 0.0), o) {
                        let p = self.pw();
                        self.add_stack(i, "burn", sb, p);
                    }
                }
            }
            if any {
                self.st(&format!("act:{}:{at}", if side_v { "v" } else { "o" }), 1.0);
                if let (Some(id), Unit::V(i)) = (&a.id, o) {
                    let vid = self.s.visitors[i].id;
                    self.push_fx(json!({ "type": "vskill", "fi": fi, "vid": vid, "id": id }));
                }
            }
        }
    }
    /// 每隔几秒的句子：本层有对手才计时。
    fn tick_acts(&mut self, o: Unit, fi: usize, dt: f64) {
        let db = self.db.clone();
        match o {
            Unit::V(i) => {
                let v = &mut self.s.visitors[i];
                if v.haste_t.is_some_and(|t| t > 0.0) {
                    v.haste_t = Some(v.haste_t.unwrap() - dt);
                }
            }
            Unit::Mob(m) => {
                let m = self.mob_mut(m).unwrap();
                if m.haste_t.is_some_and(|t| t > 0.0) {
                    m.haste_t = Some(m.haste_t.unwrap() - dt);
                }
            }
            Unit::Boss(b) => {
                let b = self.boss_mut(b).unwrap();
                if b.haste_t.is_some_and(|t| t > 0.0) {
                    b.haste_t = Some(b.haste_t.unwrap() - dt);
                }
            }
        }
        let list = self.acts_of(&db, o);
        for (i, a) in list.iter().enumerate() {
            if a.at != "every" {
                continue;
            }
            let s = nn(a.s, f64::NAN);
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
                let t = act_t.get(&key).copied().unwrap_or(s * 0.5) - dt;
                act_t.insert(key.clone(), t);
                if t <= 0.0 {
                    act_t.insert(key, t + s);
                }
                t
            };
            if t <= 0.0 {
                self.run_acts(o, fi, "every", Some(a));
            }
        }
    }
    fn aspd_of(haste_t: Option<f64>, haste_x: Option<f64>, base: f64) -> f64 {
        if haste_t.is_some_and(|t| t > 0.0) {
            base / or(haste_x, 1.0)
        } else {
            base
        }
    }
    /// 我方挨打：护甲减物理伤害，抗性减半；倒下后计复活。
    fn hurt_ours(&mut self, tgt: Unit, n: f64, elem: &str, is_boss: bool, fi: usize, by: usize) {
        let rev = match tgt {
            Unit::Mob(m) => self.mob_ref(m).map(|m| m.revive),
            Unit::Boss(b) => self.boss_ref(b).map(|b| b.revive),
            Unit::V(_) => None,
        };
        if rev.is_none_or(|r| r > 0.0) {
            return;
        }
        let db = self.db.clone();
        let (armor, traits): (Option<f64>, &Vec<String>) = if is_boss {
            let d = db.boss(&self.unit_id(tgt));
            (d.armor, &d.traits)
        } else {
            let o = self.own_mob(
                self.mob_ref(match tgt {
                    Unit::Mob(m) => m,
                    _ => unreachable!(),
                })
                .unwrap(),
            );
            let d = db.mob(&o.id);
            (d.armor, &d.traits)
        };
        let mut n = n;
        if elem == "blade" {
            n *= 1.0 - or(Some(at(&self.b().armor_pct, or(armor, 0.0))), 0.0);
        }
        if traits.iter().any(|t| t.strip_prefix("res_") == Some(elem)) {
            n *= 0.5;
        }
        let dmg = max(1.0, round(n));
        let hp = match tgt {
            Unit::Mob(m) => {
                let m = self.mob_mut(m).unwrap();
                m.hp -= dmg;
                m.hp
            }
            Unit::Boss(b) => {
                let b = self.boss_mut(b).unwrap();
                b.hp -= dmg;
                b.hp
            }
            Unit::V(_) => unreachable!(),
        };
        if hp > 0.0 {
            return;
        }
        let rm = pow(self.b().revive_lord_step, self.rune_lv("legion_hp"));
        let (uid, revive) = match tgt {
            Unit::Boss(b) => {
                let bb = self.boss_ref(b).unwrap();
                (
                    b,
                    self.b().boss_revive_s * rm * max(0.2, 1.0 - self.bt_k(Some(bb), "revive")),
                )
            }
            Unit::Mob(m) => {
                let mm = self.mob_ref(m).unwrap();
                let o = self.own_mob(mm);
                let fr = self
                    .form_of(&db, &o.id)
                    .and_then(|f| f.revive)
                    .filter(|&x| x != 0.0);
                let k = fr.unwrap_or_else(|| or(db.mob(&mm.id).revive, 1.0));
                (
                    m,
                    self.b().mob_revive_s
                        * rm
                        * k
                        * max(0.2, 1.0 - self.bt_k(self.lord_of(fi), "mob_revive")),
                )
            }
            Unit::V(_) => unreachable!(),
        };
        match tgt {
            Unit::Mob(m) => {
                let m = self.mob_mut(m).unwrap();
                m.hp = 0.0;
                m.revive = revive;
                m.revive_max = Some(revive);
            }
            Unit::Boss(b) => {
                let b = self.boss_mut(b).unwrap();
                b.hp = 0.0;
                b.revive = revive;
                b.revive_max = Some(revive);
            }
            Unit::V(_) => {}
        }
        self.st(if is_boss { "bossdown" } else { "mobdown" }, 1.0);
        self.push_fx(
            json!({ "type": if is_boss { "boss_down" } else { "mob_down" }, "fi": fi, "uid": uid }),
        );
        if !is_boss {
            self.emit(
                "mdown",
                Ev {
                    mob: Some(uid),
                    by: Some(by),
                    ..Ev::at(fi)
                },
            );
        }
        for o in self.ours_live(fi) {
            self.run_acts(o, fi, "ally_down", None);
        }
    }
    pub fn is_socket(&self, a: &crate::state::Affix) -> bool {
        a.innate != Some(true) && self.db.affix(&a.id).slot != "special"
    }
    fn mob_attack(&mut self, mu: Uid, fi: usize, echo: bool) {
        let db = self.db.clone();
        let m = self.mob_ref(mu).unwrap();
        let d = db.mob(&m.id);
        let mx = self.mob_max(m);
        let own = self.own_mob(m);
        let own_uid = own.uid;
        let own_affixes = own.affixes.clone();
        let aim = self
            .kind_row(&db, Unit::Mob(own_uid))
            .and_then(|k| k.aim.clone());
        let v = if aim.as_deref() == Some("top") {
            let fs: Vec<Unit> = self.fighters(fi).into_iter().map(Unit::V).collect();
            self.top_hp(&fs).map(|u| match u {
                Unit::V(i) => i,
                _ => unreachable!(),
            })
        } else {
            self.front_visitor(fi)
        };
        let Some(vi) = v else { return };
        self.mob_mut(mu).unwrap().hits += 1.0;
        let n = mx.atk * (1.0 + self.bt_k(self.lord_of(fi), "mob_atk"));
        let src = Src::new("mob", mu);
        let mut sc = 1.0;
        sc *= self.cond_sc(vi, fi, &own_affixes);
        let mut ctx = Ctx::new(vi, fi, sc, src.clone());
        ctx.unit = Some(n);
        self.hit(&ctx, &d.elem, n);
        if self.is_dead(vi) && self.s.visitors[vi].kill_by.is_none_or(|k| k == 0) {
            self.s.visitors[vi].kill_by = Some(mu);
            self.rec_add(Who::Mob(own_uid), "kill", 1.0);
        }
        let gk = self.b().mob_glyph_k;
        for a in &own_affixes {
            let aa = db.affix(&a.id);
            if aa.slot == "do" && !self.s.visitors[vi].done {
                let h = aa
                    .op
                    .as_ref()
                    .and_then(|o| o.hit.clone())
                    .unwrap_or_default();
                let mut c = Ctx::new(vi, fi, sc, src.clone());
                c.unit = Some(n * gk);
                c.gsc = Some(sc);
                let k = if is_money(&h) { 1.0 } else { n * gk };
                self.hit(&c, &h, a.v * k);
            }
        }
        if let Some(sp) = own_affixes.iter().find(|a| a.id == "splash") {
            for oi in self.fighters(fi) {
                if oi != vi && !self.s.visitors[oi].done {
                    let mut c = Ctx::new(oi, fi, sc * sp.v, src.clone());
                    c.unit = Some(n);
                    self.hit(&c, &d.elem, n);
                }
            }
        }
        let hits = self.mob_ref(mu).unwrap().hits;
        let nth = self
            .mob_says(&db, mu)
            .iter()
            .any(|x| x.at == "strike" && x.nth.is_some_and(|k| k != 0.0 && hits % k == 0.0));
        let vid = self.s.visitors[vi].id;
        self.push_fx(json!({ "type": "mob_atk", "fi": fi, "uid": mu, "vid": vid, "skill": if nth { Some(d.skill.id.clone()) } else { None } }));
        self.emit(
            "strike",
            Ev {
                v: Some(vi),
                mob: Some(mu),
                ..Ev::at(fi)
            },
        );
        self.run_acts(Unit::Mob(mu), fi, "strike", None);
        let nth_k = nn(self.b().syn_ally_nth, 3.0);
        if self.unlocked("syn_ally")
            && !echo
            && own_affixes.iter().any(|a| self.is_socket(a))
            && hits % nth_k == 0.0
            && !self.s.visitors[vi].done
        {
            let mates: Vec<Uid> = self.s.floors[fi]
                .mobs
                .iter()
                .flatten()
                .copied()
                .filter(|&u| u != mu && self.mob_ref(u).is_some_and(|o| o.revive <= 0.0))
                .collect();
            if !mates.is_empty() {
                let o = mates[self.below(mates.len())];
                self.st("syn:ally", 1.0);
                self.push_fx(json!({ "type": "ally_echo", "fi": fi, "uid": mu, "to": o }));
                self.mob_attack(o, fi, true);
            }
        }
        self.check_end(vi, fi);
    }
    fn boss_attack(&mut self, bu: Uid, fi: usize) {
        let Some(vi) = self.front_visitor(fi) else {
            return;
        };
        let b = self.boss_ref(bu).unwrap();
        let elem = self.db.boss(&b.id).elem.clone();
        let atk = self.boss_max(b).atk;
        let mut ctx = Ctx::new(vi, fi, 1.0, Src::new("boss", bu));
        ctx.unit = Some(atk);
        self.hit(&ctx, &elem, atk);
        let vid = self.s.visitors[vi].id;
        self.push_fx(json!({ "type": "boss_atk", "fi": fi, "uid": bu, "vid": vid }));
        self.emit(
            "strike",
            Ev {
                v: Some(vi),
                boss: Some(bu),
                ..Ev::at(fi)
            },
        );
        self.check_end(vi, fi);
    }
    fn boss_skill(&mut self, bu: Uid, fi: usize) -> bool {
        if self.here(fi).is_empty() {
            return false;
        }
        self.emit(
            "cast",
            Ev {
                boss: Some(bu),
                ..Ev::at(fi)
            },
        );
        let id = self
            .db
            .boss(&self.boss_ref(bu).unwrap().id)
            .skill
            .id
            .clone();
        self.push_fx(json!({ "type": "boss_skill", "fi": fi, "uid": bu, "id": id }));
        true
    }
    fn visitor_attack(&mut self, vi: usize, fi: usize) {
        let ms = self.live_mobs(fi);
        let bs = self.live_boss(fi);
        let k = self.db.kind(&self.s.visitors[vi].kind);
        let tgt = if k.aim.as_deref() == Some("top") {
            let mut l: Vec<Unit> = ms.iter().map(|&u| Unit::Mob(u)).collect();
            l.extend(bs.map(Unit::Boss));
            self.top_hp(&l)
        } else {
            ms.iter()
                .copied()
                .map(Unit::Mob)
                .find(|&u| self.taunt_on(u))
                .or(ms.first().map(|&u| Unit::Mob(u)))
                .or(bs.map(Unit::Boss))
        };
        let Some(tgt) = tgt else { return };
        let is_boss = matches!(tgt, Unit::Boss(_));
        let n = self.s.visitors[vi].atk;
        let elem = k.elem.clone().unwrap_or_else(|| "blade".into());
        let (vid, uid) = (
            self.s.visitors[vi].id,
            match tgt {
                Unit::Mob(u) | Unit::Boss(u) => u,
                _ => 0,
            },
        );
        self.push_fx(
            json!({ "type": "v_atk", "fi": fi, "vid": vid, "uid": uid, "boss": is_boss, "n": n }),
        );
        self.hurt_ours(tgt, n, &elem, is_boss, fi, vi);
        self.run_acts(Unit::V(vi), fi, "strike", None);
    }
    fn move_on(&mut self, vi: usize) {
        let fi = self.s.visitors[vi].fi;
        self.emit(
            "leave",
            Ev {
                v: Some(vi),
                ..Ev::at(fi)
            },
        );
        let selfburn = fi < self.s.floors.len()
            && self.s.visitors[vi].st.n(tag::BURN) > 0.0
            && self.floor_has(fi, "selfburn");
        let purify = self.resisted(vi, "purify");
        let v = &mut self.s.visitors[vi];
        let st = &mut v.st;
        if st.n(tag::POISON) > 0.0 {
            st.set(tag::POISON, (st.n(tag::POISON) / 2.0).floor());
        }
        if selfburn {
            st.set(tag::BURN, min(8.0, st.n(tag::BURN) * 2.0));
        }
        if purify {
            st.set(tag::BURN, (st.n(tag::BURN) / 2.0).floor());
            st.set(tag::POISON, (st.n(tag::POISON) / 2.0).floor());
        }
        if v.rx_n > 0.0 {
            v.trig += 1.0;
        }
        v.st.page(&self.db.pages);
        v.rx_n = 0.0;
        if v.fi + 1 >= self.s.floors.len() {
            self.settle(vi, fi);
            let vid = self.s.visitors[vi].id;
            self.push_fx(json!({ "type": "escape", "vid": vid }));
            return;
        }
        self.raid_snapshot(vi, fi, "pass");
        let v = &mut self.s.visitors[vi];
        v.fi += 1;
        v.progress = 0.0;
        v.entered = false;
        v.state = "walk".into();
        v.fight_t = 0.0;
        let (vid, nfi) = (v.id, v.fi);
        self.push_fx(json!({ "type": "down", "vid": vid, "fi": nfi }));
    }

    pub fn tick_floor(&mut self, fi: usize, dt: f64) {
        let db = self.db.clone();
        let fb2 = self.live_boss(fi).and_then(|b| {
            let b = self.boss_ref(b).unwrap();
            (Self::bt_lv(Some(b), "skill2") > 0.0).then(|| &db.boss(&b.id).skill2)
        });
        let rv = or(fb2.and_then(|s| s.revive_x), 1.0);
        let fa = or(fb2.and_then(|s| s.aspd_x), 1.0);
        let lord = self.s.floors[fi]
            .boss
            .filter(|&b| self.boss_ref(b).is_some());
        for u in self.s.floors[fi].mobs.clone().into_iter().flatten() {
            let Some(m) = self.mob_mut(u) else { continue };
            m.floor_aspd_x = Some(fa);
            if m.revive > 0.0 {
                m.revive -= dt * rv;
                if m.revive <= 0.0 {
                    m.revive = 0.0;
                    let hp = self.mob_max(self.mob_ref(u).unwrap()).hp;
                    self.mob_mut(u).unwrap().hp = hp;
                    self.push_fx(json!({ "type": "revive", "fi": fi, "uid": u }));
                    self.emit(
                        "rise",
                        Ev {
                            mob: Some(u),
                            ..Ev::at(fi)
                        },
                    );
                    self.run_acts(Unit::Mob(u), fi, "enter", None);
                }
            }
        }
        let m_reg = or(self.b().mob_regen, 0.0)
            + self.bt_k(lord.and_then(|b| self.boss_ref(b)), "mob_regen");
        for u in self.s.floors[fi].mobs.clone().into_iter().flatten() {
            let Some(m) = self.mob_ref(u) else { continue };
            if m.revive <= 0.0 {
                let mx = self.mob_max(m).hp;
                let m = self.mob_mut(u).unwrap();
                if m.hp < mx {
                    m.hp = min(mx, m.hp + mx * m_reg * dt);
                }
            }
        }
        if let Some(bu) = lord {
            let b = self.boss_ref(bu).unwrap();
            if b.revive <= 0.0 {
                let mx = self.boss_max(b).hp;
                let k = or(self.b().boss_regen, 0.0) + self.bt_k(Some(b), "regen");
                let b = self.boss_mut(bu).unwrap();
                if b.hp < mx {
                    b.hp = min(mx, b.hp + mx * k * dt);
                }
            }
            let b = self.boss_mut(bu).unwrap();
            if b.revive > 0.0 {
                b.revive -= dt;
                if b.revive <= 0.0 {
                    b.revive = 0.0;
                    let hp = self.boss_max(self.boss_ref(bu).unwrap()).hp;
                    self.boss_mut(bu).unwrap().hp = hp;
                    self.push_fx(json!({ "type": "revive", "fi": fi, "uid": bu, "boss": true }));
                }
            }
        }
        let vs: Vec<usize> = (0..self.s.visitors.len())
            .filter(|&i| !self.s.visitors[i].done && self.s.visitors[i].fi == fi)
            .collect();
        if vs.is_empty() {
            if let Some(bu) = lord {
                self.boss_mut(bu).unwrap().exposed = Some(false);
            }
            return;
        }
        self.item_timers(fi, dt);
        if let Some(bu) = lord {
            if self.boss_ref(bu).unwrap().revive <= 0.0 {
                let b = self.boss_mut(bu).unwrap();
                b.cd -= dt;
                if b.cd <= 0.0 {
                    let cd = if self.boss_skill(bu, fi) {
                        self.boss_max(self.boss_ref(bu).unwrap()).cd
                    } else {
                        1.0
                    };
                    self.boss_mut(bu).unwrap().cd = cd;
                }
            }
        }
        let exposed = lord.is_some_and(|bu| self.boss_ref(bu).unwrap().revive <= 0.0)
            && self.live_mobs(fi).is_empty()
            && !self.fighters(fi).is_empty();
        if exposed {
            let bu = lord.unwrap();
            if self.boss_ref(bu).unwrap().exposed != Some(true) {
                self.boss_mut(bu).unwrap().exposed = Some(true);
                let b = self.boss_ref(bu).unwrap();
                if let Some(es) = db.boss(&b.id).enter_sp.filter(|&x| x != 0.0) {
                    let pw = self.boss_max(b).pow;
                    for vi in self.fighters(fi) {
                        let n = self.s.visitors[vi].sp_max * es * pw;
                        self.scare(vi, n);
                        self.check_end(vi, fi);
                    }
                }
                self.push_fx(json!({ "type": "boss_enter", "fi": fi, "uid": bu }));
                self.emit(
                    "boss",
                    Ev {
                        boss: Some(bu),
                        ..Ev::at(fi)
                    },
                );
            }
            let b = self.boss_mut(bu).unwrap();
            b.atk_t -= dt;
            if b.atk_t <= 0.0 {
                let b = self.boss_ref(bu).unwrap();
                let a = Self::aspd_of(b.haste_t, b.haste_x, self.boss_max(b).aspd);
                self.boss_mut(bu).unwrap().atk_t = a;
                self.boss_attack(bu, fi);
            }
        } else if let Some(bu) = lord {
            self.boss_mut(bu).unwrap().exposed = Some(false);
        }
        if let Some(bu) = lord {
            if self.boss_ref(bu).unwrap().revive <= 0.0 {
                self.tick_acts(Unit::Boss(bu), fi, dt);
            }
        }
        for mu in self.live_mobs(fi) {
            self.tick_acts(Unit::Mob(mu), fi, dt);
            let m = self.mob_mut(mu).unwrap();
            m.atk_t -= dt;
            if m.atk_t <= 0.0 {
                let m = self.mob_ref(mu).unwrap();
                let a = Self::aspd_of(m.haste_t, m.haste_x, self.mob_max(m).aspd);
                self.mob_mut(mu).unwrap().atk_t = a;
                self.mob_attack(mu, fi, false);
            }
        }
        let (walk_s, tick_s, dot_k) = (self.b().walk_s, self.b().tick_s, self.b().dot_k);
        for vi in vs {
            if self.s.visitors[vi].done {
                continue;
            }
            if self.s.visitors[vi].state == "walk" {
                let v = &mut self.s.visitors[vi];
                v.progress += dt / walk_s;
                if !v.entered && v.progress >= 0.35 {
                    self.enter_floor(vi, fi);
                }
                let v = &mut self.s.visitors[vi];
                if !v.done && v.progress >= 1.0 {
                    v.progress = 1.0;
                    v.state = "fight".into();
                }
                continue;
            }
            self.s.visitors[vi].fight_t += dt;
            self.tick_acts(Unit::V(vi), fi, dt);
            if self.s.visitors[vi].done {
                continue;
            }
            self.s.visitors[vi].tick_t -= dt;
            if self.s.visitors[vi].tick_t <= 0.0 {
                self.s.visitors[vi].tick_t += tick_s;
                let pw = self.pw();
                let rp = if self.resisted(vi, "res_poison") {
                    0.5
                } else {
                    1.0
                };
                let rf = if self.resisted(vi, "res_fire") {
                    0.5
                } else {
                    1.0
                };
                let v = &self.s.visitors[vi];
                let (poison, burn) = (v.st.n(tag::POISON), v.st.n(tag::BURN));
                let dot = poison + burn;
                if dot > 0.0 {
                    let dp = v.dp.as_ref();
                    let dpp = or(dp.and_then(|d| d.get("poison").copied()), pw);
                    let dpb = or(dp.and_then(|d| d.get("burn").copied()), pw);
                    let dd = max(1.0, round((poison * dpp * rp + burn * dpb * rf) * dot_k));
                    let key = if poison != 0.0 {
                        "dmg:dot:poison"
                    } else {
                        "dmg:dot:burn"
                    };
                    let shown = min(v.hp, dd);
                    self.st(key, shown);
                    let now = self.s.visitors[vi].hp - dd;
                    self.put(vi, Pool::Hp, now);
                    self.s.visitors[vi].st.flag(tag::HURT, true);
                }
                self.check_end(vi, fi);
                if self.s.visitors[vi].done {
                    continue;
                }
            }
            if self.floor_clear(fi) {
                self.move_on(vi);
                continue;
            }
            let v = &mut self.s.visitors[vi];
            v.atk_t -= dt;
            if v.atk_t <= 0.0 {
                v.atk_t = Self::aspd_of(v.haste_t, v.haste_x, v.aspd);
                self.visitor_attack(vi, fi);
            }
        }
    }

    /// 城主技能：冷却好了，打本层人最多的那层。
    pub fn cast_skills(&mut self, dt: f64) {
        let db = self.db.clone();
        for i in 0..self.s.slots.len() {
            let Some(id) = self.s.slots[i].clone() else {
                continue;
            };
            let cd = self.s.skill_cd.get(i).copied().unwrap_or(0.0) - dt;
            if self.s.skill_cd.len() <= i {
                self.s.skill_cd.resize(i + 1, 0.0);
            }
            self.s.skill_cd[i] = cd;
            if cd > 0.0 {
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
                self.s.skill_cd[i] = 0.0;
                continue;
            };
            let d = &db.c.skills[db.skills[&id]];
            for vi in self.here(best) {
                let mut ctx = Ctx::new(vi, best, 1.0, Src::new("skill", 0));
                ctx.unit = Some(self.pw());
                self.run_fx(&ctx, &d.fx);
                self.check_end(vi, best);
            }
            self.s.skill_cd[i] = d.cd;
            self.push_fx(json!({ "type": "cast", "fi": best, "id": id, "slot": i }));
            for fi in 0..self.s.floors.len() {
                if fi == best || !self.floor_has(fi, "mirror") {
                    continue;
                }
                let here = self.here(fi);
                if here.is_empty() {
                    continue;
                }
                for vi in here {
                    let mut ctx = Ctx::new(vi, fi, 1.0, Src::new("skill", 0));
                    ctx.unit = Some(self.pw());
                    self.run_fx(&ctx, &d.fx);
                    self.check_end(vi, fi);
                }
                self.push_fx(
                    json!({ "type": "cast", "fi": fi, "id": id, "slot": i, "mirror": true }),
                );
            }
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
