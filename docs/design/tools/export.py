#!/usr/bin/env python3
"""从 content/tower.json 和 locales/zh.json 导出现状表到 docs/design/data/*.csv。

    python3 docs/design/tools/export.py          # 重写 data/
    python3 docs/design/tools/export.py --check  # 只比对，内容表改了而表没重导就报错

data/ 里的表只读：要改数去改 content/tower.json，再重导。建议中的内容放 plan/，手写。
"""
import csv, io, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parents[1] / "data"
D = json.loads((ROOT / "content/tower.json").read_text("utf8"))
L = json.loads((ROOT / "locales/zh.json").read_text("utf8"))
B = D["balance"]
RAR = L["rar"]


def name(sec, i):
    v = L.get(sec, {}).get(i, i)
    return v if isinstance(v, str) else i


def num(x):
    if isinstance(x, float) and x == int(x):
        return str(int(x))
    return str(x)


def act(a):
    """一个动作写成中文。"""
    n = a.get("n", a.get("x", ""))
    if "hit" in a:
        t = "自身属性" if a["hit"] == "own" else name("tag", a["hit"])
        unit = "×" if "x" in a else ""
        return f"造成 {unit}{num(n)} {t}伤害" if n != "" else f"造成{t}伤害"
    if "tag" in a:
        st = L["cond"].get(a["tag"]) or name("tag", a["tag"])
        return f"施加 {num(n)} 层[{st}]"
    if "consume" in a:
        return f"消耗[{name('cond', a['consume'])}]，每层 ×{num(n)}"
    if "mark" in a:
        return f"留 {num(n)} 道{name('tag', a['mark'])}痕"
    if "raise" in a:
        return "复活一名倒下的部下"
    if "heal" in a:
        return f"回复 {num(float(n) * 100)}% {'生命' if a['heal'] == 'hp' else '士气'}"
    if "haste" in a:
        return f"加速 {num(a['haste'] * 100)}%，持续 {num(a.get('s', ''))} 秒"
    if "items_again" in a:
        return "本层道具再触发一次"
    if "emit" in a:
        return f"视为发生：{name('say', 'at_' + a['emit']).rstrip('，')}"
    if "self_burn" in a:
        return f"自身 {num(a['self_burn'])} 层[燃烧]"
    if "mult" in a:
        return f"倍率 +{num(a['mult'])}"
    if "base_x" in a:
        return f"底数 ×{num(a['base_x'])}"
    if "if" in a:
        t = "；".join(act(x) for x in a.get("then", []))
        e = "；".join(act(x) for x in a.get("else", []))
        return f"若[{name('cond', a['if'])}]：{t}" + (f"，否则 {e}" if e else "")
    return json.dumps(a, ensure_ascii=False)


AT = {"enter": "冒险者进层时", "leave": "冒险者离层时", "strike": "攻击时", "cast": "施放", "boss": "层主登场时",
      "mdown": "部下倒下时", "rise": "部下登场时", "down": "冒险者倒下时", "flee": "冒险者逃跑时",
      "apply": "冒险者被施加状态时", "heal": "冒险者回复时", "consume": "本层有人被消耗时", "pulse": "每隔一阵",
      "every": "每隔几秒", "ally_down": "队友倒下时"}
WHO = {"it": "对其", "all": "对全体", "fight": "对交战的冒险者", "by": "对攻击者", "party": "对全队", "self": "对自身",
       "front": "对最前的", "last": "对最后的", "ally": "对队友", "foe": "对守方"}


def say(s):
    if not s:
        return ""
    out = []
    for y in s:
        at = AT.get(y.get("at"), y.get("at", ""))
        if y.get("self") and y.get("at") in ("mdown", "rise", "boss"):
            at = {"mdown": "自己倒下时", "rise": "自己登场时", "boss": "自己登场时"}[y["at"]]
        if "s" in y:
            at = f"每 {num(y['s'])} 秒"
        cond = f"若[{name('cond', y['if'])}]，" if y.get("if") else ""
        do = "；".join(act(a) for a in y.get("do", []))
        out.append(f"{at}，{cond}{WHO.get(y.get('who'), '')}{do}")
    return " / ".join(out)


def fx(f):
    return "；".join(act(a) for a in f) if f else ""


TABLES = {}


def table(fname, head, rows):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(head)
    for r in rows:
        w.writerow(["" if x is None else (num(x) if isinstance(x, (int, float)) else x) for x in r])
    TABLES[fname] = buf.getvalue()


where = {}
for r in D["regions"]:
    for kind, i, _ in [p for p in r.get("pool", []) if p[1]]:
        where.setdefault(i, []).append(name("region", r["id"]))
    for c in r.get("camps", []):
        for kind, i, _ in [p for p in c.get("pool") or [] if p[1]]:
            where.setdefault(i, []).append(name("region", r["id"]) + "·" + name("camp", c["id"]))
    if r.get("unique"):
        where.setdefault(r["unique"], []).append(name("region", r["id"]) + "（唯一）")

table("items.csv", ["id", "名字", "伤害类型", "定位", "每 3 秒", "句子", "精良起固有", "唯一", "特色掉落"],
      [[o["id"], name("item", o["id"]), name("tag", o.get("tag", "")), {"setup": "垫场", "payoff": "收尾", "finisher": "收尾", "finish": "收尾"}.get(o.get("role"), ""), fx(o.get("fx")), say(o.get("say")),
        say(o.get("rare")), "是" if o.get("unique") else "", "、".join(where.get(o["id"], []))] for o in D["items"]])
