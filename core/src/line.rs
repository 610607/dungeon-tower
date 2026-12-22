//! 道具和部下：固有效果 + 词条句（docs/design/73-target-slot.md）。每句三个位置：时机、目标、效果。
//! 作用在谁身上由目标位定；同一串连锁里一句最多发动一次。

use crate::fight::{Ctx, Ev, Tg, Unit, Who};
use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::id::{Id, IdMapExt};
use crate::state::{tag, Line, Slot, Uid};
use crate::util::{max, min, nn, or, round};
use serde_json::json;
use std::rc::Rc;

/// 一个位置读成什么。
enum Read<'a> {
    None,
    Rune(&'a crate::data::Affix, Fx),
    Rare(&'a crate::data::RareDef, Fx),
}

impl Game {
    fn read<'a>(&'a self, s: &Slot, pos: usize) -> Read<'a> {
        let (id, v, rare) = s.eff(pos);
        if id == "" || id == "pulse" {
            return Read::None;
        }
        if rare {
            return match self.db.rare(id) {
                Some(r) => Read::Rare(r, v),
                None => Read::None,
            };
        }
        match self.db.affix_ix.at(id) {
            Some(&i) => Read::Rune(&self.db.c.affixes[i], v),
            None => Read::None,
        }
    }
    /// 符文的阶：效果的底数乘这个。
    pub fn tier_k(&self, t: Fx) -> Fx {
        Fx::ONE + (or(Some(t), Fx::ONE) - Fx::ONE) * or(self.b().tier_step, fx(0.25))
    }
    pub(crate) fn lines_of(&self, w: Who) -> Vec<Line> {
        match w {
            Who::V(i) => self.s.visitors[i].lines.clone(),
            Who::Item(u) => self
                .item_ref(u)
                .map(|x| x.lines.clone())
                .unwrap_or_default(),
            Who::Mob(u) => self
                .mob_ref(u)
                .map(|m| self.own_mob(m).lines.clone())
                .unwrap_or_default(),
            _ => vec![],
        }
    }
    /// 词条句的规模：道具按装备，部下按攻击 × `mob_glyph_k`。
    fn line_ctx(&self, w: Who, fi: usize) -> Ctx {
        let mut c = self.speaker_ctx(w, fi, None);
        if matches!(w, Who::Mob(_) | Who::V(_)) {
            c.pow *= self.b().mob_glyph_k;
        }
        c
    }
    /// 目标位现在选谁：盖着的符文或默认值，查不到（旧数据）按“触发的单位”。
    fn aim_of(&self, line: &Line) -> crate::data::Aim {
        let id = line.aim.eff(1).0;
        self.db
            .c
            .aims
            .iter()
            .find(|a| a.id == id)
            .or(self.db.c.aims.first())
            .cloned()
            .unwrap_or_default()
    }
    /// 按目标选出这一句作用在哪些单位上。`trig` 是触发的单位。选不出就是空的，这一句不发动。
    /// “冒险者”对守方是来客；说话的是来客时换成守方。
    fn aim_units(
        &mut self,
        w: Who,
        a: &crate::data::Aim,
        trig: Option<Unit>,
        fi: usize,
    ) -> Vec<Unit> {
        let foes: Vec<Unit> = if matches!(w, Who::V(_)) {
            self.ours_live(fi)
        } else {
            self.here(fi).into_iter().map(Unit::V).collect()
        };
        let foes: Vec<Unit> = foes.into_iter().filter(|&u| self.alive(u)).collect();
        let tag = a.tag.and_then(|t| tag::of(&t));
        let has = |g: &Game, u: Unit, t: u32| g.layers(u, t) > Fx::ZERO;
        let states: Vec<u32> = self.db.state_tags.iter().map(|x| x.0).collect();
        match a.op.as_str() {
            "any" => {
                let mut pool = self.units_on(fi);
                pool.retain(|&u| self.alive(u));
                self.draw(pool, or(a.n, Fx::ONE).to_usize())
            }
            "last" => {
                let key = self.s.floors[fi].last_atk;
                let hit = self
                    .units_on(fi)
                    .into_iter()
                    .find(|&u| self.alive(u) && key == Some(self.unit_key(u)));
                match hit {
                    Some(u) => vec![u],
                    None => self.any_unit(fi),
                }
            }
            "foe" => self.draw(foes, 1),
            "top" => {
                let t = tag.unwrap_or(tag::HURT);
                self.lowest(&foes, |g, u| {
                    has(g, u, t).then(|| Fx::ZERO - g.layers(u, t))
                })
            }
            "low_hp" => self.lowest(&foes, |g, u| Some(g.hp_part(u))),
            // 守方没有士气和开门进度，按生命比例
            "low_sp" => self.lowest(&foes, |g, u| match u {
                Unit::V(i) => {
                    let v = &g.s.visitors[i];
                    Some(v.sp / max(Fx::ONE, v.sp_max))
                }
                _ => Some(g.hp_part(u)),
            }),
            "door" => self.lowest(&foes, |g, u| match u {
                Unit::V(i) => Some(Fx::ZERO - g.s.visitors[i].door),
                _ => Some(g.hp_part(u)),
            }),
            "all" => {
                let t = tag.unwrap_or(tag::HURT);
                foes.into_iter().filter(|&u| has(self, u, t)).collect()
            }
            "maimed" => foes
                .into_iter()
                .filter(|&u| self.hp_of(u) * fx(2.0) < self.hp_max_of(u))
                .collect(),
            "full" => foes
                .into_iter()
                .filter(|&u| {
                    states
                        .iter()
                        .any(|&t| tag::stacks(t) && self.layers(u, t) >= self.tag_max(t))
                })
                .collect(),
            "foes" => foes,
            "kinds" => {
                let need = or(a.n, fx(2.0)).to_usize();
                foes.into_iter()
                    .filter(|&u| {
                        states
                            .iter()
                            .filter(|&&t| t != tag::HURT && has(self, u, t))
                            .count()
                            >= need
                    })
                    .collect()
            }
            "foes_plus" => {
                let mut l = foes;
                l.extend(self.lowest(&l, |g, u| Some(g.hp_part(u))));
                l
            }
            // 触发的单位；已经不在了就随机一个
            _ => match trig.filter(|&u| self.alive(u)) {
                Some(u) => vec![u],
                None => self.any_unit(fi),
            },
        }
    }
    fn hp_part(&self, u: Unit) -> Fx {
        self.hp_of(u) / max(Fx::ONE, self.hp_max_of(u))
    }
    /// 读数最小的一个（一样小取前面的）；读不出数的不选。
    fn lowest(&self, l: &[Unit], read: impl Fn(&Game, Unit) -> Option<Fx>) -> Vec<Unit> {
        let mut best: Option<(Unit, Fx)> = None;
        for &u in l {
            if let Some(x) = read(self, u) {
                if best.is_none_or(|b| x < b.1) {
                    best = Some((u, x));
                }
            }
        }
        best.map(|b| b.0).into_iter().collect()
    }
    /// 随机取 `n` 个不重复的。
    fn draw(&mut self, mut pool: Vec<Unit>, n: usize) -> Vec<Unit> {
        let mut out = vec![];
        while out.len() < n && !pool.is_empty() {
            let i = self.below(pool.len());
            out.push(pool.swap_remove(i));
        }
        out
    }
    fn any_unit(&mut self, fi: usize) -> Vec<Unit> {
        let mut pool = self.units_on(fi);
        pool.retain(|&u| self.alive(u));
        self.draw(pool, 1)
    }
    pub(crate) fn unit_key(&self, u: Unit) -> (Id, Uid) {
        match u {
            Unit::V(i) => (id!("v"), self.s.visitors[i].id),
            Unit::Mob(m) => (id!("mob"), m),
            Unit::Boss(b) => (id!("boss"), b),
        }
    }
    /// 这一句对选出的目标发动。“视为……”只算一次，发生在第一个目标身上。
    fn fire_aimed(
        &mut self,
        w: Who,
        line: &Line,
        li: usize,
        trig: Option<Unit>,
        fi: usize,
        wt: Fx,
    ) {
        if line.do_.eff(0).0 == "" {
            return;
        }
        let aim = self.aim_of(line);
        let mut units = self.aim_units(w, &aim, trig, fi);
        if matches!(self.read(&line.do_, 0), Read::Rune(a, _) if a.fam != "state") {
            units.truncate(1);
        }
        let wt = wt * or(aim.w, Fx::ONE);
        for u in units {
            self.fire_line(w, line, li, u, fi, wt);
        }
    }
    /// 一句词条句在载体 c 上发生一次。
    fn fire_line(&mut self, w: Who, line: &Line, li: usize, c: Unit, fi: usize, wt: Fx) {
        self.fact_begin(|g| json!({ "type": "say", "via": "line", "fi": fi, "from": g.speaker(w), "k": li, "who": crate::trace::who(g, c) }));
        self.fire_line_in(w, line, c, fi, wt);
        self.fact_close_or_drop();
    }
    fn fire_line_in(&mut self, w: Who, line: &Line, c: Unit, fi: usize, wt: Fx) {
        if !self.alive(c) {
            return;
        }
        if let Who::V(i) = w {
            self.s.visitors[i].last_line = self.s.visitors[i].lines.iter().position(|l| l == line);
        }
        let mut ctx = self.line_ctx(w, fi);
        ctx.w = wt;
        let db = self.db.clone();
        // 同一句的特性只加成直接命中，模拟事件和状态层数不翻倍。
        let mut bonus = Fx::ZERO;
        if let Unit::V(i) = c {
            let v = &self.s.visitors[i];
            for slot in [&line.when, &line.aim, &line.do_] {
                let active = match slot.rune.as_ref().and_then(|r| r.talent) {
                    Some(0) => self.s.time - v.arrived < self.b().glyph_window,
                    Some(1) => v.st.n(tag::LADEN) >= fx(2.0),
                    Some(2) => self.hp_of(c) * fx(2.0) < self.hp_max_of(c),
                    _ => false,
                };
                if active {
                    bonus += self.b().glyph_bonus;
                }
            }
        }
        ctx.hit_bonus = Fx::ONE + bonus;
        match self.read(&line.do_, 0) {
            Read::None => return,
            Read::Rune(a, v) => {
                let n = or(a.n, Fx::ONE) * self.tier_k(v);
                if a.fam == "state" {
                    match (a.elem, tag::of(&a.id)) {
                        (Some(e), _) => self.hit(&ctx, c, e, n),
                        (None, Some(t)) => {
                            let k = max(Fx::ONE, round(n * ctx.w * ctx.cond));
                            self.gain(c, t, k, ctx.pow, fi);
                            self.credit_to(c, &ctx.src);
                        }
                        _ => {}
                    }
                } else {
                    // 视为发生了一次：只让监听它的句子触发、次数加一
                    let id = a.id;
                    self.emit(
                        id,
                        Ev {
                            u: Some(c),
                            as_if: true,
                            ..Ev::at(fi)
                        },
                    );
                }
            }
            Read::Rare(r, v) => {
                let r = r.clone();
                let k = self.tier_k(v);
                if r.sunder {
                    ctx.sunder = true;
                }
                if let Some(e) = r.elem {
                    self.hit(&ctx, c, e, or(r.n, Fx::ONE) * k);
                }
                if let Some(t) = r.tag.and_then(|t| tag::of(&t)) {
                    let n = max(Fx::ONE, round(or(r.n, Fx::ONE) * k * ctx.w * ctx.cond));
                    self.gain(c, t, n, ctx.pow, fi);
                    if r.keep {
                        if let Some(st) = self.st_mut(c) {
                            st.more.insert("keep".into(), json!(true));
                        }
                    }
                }
                // 翻倍 = 再获得同样多层：走引擎的获得入口，封顶、查反应、记事实都和别的增加一样
                if let Some(t) = r.mul.and_then(|t| tag::of(&t)) {
                    let cur = self.layers(c, t);
                    if cur > Fx::ZERO {
                        let dp = self.dp_of(c, t).unwrap_or(ctx.pow);
                        self.gain(c, t, cur, dp, fi);
                    }
                }
                if let Some(s) = r.stun {
                    self.stun(c, s);
                }
                if let (Some(bx), Unit::V(vi)) = (r.base_x, c) {
                    if self.once(vi, &ctx.src, "bx") {
                        let v = &mut self.s.visitors[vi];
                        v.base = round(v.base * bx);
                    }
                }
                self.credit_to(c, &ctx.src);
            }
        }
        let _ = db;
        let kind = ctx.src.kind;
        self.st(&format!("line:{kind}"), Fx::ONE);
    }
    /// 时机位听事件：状态符文是“有人获得它时”，事件符文是“发生时”，稀有默认值各有读法。
    pub(crate) fn lines_hear(&mut self, e: &Rc<Ev>, w: Who) {
        let lines = self.lines_of(w);
        if lines.is_empty() {
            return;
        }
        for (li, line) in lines.iter().enumerate() {
            let (hit, wt) = match self.read(&line.when, 2) {
                Read::None => continue,
                Read::Rune(a, _) => {
                    if a.fam == "state" {
                        (
                            e.ev == id!("apply") && e.tag == Some(a.id),
                            self.say_w_at("apply", false),
                        )
                    } else {
                        (e.ev == a.id, self.say_w_at(&a.id, false))
                    }
                }
                Read::Rare(r, _) => {
                    let ok = match r.at.as_deref() {
                        Some("cast") if r.lord => {
                            e.ev == id!("cast") && matches!(e.u, Some(Unit::Boss(_)))
                        }
                        Some(at) => e.ev == at,
                        None => false,
                    };
                    (ok, or(r.w, Fx::ONE))
                }
            };
            if !hit {
                continue;
            }
            // 同一串连锁里，一句最多发动一次（设计者 2026-12-22）
            let me = match w {
                Who::V(i) => (0, self.s.visitors[i].id),
                Who::Mob(u) => (1, self.own_uid(u)),
                Who::Item(u) => (2, u),
                _ => (3, 0),
            };
            if !self.line_used.take(1, (me.0, me.1, li as u8)) {
                continue;
            }
            self.fire_aimed(w, line, li, e.u, e.fi, wt);
        }
    }
    /// 时机位空着的句子：道具随固有效果出手，部下随攻击出手；“每第三次”记次数。
    fn lines_on_pulse(&mut self, w: Who, targets: &[Unit], fi: usize) {
        let lines = self.lines_of(w);
        for (li, line) in lines.iter().enumerate() {
            let rd = match self.read(&line.when, 2) {
                Read::None => (None, Fx::ONE),
                Read::Rare(r, _) if r.nth.is_some() => (Some(nn(r.nth, fx(3.0))), or(r.w, Fx::ONE)),
                _ => continue,
            };
            let wt = match rd {
                (None, wt) => wt,
                (Some(nth), wt) => {
                    let n = or(line.n, Fx::ZERO) + Fx::ONE;
                    self.set_line_n(w, li, n);
                    if n % nth != Fx::ZERO {
                        continue;
                    }
                    wt
                }
            };
            // 部下攻击时触发的单位是被攻击的那个；道具同时打很多个，没有单独的触发者
            let trig = match targets {
                [one] => Some(*one),
                _ => None,
            };
            self.fire_aimed(w, line, li, trig, fi, wt);
        }
    }
    fn set_line_n(&mut self, w: Who, li: usize, n: Fx) {
        let l = match w {
            Who::V(i) => self.s.visitors[i].lines.get_mut(li),
            Who::Item(u) => self.item_mut(u).and_then(|x| x.lines.get_mut(li)),
            Who::Mob(u) => {
                let own = self.own_uid(u);
                self.mob_mut(own).and_then(|m| m.lines.get_mut(li))
            }
            _ => None,
        };
        if let Some(l) = l {
            l.n = Some(n);
        }
    }
    pub(crate) fn lines_attack(&mut self, w: Who, target: Unit, fi: usize) {
        if self.alive(target) {
            self.lines_on_pulse(w, &[target], fi);
        }
    }

    /// 道具按冷却对本层所有单位出手（不分敌我）；警觉的冒险者在场时前几件不出手。
    pub(crate) fn item_timers(&mut self, fi: usize, dt: Fx) {
        let db = self.db.clone();
        let here = self.here(fi);
        let skip = self.stripped(fi);
        let items = self.s.floors[fi].items.clone();
        for (si, u) in items.iter().enumerate() {
            let Some(u) = *u else { continue };
            let Some(it) = self.item_mut(u) else { continue };
            let c = it.cd_t.unwrap_or(Fx::ZERO);
            if c > Fx::ZERO {
                it.cd_t = Some(max(Fx::ZERO, c - dt));
                continue;
            }
            let id = it.id;
            let d = db.item(id);
            let pulses = d.fx.is_some()
                || it.lines.iter().any(
                    |l| matches!(l.when.eff(2), (id, _, rare) if id == "" || id == "pulse" || rare),
                );
            if !pulses || here.is_empty() || skip.contains(&si) {
                continue;
            }
            let cd = self.item_cd(&id);
            self.item_mut(u).unwrap().cd_t = Some(cd);
            let targets = self.units_on(fi);
            self.pulse_item(fi, si, u, &targets);
        }
    }
    /// 一件道具出手一次：固有效果打给 targets 里的每个单位，时机位空着的词条句按自己的目标打。
    pub(crate) fn pulse_item(&mut self, fi: usize, si: usize, u: Uid, targets: &[Unit]) {
        self.fact_begin(
            |_| json!({ "type": "say", "via": "pulse", "fi": fi, "from": { "item": u }, "si": si }),
        );
        self.pulse_item_in(fi, si, u, targets);
        self.fact_close_or_drop();
    }
    fn pulse_item_in(&mut self, fi: usize, si: usize, u: Uid, targets: &[Unit]) {
        let db = self.db.clone();
        let Some(it) = self.item_ref(u) else { return };
        let d = db.item(it.id);
        let ctx = self.speaker_ctx(Who::Item(u), fi, Some(si));
        if let Some(f) = &d.fx {
            for &t in targets {
                if self.alive(t) {
                    self.run_fx(&ctx, Tg::U(t), f);
                }
            }
        }
        let live: Vec<Unit> = targets.iter().copied().filter(|&t| self.alive(t)).collect();
        self.lines_on_pulse(Who::Item(u), &live, fi);
        self.item_mut(u).unwrap().trig += Fx::ONE;
        for &t in targets {
            if let Unit::V(vi) = t {
                self.s.visitors[vi]
                    .seen
                    .get_or_insert_with(Vec::new)
                    .push(u);
            }
        }
        self.push_fx(json!({ "type": "pulse", "fi": fi, "si": si, "uid": u }));
    }
    /// 幻象：本层道具对这个人再出手一次。
    pub(crate) fn items_again(&mut self, fi: usize, t: Unit) {
        let mut list = self.items_live(fi);
        // 倒序：从后往前。独奏：只出第一件，次数等于件数（独奏说了算）
        if self.lord_opt(fi, "again_solo").is_some() {
            list = list.first().map_or(vec![], |&x| vec![x; list.len()]);
        } else if self.lord_opt(fi, "again_rev").is_some() {
            list.reverse();
        }
        for (si, u) in list {
            if self.item_ref(u).is_some() && self.alive(t) {
                self.pulse_item(fi, si, u, &[t]);
            }
        }
        self.st("items_again", Fx::ONE);
    }
    /// 本层能出手的道具（格子下标、道具），从前往后。被拆掉的不算。
    pub(crate) fn items_live(&self, fi: usize) -> Vec<(usize, Uid)> {
        let skip = self.stripped(fi);
        self.s.floors[fi]
            .items
            .iter()
            .enumerate()
            .filter_map(|(si, u)| u.map(|u| (si, u)))
            .filter(|(si, u)| !skip.contains(si) && self.item_ref(*u).is_some())
            .collect()
    }
    /// 第一件道具对这个人出手几次。
    pub(crate) fn item_first(&mut self, fi: usize, t: Unit, n: Fx) {
        let Some(&(si, u)) = self.items_live(fi).first() else {
            return;
        };
        for _ in 0..n.to_i64().max(0) {
            if self.item_ref(u).is_some() && self.alive(t) {
                self.pulse_item(fi, si, u, &[t]);
            }
        }
    }
}

