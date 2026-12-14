#!/usr/bin/env python3
"""按 2026-12-14 的讨论合起来的三层模拟：标签池子、守门、献祭、层主领域、冒险者性格。
只看趋势，数是随手定的。时间按拍（一拍 3 秒），全部确定，没有随机。
用法：python3 docs/design/tools/towersim.py            打印几张对比表
"""
import sys

CAP = 10          # 层数上限
DOOR = 8          # 开一道门要的工作量（没人站着时每个冒险者每拍 +1）
STALL = 40        # 一层最多打多少拍，到了算僵持，冒险者撤退
DOWN_CAP = 10     # “每有一个单位倒下增强”的次数上限

class U:
    def __init__(s, side, hp, atk, mor=0, kind='', trait=''):
        s.side, s.maxhp, s.hp, s.atk, s.maxmor, s.mor = side, hp, hp, atk, mor, mor
        s.kind, s.trait = kind, trait
        s.burn = s.poison = 0; s.oil = False; s.gold = 0; s.mult = 0.0
        s.down = 0; s.out = None; s.floor = 0
    def up(s): return s.down == 0 and s.out is None and s.hp > 0

def party(kind, hp=300, atk=10, mor=100):
    traits = {'普通': ['', '', '', ''], '好斗': ['好斗'] * 4, '胆小': ['胆小'] * 4, '贪财': ['贪财'] * 4,
              '知足': ['知足'] * 4, '带牧师': ['', '', '', '牧师'], '混合': ['好斗', '胆小', '贪财', '牧师']}[kind]
    return [U('adv', hp, atk, mor, trait=t) for t in traits]

def floor(lord, items, mhp=60, matk=6, lhp=300, latk=12):
    return dict(lord=U('def', lhp, latk, kind=lord), mobs=[U('def', mhp, matk) for _ in range(4)],
                items=items, souls=0, door=0)

