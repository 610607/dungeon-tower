#!/usr/bin/env python3
"""数值表：content/tables/*.csv 是数的源头，content/tower.json 是它写出来的结果。

    python3 content/tables.py push    # 改完表：写回 content/tower.json（打包 web/build.py 时也会自动跑）
    python3 content/tables.py pull    # 改了 tower.json 的结构（加了道具、加了一句）：从它重出表
    python3 content/tables.py check   # 两边一致才过（自动检查跑这个）

调平衡只改表。表里每一格对应 tower.json 里的一个位置：
- 宽表（items、mobs、bosses、adventurers、regions、reactions、affixes、talents…）：一行一个 id，一列一个字段；
  `skill.cd` 这样带点的列是下一层的字段；格子空着 = 没写这个字段。
- sentences.csv：句子里的数，一行一个（表、id、路径、值）。只改“值”。
- balance.csv：旋钮。rarity.csv、tiers.csv：按稀有度、按难度档排的旋钮，一列一个旋钮。
“名字”“上下文”“分组”“说明”几列只给人看，push 不读；“说明”手写，pull 会留着。
加新道具、新句子这类结构改动还是改 tower.json，再 pull。
"""
import csv, io, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JSON = ROOT / "content/tower.json"
DIR = ROOT / "content/tables"
INFO = {"名字", "上下文", "分组", "说明"}

# 段名 → (表名, 名字在 locales 的哪一段)
WIDE = {"items": ("items", "item"), "mobs": ("mobs", "mob"), "bosses": ("bosses", "boss"), "kinds": ("adventurers", "kind"),
        "regions": ("regions", "region"), "reactions": ("reactions", "reaction"), "affixes": ("affixes", "affix_name"),
        "runes": ("talents", "rune"), "skills": ("skills", "skill"), "boss_tree": ("boss_talents", "btal"), "tags": ("tags", "cond"),
        "personas": ("personas", "persona"), "rare_defs": ("rare_defs", "rare_def")}
DICTS = {"boss_own": ("boss_own", "btal"), "feats": ("unlocks", None)}
RAR_N, TIER_N = 6, 3
WHOLE = {"req", "affix_w"}  # 这几个字段整格写成 JSON，不拆列
GROUPS = [("tier_max", "符文"), ("tier_step", "符文"), ("tier_", "难度档"), ("region_", "难度档"), ("heat", "危险度"), ("raid", "勇者小队"), ("party", "冒险者"), ("visitor", "冒险者"),
          ("elite", "冒险者"), ("brave", "冒险者"), ("extra_trait", "冒险者"), ("armor", "冒险者"), ("finish", "结算"), ("cross", "结算"),
          ("chain", "结算"), ("rx_", "结算"), ("ilvl", "装备等级"), ("item_", "道具"), ("mob_", "部下"), ("boss_", "层主"),
          ("aw_", "层主"), ("leader", "层主"), ("rar", "稀有度"), ("pack", "宝箱"), ("drop", "掉落"), ("spec_w", "掉落"),
          ("glyph", "符文"), ("carve", "符文"), ("socket", "符文"), ("start_sockets", "符文"), ("cube", "合成和分解"), ("merge", "合成和分解"),
          ("dust", "合成和分解"), ("alch", "合成和分解"), ("say_w", "句子"), ("rune", "天赋"), ("offline", "时间"), ("time", "时间"),
          ("tick", "时间"), ("walk", "时间"), ("jail", "捕获"), ("capture", "捕获"), ("auto_", "自动"), ("start_", "开局"), ("first_", "开局"),
          ("max_parties", "冒险者"), ("treasure", "冒险者"), ("step_rar", "稀有度"), ("unique", "掉落"), ("syn_", "符文"), ("goal", "目标"),
          ("beat", "战斗"), ("dot", "战斗"), ("poison", "战斗"), ("fear", "战斗"), ("vuln", "战斗"), ("door", "门"), ("flee", "门"),
          ("depth", "结算"), ("lost", "危险度"), ("sac", "层主"), ("down_cap", "词条句"), ("soul", "层主"), ("event_cap", "词条句"),
          ("line_", "词条句"), ("rare_def", "词条句")]


