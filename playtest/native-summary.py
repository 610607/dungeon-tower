"""Recompute comparison metrics from the original per-frame and per-run samples."""
import argparse
import csv
import json
import statistics
import math
from collections import defaultdict
from pathlib import Path

SCENES = dict(hand='手牌',pile='牌堆',field='战场',store='仓库',court='城务',pair='双牌',
              bounty='悬赏',loot='开箱',runes='符文拆装',exchange='符文互换')
VERSIONS = dict(pixi='原版 PixiJS',embedded='Godot 单牌',previous='对照整桌',native='本次整桌')
AREAS = [('顶栏',40),('战场',160),('仓库标题',39),('中段',504),('底部',101)]


def visuals(path):
    result = json.loads((path/'summary.json').read_text())
    if result.keys()!=SCENES.keys():
        raise ValueError('验收矩阵场景不全')
    bands = [0]*len(AREAS)
    frames = large = equal = identical = 0
    print('|场景|帧数|可比字段相同|整屏 RGB 相同|最大通道差超过 16 的像素占比|')
    print('|---|---:|---:|---:|---:|')
    for scene,title in SCENES.items():
        row=result[scene]
        with (path/(scene+'.csv')).open(encoding='utf-8-sig',newline='') as f:
            data=list(csv.reader(f))[1:]
        if not data or len(data)!=row['frames']:
            raise ValueError(f'{scene} 帧数不符')
        for index,frame in enumerate(data):
            counts=list(map(int,frame[9:]))
            if len(counts)!=len(bands) or int(frame[0])!=index or sum(counts)!=int(frame[4]):
                raise ValueError(f'{scene} 第 {index} 帧分区或顺序不符')
            for j,n in enumerate(counts):
                bands[j]+=n
        if sum(int(r[4]) for r in data)!=row['large'] or sum(not r[2] for r in data)!=row['fields_equal']:
            raise ValueError(f'{scene} 汇总与逐帧证据不符')
        if sum(int(r[3]) for r in data)!=row['pixels'] or sum(int(r[3])==0 for r in data)!=row['identical']:
            raise ValueError(f'{scene} 整屏相同帧数或变化像素数与逐帧证据不符')
        frames+=row['frames']
        large+=row['large']
        equal+=row['fields_equal']
        identical+=row['identical']
        print(f"|{title}|{row['frames']}|{row['fields_equal']}|{row['identical']}|{100*row['large']/row['frames']/390/844:.2f}%|")
    print(f'|合计|{frames}|{equal}|{identical}|{100*large/frames/390/844:.2f}%|\n')
    print('按固定区域统计，'+'，'.join(f'{name} {100*n/height/390/frames:.2f}%' for n,(name,height) in zip(bands,AREAS))+'。')
    if all('meters_equal' in row for row in result.values()):
        n,changed,missing,unavailable=[sum(row['meters_'+k] for row in result.values()) for k in ('equal','changed','missing','unavailable')]
        print(f'\n战场逐帧逐站位读条有 {n} 项相同，{changed} 项不同，整桌缺值 {missing} 项，原版缺值 {unavailable} 项。缺值不计入相同。')


def visual_change(folder,previous):
    """Compare each build with the same reference, keeping worse frames visible."""
    print('\n### 与上版相比，偏离原版的像素变化\n')
    print('两次都对照同一份原版录像，按最大通道差超过 16 的像素占比统计。减少、相同、增加三列按帧计数，帧号从 0 开始。\n')
    print('|场景|上版|本版|减少|相同|增加|增加最多的帧与像素数|')
    print('|---|---:|---:|---:|---:|---:|---|')
    totals=[]
    for scene,title in SCENES.items():
        inputs=[]
        for root in (previous,folder):
            with (root/(scene+'.csv')).open(encoding='utf-8-sig',newline='') as f:
                inputs.append(list(csv.reader(f))[1:])
        pairs=[]
        for i,(a,b) in enumerate(zip(*inputs,strict=True)):
            if a[:2]!=b[:2] or int(a[0])!=i:
                raise ValueError(f'{scene} 第 {i} 帧动作或帧号不同')
            pairs.append((int(a[4]),int(b[4])))
        if not pairs:
            raise ValueError(f'{scene} 没有逐帧数据')
        totals.extend(pairs)
        growth,i=max((y-x,i) for i,(x,y) in enumerate(pairs))
        peak=f"{i} · {inputs[1][i][1]}（+{growth}）" if growth>0 else '—'
        change_row(title,pairs,peak)
    change_row('合计',totals,'—')


def change_row(title,pairs,peak):
    old,new=[statistics.mean(group)*100/(390*844) for group in zip(*pairs)]
    better=sum(y<x for x,y in pairs)
    worse=sum(y>x for x,y in pairs)
    print(f'|{title}|{old:.2f}%|{new:.2f}%|{better}|{len(pairs)-better-worse}|{worse}|{peak}|')


