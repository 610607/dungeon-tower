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


with (root / 'perf.csv').open('w', encoding='utf-8-sig', newline='') as out:
    writer = csv.writer(out)
    writer.writerow(['版本', '轮次', '帧数', '平均 FPS', 'P50 ms', 'P95 ms', '超过 50.5 ms 的帧占比 %',
                     '主线程 ms/s', '时长 s', '长任务数', 'WebGL 提交卡面数', 'P99 ms', '最长间隔 ms',
                     '超过 100.5 ms 帧数', '导航到仓库可见 ms'])
    for version, label in versions.items():
        rounds = [read_row(root / version / f'perf{i}.json') for i in range(3)]
        for index, row in enumerate(rounds, 1):
            writer.writerow([label, index, *(round(x, 2) for x in row)])
        median = [round(statistics.median(col), 2) for col in zip(*rounds)]
        writer.writerow([label, '中位数', *median])
        print(label, *median)