table("mobs.csv", ["id", "名字", "伤害类型", "生命", "士气", "攻击", "攻击间隔", "护甲档", "句子", "固有（精良/稀有/史诗起）", "特色掉落"],
      [[o["id"], name("mob", o["id"]), name("tag", o["elem"]), o["hp"], o.get("sp"), o["atk"], o["aspd"], o.get("armor", 0),
        say(o.get("say")), " | ".join(say(x) for x in o.get("innate", [])), "、".join(where.get(o["id"], []))] for o in D["mobs"]])
table("bosses.csv", ["id", "名字", "伤害类型", "生命", "攻击", "攻击间隔", "技能冷却", "技能", "专精", "反应加成"],
      [[o["id"], name("boss", o["id"]), name("tag", o["elem"]), o["hp"], o["atk"], o["aspd"], o["skill"].get("cd"),
        say(o.get("say")), "、".join(name("btal", x) for x in o.get("own", [])),
        json.dumps(o.get("rx_bonus"), ensure_ascii=False) if o.get("rx_bonus") else ""] for o in D["bosses"]])
table("adventurers.csv", ["id", "名字", "生命", "士气", "攻击", "攻击间隔", "护甲档", "特质", "伤害类型", "句子"],
      [[o["id"], name("kind", o["id"]), o["hp"], o["sp"], o["atk"], o["aspd"], o.get("armor", 0),
        "、".join(name("trait", t) for t in o.get("traits") or []), name("tag", o["elem"]), say(o.get("act"))] for o in D["kinds"]])
table("reactions.csv", ["id", "名字", "触发", "条件", "消耗", "生命伤害", "士气伤害", "每层伤害", "燃烧", "倍率", "每层倍率", "天赋解锁"],
      [[r["id"], name("reaction", r["id"]), name("tag", r["on"]) if r["on"] in L["tag"] else r["on"], name("cond", r["need"]),
        name("cond", r.get("consume", "")) if r.get("consume") else "", r.get("harm"), r.get("fear"), r.get("harm_per"),
        r.get("burn"), r.get("mult"), r.get("mult_per"), name("rune", r["gate"]) if r.get("gate") else ""] for r in D["reactions"]])
table("affixes.csv", ["id", "名字", "槽", "效果", "1 阶", "满阶", "解锁等级", "只给", "天赋解锁"],
      [[a["id"], name("affix_name", a["id"]), {"do": "动作", "if": "条件", "when": "时机", "who": "对象", "pair": "羁绊"}.get(a["slot"], a["slot"]),
        (name("tag", a["op"]["hit"]) + "伤害") if a.get("op") else (name("cond", a["cond"]) if a.get("cond") else AT.get(a.get("at"), "")),
        a["range"][0], a["range"][1], a.get("lv"), {"item": "道具"}.get(a.get("only"), ""),
        name("rune", a["gate"]) if a.get("gate") else ""] for a in D["affixes"]])
table("affix_sets.csv", ["id", "名字", "需要的符文"],
      [[w["id"], name("special", w["id"]), " + ".join(name("affix_name", n) for n in w["need"])] for w in D["words"]])
agg = {}
for r in D["runes"]:
    k = r.get("stat") or r["id"]
    a = agg.setdefault(k, {"branch": r.get("branch"), "lv": 0, "cost": 0, "step": r.get("step"), "first": r["costs"][0], "n": 0})
    a["lv"] += len(r["costs"]); a["cost"] += sum(r["costs"]); a["n"] += 1; a["first"] = min(a["first"], r["costs"][0])
table("talents.csv", ["加成", "名字", "分支", "节点数", "总级数", "每级", "最便宜一级", "点满总价"],
      [[k, name("rune", k), name("rune_branch", a["branch"]), a["n"], a["lv"], a["step"], a["first"], a["cost"]]
       for k, a in sorted(agg.items(), key=lambda kv: kv[1]["first"])])
table("regions.csv", ["id", "名字", "血量倍数", "赏金", "每队人数", "来的人", "特色掉落", "勇者小队", "唯一道具", "营地"],
      [[r["id"], name("region", r["id"]), r["scale"], r["bounty"], f"{r['party'][0]}–{r['party'][1]}",
        "、".join(name("kind", k) for k in r["kinds"]),
        "、".join(name(p[0], p[1]) for p in r.get("pool", []) if p[1]),
        "、".join(name("kind", x["kind"]) for x in r.get("raid", [])), name("item", r.get("unique", "")),
        "；".join(f"{name('camp', c['id'])}（{c.get('open', 0)} 星开）" for c in r.get("camps", []))] for r in D["regions"]])
table("rarity.csv", ["稀有度", "倍数", "道具孔", "部下孔", "分解魔石", "分解金币底数", "普通档权重", "困难档权重", "噩梦档权重"],
      [[RAR[i], B["item_rarity_mult"][i], B["item_sockets"][i], B["mob_sockets"][i], B["dust_rarity"][i], B["alch_magic_base"][i],
        B["rarity_w"][i], B["rarity_w_tier"][1][i], B["rarity_w_tier"][2][i]] for i in range(6)])
table("balance.csv", ["旋钮", "值"], [[k, json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v] for k, v in sorted(B.items())])

if __name__ == "__main__":
    check = "--check" in sys.argv
    bad = []
    for f, text in TABLES.items():
        p = OUT / f
        if check:
            if not p.exists() or p.read_text("utf8") != text:
                bad.append(f)
        else:
            p.write_text(text, "utf8")
    if bad:
        sys.exit("内容表改了，这些表要重导：" + "、".join(bad))
    print(("核对通过" if check else "已导出") + f"：{len(TABLES)} 张表")
