//! JS 的 `Math.pow`，逐位照 V8 的写法（`src/base/ieee754.cc` 的 `legacy::pow`，出自 fdlibm 的 e_pow.c）。
//! Rust 的 `powf` 走系统数学库，约一成的输入和 V8 差最后一位；写回期间要和 engine.js 逐项对照，所以照抄。
//! 换成定点数以后这个文件就用不上了。

#![allow(clippy::eq_op, clippy::if_same_then_else, clippy::excessive_precision)]

#[inline]
fn hi(d: f64) -> i32 {
    (d.to_bits() >> 32) as u32 as i32
}
#[inline]
fn lo(d: f64) -> u32 {
    d.to_bits() as u32
}
#[inline]
fn from_words(h: i32, l: u32) -> f64 {
    f64::from_bits(((h as u32 as u64) << 32) | l as u64)
}
#[inline]
fn set_lo(d: f64, l: u32) -> f64 {
    from_words(hi(d), l)
}
#[inline]
fn set_hi(d: f64, h: i32) -> f64 {
    from_words(h, lo(d))
}

/// fdlibm 的 scalbn（V8 同一份文件里的那个）。
fn scalbn(mut x: f64, n: i32) -> f64 {
    const TWO54: f64 = 1.80143985094819840000e+16;
    const TWOM54: f64 = 5.55111512312578270212e-17;
    const HUGE: f64 = 1.0e+300;
    const TINY: f64 = 1.0e-300;
    let mut hx = hi(x);
    let lx = lo(x);
    let mut k = (hx & 0x7ff00000) >> 20;
    if k == 0 {
        if (lx | (hx & 0x7fffffff) as u32) == 0 {
            return x;
        }
        x *= TWO54;
        hx = hi(x);
        k = ((hx & 0x7ff00000) >> 20) - 54;
        if n < -50000 {
            return TINY * x;
        }
    }
    if k == 0x7ff {
        return x + x;
    }
    k += n;
    if k > 0x7fe {
        return HUGE * HUGE.copysign(x);
    }
    if k > 0 {
        return set_hi(x, (hx & (0x800fffffu32 as i32)) | (k << 20));
    }
    if k <= -54 {
        if n > 50000 {
            return HUGE * HUGE.copysign(x);
        } else {
            return TINY * TINY.copysign(x);
        }
    }
    k += 54;
    x = set_hi(x, (hx & (0x800fffffu32 as i32)) | (k << 20));
    x * TWOM54
}

