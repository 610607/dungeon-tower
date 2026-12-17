//! 标签池：叠层、反应（两个标签在同一个载体上相遇就发生，对谁都一样，plan/pool_reactions.csv）。

use crate::data;
use crate::fight::{elem_tag, tag_elem, Ev, Unit};
use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::state::{tag, Uid};
use crate::trace::who;
use crate::util::{max, nn, or, round};
use engine::rules::pool::{self, Done, Host, How, Nest, Row, Table, When};
use engine::rules::ratio::Ratio;
use engine::rules::tags::Bag;
use serde_json::json;

impl Game {
    /// 层数上限（内容表 `max`，没写是 10；有无的是 1）。
    pub fn tag_max(&self, t: u32) -> Fx {
        if !tag::stacks(t) {
            return Fx::ONE;
        }
        self.db
            .state_tags
            .iter()
            .find(|x| x.0 == t)
            .and_then(|x| self.db.c.tags[x.1].max)
            .unwrap_or(fx(10.0))
    }
    /// 获得标签：叠层（到上限）或挂上，真的多了才算。结算走引擎的标签池（[`engine::rules::pool::gain`]）：
    /// 记下施加时的强度、查反应、发 apply 都在下面的 [`Host`] 里答。
    pub fn gain(&mut self, u: Unit, t: u32, n: Fx, dp: Fx, fi: usize) {
        if n <= Fx::ZERO {
            return;
        }
        let n = if tag::stacks(t) {
            round(n).to_i64() as i32
        } else {
            1
        };
        if self.seal_try(u, t, n, dp, fi) {
            return;
        }
        let db = self.db.clone();
        pool::gain(self, &db.pool, (u, fi), t, n, Some(dp));
    }
    /// 全塔生效的那件封存道具（最上面一层、没被拆掉的那件）在第几层。
    pub fn seal_floor(&self, name: &str) -> Option<usize> {
        (0..self.s.floors.len()).find(|&fi| {
            self.items_live(fi).into_iter().any(|(_, u)| {
                self.item_ref(u)
                    .is_some_and(|it| self.db.item(&it.id).seal.as_deref() == Some(name))
            })
        })
    }
    /// 封蜡瓶：这名冒险者本层第一次获得这个标签，先封着不给。最底层没有下一层，不封。
    fn seal_try(&mut self, u: Unit, t: u32, n: i32, dp: Fx, fi: usize) -> bool {
        let Unit::V(vi) = u else { return false };
        let Some(&name) = tag::NAMES.get(t as usize) else {
            return false;
        };
        if fi + 1 >= self.s.floors.len() || self.seal_floor(name) != Some(fi) {
            return false;
        }
        let key: crate::id::Id = name.into();
        let v = &mut self.s.visitors[vi];
        if v.seal_done.contains(&key) {
            return false;
        }
        v.seal_done.push(key);
        v.sealed.push(crate::state::Sealed {
            tag: key,
            n: Fx::from(n),
            dp,
        });
        let vid = v.id;
        self.st("seal", Fx::ONE);
        self.push_fx(json!({ "type": "seal", "fi": fi, "vid": vid, "tag": name, "n": n }));
        true
    }
    /// 拿走几层（消退、治好了）：走引擎的标签池，不引出反应。
    pub fn shed(&mut self, u: Unit, t: u32, n: Fx, fi: usize) {
        pool::take(self, (u, fi), t, round(n).to_i64() as i32);
    }
    /// 两个标签都在、一直生效的反应（负重、封冻、惊焰、动摇）。
    pub fn keep_on(&self, u: Unit, key: &str) -> Option<&data::Reaction> {
        let st = self.st_of(u)?;
        self.db.rx_rows.iter().enumerate().find_map(|(i, &ri)| {
            let r = &self.db.c.reactions[ri];
            (r.keep.as_deref() == Some(key) && self.db.pool.row(i as u32).met(&st.bag)).then_some(r)
        })
    }
    /// 停几拍：冒险者不能行动也不能开门；部下、层主推迟出手。
    pub(crate) fn stun(&mut self, u: Unit, beats: Fx) {
        let bs = self.b().beat_s;
        match u {
            // 冻结不叠加：取剩余和新来的较大值（#231，叠加会把冒险者冻死在层里）
            Unit::V(vi) => {
                let v = &mut self.s.visitors[vi];
                v.stun = max(v.stun, beats);
            }
            Unit::Mob(m) => {
                if let Some(m) = self.mob_mut(m) {
                    m.atk_t = max(m.atk_t, beats * bs);
                }
            }
            Unit::Boss(b) => {
                if let Some(b) = self.boss_mut(b) {
                    b.atk_t = max(b.atk_t, beats * bs);
                }
            }
        }
        self.st("stun", Fx::ONE);
    }
    /// 本层道具制造哪些标签（位图）：有来源的标签不消退。
    pub(crate) fn sources(&self, fi: usize) -> u32 {
        let mut bits = 0u32;
        let skip = self.stripped(fi);
        let op_bits = |ops: &[data::Op], bits: &mut u32| {
            fn walk(ops: &[data::Op], bits: &mut u32) {
                for op in ops {
                    if let Some(t) = op.hit.and_then(|h| elem_tag(&h)) {
                        *bits |= 1 << t;
                    }
                    if let Some(t) = op.tag.and_then(|t| tag::of(&t)) {
                        *bits |= 1 << t;
                    }
                    walk(&op.then, bits);
                    walk(&op.else_, bits);
                }
            }
            walk(ops, bits);
        };
        for (si, u) in self.s.floors[fi].items.iter().enumerate() {
            let Some(it) = u.and_then(|u| self.item_ref(u)) else {
                continue;
            };
            if skip.contains(&si) {
                continue;
            }
            let d = self.db.item(it.id);
            if let Some(f) = &d.fx {
                op_bits(f, &mut bits);
            }
            for l in &it.lines {
                let (id, _, rare) = l.do_.eff();
                if rare {
                    if let Some(t) = self
                        .db
                        .rare(id)
                        .and_then(|r| r.tag.or(r.elem))
                        .and_then(|t| tag::of(&t).or_else(|| elem_tag(&t)))
                    {
                        bits |= 1 << t;
                    }
                } else if let Some(t) = tag::of(&id) {
                    bits |= 1 << t;
                }
            }
        }
        bits
    }
    /// 警觉的冒险者在场：拆掉本层前几件道具（这几格的下标）。
    pub fn stripped(&self, fi: usize) -> Vec<usize> {
        let n = self
            .here(fi)
            .into_iter()
            .map(|vi| or(self.persona(vi).strip, Fx::ZERO))
            .fold(Fx::ZERO, max)
            .to_usize();
        if n == 0 || fi >= self.s.floors.len() {
            return vec![];
        }
        self.s.floors[fi]
            .items
            .iter()
            .enumerate()
            .filter(|(_, u)| u.is_some())
            .map(|(i, _)| i)
            .take(n)
            .collect()
    }
    /// 道具的冷却（秒）。
    pub fn item_cd(&self, id: &str) -> Fx {
        self.db
            .item(id)
            .cd
            .or(self.b().item_cd_s)
            .unwrap_or(nn(Some(self.b().beat_s), fx(3.0)))
    }
}