NOTES = {
    "region_steps": "每区几星危险度；血量和赏金每星按本区到下一区的比例匀速涨",
    "heat_cap": "手动能升到的最高星", "raid_gate": "站稳第几星才能叫勇者小队", "raid_heat": "勇者小队按第几星算",
    "party_heat_step": "每几星每队多 1 人", "visitor_jitter": "冒险者属性上下浮动", "elite_p": "出精英的概率", "elite_gold": "精英赏金倍数",
    "brave_sp": "勇敢：士气倍数", "extra_trait_p": "每个冒险者多一个随机特质的概率", "armor_pct": "护甲 0–3 档的物理减免",
    "finish_dead_mult": "倒下的赏金倍数", "finish_fled_mult": "逃跑的赏金倍数", "finish_dual_mult": "绝望的赏金倍数",
    "cross_floor_mult": "跨层反应倍率", "chain_cap": "连锁上限", "ilvl_mult": "装备每级倍数", "ilvl_per_region": "每区掉落等级 +几",
    "ilvl_heat": "每星掉落等级 +几", "ilvl_raid": "勇者小队掉落等级 +几", "ilvl_spread": "掉落等级上下浮动",
    "mob_lv_step": "部下每级倍数", "mob_lv_max": "部下等级上限", "mob_revive_s": "部下复活秒数", "boss_lv_step": "层主每级倍数",
    "boss_lv_max": "层主等级上限", "boss_revive_s": "层主复活秒数", "boss_feed_souls": "层主升一级要几个魂",
    "item_enh_step": "道具每强化一级 +多少", "item_slot_cap": "每层道具格上限", "mob_slot_cap": "每层部下格上限",
    "pack_cap": "宝箱最多存几个", "pack_tier_w": "四档宝箱的权重", "pack_tier_picks": "四档宝箱各出几件",
    "glyph_p": "掉落是符文的概率", "drop_new_w": "没拿到过的掉落权重倍数", "spec_w": "本区特色掉落权重倍数",
    "cube_merge_n": "几件道具合成高一档", "cube_merge_mob": "几个部下合成高一档", "rar_merge_max": "合成最高到第几档稀有度",
    "say_w": "各时机的强度系数", "time_scale": "局内时间是真实时间的几倍（0.5：局内 1 秒 = 真实 2 秒）", "tick_s": "燃烧、中毒每几秒跳一次",
    "step_rar_k": "每星稀有度权重上移多少",
    "beat_s": "一拍几秒（标签跳伤害、门、消退）", "dot_k": "燃烧每层每拍伤害（× 层强度）", "poison_k": "中毒每层是燃烧的几倍",
    "fear_k": "恐惧每层每拍扣士气", "vuln_cap": "易伤加成上限", "door_need": "开门要的进度", "door_leak": "门每拍自己开多少",
    "door_work": "开门的人每次出手开多少", "flee_at": "门开时士气低于这个比例就逃跑", "treasure_k": "每份财宝赏金加成",
    "depth_k": "每深一层赏金加成", "rx_k": "每种反应赏金加成", "lost_runs": "连续几队全员走出去就退一阶",
    "sac_k": "献祭：剩余生命 × 这个数", "down_cap": "每倒下一个增强的次数上限", "soul_cap": "魂最多存几个",
    "event_cap": "按事件次数加成的次数上限", "line_n": "各稀有度几句词条句", "line_open": "各稀有度每句开几个位置",
    "rare_def_p": "每个位置出稀有默认值的概率", "tier_max": "符文最高阶", "tier_step": "符文每阶 +多少",
}


def group(k):
    return next((g for p, g in GROUPS if k.startswith(p)), "其他")


def enc(v):
    """值写进格子：数和列表照 JSON 写；字符串直接写，除非会被读成别的。"""
    if isinstance(v, str):
        try:
            json.loads(v)
        except ValueError:
            return v if v != "" else '""'
        return json.dumps(v, ensure_ascii=False)
    return json.dumps(v, ensure_ascii=False)


def dec(s):
    try:
        return json.loads(s)
    except ValueError:
        return s