def run(floors_spec, pkind, R=2, mhp=60, hard=1, leak=0):
    """leak：有守军站着时门每拍也开这么多（0 = 守军站着就完全开不了）。"""
    fl = [floor(l, it, mhp=mhp) for l, it in floors_spec]
    adv = party(pkind, hp=300 * hard, atk=10 * hard)
    st = dict(beats=0, downs=0, rises=0, react=0, sacr=0, lord_down=0)
    def hurt(u, x, dark=False):
        if not u.up(): return
        if dark and u.side == 'adv': u.mor -= x
        elif not dark: u.hp -= x
    def settle(F, fi):
        """倒下、逃跑的结算。返回这一拍新倒下的守方数量。"""
        n = 0
        for a in adv:
            if a.out is None and (a.hp <= 0 or a.mor <= 0):
                both = (a.hp <= 0 and a.mor < a.maxmor / 2) or (a.mor <= 0 and a.hp < a.maxhp / 2)
                a.out = '绝望' if both else ('倒下' if a.hp <= 0 else '逃跑'); a.floor = fi
                if a.out != '逃跑': n += 1
        for m in F['mobs'] + [F['lord']]:
            if m.down == 0 and m.hp <= 0:
                lich = F['lord'].kind == '巫妖' and F['lord'].up()
                m.down = (1 if lich else R) * (3 if m is F['lord'] else 1)
                n += 1
                if m is F['lord']: st['lord_down'] += 1
        return n
    for fi, F in enumerate(fl):
        lord = F['lord']; t = 0; downs_here = 0
        while True:
            live = [a for a in adv if a.out is None]
            if not live: break
            t += 1; st['beats'] += 1
            dom = lord.kind if lord.up() else None          # 层主倒下，领域失效
            # 复活
            for m in F['mobs'] + [lord]:
                if m.down > 0:
                    m.down -= 1
                    if m.down == 0: m.hp = m.maxhp; m.burn = m.poison = 0; m.oil = False; st['rises'] += 1
            defs = [m for m in F['mobs'] if m.up()] + ([lord] if lord.up() else [])
            units = live + defs
            # 道具：往池子里加标签，谁在谁沾
            for it in F['items']:
                if it == '火盆':
                    for u in units: u.burn = min(CAP, u.burn + 1)
                elif it == '油桶':
                    for u in units: u.oil = True
                elif it == '毒菇':
                    for u in units: u.poison = min(CAP, u.poison + 1)
                elif it == '地刺':
                    for u in units: hurt(u, 4)
                elif it == '骷髅灯':
                    for u in live: hurt(u, 5, dark=True)
                elif it == '祭坛' and t % 2 == 0:              # 献祭：把一个站着的部下剩余的生命换成伤害
                    tg = next((m for m in F['mobs'] if m.up()), None)
                    if tg:
                        x = tg.hp * 0.5; tg.hp = 0; st['sacr'] += 1
                        for a in live: hurt(a, x)
            # 层主技能，每 3 拍
            if lord.up() and t % 3 == 0:
                if lord.kind == '炎魔':
                    for a in live: a.burn = min(CAP, a.burn + 2)
                elif lord.kind == '鼠王':
                    for a in live: a.poison = min(CAP, a.poison + 2); a.oil = True
                elif lord.kind == '死神':
                    for a in live: hurt(a, 8, dark=True)
                elif lord.kind == '巫妖':
                    tg = next((m for m in F['mobs'] if m.down > 0), None)
                    if tg: tg.down = 0; tg.hp = tg.maxhp; tg.burn = tg.poison = 0; st['rises'] += 1
            # 反应：沾油遇到燃烧 = 引燃（消耗沾油，燃烧 +3，冒险者的赏金倍率 +0.3）
            for u in units:
                if u.oil and u.burn > 0:
                    u.oil = False; u.burn = min(CAP, u.burn + 3); st['react'] += 1
                    if u.side == 'adv': u.mult += 0.3
            # 标签的后果
            for u in units:
                if u.burn and not (u.side == 'def' and dom == '炎魔'): hurt(u, u.burn * 2)
                if u.poison: hurt(u, u.poison * 1.5)
            if dom == '死神' and F['souls']:
                for a in live: hurt(a, F['souls'] * 2, dark=True)
            # 牧师
            for a in live:
                if a.trait == '牧师' and a.up():
                    tg = min((x for x in live if x.up()), key=lambda x: x.hp / x.maxhp, default=None)
                    if tg: tg.hp = min(tg.maxhp, tg.hp + 12)
            # 守方攻击
            for m in defs:
                if m.up():
                    tg = next((a for a in live if a.up()), None)
                    if tg: hurt(tg, m.atk * (1 + 0.1 * m.burn if dom == '炎魔' else 1))
            # 冒险者：有守军站着先打守军，没人站着才开门
            for a in live:
                if not a.up(): continue
                standing = [m for m in F['mobs'] if m.up()]
                tg = lord if (a.trait == '好斗' and lord.up()) else (standing[0] if standing else (lord if lord.up() else None))
                if tg: hurt(tg, a.atk)
                else: F['door'] += 1
            if leak and any(a.up() for a in live): F['door'] += leak
            # 倒下
            n = settle(F, fi)
            if n:
                st['downs'] += n; downs_here += n
                if dom == '死神': F['souls'] += n
                if '收割钟' in F['items']:                   # 有单位倒下时：固定一小份，按次数增强，有上限
                    x = 6 * n * (1 + 0.15 * min(DOWN_CAP, downs_here))
                    for a in adv:
                        if a.out is None: hurt(a, x)
                    st['downs'] += settle(F, fi)
            if all(a.out for a in adv): break
            if F['door'] >= DOOR:
                # 门开了：带走这一层的财宝，往下走；性格决定继续还是回头
                for a in adv:
                    if a.out: continue
                    a.gold += 1
                    last = fi == len(fl) - 1
                    if last: a.out = '逃脱'; a.floor = fi
                    elif a.trait == '知足': a.out = '回头'; a.floor = fi
                    elif a.trait == '胆小' and a.mor < a.maxmor * 0.6: a.out = '逃跑'; a.floor = fi
                    elif a.trait != '贪财' and a.mor < a.maxmor * 0.3: a.out = '逃跑'; a.floor = fi
                if dom == '鼠王':                            # 离层的人把身上的标签传给全队
                    go = [a for a in adv if a.out is None]
                    if go:
                        b, p, o = max(a.burn for a in go), max(a.poison for a in go), any(a.oil for a in go)
                        for a in go: a.burn, a.poison, a.oil = b, p, o
                break
            if t >= STALL:
                for a in adv:
                    if a.out is None: a.out = '僵持'; a.floor = fi
                break
    bounty = 0.0; loss = 0.0; outs = {}
    for a in adv:
        outs[a.out] = outs.get(a.out, 0) + 1
        k = {'倒下': 1.8, '逃跑': 1.6, '绝望': 2.5}.get(a.out, 0)
        bounty += 10 * (1 + 0.2 * a.gold) * (1 + 0.5 * a.floor) * (1 + a.mult) * k
        if a.out in ('逃脱', '回头'): loss += 10 * a.gold
    st.update(bounty=round(bounty), loss=round(loss), outs=outs, depth=max(a.floor for a in adv) + 1,
              rate=round((bounty - loss) / st['beats'] * 100))
    return st

