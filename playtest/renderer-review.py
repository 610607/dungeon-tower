"""从 renderer-matrix.js 的原始帧生成验收记录。需要 Pillow、ffmpeg 和 Noto CJK。"""
import base64
from record_frame import frame_rgb
import hashlib
import csv
import io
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
parser.add_argument('--godot', action='store_true', help='对照 Godot 和改动前的 PixiJS')
parser.add_argument('--runes', action='store_true', help='单独核对 pixi-review.js --godot --record 的符文路径')
parser.add_argument('--max-pixels', type=int, help='单帧明显差异像素上限，超过时输出报告并返回失败')
parser.add_argument('--strict', action='store_true', help='任意 RGB 通道不一致即失败，报告保留明显差异与全部差异两种计数')
parser.add_argument('--scene', action='append', help='仅核对指定场景，可重复')
args = parser.parse_args()
backend = 'godot' if args.godot or args.runes else 'pixi'
if args.runes:
    args.godot = True
    args.pixi_baseline = args.root / 'before'
if args.godot and not args.pixi_baseline:
    parser.error('Godot 对照需要 --pixi-baseline')
root, baseline = args.root, args.pixi_baseline
if baseline and baseline.resolve() == root.resolve():
    parser.error('基线与当前录制目录必须不同')
labels = ('迁移前   PixiJS', '正式版   PixiJS') if baseline else ('原版   Canvas', '当前   PixiJS')
if args.godot:
    labels = ('迁移前   PixiJS', '迁移后   Godot')
scenes = dict(hand='手牌', pile='牌堆', field='战场', store='仓库', court='城务', pair='双牌对比')
if args.layout:
    scenes.update(bounty='悬赏', loot='开箱')
if args.runes:
    scenes = dict(runes='符文')
if args.scene:
    scenes = {key: scenes[key] for key in args.scene}
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 17, index=2)
rows, summary, failures, masks = [], {}, [], []
raw_masks = []
movie = root / 'compare.mp4'
encoder = subprocess.Popen([
    'ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
    '-s', '804x928', '-r', '125/2', '-i', '-', '-c:v', 'libx264', '-threads', '2',
    '-crf', '16', '-preset', 'veryfast', '-g', '32', '-pix_fmt', 'yuv420p', str(movie)
], stdin=subprocess.PIPE)


def frame_diff(left, right):
    r, g, b = ImageChops.difference(left, right).split()
    delta = ImageChops.lighter(ImageChops.lighter(r, g), b)
    hist = delta.histogram()
    count = sum(hist[17:])
    # 标记来自无损原始帧。视频编码的色差不影响掩码和判定。
    mask = delta.point(lambda t: 255 if t > 16 else 0)
    def encoded(pixels, color):
        overlay = Image.new('P', delta.size)
        overlay.putpalette([0, 0, 0, *color])
        overlay.paste(1, mask=pixels)
        buf = io.BytesIO()
        overlay.save(buf, format='PNG', transparency=0, bits=1)
        return base64.b64encode(buf.getvalue()).decode()
    masks.append(encoded(mask, (255, 94, 16)) if count else None)
    raw_masks.append(encoded(delta.point([0] + [255] * 255), (87, 254, 232)) if sum(hist[1:]) else None)
    return (count, 100 * count / (delta.width * delta.height), sum(hist[1:]),
            delta.getextrema()[1], mask.getbbox() if count else None)


def check(a, b):
    errors = [k for k in a.keys() | b.keys() if k != 'gpu' and a.get(k) != b.get(k)]
    if b['gpu']['mode'] != backend or (baseline and a['gpu']['mode'] != 'pixi'):
        errors.append('fallback')
    return sorted(errors)