/// 内容表的反应换成引擎标签池的行。两个标签有一个不认识的行不进表；返回每一行是第几条反应。
pub fn table(rx: &[data::Reaction]) -> (Table, Vec<usize>) {
    let n = |x: Option<Fx>| or(x, Fx::ONE).ceil().to_i64() as i32;
    let list = |m: &Option<data::IdMap<Fx>>| -> Vec<(u32, Fx)> {
        m.iter()
            .flatten()
            .filter_map(|(k, v)| tag::of(k).map(|t| (t, *v)))
            .collect()
    };
    let whole = |m: &Option<data::IdMap<Fx>>| -> Vec<(u32, i32)> {
        list(m)
            .into_iter()
            .map(|(t, v)| (t, round(v).to_i64() as i32))
            .collect()
    };
    let (mut rows, mut at) = (Vec::new(), Vec::new());
    for (i, r) in rx.iter().enumerate() {
        let (Some(a), Some(b)) = (tag::of(&r.a), tag::of(&r.b)) else {
            continue;
        };
        let mut row = Row::new(
            (a, n(r.at_a)),
            (b, n(r.at_b)),
            if r.keep.is_some() {
                When::While
            } else {
                When::Gain
            },
        );
        if r.keep.is_none() {
            row.eat = r.eat.and_then(|x| tag::of(&x));
            row.floor = whole(&r.leave);
            row.sub = whole(&r.sub);
            row.mul = list(&r.mul)
                .into_iter()
                .map(|(t, k)| (t, Ratio(k.0)))
                .collect();
            row.add = whole(&r.add);
        }
        rows.push(row);
        at.push(i);
    }
    // 翻倍、保底加出来的层数也查反应；一条反应不在自己加的层数上重复（#235）。
    let mut t = Table::new(rows);
    t.recheck = true;
    t.no_repeat = true;
    (t, at)
}

