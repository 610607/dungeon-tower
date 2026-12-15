//! 定点数（#15 T3）：万分之一为单位的整数，规则里所有的量都用它，不用浮点。
//!
//! - 加减是整数加减；乘除先在 64 位里算，放不下再用 128 位，结果按四舍五入（一半往远离零的方向）
//!   落回万分之一。各处原来写明的取整（`round`、`floor`、`ceil`）照旧。
//! - `NAN` 照抄 JS 里“没有这个数”的用法：参与运算的结果还是 `NAN`，比较总是不成立。
//! - 幂、开方、对数都是整数算法，在哪台机器、网页还是本机算出来都一样。
//! - 源码里写的小数字面量（`x * 0.5`）在用到时换成定点数；变量里不存浮点。
//! - 存档和给界面的 JSON 里照旧写成普通的数（`1.5`），单位不变。

use serde::{Deserialize, Deserializer, Serialize, Serializer};
use std::cmp::Ordering;
use std::ops::{Add, AddAssign, Div, DivAssign, Mul, MulAssign, Neg, Rem, Sub, SubAssign};

/// 一的万分之一为单位。
pub const SCALE: i64 = 10_000;
/// 能表示的最大数（约 9.2e14），到这里就封顶，当 `Fx::MAX`。
pub const CAP_F64: f64 = 9.2e14;

#[derive(Clone, Copy, Default, Hash, PartialEq, Eq)]
pub struct Fx(pub i64);

const NAN_BITS: i64 = i64::MIN;

impl Fx {
    pub const ZERO: Fx = Fx(0);
    pub const ONE: Fx = Fx(SCALE);
    pub const NAN: Fx = Fx(NAN_BITS);
    /// 当“无穷大”用的最大数（JS 的 Infinity 只用来当上限）。
    pub const MAX: Fx = Fx(i64::MAX);
    /// 当“负无穷”用的最小数（求最大值时的起点）。
    pub const NEG_INFINITY: Fx = Fx(i64::MIN + 1);