#[allow(clippy::excessive_precision, clippy::approx_constant)]
pub fn pow(x: f64, y: f64) -> f64 {
    const BP: [f64; 2] = [1.0, 1.5];
    const DP_H: [f64; 2] = [0.0, 5.84962487220764160156e-01];
    const DP_L: [f64; 2] = [0.0, 1.35003920212974897128e-08];
    const ZERO: f64 = 0.0;
    const ONE: f64 = 1.0;
    const TWO: f64 = 2.0;
    const TWO53: f64 = 9007199254740992.0;
    const HUGE: f64 = 1.0e300;
    const TINY: f64 = 1.0e-300;
    const L1: f64 = 5.99999999999994648725e-01;
    const L2: f64 = 4.28571428578550184252e-01;
    const L3: f64 = 3.33333329818377432918e-01;
    const L4: f64 = 2.72728123808534006489e-01;
    const L5: f64 = 2.30660745775561754067e-01;
    const L6: f64 = 2.06975017800338417784e-01;
    const P1: f64 = 1.66666666666666019037e-01;
    const P2: f64 = -2.77777777770155933842e-03;
    const P3: f64 = 6.61375632143793436117e-05;
    const P4: f64 = -1.65339022054652515390e-06;
    const P5: f64 = 4.13813679705723846039e-08;
    const LG2: f64 = 6.93147180559945286227e-01;
    const LG2_H: f64 = 6.93147182464599609375e-01;
    const LG2_L: f64 = -1.90465429995776804525e-09;
    const OVT: f64 = 8.0085662595372944372e-0017;
    const CP: f64 = 9.61796693925975554329e-01;
    const CP_H: f64 = 9.61796700954437255859e-01;
    const CP_L: f64 = -7.02846165095275826516e-09;
    const IVLN2: f64 = 1.44269504088896338700e+00;
    const IVLN2_H: f64 = 1.44269502162933349609e+00;
    const IVLN2_L: f64 = 1.92596299112661746887e-08;

    let (hx, lx) = (hi(x), lo(x));
    let (hy, ly) = (hi(y), lo(y));
    let mut ix = hx & 0x7fffffff;
    let iy = hy & 0x7fffffff;

    if (iy as u32 | ly) == 0 {
        return ONE;
    }
    if ix > 0x7ff00000
        || (ix == 0x7ff00000 && lx != 0)
        || iy > 0x7ff00000
        || (iy == 0x7ff00000 && ly != 0)
    {
        return x + y;
    }

    let mut yisint = 0;
    if hx < 0 {
        if iy >= 0x43400000 {
            yisint = 2;
        } else if iy >= 0x3ff00000 {
            let k = (iy >> 20) - 0x3ff;
            if k > 20 {
                let j = (ly >> (52 - k)) as i32;
                if ((j as u32) << (52 - k)) == ly {
                    yisint = 2 - (j & 1);
                }
            } else if ly == 0 {
                let j = iy >> (20 - k);
                if (j << (20 - k)) == iy {
                    yisint = 2 - (j & 1);
                }
            }
        }
    }

    if ly == 0 {
        if iy == 0x7ff00000 {
            if ((ix - 0x3ff00000) as u32 | lx) == 0 {
                return y - y;
            } else if ix >= 0x3ff00000 {
                return if hy >= 0 { y } else { ZERO };
            } else {
                return if hy < 0 { -y } else { ZERO };
            }
        }
        if iy == 0x3ff00000 {
            return if hy < 0 { ONE / x } else { x };
        }
        if hy == 0x40000000 {
            return x * x;
        }
        if hy == 0x3fe00000 && hx >= 0 {
            return x.sqrt();
        }
    }

    let mut ax = x.abs();
    if lx == 0 && (ix == 0x7ff00000 || ix == 0 || ix == 0x3ff00000) {
        let mut z = ax;
        if hy < 0 {
            z = ONE / z;
        }
        if hx < 0 {
            if ((ix - 0x3ff00000) | yisint) == 0 {
                z = f64::NAN;
            } else if yisint == 1 {
                z = -z;
            }
        }
        return z;
    }

    // C 里是 (hx >> 31) + 1：hx 为负得 0，否则得 1
    let mut n: i32 = (hx >> 31) + 1;
    if (n | yisint) == 0 {
        return f64::NAN;
    }
    let mut s = ONE;
    if (n | (yisint - 1)) == 0 {
        s = -ONE;
    }

    let (t1, t2);
    if iy > 0x41e00000 {
        if iy > 0x43f00000 {
            if ix <= 0x3fefffff {
                return if hy < 0 { HUGE * HUGE } else { TINY * TINY };
            }
            if ix >= 0x3ff00000 {
                return if hy > 0 { HUGE * HUGE } else { TINY * TINY };
            }
        }
        if ix < 0x3fefffff {
            return if hy < 0 {
                s * HUGE * HUGE
            } else {
                s * TINY * TINY
            };
        }
        if ix > 0x3ff00000 {
            return if hy > 0 {
                s * HUGE * HUGE
            } else {
                s * TINY * TINY
            };
        }
        let t = ax - ONE;
        let w = (t * t) * (0.5 - t * (0.3333333333333333333333 - t * 0.25));
        let u = IVLN2_H * t;
        let v = t * IVLN2_L - w * IVLN2;
        let tt = set_lo(u + v, 0);
        t1 = tt;
        t2 = v - (t1 - u);
    } else {
        n = 0;
        if ix < 0x00100000 {
            ax *= TWO53;
            n -= 53;
            ix = hi(ax);
        }
        n += (ix >> 20) - 0x3ff;
        let j = ix & 0x000fffff;
        ix = j | 0x3ff00000;
        let k: usize;
        if j <= 0x3988E {
            k = 0;
        } else if j < 0xBB67A {
            k = 1;
        } else {
            k = 0;
            n += 1;
            ix -= 0x00100000;
        }
        ax = set_hi(ax, ix);

        let u = ax - BP[k];
        let v = ONE / (ax + BP[k]);
        let ss = u * v;
        let s_h = set_lo(ss, 0);
        let t_h = set_hi(
            ZERO,
            ((ix >> 1) | 0x20000000) + 0x00080000 + ((k as i32) << 18),
        );
        let t_l = ax - (t_h - BP[k]);
        let s_l = v * ((u - s_h * t_h) - s_h * t_l);
        let mut s2 = ss * ss;
        let mut r = s2 * s2 * (L1 + s2 * (L2 + s2 * (L3 + s2 * (L4 + s2 * (L5 + s2 * L6)))));
        r += s_l * (s_h + ss);
        s2 = s_h * s_h;
        let t_h = set_lo(3.0 + s2 + r, 0);
        let t_l = r - ((t_h - 3.0) - s2);
        let u = s_h * t_h;
        let v = s_l * t_h + t_l * ss;
        let p_h = set_lo(u + v, 0);
        let p_l = v - (p_h - u);
        let z_h = CP_H * p_h;
        let z_l = CP_L * p_h + p_l * CP + DP_L[k];
        let t = n as f64;
        t1 = set_lo(((z_h + z_l) + DP_H[k]) + t, 0);
        t2 = z_l - (((t1 - t) - DP_H[k]) - z_h);
    }

    let y1 = set_lo(y, 0);
    let p_l = (y - y1) * t1 + y * t2;
    let mut p_h = y1 * t1;
    let mut z = p_l + p_h;
    let j = hi(z);
    let i = lo(z);
    if j >= 0x40900000 {
        if ((j - 0x40900000) as u32 | i) != 0 {
            return s * HUGE * HUGE;
        } else if p_l + OVT > z - p_h {
            return s * HUGE * HUGE;
        }
    } else if (j & 0x7fffffff) >= 0x4090cc00 {
        if ((j.wrapping_sub(0xc090cc00u32 as i32)) as u32 | i) != 0 {
            return s * TINY * TINY;
        } else if p_l <= z - p_h {
            return s * TINY * TINY;
        }
    }
    let i = j & 0x7fffffff;
    let mut k = (i >> 20) - 0x3ff;
    let mut n: i32 = 0;
    if i > 0x3fe00000 {
        n = j.wrapping_add(0x00100000 >> (k + 1));
        k = ((n & 0x7fffffff) >> 20) - 0x3ff;
        let t = set_hi(ZERO, n & !(0x000fffff >> k));
        n = ((n & 0x000fffff) | 0x00100000) >> (20 - k);
        if j < 0 {
            n = -n;
        }
        p_h -= t;
    }
    let t = set_lo(p_l + p_h, 0);
    let u = t * LG2_H;
    let v = (p_l - (t - p_h)) * LG2 + t * LG2_L;
    z = u + v;
    let w = v - (z - u);
    let t = z * z;
    let t1 = z - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
    let r = (z * t1) / ((t1 - TWO) - (w + z * w));
    z = ONE - (r - z);
    let mut j = hi(z);
    j = j.wrapping_add(((n as u32) << 20) as i32);
    if (j >> 20) <= 0 {
        z = scalbn(z, n);
    } else {
        z = set_hi(z, hi(z).wrapping_add(((n as u32) << 20) as i32));
    }
    s * z
}

