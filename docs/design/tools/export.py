#!/usr/bin/env python3
"""从 content/tower.json 和 locales/zh.json 导出现状表到 docs/design/data/*.csv。

    python3 docs/design/tools/export.py          # 重写 data/
    python3 docs/design/tools/export.py --check  # 只比对，内容表改了而表没重导就报错

data/ 里的表只读：要改数去改 content/tower.json，再重导。建议中的内容放 plan/，手写。
"""
import csv, io, json, math, sys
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
        return f"叠 {num(n)} 层[{st}]"
    if "consume" in a:
        return f"消耗[{name('cond', a['consume'])}]，每层 ×{num(n)}"
    if "mark" in a:
        return f"留 {num(n)} 道{name('tag', a['mark'])}痕"
    if "sac" in a:
        return f"献祭一名部下，剩余生命 ×{num(a['sac'])}"
    if "raise" in a:
        return "复活一名倒下的部下"
    if "heal" in a:
        return f"回复 {num(float(n) * 100)}% {'生命' if a['heal'] == 'hp' else '士气'}"
    if "haste" in a:
        return f"加速 {num(a['haste'] * 100)}%，持续 {num(a.get('s', ''))} 秒"
    if "items_again" in a:
        return "本层道具再触发一次"
    if "eat" in a:
        st = name("cond", a["eat"])
        return f"每层[{st}]多造成 {num(a.get('pct', 1) * 100)}% 攻击的伤害，然后消耗 {num(n)} 层[{st}]"
    if "stun" in a:
        return f"冻结 {num(a['stun'])} 拍"
    if "emit" in a:
        return f"视为{name('ev', a['emit'])}一次"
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


AT = {"enter": "冒险者进层时", "leave": "冒险者离层时", "attack": "攻击时", "strike": "攻击时", "cast": "施放", "boss": "层主登场时",
      "rise": "部下登场时", "struck": "部下受到攻击时", "down": "有单位倒下时", "flee": "冒险者逃跑时", "react": "本层发生反应时", "drop": "有人丢下财宝时",
      "apply": "有人获得状态时", "heal": "有单位回复时", "pulse": "每隔一阵",
      "every": "每隔几秒", "ally_down": "队友倒下时"}
WHO = {"it": "对其", "all": "对全体", "fight": "对交战的冒险者", "by": "对攻击者", "party": "对全队", "self": "对自身",
       "front": "对最前的", "last": "对最后的", "ally": "对队友", "foe": "对守方", "adv": "对在场冒险者"}


def say(s):
    if not s:
        return ""
    out = []
    for y in s:
        at = AT.get(y.get("at"), y.get("at", ""))
        if y.get("self") and y.get("at") in ("down", "rise", "boss", "attack", "struck"):
            at = {"down": "自己倒下时", "rise": "自己登场时", "boss": "自己登场时", "attack": "自己攻击时", "struck": "自己受到攻击时"}[y["at"]]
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

def pool(p):
    """词条句的默认值池：效果 / 时机 / 稀有默认值。目标按稀有度出，见 aims.csv。"""
    p = p or {}
    nm = lambda i: (L["affix_name"].get(i) or L["rare_def"].get(i) or ("每次发动" if i == "" else i))
    return [" ".join(nm(x) for x in p.get(k, [])) for k in ("do", "when", "rare")]


table("items.csv", ["id", "名字", "伤害类型", "节拍效果", "句子", "效果池", "时机池", "稀有默认值", "唯一", "特色掉落"],
      [[o["id"], name("item", o["id"]), name("tag", o.get("tag", "")), fx(o.get("fx")), say(o.get("say")) or (f"本层每名冒险者第一次获得[{name('cond', o['seal'])}]时先封存，到下一层才生效" if o.get("seal") else ""), *pool(o.get("pool")),
        "是" if o.get("unique") else "", "、".join(where.get(o["id"], []))] for o in D["items"]])
table("mobs.csv", ["id", "名字", "伤害类型", "生命", "士气", "攻击", "攻击间隔", "护甲档", "句子", "效果池", "时机池", "稀有默认值", "特色掉落"],
      [[o["id"], name("mob", o["id"]), name("tag", o["elem"]), o["hp"], o.get("sp"), o["atk"], o["aspd"], o.get("armor", 0),
        say(o.get("say")), *pool(o.get("pool")), "、".join(where.get(o["id"], []))] for o in D["mobs"]])
table("bosses.csv", ["id", "名字", "伤害类型", "生命", "攻击", "攻击间隔", "技能冷却", "技能", "专精", "领域"],
      [[o["id"], name("boss", o["id"]), name("tag", o["elem"]), o["hp"], o["atk"], o["aspd"], o["skill"].get("cd"),
        say(o.get("say")), "、".join(name("btal", x) for x in o.get("own", [])), name("boss_domain", o["id"]) if o["id"] in L.get("boss_domain", {}) else ""] for o in D["bosses"]])
