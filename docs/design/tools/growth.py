#!/usr/bin/env python3
"""每档成长来源（issue 95，15-growth.md）：读机器人读数、算预算、画图。

    python3 docs/design/tools/growth.py          # 画 charts/growth-*.png，打印读数表

读 data/growth/seed-*.csv（tools/growth_probe.js 跑出来的）、plan/growth_budget.csv（建议）。
"""
import csv, glob, json, math
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

D = Path(__file__).resolve().parents[1]
ROOT = D.parents[1]
OUT = D / "charts"
OUT.mkdir(exist_ok=True)
DATA = json.loads((ROOT / "content/tower.json").read_text("utf8"))
B = DATA["balance"]

for f in ["WenQuanYi Zen Hei", "Noto Sans CJK SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "SimHei"]:
    if any(f == x.name for x in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [f]
        break
plt.rcParams.update({"axes.unicode_minus": False, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 110,
                     "axes.grid": True, "grid.color": "#e6e6ee", "grid.linewidth": 0.6, "font.size": 10})
INK, NEED, HAVE, PLAN, SOFT = "#2b2d42", "#d43a4c", "#4d79c7", "#2f9e77", "#9aa0b5"
SRC_COL = ["#4d79c7", "#8e6cc9", "#2f9e77", "#e0a43a", "#d46b8c", "#5fb3c9", "#9aa0b5"]
TIERS = ["普通", "困难", "噩梦"]


def runs():
    out = {}
    for p in sorted(glob.glob(str(D / "data/growth/seed-*.csv"))):
        rs = list(csv.DictReader(open(p, encoding="utf8")))
        out[Path(p).stem.split("-")[1]] = [{k: float(v) for k, v in r.items()} for r in rs]
    return out


def first(rs, cond):
    for r in rs:
        if cond(r):
            return r["hours"]
    return None


def milestones(R):
    """每局：开各区、进困难、进噩梦的小时数。"""
    print("| 种子 | 开边境 | 开商道 | 开前哨 | 开圣城 | 进困难 | 困难开边境 | 困难开商道 | 进噩梦 | 末尾站得住的倍数 |")
    print("|---|---|---|---|---|---|---|---|---|---|")
    for s, rs in R.items():
        f = lambda t, i: first(rs, lambda r: r["tier"] > t or (r["tier"] == t and r["region"] >= i))
        cells = [f(0, 1), f(0, 2), f(0, 3), f(0, 4), f(1, 0), f(1, 1), f(1, 2), f(2, 0)]
        txt = ["—" if c is None else f"{c:g}" for c in cells]
        print(f"| {s} | " + " | ".join(txt) + f" | {rs[-1]['maxneed']:.3g} |")


SOURCES = [("装备等级", "ilvl_x"), ("稀有度", "rar_x"), ("强化", "enh_x"), ("天赋（道具伤害）", "trap_x"), ("层主等级", "boss_x")]


def split(R):
    """进困难那一刻 vs 跑到最后：每样来源长了多少倍，剩下的算“其余”（层数、部下、反应、词条）。"""
    rows = []
    for s, rs in R.items():
        hard = [r for r in rs if r["tier"] >= 1]
        if not hard:
            continue
        a, b = hard[0], rs[-1]
        need = b["maxneed"] / a["maxneed"]
        got = {n: b[k] / a[k] for n, k in SOURCES}
        prod = math.prod(got.values())
        rows.append((s, a["hours"], b["hours"], need, got, need / prod))
    print("\n| 种子 | 进困难 | 到 | 站得住的倍数涨了 | " + " | ".join(n for n, _ in SOURCES) + " | 其余 |")
    print("|---|---|---|---|" + "---|" * (len(SOURCES) + 1))
    for s, h0, h1, need, got, rest in rows:
        print(f"| {s} | {h0:g} | {h1:g} | ×{need:.3g} | " + " | ".join(f"×{v:.2g}" for v in got.values()) + f" | ×{rest:.2g} |")
    return rows


def chart_need(R):
    fig, ax = plt.subplots(figsize=(8.4, 4.2))
    for s, rs in R.items():
        ax.plot([r["hours"] for r in rs], [r["maxneed"] for r in rs], color=HAVE, lw=1.2, alpha=0.75)
        h = first(rs, lambda r: r["tier"] >= 1)
        if h:
            ax.plot([h], [next(r["maxneed"] for r in rs if r["hours"] == h)], "o", color=INK, ms=4)
    end_hard = B["tier_hp"][1] * B["tier_hp"][1]
    for y, t in [(B["tier_hp"][1], "困难开头"), (end_hard, "困难末尾（现在）")]:
        ax.axhline(y, color=NEED, lw=0.9, ls="--")
        ax.text(1, y * 1.3, t, color=NEED, fontsize=9)
    plan = rows_plan()
    hard_end = plan[1]["need_plan"] * B["tier_hp"][1]
    ax.axhline(hard_end, color=PLAN, lw=0.9, ls="--")
    ax.text(1, hard_end * 1.3, "困难末尾（建议）", color=PLAN, fontsize=9)
    ax.set_yscale("log")
    ax.set_xlabel("小时（机器人，局内秒 / 1800）")
    ax.set_ylabel("站得住的冒险者血量倍数")
    ax.set_title("机器人站得住的危险度：进困难先涨一截，然后停在困难边境（黑点 = 进困难）", loc="left", fontsize=11)
    fig.tight_layout()
    fig.savefig(OUT / "growth-now.png")


def rows_plan():
    return [{k: (float(v) if k not in ("档", "说明") else v) for k, v in r.items()}
            for r in csv.DictReader(open(D / "plan/growth_budget.csv", encoding="utf8"))]


def budget():
    """建议：每档要多少、每样来源给多少（plan/growth_budget.csv）。"""
    P = rows_plan()
    cols = [c for c in P[0] if c.startswith("src_")]
    names = {c: c[4:] for c in cols}
    fig, axes = plt.subplots(1, 2, figsize=(9.6, 4.2), sharey=True)
    for ax, key, title in [(axes[0], "now", "现在"), (axes[1], "plan", "建议")]:
        for i, r in enumerate(P):
            base = 0.0
            for j, c in enumerate(cols):
                v = math.log10(r[c] if key == "plan" else r.get("now_" + c[4:], 1) or 1)
                if v <= 0:
                    continue
                ax.bar(i, v, bottom=base, color=SRC_COL[j % len(SRC_COL)], width=0.6)
                base += v
            ax.plot([i - 0.38, i + 0.38], [math.log10(r["need_" + key])] * 2, color=NEED, lw=2.2)
            ax.text(i, math.log10(r["need_" + key]) + 0.08, f"要 ×{r['need_' + key]:,.0f}", ha="center", color=NEED, fontsize=9)
            ax.text(i, base / 2, f"×{10 ** base:,.0f}", ha="center", color="white", fontsize=9, fontweight="bold")
        ax.set_xticks(range(len(P)))
        ax.set_xticklabels([r["档"] for r in P])
        ax.set_title(title, loc="left", fontsize=11)
        ax.set_yticks(range(0, 5))
        ax.set_yticklabels(["×1", "×10", "×100", "×1,000", "×10,000"])
    from matplotlib.patches import Patch
    axes[1].legend(handles=[Patch(color=SRC_COL[j % len(SRC_COL)], label=names[c]) for j, c in enumerate(cols)],
                   fontsize=8, loc="upper right", frameon=False)
    fig.suptitle("每档要涨多少（红线）和成长来源给多少（柱，按对数叠）", x=0.02, ha="left", fontsize=11)
    fig.tight_layout()
    fig.savefig(OUT / "growth-budget.png")


def schedule():
    """建议时间表：每档几小时，每小时左右拿到一样新东西。"""
    S = list(csv.DictReader(open(D / "plan/growth_schedule.csv", encoding="utf8")))
    fig, ax = plt.subplots(figsize=(9.6, 3.6))
    lanes = sorted({r["来源"] for r in S}, key=lambda x: [r["来源"] for r in S].index(x))
    for r in S:
        y = lanes.index(r["来源"])
        h = float(r["小时"])
        ax.plot([h], [y], "o", color=SRC_COL[y % len(SRC_COL)], ms=6)
    for t, h in [(1, 28), (2, 60)]:
        ax.axvline(h, color=SOFT, ls=":", lw=1)
        ax.text(h + 0.5, len(lanes) - 0.6, f"进{TIERS[t]}", color=INK, fontsize=9)
    ax.set_yticks(range(len(lanes)))
    ax.set_yticklabels(lanes)
    ax.set_xlabel("小时（建议）")
    ax.set_title("建议：每样来源在每档都有东西可拿（点 = 这一样来源拿到新东西）", loc="left", fontsize=11)
    ax.set_ylim(-0.6, len(lanes) - 0.2)
    fig.tight_layout()
    fig.savefig(OUT / "growth-schedule.png")


if __name__ == "__main__":
    R = runs()
    if R:
        milestones(R)
        split(R)
        chart_need(R)
    budget()
    schedule()
    print("\n图写到", OUT)
