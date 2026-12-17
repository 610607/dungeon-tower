#!/usr/bin/env python3
"""彩色格位和共鸣（35-resonance.md）的读数和图，写到 docs/design/charts/resonance-*.png。

    python3 docs/design/tools/resonance.py

TBH 的数来自 1.3.0 更新公告和社区数据站（出处见 35-resonance.md）；tower 这边的数都是建议，
在 plan/resonance.csv。只用标准库和 matplotlib，随机部分固定种子。
"""
import csv, itertools, json, math, random
from collections import Counter
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

D = Path(__file__).resolve().parents[1]
ROOT = D.parents[1]
OUT = D / "charts"
OUT.mkdir(exist_ok=True)

for f in ["WenQuanYi Zen Hei", "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", "SimHei"]:
    if any(f == x.name for x in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [f]
        break
plt.rcParams.update({"axes.unicode_minus": False, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 110,
                     "axes.grid": True, "grid.color": "#e6e6ee", "grid.linewidth": 0.6, "font.size": 10})
INK, SOFT = "#2b2d42", "#9aa0b5"
HUE = {"红": "#d4483b", "绿": "#5f9e3a", "蓝": "#3f7fd0", "紫": "#8a55c2", "金": "#d1a12a"}

# ---------- TBH：洗色价格（社区数据站抄的“苦寒圣物匣”，各圣物匣同价位） ----------
TBH = [  # 稀有度, 格数, 首次, 每次加, 封顶
    ("不朽", 3, 9450, 11340, 224910),
    ("奥秘", 4, 35900, 43080, 854420),
    ("超越", 5, 144000, 172800, 3427200),
    ("天界", 6, 603000, 723600, 14351400),
    ("神圣", 7, 2650000, 3180000, 63070000),
    ("宇宙", 8, 12200000, 14640000, 290360000),
]
for g, n, a, s, c in TBH:
    assert a + 19 * s == c, g          # 加 19 次封顶
    assert abs(s / a - 1.2) < 1e-9, g  # 每次加首次的 1.2 倍


def tbh_cost(k):
    """第 k 次洗（从 1 起），按首次价算的倍数。"""
    return 1 + 1.2 * min(k - 1, 19)


# ---------- TBH：整件重洗，四色等概率，要格子里的颜色凑够条件 ----------
def p_whole(n, need, colors=4):
    """n 格各自随机一色，颜色计数满足 need（{色: 数}）的概率。"""
    ok = 0
    for combo in itertools.product(range(colors), repeat=n):
        c = Counter(combo)
        if all(c[k] >= v for k, v in need.items()):
            ok += 1
    return ok / colors ** n


TBH_COND = [  # 名字, 格数, 条件（0 红 1 蓝 2 金 3 紫）
    ("力量 红3", 3, {0: 3}),
    ("处刑 红2紫1", 3, {0: 2, 3: 1}),
    ("处刑 红2紫1·4格", 4, {0: 2, 3: 1}),
    ("双生 蓝2金2", 4, {1: 2, 2: 2}),
    ("迅捷 红1蓝3", 4, {0: 1, 1: 3}),
    ("苦寒 蓝5", 5, {1: 5}),
    ("苦寒 蓝5·8格", 8, {1: 5}),
]


# ---------- tower 建议：洗一格，新颜色不和旧的相同（五色里挑四色） ----------
COLORS = ["红", "绿", "蓝", "紫", "金"]
WASH_CAP = 20  # 第 20 次起封顶，和 TBH 一样


def sim_floor(mob_slots, item_slots, need_mob, need_item, rng, trials=20000):
    """部下格、道具格开格时各随机一色。need_* 是要几格对上指定的颜色（列表，按格类型）。
    玩家只洗没对上的格子，一次洗一格。返回每局洗了几次。"""
    out = []
    for _ in range(trials):
        washes = 0
        for slots, need in ((mob_slots, need_mob), (item_slots, need_item)):
            cols = [rng.randrange(5) for _ in range(slots)]
            want = Counter(need)
            # 先把本来就对上的算掉
            free = []
            for c in cols:
                if want[c] > 0:
                    want[c] -= 1
                else:
                    free.append(c)
            # 剩下的每个要求挑一个没用上的格子洗到对为止：每次 1/4
            for col, left in want.items():
                for _ in range(left):
                    cur = free.pop()
                    while cur != col:
                        washes += 1
                        cur = rng.choice([x for x in range(5) if x != cur])
        out.append(washes)
    return out


def cost_of(washes, start=0):
    """从第 start+1 次洗起连洗 washes 次，按首次价（= 1 分钟收入）算总价。"""
    return sum(tbh_cost(k) for k in range(start + 1, start + washes + 1))


TOWER_COND = [  # 名字, 部下格, 道具格, 部下要的色, 道具要的色（层主自己算 1 份，不占格）
    ("共鸣一·2+2 格", 2, 2, [3], [4]),             # 例：死神 紫2金1 → 部下紫1、道具金1
    ("共鸣二·2+2 格", 2, 2, [3, 3], [4, 4]),       # 紫3金2 → 四格全对
    ("共鸣二·3+3 格", 3, 3, [3, 3], [4, 4]),
    ("共鸣三·4+4 格", 4, 4, [3, 3, 3], [4, 4, 4]),
]


def main():
    rng = random.Random(7)
    rows = []

    # 图 1：TBH 洗色价格
    fig, ax = plt.subplots(1, 2, figsize=(10, 3.6))
    ks = list(range(1, 31))
    ax[0].plot(ks, [tbh_cost(k) for k in ks], color=INK, marker="o", ms=3)
    ax[0].axhline(23.8, color=SOFT, ls="--", lw=1)
    ax[0].text(21, 22, "第 20 次起封顶 23.8×", color=SOFT)
    ax[0].set_title("TBH 每洗一次的价钱（首次价的倍数）")
    ax[0].set_xlabel("这件圣物匣第几次洗")
    ax[0].set_ylabel("× 首次价")
    names = [t[0] for t in TBH]
    ax[1].bar(names, [t[2] for t in TBH], color=SOFT, label="首次")
    ax[1].bar(names, [t[4] for t in TBH], color="none", edgecolor=INK, label="封顶")
    ax[1].set_yscale("log")
    for i, t in enumerate(TBH):
        ax[1].text(i, t[4] * 1.3, f"{t[1]}格", ha="center", fontsize=8, color=INK)
    ax[1].set_title("TBH 各稀有度的洗色价（金币，对数）")
    ax[1].legend(frameon=False)
    fig.tight_layout()
    fig.savefig(OUT / "resonance-tbh-cost.png")
    plt.close(fig)

    # 图 2：凑条件要洗几次
    tbh_e = []
    for name, n, need in TBH_COND:
        p = p_whole(n, need)
        tbh_e.append((name, p, 1 / p, cost_of(round(1 / p))))
        rows.append(["TBH", name, n, f"{p:.4f}", f"{1/p:.1f}", f"{cost_of(round(1/p)):.0f}"])
    tw_e = []
    for name, m, it, nm, ni in TOWER_COND:
        w = sim_floor(m, it, nm, ni, rng)
        mean = sum(w) / len(w)
        c = [cost_of(x) for x in w]
        c.sort()
        tw_e.append((name, mean, sum(c) / len(c), c[len(c) // 2], c[int(len(c) * 0.9)]))
        rows.append(["tower", name, m + it, "", f"{mean:.1f}", f"{sum(c)/len(c):.0f}", f"{c[len(c)//2]:.0f}", f"{c[int(len(c)*0.9)]:.0f}"])

    # tower 换成 TBH 整件重洗（五色）对照
    whole5 = []
    for name, m, it, nm, ni in TOWER_COND:
        # 部下格和道具格分开要求，整层一起洗：两边同时满足
        pm = p_typed(m, Counter(nm))
        pi = p_typed(it, Counter(ni))
        whole5.append((name, 1 / (pm * pi)))
        rows.append(["tower 整层重洗对照", name, m + it, f"{pm*pi:.5f}", f"{1/(pm*pi):.1f}", ""])

    fig, ax = plt.subplots(1, 2, figsize=(10, 3.8))
    y = range(len(tbh_e))
    ax[0].barh(list(y), [e[2] for e in tbh_e], color=SOFT)
    ax[0].set_yticks(list(y), [e[0] for e in tbh_e])
    ax[0].invert_yaxis()
    for i, e in enumerate(tbh_e):
        ax[0].text(e[2], i, f" {e[2]:.0f} 次", va="center", fontsize=8)
    ax[0].set_xscale("log")
    ax[0].set_title("TBH：整件重洗，平均几次凑齐（四色）")
    y = range(len(tw_e))
    ax[1].barh([i - 0.2 for i in y], [e[1] for e in tw_e], height=0.4, color=HUE["紫"], label="tower 建议：洗一格")
    ax[1].barh([i + 0.2 for i in y], [e[1] for e in whole5], height=0.4, color=SOFT, label="照搬整层重洗（五色）")
    ax[1].set_yticks(list(y), [e[0] for e in tw_e])
    ax[1].invert_yaxis()
    ax[1].set_xscale("log")
    for i, e in enumerate(tw_e):
        ax[1].text(e[1], i - 0.2, f" {e[1]:.1f}", va="center", fontsize=8)
    for i, e in enumerate(whole5):
        ax[1].text(e[1], i + 0.2, f" {e[1]:.0f}", va="center", fontsize=8)
    ax[1].legend(frameon=False, fontsize=8, loc="upper center", bbox_to_anchor=(0.5, -0.1), ncol=2)
    ax[1].set_title("tower：平均洗几次（对数）")
    fig.tight_layout()
    fig.savefig(OUT / "resonance-washes.png")
    plt.close(fig)

    # 图 3：要花几分钟收入
    fig, ax = plt.subplots(figsize=(7, 3.6))
    for (name, m, it, nm, ni), col in zip(TOWER_COND, [HUE["绿"], HUE["紫"], HUE["蓝"], HUE["红"]]):
        w = sim_floor(m, it, nm, ni, rng, trials=8000)
        c = sorted(cost_of(x) for x in w)
        ax.plot(c, [(i + 1) / len(c) for i in range(len(c))], color=col, label=name)
    ax.set_xscale("symlog", linthresh=1)
    ax.set_xlabel("花掉的金币（按“首洗 = 当时 1 分钟收入”算，分钟）")
    ax.set_ylabel("已经凑齐的局占比")
    ax.set_title("tower 建议：凑齐共鸣要花多少（累计）")
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(OUT / "resonance-cost.png")
    plt.close(fig)

    # 图 4：现有卡按颜色数
    data = json.loads((ROOT / "content/tower.json").read_text("utf8"))
    tab = lambda n: list(csv.DictReader(open(ROOT / f"content/tables/{n}.csv", encoding="utf8")))
    cmap = {"fire": "红", "oil": "红", "poison": "绿", "ice": "蓝", "dark": "紫", "blade": "金", "gold": "金"}
    cnt = {k: Counter(cmap[r[f]] for r in tab(t)) for k, t, f in (("部下", "mobs", "elem"), ("道具", "items", "tag"), ("层主", "bosses", "elem"))}
    fig, ax = plt.subplots(figsize=(7, 3.2))
    left = [0] * 3
    kinds = list(cnt)
    for col in COLORS:
        v = [cnt[k][col] for k in kinds]
        ax.barh(kinds, v, left=left, color=HUE[col], label=col)
        for i, x in enumerate(v):
            if x:
                ax.text(left[i] + x / 2, i, str(x), ha="center", va="center", color="white", fontsize=9)
        left = [a + b for a, b in zip(left, v)]
    ax.legend(frameon=False, ncol=5, loc="upper center", bbox_to_anchor=(0.5, -0.12))
    ax.set_title("现有的件按颜色分（火油红、毒绿、冰蓝、暗紫、刃财金）")
    ax.grid(False)
    fig.tight_layout()
    fig.savefig(OUT / "resonance-colors.png")
    plt.close(fig)
    for k in kinds:
        rows.append(["颜色", k, sum(cnt[k].values())] + [f"{c}{cnt[k][c]}" for c in COLORS])

    # 图 5：对色还是挑最强（示意，假设写在图里）
    fig, ax = plt.subplots(figsize=(7, 3.4))
    off = list(range(0, 5))
    best = 1.0      # 不管颜色、挑最强的件
    oncol = 0.85    # 对色的件平均只有最强件的八成五
    for name, bonus, need, col in (("共鸣一 +20%", 0.20, 2, HUE["绿"]), ("共鸣二 +45%", 0.45, 4, HUE["紫"])):
        ys = []
        for k in off:  # k 格放了不对色的强件
            on = 4 - k
            base = (on * oncol + k * best) / 4
            ys.append(base * (1 + (bonus if on >= need else 0)))
        ax.plot(off, ys, marker="o", color=col, label=name)
    ax.axhline(1.0, color=SOFT, ls="--", lw=1)
    ax.text(3.1, 1.01, "四格都放最强件", color=SOFT, fontsize=8)
    ax.set_xticks(off)
    ax.set_xlabel("四格里有几格放了不对色的强件")
    ax.set_ylabel("这层出力（四格全最强 = 1）")
    ax.set_title("示意：对色件弱一成五时，共鸣要多强才值得")
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(OUT / "resonance-tradeoff.png")
    plt.close(fig)

    with open(D / "data/sim/resonance.csv", "w", encoding="utf8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["来源", "条件", "格数", "一次成的概率", "平均洗几次", "平均花费（首洗价倍数）", "中位", "九成"])
        w.writerows(rows)
    for r in rows:
        print(r)


def p_typed(n, need):
    """n 格各自五色随机，计数满足 need 的概率。"""
    ok = 0
    for combo in itertools.product(range(5), repeat=n):
        c = Counter(combo)
        if all(c[k] >= v for k, v in need.items()):
            ok += 1
    return ok / 5 ** n


if __name__ == "__main__":
    main()