def simple(v):
    return not isinstance(v, (dict, list)) or (isinstance(v, list) and all(not isinstance(x, (dict, list)) for x in v))


def split(o):
    """一条记录拆成宽表的列（简单字段，带点的是下一层）和要进 sentences 的字段。"""
    cols, deep = {}, {}
    for k, v in o.items():
        if k == "id":
            continue
        if simple(v) or k in WHOLE:
            cols[k] = v
        elif isinstance(v, dict):
            for k2, v2 in v.items():
                if simple(v2):
                    cols[f"{k}.{k2}"] = v2
                else:
                    deep[f"{k}.{k2}"] = v2
        else:
            deep[k] = v
    return cols, deep


def leaves(v, path, ctx):
    """复杂字段里的每个数：(路径, 值, 最近一层的那句)。"""
    if isinstance(v, dict):
        for k, x in v.items():
            yield from leaves(x, path + [k], v)
    elif isinstance(v, list):
        for i, x in enumerate(v):
            yield from leaves(x, path + [str(i)], ctx if not isinstance(x, dict) else x)
    elif isinstance(v, (int, float)) and not isinstance(v, bool):
        yield ".".join(path), v, ctx


def tables(D, L, notes):
    """tower.json → {文件名: [表头, 行…]}。"""
    T = {}
    nm = lambda sec, i: (L.get(sec, {}).get(i) if sec else None) or ""
    nm = lambda sec, i, _n=nm: _n(sec, i) if isinstance(_n(sec, i), str) else ""
    B = D["balance"]
    rar = [k for k, v in B.items() if isinstance(v, list) and len(v) == RAR_N and all(isinstance(x, (int, float)) for x in v)]
    tier = [k for k, v in B.items() if k.startswith("tier_") and isinstance(v, list) and len(v) == TIER_N and all(isinstance(x, (int, float)) for x in v)]
    T["rarity.csv"] = [["稀有度", "名字"] + rar] + [[i, L["rar"][i]] + [enc(B[k][i]) for k in rar] for i in range(RAR_N)]
    T["tiers.csv"] = [["档", "名字"] + tier] + [[i, ["普通", "困难", "噩梦"][i]] + [enc(B[k][i]) for k in tier] for i in range(TIER_N)]
    rest = [k for k in B if k not in rar and k not in tier]
    T["balance.csv"] = [["分组", "旋钮", "值", "说明"]] + [[group(k), k, enc(B[k]), notes.get(k) or NOTES.get(k, "")] for k in sorted(rest, key=lambda k: (group(k), k))]
    sent = [["表", "id", "名字", "路径", "值", "上下文"]]

    def wide(fname, sec, recs):
        cols = []
        parts = []
        for i, o in recs:
            c, deep = split(o)
            parts.append((i, c))
            cols += [k for k in c if k not in cols]
            for k, v in deep.items():
                for p, val, ctx in leaves(v, k.split("."), o):
                    sent.append([fname[:-4], i, nm(sec, i), p, enc(val), json.dumps(ctx, ensure_ascii=False)[:160]])
        T[fname] = [["id", "名字"] + cols] + [[i, nm(sec, i)] + [enc(c[k]) if k in c else "" for k in cols] for i, c in parts]

    for sec, (name, loc) in WIDE.items():
        wide(name + ".csv", loc, [(o["id"], o) for o in D[sec]])
    for sec, (name, loc) in DICTS.items():
        wide(name + ".csv", loc, list(D[sec].items()))
    for i, o in enumerate(D.get("item_extra", [])):
        for p, val, ctx in leaves(o, [], o):
            sent.append(["item_extra", str(i), "", p, enc(val), json.dumps(ctx, ensure_ascii=False)[:160]])
    T["sentences.csv"] = sent
    T["drops.csv"] = [["序", "类", "id", "名字", "权重"]] + [[i, k, x or "", nm({"item": "item", "mob": "mob"}.get(k), x or ""), enc(w)]
                                                         for i, (k, x, w) in enumerate(D["drop_common"])]
    return T


def text(rows):
    buf = io.StringIO()
    csv.writer(buf, lineterminator="\n").writerows(rows)
    return buf.getvalue()


