#!/usr/bin/env python3
"""第二版模拟：反复试规则用。规则都是开关（RULES），能抽样比较上千种配法。
只看趋势，数是随手定的。一拍 3 秒，全部确定（抽样配法用固定种子）。

一句话：把冒险者留在塔里打倒，别让他带着财宝走出去。
四个角色：守军拖时间，道具加标签，标签造成伤害，反应加钱。
"""
import sys, random, itertools

RULES = dict(
    leak=1,          # 守军站着时门每拍也开这么多；0 = 站着就开不了
    door=10,         # 开门要的工作量
    instant=0,       # 反应立刻给的钱（× 层深加成）；0 = 只有结局给钱
    pay=2,           # 反应的钱按哪个强度的行情算（不跟来的人变强而涨，免得打不过也越赚越多）
    once=True,       # 同一个人、同一层、同一种反应只算一次钱和倍率（重复触发照样有效果）
    mult=0.25,       # 每算一次，这个人的结局倍率加多少
    solo=True,       # True = 各走各的：每个冒险者各自开门、各自下层（照地城版）；False = 一队人共用一道门
    bottom_lord=True,  # True = 最底层没有门，层主倒下时在场的人才走得出去；False = 底层也是一道门
    by_lord=True,    # True = 部下不会自己复活，层主每次技能节拍改成拉一个部下起来（那一拍不放技能）
    trait_pay=True,  # 性格对应报酬系数：难对付的性格赏金高
    escape_keep=0,   # 打穿底层走出去的人，身后那堆赏金留下几成
    carry=1,         # 下一层时燃烧和恐惧带下去几成
    escape_loss=0,   # 冒险者带着财宝走出去，每份财宝扣多少
    depth=0.5,       # 每深一层赏金加成
    sac_k=4.0,       # 献祭：剩余生命 × 这个数，平分给在场冒险者
    sac_cd=3,        # 献祭几拍一次
    friendly=1.0,    # 友伤倍数（1 = 不减轻）
    revive=3,        # 部下复活几拍
    bell=8,          # 有单位倒下时的固定一小份
    burn_k=2.0, poison_k=2.5, fear_k=1.0, boom_k=8.0,   # 每层燃烧、中毒、恐惧每拍的量；毒爆每层的量
    flee_at=0.15,     # 门开时士气低于这个比例就逃跑（胆小的翻倍）
    cap=10,          # 层数上限；“每倒下一个增强”的次数上限
)
LORDS = ['无', '炎魔', '鼠王', '死神', '巫妖', '美杜莎', '魅魔']
ITEMS = ['火盆', '油桶', '毒菇', '骷髅灯', '祭坛', '收割钟', '宝箱']
PURE = ['普通', '好斗', '胆小', '贪财', '知足', '警觉', '带牧师', '混合']
_rng = random.Random(3); _T = ['', '好斗', '胆小', '贪财', '知足', '警觉', '牧师']
MIX = {f'队伍{i + 1}': [_rng.choice(_T) for _ in range(4)] for i in range(8)}   # 默认来的是混合队伍（设计者 12-14）
PARTIES = list(MIX)
TRAIT_PAY = {'': 1.0, '好斗': 1.5, '知足': 1.5, '牧师': 1.3, '胆小': 1.0, '警觉': 1.0, '贪财': 0.8}   # 按量出来的难易定：难对付的高

class U:
    __slots__ = 'side maxhp hp atk maxmor mor kind trait burn poison fear oil gold mult down out floor half door tin cur'.split()
    def __init__(s, side, hp, atk, mor=0, kind='', trait=''):
        s.side, s.maxhp, s.hp, s.atk, s.maxmor, s.mor, s.kind, s.trait = side, hp, hp, atk, mor, mor, kind, trait
        s.burn = s.poison = s.fear = 0; s.oil = False; s.gold = 0; s.mult = 0.0; s.down = 0; s.out = None; s.floor = 0; s.half = False; s.door = 0; s.tin = 0; s.cur = 0
    def up(s): return s.down == 0 and s.out is None and s.hp > 0