    #[inline]
    pub const fn int(n: i64) -> Fx {
        Fx(n * SCALE)
    }
    /// 源码字面量和外面传进来的数（JSON、界面）：四舍五入到万分之一。
    #[inline]
    pub fn from_f64(x: f64) -> Fx {
        if x.is_nan() {
            return Fx::NAN;
        }
        if x >= CAP_F64 {
            return Fx::MAX;
        }
        if x <= -CAP_F64 {
            return Fx(i64::MIN + 1);
        }
        let v = x * SCALE as f64;
        Fx(if v >= 0.0 {
            (v + 0.5).floor()
        } else {
            -((-v + 0.5).floor())
        } as i64)
    }
    /// 只给输出用（JSON、显示）。
    #[inline]
    pub fn to_f64(self) -> f64 {
        if self.is_nan() {
            f64::NAN
        } else if self == Fx::MAX {
            f64::INFINITY
        } else if self == Fx::NEG_INFINITY {
            f64::NEG_INFINITY
        } else if self.0 % SCALE == 0 {
            (self.0 / SCALE) as f64
        } else {
            self.0 as f64 / SCALE as f64
        }
    }
    #[inline]
    pub fn is_nan(self) -> bool {
        self.0 == NAN_BITS
    }
    #[inline]
    pub fn is_finite(self) -> bool {
        !self.is_nan() && self != Fx::MAX && self != Fx::NEG_INFINITY
    }
    /// 整数部分（往零取整），NAN 当 0。
    #[inline]
    pub fn to_i64(self) -> i64 {
        if self.is_nan() {
            0
        } else {
            self.0 / SCALE
        }
    }
    #[inline]
    pub fn to_usize(self) -> usize {
        self.to_i64().max(0) as usize
    }
    #[inline]
    pub fn floor(self) -> Fx {
        if self.is_nan() {
            return self;
        }
        Fx(self.0.div_euclid(SCALE) * SCALE)
    }
    #[inline]
    pub fn ceil(self) -> Fx {
        if self.is_nan() {
            return self;
        }
        Fx(-(-self.0).div_euclid(SCALE) * SCALE)
    }
    #[inline]
    pub fn trunc(self) -> Fx {
        if self.is_nan() {
            return self;
        }
        Fx(self.0 / SCALE * SCALE)
    }
    #[inline]
    pub fn fract(self) -> Fx {
        if self.is_nan() {
            return self;
        }
        Fx(self.0 % SCALE)
    }
    /// JS 的 `Math.round`：一半往正无穷进。
    #[inline]
    pub fn round(self) -> Fx {
        if self.is_nan() {
            return self;
        }
        Fx((self.0 + SCALE / 2).div_euclid(SCALE) * SCALE)
    }
    #[inline]
    pub fn abs(self) -> Fx {
        if self.is_nan() {
            return self;
        }
        Fx(self.0.abs())
    }
    #[inline]
    pub fn max(self, o: Fx) -> Fx {
        if self.is_nan() || o.is_nan() {
            Fx::NAN
        } else if self.0 >= o.0 {
            self
        } else {
            o
        }
    }
    #[inline]
    pub fn min(self, o: Fx) -> Fx {
        if self.is_nan() || o.is_nan() {
            Fx::NAN
        } else if self.0 <= o.0 {
            self
        } else {
            o
        }
    }
    #[inline]
    pub fn rem_euclid(self, o: Fx) -> Fx {
        if self.is_nan() || o.is_nan() || o.0 == 0 {
            return Fx::NAN;
        }
        Fx(self.0.rem_euclid(o.0))
    }
    /// 开方（负数是 NAN），往下取到万分之一。
    pub fn sqrt(self) -> Fx {
        if self.is_nan() || self.0 < 0 {
            return Fx::NAN;
        }
        Fx(isqrt(self.0 as u128 * SCALE as u128) as i64)
    }
    /// 幂。指数是整数时连乘（每步落回万分之一）；带小数时用整数的对数和指数算。
    pub fn pow(self, e: Fx) -> Fx {
        if self.is_nan() || e.is_nan() {
            return Fx::NAN;
        }
        if e.0 == 0 {
            return Fx::ONE;
        }
        if e.0 % SCALE == 0 {
            let n = e.0 / SCALE;
            let r = self.powi(n.unsigned_abs());
            return if n < 0 { Fx::ONE / r } else { r };
        }
        if self.0 < 0 {
            return Fx::NAN;
        }
        if self.0 == 0 {
            return if e.0 > 0 { Fx::ZERO } else { Fx::MAX };
        }
        // b^e = exp(e · ln b)，在 1e18 的精度里算
        let l = ln18(self.0 as i128 * (Q / SCALE as i128));
        let y = l * e.0 as i128 / SCALE as i128;
        let v = exp18(y);
        if v == i128::MAX {
            return Fx::MAX;
        }
        Fx(((v + Q / SCALE as i128 / 2) / (Q / SCALE as i128)) as i64)
    }
    fn powi(self, mut n: u64) -> Fx {
        let mut base = self;
        let mut acc = Fx::ONE;
        while n > 0 {
            if n & 1 == 1 {
                acc = acc * base;
            }
            n >>= 1;
            if n > 0 {
                base = base * base;
            }
        }
        acc
    }
}

/// 内部精度 1e18。
const Q: i128 = 1_000_000_000_000_000_000;
const LN2_Q: i128 = 693_147_180_559_945_309;

/// ln(x / 1e18) · 1e18，x > 0。
fn ln18(mut x: i128) -> i128 {
    let mut k: i128 = 0;
    while x >= 2 * Q {
        x /= 2;
        k += 1;
    }
    while x < Q {
        x *= 2;
        k -= 1;
    }
    // x ∈ [1, 2)：ln x = 2·atanh(z)，z = (x-1)/(x+1) ≤ 1/3
    let z = (x - Q) * Q / (x + Q);
    let z2 = z * z / Q;
    let mut term = z;
    let mut sum = 0i128;
    let mut i = 1i128;
    while term != 0 {
        sum += term / i;
        term = term * z2 / Q;
        i += 2;
    }
    k * LN2_Q + 2 * sum
}