table("adventurers.csv", ["id", "名字", "生命", "士气", "攻击", "攻击间隔", "护甲档", "特质", "伤害类型", "句子"],
      [[o["id"], name("kind", o["id"]), o["hp"], o["sp"], o["atk"], o["aspd"], o.get("armor", 0),
        "、".join(name("trait", t) for t in o.get("traits") or []), name("tag", o["elem"]), say(o.get("act"))] for o in D["kinds"]])
table("reactions.csv", ["id", "名字", "标签一", "门槛", "标签二", "门槛", "消耗", "效果"],
      [[r["id"], name("reaction", r["id"]), name("cond", r["a"]), r.get("at_a"), name("cond", r["b"]), r.get("at_b"),
        name("cond", r["eat"]) if r.get("eat") else "", L["reaction_desc"].get(r["id"], "").split("：", 1)[-1]] for r in D["reactions"]])
table("affixes.csv", ["id", "名字", "族", "时机类", "效果类", "效果：量", "效果：伤害类型", "解锁等级"],
      [[a["id"], name("affix_name", a["id"]), {"state": "状态", "event": "事件"}.get(a.get("fam"), ""), name("wc", a["wc"]), name("ec", a["ec"]), a.get("n"),
        name("tag", a["elem"]) if a.get("elem") else "", a.get("lv")] for a in D["affixes"]])
RAR7 = [*L["rar"], L["ui"]["rune_ancient"]]
table("aims.csv", ["id", "稀有度", "目标", "每个单位的系数"],
      [[a["id"], RAR7[a["tier"] - 1], L["aim"][a["id"]].replace("{n}", str(a.get("n", ""))).replace("{foe}", L["line"]["foe_adv"]), a.get("w")] for a in D["aims"]])
table("personas.csv", ["id", "名字", "做什么", "报酬系数"],
      [[p["id"], name("persona", p["id"]), L["persona_desc"].get(p["id"], "").replace("{n}", str(p.get("leave_at", ""))), p.get("pay")] for p in D["personas"]])
table("rare_defs.csv", ["id", "名字", "位置", "类", "效果"],
      [[r["id"], name("rare_def", r["id"]), {"do": "效果", "when": "时机"}.get(r.get("pos"), ""), name("wc", r["wc"]) if r.get("wc") else name("ec", r["ec"]),
        L["line"].get("rare_" + r["id"], "").replace("{n}", str(r.get("n") or r.get("nth") or ""))] for r in D["rare_defs"]])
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
table("rarity.csv", ["稀有度", "倍数", "词条句", "每句开放位置", "分解魔石", "分解金币底数", "普通档权重", "困难档权重", "噩梦档权重"],
      [[RAR[i], B["item_rarity_mult"][i], B["line_n"][i], B["line_open"][i], B["dust_rarity"][i], B["alch_magic_base"][i],
        B["rarity_w"][i], B["rarity_w_tier"][1][i], B["rarity_w_tier"][2][i]] for i in range(6)])
table("balance.csv", ["旋钮", "值"], [[k, json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v] for k, v in sorted(B.items())])

# ---------- 算出来的曲线表（data/curves/）：公式照 core/src，改了公式这里跟着改 ----------
TIER = ["普通", "困难", "噩梦"]
REGS = D["regions"]
STEPS = int(B["region_steps"])
KIND = {k["id"]: k for k in D["kinds"]}


def rnd(x):
    return int(math.floor(x + 0.5))


def step_mult(t, i, h, gold):
    """区内第 h 星的倍数（fight.rs step_mult）：按本区到下一区的比例匀速涨；
    区倍数（相对第一区）乘步内插整体取档内指数 tier_curve（15-growth.md），再乘档的起点。调用的地方还会乘区倍数。"""
    v = [r["bounty"] if gold else r["scale"] for r in REGS]
    ratio = v[i + 1] / v[i] if i + 1 < len(v) else v[i] / v[i - 1]
    step = ratio ** (h / STEPS)
    c = B.get("tier_curve", [1] * len(TIER))[t]
    base = v[i] / v[0]
    return (base * step) ** c / base * (B["tier_gold"] if gold else B["tier_hp"])[t]


def ilvl_at(t, i, h, raid=False):
    return i * B["ilvl_per_region"] + math.floor(h * B["ilvl_heat"]) + B["tier_ilvl"][t] + (B["ilvl_raid"] if raid else 0) + 1


