"""按真实 rAF 间隔汇总 renderer-profile.js 的调用记录。"""
import csv
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
keys = ('upload', 'draw', 'write', 'uploads', 'draws', 'writes')
headers = ['上传 ms', '绘制提交 ms', '回写 ms', '上传次数', '绘制次数', '回写次数']
with (root / 'costs.csv').open('w', encoding='utf-8-sig', newline='') as totals, \
        (root / 'trace.csv').open('w', encoding='utf-8-sig', newline='') as details:
    out, trace = csv.writer(totals), csv.writer(details)
    out.writerow(['版本', '轮次', '范围', '帧数', *headers])
    trace.writerow(['版本', '轮次', '帧号', '浏览 / 输入 / 符文 / 运动', '帧间隔 ms',
                    *headers, '回写像素', '平牌绘制次数', '弯曲绘制次数', '粒子绘制次数'])
    for version, name in [('before', '调整前'), ('pixi', '调整后')]:
        files = sorted((root / version).glob('perf*.json'))
        if not files:
            raise ValueError(version)
        for path in files:
            index = int(path.stem[4:]) + 1
            frames = json.loads(path.read_text())['trace']
            if not frames or not all(sum(row[key] for row in frames) for key in keys):
                raise ValueError(path)
            for i, row in enumerate(frames):
                trace.writerow([name, index, i, row['state'], round(row['dt'], 2),
                                *(round(row[k], 3) for k in keys), row['area'],
                                *(row['kinds'].get(k, {}).get('draws', 0) for k in ('flat', 'bend', 'particles'))])
            for scope, selected in [('全部', frames), ('超过 50.5 ms', [r for r in frames if r['dt'] > 50.5])]:
                out.writerow([name, index, scope, len(selected),
                              *(round(sum(row[k] for row in selected), 2) for k in keys)])
