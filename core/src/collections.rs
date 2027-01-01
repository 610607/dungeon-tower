//! 只读集合。节点内嵌，不允许按名字跳转，配置无环。
use crate::{
    data::Op,
    grow::Gear,
    state::{Glyph, Uid},
    Game,
};
use engine::rules::cards::{Kind::*, Preference::*, Rows, Schema, Spec};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeSet;
const SCHEMA: Schema = Schema(&[
    ("uid", Number),
    ("kind", Scalar),
    ("id", Scalar),
    ("rarity", Number),
    ("level", Number),
    ("tags", List),
    ("location", Scalar),
    ("locked", Scalar),
    ("junk", Scalar),
    ("labels", List),
    ("empty", Number),
    ("talent", Scalar),
    ("attack", Number),
    ("terms", List),
]);
fn apply_labels(rows: &mut Rows, labels: &std::collections::BTreeMap<String, Vec<String>>) {
    for (key, tags) in labels {
        if let Some(row) = rows.get_mut(key) {
            row["labels"] = json!(tags);
        }
    }
}

fn glyph(rows: &mut Rows, g: &Glyph, name: String, owner: Option<(Uid, usize)>) {
    let mut tags = vec![g.id];
    if g.when != g.id && g.when != "pulse" {
        tags.push(g.when);
    }
    rows.insert(format!("glyph:{}",g.uid),json!({"uid":g.uid,"kind":"glyph","id":name,"effect":g.id,"when":g.when,"aim":g.aim,"offer":g.offer,"tags":tags,
        "rarity":g.t.to_i64()-1,"talent":g.talent,"owner":owner,"location":if owner.is_some(){"socket"}else{"bag"},
        "locked":g.lock.unwrap_or(false),"v":g.v}));
}
fn collect(ops: &[Op], tags: &mut BTreeSet<String>) {
    for op in ops {
        if let Some(tag) = op.tag {
            tags.insert(tag.to_string());
        }
        collect(&op.then, tags);
        collect(&op.else_, tags);
    }
}
// 筛选、理牌和分面只读集合字段。完整集合保留原始词条，仓库按行取生效值。
#[derive(Clone, Copy)]
enum CardDetail {
    Index,
    Lines,
    Pages,
}