def make_party(kind, hard):
    tr = {'普通': [''] * 4, '好斗': ['好斗'] * 4, '胆小': ['胆小'] * 4, '贪财': ['贪财'] * 4, '知足': ['知足'] * 4,
          '警觉': ['警觉'] * 4, '带牧师': ['', '', '', '牧师'], '混合': ['好斗', '胆小', '贪财', '牧师'], **MIX}[kind]
    return [U('adv', 300 * hard, 10 * hard, 100 * hard, trait=t) for t in tr]

def run(spec, pkind, hard=3, mhp=60, matk=6, lhp=300, **over):
    R = dict(RULES); R.update(over); CAP = R['cap']
    if R['solo']: return run_solo(spec, pkind, hard, mhp, matk, lhp, R)
    fl = [dict(lord=U('def', lhp, 12, kind=l), mobs=[U('def', mhp, matk) for _ in range(4)], items=list(it), souls=0, door=0) for l, it in spec]
    adv = make_party(pkind, hard)
    st = dict(beats=0, react=0, gold=0.0, sacr=0, lord_down=0, kinds=set())
    seen = set()
    def score(a, fi, kind):
        st['react'] += 1
        if a.side != 'adv': return
        key = (id(a), fi, kind)
        if R['once'] and key in seen: return
        seen.add(key); st['kinds'].add(kind)
        a.mult += R['mult']; st['gold'] += R['instant'] * R['pay'] * (1 + R['depth'] * fi) * (1 + a.gold if kind == '丢包' else 1)
    def settle(F, fi):
        n = 0
        for a in adv:
            if a.out is None and (a.hp <= 0 or a.mor <= 0):
                both = (a.hp <= 0 and a.mor < a.maxmor / 2) or (a.mor <= 0 and a.hp < a.maxhp / 2)
                a.out = '绝望' if both else ('倒下' if a.hp <= 0 else '逃跑'); a.floor = fi
                if a.out != '逃跑': n += 1
        for m in F['mobs'] + [F['lord']]:
            if m.down == 0 and m.hp <= 0:
                lich = F['lord'].kind == '巫妖' and F['lord'].up() and m is not F['lord']
                if lich and not m.half:                     # 巫妖：部下倒下后立刻以一半生命站起来一次
                    m.hp = m.maxhp / 2; m.half = True; m.burn = m.poison = 0
                else:
                    m.down = R['revive'] * (3 if m is F['lord'] else 1); m.half = False
                n += 1
                if m is F['lord']: st['lord_down'] += 1
        return n
    for fi, F in enumerate(fl):
        lord = F['lord']; t = 0; downs_here = 0
        while True:
            live = [a for a in adv if a.out is None]
            if not live: break
            t += 1; st['beats'] += 1
            dom = lord.kind if lord.up() else None
            for m in F['mobs'] + [lord]:
                if m.down > 0:
                    m.down -= 1
                    if m.down == 0: m.hp = m.maxhp; m.burn = m.poison = 0; m.oil = False
            defs = [m for m in F['mobs'] if m.up()] + ([lord] if lord.up() else [])
            units = live + defs
            items = F['items'][1:] if any(a.trait == '警觉' for a in live) else F['items']   # 警觉：拆掉每层第一件道具
            for it in items:
                if it == '火盆':
                    for u in units: u.burn = min(CAP, u.burn + 1)
                elif it == '油桶':
                    for u in units: u.oil = True
                elif it == '毒菇':
                    for u in units: u.poison = min(CAP, u.poison + 1)
                elif it == '骷髅灯':
                    for u in live: u.fear = min(CAP, u.fear + 1)
                elif it == '宝箱' and t == 1:
                    for u in live: u.gold += 1
                elif it == '祭坛' and t % R['sac_cd'] == 0:
                    tg = next((m for m in F['mobs'] if m.up()), None)
                    if tg and live:
                        x = tg.hp * R['sac_k'] / len(live); tg.hp = 0; st['sacr'] += 1
                        for a in live: a.hp -= x
            if lord.up() and t % 3 == 0:                    # 层主技能
                for a in live:
                    if lord.kind == '炎魔': a.burn = min(CAP, a.burn + 2)
                    elif lord.kind == '鼠王': a.oil = True; a.poison = min(CAP, a.poison + 1)
                    elif lord.kind == '死神': a.fear = min(CAP, a.fear + 2)
                    elif lord.kind == '美杜莎': a.poison = min(CAP, a.poison + 2)
                    elif lord.kind == '魅魔': a.fear = min(CAP, a.fear + 2)
            # 反应（固定的表，对谁都一样；只有发生在冒险者身上才加钱）
            for u in units:
                if u.oil and u.burn > 0:                    # 引燃：沾油遇燃烧，消耗沾油，燃烧 +3
                    u.oil = False; u.burn = min(CAP, u.burn + 3); score(u, fi, '引燃')
                if u.poison >= 5 and u.burn >= 5:           # 毒爆：中毒和燃烧都到 5 层，消耗中毒，按层数造成伤害
                    u.hp -= u.poison * R['boom_k'] * (R['friendly'] if u.side == 'def' else 1); u.poison = 0; score(u, fi, '毒爆')
                if u.side == 'adv' and u.fear >= 5 and u.gold > 0:   # 丢包：恐惧 5 层且携宝，丢下财宝
                    score(u, fi, '丢包'); u.gold = 0; u.fear -= 3
            # 标签的后果
            for u in units:
                k = R['friendly'] if u.side == 'def' else 1
                if u.burn and not (u.side == 'def' and dom == '炎魔'): u.hp -= u.burn * R['burn_k'] * k
                if u.poison: u.hp -= u.poison * R['poison_k'] * k
                if u.fear and u.side == 'adv': u.mor -= u.fear * R['fear_k'] * (1.5 if u.trait == '胆小' else 1)
                if u.burn and dom != '炎魔': pass
            for u in units:                                  # 衰减：燃烧每拍 −1（火盆会补），中毒不衰减，恐惧每拍 −1
                if u.burn and '火盆' not in items: u.burn -= 1
                if u.fear and '骷髅灯' not in items and u.side == 'adv': u.fear -= 1
                if u.poison and dom != '美杜莎' and '毒菇' not in items and t % 2 == 0: u.poison -= 1
            if dom == '死神' and F['souls']:
                for a in live: a.fear = min(CAP, a.fear + min(3, F['souls']))
                F['souls'] = 0
            for a in live:
                if a.trait == '牧师' and a.up():
                    tg = min((x for x in live if x.up()), key=lambda x: x.hp / x.maxhp, default=None)
                    if tg and not tg.poison: tg.hp = min(tg.maxhp, tg.hp + 12 * hard)      # 中毒的人治不了
            for m in defs:
                if m.up():
                    tg = next((a for a in live if a.up()), None)
                    if tg: tg.hp -= m.atk * (1 + 0.15 * m.burn if dom == '炎魔' else 1)
            for a in live:
                if not a.up(): continue
                if dom == '魅魔' and a.fear >= 3:              # 魅魔：恐惧的人打自己人
                    tg = next((x for x in live if x is not a and x.up()), None)
                    if tg: tg.hp -= a.atk * 0.5
                    continue
                standing = [m for m in F['mobs'] if m.up()]
                tg = lord if (a.trait == '好斗' and lord.up()) else (standing[0] if standing else (lord if lord.up() else None))
                if a.trait == '贪财' or (a.trait == '胆小' and a.hp < a.maxhp / 2): tg = None   # 贪财的只管开门，胆小的受伤过半就只管开门
                if tg: tg.hp -= a.atk
                else: F['door'] += 1
            if any(a.up() for a in live): F['door'] += R['leak']
            n = settle(F, fi)
            if n:
                downs_here += n
                if dom == '死神': F['souls'] += n
                if '收割钟' in items:
                    x = R['bell'] * n * (1 + 0.2 * min(CAP, downs_here))
                    for a in adv:
                        if a.out is None: a.hp -= x
                    settle(F, fi)
            if all(a.out for a in adv): break
            last = fi == len(fl) - 1
            if ((not lord.up()) if (last and R['bottom_lord']) else F['door'] >= R['door']) or t >= 60:
                for a in adv:
                    if a.out: continue
                    a.gold += 1
                    if last: a.out = '逃脱'; a.floor = fi
                    elif a.trait == '知足' and a.gold >= 2: a.out = '逃脱'; a.floor = fi
                    elif a.trait != '贪财' and a.mor < a.maxmor * R['flee_at'] * (2 if a.trait == '胆小' else 1): a.out = '逃跑'; a.floor = fi
                go = [a for a in adv if a.out is None]
                if dom == '鼠王' and go:                     # 鼠王：离层的人把身上的标签传给全队，不衰减
                    b, p, f, o = max(a.burn for a in go), max(a.poison for a in go), max(a.fear for a in go), any(a.oil for a in go)
                    for a in go: a.burn, a.poison, a.fear, a.oil = b, p, f, o
                else:
                    for a in go: a.burn = int(a.burn * R['carry']); a.fear = int(a.fear * R['carry'])
                break
    outs = {}
    for a in adv:
        outs[a.out] = outs.get(a.out, 0) + 1
        k = {'倒下': 1.8, '逃跑': 1.6, '绝望': 2.5}.get(a.out, R['escape_keep']) * (TRAIT_PAY[a.trait] if R['trait_pay'] else 1)
        st['gold'] += 10 * hard * (1 + 0.2 * a.gold) * (1 + R['depth'] * a.floor) * (1 + a.mult) * k
        if a.out == '逃脱': st['gold'] -= R['escape_loss'] * hard * a.gold
    st['outs'] = outs
    return st

