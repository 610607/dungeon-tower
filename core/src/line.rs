//! 道具和部下：固有效果 + 词条句（06b）。每句三个位置：时机、条件、做什么。
//! 句子作用在触发它的载体上；没有触发者（倒下的人已经不在了）就作用在本层所有单位上。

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
    fn read<'a>(&'a self, s: &Slot) -> Read<'a> {
        let (id, v, rare) = s.eff();
        if id == "" {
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
    /// 符文的阶：做什么位乘底数，条件位乘每层的增强。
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
    /// 条件位：状态符文按目标每层，事件符文按这一队发生过几次；稀有默认值各有读法。
    fn cond_bonus(&self, s: &Slot, c: Unit, fi: usize) -> Fx {
        match self.read(s) {
            Read::None => Fx::ZERO,
            Read::Rune(a, v) => {
                let k = or(a.k, fx(0.1)) * self.tier_k(v);
                if a.fam == "state" {
                    k * tag::of(&a.id).map_or(Fx::ZERO, |t| self.layers(c, t))
                } else {
                    k * min(self.b().event_cap, self.party_count(c, a.id, fi))
                }
            }
            Read::Rare(r, _) => {
                let k = or(r.k, fx(0.1));
                let n = if let Some(need) = r.need {
                    Fx::from(self.has_u(c, Some(&crate::data::Need::One(need))) as u8)
                } else if r.kinds {
                    let tags = self.db.state_tags.clone();
                    Fx::from(
                        tags.iter()
                            .filter(|&&(t, _)| t != tag::HURT && self.layers(c, t) > Fx::ZERO)
                            .count(),
                    )
                } else if let Some(d) = r.deep {
                    Fx::from((Fx::from(fi) >= d) as u8)
                } else if r.full {
                    let tags = self.db.state_tags.clone();
                    Fx::from(
                        tags.iter()
                            .any(|&(t, _)| tag::stacks(t) && self.layers(c, t) >= self.tag_max(t))
                            as u8,
                    )
                } else if r.downs {
                    min(self.b().down_cap, self.s.floors[fi].downs)
                } else {
                    Fx::ZERO
                };
                k * n
            }
        }
    }
    /// 这一队本次入侵这种事发生过几次（我方身上看本层在场的那几队，取最多的）。
    fn party_count(&self, c: Unit, ev: Id, fi: usize) -> Fx {
        let of = |pid: Uid| {
            self.s
                .parties
                .iter()
                .find(|p| p.id == pid)
                .and_then(|p| p.ev.get(&ev).copied())
                .unwrap_or(Fx::ZERO)
        };
        match c {
            Unit::V(vi) => of(self.s.visitors[vi].party),
            _ => self
                .here(fi)
                .into_iter()
                .map(|vi| of(self.s.visitors[vi].party))
                .fold(Fx::ZERO, max),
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
        ctx.cond = Fx::ONE + self.cond_bonus(&line.cond, c, fi);
        let db = self.db.clone();
        // 同一句的特性只加成直接命中，模拟事件和状态层数不翻倍。
        let mut bonus = Fx::ZERO;
        if let Unit::V(i) = c {
            let v = &self.s.visitors[i];
            for slot in [&line.when, &line.cond, &line.do_] {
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
        match self.read(&line.do_) {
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
            let (hit, wt) = match self.read(&line.when) {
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
            let carriers: Vec<Unit> = match e.u.filter(|&u| self.alive(u)) {
                Some(u) => vec![u],
                None => self.units_on(e.fi),
            };
            for c in carriers {
                self.fire_line(w, line, li, c, e.fi, wt);
            }
        }
    }
    /// 时机位空着的句子：道具随固有效果出手，部下随攻击出手；“每第三次”记次数。
    fn lines_on_pulse(&mut self, w: Who, targets: &[Unit], fi: usize) {
        let lines = self.lines_of(w);
        for (li, line) in lines.iter().enumerate() {
            let rd = match self.read(&line.when) {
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
            for &c in targets {
                self.fire_line(w, line, li, c, fi, wt);
            }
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
                || it
                    .lines
                    .iter()
                    .any(|l| l.when.eff().0 == "" || l.when.eff().2);
            if !pulses || here.is_empty() || skip.contains(&si) {
                continue;
            }
            let cd = self.item_cd(&id);
            self.item_mut(u).unwrap().cd_t = Some(cd);
            let targets = self.units_on(fi);
            self.pulse_item(fi, si, u, &targets);
        }
    }
    /// 一件道具出手一次：固有效果和时机位空着的词条句，打给 targets 里的每个单位。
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
    /// 掉落时随机出词条句的默认值：句数按稀有度（line_n），每个位置从道具或部下的池里抽，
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
            for (pi, list, pos) in [
                (0usize, &pool.do_, "do"),
                (1, &pool.cond, "cond"),
                (2, &pool.when, "when"),
            ] {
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
    /// 一句里开着几个位置（做什么、条件、时机的顺序；按稀有度，line_open）。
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
