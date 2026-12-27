"""从 renderer-matrix.js 的原始帧生成验收记录。需要 Pillow、ffmpeg 和 Noto CJK。"""
import base64
import csv
import json
import subprocess
import sys
import argparse
from pathlib import Path
from statistics import mean
from PIL import Image, ImageChops, ImageDraw, ImageFont

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('root', nargs='?', type=Path, default=Path('../review/six'))
parser.add_argument('--pixi-baseline', type=Path, help='复用改动前 PixiJS 原始帧')
parser.add_argument('--layout', action='store_true', help='附加悬赏接取和开箱归库')
args = parser.parse_args()
root, baseline = args.root, args.pixi_baseline
if baseline and baseline.resolve() == root.resolve():
    parser.error('基线与当前录制目录必须不同')
labels = ('迁移前   PixiJS', '正式版   PixiJS') if baseline else ('原版   Canvas', '当前   PixiJS')
scenes = dict(hand='手牌', pile='牌堆', field='战场', store='仓库', court='城务', pair='双牌对比')
if args.layout:
    scenes.update(bounty='悬赏', loot='开箱')
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 17, index=2)
rows, summary, failures = [], {}, []
movie = root / 'compare.mp4'
encoder = subprocess.Popen([
    'ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
    '-s', '804x928', '-r', '125/2', '-i', '-', '-c:v', 'libx264', '-threads', '2',
    '-crf', '16', '-preset', 'veryfast', '-g', '32', '-pix_fmt', 'yuv420p', str(movie)
], stdin=subprocess.PIPE)


def frame_diff(left, right):
    r, g, b = ImageChops.difference(left, right).split()
    delta = ImageChops.lighter(ImageChops.lighter(r, g), b)
    count = sum(delta.histogram()[17:])
    return 100 * count / (delta.width * delta.height)


def check(a, b):
    errors = [k for k in a.keys() | b.keys() if k != 'gpu' and a.get(k) != b.get(k)]
    if b['gpu']['mode'] != 'pixi' or (baseline and a['gpu']['mode'] != 'pixi'):
        errors.append('fallback')
    return sorted(errors)


def process(scene, name):
    previous = baseline / scene / 'pixi' if baseline else root / scene / 'canvas'
    paths = [previous, root / scene / 'pixi']
    if paths[0].samefile(paths[1]):
        raise ValueError(f'{name} 不能与自身对照')
    tracks = [json.loads((d / 'frames.json').read_text()) for d in paths]
    scores = []
    for i, (a, b) in enumerate(zip(*tracks, strict=True)):
        errors = check(a, b)
        if errors:
            failures.append((name, i, errors))
        left, right = [Image.open(d / f'{i:04}.png').convert('RGB') for d in paths]
        score = frame_diff(left, right)
        scores.append(score)
        state = ' · '.join(str(b[k]) for k in ('browse', 'motion', 'dock', 'pile', 'trade', 'city', 'loot') if b.get(k))
        rows.append([name, i, b['label'], b['now'], round(score, 5), ','.join(errors), state])
        frame = Image.new('RGB', (804, 928), '#141324')
        draw = ImageDraw.Draw(frame)
        for x, label, shot in [(8, labels[0], left), (406, labels[1], right)]:
            frame.paste(shot, (x, 40))
            draw.text((x+5, 6), label, '#ffdc94', font=font)
        draw.text((12, 892), f"{name}    /    {b['label']}     ·     #{i:03}     ·     +{i*16} ms", '#f9f1de', font=font)
        status = '差异   ' + ','.join(errors) if errors else '状态与边界一致'
        draw.text((430, 892), f'{status}      像素差异  {score:.3f}%', '#ff8e84' if errors else '#9ee5db', font=font)
        encoder.stdin.write(frame.tobytes())
    summary[scene] = dict(frames=len(scores), mean=mean(scores), peak=max(scores), peakFrame=scores.index(max(scores)))
    print(scene, summary[scene], flush=True)


try:
    for scene, name in scenes.items():
        process(scene, name)
finally:
    encoder.stdin.close()
    if encoder.wait():
        raise RuntimeError('ffmpeg')
with (root / 'frames.csv').open('w', encoding='utf-8-sig', newline='') as file:
    writer = csv.writer(file)
    writer.writerow(['场景', '帧号', '动作', '时钟 ms', '差异像素 %', '不一致字段', '浏览 / 运动 / 手牌 / 牌堆 / 交易 / 城务 / 开箱'])
    writer.writerows(rows)
(root / 'summary.json').write_text(json.dumps(dict(summary=summary, failures=failures), indent=2, ensure_ascii=False))
html = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>牌桌逐帧复核</title><style>
body{background:#100f1c;color:#eee8dc;font:15px system-ui;margin:1em auto;max-width:860px;text-align:center}
video{display:block;width:min(100%,65vh);margin:12px auto}input{width:90%;accent-color:#e9ba72}
button,select{background:#27263b;color:#ffdc94;border:1px solid #625571;padding:7px;margin:3px;border-radius:5px}
p{margin:6px;color:#abe5d7}small{color:#c3bfd8}</style>
<select id=chap aria-label=动作></select><button id=prev>上一帧</button><button id=play>播放</button><button id=next>下一帧</button>
<select id=speed aria-label=倍速><option>1</option><option>0.5</option><option>0.25</option></select> ×
<video id=v muted playsinline preload=auto src="data:video/mp4;base64,MOVIE"></video>
<input id=bar aria-label=时间 type=range value=0><p id=state></p><p id=extra></p>
<small>左右键逐帧 · 每帧 16 ms · 原图任一 RGB 通道差值大于 16 计入差异 · 视频仅用于观看</small>
<script>
const data=ROWS,by=id=>document.getElementById(id),v=by('v'),bar=by('bar'),chap=by('chap');
let section=0;bar.max=data.length-1;
data.forEach(([s,i,l],j)=>{if(!i||data[j-1][2]!==l){section=j;chap.add(new Option(s+' / '+l+'  #'+i,j))}data[j].push(section)});
function show(j){const [s,i,l,t,d,e,m,k]=data[j];bar.value=j;chap.value=k;
by('state').textContent=s+' / '+l+'  #'+i+'   ·   '+d+'%   ·   '+(e||'状态与边界一致');
by('extra').textContent=m}
function seek(i){v.pause();i=Math.max(0,Math.min(data.length-1,i));v.currentTime=(i+.4)*.016;show(i)}
bar.oninput=()=>seek(+bar.value);chap.onchange=()=>seek(+chap.value);
by('prev').onclick=()=>seek(+bar.value-1);by('next').onclick=()=>seek(+bar.value+1);
document.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();seek(+bar.value+(e.key==='ArrowLeft'?-1:1))}};
by('speed').onchange=e=>v.playbackRate=+e.target.value;
by('play').onclick=()=>v.paused?v.play():v.pause();
function update(){if(!v.paused){show(Math.min(data.length-1,Math.floor(v.currentTime/.016)));requestAnimationFrame(update)}}
v.onplay=()=>{by('play').textContent='暂停';update()};v.onpause=()=>by('play').textContent='播放';show(0)
</script>"""
(root / 'report.html').write_text(html.replace('ROWS', json.dumps(rows)).replace('MOVIE', base64.b64encode(movie.read_bytes()).decode()))
if failures:
    sys.exit(str(failures[:8]))
