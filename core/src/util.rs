//! 和 JS 一样的取整和小工具。

/// JS 的 `Math.round`：一半往正无穷进。
#[inline]
pub fn round(x: f64) -> f64 {
    let f = x.floor();
    if x - f >= 0.5 {
        f + 1.0
    } else {
        f
    }
}

/// JS 里的 `r2`：保留两位小数。
#[inline]
pub fn r2(x: f64) -> f64 {
    round(x * 100.0) / 100.0
}

/// JS 的 `x || d`（数）：0、NaN 当没有。
#[inline]
pub fn or(x: Option<f64>, d: f64) -> f64 {
    match x {
        Some(v) if v != 0.0 && !v.is_nan() => v,
        _ => d,
    }
}

/// JS 的 `x ?? d`。
#[inline]
pub fn nn(x: Option<f64>, d: f64) -> f64 {
    x.unwrap_or(d)
}

/// JS 的 `Math.max(a, b)`：有 NaN 就是 NaN（Rust 的 `f64::max` 会丢掉 NaN）。
#[inline]
pub fn max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a > b {
        a
    } else {
        b
    }
}

/// JS 的 `Math.min(a, b)`。
#[inline]
pub fn min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a < b {
        a
    } else {
        b
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_like_js() {
        assert_eq!(round(2.5), 3.0);
        assert_eq!(round(-2.5), -2.0);
        assert_eq!(round(0.49999999999999994), 0.0);
        assert_eq!(round(-0.4), 0.0);
        assert_eq!(r2(1.005), 1.0); // 1.005*100 = 100.49999999999999
    }
}
