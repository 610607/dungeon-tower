//! 给网页（和 node）的接口：一个调用进、一个调用出，都是 JSON 文本。
//! 不用 wasm-bindgen：网页先 `tw_alloc` 一块内存写进请求，`tw_call` 处理，结果在 `tw_out`/`tw_out_len`。
//!
//! 请求：
//! 可以同时开好几局：`new` 给一个编号 `g`，以后的请求都带上它。
//! - `{"op":"new","data":"<tower.json 文本>","seed":n,"saved":"<存档>"|null,"now":毫秒,"defer":bool}` → `{"ok":true,"g":编号,"loaded":bool,"loadErr":读不成的原因键|null}`
//! - `{"op":"free","g":编号}` → 关掉这一局
//! - `{"op":"step","n":步数,"dt":秒}` → `{"ok":true}`
//! - `{"op":"state"}` → 局面 S
//! - `{"op":"battle","fi":楼层索引}` → 当前战位与战斗读数，不消费 state/diff 的变化
//! - `{"op":"diff"}` → `{"set":{键:值},"del":[键]}`：和上一次 state/diff 给出去的比，只给变了的顶层键（网页每帧用这个）
//! - `{"op":"fx"}` → 攒下的效果
//! - `{"op":"cmd","name":…,"args":[…]}` → 操作结果
//! - `{"op":"q","name":…,"args":[…]}` → 查询结果
//! - `{"op":"save","now":毫秒}` → 存档文本（lastSeen = now）
//! - `{"op":"load","raw":"<存档>","now":毫秒}` → `{"ok":bool,"err":原因键}`（键是 `err.save.*`）
//! - `{"op":"put","S":局面}` → 整份换掉局面（测试和调试用）

use crate::fx::Fx;
use crate::game::Game;
use indexmap::IndexMap;
use serde_json::value::RawValue;
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};

thread_local! {
    static GAMES: RefCell<Vec<Option<Game>>> = const { RefCell::new(Vec::new()) };
    static OUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    /// 每一局上一次给出去的局面：顶层键 → 指纹（实体列表再记每个实体的指纹）
    static SENT: RefCell<Vec<HashMap<String, Mark>>> = const { RefCell::new(Vec::new()) };
}

#[derive(Default)]
struct Mark {
    whole: u64,
    each: HashMap<String, u64>,
}

fn hash_of(text: &str) -> u64 {
    let mut h = DefaultHasher::new();
    text.hash(&mut h);
    h.finish()
}

/// 实体的键，和 web/core.js 的 keyOf 一样：有 uid 用 uid，否则用 id。
#[derive(serde::Deserialize)]
struct KeyOf {
    uid: Option<Value>,
    id: Option<Value>,
}

fn key_of(text: &str) -> Option<String> {
    let k: KeyOf = serde_json::from_str(text).ok()?;
    match (k.uid, k.id) {
        (Some(u), _) if !u.is_null() => Some(format!("u{u}")),
        (_, Some(Value::Number(n))) => Some(format!("i{n}")),
        (_, Some(Value::String(t))) => Some(format!("i{t}")),
        _ => None,
    }
}

fn with_sent<R>(gi: usize, f: impl FnOnce(&mut HashMap<String, Mark>) -> R) -> R {
    SENT.with(|x| {
        let mut x = x.borrow_mut();
        if x.len() <= gi {
            x.resize_with(gi + 1, HashMap::new);
        }
        f(&mut x[gi])
    })
}

/// 一个顶层键现在的样子（除实体列表以外的键）：指纹，是实体列表的话还有（键序，每个实体的键、JSON 片段、指纹）。
#[allow(clippy::type_complexity)]
fn look(text: &str) -> (u64, Option<Vec<(String, &str, u64)>>) {
    if text.starts_with('[') {
        if let Ok(list) = serde_json::from_str::<Vec<&RawValue>>(text) {
            let keys: Option<Vec<String>> = list.iter().map(|v| key_of(v.get())).collect();
            if let Some(keys) = keys.filter(|k| !k.is_empty()) {
                let mut h = DefaultHasher::new();
                let rows: Vec<_> = keys
                    .into_iter()
                    .zip(list)
                    .map(|(k, v)| {
                        let e = hash_of(v.get());
                        k.hash(&mut h);
                        e.hash(&mut h);
                        (k, v.get(), e)
                    })
                    .collect();
                return (h.finish(), Some(rows));
            }
        }
    }
    (hash_of(text), None)
}

/// 局面排成 JSON，切成顶层键的片段。
fn parts(text: &str) -> Vec<(&str, &str)> {
    let m: IndexMap<&str, &RawValue> = serde_json::from_str(text).unwrap_or_default();
    m.into_iter().map(|(k, v)| (k, v.get())).collect()
}

