//! 玩家操作和读档：机器人照常操作，另外每次再随手点几个按钮（参数从局面里随机挑，也有不合法的），
//! 每小时存一次档、隔一段时间再读回来（补离线收益、重新播种）。Rust 照着同一串操作做，
//! 每分钟比一次整份局面，每个操作的成败也要一样。要本机有 node；没有就跳过。

mod common;

use common::{diff, root};
use serde_json::Value;
use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};

const JS: &str = r#"
const fs=require("fs"),path=require("path");
const root=process.argv[1];
const DATA=JSON.parse(fs.readFileSync(path.join(root,"content/tower.json"),"utf8"));
const {createGame}=require(path.join(root,"web/engine.js"));
const seed=+process.argv[2], steps=+process.argv[3], every=+process.argv[4], per=+process.argv[5];
const g=createGame(DATA,null,{seed});
const act=require(path.join(root,"playtest/policy.js"))(g,DATA);
let x=(seed*2654435761>>>0)||1;
const r=n=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x%n;};
const one=a=>a.length?a[r(a.length)]:undefined;
const S=()=>g.state;
const uids=l=>(l||[]).map(o=>o.uid).concat([987654]);
const gear=()=>one(uids(S().items).concat(uids(S().mobs)));
const kinds=["item","mob","boss"];
const own=()=>S().bosses.flatMap(b=>(DATA.bosses.find(d=>d.id===b.id).own||[]));
const forms=()=>DATA.mobs.flatMap(m=>(m.forms||[]).map(f=>[m.id,f.id]));
const hunts=rid=>g.huntInfo(rid).options.concat(["", "mob:nope"]);
const M={
  openPack:()=>[], buyRune:()=>[one(DATA.runes.map(x=>x.id).concat(["slot_cap","nope"]))],
  mergeAll:()=>[], cubeMerge:()=>[r(4),one(["item","mob"])], deployAll:()=>[], autoFill:()=>[one(kinds)],
  install:()=>{const k=one(kinds);const p=k==="item"?S().items:k==="mob"?S().mobs:S().bosses;return [k,one(uids(p)),r(S().floors.length+1),r(5)];},
  uninstall:()=>{const k=one(kinds);const p=k==="item"?S().items:k==="mob"?S().mobs:S().bosses;return [k,one(uids(p))];},
  mergeGlyph:()=>[one(uids(S().glyphs))], socketGlyph:()=>[gear(),one(uids(S().glyphs))],
  unsocketGlyph:()=>[gear(),r(4)], scrapGlyph:()=>[one(uids(S().glyphs))],
  scrap:()=>[one(uids(S().items))], scrapMob:()=>[one(uids(S().mobs))], scrapAll:()=>[r(3),one(["item","mob",undefined])],
  merge:()=>[one(uids(S().items))], mergeMob:()=>[one(uids(S().mobs))],
  reroll:()=>[gear(),r(4)], reforge:()=>[gear(),r(4)], raiseIlvl:()=>[gear()],
  buySlot:()=>[r(4),one(["item","mob"])], dig:()=>[], buySkillSlot:()=>[],
  setSkill:()=>[r(S().slots.length+1),one(S().skills.concat([null,"nope"]))],
  feedBoss:()=>[one(uids(S().bosses))], levelBoss:()=>[one(uids(S().bosses))],
  buyBossTal:()=>[one(uids(S().bosses)),one((DATA.boss_tree||[]).map(n=>n.id).concat(own(),["nope"]))],
  resetBossTal:()=>[one(uids(S().bosses))],
  setForm:()=>{const f=one(forms());return r(2)?[one(uids(S().mobs)),f&&f[1]]:[f&&f[0],r(3)?f&&f[1]:null];},
  awaken:()=>[one(uids(S().bosses))], recruit:()=>[one(uids(S().jail).concat((S().jail||[]).map(e=>e.id)))],
  release:()=>[one((S().jail||[]).map(e=>e.id).concat([987654]))],
  setHeat:()=>[r(25)], setAutoHeat:()=>[!!r(2)], setAutoOpen:()=>[!!r(4)], setAutoScrap:()=>[!!r(2),r(5)],
  setAutoFeat:()=>[one(g.AUTO_FEATS.concat(["nope"])),!!r(3)],
  setHunt:()=>{const rid=one(DATA.regions.map(x=>x.id));return [rid,one(hunts(rid))];},
  lockItem:()=>[gear()], markSeen:()=>[one(uids(S().items).concat(uids(S().bosses)))], markAllSeen:()=>[one(kinds.concat([undefined]))],
  setRegion:()=>[one(DATA.regions.map(x=>x.id))], startRaid:()=>[],
};
const names=Object.keys(M);
const out=o=>process.stdout.write(JSON.stringify(o)+"\n");
let saved=null;
for(let t=1;t<=steps;t++){
  g.step(0.1);g.drainFx();
  if((t-1)%150===0){
    act();
    const c=[];
    for(let i=0;i<per;i++){const n=one(names),a=M[n]();const res=g[n](...a);c.push([n,a.map(v=>v===undefined?null:v),!!(res&&res.ok)]);}
    out({t,c});
  }
  if(t%36000===0){const d=JSON.parse(g.exportSave());d.S.lastSeen=1e12;saved=JSON.stringify(d);}
  if(saved&&t%36000===18000){const now=1e12+(t%72000===18000?600e3:4*3600e3);g.loadSave(saved,now);g.drainFx();out({t,load:saved,now});saved=null;}
  if(t%every===0){const s=g.state;const l=s.lastSeen;delete s.lastSeen;out({t,S:s});s.lastSeen=l;}
}
"#;