def trajectories(folder):
    samples=defaultdict(list)
    extents=[]
    for scene in ('field','runes','exchange'):
        report=folder/(scene+'-motion.csv')
        if not report.exists():
            continue
        with report.open(encoding='utf-8-sig',newline='') as file:
            seen=set()
            for frame,label,key,x,y,u,v,d,role,*shape in list(csv.reader(file))[1:]:
                if shape:
                    w,h,ow,oh,error=map(float,shape)
                    if not math.isfinite(error) or not math.isclose(error,max(abs(ow-w),abs(oh-h)),abs_tol=1e-6):
                        raise ValueError(f'{scene} 第 {frame} 帧 {key} 形变数据错误')
                    extents.append(error)
                distance=math.hypot(float(x)-float(u),float(y)-float(v))
                if (frame,key) in seen or not math.isfinite(distance) or not math.isclose(distance,float(d),abs_tol=.00003):
                    raise ValueError(f'{scene} 第 {frame} 帧 {key} 轨迹数据错误')
                seen.add((frame,key))
                samples[(scene,key if scene=='field' else role)].append((float(d),int(frame)))
    if samples:
        print('\n### 原版与整桌的中心距离\n')
        print('|场景|动作或实体|可比帧|平均距离（像素）|最大距离（像素）|峰值帧（从零起）|')
        print('|---|---|---:|---:|---:|---:|')
        names={'lift':'提起','remove':'离槽归还','aim':'移向孔位','insert':'入槽'}
        for (scene,role),records in samples.items():
            peak,position=max(records)
            mean=statistics.mean(d for d,_ in records)
            print(f'|{SCENES[scene]}|{names.get(role,role)}|{len(records)}|{mean:.3f}|{peak:.3f}|{position}|')
        if extents:
            print(f'\n主动符文旋转后的飞行框核对 {len(extents)} 帧，最大宽高差 {max(extents):.4f} 像素。')


