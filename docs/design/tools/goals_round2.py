#!/usr/bin/env python3
"""画 37-goals-round2.md 的两张图，写到 docs/design/charts/。

    python3 docs/design/tools/goals_round2.py

读 data/goals/round2/{old,try30,talent,lord,spec,try}/seed-*.csv（长局机器人，六组各十个种子 × 40 小时）、
data/goals/personas.json 和 personas-r2.json（性格机器人两轮）、plan/schedule.csv（时间表目标）。
"""
import csv, glob, json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

D = Path(__file__).resolve().parents[1]
OUT = D / "charts"
for f in ["WenQuanYi Zen Hei", "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", "SimHei"]:
    if any(f == x.name for x in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [f]
        break
plt.rcParams.update({"axes.unicode_minus": False, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 110,
                     "axes.grid": True, "grid.color": "#e6e6ee", "grid.linewidth": 0.6, "font.size": 10})
INK, NEED, HAVE, PLAN, SOFT = "#2b2d42", "#d43a4c", "#4d79c7", "#2f9e77", "#9aa0b5"
HOURS = 40


def runs(arm):
    out = []
    for f in sorted(glob.glob(str(D / f"data/goals/round2/{arm}/seed-*.csv")), key=lambda p: int(Path(p).stem.split("-")[1])):
        rs = [r for r in csv.DictReader(open(f, encoding="utf8")) if float(r["hours"]) <= HOURS]
        out.append({"seed": int(Path(f).stem.split("-")[1]), "h": [float(r["hours"]) for r in rs],
                    "p": [int(r["tier"]) * 5 + int(r["cleared"]) for r in rs]})
    return out


def first(run, n):
    """第一次打完 n 个区（跨档累计）的小时；没到是 None"""
    for h, p in zip(run["h"], run["p"]):
        if p >= n:
            return h
    return None


def med(xs):
    """中位数；没到的算在最后，过半没到就返回 None"""
    ys = sorted(x if x is not None else 1e9 for x in xs)
    m = ys[(len(ys) - 1) // 2]
    return None if m >= 1e9 else m


ARMS = [("old", "现在的数", HAVE), ("try30", "前哨、圣城倍数和天赋价各让三成以内", SOFT),
        ("talent", "前哨、圣城天赋价降到 1/8、1/10", "#b0731a"), ("lord", "层主等级上限每档 +6", "#8a6fc2"), ("spec", "数不动，机器人点上层主专精", PLAN),
        ("try", "数不动，机器人点专精又会试装", "#1f7a5c")]


def chart_progress():
    sch = {r["节点"]: float(r["目标小时"]) for r in csv.DictReader(open(D / "plan/schedule.csv", encoding="utf8")) if r["档"] == "普通"}
    target = [(sch["开边境镇"], 1), (sch["开商道驿站"], 2), (sch["开王都前哨"], 3), (sch["开圣城外围"], 4), (sch["通关普通档"], 5)]
    fig, axs = plt.subplots(2, 3, figsize=(14, 7.6), sharey=True, sharex=True)
    axs = axs.ravel()
    out = {}
    for ax, (arm, name, col) in zip(axs, ARMS):
        rs = out[arm] = runs(arm)
        for r in rs:
            ax.step(r["h"], r["p"], where="post", color=col, alpha=0.6, linewidth=1.1)
        ax.scatter([t for t, _ in target], [n for _, n in target], marker="D", s=40, color=NEED, zorder=3, label="时间表目标")
        n5 = [first(r, 5) for r in rs]
        done = sum(1 for x in n5 if x is not None)
        ax.axhline(5, color=SOFT, linewidth=0.8, linestyle="--")
        ax.text(0.5, 5.15, "通关普通档", color=SOFT, fontsize=8)
        ax.set_title(f"{name}\n{len(rs)} 局里 {done} 局在 {HOURS} 小时内通关普通档", loc="left", color=INK, fontsize=10)
        ax.set_xlabel("真实小时")
        ax.set_xlim(0, HOURS)
        ax.set_ylim(0, 12)
        ax.legend(loc="upper left", frameon=False)
    for i in (0, 3):
        axs[i].set_ylabel("打完的区数（跨档累计，每档 5 区）")
    fig.tight_layout()
    fig.savefig(OUT / "goals2-progress.png")
    plt.close(fig)
    return out


def chart_personas():
    r1 = json.loads((D / "data/goals/personas.json").read_text("utf8"))["summary"]
    r2 = json.loads((D / "data/goals/personas-r2.json").read_text("utf8"))["summary"]
    ids = [("busy", "勤快"), ("idle", "挂机"), ("idle3", "挂机\n回来待 3 分钟"), ("rarity", "只看稀有度"), ("chain", "研究连锁")]
    fig, ax = plt.subplots(figsize=(8, 4.2))
    for i, (k, name) in enumerate(ids):
        for d, col, dx, lab in ((r1, SOFT, -0.14, "第一轮（12-15）"), (r2, HAVE, 0.14, "第二轮（12-17）")):
            if k not in d:
                continue
            g = sorted(d[k]["gold"])
            ax.scatter([i + dx] * len(g), g, s=20, color=col, alpha=0.8, label=lab if i == 0 else None)
            ax.plot([i + dx - 0.1, i + dx + 0.1], [g[len(g) // 2]] * 2, color=col, linewidth=2)
    ax.set_yscale("log")
    ax.set_xticks(range(len(ids)))
    ax.set_xticklabels([n for _, n in ids])
    ax.set_ylabel("20 小时累计金币")
    ax.legend(loc="upper right", frameon=False)
    ax.set_title("四种性格 20 小时的金币：每局一点，横线是中位", loc="left", color=INK, fontsize=10)
    fig.tight_layout()
    fig.savefig(OUT / "goals2-personas.png")
    plt.close(fig)


if __name__ == "__main__":
    out = chart_progress()
    chart_personas()
    for arm, name, _ in ARMS:
        print(name)
        for n, lab in ((3, "开前哨"), (4, "开圣城"), (5, "通关普通"), (10, "通关困难")):
            xs = [first(r, n) for r in out[arm]]
            m = med(xs)
            print(f"  {lab}：{sum(1 for x in xs if x is not None)}/{len(xs)} 局，中位 {m if m else '没到'}，各局 {xs}")
