#!/usr/bin/env python3
"""反应和流派的覆盖表：每种伤害类型参与几条反应、每个状态有几条反应用它、每类反应各几条。

    python3 docs/design/tools/coverage.py            # 只算现状
    python3 docs/design/tools/coverage.py --plan 1   # 算上 plan/reactions.csv 第一批
    python3 docs/design/tools/coverage.py --plan 2   # 两批都算上

03-reactions.md 的规矩 1、2 照这张表查：不够数的行末尾标“缺”。
"""
import csv, sys
from pathlib import Path

D = Path(__file__).resolve().parents[1]
batch = int(sys.argv[sys.argv.index("--plan") + 1]) if "--plan" in sys.argv else 0


def rows(p):
    return list(csv.DictReader(open(D / p, encoding="utf8")))


cls = {r["id"]: r for r in rows("plan/reaction_class.csv")}
rx = [{"名字": r["名字"], "触发": r["触发"], "条件": r["条件"], "类": cls.get(r["id"], {}).get("类", "?")} for r in rows("data/reactions.csv")]
rx += [r for r in rows("plan/reactions.csv") if int(r["批次"]) <= batch]

TYPES = ["物理", "暗", "火", "毒", "冰"]
# 一种类型“参与”一条反应：它触发这条反应，或这条反应要它自己的状态。
OWN = {"物理": "受伤", "暗": "惊恐", "火": "燃烧", "毒": "中毒", "冰": "冰痕"}
STATES = ["燃烧", "中毒", "沾油", "携宝", "冰痕", "受伤", "惊恐"]
ALIAS = {"生命不满": "受伤", "上一层受过伤": "受伤", "踩过冰痕": "冰痕", "沾油且本层有冰痕": "沾油 冰痕"}


def table(title, head, body):
    print(f"\n{title}")
    print("| " + " | ".join(head) + " |")
    print("|" + "---|" * len(head))
    for b in body:
        print("| " + " | ".join(str(x) for x in b) + " |")


print(f"反应 {len(rx)} 条" + (f"（含建议第 1–{batch} 批）" if batch else "（现状）"))
table("每种伤害类型参与几条反应（规矩：不少于 3）", ["类型", "条数", "哪些", ""],
      [[t, len(m := [r["名字"] for r in rx if r["触发"] == t or OWN[t] in ALIAS.get(r["条件"], r["条件"]).split()]), "、".join(m),
        "缺" if len(m) < 3 else ""] for t in TYPES])
table("每个状态有几条反应用它（规矩：不少于 2）", ["状态", "条数", "哪些", ""],
      [[s, len(m := [r["名字"] for r in rx if s in ALIAS.get(r["条件"], r["条件"]).split()]), "、".join(m), "缺" if len(m) < 2 else ""] for s in STATES])
table("四类反应各几条", ["类", "条数", "哪些"],
      [[c, len(m := [r["名字"] for r in rx if r["类"].startswith(c)]), "、".join(m)] for c in ["加压", "转化", "引爆", "传播"]])

items = rows("data/items.csv")
mobs = rows("data/mobs.csv")
table("每种伤害类型有几件（规矩：道具不少于 4、部下不少于 2、层主不少于 2）", ["类型", "道具", "其中垫场", "其中收尾", "部下", "层主", ""],
      [[t, ni := sum(r["伤害类型"] == t for r in items), sum(r["伤害类型"] == t and r["定位"] == "垫场" for r in items),
        sum(r["伤害类型"] == t and r["定位"] == "收尾" for r in items), nm := sum(r["伤害类型"] == t for r in mobs),
        nb := sum(r["伤害类型"] == t for r in rows("data/bosses.csv")), "缺" if ni < 4 or nm < 2 or nb < 2 else ""]
       for t in TYPES + ["油", "赏金"]])