/// 算指纹用：照 JSON 的样子走一遍，但小数直接按位喂进去（不排成文字，快得多）。
struct Bits;
impl serde_json::ser::Formatter for Bits {
    fn write_f64<W: ?Sized + std::io::Write>(&mut self, w: &mut W, v: f64) -> std::io::Result<()> {
        w.write_all(&v.to_bits().to_le_bytes())
    }
    fn write_f32<W: ?Sized + std::io::Write>(&mut self, w: &mut W, v: f32) -> std::io::Result<()> {
        w.write_all(&v.to_bits().to_le_bytes())
    }
}
struct HashW(DefaultHasher);
impl std::io::Write for HashW {
    fn write(&mut self, b: &[u8]) -> std::io::Result<usize> {
        self.0.write(b);
        Ok(b.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}
fn fast_hash<T: serde::Serialize>(v: &T) -> u64 {
    let mut ser = serde_json::Serializer::with_formatter(HashW(DefaultHasher::new()), Bits);
    v.serialize(&mut ser).unwrap();
    ser.into_inner().0.finish()
}

/// 实体列表：顶层键名，（实体键，指纹）。指纹用 fast_hash，整份和只给变了的两边算法一样。
struct Listed<'a> {
    name: &'static str,
    rows: Vec<(String, u64)>,
    text: Box<dyn Fn(usize) -> String + 'a>,
    all: Box<dyn Fn() -> String + 'a>,
}

fn listed<'a, T: serde::Serialize>(
    name: &'static str,
    list: &'a [T],
    key: impl Fn(&T) -> String,
) -> Listed<'a> {
    Listed {
        name,
        rows: list.iter().map(|x| (key(x), fast_hash(x))).collect(),
        text: Box::new(move |i| serde_json::to_string(&list[i]).unwrap()),
        all: Box::new(move || serde_json::to_string(list).unwrap()),
    }
}

/// 局面里的实体列表（道具、部下、首领、冒险者、符文、尸体）：每帧只有少数几个变。
fn lists(s: &crate::state::State) -> Vec<Listed<'_>> {
    let mut v = vec![
        listed("items", &s.items, |x| format!("u{}", x.uid)),
        listed("mobs", &s.mobs, |x| format!("u{}", x.uid)),
        listed("bosses", &s.bosses, |x| format!("u{}", x.uid)),
        listed("visitors", &s.visitors, |x| format!("i{}", x.id)),
        listed("glyphs", &s.glyphs, |x| format!("u{}", x.uid)),
    ];
    if let Some(b) = &s.bodies {
        v.push(listed("bodies", b, |x| format!("u{}", x.uid)));
    }
    v
}

fn whole_of(rows: &[(String, u64)]) -> u64 {
    let mut h = DefaultHasher::new();
    for (k, e) in rows {
        k.hash(&mut h);
        e.hash(&mut h);
    }
    h.finish()
}

/// 实体列表拿掉以后的其余部分排成 JSON（实体列表留空，片段里跳过）。
fn rest_text(g: &mut Game) -> String {
    let s = &mut g.s;
    let keep = (
        std::mem::take(&mut s.items),
        std::mem::take(&mut s.mobs),
        std::mem::take(&mut s.bosses),
        std::mem::take(&mut s.visitors),
        std::mem::take(&mut s.glyphs),
        s.bodies.take(),
    );
    let text = serde_json::to_string(&*s).unwrap();
    (s.items, s.mobs, s.bosses, s.visitors, s.glyphs, s.bodies) = keep;
    text
}

/// 整份局面，同时记下指纹。
fn full(gi: usize, g: &mut Game) -> String {
    let rest = rest_text(g);
    let text = serde_json::to_string(&g.s).unwrap();
    with_sent(gi, |sent| {
        sent.clear();
        let ls = lists(&g.s);
        for l in &ls {
            sent.insert(
                l.name.to_string(),
                Mark {
                    whole: whole_of(&l.rows),
                    each: l.rows.iter().cloned().collect(),
                },
            );
        }
        for (k, x) in parts(&rest) {
            if ls.iter().any(|l| l.name == k) {
                continue;
            }
            let (whole, rows) = look(x);
            sent.insert(
                k.to_string(),
                Mark {
                    whole,
                    each: rows
                        .iter()
                        .flatten()
                        .map(|(k, _, e)| (k.clone(), *e))
                        .collect(),
                },
            );
        }
    });
    text
}