/// exp(y / 1e18) · 1e18；太大时返回 i128::MAX。
fn exp18(y: i128) -> i128 {
    let k = y.div_euclid(LN2_Q);
    let r = y - k * LN2_Q; // [0, ln2)
    let mut term = Q;
    let mut sum = Q;
    let mut i = 1i128;
    while term != 0 {
        term = term * r / Q / i;
        sum += term;
        i += 1;
    }
    if k >= 0 {
        if k > 60 {
            return i128::MAX;
        }
        sum << k
    } else if k < -120 {
        0
    } else {
        sum >> (-k)
    }
}

fn isqrt(n: u128) -> u128 {
    if n < 2 {
        return n;
    }
    // 整数牛顿法
    let mut x = n;
    let mut y = x.div_ceil(2);
    while y < x {
        x = y;
        y = (x + n / x) / 2;
    }
    x
}

/// 四舍五入的除法（一半远离零），64 位。余数用商乘回去求，wasm 上省一次除法。
#[inline]
fn div_round64(p: i64, d: i64) -> i64 {
    let q = p / d;
    let r = p - q * d;
    if 2 * r.unsigned_abs() >= d.unsigned_abs() {
        q + if (p ^ d) < 0 { -1 } else { 1 }
    } else {
        q
    }
}

#[inline]
fn div_round(p: i128, d: i128) -> i128 {
    // 四舍五入，一半远离零
    let q = p / d;
    let r = p % d;
    if 2 * r.abs() >= d.abs() {
        if (p < 0) != (d < 0) {
            q - 1
        } else {
            q + 1
        }
    } else {
        q
    }
}

const DIV_FAST: u64 = (i64::MAX / SCALE) as u64;

#[inline]
fn sat(v: i128) -> i64 {
    if v >= i64::MAX as i128 {
        i64::MAX
    } else if v <= (i64::MIN + 1) as i128 {
        i64::MIN + 1
    } else {
        v as i64
    }
}

impl Add for Fx {
    type Output = Fx;
    #[inline]
    fn add(self, o: Fx) -> Fx {
        if self.is_nan() || o.is_nan() {
            return Fx::NAN;
        }
        match self.0.checked_add(o.0) {
            Some(v) if v != NAN_BITS => Fx(v),
            _ => Fx(sat(self.0 as i128 + o.0 as i128)),
        }
    }
}
impl Sub for Fx {
    type Output = Fx;
    #[inline]
    fn sub(self, o: Fx) -> Fx {
        if self.is_nan() || o.is_nan() {
            return Fx::NAN;
        }
        match self.0.checked_sub(o.0) {
            Some(v) if v != NAN_BITS => Fx(v),
            _ => Fx(sat(self.0 as i128 - o.0 as i128)),
        }
    }
}
impl Mul for Fx {
    type Output = Fx;
    #[inline]
    fn mul(self, o: Fx) -> Fx {
        // 快路：两边位数加起来放得下 63 位，直接乘（NaN 的绝对值是 2^63，走不进来）。
        // 不用 checked_mul：wasm32 上它要拿 128 位乘法去查溢出。
        let (ua, ub) = (self.0.unsigned_abs(), o.0.unsigned_abs());
        if ua.leading_zeros() + ub.leading_zeros() >= 65 {
            return Fx(div_round64(self.0 * o.0, SCALE));
        }
        if self.is_nan() || o.is_nan() {
            return Fx::NAN;
        }
        match self.0.checked_mul(o.0) {
            Some(p) => Fx(div_round64(p, SCALE)),
            None => Fx(sat(div_round(self.0 as i128 * o.0 as i128, SCALE as i128))),
        }
    }
}
impl Div for Fx {
    type Output = Fx;
    #[inline]
    fn div(self, o: Fx) -> Fx {
        // 快路：被除数乘一万不溢出，除数不是零也不是 NaN
        if self.0.unsigned_abs() <= DIV_FAST && o.0 != 0 && o.0 != NAN_BITS {
            return Fx(div_round64(self.0 * SCALE, o.0));
        }
        if self.is_nan() || o.is_nan() || o.0 == 0 {
            if !self.is_nan() && !o.is_nan() && self.0 > 0 {
                return Fx::MAX;
            }
            return Fx::NAN;
        }
        match self.0.checked_mul(SCALE) {
            Some(p) => Fx(div_round64(p, o.0)),
            None => Fx(sat(div_round(self.0 as i128 * SCALE as i128, o.0 as i128))),
        }
    }
}
impl Rem for Fx {
    type Output = Fx;
    #[inline]
    fn rem(self, o: Fx) -> Fx {
        if self.is_nan() || o.is_nan() || o.0 == 0 {
            return Fx::NAN;
        }
        Fx(self.0 % o.0)
    }
}
impl Neg for Fx {
    type Output = Fx;
    #[inline]
    fn neg(self) -> Fx {
        if self.is_nan() {
            return self;
        }
        Fx(-self.0)
    }
}