def process(scene, name):
    previous = baseline / scene / 'pixi' if baseline else root / scene / 'canvas'
    paths = [previous, root / scene / backend]
    if args.runes:
        paths = [baseline, root / backend]
    if paths[0].samefile(paths[1]):
        raise ValueError(f'{name} 不能与自身对照')
    tracks = [json.loads((d / 'frames.json').read_text()) for d in paths]
    if not tracks[0]:
        raise ValueError(f'{name} 没有原始帧')
    scores, raw_counts, peaks = [], [], []
    peak_shot = None
    peak_score = (-1, -1)
    for i, (a, b) in enumerate(zip(*tracks, strict=True)):
        errors = check(a, b)
        left, right = [frame_rgb(d / f'{i:04}.png') for d in paths]
        if left.size != right.size:
            raise ValueError(f'{name} #{i} 尺寸不一致 {left.size} / {right.size}')
        count, score, raw, peak, bounds = frame_diff(left, right)
        if args.strict and raw:
            errors.append(f'RGB 差异 {raw} 像素')
        if args.max_pixels is not None and count > args.max_pixels:
            errors.append(f'明显差异 {count} 像素')
        if errors:
            failures.append((name, i, errors))
        raw_counts.append(raw)
        peaks.append(peak)
        scores.append(score)
        state = ' · '.join(str(b[k]) for k in ('browse', 'motion', 'dock', 'pile', 'trade', 'city', 'loot') if b.get(k))
        rows.append([name, i, b['label'], b['now'], round(score, 5), ','.join(errors), state, raw, peak, str(bounds or ''), count,
                     hashlib.sha256(masks[-1].encode()).hexdigest() if count else ''])
        frame = Image.new('RGB', (804, 928), '#141324')
        draw = ImageDraw.Draw(frame)
        for x, label, shot in [(8, labels[0], left), (406, labels[1], right)]:
            frame.paste(shot, (x, 40))
            draw.text((x+5, 6), label, '#ffdc94', font=font)
        draw.text((12, 892), f"{name}    /    {b['label']}     ·     #{i:03}     ·     +{i*16} ms", '#f9f1de', font=font)
        status = '差异   ' + ','.join(errors) if errors else '状态与边界一致'
        draw.text((430, 892), f'{status}      变化 {raw} px   明显 {count} px', '#ff8e84' if errors else '#9ee5db', font=font)
        if (count, raw) > peak_score:
            peak_score, peak_shot = (count, raw), frame
        encoder.stdin.write(frame.tobytes())
    peak_shot.save(root / f'{scene}-peak.png')
    summary[scene] = dict(frames=len(scores), mean=mean(scores), peak=max(scores), peakFrame=max(range(len(scores)), key=lambda i: (scores[i], raw_counts[i])),
                          peakPixels=max(row[10] for row in rows[-len(scores):]), exactFrames=raw_counts.count(0), above16=sum(v>0 for v in scores), maxDelta=max(peaks))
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
    writer.writerow(['场景', '帧号', '动作', '时钟 ms', '差异像素 %', '不一致字段', '浏览 / 运动 / 手牌 / 牌堆 / 交易 / 城务 / 开箱', '有差异的像素总数', '最大通道差值', '明显差异范围', '明显差异像素数', '明显差异掩码摘要'])
    writer.writerows(rows)