/// 读条，键和 `seats` 一样，来客是 `visitor:编号`：`{p}` 是 0 到 1 的出手进度，
/// `walk` 是还在路上（`p` 是走了多少），`revive` 是倒着、离站起来走了多少。
/// 部下倒下要等层主拉，没有时间，`revive` 一直是 0。
fn meters(g: &Game, fi: usize) -> serde_json::Map<String, serde_json::Value> {
    let share = |x: Fx| x.max(Fx::ZERO).min(Fx::ONE);
    // 离下一次还剩 left，一轮 period
    let charge = |left: Fx, period: Fx| {
        let p = if period > Fx::ZERO {
            share(Fx::ONE - left / period)
        } else {
            Fx::ZERO
        };
        json!({ "p": p })
    };
    let fallen = |p: Fx| json!({ "p": 0, "revive": share(p) });
    let mut out = serde_json::Map::new();
    let f = &g.s.floors[fi];
    for &uid in f.items.iter().flatten() {
        if let Some(v) = g.item_ref(uid) {
            let period = g.item_cd(v.id.as_str());
            out.insert(
                format!("item:{uid}"),
                charge(v.cd_t.unwrap_or(period), period),
            );
        }
    }
    for &uid in f.mobs.iter().flatten() {
        if let Some(v) = g.mob_ref(uid) {
            let bar = if v.revive > Fx::ZERO {
                fallen(Fx::ZERO)
            } else {
                charge(v.atk_t, g.mob_max(v).aspd)
            };
            out.insert(format!("mob:{uid}"), bar);
        }
    }
    if let Some(v) = f.boss.and_then(|uid| g.boss_ref(uid)) {
        let bar = if v.revive > Fx::ZERO {
            fallen(Fx::ONE - v.revive / v.revive_max.unwrap_or(v.revive))
        } else {
            charge(v.cd, g.boss_max(v).cd)
        };
        out.insert(format!("boss:{}", v.uid), bar);
    }
    for v in g.s.visitors.iter().filter(|v| seen(v, fi)) {
        let bar = if v.state == "walk" {
            json!({ "p": share(v.progress), "walk": true })
        } else {
            charge(v.atk_t, v.aspd)
        };
        out.insert(format!("visitor:{}", v.id), bar);
    }
    out
}
/// 这名来客在这层看得到。
fn seen(v: &crate::state::Visitor, fi: usize) -> bool {
    !v.done && v.fi == fi && v.progress >= Fx::ZERO
}

/// The live table reads one floor. Leave the full-state diff cursor untouched so
/// later inventory commands can still observe all changes since their last read.
fn battle_view(g: &Game, fi: usize) -> String {
    let s = &g.s;
    let Some(f) = s.floors.get(fi) else {
        return "null".to_string();
    };
    let mut seats = serde_json::Map::new();
    for &uid in f.items.iter().flatten() {
        if let Some(v) = g.item_ref(uid) {
            seats.insert(format!("item:{uid}"), json!({"cdT":v.cd_t}));
        }
    }
    for &uid in f.mobs.iter().flatten() {
        if let Some(v) = g.mob_ref(uid) {
            seats.insert(
                format!("mob:{uid}"),
                json!({"hp":v.hp,"atkT":v.atk_t,"revive":v.revive,"st":v.st}),
            );
        }
    }
    if let Some(uid) = f.boss {
        if let Some(v) = g.boss_ref(uid) {
            seats.insert(
                format!("boss:{uid}"),
                json!({"hp":v.hp,"atkT":v.atk_t,"revive":v.revive,"st":v.st,"cd":v.cd}),
            );
        }
    }
    let visitors: Vec<_> = s
        .visitors
        .iter()
        .filter(|v| seen(v, fi))
        .map(|v| {
            json!({
                "id":v.id,"kind":v.kind,"nm":v.nm,"ilvl":v.ilvl,"elite":v.elite,
                "rar":v.rar,"leader":v.leader,"persona":v.persona,"lines":v.lines,
                "hp":v.hp,"hpMax":v.hp_max,"sp":v.sp,"spMax":v.sp_max,"st":v.st,
                "state":v.state,"progress":v.progress,"aspd":v.aspd,"atkT":v.atk_t
            })
        })
        .collect();
    let contract = s.contract.as_ref().map(|c| {
        json!({
            "active":c.active,"running":c.running,"left":c.left,"attempted":c.attempted,
            "crew":c.crew.iter().map(|v| v.kind).collect::<Vec<_>>()
        })
    });
    json!({
        "seats":seats,"visitors":visitors,"jail":s.jail,"seed":s.seed,"watch":s.watch,
        "chainCut":s.chain_cut,"kills":s.kills,"region":s.region,"magic":s.magic,"dust":s.dust,
        "meters":meters(g, fi),
        "capture":g.capture_open(),"leader":g.leader_open(),
        "full":Fx::from(s.jail.as_ref().map_or(0, Vec::len)) >= g.jail_cap(),
        "ransom":s.jail.iter().flatten().map(|e| (e.id.to_string(), json!(g.ransom_of(e.id)))).collect::<serde_json::Map<_, _>>(),
        "packs":s.packs.len(),"maps":s.maps,"time":s.time,"contract":contract,
        "log":f.log.as_ref().map(|log| &log.now),
        "inventory":[s.items.len(),s.mobs.len(),s.bosses.len(),s.glyphs.len(),s.floors.len()]
    })
    .to_string()
}