macro_rules! with_f64 {
    ($tr:ident, $f:ident, $atr:ident, $af:ident) => {
        impl $tr<f64> for Fx {
            type Output = Fx;
            #[inline]
            fn $f(self, o: f64) -> Fx {
                $tr::$f(self, Fx::from_f64(o))
            }
        }
        impl $tr<Fx> for f64 {
            type Output = Fx;
            #[inline]
            fn $f(self, o: Fx) -> Fx {
                $tr::$f(Fx::from_f64(self), o)
            }
        }
        impl $atr for Fx {
            #[inline]
            fn $af(&mut self, o: Fx) {
                *self = $tr::$f(*self, o);
            }
        }
        impl $atr<f64> for Fx {
            #[inline]
            fn $af(&mut self, o: f64) {
                *self = $tr::$f(*self, Fx::from_f64(o));
            }
        }
    };
}
with_f64!(Add, add, AddAssign, add_assign);
with_f64!(Sub, sub, SubAssign, sub_assign);
with_f64!(Mul, mul, MulAssign, mul_assign);
with_f64!(Div, div, DivAssign, div_assign);

impl PartialOrd for Fx {
    #[inline]
    fn partial_cmp(&self, o: &Fx) -> Option<Ordering> {
        if self.is_nan() || o.is_nan() {
            None
        } else {
            Some(self.0.cmp(&o.0))
        }
    }
}
impl PartialEq<f64> for Fx {
    #[inline]
    fn eq(&self, o: &f64) -> bool {
        !self.is_nan() && *self == Fx::from_f64(*o)
    }
}
impl PartialOrd<f64> for Fx {
    #[inline]
    fn partial_cmp(&self, o: &f64) -> Option<Ordering> {
        self.partial_cmp(&Fx::from_f64(*o))
    }
}
impl PartialEq<Fx> for f64 {
    #[inline]
    fn eq(&self, o: &Fx) -> bool {
        o == self
    }
}
impl PartialOrd<Fx> for f64 {
    #[inline]
    fn partial_cmp(&self, o: &Fx) -> Option<Ordering> {
        Fx::from_f64(*self).partial_cmp(o)
    }
}

macro_rules! from_int {
    ($($t:ty),*) => {$(
        impl From<$t> for Fx {
            #[inline]
            fn from(n: $t) -> Fx {
                Fx(sat(n as i128 * SCALE as i128))
            }
        }
    )*};
}
from_int!(i32, i64, u8, u16, u32, u64, usize);

impl Add<&Fx> for Fx {
    type Output = Fx;
    #[inline]
    fn add(self, o: &Fx) -> Fx {
        self + *o
    }
}
impl SubAssign<&Fx> for Fx {
    #[inline]
    fn sub_assign(&mut self, o: &Fx) {
        *self = *self - *o;
    }
}
impl std::str::FromStr for Fx {
    type Err = std::num::ParseFloatError;
    fn from_str(s: &str) -> Result<Fx, Self::Err> {
        s.parse::<f64>().map(Fx::from_f64)
    }
}

impl std::iter::Sum for Fx {
    fn sum<I: Iterator<Item = Fx>>(it: I) -> Fx {
        it.fold(Fx::ZERO, |a, b| a + b)
    }
}

