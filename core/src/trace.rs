//! 事实记录（#235 “规则与表现的接口”）：开着时，规则里发生的每件事记一条，按先后编号。
//! 演出、战报、回放只读它，不回写规则，也不动随机数：开不开，局面逐字节一样（`tests/trace.rs`）。
//!
//! 一条事实是一个 JSON 对象，和给界面的效果消息（`push_fx`）同一种写法，另加：
//! - `at`：游戏时间（秒）；
//! - `seq`：先后编号，一局里只增不减；
//! - `by`：直接原因——它是在办哪一条事实的时候发生的（那一条的 `seq`），顶层发生的没有。
//!
//! 记的东西：
//! - 效果消息原样抄一份（命中、反应、倒下、免死、复活、拾取、下层、逃脱、结算……）；
//! - `tag`：一次层数变化，谁、哪个标签、前后几层、怎么变的（`how`）；
//! - `react`：一条反应，从开始到办完；办完时补上免耗、被挡、实际消耗、造成的伤害。
//!   它引出的层数变化、命中、别的反应，`by` 都指着它；
//! - `ev`：规则里的一件事（进层、攻击、施法、获得、倒下、登场……），带连锁的层数。
//!   听到它的句子做的事，`by` 指着它。
//!
//! 默认关着。关着时一条也不建，不花时间。格式说明见 `docs/facts.md`。

use crate::fight::Unit;
use crate::fx::Fx;
use crate::game::Game;
use serde_json::{json, Map, Value};

/// 最多留几条（超过的从最早的丢，只在一步开头丢）。
const KEEP: usize = 20_000;

#[derive(Clone, Debug, Default)]
pub struct Trace {
    on: bool,
    seq: u64,
    rows: Vec<Value>,
    /// 正在办的事实（它们的 `seq`），最里面的在最后。
    open: Vec<u64>,
    /// 丢掉过几条。
    lost: u64,
}

impl Trace {
    #[inline]
    pub fn on(&self) -> bool {
        self.on
    }
    /// 记一条：补上时间、编号、直接原因。返回编号。
    pub fn put(&mut self, at: Fx, v: Value) -> u64 {
        self.seq += 1;
        let mut o = Map::new();
        o.insert("at".into(), json!(at));
        o.insert("seq".into(), json!(self.seq));
        if let Some(&by) = self.open.last() {
            o.insert("by".into(), json!(by));
        }
        if let Value::Object(m) = v {
            for (k, x) in m {
                // 没有的不写
                if k != "at" && !x.is_null() {
                    o.insert(k, x);
                }
            }
        }
        self.rows.push(Value::Object(o));
        self.seq
    }
    /// 开始办一条事实：之后记的都以它为直接原因，到 [`Trace::close`] 为止。
    pub fn begin(&mut self, at: Fx, v: Value) -> u64 {
        let seq = self.put(at, v);
        self.open.push(seq);
        seq
    }
    /// 办完了：给那一条补上结果。
    pub fn close(&mut self, more: Value) {
        let Some(seq) = self.open.pop() else { return };
        let row = self
            .rows
            .iter_mut()
            .rev()
            .find(|r| r["seq"].as_u64() == Some(seq));
        if let (Some(Value::Object(o)), Value::Object(m)) = (row, more) {
            o.extend(m.into_iter().filter(|(_, x)| !x.is_null()));
        }
    }
    /// 办完了，但期间什么都没记：这条本身也不留（没发动的句子）。返回留没留。
    pub fn close_or_drop(&mut self, more: Value) -> bool {
        let Some(&seq) = self.open.last() else {
            return false;
        };
        if self.rows.last().and_then(|r| r["seq"].as_u64()) == Some(seq) {
            self.open.pop();
            self.rows.pop();
            self.seq -= 1;
            false
        } else {
            self.close(more);
            true
        }
    }
    /// 办一条已经记下的事实（连锁里排到的事件）：期间记的以它为直接原因。
    #[inline]
    pub fn enter(&mut self, seq: u64) {
        if seq != 0 {
            self.open.push(seq);
        }
    }
    #[inline]
    pub fn leave(&mut self, seq: u64) {
        if seq != 0 {
            self.open.pop();
        }
    }
    fn trim(&mut self) {
        if self.open.is_empty() && self.rows.len() > KEEP {
            let n = self.rows.len() - KEEP;
            self.rows.drain(..n);
            self.lost += n as u64;
        }
    }
}

/// 事实里怎么写一个单位：冒险者 `vid`，部下、层主 `uid`。
pub fn who(g: &Game, u: Unit) -> Value {
    match u {
        Unit::V(i) => json!({ "vid": g.s.visitors[i].id }),
        Unit::Mob(m) => json!({ "uid": m }),
        Unit::Boss(b) => json!({ "uid": b, "boss": true }),
    }
}

impl Game {
    /// 开关事实记录。关上时已经记的也清掉。
    pub fn set_trace(&mut self, on: bool) {
        self.trace.on = on;
        if !on {
            self.trace.rows.clear();
            self.trace.open.clear();
        }
    }
    /// 取走到现在记下的事实，按先后。
    pub fn drain_trace(&mut self) -> Vec<Value> {
        std::mem::take(&mut self.trace.rows)
    }
    /// 因为太多丢掉过几条（取得够勤就是 0）。
    pub fn trace_lost(&self) -> u64 {
        self.trace.lost
    }
    pub(crate) fn trace_trim(&mut self) {
        if self.trace.on {
            self.trace.trim();
        }
    }
    /// 记一条事实（关着时不建），返回它的编号（关着是 0）。
    #[inline]
    pub(crate) fn fact(&mut self, f: impl FnOnce(&Game) -> Value) -> u64 {
        if self.trace.on {
            let v = f(self);
            self.trace.put(self.s.time, v)
        } else {
            0
        }
    }
    /// 开始办一条事实（关着时不建）。
    #[inline]
    pub(crate) fn fact_begin(&mut self, f: impl FnOnce(&Game) -> Value) {
        if self.trace.on {
            let v = f(self);
            self.trace.begin(self.s.time, v);
        }
    }
    #[inline]
    pub(crate) fn fact_close(&mut self, f: impl FnOnce(&Game) -> Value) {
        if self.trace.on {
            let v = f(self);
            self.trace.close(v);
        }
    }
    /// 一句话发动完：它什么都没引出就不留这条。
    #[inline]
    pub(crate) fn fact_close_or_drop(&mut self) {
        if self.trace.on {
            self.trace.close_or_drop(Value::Null);
        }
    }
    /// 事实里怎么写说话的：冒险者 `vid`，部下、层主 `uid`，道具 `item`。
    pub(crate) fn speaker(&self, w: crate::fight::Who) -> Value {
        use crate::fight::Who;
        match w {
            Who::V(i) => json!({ "vid": self.s.visitors[i].id }),
            Who::Mob(u) => json!({ "uid": u }),
            Who::Boss(u) => json!({ "uid": u, "boss": true }),
            Who::Item(u) => json!({ "item": u }),
        }
    }
}