def performance(file):
    samples=json.loads(file.read_text())
    for phase,title in [('idle','实战静置'),('drag','连续拖动')]:
        print(f'\n### {title}\n')
        print('|版本|FPS|P95 毫秒|P99 毫秒|超过 50 毫秒|主线程忙碌|每帧 WebGL 绘制次数|单牌回写次数|')
        print('|---|---:|---:|---:|---:|---:|---:|---:|')
        for key,name in VERSIONS.items():
            group=[s for s in samples if s['version']==key]
            if sorted(s['round'] for s in group)!=[0,1]:
                raise ValueError(f'{key} 正反两轮记录不完整')
            def values(s):
                x=s[phase]
                calls=x['calls']
                if key=='native' and any(calls.get(k,0) for k in ('drawImage','getImageData','putImageData','fillText','readPixels','stage')):
                    raise ValueError('检测到浏览器画布操作或 GPU 读回')
                dt=sorted(x['times'])
                if len(dt)!=x['frames'] or not dt:
                    raise ValueError(f'{key} 样本数异常')
                return (1000*len(dt)/sum(dt),dt[(95*len(dt)-1)//100],dt[(99*len(dt)-1)//100],
                        100*sum(t>50 for t in dt)/len(dt),x['busy'],
                        sum(v for k,v in calls.items() if k.startswith(('drawElements','drawArrays')))/len(dt),calls.get('stage',0))
            means=map(statistics.mean,zip(*map(values,group)))
            print('|'+name+'|'+'|'.join(f'{v:.1f}'+('%' if i in [3,4] else '') for i,v in enumerate(means))+'|')


def field_frames(runs):
    """Only attribute draws if one Godot update maps to this browser interval."""
    print('\n### 单次更新的战场重绘\n')
    print('仅统计分项复测中恰有一次 Godot 更新、请求重绘战场且没有重排布局或刷新仓库的帧。绘制次数包含整桌，帧间隔包含浏览器等待。\n')
    print('|操作|规则步|版本|帧数|平均绘制次数|平均间隔（毫秒）|超过 50 毫秒的帧数|')
    print('|---|---|---|---:|---:|---:|---:|')
    groups=defaultdict(list)
    for run in runs:
        for phase in ('idle','drag'):
            data=run[phase]
            if len(data['trace'])!=len(data['times']):
                raise ValueError('更新与帧间隔数量不同')
            for t,ms in zip(data['trace'],data['times']):
                if t['copyCalls']:
                    raise ValueError('分项复测发生画布回写或读回')
                samples=t.get('samples',[])
                if len(samples)!=1:
                    continue
                update=samples[0]
                if update['field'] and not update['layout'] and not update['stock']:
                    groups[phase,update['tick'],run['version']].append((ms,t['drawCalls']))
    for phase,op in [('idle','静置'),('drag','拖动')]:
        for stepped,label in [(False,'无'),(True,'有')]:
            for key in ['previous','native']:
                group=groups[phase,stepped,key]
                if not group:
                    print(f'|{op}|{label}|{VERSIONS[key]}|0|—|—|—|')
                    continue
                ms,draws=zip(*group)
                print(f'|{op}|{label}|{VERSIONS[key]}|{len(ms)}|{statistics.mean(draws):.1f}|'
                      f'{statistics.mean(ms):.2f}|{sum(d>50 for d in ms)}|')


def drag_frames(runs):
    """Assign each interval once, including the intervals around cancellation."""
    print('\n### 连续拖动与归位的刷新范围\n')
    print('分项复测的每个浏览器帧间隔只计一次，按表中顺序归类。仓库更新可能同时包含战场绘制。帧间隔包含调度等待，不能当作单次调用耗时。\n')
    print('|刷新范围|版本|帧数|超过 50 毫秒|平均间隔（毫秒）|P95（毫秒）|平均绘制次数|')
    print('|---|---|---:|---:|---:|---:|---:|')
    groups=defaultdict(list)
    for run in runs:
        data=run['drag']
        for trace,ms in zip(data['trace'],data['times'],strict=True):
            updates=trace['samples']
            tag=next((k for k in ('stock','layout','field') if any(u[k] for u in updates)),
                     'other' if trace['drawCalls'] else 'idle')
            groups[tag,run['version']].append((ms,trace['drawCalls']))
    for tag,name in [('stock','仓库刷新'),('layout','重排'),('field','战场刷新'),('other','其他绘制'),('idle','无绘制')]:
        for key in ('previous','native'):
            values=groups[tag,key]
            if not values:
                print(f'|{name}|{VERSIONS[key]}|0|0|—|—|—|')
                continue
            times,draws=zip(*values)
            p95=sorted(times)[(95*len(times)-1)//100]
            print(f'|{name}|{VERSIONS[key]}|{len(times)}|{sum(t>50 for t in times)}|'
                  f'{statistics.mean(times):.2f}|{p95:.2f}|{statistics.mean(draws):.1f}|')


    print('\n### 拖动期间的布局耗时\n')
    print('仅统计执行整桌布局的 Godot 更新。每次计时包含布局前的动效状态推进，不含后续卡牌动画、绘制和帧等待。旧版未记录复用时显示横线。\n')
    print('|版本|整桌布局次数|其中复用仓库|均值（毫秒）|P95（毫秒）|')
    print('|---|---:|---:|---:|---:|')
    for key in ('previous','native'):
        updates=[u for run in runs if run['version']==key for trace in run['drag']['trace']
                 for u in trace['samples'] if u['layout']]
        if not updates:
            continue
        reuse=sum(u['reuse'] for u in updates) if all('reuse' in u for u in updates) else '—'
        times=sorted(u['layoutUs']/1000 for u in updates)
        p95=times[(95*len(times)-1)//100]
        print(f'|{VERSIONS[key]}|{len(times)}|{reuse}|{statistics.mean(times):.3f}|{p95:.3f}|')


def paired(folder):
    # Keep browser-frame results separate from instrumented runs.
    print('\n### 前后两次整桌构建的独立复测\n')
    print('左侧三项来自不带分项计时的复测。右侧三项来自额外两轮开启计时的实战。每组正反序各一次。\n')
    print('|操作|版本|FPS|P95 毫秒|超过 50 毫秒|读取字节均值|读取毫秒均值|规则步毫秒均值|')
    print('|---|---|---:|---:|---:|---:|---:|---:|')
    normal,split=[json.loads((folder/name).read_text()) for name in ['repeat.json','split.json']]
    for phase in ['idle','drag']:
        for key in ['previous','native']:
            stats=[]
            for runs in [normal,split]:
                group=[r for r in runs if r['version']==key]
                if sorted(r['round'] for r in group)!=[0,1]:
                    raise ValueError('复测缺少正序或反序')
                stats.append([r[phase] for r in group])
            base,detail=stats
            fps=statistics.mean(1000*len(x['times'])/sum(x['times']) for x in base)
            slow=statistics.mean(100*sum(t>50 for t in x['times'])/len(x['times']) for x in base)
            p95=statistics.mean(sorted(x['times'])[(95*len(x['times'])-1)//100] for x in base)
            ticks=[t for x in detail for t in x['trace'] if t['tickCalls']]
            if not ticks or any(t['stateCalls']!=t['tickCalls'] or not t['decodedBytes'] for t in ticks):
                raise ValueError('战斗读数缺失')
            count=sum(t['tickCalls'] for t in ticks)
            size,read,total=(sum(t[k] for t in ticks)/count for k in ['decodedBytes','state','tick'])
            op='静置' if phase=='idle' else '拖动'
            print(f'|{op}|{VERSIONS[key]}|{fps:.1f}|{p95:.1f}|{slow:.1f}%|{size:.0f}|{read:.3f}|{total:.3f}|')

    field_frames(split)
    drag_frames(split)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('comparison',type=Path)
    parser.add_argument('--previous-comparison',type=Path,help='同一原版录像下，上一次整桌构建的比较目录')
    args=parser.parse_args()
    visuals(args.comparison)
    if args.previous_comparison:
        visual_change(args.comparison,args.previous_comparison)
    trajectories(args.comparison)
    performance(args.comparison/'performance.json')
    if (args.comparison/'repeat.json').exists() or (args.comparison/'split.json').exists():
        paired(args.comparison)