/// 只给变了的：`{"set":{键:值},"del":[键],"arr":{键:{"keys":[实体键],"set":{实体键:实体}}}}`。
/// 实体列表只给变了的那几个，加上现在的先后。
fn diff(gi: usize, g: &mut Game) -> String {
    let rest = rest_text(g);
    let m = parts(&rest);
    let js = |t: &str| serde_json::to_string(t).unwrap();
    let ls = lists(&g.s);
    with_sent(gi, |sent| {
        let mut set: Vec<String> = Vec::new();
        let mut arr: Vec<String> = Vec::new();
        let mut put_arr =
            |name: &str, keys: &mut dyn Iterator<Item = &str>, changed: Vec<(String, String)>| {
                let keys: Vec<String> = keys.map(js).collect();
                let changed: Vec<String> = changed
                    .into_iter()
                    .map(|(k, t)| format!("{}:{}", js(&k), t))
                    .collect();
                arr.push(format!(
                    "{}:{{\"keys\":[{}],\"set\":{{{}}}}}",
                    js(name),
                    keys.join(","),
                    changed.join(",")
                ));
            };
        for l in &ls {
            let whole = whole_of(&l.rows);
            let old = sent.get(l.name);
            if old.map(|o| o.whole) == Some(whole) {
                continue;
            }
            match old {
                Some(o) if !o.each.is_empty() => {
                    let changed = l
                        .rows
                        .iter()
                        .enumerate()
                        .filter(|(_, (k, e))| o.each.get(k) != Some(e))
                        .map(|(i, (k, _))| (k.clone(), (l.text)(i)))
                        .collect();
                    put_arr(l.name, &mut l.rows.iter().map(|(k, _)| k.as_str()), changed);
                }
                _ => set.push(format!("{}:{}", js(l.name), (l.all)())),
            }
            sent.insert(
                l.name.to_string(),
                Mark {
                    whole,
                    each: l.rows.iter().cloned().collect(),
                },
            );
        }
        for &(k, val) in &m {
            if ls.iter().any(|l| l.name == k) {
                continue;
            }
            let (whole, rows) = look(val);
            let old = sent.get(k);
            if old.map(|o| o.whole) == Some(whole) {
                continue;
            }
            match (&rows, old) {
                (Some(rows), Some(o)) if !o.each.is_empty() => {
                    let changed = rows
                        .iter()
                        .filter(|(key, _, e)| o.each.get(key) != Some(e))
                        .map(|(key, t, _)| (key.clone(), t.to_string()))
                        .collect();
                    put_arr(k, &mut rows.iter().map(|(key, _, _)| key.as_str()), changed);
                }
                _ => set.push(format!("{}:{}", js(k), val)),
            }
            sent.insert(
                k.to_string(),
                Mark {
                    whole,
                    each: rows
                        .iter()
                        .flatten()
                        .map(|(k, _, e)| (k.clone(), *e))
                        .collect(),
                },
            );
        }
        let del: Vec<String> = sent
            .keys()
            .filter(|k| !m.iter().any(|(x, _)| x == *k) && !ls.iter().any(|l| l.name == k.as_str()))
            .cloned()
            .collect();
        for k in &del {
            sent.remove(k);
        }
        format!(
            "{{\"set\":{{{}}},\"del\":{},\"arr\":{{{}}}}}",
            set.join(","),
            serde_json::to_string(&del).unwrap(),
            arr.join(",")
        )
    })
}

