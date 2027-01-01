"""对照同一设备像素比下的两个后端，保留 CSS 和设备像素原图。"""
import argparse
import csv
import json
from pathlib import Path

from PIL import Image, ImageChops

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('root', type=Path, help='renderer-matrix.js 的 DENSE=1 输出目录')
parser.add_argument('--strict', action='store_true')
parser.add_argument('--max-pixels', type=int, help='按 CSS 面积指定上限。设备像素上限为九倍')
args = parser.parse_args()
folder = args.root / 'probe/pair'
versions = ('pixi', 'godot')
tracks = [json.loads((folder / version / 'frames.json').read_text()) for version in versions]
if not tracks[0] or not any(x['label'] == '对照展开' for x in tracks[0]):
    parser.error('缺少双牌展开录制')
calls = json.loads((folder / 'godot/calls.json').read_text())
if not calls.get('tiled'):
    parser.error('未触发分块')
errors = []
with (folder / 'high-dpi.csv').open('w', encoding='utf-8-sig', newline='') as file:
    write = csv.writer(file).writerow
    write(['帧号', '动作', '差异字段', '明显差异像素', '总像素', '尺寸', '全部差异像素', '最大通道差值', '明显差异区域'])
    for i, (a, b) in enumerate(zip(*tracks, strict=True)):
        fields = sorted(k for k in a.keys() | b.keys() if k != 'gpu' and a.get(k) != b.get(k))
        if any((x.get('gpu') or {}).get('mode') != version for version, x in zip(versions, (a, b))):
            fields.append('fallback')
        for scale, suffix in ((1, ''), (3, '@3x')):
            name = f'{i:04}{suffix}.png'
            left, right = [Image.open(folder / v / name).convert('RGB') for v in versions]
            if left.size != right.size or left.size != (390 * scale, 844 * scale):
                raise ValueError(f'{name} 尺寸错误 {left.size} / {right.size}')
            r, g, blue = ImageChops.difference(left, right).split()
            delta = ImageChops.lighter(r, ImageChops.lighter(g, blue))
            hist = delta.histogram()
            raw, count = sum(hist[1:]), sum(hist[17:])
            mask = delta.point(lambda n: 255 if n > 16 else 0)
            write([i, a['label'], ','.join(fields), count, left.width * left.height,
                   left.size, raw, delta.getextrema()[1], str(mask.getbbox() or '')])
            if fields or (args.strict and raw) or (args.max_pixels is not None and count > args.max_pixels * scale**2):
                errors.append((name, fields, raw, count))
            if a['label'] == '对照展开':
                image = Image.new('RGB', (left.width * 2, left.height))
                image.paste(left)
                image.paste(right, (left.width, 0))
                image.save(folder / f'opened{suffix}.png')
(folder / 'density.json').write_text(json.dumps(dict(frames=len(tracks[0]), tiled=calls['tiled'],
                                                    failures=errors), indent=2, ensure_ascii=False))
print(len(tracks[0]), '组双牌检查，分块绘制', calls['tiled'])
if errors:
    raise SystemExit(str(errors))