def run_solo(spec, pkind, hard, mhp, matk, lhp, R):
    """各走各的：同一套规则，只是门的进度记在每个人身上，各自下层。几层同时有人。"""
    CAP = R['cap']
    fl = [dict(lord=U('def', lhp, 12, kind=l), mobs=[U('def', mhp, matk) for _ in range(4)], items=list(it), souls=0, downs=0) for l, it in spec]
    adv = make_party(pkind, hard)
    st = dict(beats=0, react=0, gold=0.0, sacr=0, lord_down=0, kinds=set()); seen = set()
    def score(a, fi, kind):
        st['react'] += 1
        if a.side != 'adv': return
        key = (id(a), fi, kind)
        if R['once'] and key in seen: return
        seen.add(key); st['kinds'].add(kind)
        a.mult += R['mult']; st['gold'] += R['instant'] * R['pay'] * (1 + R['depth'] * fi) * (1 + a.gold if kind == '丢包' else 1)
    def settle(F, fi, here):
        n = 0
        for a in here:
            if a.out is None and (a.hp <= 0 or a.mor <= 0):
                both = (a.hp <= 0 and a.mor < a.maxmor / 2) or (a.mor <= 0 and a.hp < a.maxhp / 2)
                a.out = '绝望' if both else ('倒下' if a.hp <= 0 else '逃跑'); a.floor = fi
                if a.out != '逃跑': n += 1
        for m in F['mobs'] + [F['lord']]:
            if m.down == 0 and m.hp <= 0:
                lich = F['lord'].kind == '巫妖' and F['lord'].up() and m is not F['lord']
                if lich and not m.half: m.hp = m.maxhp / 2; m.half = True; m.burn = m.poison = 0
                else: m.down = R['revive'] * (3 if m is F['lord'] else 1); m.half = False
                n += 1
                if m is F['lord']: st['lord_down'] += 1
        return n
    for t in range(1, 401):
        if all(a.out for a in adv): break
        st['beats'] += 1
        for fi in range(len(fl) - 1, -1, -1):
            F = fl[fi]; lord = F['lord']; last = fi == len(fl) - 1
            for m in F['mobs'] + [lord]:
                if m.down > 0 and not (R['by_lord'] and m is not lord):
                    m.down -= 1
                    if m.down == 0: m.hp = m.maxhp; m.burn = m.poison = 0; m.oil = False
            here = [a for a in adv if a.out is None and a.cur == fi]
            if not here: continue
            live = here
            for a in live: a.tin += 1
            dom = lord.kind if lord.up() else None
            defs = [m for m in F['mobs'] if m.up()] + ([lord] if lord.up() else [])
            units = live + defs
            items = F['items'][1:] if any(a.trait == '警觉' for a in live) else F['items']
            for it in items:
                if it == '火盆':
                    for u in units: u.burn = min(CAP, u.burn + 1)
                elif it == '油桶':
                    for u in units: u.oil = True
                elif it == '毒菇':
                    for u in units: u.poison = min(CAP, u.poison + 1)
                elif it == '骷髅灯':
                    for u in live: u.fear = min(CAP, u.fear + 1)
                elif it == '宝箱':
                    for u in live:
                        if u.tin == 1: u.gold += 1
                elif it == '祭坛' and t % R['sac_cd'] == 0:
                    tg = next((m for m in F['mobs'] if m.up()), None)
                    if tg and live:
                        x = tg.hp * R['sac_k'] / len(live); tg.hp = 0; st['sacr'] += 1
                        for a in live: a.hp -= x
            fallen = next((m for m in F['mobs'] if m.down > 0), None) if R['by_lord'] else None
            if fallen and lord.up() and t % 3 == 0:
                fallen.down = 0; fallen.hp = fallen.maxhp; fallen.burn = fallen.poison = 0; fallen.oil = False
            elif lord.up() and t % 3 == 0:
                for a in live:
                    if lord.kind == '炎魔': a.burn = min(CAP, a.burn + 2)
                    elif lord.kind == '鼠王': a.oil = True; a.poison = min(CAP, a.poison + 1)
                    elif lord.kind == '死神': a.fear = min(CAP, a.fear + 2)
                    elif lord.kind == '美杜莎': a.poison = min(CAP, a.poison + 2)
                    elif lord.kind == '魅魔': a.fear = min(CAP, a.fear + 2)
            for u in units:
                if u.oil and u.burn > 0: u.oil = False; u.burn = min(CAP, u.burn + 3); score(u, fi, '引燃')
                if u.poison >= 5 and u.burn >= 5:
                    u.hp -= u.poison * R['boom_k'] * (R['friendly'] if u.side == 'def' else 1); u.poison = 0; score(u, fi, '毒爆')
                if u.side == 'adv' and u.fear >= 5 and u.gold > 0: score(u, fi, '丢包'); u.gold = 0; u.fear -= 3
            for u in units:
                k = R['friendly'] if u.side == 'def' else 1
                if u.burn and not (u.side == 'def' and dom == '炎魔'): u.hp -= u.burn * R['burn_k'] * k
                if u.poison: u.hp -= u.poison * R['poison_k'] * k
                if u.fear and u.side == 'adv': u.mor -= u.fear * R['fear_k'] * (1.5 if u.trait == '胆小' else 1)
            for u in units:
                if u.burn and '火盆' not in items: u.burn -= 1
                if u.fear and '骷髅灯' not in items and u.side == 'adv': u.fear -= 1
                if u.poison and dom != '美杜莎' and '毒菇' not in items and t % 2 == 0: u.poison -= 1
            if dom == '死神' and F['souls']:
                for a in live: a.fear = min(CAP, a.fear + min(3, F['souls']))
                F['souls'] = 0
            for a in live:
                if a.trait == '牧师' and a.up():
                    tg = min((x for x in live if x.up()), key=lambda x: x.hp / x.maxhp, default=None)
                    if tg and not tg.poison: tg.hp = min(tg.maxhp, tg.hp + 12 * hard)
            for m in defs:
                if m.up():
                    tg = next((a for a in live if a.up()), None)
                    if tg: tg.hp -= m.atk * (1 + 0.15 * m.burn if dom == '炎魔' else 1)
            for a in live:
                if not a.up(): continue
                a.door += R['leak']
                if dom == '魅魔' and a.fear >= 3:
                    tg = next((x for x in live if x is not a and x.up()), None)
                    if tg: tg.hp -= a.atk * 0.5
                    continue
                standing = [m for m in F['mobs'] if m.up()]
                tg = lord if (a.trait == '好斗' and lord.up()) else (standing[0] if standing else (lord if lord.up() else None))
                if a.trait == '贪财' or (a.trait == '胆小' and a.hp < a.maxhp / 2): tg = None   # 贪财的只管开门，胆小的受伤过半就只管开门
                if tg: tg.hp -= a.atk
                else: a.door += 1
            n = settle(F, fi, here)
            if n:
                F['downs'] += n
                if dom == '死神': F['souls'] += n
                if '收割钟' in items:
                    x = R['bell'] * n * (1 + 0.2 * min(CAP, F['downs']))
                    for a in here:
                        if a.out is None: a.hp -= x
                    settle(F, fi, here)
            for a in here:
                if a.out: continue
                opened = (not lord.up()) if (last and R['bottom_lord']) else a.door >= R['door']
                if not opened: continue
                a.gold += 1
                if last: a.out = '逃脱'; a.floor = fi
                elif a.trait == '知足' and a.gold >= 2: a.out = '逃脱'; a.floor = fi
                elif a.trait != '贪财' and a.mor < a.maxmor * R['flee_at'] * (2 if a.trait == '胆小' else 1): a.out = '逃跑'; a.floor = fi
                else:
                    if dom == '鼠王':                        # 鼠王：离层的人把身上的标签传给下一层已经在场的人
                        nx = [x for x in adv if x.out is None and x.cur == fi + 1] + [a]
                        b, p, f, o = max(x.burn for x in nx), max(x.poison for x in nx), max(x.fear for x in nx), any(x.oil for x in nx)
                        for x in nx: x.burn, x.poison, x.fear, x.oil = b, p, f, o
                    else: a.burn = int(a.burn * R['carry']); a.fear = int(a.fear * R['carry'])
                    a.cur += 1; a.door = 0; a.tin = 0
    for a in adv:
        if a.out is None: a.out = '逃脱'; a.floor = a.cur
    outs = {}
    for a in adv:
        outs[a.out] = outs.get(a.out, 0) + 1
        k = {'倒下': 1.8, '逃跑': 1.6, '绝望': 2.5}.get(a.out, R['escape_keep']) * (TRAIT_PAY[a.trait] if R['trait_pay'] else 1)
        st['gold'] += 10 * hard * (1 + 0.2 * a.gold) * (1 + R['depth'] * a.floor) * (1 + a.mult) * k
    st['outs'] = outs
    return st