impl Game {
    /// 符文名 = 时机类-效果类（界面按这个分堆、取名）。
    pub(crate) fn glyph_name(&self, g: &Glyph) -> String {
        let wc = if g.when == "pulse" {
            crate::id::Id::of("steady")
        } else {
            self.db.affix(g.when).wc
        };
        format!("{wc}-{}", self.db.affix(g.id).ec)
    }
    fn card_rows(&self, detail: CardDetail) -> Rows {
        let mut rows = Rows::new();
        for g in &self.s.glyphs {
            glyph(&mut rows, g, self.glyph_name(g), None)
        }
        for gear in self
            .s
            .mobs
            .iter()
            .map(|m| Gear::Mob(m.uid))
            .chain(self.s.items.iter().map(|i| Gear::Item(i.uid)))
        {
            let mut tags = BTreeSet::new();
            let (uid, kind, id, level, locked, stats, says) = match gear {
                Gear::Mob(u) => {
                    let m = self.mob_ref(u).unwrap();
                    let stat = self.mob_max(m);
                    (
                        u,
                        "mob",
                        m.id,
                        m.lv,
                        m.lock.unwrap_or(false),
                        json!({"hp":stat.hp,"atk":stat.atk,"delay":stat.aspd}),
                        &self.db.mob(m.id).say,
                    )
                }
                Gear::Item(u) => {
                    let i = self.item_ref(u).unwrap();
                    let def = self.db.item(i.id);
                    if let Some(tag) = def.tag {
                        tags.insert(tag.to_string());
                    }
                    if let Some(ops) = &def.fx {
                        collect(ops, &mut tags)
                    }
                    (
                        u,
                        "item",
                        i.id,
                        i.ilvl.unwrap_or(i.enh),
                        i.lock,
                        Value::Null,
                        &def.say,
                    )
                }
            };
            for s in says {
                collect(&s.do_, &mut tags)
            }
            let lines = self.gear_lines(gear);
            for (n, l) in lines.iter().enumerate() {
                for p in 0..3 {
                    let slot = l.pos(p);
                    let (tag, _, _) = slot.eff(p);
                    if p != 1 && !tag.is_empty() && tag != "pulse" {
                        tags.insert(tag.to_string());
                    }
                    if let Some(g) = &slot.rune {
                        glyph(&mut rows, g, self.glyph_name(g), Some((uid, n * 3 + p)))
                    }
                }
            }
            let place = self.place_of(kind, uid).map(|p| [p.fi, p.si]);
            let slots = self.open_slots(gear);
            let empty = slots
                .iter()
                .filter(|&&k| lines[k / 3].pos(k % 3).rune.is_none())
                .count();
            let mut row = json!({"uid":uid,"kind":kind,"id":id,"visitorId":self.mob_ref(uid).and_then(|m|m.visitor_id),"tags":tags,"level":level.to_i64(),
                "location":if place.is_some(){"field"}else{"bag"},"place":place,"rarity":self.gear_rar(gear).to_i64(),
                "junk":match gear {Gear::Mob(u)=>self.mob_ref(u).unwrap().junk, Gear::Item(u)=>self.item_ref(u).unwrap().junk}.unwrap_or(false),"locked":locked,"empty":empty,"open":slots,"stats":stats,"attack":stats["atk"]});
            match detail {
                CardDetail::Index => {}
                CardDetail::Lines => row["lines"] = json!(lines),
                CardDetail::Pages => {
                    let mut pages = Vec::with_capacity(lines.len());
                    for (i, line) in lines.iter().enumerate() {
                        let page=[2,1,0].map(|pos|{
                            let slot=line.pos(pos);
                            let addr=3*i+pos;
                            let (id,v,_)=slot.eff(pos);
                            let rune=slot.rune.as_ref().map(|r|r.uid);
                            json!({"pos":addr,"open":slots.contains(&addr),"id":id,"v":v,"rune":rune})
                        });
                        pages.push(Value::Array(page.into()));
                    }
                    row["pages"] = Value::Array(pages);
                }
            }
            rows.insert(format!("{kind}:{uid}"), row);
        }
        // 层主占独立战位。没有随机词条、装配孔或垃圾标记。
        for b in &self.s.bosses {
            let def = self.db.boss(&b.id);
            let stat = self.boss_max(b);
            let place = self.place_of("boss", b.uid).map(|p| [p.fi, p.si]);
            let says = self
                .aw_of(b)
                .and_then(|a| a.say.as_ref())
                .unwrap_or(&def.say);
            let cast = says.iter().find(|s| s.at == "cast").map(|s| {
                let weight = self.say_w_at(&s.at, s.self_);
                let effects: Vec<_> = s
                    .do_
                    .iter()
                    .filter_map(|op| {
                        if let Some(tag) = op.tag {
                            let n = crate::fight::tag_stacks(op.n, weight, crate::fx::Fx::ONE);
                            return Some(json!({"tag":tag,"n":n}));
                        }
                        op.ward.map(|_| json!({"ward":op.pct}))
                    })
                    .collect();
                json!({"who":s.who,"effects":effects})
            });
            rows.insert(format!("boss:{}", b.uid), json!({
                "kind":"boss", "visitorId":b.visitor_id, "uid":b.uid, "id":b.id, "level":b.lv.to_i64(),
                "tags":[def.elem], "rarity":self.rar_unique().to_i64(),
                "place":place, "location":if place.is_some() {"field"} else {"bag"},
                "attack":stat.atk, "stats":{"hp":stat.hp,"atk":stat.atk,"delay":stat.aspd},
                "currentHp":b.hp, "revive":b.revive, "awaken":b.aw.unwrap_or_default(),
                "cooldown":stat.cd, "cast":cast
            }));
        }
        for row in rows.values_mut() {
            let mut terms = vec![row["id"].clone()];
            if let Some(id) = row["visitorId"].as_u64() {
                terms.push(json!(format!("person:{id}")));
            }
            if let Some(tags) = row["tags"].as_array() {
                terms.extend(tags.iter().cloned())
            }
            row["terms"] = Value::Array(terms);
        }
        rows
    }
    pub fn card_collection(&self, input: Value) -> Value {
        let Ok(spec) = serde_json::from_value::<Spec>(input) else {
            return json!({"ok":false});
        };
        let rows = self.card_rows(CardDetail::Lines);
        match SCHEMA.query(&rows, &spec) {
            Ok(tree) => json!({"ok":true,"tree":tree,"rows":rows,"fields":SCHEMA.names()}),
            Err(_) => json!({"ok":false}),
        }
    }
    #[cfg(feature = "card-lab")]
    pub fn seed_card_lab(&mut self) {
        use crate::fx::Fx;
        use crate::id::IdMapExt;
        self.s
            .feats
            .get_or_insert_with(Default::default)
            .insert("merge".into(), Fx::ONE);
        while self.s.floors.len() < 3 {
            let f = &self.s.floors[0];
            self.s.floors.push(Self::new_floor(
                Fx::from(self.s.floors.len() + 1),
                f.items.len(),
                f.mobs.len(),
            ));
        }
        for n in 0..18usize {
            let rar = Fx::from(n % 6);
            let id = if n % 2 == 0 { "snow_wolf" } else { "fox" };
            let lines = self.roll_lines(id, rar, true);
            let mut m = self.new_mob(id, rar, lines);
            m.lv = Fx::from(5 + n * 2);
            m.lock = Some(n % 5 == 0);
            m.hp = self.mob_max(&m).hp;
            if n >= 16 {
                m.hp = m.hp / Fx::from(4usize);
                m.st.set(crate::state::tag::POISON, Fx::from(6usize));
                m.st.set(crate::state::tag::BURN, Fx::from(4usize));
            }
            self.s.mobs.push(m);
            let lines = self.roll_lines("brazier", rar, false);
            let mut it = self.new_item("brazier", rar, lines);
            it.ilvl = Some(Fx::from(3 + n));
            self.s.items.push(it);
            for name in ["ice", "burn", "poison", "fear", "attack"] {
                let mut g = self.new_glyph(name, Fx::from(n % 6 + 1));
                // 样本的时机和效果同类，名字固定，牌堆数不随种子变。
                g.when = g.id.clone();
                g.talent = Some(((n + n / 6) % 3) as u8);
                self.s.glyphs.push(g);
            }
        }
        // 样本追加在原编号之后，旧手牌和收藏无需迁移。
        for (id, level) in [("salamander", 7usize), ("lich", 5), ("shade", 4)] {
            if self.db.bosses.has(id) && !self.s.bosses.iter().any(|b| b.id == id) {
                let mut b = self.new_boss(id);
                b.lv = Fx::from(level);
                b.hp = self.boss_max(&b).hp;
                self.s.bosses.push(b);
            }
        }
    }
}

