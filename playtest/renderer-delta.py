"""对照两次 Godot 录制。读取 PNG 和逐帧状态，不使用视频或渲染器调用数作为结果。"""
import argparse
from record_frame import frame_rgb
import csv
import json
from pathlib import Path
from PIL import Image, ImageChops

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('before', type=Path)
parser.add_argument('after', type=Path)
parser.add_argument('--runes', action='store_true', help='对照符文目录')
parser.add_argument('--strict', action='store_true', help='任一像素变化都失败，默认只拒绝状态差异')
args = parser.parse_args()
if args.before.samefile(args.after):
    parser.error('需要两个独立录制目录')


def difference(a, b):
    left, right = frame_rgb(a), frame_rgb(b)
    if left.size != right.size:
        raise ValueError(f'{a} 和 {b} 尺寸不同')
    x, y, z = ImageChops.difference(left, right).split()
    d = ImageChops.lighter(ImageChops.lighter(x, y), z)
    hist = d.histogram()
    bounds = d.point(lambda i: 255 if i > 16 else 0).getbbox()
    return sum(hist[1:]), sum(hist[17:]), d.getextrema()[1], str(bounds or ''), str(d.getbbox() or '')


def folders(root):
    if args.runes:
        return {'runes': root / 'godot'}
    return {file.parents[1].name: file.parent for file in sorted(root.glob('*/godot/frames.json'))}


before = folders(args.before)
after = folders(args.after)
if not before or before.keys() != after.keys():
    parser.error('场景集合不一致或录制为空')
failed = False
with (args.after / 'delta.csv').open('w', encoding='utf-8-sig', newline='') as file:
    write = csv.writer(file).writerow
    write(['场景', '序号', '动作', '全部变化像素', '超过16像素数', '峰值', '超过16的区域', '所有差异区域', '状态记录差异'])
    for scene, old in before.items():
        new = after[scene]
        tracks = [json.loads((u / 'frames.json').read_text()) for u in (old, new)]
        if not tracks[0]:
            raise ValueError(f'{scene} 没有录制帧')
        exact = 0
        state_errors = 0
        for i, (a, b) in enumerate(zip(*tracks, strict=True)):
            name = f'{i:04d}.png'
            delta = difference(old / name, new / name)
            errors = [k for k in a.keys() | b.keys() if k != 'gpu' and a.get(k) != b.get(k)]
            if any((frame.get('gpu') or {}).get('mode') != 'godot' for frame in (a, b)):
                errors.append('fallback')
            state_errors += bool(errors)
            exact += delta[0] == 0
            write([scene, i, a['label'], *delta, ','.join(sorted(errors))])
        print(scene, '像素相同', exact, '/', len(tracks[0]), '状态差异', state_errors)
        if state_errors or (args.strict and exact != len(tracks[0])):
            failed = True
if failed:
    raise SystemExit(1)