BUILDS = {
    '基准（地刺）':       [(None, ['地刺', '地刺'])] * 3,
    '火场耐久（炎魔）':   [('炎魔', ['火盆', '火盆'])] * 3,
    '火场配错（无炎魔）': [(None, ['火盆', '火盆'])] * 3,
    '献祭（巫妖）':       [('巫妖', ['祭坛', '收割钟'])] * 3,
    '献祭（无巫妖）':     [(None, ['祭坛', '收割钟'])] * 3,
    '接力（鼠王 炎魔 死神）': [('鼠王', ['油桶', '毒菇']), ('炎魔', ['火盆', '火盆']), ('死神', ['祭坛', '收割钟', '骷髅灯'])],
    '接力倒过来':         [('死神', ['祭坛', '收割钟', '骷髅灯']), ('炎魔', ['火盆', '火盆']), ('鼠王', ['油桶', '毒菇'])],
}
PARTIES = ['普通', '好斗', '胆小', '贪财', '知足', '带牧师', '混合']

def table(title, rows, head):
    print('\n## ' + title + '\n')
    print('| ' + ' | '.join(head) + ' |'); print('|' + '---|' * len(head))
    for r in rows: print('| ' + ' | '.join(str(x) for x in r) + ' |')

def total(spec, **kw):
    rs = [run(spec, p, **kw) for p in PARTIES]
    return sum(r['bounty'] - r['loss'] for r in rs), sum(r['beats'] for r in rs), rs

def per100(spec, **kw):
    net, beats, _ = total(spec, **kw); return round(net / beats * 100)

if __name__ == '__main__':
    for hard in (1, 3, 6):
        rows = []
        for name, spec in BUILDS.items():
            net, beats, rs = total(spec, hard=hard)
            outs = {}
            for r in rs:
                for k, v in r['outs'].items(): outs[k] = outs.get(k, 0) + v
            rows.append([name, net, beats, round(net / beats * 100), sum(r['react'] for r in rs), sum(r['sacr'] for r in rs),
                         sum(r['lord_down'] for r in rs), ' '.join(f'{k}{v}' for k, v in sorted(outs.items()))])
        table(f'冒险者强度 ×{hard}：七种配法，七种队伍各来一队（复活 2 拍，部下生命 60）', rows,
              ['配法', '净收入', '总拍数', '每百拍收入', '反应次数', '献祭次数', '层主倒下', '28 个冒险者的结局'])
    for hard in (1, 3, 6):
        rows = []
        for name, spec in BUILDS.items():
            net, beats, rs = total(spec, hard=hard, leak=1)
            outs = {}
            for r in rs:
                for k, v in r['outs'].items(): outs[k] = outs.get(k, 0) + v
            rows.append([name, net, beats, round(net / beats * 100), sum(r['react'] for r in rs), sum(r['sacr'] for r in rs),
                         sum(r['lord_down'] for r in rs), ' '.join(f'{k}{v}' for k, v in sorted(outs.items()))])
        table(f'门一直在开（守军站着每拍 +1）：冒险者强度 ×{hard}', rows,
              ['配法', '净收入', '总拍数', '每百拍收入', '反应次数', '献祭次数', '层主倒下', '28 个冒险者的结局'])
    rows = [[name] + [run(spec, p, hard=3, leak=1)['bounty'] - run(spec, p, hard=3, leak=1)['loss'] for p in PARTIES] for name, spec in BUILDS.items()]
    table('门一直在开，强度 ×3：每种队伍的净收入', rows, ['配法'] + PARTIES)
    rows = [[name] + [per100(spec, R=R, hard=3, leak=1) for R in (1, 2, 4, 8)] for name, spec in BUILDS.items()]
    table('门一直在开，强度 ×3：复活速度，每百拍收入', rows, ['配法', '1 拍', '2 拍', '4 拍', '8 拍'])
    rows = [[name] + [per100(spec, mhp=h, hard=3, leak=1) for h in (30, 60, 120, 240)] for name, spec in BUILDS.items()]
    table('门一直在开，强度 ×3：部下生命（天赋），每百拍收入', rows, ['配法', '30', '60', '120', '240'])
    H = 3
    rows = [[name] + [run(spec, p, hard=H)['bounty'] - run(spec, p, hard=H)['loss'] for p in PARTIES] for name, spec in BUILDS.items()]
    table(f'强度 ×{H}：每种队伍的净收入', rows, ['配法'] + PARTIES)
    rows = [[name] + [per100(spec, R=R, hard=H) for R in (1, 2, 4, 8)] for name, spec in BUILDS.items()]
    table(f'强度 ×{H}：复活速度，每百拍收入', rows, ['配法', '1 拍', '2 拍', '4 拍', '8 拍'])
    rows = [[name] + [per100(spec, mhp=h, hard=H) for h in (30, 60, 120, 240)] for name, spec in BUILDS.items()]
    table(f'强度 ×{H}：部下生命（天赋），每百拍收入', rows, ['配法', '30', '60', '120', '240'])