/// 处理一条请求，返回 JSON 文本。
pub fn call(req: &str) -> String {
    let r: Value = match serde_json::from_str(req) {
        Ok(v) => v,
        Err(e) => return json!({ "ok": false, "err": e.to_string() }).to_string(),
    };
    let op = r["op"].as_str().unwrap_or("");
    if op == "new" {
        let data = r["data"].as_str().unwrap_or("");
        let seed = r["seed"].as_f64().unwrap_or(1.0) as u32;
        let mut g = match Game::from_json(data, seed) {
            Ok(g) => g,
            Err(e) => return json!({ "ok": false, "err": e.to_string() }).to_string(),
        };
        let mut loaded = false;
        let mut err: Option<&str> = None;
        if let Some(saved) = r["saved"].as_str() {
            let res = g.try_load_save_with(
                saved,
                Fx::from_f64(r["now"].as_f64().unwrap_or(0.0)),
                r["defer"].as_bool().unwrap_or(false),
            );
            loaded = res.is_ok();
            err = res.err();
            if !loaded {
                g.start_new(seed);
            }
        }
        g.reopen_regions();
        let id = GAMES.with(|x| {
            let mut v = x.borrow_mut();
            v.push(Some(g));
            v.len() - 1
        });
        return json!({ "ok": true, "g": id, "loaded": loaded, "loadErr": err }).to_string();
    }
    let gi = r["g"].as_u64().unwrap_or(0) as usize;
    if op == "free" {
        GAMES.with(|x| {
            if let Some(slot) = x.borrow_mut().get_mut(gi) {
                *slot = None;
            }
        });
        return "{\"ok\":true}".to_string();
    }
    GAMES.with(|x| {
        let mut b = x.borrow_mut();
        let Some(g) = b.get_mut(gi).and_then(|s| s.as_mut()) else {
            return json!({ "ok": false, "err": "no game" }).to_string();
        };
        let args = r["args"].as_array().cloned().unwrap_or_default();
        let name = r["name"].as_str().unwrap_or("");
        match op {
            "step" => {
                // 手动编辑只在当前步进批次让自动镶嵌让位，不写入玩家设置。
                g.editing_sockets = r["editingSockets"].as_bool().unwrap_or(false);
                let dt = Fx::from_f64(r["dt"].as_f64().unwrap_or(0.1));
                for _ in 0..r["n"].as_u64().unwrap_or(1) {
                    g.step(dt);
                }
                g.editing_sockets = false;
                "{\"ok\":true}".to_string()
            }
            "state" => full(gi, g),
            "diff" => diff(gi, g),
            "battle" => r["fi"]
                .as_u64()
                .and_then(|i| usize::try_from(i).ok())
                .map(|i| battle_view(g, i))
                .unwrap_or_else(|| "null".to_string()),
            "fx" => serde_json::to_string(&g.drain_fx()).unwrap(),
            "trace_on" => {
                g.set_trace(r["on"].as_bool().unwrap_or(true));
                "{\"ok\":true}".to_string()
            }
            "trace" => serde_json::to_string(&g.drain_trace()).unwrap(),
            "cmd" => g.cmd(name, &args).to_string(),
            "q" => g.query(name, &args).to_string(),
            "save" => {
                g.s.last_seen = Fx::from_f64(r["now"].as_f64().unwrap_or(0.0));
                g.export_save()
            }
            "put" => match serde_json::from_value(r["S"].clone()) {
                Ok(s) => {
                    g.s = s;
                    g.reband_all();
                    "{\"ok\":true}".to_string()
                }
                Err(e) => json!({ "ok": false, "err": e.to_string() }).to_string(),
            },
            "load" => match g.try_load_save_with(
                r["raw"].as_str().unwrap_or(""),
                Fx::from_f64(r["now"].as_f64().unwrap_or(0.0)),
                r["defer"].as_bool().unwrap_or(false),
            ) {
                Ok(()) => json!({ "ok": true }).to_string(),
                Err(k) => json!({ "ok": false, "err": k }).to_string(),
            },
            _ => json!({ "ok": false, "err": "unknown op" }).to_string(),
        }
    })
}

/// 要一块 n 字节的内存放请求。
#[no_mangle]
pub extern "C" fn tw_alloc(n: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(n);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// 处理 `tw_alloc` 那块内存里的请求（处理完就还掉），返回结果的字节数。
///
/// # Safety
/// `p` 必须是 `tw_alloc(n)` 给的、写满了 n 字节 UTF-8 的那块。
#[no_mangle]
pub unsafe extern "C" fn tw_call(p: *mut u8, n: usize) -> usize {
    let req = String::from_raw_parts(p, n, n);
    let out = call(&req);
    OUT.with(|o| {
        let mut o = o.borrow_mut();
        *o = out.into_bytes();
        o.len()
    })
}

/// 上一次结果的地址。
#[no_mangle]
pub extern "C" fn tw_out() -> *const u8 {
    OUT.with(|o| o.borrow().as_ptr())
}