impl Game {
    /// 掉落时随机出词条句的默认值：句数按稀有度（line_n），效果和时机从道具或部下的池里抽，目标按稀有度抽，
    /// 有 rare_def_p 的机会换成这个位置的稀有默认值（06b）。
    pub fn roll_lines(&mut self, id: impl crate::id::Key + Copy, rar: Fx, mob: bool) -> Vec<Line> {
        let b = self.b();
        let ri = rar.to_i64().max(0) as usize;
        let n = b
            .line_n
            .as_ref()
            .and_then(|v| v.get(ri.min(v.len().saturating_sub(1))).copied())
            .unwrap_or(Fx::ONE)
            .to_i64()
            .max(0) as usize;
        let rp = nn(b.rare_def_p, Fx::ZERO);
        let pool = if mob {
            self.db.mob(id).pool.clone()
        } else {
            self.db.item(id).pool.clone()
        };
        let mut out = Vec::with_capacity(n);
        for _ in 0..n {
            let mut l = Line::default();
            l.aim.dv = Fx::ONE;
            l.aim.def = self.roll_aim(rar + Fx::ONE, Fx::MAX);
            for (pi, list, pos) in [(0usize, &pool.do_, "do"), (2, &pool.when, "when")] {
                let rares: Vec<Id> = pool
                    .rare
                    .iter()
                    .copied()
                    .filter(|r| self.db.rare(*r).is_some_and(|d| d.pos == pos))
                    .collect();
                let s = l.pos_mut(pi);
                s.dv = Fx::ONE;
                if !rares.is_empty() && self.rand() < rp {
                    s.def = rares[self.below(rares.len())];
                    s.rare = true;
                } else if !list.is_empty() {
                    s.def = list[self.below(list.len())];
                }
            }
            out.push(l);
        }
        out
    }
    /// 一句里开着几个位置（效果、目标、时机的顺序；按稀有度，line_open）。
    pub fn line_open(&self, rar: Fx) -> usize {
        let ri = rar.to_i64().max(0) as usize;
        self.b()
            .line_open
            .as_ref()
            .and_then(|v| v.get(ri.min(v.len().saturating_sub(1))).copied())
            .unwrap_or(Fx::ZERO)
            .to_i64()
            .max(0) as usize
    }
}

