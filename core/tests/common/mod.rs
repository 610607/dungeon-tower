//! 对照测试共用：仓库根目录、两份局面 JSON 找第一处不同。
#![allow(dead_code)]

use serde_json::Value;

pub fn root() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .to_path_buf()
}

/// 找第一处不同，报路径。键两边都看；值为 null 和没有这个键算一样。
pub fn diff(a: &Value, b: &Value, at: &str) -> Option<String> {
    match (a, b) {
        (Value::Object(x), Value::Object(y)) => {
            for k in x.keys().chain(y.keys()) {
                let p = format!("{at}.{k}");
                match (x.get(k), y.get(k)) {
                    (Some(u), Some(v)) => {
                        if let Some(d) = diff(u, v, &p) {
                            return Some(d);
                        }
                    }
                    (None, Some(Value::Null)) | (Some(Value::Null), None) => {}
                    (u, v) => return Some(format!("{p}: rust {u:?} / js {v:?}")),
                }
            }
            None
        }
        (Value::Array(x), Value::Array(y)) if x.len() == y.len() => x
            .iter()
            .zip(y)
            .enumerate()
            .find_map(|(i, (u, v))| diff(u, v, &format!("{at}[{i}]"))),
        (Value::Number(x), Value::Number(y))
            if x.as_f64().map(f64::to_bits) == y.as_f64().map(f64::to_bits) =>
        {
            None
        }
        (Value::Number(x), Value::Number(y)) if x.as_f64() == y.as_f64() => None,
        _ if a == b => None,
        _ => Some(format!("{at}: rust {a} / js {b}")),
    }
}