impl Game {
    pub fn move_hand(&self, mut req: Value) -> Value {
        let mut rows = self.card_rows(CardDetail::Index);
        if let Some(labels) = req.as_object_mut().and_then(|r| r.remove("labels")) {
            let Ok(labels) = serde_json::from_value(labels) else {
                return json!({"ok":false});
            };
            apply_labels(&mut rows, &labels);
        }
        let refs = req
            .as_object_mut()
            .and_then(|r| r.remove("refs"))
            .unwrap_or_else(|| json!([]));
        let Ok(refs) = serde_json::from_value(refs) else {
            return json!({"ok":false});
        };
        SCHEMA.edit_refs(&rows, req, &refs)
    }
}

// 提交前核对两端。校验通过后只在同一次借用内移动符文，视图看不到半次交换。
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GlyphMove {
    uid: Uid,
    from: Option<(Uid, usize)>,
    to: Option<(Uid, usize)>,
    other: Option<Uid>,
}
impl Game {
    pub fn transfer_glyph(&mut self, request: Value) -> bool {
        let Ok(GlyphMove {
            uid,
            from,
            to,
            other,
        }) = serde_json::from_value(request)
        else {
            return false;
        };
        if from == to || other == Some(uid) {
            return false;
        }
        let slot = |addr: (Uid, usize)| {
            let (gear, pos) = addr;
            let g = self.find_gear(gear)?;
            if !self.open_slots(g).contains(&pos) {
                return None;
            }
            Some((
                g,
                self.gear_lines(g)[pos / 3]
                    .pos(pos % 3)
                    .rune
                    .as_ref()
                    .map(|r| r.uid),
            ))
        };
        let source = if let Some(p) = from {
            let Some((g, Some(id))) = slot(p) else {
                return false;
            };
            if id != uid {
                return false;
            }
            Some((g, p.1))
        } else {
            None
        };
        let Some(p) = to else {
            return other.is_none() && from.is_some_and(|(u, k)| self.unsocket_glyph(u, k));
        };
        let Some((dest, old)) = slot(p) else {
            return false;
        };
        if old != other {
            return false;
        }
        let Some((src, k)) = source else {
            return self.socket_at(p.0, uid, p.1);
        };
        let a = self.take_rune(src, k);
        let b = self.take_rune(dest, p.1);
        self.gear_lines_mut(dest)[p.1 / 3].pos_mut(p.1 % 3).rune = a;
        self.gear_lines_mut(src)[k / 3].pos_mut(k % 3).rune = b;
        true
    }
}
// 仓库与手牌必须来自同一局面。纯筛选只返回树，装配和换阵后才回传实体。
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct WarehouseRequest {
    query: Spec,
    hand: Spec,
    #[serde(default)]
    include_rows: bool,
    #[serde(default)]
    refs: BTreeSet<String>,
    #[serde(default)]
    labels: std::collections::BTreeMap<String, Vec<String>>,
}

