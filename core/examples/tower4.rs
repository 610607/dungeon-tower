//! 总案的整塔实验（#235）：四位层主各带表里的部下和道具，挂一段，看每层拦下几成。
//! cargo run --profile fast --example tower4 -- [种子] [局内分钟] [地区]
use std::collections::BTreeMap;
use tower::fx::{fx, Fx};

const SETUP: [(&str, [&str; 2], [&str; 2]); 4] = [
    ("lich", ["zombie", "skeleton"], ["bog", "cold_spring"]),
    ("doppel", ["slime", "alchemist"], ["wisp_t", "barrel"]),
    ("salamander", ["snow_wolf", "witch"], ["brazier", "shroom"]),
    ("shade", ["bannerman", "mimic"], ["chest", "spikes"]),
];

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let seed: u32 = a.get(1).and_then(|x| x.parse().ok()).unwrap_or(7);
    let min: usize = a.get(2).and_then(|x| x.parse().ok()).unwrap_or(60);
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap();
    let json = std::fs::read_to_string(root.join("content/tower.json")).unwrap();
    let mut g = tower::Game::from_json(&json, seed).unwrap();
    if let Some(r) = a.get(3) {
        g.s.open.push(r.as_str().into());
        g.set_region(r);
    }
    // 清掉开局的东西，照表搭四层
    let blank = {
        let mut f = g.s.floors[0].clone();
        f.boss = None;
        f.mobs.iter_mut().for_each(|x| *x = None);
        f.items.iter_mut().for_each(|x| *x = None);
        f
    };
    g.s.floors.clear();
    g.s.mobs.clear();
    g.s.items.clear();
    g.s.bosses.clear();
    g.s.visitors.clear();
    for (fi, (lord, mobs, items)) in SETUP.iter().enumerate() {
        let mut f = blank.clone();
        f.depth = Fx::from(fi);
        g.s.floors.push(f);
        let b = g.new_boss(lord);
        let bu = b.uid;
        g.s.bosses.push(b);
        let hp = g.boss_max(g.boss_ref(bu).unwrap()).hp;
        g.boss_mut(bu).unwrap().hp = hp;
        g.s.floors[fi].boss = Some(bu);
        for (i, id) in mobs.iter().enumerate() {
            let m = g.new_mob(id, Fx::ONE, vec![]);
            let u = m.uid;
            g.s.mobs.push(m);
            let hp = g.mob_max(g.mob_ref(u).unwrap()).hp;
            g.mob_mut(u).unwrap().hp = hp;
            g.s.floors[fi].mobs[i] = Some(u);
        }
        for (i, id) in items.iter().enumerate() {
            let it = g.new_item(id, Fx::ONE, vec![]);
            g.s.floors[fi].items[i] = Some(it.uid);
            g.s.items.push(it);
        }
    }
    // 每名来客：到过哪几层、在哪层怎么结束的
    let mut seen: BTreeMap<u32, (usize, Option<String>)> = BTreeMap::new();
    let mut rx: BTreeMap<(usize, String), usize> = BTreeMap::new();
    for _ in 0..min * 600 {
        g.step(fx(0.1));
        for x in g.drain_fx() {
            if x["type"] == "react" {
                let k = (
                    x["fi"].as_u64().unwrap_or(0) as usize,
                    x["rid"].as_str().unwrap_or("").to_string(),
                );
                *rx.entry(k).or_default() += 1;
            }
        }
        for v in &g.s.visitors {
            if v.entered || v.done {
                seen.insert(v.id as u32, (v.fi, v.end.clone()));
            }
        }
    }
    let n = SETUP.len();
    let mut came = vec![0usize; n];
    let mut ends: Vec<BTreeMap<String, usize>> = vec![BTreeMap::new(); n];
    for (fi, end) in seen.values() {
        for c in came.iter_mut().take(fi + 1) {
            *c += 1;
        }
        // 结束的那一拍就被收走的，看不到结局，记成“留下”
        let e = end.clone().unwrap_or_else(|| "out".into());
        *ends[*fi].entry(e).or_default() += 1;
    }
    println!(
        "种子 {seed}，{min} 分钟，地区 {}：整队拦下 {} 失守 {}",
        g.s.region, g.s.parties_stopped, g.s.parties_lost
    );
    for fi in 0..n {
        let out: usize = ends[fi]
            .iter()
            .filter(|(k, _)| k.as_str() != "escaped")
            .map(|(_, v)| v)
            .sum();
        let r: Vec<String> = rx
            .iter()
            .filter(|((f, _), _)| *f == fi)
            .map(|((_, k), v)| format!("{k} {v}"))
            .collect();
        println!(
            "第 {} 层 {}：来 {} 人，留下 {} 人（{:.0}%）{:?}；反应 {}",
            fi + 1,
            SETUP[fi].0,
            came[fi],
            out,
            100.0 * out as f64 / came[fi].max(1) as f64,
            ends[fi],
            r.join("，")
        );
    }
}