def raw(spec, hard, parties=PARTIES, **kw):
    return sum(run(spec, p, hard=hard, **kw)['gold'] for p in parties) / len(parties)

HS = [1, 1.5, 2, 3, 4, 6, 8]
def best(spec, **kw):
    """玩家会挑收入最高的强度来打（升星）。返回（原始收入，那个强度）。"""
    return max((raw(spec, h, **kw), h) for h in HS)

def score_build(spec, hard=3, parties=PARTIES, **kw):
    """平均每队收入 ÷ 冒险者强度（同一强度下比配法用）。队伍按时间表来，打得久不会少来人，所以不按拍数算。
    一队 4 人全部绝望、不算层深和反应时是 100。"""
    return sum(run(spec, p, hard=hard, **kw)['gold'] for p in parties) / len(parties) / hard

NAMED = {
    '只靠守军':     [('无', [])] * 3,
    '火场（炎魔）': [('炎魔', ['火盆', '油桶'])] * 3,
    '火场（配错）': [('无', ['火盆', '油桶'])] * 3,
    '毒（美杜莎）': [('美杜莎', ['毒菇', '收割钟'])] * 3,
    '恐惧（死神）': [('死神', ['骷髅灯', '宝箱'])] * 3,
    '献祭（巫妖）': [('巫妖', ['祭坛', '收割钟'])] * 3,
    '接力 油→火→毒爆': [('鼠王', ['油桶', '毒菇']), ('炎魔', ['火盆', '毒菇']), ('死神', ['骷髅灯', '收割钟'])],
    '接力倒过来':   [('死神', ['骷髅灯', '收割钟']), ('炎魔', ['火盆', '毒菇']), ('鼠王', ['油桶', '毒菇'])],
}

