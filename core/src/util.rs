//! 和 JS 一样的取整和小工具（定点数，见 `fx`）。

use crate::fx::Fx;

/// JS 的 `Math.round`：一半往正无穷进。
#[inline]
pub fn round(x: Fx) -> Fx {
    x.round()
}

/// JS 里的 `r2`：保留两位小数（一半往正无穷进）。
#[inline]
pub fn r2(x: Fx) -> Fx {
    if x.is_nan() {
        return x;
    }
    Fx((x.0 + 50).div_euclid(100) * 100)
}

/// JS 的 `x || d`（数）：0、NaN 当没有。
#[inline]
pub fn or(x: Option<Fx>, d: Fx) -> Fx {
    match x {
        Some(v) if v.0 != 0 && !v.is_nan() => v,
        _ => d,
    }
}

/// JS 的 `x ?? d`。
#[inline]
pub fn nn(x: Option<Fx>, d: Fx) -> Fx {
    x.unwrap_or(d)
}

/// JS 的 `Math.max(a, b)`：有 NaN 就是 NaN。
#[inline]
pub fn max(a: Fx, b: Fx) -> Fx {
    a.max(b)
}

/// JS 的 `Math.min(a, b)`。
#[inline]
pub fn min(a: Fx, b: Fx) -> Fx {
    a.min(b)
}

/// JS 的 `Math.pow`（定点）。
#[inline]
pub fn pow(a: Fx, b: Fx) -> Fx {
    a.pow(b)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fx::fx;

    #[test]
    fn round_like_js() {
        assert_eq!(round(fx(2.5)), fx(3.0));
        assert_eq!(round(fx(-2.5)), fx(-2.0));
        assert_eq!(round(fx(-0.4)), Fx::ZERO);
        assert_eq!(r2(fx(1.005)), fx(1.01));
    }
}

/// 计数表加一笔：键已经在表里就不另拼一份字符串。
#[inline]
pub fn bump(m: &mut crate::data::Map<crate::fx::Fx>, k: &str, n: crate::fx::Fx) {
    match m.get_mut(k) {
        Some(x) => *x += n,
        None => {
            m.insert(k.to_string(), crate::fx::Fx::ZERO + n);
        }
    }
}