(root / 'summary.json').write_text(json.dumps(dict(summary=summary, failures=failures), indent=2, ensure_ascii=False))
html = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>牌桌逐帧复核</title><style>
body{background:#100f1c;color:#eee8dc;font:15px system-ui;margin:1em auto;max-width:860px;text-align:center}
figure{position:relative;width:min(100%,65vh);margin:12px auto}
video{display:block;width:100%}#mask{position:absolute;pointer-events:none;image-rendering:pixelated;filter:drop-shadow(0 0 2px #ff7700);
left:calc(100% * 406 / 804);top:calc(100% * 40 / 928);width:calc(100% * 390 / 804);height:calc(100% * 844 / 928)}
button[aria-pressed=true]{color:#110c1c;background:#ffb66a}input{width:90%;accent-color:#e9ba72}
button,select{background:#27263b;color:#ffdc94;border:1px solid #625571;padding:7px;margin:3px;border-radius:5px}
p{margin:6px;color:#abe5d7}small{color:#c3bfd8}</style>
<select id=chap aria-label=动作></select><button id=prev>上一帧</button><button id=play>播放</button><button id=next>下一帧</button>
<select id=speed aria-label=倍速><option>1</option><option>0.5</option><option>0.25</option></select> ×
<select id=scope aria-label=差异范围><option value="10">明显差异</option><option value="7">全部 RGB 变化</option></select><button id=diff>下一处明显差异</button><button id=peak>本场最大差异</button><button id=mark aria-pressed=false>标出差异</button><br>
<figure><video id=v muted playsinline preload=auto src="data:video/mp4;base64,MOVIE"></video><img hidden id=mask alt="原图差异像素"></figure>
<input id=bar aria-label=时间 type=range value=0><p id=state></p><p id=extra></p>
<small>左右键逐帧 · 每帧 16 ms · 原图任一通道差值大于 16 计为明显差异 · 全部 RGB 变化包含 1 至 16 · 视频仅用于观看</small>
<script>
const data=ROWS,by=id=>document.getElementById(id),v=by('v'),bar=by('bar'),chap=by('chap');
const levels={10:MASKS,7:ALL_PIXELS},scope=by('scope'),mask=by('mask'),mark=by('mark');
function highlight(j){
  const masks=levels[scope.value];
  mask.hidden=!masks[j]||mark.getAttribute('aria-pressed')!=='true';
  if(!mask.hidden)mask.src="data:image/png;base64,"+masks[j];
}
mark.onclick=()=>{mark.setAttribute('aria-pressed',mark.getAttribute('aria-pressed')!=='true');highlight(+bar.value)};
let section=0;bar.max=data.length-1;
data.forEach(([s,i,l],j)=>{if(!i||data[j-1][2]!==l){section=j;chap.add(new Option(s+' / '+l+'  #'+i,j))}data[j].push(section)});
function show(j){highlight(j);const [s,i,l,t,d,e,m,raw,peak,bounds,count]=data[j];bar.value=j;chap.value=data[j].at(-1);
by('state').textContent=s+' / '+l+'  #'+i+'   ·   '+d+'% 明显差异   ·   '+(e||'状态与边界一致');
by('extra').textContent=[m,"明显差异 "+count+" 像素","像素变化 "+raw,"最大通道差 "+peak,bounds].filter(Boolean).join(" · ")}
function seek(i){v.pause();i=Math.max(0,Math.min(data.length-1,i));v.currentTime=(i+.4)*.016;show(i)}
let diffs;
scope.onchange=()=>{
  diffs=data.flatMap((r,i)=>r[scope.value]?[i]:[]);
  by('diff').disabled=!diffs.length;
  by('diff').textContent=scope.value==='7'?'下一处 RGB 变化':'下一处明显差异';
  highlight(+bar.value);
};
scope.onchange();
by('diff').onclick=()=>seek(diffs.find(i=>i>+bar.value)??diffs[0]);
by('peak').onclick=()=>{
  const scene=data[+bar.value][0];
  const metric=scope.value;
  let best=+bar.value;
  data.forEach((r,i)=>{if(r[0]===scene&&(r[metric]>data[best][metric]||(r[metric]===data[best][metric]&&r[7]>data[best][7])))best=i});
  seek(best);
};
bar.oninput=()=>seek(+bar.value);chap.onchange=()=>seek(+chap.value);
by('prev').onclick=()=>seek(+bar.value-1);by('next').onclick=()=>seek(+bar.value+1);
document.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();seek(+bar.value+(e.key==='ArrowLeft'?-1:1))}};
by('speed').onchange=e=>v.playbackRate=+e.target.value;
by('play').onclick=()=>v.paused?v.play():v.pause();
function update(){if(!v.paused){show(Math.min(data.length-1,Math.floor(v.currentTime/.016)));requestAnimationFrame(update)}}
v.onplay=()=>{by('play').textContent='暂停';update()};v.onpause=()=>by('play').textContent='播放';show(0)
</script>"""
(root / 'report.html').write_text(html.replace('ALL_PIXELS', json.dumps(raw_masks)).replace('MASKS', json.dumps(masks)).replace('ROWS', json.dumps(rows)).replace('MOVIE', base64.b64encode(movie.read_bytes()).decode()))
if failures:
    sys.exit(str(failures[:8]))
