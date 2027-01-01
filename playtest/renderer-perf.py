"""汇总 pixi-review.js 的真实时钟三方比较，去掉刚注册采样时的首个残帧。"""
import csv
import json
import statistics
import sys
from pathlib import Path

root = Path(sys.argv[1])
versions = {'canvas': '原版', 'before': '优化前 PixiJS', 'pixi': '当前 PixiJS'}


def read_row(path):
    d = json.loads(path.read_text())
    frames = d['intervals'][1:]
    pct = statistics.quantiles(frames, n=100, method='inclusive')
    return [len(frames), 1000 / statistics.mean(frames), statistics.median(frames),
            pct[94], 100 * statistics.mean(t > 50.5 for t in frames),
            d['mainMsPerSecond'], d['wall'], len(d['longTasks']), (d.get('gpu') or {}).get('faces', 0),
            pct[98], max(frames), sum(t > 100.5 for t in frames), d.get('readyMs', 0)]


native = '--godot' in sys.argv
if native:
    versions = {'before': '迁移前 PixiJS', 'godot': '原生卡牌 Godot'}
    count = len(list((root / 'before').glob('perf*.json')))
    if not count or count != len(list((root / 'godot').glob('perf*.json'))):
        raise ValueError('缺少成对的测量结果')
else:
    count = 3

with (root / 'perf.csv').open('w', encoding='utf-8-sig', newline='') as out:
    writer = csv.writer(out)
    writer.writerow(['版本', '轮次', '帧数', '平均 FPS', 'P50 ms', 'P95 ms', '超过 50.5 ms 的帧占比 %',
                     '主线程 ms/s', '时长 s', '长任务数', 'WebGL 提交卡面数', 'P99 ms', '最长间隔 ms',
                     '超过 100.5 ms 帧数', '导航到仓库可见 ms'])
    for version, label in versions.items():
        rounds = [read_row(root / version / f'perf{i}.json') for i in range(count)]
        for index, row in enumerate(rounds, 1):
            writer.writerow([label, index, *(round(x, 2) for x in row)])
        median = [round(statistics.median(col), 2) for col in zip(*rounds)]
        writer.writerow([label, '中位数', *median])
        print(label, *median)

# 调用包围计时包含同步等待，不能解释为 GPU 的异步运行时长。
if native and (root / 'godot' / 'perf0.json').is_file():
    traces = []
    for version, label in versions.items():
        for index in range(count):
            data = json.loads((root / version / f'perf{index}.json').read_text())
            frames = data.get('trace')
            if not frames:
                continue
            seconds = sum(frame['dt'] for frame in frames) / 1000
            for key in ('upload', 'draw', 'write', 'read'):
                if all(key not in frame for frame in frames):
                    continue
                samples = [frame.get(key, 0) for frame in frames]
                p95 = statistics.quantiles(samples, n=100, method='inclusive')[94]
                traces.append([label, index + 1, key, len(samples), round(sum(samples)/seconds, 2),
                               round(p95, 3), round(max(samples), 3)])
    if traces:
        with (root / 'stages.csv').open('w', encoding='utf-8-sig', newline='') as out:
            writer = csv.writer(out)
            writer.writerow(['版本', '轮次', '同步阶段', '帧数', 'ms/s', 'P95 ms', '最大 ms'])
            writer.writerows(traces)

    # 只汇总带探针的帧。区分多次绘制与真正等待回写，阶段可重叠，不能相加推算帧长。
    if traces:
        with (root / 'slow.csv').open('w', encoding='utf-8-sig', newline='') as out:
            writer = csv.writer(out)
            writer.writerow(['版本', '轮次', '采样序号', '浏览 / 输入 / 符文 / 运动', '帧间隔 ms',
                             '上传 ms', '绘制 ms', '回写 ms', '读像素 ms', '绘制次数', '回写次数',
                             '回写面积 px', '调用次数及同步时间 ms'])
            for version, label in versions.items():
                for index in range(count):
                    data = json.loads((root / version / f'perf{index}.json').read_text())
                    for n, frame in enumerate(data.get('trace') or []):
                        if frame['dt'] <= 50.5:
                            continue
                        calls = sorted(frame.get('calls', {}).items(), key=lambda x: -x[1]['ms'])
                        detail = ' / '.join(f"{key} ×{info['n']} {info['ms']:.2f}" for key, info in calls)
                        writer.writerow([label, index+1, n, frame.get('state', ''),
                                         *(round(frame.get(k, 0), 3) for k in ('dt', 'upload', 'draw', 'write', 'read')),
                                         frame['draws'], frame['writes'], frame['area'], detail])

# 长动画帧与 rAF 采样不一一对应，单独列示，禁止将嵌套的脚本、渲染和布局相加。
if native:
    stalls = []
    for version, label in versions.items():
        for index in range(count):
            data = json.loads((root / version / f'perf{index}.json').read_text())
            for entry in data.get('longFrames', []):
                start = entry['start']
                overlapping = [(n, frame) for n, frame in enumerate(data['trace'])
                               if frame['at'] < start + entry['duration'] and frame['at'] + frame['dt'] > start]
                scripts = sorted(entry['scripts'], key=lambda x: -x['ms'])
                detail = ' / '.join(f"{s['scope']} {s['name']}@{s['at']} {s['ms']:.1f}" for s in scripts[:5])
                stalls.append([label, index+1, round(start, 2), entry['duration'], entry['blocking'],
                               round(entry['render'], 2), round(entry['style'], 2),
                               round(sum(s['layout'] for s in scripts), 2),
                               ' '.join(str(i) for i, _ in overlapping), detail])
    if stalls:
        with (root / 'long-frames.csv').open('w', encoding='utf-8-sig', newline='') as file:
            writer = csv.writer(file)
            writer.writerow(['版本', '轮次', '起始 ms', '持续 ms', '阻塞 ms', '渲染起至帧末 ms',
                             '布局起至帧末 ms', '脚本强制布局 ms', '重叠采样序号', '最慢脚本与偏移、耗时 ms'])
            writer.writerows(stalls)