#[cfg(test)]
mod tests {
    /// node 的 Math.pow 算出来的（种子输入加几个边界）。
    #[test]
    fn matches_v8() {
        let cases: &[(f64, f64, u64)] = &[
            (
                0.5750090003246483f64,
                -4.73848847427335f64,
                0x402b87b961faa220u64,
            ),
            (1.08f64, 60f64, 0x40595073bb2aec0fu64),
            (1.6f64, 8.346005276937973f64, 0x40494464b2a6ddbeu64),
            (1.1566993059016297f64, 17f64, 0x4027c19a41d30a22u64),
            (0.95f64, -8.118215351420554f64, 0x3ff8439d64e15c53u64),
            (3f64, 54f64, 0x45480cd7c79aad10u64),
            (
                1.4741205072957653f64,
                27.387715837633102f64,
                0x40e427ed6de38c64u64,
            ),
            (1.3f64, 30f64, 0x40a477fdc50125feu64),
            (2f64, 10.776654882718184f64, 0x409b691437386a72u64),
            (1.3975136134179837f64, 2f64, 0x3fff3fab612cd3d4u64),
            (1.15f64, -7.8615345982189915f64, 0x3fd5549e1d5746a4u64),
            (1.08f64, 42f64, 0x403956e848b9d866u64),
            (
                1.8738390145235877f64,
                -9.692072551554103f64,
                0x3f629f7aeade6c5du64,
            ),
            (1.12f64, 30f64, 0x403df5bd74c40538u64),
            (0.95f64, -7.326310499257553f64, 0x3ff74c5bc015deccu64),
            (2.7524579233734205f64, 54f64, 0x44dd6c789a13a277u64),
            (1.25f64, 13.559065714273167f64, 0x40349b5322d3fbf8u64),
            (1.3f64, 74f64, 0x41b01c170dd3320fu64),
            (
                2.6923337810171457f64,
                11.077151103446795f64,
                0x40ec65a38c2c6606u64,
            ),
            (1.05f64, 7f64, 0x3ff6837bbb97f125u64),
            (1.15f64, 16.15675849195419f64, 0x4023213a52dac710u64),
            (0.9892793053990601f64, 56f64, 0x3fe17fb53b4faa0eu64),
            (1.6f64, 26.412833219586325f64, 0x410e0f8114325cc0u64),
            (1.12f64, 60f64, 0x408c0cc68510effbu64),
            (
                0.7243303439809616f64,
                -8.101419451693733f64,
                0x402b460785afb03fu64,
            ),
            (3f64, 58f64, 0x45ae7041189fc309u64),
            (1.25f64, 3.129369045202326f64, 0x40001527827d1939u64),
            (1.4724301382538072f64, 60f64, 0x42068064283534bdu64),
            (2f64, 29.641495421361874f64, 0x41c8f5892e2053b9u64),
            (1.05f64, 29f64, 0x401076ec3fe042fbu64),
            (
                0.8590947184404798f64,
                29.302011448564947f64,
                0x3f87e93f83d6386bu64,
            ),
            (1.08f64, 57f64, 0x405418644c908f66u64),
            (1.6f64, 20.134233399356823f64, 0x40c92645d8445aebu64),
            (1.2897008037239786f64, 5f64, 0x400c8b99c30f4be9u64),
            (0.95f64, 15.265388724052062f64, 0x3fdd3fef935f73ceu64),
            (3f64, 70f64, 0x46deda90e9fbe408u64),
            (
                0.9658874584552307f64,
                7.456456226043613f64,
                0x3fe8b40ca3f71000u64,
            ),
            (1.3f64, 61f64, 0x416105454a62dcacu64),
            (2f64, 9.109270600187255f64, 0x40814248d44bc6e9u64),
            (0.7746631553627845f64, 21f64, 0x3f73381097444873u64),
            (-2.5f64, 3f64, 0xc02f400000000000u64),
            (1e-310f64, 0.7f64, 0x12e1a66c1e139f6fu64),
            (1.0000001f64, 3000000000f64, 0x5afc05a56d6753a4u64),
            (0.999f64, -100000f64, 0x48f4469adc1762d6u64),
            (2f64, -1074f64, 0x0000000000000001u64),
            (1.15f64, 63f64, 0x40ba0b839b8d96edu64),
        ];
        for &(x, y, js) in cases {
            assert_eq!(super::pow(x, y).to_bits(), js, "pow({x}, {y})");
        }
    }
}