/// 一条反应里只有 tower 懂的效果带着走的东西：造成的伤害。
pub struct Carry {
    dsum: Fx,
    /// 反应开始时层主领域的“每次反应全层叠燃烧”（层主可能被这次反应打倒，按开始时的算）。
    rx_burn: Option<Fx>,
}

/// 引擎标签池问 tower 的事。载体是（单位、第几层）。
impl Host for Game {
    type Who = (Unit, usize);
    /// 施加时的强度。
    type Note = Fx;
    type Carry = Carry;

    fn nest(&mut self) -> &mut Nest<Self::Who> {
        &mut self.nest
    }
    fn nest_cap(&self) -> u32 {
        (self.chain_cap().floor().max(Fx::ZERO)).to_i64() as u8 as u32
    }
    fn cut(&mut self) {
        self.st("rx_cut", Fx::ONE);
    }
    fn alive(&self, (u, _): Self::Who) -> bool {
        Game::alive(self, u)
    }
    fn bag(&mut self, (u, _): Self::Who) -> Option<&mut Bag> {
        self.st_mut(u).map(|s| &mut s.bag)
    }
    fn cap(&self, t: u32) -> i32 {
        self.tag_max(t).to_i64() as i32
    }
    /// 每一次层数变化记一条事实。
    fn moved(&mut self, (u, fi): Self::Who, t: u32, was: i32, now: i32, how: How) {
        self.fact(|g| {
            let (how, row) = match how {
                How::Gain => ("gain", None),
                How::Take => ("take", None),
                How::Add(r) => ("add", Some(r)),
                How::Eat(r) => ("eat", Some(r)),
                How::Floor(r) => ("floor", Some(r)),
                How::Sub(r) => ("sub", Some(r)),
                How::Mul(r) => ("mul", Some(r)),
            };
            let rid = row.map(|r| g.db.c.reactions[g.db.rx_rows[r as usize]].id);
            json!({ "type": "tag", "fi": fi, "who": who(g, u), "tag": tag::NAMES[t as usize], "was": was, "now": now, "how": how, "rid": rid })
        });
    }
    /// 记下施加时的强度（持续伤害按它算，取大的）。反应里加的层数沿用原来的，没有就按陷阱强度。
    fn grew(&mut self, (u, _): Self::Who, t: u32, _was: i32, _now: i32, dp: Option<Fx>) {
        let dp = dp.unwrap_or_else(|| self.dp_of(u, t).unwrap_or(self.pw()));
        if let Some(d) = self.dp_mut(u) {
            let k = tag::NAMES[t as usize];
            let old = or(d.get(k).copied(), Fx::ZERO);
            d.insert(k.into(), max(old, dp));
        }
    }
    fn applied(&mut self, (u, fi): Self::Who, t: u32, _was: i32, _now: i32) {
        self.emit(
            id!("apply"),
            Ev {
                u: Some(u),
                tag: Some(crate::id::Id::of(tag::NAMES[t as usize])),
                ..Ev::at(fi)
            },
        );
    }
    /// 幻术师：本层每种反应第一次发生时不消耗。
    fn free(&mut self, (u, fi): Self::Who, row: u32) -> bool {
        // 一条反应从这里开始办（引擎每办一行先问免不免耗），到 fired 办完。
        self.fact_begin(|g| {
            let r = &g.db.c.reactions[g.db.rx_rows[row as usize]];
            json!({ "type": "react", "fi": fi, "who": who(g, u), "rid": r.id, "keep": r.keep.is_some() })
        });
        if fi >= self.s.floors.len() || !self.dom(fi).is_some_and(|d| d.free_first) {
            return false;
        }
        let r = &self.db.c.reactions[self.db.rx_rows[row as usize]];
        let id = r.id;
        // 期间有效的反应（负重、封存、惊焰、破胆）本来就不消耗，不占首次免耗，也不标成免耗
        if r.keep.is_some() {
            return false;
        }
        // 留手：首次免耗只用在消耗所选标签的反应上（别的反应照常消耗，不占这一次）
        if let Some(p) = self.lord_pick(fi, "free_pick") {
            let eats = r.eat == Some(p) || r.sub.as_ref().is_some_and(|m| m.contains_key(&p));
            if !eats {
                return false;
            }
        }
        // 分身：每队来客各算一次（我方单位算同一队）
        if self.lord_opt(fi, "free_party").is_some() {
            let party = match u {
                Unit::V(vi) => self.s.visitors[vi].party,
                _ => 0,
            };
            let seen = &mut self.s.floors[fi].rx_seen_p;
            let first = !seen.contains(&(id, party));
            if first {
                seen.push((id, party));
            }
            return first;
        }
        let seen = &mut self.s.floors[fi].rx_seen;
        let first = !seen.contains(&id);
        if first {
            seen.push(id);
        }
        first
    }
    /// 封蜡：身上带着“keep”时，沾油的这一次消耗由它挡掉。
    fn spare(&mut self, (u, _): Self::Who, _row: u32, t: u32) -> bool {
        if t != tag::OIL || !self.st_of(u).is_some_and(|s| s.num("keep") > Fx::ZERO) {
            return false;
        }
        if let Some(st) = self.st_mut(u) {
            st.more.shift_remove("keep");
        }
        true
    }
    /// 消耗之前：按消耗前的层数算伤害。
    fn before(&mut self, (u, fi): Self::Who, row: u32) -> Carry {
        let db = self.db.clone();
        let r = &db.c.reactions[db.rx_rows[row as usize]];
        let ours = Self::is_ours(u);
        let fl_ok = fi < self.s.floors.len();
        let dom = if fl_ok { self.dom(fi) } else { None };
        let mut dsum = Fx::ZERO;
        if let Some(dt) = r.dmg.and_then(|x| tag::of(&x)) {
            let n = self.layers(u, dt);
            let dp = self.dp_of(u, dt).unwrap_or(self.pw());
            let guard = if ours {
                dom.as_ref().and_then(|d| d.rx_guard).unwrap_or(Fx::ONE)
            } else {
                Fx::ONE
            };
            let elem = r.elem.or_else(|| Some(tag_elem(dt)));
            let x = n * or(r.k, Fx::ONE) * dp * guard;
            if r.sunder {
                if let Unit::V(vi) = u {
                    self.s.visitors[vi].sunder = true;
                }
            }
            dsum += self.harm(u, x, elem, None, fi);
            // 冰霜巨人：这种反应溅到同层其他冒险者
            let sk = dom
                .as_ref()
                .and_then(|d| d.splash.as_ref())
                .and_then(|m| m.get(&r.id).copied());
            if let (Some(k), Unit::V(vi), true) = (sk, u, fl_ok) {
                for j in self.here(fi) {
                    if j != vi && self.alive(Unit::V(j)) {
                        dsum += self.harm(Unit::V(j), x * k, elem, None, fi);
                    }
                }
            }
        } else if r.sunder {
            if let Unit::V(vi) = u {
                self.s.visitors[vi].sunder = true;
            }
        }
        let rx_burn = dom.as_ref().and_then(|d| d.rx_burn);
        Carry { dsum, rx_burn }
    }
    /// 层数改完以后：眩晕、再结算一拍持续伤害、财宝落地。
    fn after(&mut self, (u, fi): Self::Who, row: u32, done: Done, _: &mut Carry) {
        let db = self.db.clone();
        let r = &db.c.reactions[db.rx_rows[row as usize]];
        if let Some(s) = r.stun.filter(|&x| x > Fx::ZERO) {
            self.stun(u, s);
        }
        if let Some(t) = r.tick.and_then(|x| tag::of(&x)) {
            self.dot(u, t, fi);
        }
        // 落地的只是真的交出来的财宝：免耗的丢包不多出财宝（#235）。
        let dropped = done
            .eaten
            .filter(|e| e.0 == tag::LADEN)
            .map_or(Fx::ZERO, |e| Fx::from(e.1));
        if r.drop && dropped > Fx::ZERO && fi < self.s.floors.len() {
            self.s.floors[fi].loot += dropped;
            let vid = match u {
                Unit::V(vi) => Some(self.s.visitors[vi].id),
                _ => None,
            };
            self.push_fx(json!({ "type": "drop", "fi": fi, "vid": vid, "n": dropped }));
            self.emit(
                id!("drop"),
                Ev {
                    u: Some(u),
                    ..Ev::at(fi)
                },
            );
        }
    }
    /// 记账、报给界面、发 react。
    fn fired(&mut self, (u, fi): Self::Who, row: u32, done: Done, c: Option<Carry>) {
        let db = self.db.clone();
        let r = &db.c.reactions[db.rx_rows[row as usize]];
        let fl_ok = fi < self.s.floors.len();
        let (dsum, rx_burn) = match c {
            Some(c) => (c.dsum, c.rx_burn),
            None => (
                Fx::ZERO,
                if fl_ok { self.dom(fi) } else { None }.and_then(|d| d.rx_burn),
            ),
        };
        // 同一个人在同一层，每种反应只算一次赏金
        self.st(&format!("rx:{}", r.id), Fx::ONE);
        self.st(&format!("rxd:{}", r.id), dsum);
        if let Unit::V(vi) = u {
            let v = &mut self.s.visitors[vi];
            v.rx_n += Fx::ONE;
            if v.rx.get(&r.id).is_none_or(|&x| x == Fx::ZERO) {
                v.rx.insert(r.id, Fx::ONE);
                v.rx_tot += Fx::ONE;
            }
            if fl_ok {
                self.report_rx(vi, fi, r.id, done.free);
            }
        }
        if fl_ok {
            self.record_rx(fi, &r.id);
        }
        let (vid, to): (Option<Uid>, Option<Uid>) = match u {
            Unit::V(vi) => (Some(self.s.visitors[vi].id), None),
            Unit::Mob(m) | Unit::Boss(m) => (None, Some(m)),
        };
        self.fact_close(|_| {
            let eaten = done
                .eaten
                .map(|(t, n)| json!({ "tag": tag::NAMES[t as usize], "n": n }));
            json!({ "free": done.free, "spared": done.spared, "eaten": eaten, "n": dsum })
        });
        self.push_fx(json!({ "type": "react", "fi": fi, "vid": vid, "to": to, "rid": r.id, "n": dsum, "free": done.free }));
        // 魔导师：本层每发生一次反应，所有在场单位叠燃烧
        if let Some(k) = rx_burn {
            let p = self.pw();
            for o in self.units_on(fi) {
                self.gain(o, tag::BURN, k, p, fi);
            }
        }
        self.rx_count += 1;
        if fl_ok {
            // 伏笔：层主的技能冷却好了在等反应，这一次反应让它可以放了
            if let Some(bu) = self.live_boss(fi) {
                if self.lord_opt(fi, "cast_wait").is_some() {
                    let b = self.boss_mut(bu).unwrap();
                    if b.cd <= Fx::ZERO {
                        b.go = Some(true);
                    }
                }
            }
        }
        // 免耗发生是另一件事：带着反应名和本来要消耗的标签
        if done.free {
            self.emit(
                id!("free"),
                Ev {
                    u: Some(u),
                    tag: Some(r.id),
                    elem: r.eat,
                    ..Ev::at(fi)
                },
            );
        }
        self.emit(
            id!("react"),
            Ev {
                u: Some(u),
                tag: Some(r.id),
                ..Ev::at(fi)
            },
        );
    }
}
