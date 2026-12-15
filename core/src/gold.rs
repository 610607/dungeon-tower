//! 金币和累计金币（#180，设计者 12-15 选“尾数加指数的大数”）：会涨过定点数上限（约 9.2e14），
//! 存成引擎的大数 `engine::kernel::big::Big`。规则里别处的数还是定点数 [`Fx`]，
//! 所以这里给“大数加减定点数、和定点数比大小、换回定点数（放不下就封顶）”这几样。
//!
//! 存档和给界面的 JSON 里写成字符串 `"<整数>e<指数>"`（网页垫片用 `Number()` 读回）；
//! 读的时候也收普通的数（`G.edit` 改完写回来的是数）。

use crate::fx::{Fx, SCALE};
use engine::kernel::big::Big;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use std::cmp::Ordering;
use std::ops::{AddAssign, Sub, SubAssign};

/// 定点数的小数位数（万分之一）。
const K: u32 = 4;
const _: () = assert!(SCALE == 10_000);

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Gold(pub Big);

/// 定点数换成大数；封顶的 `Fx::MAX` 就是边界值约 9.2e14，NaN 不该进金币，当 0。
pub fn big(x: Fx) -> Big {
    if x.is_nan() {
        Big::ZERO
    } else {
        Big::from_scaled(x.0, K)
    }
}

impl Gold {
    pub const ZERO: Gold = Gold(Big::ZERO);
    pub fn of(x: Fx) -> Gold {
        Gold(big(x))
    }
    /// 换回定点数；超过定点上限就是 `Fx::MAX`（界面上当“很多”）。
    pub fn to_fx(self) -> Fx {
        let v = self.0.to_scaled(K);
        if v == i64::MIN {
            Fx::NEG_INFINITY
        } else {
            Fx(v)
        }
    }
}

impl AddAssign<Fx> for Gold {
    fn add_assign(&mut self, x: Fx) {
        self.0 += big(x);
    }
}
impl SubAssign<Fx> for Gold {
    fn sub_assign(&mut self, x: Fx) {
        self.0 -= big(x);
    }
}
impl Sub for Gold {
    type Output = Gold;
    fn sub(self, o: Gold) -> Gold {
        Gold(self.0 - o.0)
    }
}
impl PartialEq<Fx> for Gold {
    fn eq(&self, x: &Fx) -> bool {
        !x.is_nan() && self.0 == big(*x)
    }
}
impl PartialOrd<Fx> for Gold {
    fn partial_cmp(&self, x: &Fx) -> Option<Ordering> {
        (!x.is_nan()).then(|| self.0.cmp(&big(*x)))
    }
}

impl std::fmt::Display for Gold {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl Serialize for Gold {
    fn serialize<S: Serializer>(&self, se: S) -> Result<S::Ok, S::Error> {
        self.0.serialize(se)
    }
}
impl<'de> Deserialize<'de> for Gold {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Gold, D::Error> {
        #[derive(Deserialize)]
        #[serde(untagged)]
        enum Raw {
            I(i64),
            F(f64),
            S(String),
        }
        let bad = |s: &str| serde::de::Error::custom(format!("gold {s:?}"));
        Ok(Gold(match Raw::deserialize(d)? {
            Raw::I(n) => Big::from_i64(n),
            // 界面写回来的数：按十进制文字读，不在规则里用浮点
            Raw::F(x) if x.is_finite() => {
                Big::parse(&format!("{x:e}")).ok_or_else(|| bad("float"))?
            }
            Raw::F(_) => return Err(bad("not finite")),
            Raw::S(s) => Big::parse(&s).ok_or_else(|| bad(&s))?,
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fx::fx;

    #[test]
    fn grows_past_the_fixed_point_cap_and_round_trips() {
        let mut g = Gold::of(fx(9.0e14));
        for _ in 0..1000 {
            g += fx(9.0e14);
        }
        assert!(g > Fx::MAX);
        assert_eq!(g.to_fx(), Fx::MAX);
        let s = serde_json::to_string(&g).unwrap();
        assert_eq!(serde_json::from_str::<Gold>(&s).unwrap(), g);
        // 网页写回来的普通数
        assert_eq!(
            serde_json::from_str::<Gold>("1e21").unwrap().0.to_sci(1),
            "1e21"
        );
        assert_eq!(
            serde_json::from_str::<Gold>("1234.5").unwrap(),
            Gold::of(fx(1234.5))
        );
        g -= fx(1.0);
        assert!(g >= fx(5.0));
    }
}