stage, adv = [], []
for t in range(len(TIER)):
    for i, r in enumerate(REGS):
        for h in range(STEPS):
            raid = h == B["raid_heat"]
            hp_x = r["scale"] * step_mult(t, i, h, False)
            gold_x = step_mult(t, i, h, True)
            lv = ilvl_at(t, i, h)
            extra = math.floor(h / B["party_heat_step"])
            stage.append([TIER[t], name("region", r["id"]), h + 1, round(hp_x, 2), round(r["bounty"] * gold_x, 1), lv,
                          round(B["ilvl_mult"] ** (lv - 1), 2), f"{r['party'][0] + extra}–{r['party'][1] + extra}", "是" if raid else ""])
            seen = []
            for k in r["kinds"]:
                if k in seen:
                    continue
                seen.append(k)
                kd = KIND[k]
                sp = kd["sp"] * hp_x * (B.get("brave_sp", 1.5) if "brave" in (kd.get("traits") or []) else 1)
                adv.append([TIER[t], name("region", r["id"]), h + 1, name("kind", k), "", rnd(kd["hp"] * hp_x), rnd(sp),
                            max(1, rnd(kd["atk"] * hp_x)), kd["aspd"], rnd(r["bounty"] * kd.get("bounty_x", 1) * gold_x)])
            if raid:
                for m in r.get("raid", []):
                    kd = KIND[m["kind"]]
                    x = hp_x * m.get("x", 1)
                    sp = kd["sp"] * x * (B.get("brave_sp", 1.5) if "brave" in (kd.get("traits") or []) else 1)
                    adv.append([TIER[t], name("region", r["id"]), h + 1, name("kind", m["kind"]), "队长" if m.get("leader") else "勇者小队",
                                rnd(kd["hp"] * x), rnd(sp), max(1, rnd(kd["atk"] * x)), kd["aspd"], rnd(r["bounty"] * kd.get("bounty_x", 1) * 3 * gold_x)])
table("curves/stages.csv", ["档", "区", "星", "血量倍数", "赏金底数", "掉落等级", "装备等级倍数", "每队人数", "勇者小队"], stage)
table("curves/adventurers.csv", ["档", "区", "星", "冒险者", "身份", "生命", "士气", "攻击", "攻击间隔", "赏金"], adv)

first = {}
for t in range(len(TIER)):
    for i, r in enumerate(REGS):
        for h in range(STEPS):
            first.setdefault(ilvl_at(t, i, h), f"{TIER[t]}·{name('region', r['id'])}·{h + 1} 星")
table("curves/equip_level.csv", ["装备等级", "等级倍数"] + [RAR[i] for i in range(6)] + ["最早在哪掉"],
      [[lv, round(B["ilvl_mult"] ** (lv - 1), 3)] + [round(B["item_rarity_mult"][i] * B["ilvl_mult"] ** (lv - 1), 2) for i in range(6)] + [first.get(lv, "")]
       for lv in range(1, B["tier_ilvl"][-1] + len(REGS) * B["ilvl_per_region"] + 1)])
table("curves/item_power.csv", ["道具", "伤害类型", "基础数", "普通 1 级", "传说 50 级", "神话 100 级", "神话 150 级"],
      [[name("item", o["id"]), name("tag", o.get("tag", "")), n0 := next((a.get("n", a.get("x")) for a in (o.get("fx") or [y for s_ in o.get("say", []) for y in s_.get("do", [])]) if isinstance(a.get("n", a.get("x")), (int, float))), ""),
        *([round(n0 * B["item_rarity_mult"][rr] * B["ilvl_mult"] ** (lv - 1), 1) for rr, lv in [(0, 1), (4, 50), (5, 100), (5, 150)]] if n0 != "" else ["", "", "", ""])]
       for o in D["items"]])
table("curves/mob_level.csv", ["部下", "等级", "倍数", "生命", "攻击", "攻击间隔"],
      [[name("mob", o["id"]), lv, round(B["mob_lv_step"] ** (lv - 1), 3), rnd(o["hp"] * B["mob_lv_step"] ** (lv - 1)),
        max(1, rnd(o["atk"] * B["mob_lv_step"] ** (lv - 1))), o["aspd"]] for o in D["mobs"] for lv in range(1, int(B["mob_lv_max"]) + 1)])
table("curves/boss_level.csv", ["层主", "等级", "倍数", "生命", "攻击", "技能冷却", "升到这级累计要的魂"],
      [[name("boss", o["id"]), lv, round(B["boss_lv_step"] ** (lv - 1), 3), rnd(o["hp"] * B["boss_lv_step"] ** (lv - 1)),
        rnd(o["atk"] * B["boss_lv_step"] ** (lv - 1)), round(o["skill"]["cd"] * 0.95 ** (lv - 1), 2) if o["skill"].get("cd") else "",
        sum(B["boss_feed_souls"] + l - 1 for l in range(1, lv))] for o in D["bosses"] for lv in range(1, int(B["tier_boss_lv"][0]) + 1)])
cost = sorted((c, name("rune", r.get("stat") or r["id"]), j + 1) for r in D["runes"] for j, c in enumerate(r["costs"]))
acc, run = [], 0
for n_, (c, nm_, j) in enumerate(cost, 1):
    run += c
    acc.append([n_, nm_, j, c, run])
table("curves/talent_cost.csv", ["第几级（按价钱从低到高）", "天赋", "这个节点的第几级", "价钱", "累计"], acc)

if __name__ == "__main__":
    check = "--check" in sys.argv
    bad = []
    for f, text in TABLES.items():
        p = OUT / f
        if check:
            if not p.exists() or p.read_text("utf8") != text:
                bad.append(f)
        else:
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, "utf8")
    if bad:
        sys.exit("内容表改了，这些表要重导：" + "、".join(bad))
    print(("核对通过" if check else "已导出") + f"：{len(TABLES)} 张表")