impl std::fmt::Debug for Fx {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}", self.to_f64())
    }
}
impl std::fmt::Display for Fx {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.to_f64())
    }
}

impl Serialize for Fx {
    fn serialize<S: Serializer>(&self, se: S) -> Result<S::Ok, S::Error> {
        if *self == Fx::MAX || *self == Fx::NEG_INFINITY {
            // 封顶的数（累计金币等加到顶）写成边界值，读回来还是封顶；
            // 写成无穷大的话 JSON 里成了 null，存档读不回（#180）
            se.serialize_f64(if self.0 > 0 { CAP_F64 } else { -CAP_F64 })
        } else if !self.is_nan() && self.0 % SCALE == 0 {
            // 整数照旧写成 1.0 这样（和换芯前的存档一样）
            se.serialize_f64((self.0 / SCALE) as f64)
        } else {
            se.serialize_f64(self.to_f64())
        }
    }
}
impl<'de> Deserialize<'de> for Fx {
    fn deserialize<D: Deserializer<'de>>(de: D) -> Result<Fx, D::Error> {
        let x = f64::deserialize(de)?;
        Ok(Fx::from_f64(x))
    }
}

/// 源码里写定点常数：`fx(0.5)`。
#[inline]
pub fn fx(x: f64) -> Fx {
    Fx::from_f64(x)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capped_value_round_trips_through_json() {
        // #180：金币加到顶以后存档要读得回来
        let top = Fx::MAX + Fx::int(5);
        assert_eq!(top, Fx::MAX);
        let s = serde_json::to_string(&top).unwrap();
        assert_ne!(s, "null");
        assert_eq!(serde_json::from_str::<Fx>(&s).unwrap(), Fx::MAX);
        let s = serde_json::to_string(&Fx::NEG_INFINITY).unwrap();
        assert_eq!(serde_json::from_str::<Fx>(&s).unwrap(), Fx::NEG_INFINITY);
        // 封顶后花掉一些，又是普通的数
        assert!((Fx::MAX - Fx::int(1000)).is_finite());
    }

    #[test]
    fn arithmetic_rounds_half_away() {
        assert_eq!(fx(1.5) * fx(1.5), fx(2.25));
        assert_eq!(fx(0.0001) * fx(0.5), fx(0.0001));
        assert_eq!(fx(-0.0001) * fx(0.5), fx(-0.0001));
        assert_eq!(fx(1.0) / fx(3.0), fx(0.3333));
        assert_eq!(fx(2.0) / fx(3.0), fx(0.6667));
        assert_eq!(fx(2.5).round(), fx(3.0));
        assert_eq!(fx(-2.5).round(), fx(-2.0));
        assert_eq!(fx(-2.4).floor(), fx(-3.0));
        assert_eq!(fx(-2.4).ceil(), fx(-2.0));
    }

    #[test]
    fn nan_spreads_and_never_compares() {
        let n = Fx::NAN;
        assert!((n + fx(1.0)).is_nan());
        assert!(!(n > fx(0.0)) && !(n <= fx(0.0)));
        assert!(fx(1.0).max(n).is_nan());
    }

    #[test]
    fn pow_and_sqrt_are_close_to_float() {
        for &(b, e) in &[
            (1.15, 10.0),
            (1.07, 37.5),
            (0.95, 3.0),
            (2.0, 0.5),
            (1.3, 2.25),
            (10.0, -2.0),
        ] {
            let got = fx(b).pow(fx(e)).to_f64();
            let want: f64 = f64::powf(b, e);
            assert!(
                (got - want).abs() <= want * 2e-4 + 2e-4,
                "{b}^{e}: {got} vs {want}"
            );
        }
        assert_eq!(fx(2.25).sqrt(), fx(1.5));
        assert_eq!(fx(2.0).sqrt(), fx(1.4142));
    }

    #[test]
    fn big_numbers_stay_exact() {
        let m = Fx::int(37_017_662_939);
        assert_eq!(m * fx(1.5), Fx::int(55_526_494_408) + fx(0.5));
        assert_eq!((m * fx(0.25)).floor(), Fx::int(9_254_415_734));
    }
}
