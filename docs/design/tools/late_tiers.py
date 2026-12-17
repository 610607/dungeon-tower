#!/usr/bin/env python3
"""画 38-late-tiers.md 的图，写到 docs/design/charts/late-tiers.png。

    python3 docs/design/tools/late_tiers.py

读 data/goals/round2/{try,curve74,gold,curve85}/seed-*.csv（会试装的长局机器人，同样八个种子）。
"""
import goals_round2 as G
import matplotlib.pyplot as plt

SEEDS = {7, 17, 27, 37, 47, 57, 67, 77}
ARMS = [("try", "现在的数（跑到 40 小时）", G.HAVE), ("curve74", "困难档曲线 0.70→0.74", G.SOFT),
        ("gold", "后两档赏金减半到四分之一，噩梦血量翻倍", "#b0731a"), ("curve85", "曲线 0.85 / 0.75（建议）", G.PLAN)]


def main():
    G.HOURS = 48
    fig, axs = plt.subplots(1, 4, figsize=(15, 4.2), sharey=True, sharex=True)
    for ax, (arm, name, col) in zip(axs, ARMS):
        rs = [r for r in G.runs(arm) if r["seed"] in SEEDS]
        for r in rs:
            ax.step(r["h"], r["p"], where="post", color=col, alpha=0.65, linewidth=1.1)
        for y, lab, t in ((5, "通关普通档", 28), (10, "通关困难档", 60), (15, "通关噩梦档", 100)):
            ax.axhline(y, color=G.SOFT, linewidth=0.8, linestyle="--")
            ax.text(0.5, y + 0.15, f"{lab}（目标 {t} 小时）", color=G.SOFT, fontsize=8)
        ax.scatter([28], [5], marker="D", s=40, color=G.NEED, zorder=3)
        xs = [G.first(r, 10) for r in rs]
        m = G.med(xs)
        print(name, "通关困难", xs, "中位", m)
        ax.set_title(f"{name}\n通关困难档 {sum(1 for x in xs if x is not None)} / {len(rs)}", loc="left", color=G.INK, fontsize=10)
        ax.set_xlabel("真实小时")
        ax.set_xlim(0, 48)
        ax.set_ylim(0, 16.5)
    axs[0].set_ylabel("打完的区数（跨档累计，每档 5 区）")
    fig.tight_layout()
    fig.savefig(G.OUT / "late-tiers.png")


if __name__ == "__main__":
    main()
