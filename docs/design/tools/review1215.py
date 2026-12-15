#!/usr/bin/env python3
"""12-15 第二次审阅的读数画成图（17-review-1215.md 用）。

    python3 docs/design/tools/review1215.py [读数目录]

读数目录默认是项目文件夹的 research/tower-review-1215/data（也可用环境变量 REVIEW1215_DATA 指）。
只读不写那个目录。出 charts/review1215-*.png，屏幕上打印各图用到的数。
"""
import json, os, statistics as st, sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

D = Path(__file__).resolve().parents[1]
OUT = D / "charts"
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("REVIEW1215_DATA", "/mnt/project-files/research/tower-review-1215/data"))

for f in ["Noto Sans CJK SC", "Noto Serif CJK SC", "WenQuanYi Zen Hei", "PingFang SC", "Microsoft YaHei"]:
    if any(f == x.name for x in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [f]
        plt.rcParams["font.family"] = "sans-serif"
        break
plt.rcParams.update({"axes.unicode_minus": False, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 110,
                     "axes.grid": True, "grid.color": "#e6e6ee", "grid.linewidth": 0.6, "font.size": 10})
INK, NEED, HAVE, PLAN, SOFT, WARM = "#2b2d42", "#d43a4c", "#4d79c7", "#2f9e77", "#9aa0b5", "#e0a43a"
RUNS = ["base-7", "base-17", "base-27", "base-37", "base-47", "ext-7", "ext-17", "ext-27"]
REG = ["新手村", "边境镇", "商道驿站", "王都前哨", "圣城外围"]
REG_PLAN = [1, 5, 6, 8, 8]          # plan/schedule.csv 普通档各区的目标用时
TARGET = {"普通": 28, "困难": 60, "噩梦": 100}
BUILDS = [("dark", "暗"), ("poison", "毒"), ("ice", "冰"), ("phys", "物理"), ("fire", "火油")]
HOURS = 120


def load(n):
    return json.loads((SRC / f"{n}.json").read_text("utf8"))


def label(n):
    k, s = n.split("-")
    return f"{'原机器人' if k == 'base' else '多做几样'} 种子 {s}"


def col(n):
    return HAVE if n.startswith("base") else WARM


def tier_at(r, t):
    return next((e["h"] for e in r["events"] if e["k"] == "tierMax" and e["v"] == t), None)


def clears(r):
    """通关普通、困难、噩梦的小时；没到是 None。"""
    nm = next((e["h"] for e in r["events"] if e["k"] == "cleared" and e["v"] == 5 and e["tier"] == 2), None)
    return [tier_at(r, 1), tier_at(r, 2), nm]


def region_spans(r):
    """普通档五个区各用了几小时；没打完的那一区记到 120 小时并标 False。"""
    ev = sorted((e["v"], e["h"]) for e in r["events"] if e["k"] == "cleared" and e["tier"] == 0 and e["v"] > 0)
    ends = [h for _, h in ev][:4]
    hard = tier_at(r, 1)
    if hard is not None:
        ends.append(hard)
    out, prev = [], 0.0
    for h in ends:
        out.append((h - prev, True))
        prev = h
    if len(out) < 5:
        out.append((HOURS - prev, False))
    return out


def chart_clear(runs):
    fig, ax = plt.subplots(figsize=(8.6, 4.4))
    for i, (name, tgt) in enumerate(TARGET.items()):
        ax.axvline(tgt, color=NEED, lw=1.2, ls="--")
        ax.text(tgt + 1, len(RUNS) - 0.1, f"{name}目标 {tgt}", color=NEED, ha="left", va="center", fontsize=9)
    marks = ["o", "s", "D"]
    print("通关时间（普通 / 困难 / 噩梦）")
    for y, n in enumerate(RUNS):
        cs = clears(runs[n])
        print(" ", label(n), cs)
        ax.plot([0, HOURS], [y, y], color="#e6e6ee", lw=4, solid_capstyle="round", zorder=1)
        for j, h in enumerate(cs):
            if h is None:
                continue
            ax.scatter(h, y, marker=marks[j], s=62, color=[INK, HAVE, PLAN][j], zorder=3)
            ax.text(h, y - 0.24, f"{h:.0f}", ha="right" if j == 1 else "center" if j == 0 else "left", fontsize=8, color=INK)
        if cs[2] is None:
            ax.text(HOURS + 1.5, y, "120 小时没打完", va="center", fontsize=8, color=SOFT)
    for j, t in enumerate(TARGET):
        ax.scatter([], [], marker=marks[j], color=[INK, HAVE, PLAN][j], label=f"通关{t}")
    ax.set_yticks(range(len(RUNS)))
    ax.set_yticklabels([label(n) for n in RUNS])
    ax.set_xlim(0, 142)
    ax.set_ylim(-0.6, len(RUNS) + 0.2)
    ax.invert_yaxis()
    ax.set_xlabel("小时")
    ax.set_title("各局通关时间和目标（8 局 × 120 小时）", loc="left", color=INK)
    ax.legend(loc="lower right", frameon=False, fontsize=9)
    ax.grid(axis="y", visible=False)
    fig.tight_layout()
    fig.savefig(OUT / "review1215-clear.png")
    plt.close(fig)


def chart_regions(runs):
    fig, ax = plt.subplots(figsize=(8.6, 4.2))
    print("普通档各区用时（小时）")
    for i, reg in enumerate(REG):
        vals = []
        for k, n in enumerate(RUNS):
            sp = region_spans(runs[n])
            if i >= len(sp):
                continue
            d, done = sp[i]
            vals.append(d)
            x = i + (k - 3.5) * 0.07
            ax.scatter(x, max(d, 0.08), s=44, color=col(n), marker="o" if done else "^", zorder=3,
                       facecolors=col(n) if done else "none")
        med = st.median(vals)
        print(f"  {reg} 目标 {REG_PLAN[i]}，读数 {min(vals):.1f}–{max(vals):.1f}，中位 {med:.1f}")
        ax.plot([i - 0.33, i + 0.33], [REG_PLAN[i]] * 2, color=NEED, lw=2)
        ax.plot([i - 0.33, i + 0.33], [med] * 2, color=INK, lw=1.2, ls=":")
        ax.text(i + 0.36, REG_PLAN[i], f"目标 {REG_PLAN[i]}", color=NEED, va="center", fontsize=8)
        ax.text(i + 0.36, med, f"中位 {med:.1f}", color=INK, va="center", fontsize=8)
    ax.scatter([], [], color=HAVE, label="原机器人")
    ax.scatter([], [], color=WARM, label="多做几样")
    ax.scatter([], [], marker="^", facecolors="none", edgecolors=SOFT, label="120 小时没打完")
    ax.set_yscale("log")
    ax.set_yticks([0.1, 0.3, 1, 3, 10, 30, 100])
    ax.set_yticklabels(["0.1", "0.3", "1", "3", "10", "30", "100"])
    ax.set_xticks(range(5))
    ax.set_xticklabels(REG)
    ax.set_xlim(-0.5, 4.9)
    ax.set_ylabel("这一区用了几小时")
    ax.set_title("普通档各区用时：商道比目标快十倍，前哨和圣城慢一倍、各局差十几到几十倍", loc="left", color=INK, fontsize=10.5)
    ax.legend(frameon=False, fontsize=9, loc="upper left")
    fig.tight_layout()
    fig.savefig(OUT / "review1215-regions.png")
    plt.close(fig)


def chart_gold(runs):
    fig, (a, b) = plt.subplots(1, 2, figsize=(10.4, 4.2))
    print("手里金币占累计收入的比例（60 小时）、买天赋的间隔")
    for n in RUNS:
        r = runs[n]
        rows = [x for x in r["rows"] if x["total"] > 0 and x["h"] >= 0.5]   # 累计金币到顶以后读成 0，不画
        a.plot([x["h"] for x in rows], [100 * x["gold"] / x["total"] for x in rows], color=col(n), lw=1, alpha=0.85)
        x60 = [x for x in rows if x["h"] <= 60.01][-1]
        buys = r["buys"]
        gaps = [(buys[i], buys[i + 1] - buys[i]) for i in range(len(buys) - 1) if buys[i + 1] - buys[i] >= 0.02]
        b.scatter([g[0] for g in gaps], [g[1] for g in gaps], s=9, color=col(n), alpha=0.55, linewidths=0)
        over = [g[1] for g in gaps if g[1] > 1]
        print(f"  {label(n)}：60 小时手里 {x60['gold']:.3g}，占累计 {100 * x60['gold'] / x60['total']:.0f}%；"
              f"超过 1 小时的间隔 {len(over)} 次，共 {sum(over):.0f} 小时，最长 {max(g[1] for g in gaps):.1f}")
    a.set_xlabel("小时")
    a.set_ylabel("手里的金币 ÷ 累计收入（%）")
    a.set_ylim(0, 100)
    a.set_title("攒着没花的金币占多少", loc="left", color=INK)
    a.plot([], [], color=HAVE, label="原机器人")
    a.plot([], [], color=WARM, label="多做几样")
    a.legend(frameon=False, fontsize=9)
    b.axhline(1, color=NEED, lw=1.2, ls="--")
    b.text(119, 1.12, "验收线 1 小时", color=NEED, ha="right", fontsize=9)
    b.axhline(5 / 60, color=NEED, lw=0.8, ls=":")
    b.text(119, 5 / 60 * 0.72, "头一小时的验收线 5 分钟", color=NEED, ha="right", fontsize=8)
    b.set_yscale("log")
    b.set_yticks([0.03, 0.1, 0.3, 1, 3, 10, 30])
    b.set_yticklabels(["2 分钟", "6 分钟", "18 分钟", "1 小时", "3", "10", "30"])
    b.set_xlabel("买的时候是第几小时")
    b.set_ylabel("距下一次买天赋")
    b.set_title("两次买天赋隔多久（一点一次）", loc="left", color=INK)
    fig.tight_layout()
    fig.savefig(OUT / "review1215-gold.png")
    plt.close(fig)


def chart_builds(read):
    fig, ax = plt.subplots(figsize=(8.6, 4.2))
    bs = read["builds"]
    names = BUILDS + [("free", "自由配")]
    print("流派 12 小时累计金币")
    meds = {}
    for i, (k, zh) in enumerate(names):
        g = [v["g12"] for v in bs[k].values()]
        meds[k] = st.median(g)
        c = SOFT if k == "free" else HAVE
        ax.scatter([i] * len(g), g, s=46, color=c, zorder=3)
        ax.plot([i - 0.28, i + 0.28], [meds[k]] * 2, color=INK, lw=1.6)
        ax.text(i + 0.31, meds[k], f"{meds[k] / 1e8:.2f} 亿" if meds[k] >= 1e7 else f"{meds[k] / 1e4:.0f} 万", va="center", fontsize=8.5, color=INK)
        if k != "free":
            far = [sum(1 for o in v["open"] if o is not None and o <= 12) + 1 for v in bs[k].values()]
            ax.text(i, 6e5, f"12 小时开到第 {min(far)}–{max(far)} 区" if min(far) != max(far) else f"12 小时开到第 {far[0]} 区",
                    ha="center", fontsize=8, color=SOFT)
        print(f"  {zh} 中位 {meds[k]:.3g}，各局 {sorted(g)}")
    top, low = meds["dark"], meds["fire"]
    ax.axhspan(top / 3, top, color=PLAN, alpha=0.10, zorder=0)
    ax.text(len(names) - 0.55, top / 1.7, "验收线：和最强差 3 倍以内", color=PLAN, ha="right", fontsize=9)
    ax.set_title(f"只用一套流派，12 小时累计金币：暗是火油的 {top / low:.0f} 倍", loc="left", color=INK)
    ax.set_yscale("log")
    ax.set_ylim(4e5, 4e9)
    ax.set_xticks(range(len(names)))
    ax.set_xticklabels([zh for _, zh in names])
    ax.set_xlim(-0.6, len(names) - 0.2)
    ax.set_ylabel("12 小时累计金币（每点一局）")
    fig.tight_layout()
    fig.savefig(OUT / "review1215-builds.png")
    plt.close(fig)


def chart_stock(runs):
    fig, axs = plt.subplots(1, 3, figsize=(12.4, 4.0))
    a, b, c = axs
    print("上阵道具里传说以上的占比、分解掉的多余符文、没花的魂")
    for n in RUNS:
        r = runs[n]
        rows = r["rows"]
        hs = [x["h"] for x in rows]
        leg = [100 * (x["eqI"][4] + x["eqI"][5] + x["eqM"][4] + x["eqM"][5]) / max(1, sum(x["eqI"]) + sum(x["eqM"])) for x in rows]
        k = 6   # 每小时 6 行，按一小时取平均，去掉换装时的抖动
        sm = [sum(leg[max(0, i - k + 1):i + 1]) / len(leg[max(0, i - k + 1):i + 1]) for i in range(len(leg))]
        a.plot(hs, sm, color=col(n), lw=1, alpha=0.85)
        hard = tier_at(r, 1)
        if hard is not None:
            i = min(range(len(hs)), key=lambda j: abs(hs[j] - hard))
            a.scatter(hs[i], sm[i], s=26, color=INK, zorder=3)
        b.plot(hs, [x["scr"]["glyph"] for x in rows], color=col(n), lw=1, alpha=0.85)
        c.plot(hs, [x["souls"] for x in rows], color=col(n), lw=1, alpha=0.85)
        x60 = [x for x in rows if x["h"] <= 60.01][-1]
        print(f"  {label(n)}：60 小时 多余符文 {x60['scr']['glyph']}，魂 {x60['souls']}，魔石 {x60['dust']}；"
              f"120 小时 多余符文 {rows[-1]['scr']['glyph']}，魂 {rows[-1]['souls']}，魔石 {rows[-1]['dust']}")
    a.axhline(30, color=NEED, lw=1.2, ls="--")
    a.text(119, 32, "验收线：通关普通时 30%", color=NEED, ha="right", fontsize=8.5)
    a.scatter([], [], s=26, color=INK, label="通关普通的时候")
    a.legend(frameon=False, fontsize=8.5, loc="lower right")
    a.set_ylim(0, 100)
    a.set_ylabel("上阵的道具和部下里传说以上（%）")
    a.set_title("稀有度", loc="left", color=INK)
    b.axhline(30, color=NEED, lw=1.2, ls="--")
    b.text(2, 60, "验收线：闲置 30 个", color=NEED, fontsize=8.5)
    b.set_ylabel("多出来的符文，累计（个）")
    b.set_title("符文", loc="left", color=INK)
    c.set_ylabel("手里没花的魂（个）")
    c.set_title("魂", loc="left", color=INK)
    for ax in axs:
        ax.set_xlabel("小时")
    fig.tight_layout()
    fig.savefig(OUT / "review1215-stock.png")
    plt.close(fig)


def main():
    if not SRC.is_dir():
        sys.exit(f"找不到读数目录：{SRC}")
    OUT.mkdir(exist_ok=True)
    runs = {n: load(n) for n in RUNS}
    read = load("readings")
    chart_clear(runs)
    chart_regions(runs)
    chart_gold(runs)
    chart_builds(read)
    chart_stock(runs)
    print("写了", ", ".join(sorted(p.name for p in OUT.glob("review1215-*.png"))))


if __name__ == "__main__":
    main()