def read(fname):
    with open(DIR / fname, encoding="utf8", newline="") as f:
        rows = list(csv.reader(f))
    return rows[0], rows[1:]


def setpath(o, path, v):
    ks = path.split(".")
    for k in ks[:-1]:
        o = o[int(k)] if isinstance(o, list) else o[k]
    k = ks[-1]
    if isinstance(o, list):
        o[int(k)] = v
    else:
        o[k] = v


def push(D):
    """表 → tower.json（改 D）。只写表里有的格子；结构照 tower.json 原样。"""
    B = D["balance"]
    for fname, n in (("rarity.csv", RAR_N), ("tiers.csv", TIER_N)):
        head, rows = read(fname)
        for c, k in enumerate(head):
            if c >= 2:
                B[k] = [dec(r[c]) for r in rows]
    head, rows = read("balance.csv")
    for r in rows:
        B[r[1]] = dec(r[2])
    by = {name: sec for sec, (name, _) in {**WIDE, **DICTS}.items()}
    for name, sec in by.items():
        head, rows = read(name + ".csv")
        recs = {o["id"]: o for o in D[sec]} if isinstance(D[sec], list) else D[sec]
        for r in rows:
            if r[0] not in recs:
                sys.exit(f"{name}.csv：tower.json 里没有 {r[0]}。加新东西先改 tower.json，再 pull。")
            o = recs[r[0]]
            for c, k in enumerate(head):
                if c < 2 or k in INFO:
                    continue
                cell = r[c] if c < len(r) else ""
                if "." in k:
                    a, b = k.split(".", 1)
                    if cell == "":
                        if isinstance(o.get(a), dict) and simple(o[a].get(b)):
                            o[a].pop(b, None)
                    else:
                        o.setdefault(a, {})[b] = dec(cell)
                elif cell == "":
                    if simple(o.get(k)) or k in WHOLE:  # 复杂字段（句子）不在宽表里，空格子不动它
                        o.pop(k, None)
                else:
                    o[k] = dec(cell)
    head, rows = read("sentences.csv")
    for tab, i, _, path, val, *_ in rows:
        if tab == "item_extra":
            setpath(D["item_extra"][int(i)], path, dec(val))
        else:
            sec = by[tab]
            o = next(x for x in D[sec] if x["id"] == i) if isinstance(D[sec], list) else D[sec][i]
            setpath(o, path, dec(val))
    head, rows = read("drops.csv")
    for r in rows:
        D["drop_common"][int(r[0])][2] = dec(r[4])
    return D


def dump(D):
    return json.dumps(D, ensure_ascii=False, indent=1) + "\n"


def old_notes():
    try:
        head, rows = read("balance.csv")
        return {r[1]: r[3] for r in rows if len(r) > 3}
    except FileNotFoundError:
        return {}


def main(cmd):
    D = json.loads(JSON.read_text("utf8"))
    L = json.loads((ROOT / "locales/zh.json").read_text("utf8"))
    if cmd == "pull":
        DIR.mkdir(exist_ok=True)
        for f, rows in tables(D, L, old_notes()).items():
            (DIR / f).write_text(text(rows), "utf8")
        print("已从 tower.json 重出表")
    elif cmd == "push":
        out = dump(push(D))
        changed = out != JSON.read_text("utf8")
        if changed:
            JSON.write_text(out, "utf8")
        print("已写回 content/tower.json" if changed else "表和 tower.json 一致，没有改动")
    elif cmd == "check":
        if dump(push(json.loads(JSON.read_text("utf8")))) != JSON.read_text("utf8"):
            sys.exit("content/tables 和 content/tower.json 不一致：改了表就跑 python3 content/tables.py push；改了 tower.json 就跑 pull。")
        stale = [f for f, rows in tables(D, L, old_notes()).items() if not (DIR / f).exists() or (DIR / f).read_text("utf8") != text(rows)]
        if stale:
            sys.exit("tower.json 的结构变了，这些表要重出（python3 content/tables.py pull）：" + "、".join(stale))
        print("核对通过：表和 tower.json 一致")
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "")