impl Game {
    pub fn warehouse_projection(&self, request: Value) -> Value {
        let Ok(req) = serde_json::from_value::<WarehouseRequest>(request) else {
            return json!({"ok":false});
        };
        let detail = if req.include_rows {
            CardDetail::Pages
        } else {
            CardDetail::Index
        };
        let mut rows = self.card_rows(detail);
        apply_labels(&mut rows, &req.labels);
        let (Ok(store), Ok(hand)) = (
            SCHEMA.query(&rows, &req.query),
            SCHEMA.query_refs(&rows, &req.hand, &req.refs),
        ) else {
            return json!({"ok":false});
        };
        let mut result = json!({"ok":true,"store":store,"hand":hand,"fields":SCHEMA.names()});
        if req.include_rows {
            result["rows"] = Value::Object(rows.into_iter().collect());
        }
        result
    }
}

// 返回同效果的原始词条下标。重复效果的平局按实体编号定序。
// 基准互换不改变配对。先消费上下文一致的重复效果，剩余按数值距离配对。
fn term_pairs(a: &Value, b: &Value) -> Vec<[usize; 2]> {
    let (Some(left), Some(right)) = (a["pages"].as_array(), b["pages"].as_array()) else {
        return vec![];
    };
    let reverse = right.len() > left.len()
        || (right.len() == left.len() && b["uid"].as_u64() < a["uid"].as_u64());
    let (fixed, other) = if reverse {
        (right, left)
    } else {
        (left, right)
    };
    let mut choices = Vec::new();
    for (i, x) in fixed.iter().enumerate() {
        for (j, y) in other.iter().enumerate() {
            if x[2]["id"].as_str().unwrap_or_default().is_empty() || x[2]["id"] != y[2]["id"] {
                continue;
            }
            let context = (0..2).filter(|&k| x[k]["id"] != y[k]["id"]).count();
            let rank = |p: &Value| p[2]["v"].as_u64().unwrap_or(1);
            choices.push((context, rank(x).abs_diff(rank(y)), i.abs_diff(j), i, j));
        }
    }
    choices.sort_unstable();
    let mut used = vec![false; other.len()];
    let mut pairs = Vec::new();
    let mut matched = vec![false; fixed.len()];
    for (_, _, _, i, j) in choices {
        if !matched[i] && !used[j] {
            matched[i] = true;
            used[j] = true;
            pairs.push(if reverse { [j, i] } else { [i, j] });
        }
    }
    pairs
}

// 仅比较同一次投影中的两条展示记录，不重建或扫描整个库存。
pub fn compare_projected(input: Value) -> Value {
    let Ok([left, right]) = serde_json::from_value::<[Value; 2]>(input) else {
        return json!({"ok":false});
    };
    let pairs = term_pairs(&left, &right);
    let compare = |a: &Value, b: &Value, side: usize| {
        let stats = engine::rules::cards::compare(
            &a["stats"],
            &b["stats"],
            &[("hp", Higher), ("atk", Higher), ("delay", Lower)],
        );
        let mut diff = Vec::new();
        if let Some(pages) = a["pages"].as_array() {
            for (i, page) in pages.iter().enumerate() {
                for j in 0..3 {
                    let matched = pairs.iter().find(|pair| pair[side] == i);
                    let other = matched.map_or(&Value::Null, |pair| &b["pages"][pair[1 - side]][j]);
                    if ["id", "v", "open"].iter().any(|&k| page[j][k] != other[k]) {
                        diff.push(i * 3 + j);
                    }
                }
            }
        } else {
            // 符文三行的显示顺序：时机、目标、效果。阶只影响效果
            for (j, k) in ["when", "aim", "effect"].into_iter().enumerate() {
                if a[k] != b[k] || (j == 2 && a["v"] != b["v"]) {
                    diff.push(j);
                }
            }
        }
        json!({"stats":stats,"diff":diff})
    };
    let mut deltas = json!({});
    for field in ["hp", "atk", "delay"] {
        if let (Some(a), Some(b)) = (
            left["stats"][field].as_f64(),
            right["stats"][field].as_f64(),
        ) {
            deltas[field] = json!(b - a);
        }
    }
    json!({"ok":true,"cards":[compare(&left,&right,0),compare(&right,&left,1)],"pairs":pairs,"deltas":deltas})
}

impl Game {
    // 只在打开归类菜单时枚举，拖动和绘制无需遍历整仓。
    pub fn warehouse_facets(&self) -> Value {
        SCHEMA.facets(&self.card_rows(CardDetail::Index))
    }
}