def table(title, head, rows):
    print('\n## ' + title + '\n'); print('| ' + ' | '.join(head) + ' |'); print('|' + '---|' * len(head))
    for r in rows: print('| ' + ' | '.join(str(x) for x in r) + ' |')

def name_of(spec): return ' / '.join(f"{l}:{'+'.join(it)}" for l, it in spec)

def sample(n, seed=7, **kw):
    rng = random.Random(seed); pairs = list(itertools.combinations(ITEMS, 2)); res = []
    for _ in range(n):
        spec = [(rng.choice(LORDS), list(rng.choice(pairs))) for _ in range(3)]
        res.append((score_build(spec, **kw), spec))
    res.sort(key=lambda x: -x[0]); return res

def report(**kw):
    H = [1, 2, 3, 4, 6, 8]
    table('冒险者强度：每队收入', ['配法'] + [f'×{h}' for h in H], [[n] + [round(score_build(s, hard=h, **kw)) for h in H] for n, s in NAMED.items()])
    table('全队同一种性格（强度 ×2）：每队收入', ['配法'] + PURE, [[n] + [round(score_build(s, parties=[p], hard=2, **kw)) for p in PURE] for n, s in NAMED.items()])
    table('部下生命（强度 ×2）', ['配法', '30', '60', '120', '240'], [[n] + [round(score_build(s, mhp=h, hard=2, **kw)) for h in (30, 60, 120, 240)] for n, s in NAMED.items()])
    table('部下攻击（强度 ×2）', ['配法', '3', '6', '12', '24'], [[n] + [round(score_build(s, matk=h, hard=2, **kw)) for h in (3, 6, 12, 24)] for n, s in NAMED.items()])
    table('复活几拍（强度 ×2）', ['配法', '1', '2', '3', '5', '8'], [[n] + [round(score_build(s, revive=h, hard=2, **kw)) for h in (1, 2, 3, 5, 8)] for n, s in NAMED.items()])
    G = [('现在', {}), ('部下生命 ×2', dict(mhp=120)), ('部下生命 ×4', dict(mhp=240)), ('部下攻击 ×2', dict(matk=12)), ('层主生命 ×2', dict(lhp=600)), ('复活 2 拍', dict(revive=2))]
    table('永久成长：挑收入最高的强度来打，每队收入（括号里是那个强度）', ['配法'] + [g for g, _ in G],
          [[n] + [f"{round(v)}（×{h}）" for v, h in (best(s, **{**kw, **a}) for _, a in G)] for n, s in NAMED.items()])
    kw.setdefault('hard', 2)
    res = sample(1500, **kw)
    table('抽 1500 种配法（强度 ×2），前 12 名', ['名次', '每队收入', '配法'], [[i + 1, round(v), name_of(s)] for i, (v, s) in enumerate(res[:12])])
    vals = [v for v, _ in res]
    same = [v for v, s in res if len({(l, tuple(it)) for l, it in s}) == 1]
    print(f"\n抽样：最高 {vals[0]:.0f}，第 10 名 {vals[9]:.0f}，第 100 名 {vals[99]:.0f}，中位 {vals[len(vals)//2]:.0f}，最低 {vals[-1]:.0f}")
    lords = {}
    for v, s in res[:150]:
        for l, _ in s: lords[l] = lords.get(l, 0) + 1
    print('前 150 名里各层主出现次数：', ' '.join(f'{k}{v}' for k, v in sorted(lords.items(), key=lambda x: -x[1])))
    its = {}
    for v, s in res[:150]:
        for _, it in s:
            for i in it: its[i] = its.get(i, 0) + 1
    print('前 150 名里各道具出现次数：', ' '.join(f'{k}{v}' for k, v in sorted(its.items(), key=lambda x: -x[1])))

