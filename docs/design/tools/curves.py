#!/usr/bin/env python3
"""画 08-numbers.md 用的曲线，写到 docs/design/charts/。

    python3 docs/design/tools/curves.py

读 content/tower.json（现状）、plan/power_budget.csv、plan/schedule.csv（建议）、data/longrun/*.csv（机器人读数）。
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
L = json.loads((ROOT / "locales/zh.json").read_text("utf8"))

for f in ["WenQuanYi Zen Hei", "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", "SimHei"]:
    if any(f == x.name for x in font_manager.fontManager.ttflist):
        plt.rcParams["font.sans-serif"] = [f]
        break
plt.rcParams.update({"axes.unicode_minus": False, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 110,
                     "axes.grid": True, "grid.color": "#e6e6ee", "grid.linewidth": 0.6, "font.size": 10})
INK, NEED, HAVE, PLAN, SOFT = "#2b2d42", "#d43a4c", "#4d79c7", "#2f9e77", "#9aa0b5"
TIERS = ["普通", "困难", "噩梦"]
REG = [L["region"][r["id"]] for r in DATA["regions"]]
STEPS = int(B["region_steps"])


def rows(p):
    return list(csv.DictReader(open(D / p, encoding="utf8")))


def need():
    """每一步冒险者的血量倍数：档 × 区，区内每步按到下一区的比例匀速涨。"""
    sc = [r["scale"] for r in DATA["regions"]]
    out = []
    for t, th in enumerate(B["tier_hp"]):
        nxt_tier = B["tier_hp"][t + 1] if t + 1 < len(B["tier_hp"]) else th * B["tier_hp"][-1] / B["tier_hp"][-2]
        for i, s in enumerate(sc):
            a = th * s
            b = th * sc[i + 1] if i + 1 < len(sc) else nxt_tier * sc[0]
            for k in range(STEPS):
                out.append(a * (b / a) ** (k / STEPS))
    return out


def tier_ticks(ax, n):
    per = len(REG) * STEPS
    for t in range(1, len(TIERS)):
        ax.axvline(t * per, color=SOFT, lw=0.8, ls=":")
    ax.set_xticks([t * per + i * STEPS for t in range(len(TIERS)) for i in range(len(REG))])
    ax.set_xticklabels([REG[i][:2] for _ in TIERS for i in range(len(REG))], fontsize=8)
    for t, name in enumerate(TIERS):
        ax.text(t * per + per / 2, 1.02, name + "档", transform=ax.get_xaxis_transform(), ha="center", color=INK)


def chart_need():
    nd = need()
    bud = rows("plan/power_budget.csv")
    per = len(REG) * STEPS
    cur = [math.prod(float(r[c]) for r in bud) for c in ["普通档现在", "困难档现在", "噩梦档现在"]]
    plan = math.prod(float(r["每档建议"]) for r in bud)
    # 现在：普通档的来源刚好够用（机器人能打到圣城），之后每档只多出表里那几样。
    have, base = [], 1.0
    tier_need = [B["tier_hp"][1] / B["tier_hp"][0]] * 3  # 每档从新手村第 0 步到下一档新手村第 0 步
    for t in range(3):
        g = tier_need[0] if t == 0 else cur[t]
        have += [base * g ** ((k + 1) / per) for k in range(per)]
        base *= g
    planned, base = [], 1.0
    for t in range(3):
        g = tier_need[0] if t == 0 else plan
        planned += [base * g ** ((k + 1) / per) for k in range(per)]
        base *= g
    ilv = [B["ilvl_mult"] ** (B["tier_ilvl"][k // per] + (k % per)) for k in range(3 * per)]
    fig, ax = plt.subplots(figsize=(9, 4.6))
    ax.semilogy(nd, color=NEED, lw=2.2, label="要多强：冒险者血量倍数")
    ax.semilogy(have, color=HAVE, lw=2, label="现在有的成长来源（估算）")
    ax.semilogy(planned, color=PLAN, lw=2, ls="--", label="建议：每档七样来源各长一截")
    ax.semilogy(ilv, color=SOFT, lw=1.5, label="只算装备等级")
    tier_ticks(ax, len(nd))
    gap = nd[-1] / have[-1]
    ax.annotate(f"噩梦档末尾差 {gap:,.0f} 倍", xy=(len(nd) - 1, have[-1]), xytext=(len(nd) - 48, have[-1] / 60), color=HAVE,
                arrowprops=dict(arrowstyle="-", color=HAVE))
    ax.set_ylabel("倍数（对数）")
    ax.legend(loc="upper left", frameon=False)
    ax.set_title("要多强，和成长从哪来", loc="left", color=INK, pad=22)
    fig.tight_layout()
    fig.savefig(OUT / "need-vs-growth.png")
    plt.close(fig)
    return tier_need, cur, plan


def chart_budget():
    bud = rows("plan/power_budget.csv")
    cols = [("普通档现在", "普通\n现在"), ("困难档现在", "困难\n现在"), ("噩梦档现在", "噩梦\n现在"), ("每档建议", "每档\n建议")]
    pal = ["#4d79c7", "#8e6bbf", "#c9973f", "#2f9e77", "#d43a4c", "#5fb3b3", "#e07b39"]
    fig, ax = plt.subplots(figsize=(8, 4.4))
    for x, (c, lab) in enumerate(cols):
        bottom = 0.0
        for i, r in enumerate(bud):
            h = math.log10(float(r[c]))
            ax.bar(x, h, bottom=bottom, color=pal[i], width=0.62, label=r["来源"] if x == 0 else None)
            if h > 0.12:
                ax.text(x, bottom + h / 2, f"×{float(r[c]):g}", ha="center", va="center", color="white", fontsize=8)
            bottom += h
        ax.text(x, bottom + 0.06, f"合计 ×{10 ** bottom:,.0f}", ha="center", fontsize=9, color=INK)
    per_tier = math.log10(B["tier_hp"][1])
    ax.axhline(per_tier, color=NEED, lw=1.5, ls="--")
    ax.text(2, per_tier + 0.07, f"每档要 ×{B['tier_hp'][1]:,}", color=NEED, ha="center")
    ax.set_xticks(range(len(cols)))
    ax.set_xticklabels([c[1] for c in cols])
    ax.set_yticks(range(0, 6))
    ax.set_yticklabels([f"×{10 ** i:,}" for i in range(0, 6)])
    ax.grid(axis="x", visible=False)
    ax.legend(loc="upper right", frameon=False, fontsize=8, ncol=2)
    ax.set_title("每一档的成长预算：各来源占多少（对数堆叠）", loc="left", color=INK)
    fig.tight_layout()
    fig.savefig(OUT / "budget.png")
    plt.close(fig)


def longrun():
    """每局：到每个（档，已开区数）的第一个小时数。"""
    runs = []
    for f in sorted(glob.glob(str(D / "data/longrun/seed-*.csv"))):
        rs = list(csv.DictReader(open(f, encoding="utf8")))
        first, t0 = {}, 0
        for r in rs:
            t = int(r["tier"])
            k = (t, int(r["opened"]))
            first.setdefault(k, float(r["hours"]))
            first.setdefault((t, 0), float(r["hours"]))
        runs.append({"file": Path(f).stem, "first": first, "rows": rs})
    return runs


def chart_schedule():
    sch = [r for r in rows("plan/schedule.csv") if r["节点"].startswith("开") and "层" not in r["节点"] or r["节点"].startswith("通关")]
    runs = longrun()
    labels, target, got = [], [], []
    for r in sch:
        t = TIERS.index(r["档"])
        if r["节点"].startswith("通关"):
            key = (t + 1, 0)
        else:
            key = (t, [x for x in REG].index(r["节点"][1:]) + 1)
        labels.append(f"{r['档']}·{r['节点']}")
        target.append(float(r["目标小时"]))
        got.append([run["first"].get(key) for run in runs])
    fig, ax = plt.subplots(figsize=(9, 5))
    y = list(range(len(labels)))[::-1]
    ax.scatter(target, y, marker="D", s=46, color=PLAN, zorder=3, label="目标")
    for i, run in enumerate(runs):
        xs = [(g[i], yy) for g, yy in zip(got, y) if g[i] is not None]
        if xs:
            ax.scatter([a for a, _ in xs], [b for _, b in xs], s=22, color=HAVE, alpha=0.8, zorder=2, label="机器人（每局一点）" if i == 0 else None)
    end = max(float(run["rows"][-1]["hours"]) for run in runs) if runs else 0
    for g, tg, yy in zip(got, target, y):
        if runs and tg <= end and all(v is None for v in g):
            ax.text(tg / 1.12, yy, f"{end:.0f} 小时内没到", va="center", ha="right", color=NEED, fontsize=8)
    ax.set_yticks(y)
    ax.set_yticklabels(labels)
    ax.set_xscale("log")
    ax.set_xlim(0.4, 260)
    ax.set_xticks([0.5, 1, 3, 6, 12, 24, 48, 96, 200])
    ax.set_xticklabels(["0.5", "1", "3", "6", "12", "24", "48", "96", "200"])
    ax.set_xlabel("真实小时")
    ax.legend(loc="upper right", frameon=False)
    ax.set_title("时间表：目标和机器人读数", loc="left", color=INK)
    fig.tight_layout()
    fig.savefig(OUT / "schedule.png")
    plt.close(fig)
    return labels, target, got


def chart_talents():
    costs = sorted(c for r in DATA["runes"] for c in r["costs"])
    cum, s = [], 0
    for c in costs:
        s += c
        cum.append(s)
    runs = longrun()
    fig, ax = plt.subplots(figsize=(9, 4.4))
    ax.semilogy(range(1, len(cum) + 1), cum, color=INK, lw=2, label="按价钱从低到高买，累计要花多少")
    ax.semilogy(range(1, len(costs) + 1), costs, color=SOFT, lw=1.2, label="这一级的价钱")
    end = max((float(run["rows"][-1]["hours"]) for run in runs), default=0)
    marks = [h for h in [1, 3, 12, 30, 60, 120] if h <= end + 0.5]
    for i, h in enumerate(marks):
        vals = []
        for run in runs:
            rr = [r for r in run["rows"] if float(r["hours"]) <= h]
            if rr:
                vals.append(float(rr[-1]["total_gold"]))
        if vals:
            v = sorted(vals)[len(vals) // 2]
            n = sum(c <= v for c in cum)
            ax.axhline(v, color=HAVE, lw=0.8, ls=":")
            ax.text(len(cum) - (i % 2) * 70, v * 1.15, f"机器人 {h} 小时累计金币：够买 {n} 级", ha="right", color=HAVE, fontsize=8)
    ax.set_xlabel(f"天赋级数（共 {len(costs)} 级）")
    ax.set_ylabel("金币（对数）")
    ax.legend(loc="upper left", frameon=False)
    ax.set_title("天赋价钱和机器人的累计金币", loc="left", color=INK)
    fig.tight_layout()
    fig.savefig(OUT / "talents.png")
    plt.close(fig)


def chart_rarity():
    fig, ax = plt.subplots(figsize=(8, 4.2))
    pal = ["#8a8d9b", "#b87333", "#9aa7b8", "#8e6bbf", "#d9a520", "#d43a4c"]
    lv = list(range(1, 151))
    for i, m in enumerate(B["item_rarity_mult"]):
        ax.semilogy(lv, [m * B["ilvl_mult"] ** (x - 1) for x in lv], color=pal[i], lw=1.8, label=L["rar"][i])
    for t, x in enumerate(B["tier_ilvl"]):
        ax.axvline(max(x, 1), color=SOFT, lw=0.8, ls=":")
        ax.text(x + 2, 1.02, TIERS[t] + "档", transform=ax.get_xaxis_transform(), color=INK, fontsize=9)
    k = math.log(B["item_rarity_mult"][-1]) / math.log(B["ilvl_mult"])
    ax.text(150, 1.3, f"神话比普通 ×{B['item_rarity_mult'][-1]:g}，相当于 {k:.0f} 级", ha="right", color=INK, fontsize=9)
    ax.set_xlabel("装备等级")
    ax.set_ylabel("倍数（对数）")
    ax.legend(loc="upper left", frameon=False, ncol=3, fontsize=8)
    ax.set_title("稀有度和等级：一件装备的倍数", loc="left", color=INK, pad=18)
    fig.tight_layout()
    fig.savefig(OUT / "rarity-ilvl.png")
    plt.close(fig)


def chart_levels():
    fig, ax = plt.subplots(figsize=(8, 4.2))
    lv = list(range(1, 21))
    ax.semilogy(lv, [B["mob_lv_step"] ** (x - 1) for x in lv], color=HAVE, lw=2, label=f"部下等级（每级 ×{B['mob_lv_step']:g}，上限 {B['mob_lv_max']:g}）")
    ax.semilogy(lv, [B["boss_lv_step"] ** (x - 1) for x in lv], color=NEED, lw=2, label=f"层主等级（每级 ×{B['boss_lv_step']:g}，上限 {B['tier_boss_lv'][0]:g}）")
    ax.semilogy(lv, [B["ilvl_mult"] ** (x - 1) for x in lv], color=PLAN, lw=2, label=f"装备等级（每级 ×{B['ilvl_mult']:g}，每档 50 级）")
    ax.semilogy(lv, [1 + B["item_enh_step"] * (x - 1) for x in lv], color=SOFT, lw=1.5, label=f"道具强化（每级 +{B['item_enh_step']:g}）")
    ax.set_xticks([1, 5, 10, 15, 20])
    ax.set_xlabel("等级")
    ax.set_ylabel("倍数（对数）")
    ax.legend(loc="upper left", frameon=False, fontsize=9)
    ax.set_title("各条等级线：升 20 级各长多少", loc="left", color=INK)
    fig.tight_layout()
    fig.savefig(OUT / "level-curves.png")
    plt.close(fig)


def chart_stage_fight():
    """每一星：典型冒险者的生命，和一件当时掉的传说道具打一下的数。"""
    st = rows("data/curves/stages.csv")
    adv = rows("data/curves/adventurers.csv")
    hp, hit = [], []
    base = sorted(a["n"] for o in DATA["items"] for a in (o.get("fx") or []) if isinstance(a.get("n"), (int, float)))
    base = base[len(base) // 2]
    for r in st:
        xs = sorted(float(a["生命"]) for a in adv if (a["档"], a["区"], a["星"]) == (r["档"], r["区"], r["星"]) and not a["身份"])
        hp.append(xs[len(xs) // 2])
        hit.append(base * B["item_rarity_mult"][4] * float(r["装备等级倍数"]))
    fig, ax = plt.subplots(figsize=(9, 4.6))
    ax.semilogy(hp, color=NEED, lw=2.2, label="冒险者生命（本星的中位数）")
    ax.semilogy(hit, color=HAVE, lw=2, label=f"一件本星掉的传说道具打一下（基础数 {base:g}）")
    ax.semilogy([h / x for h, x in zip(hp, hit)], color=SOFT, lw=1.5, ls="--", label="要打几下（不算天赋、符文、反应）")
    tier_ticks(ax, len(hp))
    ax.set_ylabel("对数")
    ax.legend(loc="upper left", frameon=False, fontsize=9)
    ax.set_title("每一星的冒险者，和当时的装备", loc="left", color=INK, pad=22)
    fig.tight_layout()
    fig.savefig(OUT / "stage-fight.png")
    plt.close(fig)
    return [hp[k] / hit[k] for k in (0, 49, 99, 149)]


if __name__ == "__main__":
    tn, cur, plan = chart_need()
    chart_budget()
    labels, target, got = chart_schedule()
    chart_talents()
    chart_rarity()
    chart_levels()
    print("要打几下（普通开头、普通末、困难末、噩梦末）：", [f"{x:,.0f}" for x in chart_stage_fight()])
    print("每档要的倍数：", [f"{x:,.0f}" for x in tn])
    print("现在每档来源合计：", [f"{x:,.1f}" for x in cur], " 建议每档：", f"{plan:,.0f}")
    for a, b, c in zip(labels, target, got):
        print(f"{a}\t目标 {b:g}\t机器人 {c}")