fn run(seed: u32, steps: usize, every: usize, per: usize) {
    let mut child = match Command::new("node")
        .arg("-e")
        .arg(JS)
        .arg(root())
        .args([seed, steps as u32, every as u32, per as u32].map(|x| x.to_string()))
        .stdout(Stdio::piped())
        .spawn()
    {
        Ok(c) => c,
        Err(_) => {
            eprintln!("没有 node，跳过");
            return;
        }
    };
    let out = BufReader::new(child.stdout.take().unwrap());
    let json = std::fs::read_to_string(root().join("content/tower.json")).unwrap();
    let mut g = tower::Game::from_json(&json, seed).unwrap();
    let mut bot = tower::bot::Bot::new();
    let mut t = 0usize;
    let fail = |child: &mut std::process::Child, t: usize, msg: String| -> ! {
        let _ = child.kill();
        panic!(
            "种子 {seed}，第 {t} 步（局内 {:.1} 秒）：{msg}",
            t as f64 * 0.1
        );
    };
    for line in out.lines() {
        let v: Value = serde_json::from_str(&line.unwrap()).unwrap();
        let to = v["t"].as_u64().unwrap() as usize;
        while t < to {
            g.step(0.1);
            g.drain_fx();
            if t.is_multiple_of(150) {
                bot.act(&mut g);
            }
            t += 1;
        }
        if let Some(c) = v.get("c").and_then(Value::as_array) {
            for x in c {
                let name = x[0].as_str().unwrap();
                let args = x[1].as_array().unwrap();
                let ok = g.cmd(name, args)["ok"].as_bool().unwrap_or(false);
                if ok != x[2].as_bool().unwrap() {
                    fail(
                        &mut child,
                        t,
                        format!("{name}{args:?}：rust ok={ok} / js ok={}", x[2]),
                    );
                }
            }
        } else if let Some(raw) = v.get("load").and_then(Value::as_str) {
            if !g.load_save(raw, v["now"].as_f64().unwrap()) {
                fail(&mut child, t, "读档失败".into());
            }
            g.drain_fx();
        } else {
            let mut rs = serde_json::to_value(&g.s).unwrap();
            rs.as_object_mut().unwrap().remove("lastSeen");
            if let Some(d) = diff(&rs, &v["S"], "S") {
                fail(&mut child, t, d);
            }
        }
    }
    assert_eq!(t, steps, "JS 那边没跑完");
}

#[test]
fn commands_match_js() {
    for seed in [7u32, 1, 12345] {
        // 两个钟头（局内），每分钟比一次，每次机器人操作后再随手点 6 下
        run(seed, 72000, 600, 6);
    }
    // 长局只在本机按需跑：TOWER_LONG=分钟
    if let Some(m) = std::env::var("TOWER_LONG")
        .ok()
        .and_then(|x| x.parse::<usize>().ok())
    {
        run(3, m * 600, 6000, 6);
    }
}