def quick(hard=2, n=600, **kw):
    print(' '.join(f"{k}={v}" for k, v in kw.items()) or '默认')
    print('  具名：', '  '.join(f"{n_} {round(score_build(s_, hard=hard, **kw))}" for n_, s_ in NAMED.items()))
    res = sample(n, hard=hard, **kw); vals = [v for v, _ in res]
    lords = {}; its = {}; top = res[:n // 10]
    for v, s_ in top:
        for l, it in s_:
            lords[l] = lords.get(l, 0) + 1
            for i in it: its[i] = its.get(i, 0) + 1
    same = sum(1 for v, s_ in top if len({l for l, _ in s_}) == 1)
    print(f"  抽样：最高 {vals[0]:.0f} 第10 {vals[9]:.0f} 中位 {vals[n//2]:.0f}；前一成 层主 " + ' '.join(f'{k}{v}' for k, v in sorted(lords.items(), key=lambda x: -x[1])) + '；道具 ' + ' '.join(f'{k}{v}' for k, v in sorted(its.items(), key=lambda x: -x[1])) + f'；三层同一层主 {same}')

def metrics(hard=2, n=500, **kw):
    res = sample(n, hard=hard, **kw); top = res[:n // 10]
    mono = max(score_build(s_, hard=hard, **kw) for k, s_ in NAMED.items() if '接力' not in k)
    its = {}; lords = {}
    for v, s_ in top:
        for l, it in s_:
            lords[l] = lords.get(l, 0) + 1
            for i in it: its[i] = its.get(i, 0) + 1
    worse = 0; pairs = 0
    for k, s_ in NAMED.items():
        b = best(s_, **kw)[0]
        for alt in (dict(mhp=120), dict(matk=12), dict(lhp=600)):
            a = best(s_, **{**kw, **alt})[0]; pairs += 1
            if a < b * 0.95: worse += 1
    best20 = [s_ for v, s_ in res[:20]]
    curve = [round(sum(score_build(s_, hard=h, **kw) for s_ in best20) / 20) for h in (1, 2, 3, 4, 6)]
    bs = res[0][1]; per = [score_build(bs, hard=hard, parties=[p_], **kw) for p_ in PARTIES]
    react = sum(run(bs, p_, hard=hard, **kw)['react'] for p_ in PARTIES)
    return dict(接力优势=round(res[0][0] / mono, 2) if mono else 0, 最常见道具占比=round(max(its.values()) / sum(its.values()), 2),
                最少见层主占比=round(min(lords.get(l, 0) for l in LORDS) / sum(lords.values()), 2),
                成长变弱=f'{worse}/{pairs}', 强度曲线=curve, 性格最低比最高=round(min(per) / max(per), 2) if max(per) else 0, 最好配法的反应次数=react)

def ablate():
    V = [('定稿', {}), ('一队人共用一道门', dict(solo=False)), ('部下定时复活 3 拍', dict(by_lord=False)), ('性格不带报酬系数', dict(trait_pay=False)), ('祭坛不造成伤害', dict(sac_k=0)), ('祭坛伤害翻倍', dict(sac_k=8)), ('底层也是一道门', dict(bottom_lord=False)), ('守军站着门就开不了', dict(leak=0)), ('反应不限次数给钱', dict(once=False)), ('反应当场给钱', dict(instant=3)), ('换层标签带一半', dict(carry=0.5)), ('换层标签不带', dict(carry=0)), ('走出去的人留下三成', dict(escape_keep=0.5)),
         ('没有友伤', dict(friendly=0)), ('带走财宝要扣钱', dict(escape_loss=10)), ('定时复活 1 拍', dict(by_lord=False, revive=1)), ('定时复活 6 拍', dict(by_lord=False, revive=6))]
    rows = []
    for name, kw in V:
        m = metrics(**kw); rows.append([name] + [m[k] if not isinstance(m[k], list) else ' / '.join(map(str, m[k])) for k in m])
    table('换一条规则会怎样（强度 ×2，抽 500 种配法）', ['规则'] + list(m.keys()), rows)

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'ablate': ablate()
    else: report()