impl Game {
    /// 这一档的目标，先按选法分组，再选组里的状态，各组机会一样。`lv`：状态要到这个等级才出。
    fn pick_aim(&self, tier: Fx, lv: Fx, mut below: impl FnMut(usize) -> usize) -> Id {
        let top = self.db.c.aims.iter().map(|a| a.tier).fold(Fx::ONE, max);
        let tier = max(Fx::ONE, min(tier, top));
        let list: Vec<&crate::data::Aim> = self
            .db
            .c
            .aims
            .iter()
            .filter(|a| a.tier == tier)
            .filter(|a| {
                a.tag
                    .and_then(|t| self.db.affix_ix.at(t))
                    .is_none_or(|&i| or(self.db.c.affixes[i].lv, Fx::ONE) <= lv)
            })
            .collect();
        let mut ops: Vec<Id> = list.iter().map(|a| a.op).collect();
        ops.dedup();
        if ops.is_empty() {
            return Id::default();
        }
        let op = ops[below(ops.len())];
        let group: Vec<_> = list.into_iter().filter(|a| a.op == op).collect();
        group[below(group.len())].id
    }
    pub(crate) fn roll_aim(&mut self, tier: Fx, lv: Fx) -> Id {
        let mut r = std::mem::replace(&mut self.rng, engine::kernel::rng::Rng::new(0));
        let id = self.pick_aim(tier, lv, |n| r.below(n as u32) as usize);
        self.rng = r;
        id
    }
    /// 按编号固定的目标：同一个种子每次算出来都一样，读几次档都不变。
    pub(crate) fn seeded_aim(&self, tier: Fx, seed: u64) -> Id {
        let mut r = engine::kernel::rng::Rng::new(seed ^ 0x5eed_a137);
        self.pick_aim(tier, Fx::MAX, |n| r.below(n as u32) as usize)
    }
    /// 旧符文只有一个标签：时机和效果都读它，目标按编号补一个。补过的不再动。
    pub(crate) fn settle_glyph(&self, g: &mut crate::state::Glyph) {
        if g.when == "" {
            g.when = g.id;
        }
        if !self.db.c.aims.iter().any(|a| a.id == g.aim) {
            g.aim = self.seeded_aim(g.t, g.uid as u64);
        }
    }
    /// 旧词条句的加成换成目标，按装备编号和第几句固定。
    pub(crate) fn settle_lines(&self, lines: &mut [Line], uid: Uid, rar: Fx) {
        for (i, l) in lines.iter_mut().enumerate() {
            if !self.db.c.aims.iter().any(|a| a.id == l.aim.def) {
                l.aim.def = self.seeded_aim(rar + Fx::ONE, (uid as u64) << 8 | i as u64);
                l.aim.dv = Fx::ONE;
                l.aim.rare = false;
            }
            for p in 0..3 {
                if let Some(g) = &mut l.pos_mut(p).rune {
                    self.settle_glyph(g);
                }
            }
        }
    }
    /// 读档后把旧符文、旧词条句补齐。
    pub(crate) fn settle_all_lines(&mut self) {
        let mut s = std::mem::take(&mut self.s);
        s.glyphs.iter_mut().for_each(|g| self.settle_glyph(g));
        for x in &mut s.items {
            self.settle_lines(&mut x.lines, x.uid, x.rar);
        }
        for x in &mut s.mobs {
            self.settle_lines(&mut x.lines, x.uid, x.rar);
        }
        for x in s.jail.iter_mut().flatten() {
            self.settle_lines(&mut x.lines, x.id, x.rar);
        }
        for x in &mut s.visitors {
            self.settle_lines(&mut x.lines, x.id, x.rar);
        }
        self.s = s;
    }
}
