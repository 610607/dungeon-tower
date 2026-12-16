//! 标签池：叠层、反应（两个标签在同一个载体上相遇就发生，对谁都一样，plan/pool_reactions.csv）。

use crate::data;
use crate::fight::{elem_tag, tag_elem, Ev, Unit};
use crate::fx::{fx, Fx};
use crate::game::Game;
use crate::state::{tag, Uid};
use crate::util::{max, min, nn, or, round};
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
    /// 获得标签：叠层（到上限）或挂上，真的多了才算。记下施加时的强度，查反应，发 apply。
    pub fn gain(&mut self, u: Unit, t: u32, n: Fx, dp: Fx, fi: usize) {
        if n <= Fx::ZERO || !self.alive(u) {
            return;
        }
        let mx = self.tag_max(t);
        let Some(st) = self.st_mut(u) else { return };
        let was = st.n(t);
        let now = if tag::stacks(t) {
            min(mx, was + round(n))
        } else {
            Fx::ONE
        };
        if now <= was {
            return;
        }
        st.set(t, now);
        if let Some(d) = self.dp_mut(u) {
            let k = tag::NAMES[t as usize];
            let old = or(d.get(k).copied(), Fx::ZERO);
            d.insert(k.into(), max(old, dp));
        }
        self.react_on(u, t, was == Fx::ZERO, fi);
        if !self.alive(u) {
            return;
        }
        self.emit(
            id!("apply"),
            Ev {
                u: Some(u),
                tag: Some(crate::id::Id::of(tag::NAMES[t as usize])),
                ..Ev::at(fi)
            },
        );
    }
    /// 去掉几层（反应的消耗）。
    pub(crate) fn lose(&mut self, u: Unit, t: u32, n: Fx) {
        if let Some(st) = self.st_mut(u) {
            let now = max(Fx::ZERO, st.n(t) - n);
            st.set(t, now);
        }
    }
    /// 两个标签都在、一直生效的反应（负重、封冻、惊焰、动摇）。
    pub fn keep_on(&self, u: Unit, key: &str) -> Option<&data::Reaction> {
        let st = self.st_of(u)?;
        self.db.c.reactions.iter().find(|r| {
            r.keep.as_deref() == Some(key) && {
                let (a, b) = (tag::of(&r.a), tag::of(&r.b));
                a.zip(b).is_some_and(|(a, b)| {
                    st.n(a) >= or(r.at_a, Fx::ONE) && st.n(b) >= or(r.at_b, Fx::ONE)
                })
            }
        })
    }
    /// 获得了 t 以后查一遍反应：另一个标签也够了就发生。一直生效的那种只在第一次挂上时记一笔。
    fn react_on(&mut self, u: Unit, t: u32, fresh: bool, fi: usize) {
        let cap = (self.chain_cap().floor().max(Fx::ZERO)).to_i64() as u8;
        if self.rx_depth >= cap {
            self.st("rx_cut", Fx::ONE);
            return;
        }
        self.rx_depth += 1;
        let db = self.db.clone();
        for &ri in db
            .rx_by_tag
            .get(t as usize)
            .map(|v| v.as_slice())
            .unwrap_or(&[])
        {
            if !self.alive(u) {
                break;
            }
            let r = &db.c.reactions[ri];
            let (Some(a), Some(b)) = (tag::of(&r.a), tag::of(&r.b)) else {
                continue;
            };
            let ok = self.layers(u, a) >= or(r.at_a, Fx::ONE)
                && self.layers(u, b) >= or(r.at_b, Fx::ONE);
            if !ok || (r.keep.is_some() && !fresh) {
                continue;
            }
            self.fire_rx(u, r, fi);
        }
        self.rx_depth -= 1;
    }
    fn fire_rx(&mut self, u: Unit, r: &data::Reaction, fi: usize) {
        let ours = Self::is_ours(u);
        let fl_ok = fi < self.s.floors.len();
        let dom = if fl_ok { self.dom(fi) } else { None };
        // 幻术师：本层每种反应第一次发生时不消耗
        let free = fl_ok && dom.as_ref().is_some_and(|d| d.free_first) && {
            let seen = &mut self.s.floors[fi].rx_seen;
            let first = !seen.contains(&r.id);
            if first {
                seen.push(r.id);
            }
            first
        };
        let mut dsum = Fx::ZERO;
        if r.keep.is_none() {
            let laden = self.layers(u, tag::LADEN);
            // 先按消耗前的层数算伤害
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
            if let Some(e) = r.eat.and_then(|x| tag::of(&x)) {
                if !free {
                    let keep = self.st_of(u).is_some_and(|s| s.num("keep") > Fx::ZERO);
                    if keep && e == tag::OIL {
                        if let Some(st) = self.st_mut(u) {
                            st.more.shift_remove("keep");
                        }
                    } else {
                        let n = self.layers(u, e);
                        self.lose(u, e, n);
                    }
                }
            }
            if let Some(m) = &r.leave {
                for (k, n) in m {
                    if let (Some(t), Some(st)) = (tag::of(k), self.st_mut(u)) {
                        if st.n(t) < *n {
                            st.set(t, round(*n));
                        }
                    }
                }
            }
            if let Some(m) = &r.sub {
                for (k, n) in m {
                    if let Some(t) = tag::of(k) {
                        self.lose(u, t, *n);
                    }
                }
            }
            if let Some(m) = &r.mul {
                for (k, n) in m {
                    if let Some(t) = tag::of(k) {
                        let cur = self.layers(u, t);
                        let mx = self.tag_max(t);
                        if let Some(st) = self.st_mut(u) {
                            st.set(t, min(mx, round(cur * *n)));
                        }
                    }
                }
            }
            if let Some(s) = r.stun.filter(|&x| x > Fx::ZERO) {
                self.stun(u, s);
            }
            if let Some(t) = r.tick.and_then(|x| tag::of(&x)) {
                self.dot(u, t, fi);
            }
            if r.drop && laden > Fx::ZERO && fl_ok {
                self.s.floors[fi].loot += laden;
                let vid = match u {
                    Unit::V(vi) => Some(self.s.visitors[vi].id),
                    _ => None,
                };
                self.push_fx(json!({ "type": "drop", "fi": fi, "vid": vid, "n": laden }));
                self.emit(
                    id!("drop"),
                    Ev {
                        u: Some(u),
                        ..Ev::at(fi)
                    },
                );
            }
            if let Some(m) = &r.add {
                let p = self.pw();
                for (k, n) in m {
                    if let Some(t) = tag::of(k) {
                        let dp = self.dp_of(u, t).unwrap_or(p);
                        self.gain(u, t, *n, dp, fi);
                    }
                }
            }
        }
        // 记账：同一个人在同一层，每种反应只算一次赏金
        self.st(&format!("rx:{}", r.id), Fx::ONE);
        self.st(&format!("rxd:{}", r.id), dsum);
        if let Unit::V(vi) = u {
            let v = &mut self.s.visitors[vi];
            v.rx_n += Fx::ONE;
            if v.rx.get(&r.id).is_none_or(|&x| x == Fx::ZERO) {
                v.rx.insert(r.id, Fx::ONE);
                v.rx_tot += Fx::ONE;
            }
        }
        if fl_ok {
            self.record_rx(fi, &r.id);
        }
        let (vid, to): (Option<Uid>, Option<Uid>) = match u {
            Unit::V(vi) => (Some(self.s.visitors[vi].id), None),
            Unit::Mob(m) | Unit::Boss(m) => (None, Some(m)),
        };
        self.push_fx(json!({ "type": "react", "fi": fi, "vid": vid, "to": to, "rid": r.id, "n": dsum, "free": free }));
        // 魔导师：本层每发生一次反应，所有在场单位叠燃烧
        if let Some(k) = dom.as_ref().and_then(|d| d.rx_burn) {
            let p = self.pw();
            for o in self.units_on(fi) {
                self.gain(o, tag::BURN, k, p, fi);
            }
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
