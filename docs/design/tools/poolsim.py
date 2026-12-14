#!/usr/bin/env python3
"""池子模型的小模拟：一层、一队冒险者、会烧到自己人。只看趋势，数是随手定的。
时间按拍（一拍 3 秒）。全部确定，没有随机。"""
import sys, csv

def run(R, S, build, fix=None, A_HP=100, A_ATK=8, M_HP=40, M_ATK=6, BURN=2, N_A=4, N_M=4, TRIG=6, SCALE=0.15, DOOR=6, BYHP=False):
    """R 复活要几拍；S 停留几拍；build: tank(免疫火、无触发) / sac(免疫火；每 2 拍主动献祭一个站着的部下，奖励按它的生命上限算) / cycle(不免疫、倒下和登场有触发) / wrong(不免疫、无触发)
    fix: None / 'door'(有守军站着先打守军；没人站着才开门，每拍每个活着的冒险者推进 1，推满 DOOR 就离层) / 'weaker'(同一队里每复活一次生命减半) / 'leave'(场上没人站着就立刻离层) / 'morale'(每打倒一个，冒险者回士气)"""
    adv = [dict(hp=A_HP, burn=0) for _ in range(N_A)]
    mob = [dict(hp=M_HP, burn=0, down=0, revs=0) for _ in range(N_M)]
    immune = build in ('tank', 'sac')
    trig = build in ('cycle', 'sac')
    if build == 'sac': BYHP = True
    dmg = 0.0; downs = 0; rises = 0; up = 0; beats = 0; morale = 0; door = 0
    if BYHP: TRIG = TRIG * M_HP / 40                    # 倒下和登场的奖励按单位的生命上限算
    def hit_all(x):
        nonlocal dmg
        mult = 1 + (SCALE * downs if trig else 0)      # 条件位：每有一个单位倒下增强
        for a in adv:
            if a['hp'] > 0:
                d = min(a['hp'], x * mult); a['hp'] -= d; dmg += d
    for t in range(S):
        beats += 1
        # 复活
        for m in mob:
            if m['down'] > 0:
                m['down'] -= 1
                if m['down'] == 0:
                    m['revs'] += 1
                    m['hp'] = M_HP / (2 ** m['revs']) if fix == 'weaker' else M_HP
                    m['burn'] = 0; rises += 1
                    if trig: hit_all(TRIG)               # 登场时
        alive = [m for m in mob if m['down'] == 0]
        if fix == 'leave' and not alive and t > 0:
            beats -= 1; break
        up += len(alive)
        # 道具：火盆往池子里加燃烧，谁在谁沾
        for a in adv:
            if a['hp'] > 0: a['burn'] = min(10, a['burn'] + 1)
        for m in alive: m['burn'] = min(10, m['burn'] + 1)
        # 燃烧烧谁谁掉血
        for a in adv:
            if a['hp'] > 0:
                d = min(a['hp'], a['burn'] * BURN); a['hp'] -= d; dmg += d
        if not immune:
            for m in alive: m['hp'] -= m['burn'] * BURN
        # 部下攻击
        for m in alive:
            if m['hp'] > 0:
                tg = next((a for a in adv if a['hp'] > 0), None)
                if tg: d = min(tg['hp'], M_ATK); tg['hp'] -= d; dmg += d
        # 冒险者攻击最前的部下
        for a in adv:
            if a['hp'] > 0:
                tg = next((m for m in alive if m['hp'] > 0), None)
                if tg: tg['hp'] -= A_ATK
                elif fix == 'door': door += 1
        # 献祭：不看生命，按节拍
        if build == 'sac' and t % 2 == 1:
            tg = next((m for m in alive if m['hp'] > 0), None)
            if tg: tg['hp'] = 0
        # 倒下
        for m in alive:
            if m['hp'] <= 0:
                m['down'] = max(1, R); downs += 1
                if fix == 'morale': morale += 1
                if trig: hit_all(TRIG)                   # 有单位倒下时
        if all(a['hp'] <= 0 for a in adv): break
        if fix == 'door' and door >= DOOR: break
    return dict(dmg=round(dmg), kills=sum(1 for a in adv if a['hp'] <= 0), downs=downs, rises=rises,
                uptime=round(up / (beats * N_M), 2) if beats else 0, beats=beats, morale=morale)

if __name__ == '__main__':
    out = csv.writer(sys.stdout)
    out.writerow(['修正', '停留拍数', '配法', '复活拍数', '对冒险者总伤害', '打倒人数', '部下倒下次数', '登场次数', '部下在场比例', '实际停留', '冒险者回士气次数'])
    for fix in [None, 'weaker', 'leave', 'morale']:
        for S in [4, 8]:
            for b in ['tank', 'cycle', 'wrong']:
                for R in [1, 2, 4, 8]:
                    r = run(R, S, b, fix)
                    out.writerow([fix or '无', S, b, R, r['dmg'], r['kills'], r['downs'], r['rises'], r['uptime'], r['beats'], r['morale']])
