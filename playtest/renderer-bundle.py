"""由 godot-acceptance.py 的完整输出制作离线验收包。存档和原版只记录摘要。"""
import argparse
from collections import Counter
import csv
import hashlib
import html
import json
from pathlib import Path
import zipfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('root', type=Path)
parser.add_argument('--previous', type=Path, help='同一原版与存档的上轮验收目录')
args = parser.parse_args()
root = args.root
labels = dict(hand='手牌', pile='牌堆', field='战场', store='仓库', court='城务', pair='双牌对比',
              bounty='悬赏', loot='开箱', runes='符文入槽与出槽', exchange='符文互换与撤销')
files = {'牌桌.html': 'godot.html', '输入摘要.json': 'inputs.json', '实战.csv': 'perf/perf.csv',
         '同步计时.csv': 'trace/stages.csv', '慢帧.csv': 'trace/slow.csv',
         '双牌三倍图.png': 'dense/probe/pair/opened@3x.png', '双牌原尺寸.png': 'dense/probe/pair/opened.png',
         '高密度检查.csv': 'dense/probe/pair/high-dpi.csv', '高密度检查.json': 'dense/probe/pair/density.json'}
inputs = json.loads((root / 'inputs.json').read_text())
if hashlib.sha256((root / 'godot.html').read_bytes()).hexdigest() != inputs['godot.html']:
    parser.error('构建与录制输入不匹配')
for src, label in [('trace/long-frames.csv', '浏览器长帧.csv'), ('isolated/long-frames.csv', '另测长帧.csv'),
                   ('isolated/slow.csv', '另测采样.csv')]:
    if (root / src).exists():
        files[label] = src
for variant, title in [('before', 'PixiJS'), ('godot', 'Godot')]:
    sample = root / 'cpu' / variant / 'slow0.json'
    if sample.is_file():
        files[f'CPU采样/{title}.json'] = sample
results = {}
patterns = Counter()
locations = {}
shots = []
links = ['<a href="牌桌.html">正式版</a>']
if (root / "replay.csv").is_file():
    files["原版复录.csv"] = "replay.csv"
    links.append('<a href="原版复录.csv">两轮原版与正式版对照</a>')
if (root / "layers.csv").is_file():
    files["互换分区.csv"] = "layers.csv"
    links.append('<a href="互换分区.csv">互换分区检查</a>')
if (root / 'plates.json').exists():
    plates = json.loads((root / 'plates.json').read_text())
    if (plates['build'] != inputs['godot.html'] or not plates['samples'] or plates['different']
            or any(row['before'] != row['after'] for row in plates['samples'])):
        parser.error('卡面模板录制与构建不符或存在差异')
    files['卡面模板.json'] = 'plates.json'
    links.append(f'<a href="卡面模板.json">卡面与落点 · {len(plates["samples"])} 组</a>')
if (root / 'plates-pixi.json').exists():
    direct = json.loads((root / 'plates-pixi.json').read_text())
    if (direct['build'] != inputs['godot.html'] or direct['reference'] != inputs['before.html']
            or direct['source'] != "PixiJS" or not direct['samples'] or direct['different']
            or any(row['before'] != row['after'] for row in direct['samples'])):
        parser.error('原版卡面或当前构建不匹配，或存在 RGBA 差异')
    files['原版卡面.json'] = 'plates-pixi.json'
    links.append(f'<a href="原版卡面.json">原版逐像素对照 · {len(direct["samples"])} 组</a>')
errors = len(json.loads((root / files['高密度检查.json']).read_text())['failures'])
for directory, title in [('table', '八场景'), ('runes', '入槽与出槽'), ('exchange', '互换与撤销')]:
    source = root / directory
    data = json.loads((source / 'summary.json').read_text())
    errors += len(data['failures'])
    for key, row in data['summary'].items():
        scene = 'exchange' if directory == 'exchange' else key
        results[scene] = row
        peak = source / f'{key}-peak.png'
        if peak.exists():
            target = f'峰值帧/{labels[scene]}.png'
            files[target] = peak
            shots.append(f'<a href="{target}">{labels[scene]} #{row["peakFrame"]}</a>')
    links.append(f'<a href="{title}.html">{title}</a>')
    for suffix, name in [('html', 'report.html'), ('csv', 'frames.csv'), ('json', 'summary.json')]:
        files[f'{title}.{suffix}'] = source / name
    with (source / 'frames.csv').open(encoding='utf-8-sig') as track:
        for record in csv.DictReader(track):
            mask = record.get('明显差异掩码摘要')
            if mask:
                patterns[mask] += 1
                locations.setdefault(mask, [title, record['场景'], record['帧号'],
                                            record['明显差异范围'], record['明显差异像素数']])
    for trace in source.glob('**/godot/calls.json'):
        files[f'表现调用/{directory}/{trace.parent.parent.name}.json'] = trace
    if (source / 'delta.csv').exists():
        files[f'上版对照/{title}.csv'] = source / 'delta.csv'
if results.keys() != labels.keys() or not all(v['frames'] for v in results.values()):
    parser.error('录制场景不全')
# 保留飞行框的原始顺序。互换只涉及两个槽位，预览不能提前改变归属。
motion = root / 'exchange/motion.csv'
frames = json.loads((root / 'exchange/godot/frames.json').read_text())
if len(frames) != results['exchange']['frames']:
    parser.error('互换轨迹帧数不符')
with motion.open('w', encoding='utf-8-sig', newline='') as output:
    write = csv.writer(output).writerow
    write(['帧', '时钟', '动作', '符文阶段', '意图', '选择', '原槽', '目标槽', '让位框', '飞行框'])
    for i, frame in enumerate(frames):
        write([i, frame['now'], frame['label'], frame['rune'], frame['intent'], frame['chosen'],
               frame['slots'][2], frame['slots'][4], frame['aside'], frame['flying']])
files['互换轨迹.csv'] = motion


def table(headers, rows):
    def row_markup(tag, cells):
        return '<tr>' + ''.join(f'<{tag}>{html.escape(str(x))}</{tag}>' for x in cells) + '</tr>'
    return '<div><table>' + row_markup('th', headers) + ''.join(row_markup('td', r) for r in rows) + '</table></div>'


def total(k):
    return sum(v[k] for v in results.values())


rows = [(label, r['frames'], r['exactFrames'], r['above16'], r['peakPixels'], r['peakFrame'])
        for key, label in labels.items() for r in [results[key]]]
scenes = table(['场景', '总帧数', 'RGB 完全相同', '含明显差异', '单帧最多明显差异像素', '峰值帧'], rows)
with (root / files['实战.csv']).open(encoding='utf-8-sig') as file:
    metrics = [(r[0], r[3], r[5], r[11], r[6] + '%', f'{float(r[-1])/1000:.2f} s')
               for r in csv.reader(file) if r[1] == '中位数']
if len(metrics) != 2:
    parser.error('缺少性能数据')
perf = table(['版本', '平均 FPS', 'P95 ms', 'P99 ms', '超过 50.5 ms', '进入仓库'], metrics)
gallery = '<p>点击查看每个场景的无损对照。优先显示明显差异最多的帧，同数时选取全部 RGB 差异最多的一帧。</p><nav>' + ''.join(shots) + '</nav>' if shots else ''
stages = {'upload': '纹理上传', 'draw': '绘制', 'write': '画布回写', 'read': '读取像素'}
with (root / files['同步计时.csv']).open(encoding='utf-8-sig') as file:
    trace = csv.reader(file)
    next(trace)
    sync = table(['版本', '轮次', '同步阶段', '耗时 ms/s', 'P95 ms', '峰值 ms'],
                 [(r[0], r[1], stages.get(r[2], r[2]), *r[4:7]) for r in trace])
recurring = ''
if patterns:
    if patterns.total() != total('above16'):
        parser.error('差异掩码与明显差异帧数不符')
    shared = [(n, *locations[k]) for k, n in patterns.most_common(10) if n > 1]
    recurring = '<details><summary>同一组像素反复出现的位置</summary><p>按超过阈值的像素坐标集合统计。颜色值可以不同，所有帧仍计入验收。</p>' + table(
        ['出现帧数', '首次所在报告', '场景', '帧号', '边界', '像素数'], shared) + '</details>'
startup = ''
if (root / 'startup.csv').exists():
    with (root / 'startup.csv').open(encoding='utf-8-sig') as f:
        records = list(csv.DictReader(f))
    if not {inputs['before.html'], inputs['godot.html']} <= {r['单文件 SHA-256'] for r in records}:
        parser.error('启动记录与待测构建不符')
    files['本机启动.csv'] = 'startup.csv'
    startup = '<h2>本机启动</h2><p>单文件由回环 HTTP 提供，禁用缓存。每轮使用独立浏览器上下文。响应、挂载和仓库时间从导航开始算，加载与编译可能重叠。<a href="本机启动.csv">原始计时</a></p>' + table(
        ['版本','轮次','响应结束 ms','流式实例化 ms','牌桌挂载 ms','检测到仓库 ms'],
        [[r[k] for k in ['版本','轮次','响应结束 ms','流式实例化 ms','牌桌挂载 ms','检测到仓库 ms']] for r in records])
def sequence(folder, directory):
    with (folder / directory / 'frames.csv').open(encoding='utf-8-sig') as f:
        return [row[:4] for row in csv.reader(f)]


diagnostic = ''
for case, folder in [('loot', 'raster'), ('pair', 'pair-raster')]:
    if not (root / folder / 'summary.json').exists():
        continue
    title = labels[case] + '合成诊断'
    alt = json.loads((root / folder / 'summary.json').read_text())
    diag = alt['summary'][case]
    recorded = [r for r in sequence(root, 'table') if r[0]==labels[case]]
    if recorded != sequence(root, folder)[1:] or diag['frames'] != results[case]['frames']:
        parser.error(title + '的动作或时钟不同')
    for ext, filename in [('html','report.html'), ('csv','frames.csv'), ('json','summary.json')]:
        files[f'{title}.{ext}'] = f'{folder}/{filename}'
    diagnostic += f"""<h2>{title}</h2>
<p>默认设置下有 {results[case]['frames']-results[case]['exactFrames']} 帧出现差异，最大通道差为 {results[case]['maxDelta']}。
两端同时关闭局部光栅化、分线程动画与滚动、GPU 合成和 Canvas 2D 加速后，{diag['exactFrames']} / {diag['frames']} 帧逐像素相同。
本组单独统计，保留默认结果。<a href="{title}.html">逐帧播放</a> · <a href="{title}.csv">帧数据</a></p>"""
if (root / 'loot-audit.csv').exists():
    with (root / 'loot-audit.csv').open(encoding='utf-8-sig') as f:
        pairs = list(csv.reader(f))[1:]
    main = results['loot']
    if len(pairs) != main['frames'] or sum(int(r[3]) == 0 for r in pairs) != main['exactFrames']:
        parser.error('开箱重复录制与正式帧数不符')
    files['开箱重复录制.csv'] = 'loot-audit.csv'
    diagnostic += f"""<p>开箱在默认设置下分别再录一次。
原版自身有 {sum(int(r[1])>0 for r in pairs)} 帧发生变化，Godot 自身有 {sum(int(r[2])>0 for r in pairs)} 帧发生变化。
这些变化未从两版的差异总数中扣除。<a href="开箱重复录制.csv">每帧变化范围</a></p>"""
change = ''
if args.previous:
    old = args.previous
    previous = json.loads((old / 'inputs.json').read_text())
    if any(inputs[name] != previous[name] for name in ('before.html', 'late.save')):
        parser.error('两次录制的原版或后期档不同')
    files['上版对照/输入摘要.json'] = old / 'inputs.json'
    history = {}
    for directory in ('table', 'runes', 'exchange'):
        prior = json.loads((old / directory / 'summary.json').read_text())
        files[f'上版对照/{directory}.json'] = old / directory / 'summary.json'
        if sequence(old, directory) != sequence(root, directory):
            parser.error('复录时钟或动作不一致 ' + directory)
        for key, row in prior['summary'].items():
            history['exchange' if directory == 'exchange' else key] = row
    if history.keys() != labels.keys() or any(history[k]['frames'] != results[k]['frames'] for k in labels):
        parser.error('两轮场景或帧数不一致')
    def movement(key, metric):
        return f'{history[key][metric]} → {results[key][metric]}'
    raster_change = "两轮录制前的战场初始化不同，跨轮像素变化不能单独归因于代码。" if previous.get("recording") != inputs.get("recording") else ""
    change = f'''<h2>相对上轮的变化</h2>
<p>上轮 {html.escape(previous["godot.html"][:12])} → 本轮 {html.escape(inputs["godot.html"][:12])}。
两轮分别对照同一份 PixiJS 原版，使用相同后期档、动作和采样时钟。{raster_change}</p>''' + table(
        ['场景', 'RGB 相同帧数', '含明显差异的帧数', '单帧最多明显差异像素'],
        [[labels[k], movement(k,'exactFrames'),movement(k,'above16'),movement(k,'peakPixels')] for k in labels])
replay = ""
if '原版复录.csv' in files:
    with (root / files['原版复录.csv']).open(encoding="utf-8-sig") as f:
        logs = list(csv.reader(f))[1:]
    audit_rows = []
    for name in dict.fromkeys(r[0] for r in logs):
        frames = [r for r in logs if r[0] == name]
        if (len(frames) != results[name]["frames"] or sum(int(r[7]) == 0 for r in frames) != results[name]["exactFrames"]
                or max(int(r[8]) for r in frames) != results[name]["maxDelta"]):
            parser.error("复录像素统计与正式报告不符 " + name)
        audit_rows.append([labels[name], len(frames), *[sum(int(r[i]) > 0 for r in frames) for i in (4, 7, 10)],
                           max(int(r[5]) for r in frames), max(int(r[8]) for r in frames)])
    replay = "<h2>同一原版重复录制</h2><p>各组使用相同的存档、时钟和动作。跨轮初始化设置可能不同，表中两轮原版的变化不能直接解释为浏览器波动。下表统计有任意通道变化的帧数。原版自身的差异也保留，未从正式版统计中扣除。</p>" + table(
        ["场景", "帧数", "两轮原版", "正式版对本轮", "正式版对上轮", "原版最大色差", "正式版对本轮最大色差"], audit_rows)
strict = "逐像素相同" if total('frames') == total('exactFrames') else "仍有像素差异"
notice = "已检查状态与所选像素门槛" if not errors else f"录制检查有 {errors} 条失败记录"
raster = "两端均使用默认合成设置。录制前在同一停表时刻重新布阵，逐拍推进 960 毫秒自然落定。" if inputs.get("recording")=="sync-field-v1" else ""
page = f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>牌桌复核</title>
<style>
body{{margin:auto;padding:3vw;max-width:960px;background:#11101c;color:#e3ddeb;font:16px/1.65 system-ui,sans-serif}}
a,h1,h2{{color:#ffda94}}nav{{display:flex;flex-wrap:wrap;gap:1em}}nav a{{padding:.4em .8em;background:#29243a}}
div{{overflow:auto}}table{{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}}
th,td{{text-align:right;padding:.45em;white-space:nowrap;border-bottom:1px solid #41374c}}
th:first-child,td:first-child{{text-align:left}}img{{width:100%}}p,small{{color:#c9bfd4}}
</style>
<small>地下城 · 后期存档 · Godot Web · {inputs['godot.html'][:12]}</small>
<h1>牌桌逐帧复核</h1>
<nav>{''.join(links)}</nav>
<p>左侧为 PixiJS，右侧为 Godot。方向键逐帧移动，可打开差异标记。每帧间隔 16 ms。
使用原始 PNG 计算，任一颜色通道相差超过 16 计为明显差异。视频经过压缩。{raster}</p>
<p>共 {total('frames'):,} 帧，其中 {total('exactFrames'):,} 帧 RGB 完全相同，
{total('above16'):,} 帧有明显差异。{notice}。按全部通道严格比较，{strict}。每组报告旁附有 CSV 和 JSON。另见 <a href="互换轨迹.csv">互换轨迹</a>。</p>
{scenes}{diagnostic}{gallery}{recurring}{replay}{change}
<h2>实战性能</h2>{perf}
<p>真实时钟交替实测的中位数。另见 <a href="实战.csv">各轮记录</a>、
<a href="同步计时.csv">单独计时</a> 和 <a href="慢帧.csv">慢帧明细</a>。</p>
<details><summary>查看各阶段同步耗时</summary>
<p>另开探针采样。每秒累计时间与单次耗时分列。同步调用可能包含等待，无法据此直接推算 GPU 耗时。</p>
{sync}</details>{startup}
<h2>双牌展开</h2>
<p>点击查看三倍设备像素图。<a href="高密度检查.csv">两种分辨率的检查点</a> 单独统计。</p>
<a href="双牌三倍图.png"><img src="双牌原尺寸.png" alt="双牌展开对照"></a></html>'''
bundle = root / 'godot-review.zip'
with zipfile.ZipFile(bundle, 'w', zipfile.ZIP_DEFLATED, compresslevel=3) as z:
    z.writestr('打开验收总览.html', page)
    for name, path in files.items():
        z.write(root / path if isinstance(path, str) else path, name)
    z.write(Path(__file__).resolve().parents[1] / 'docs/design/79-native-card.md', '验收说明.md')
with zipfile.ZipFile(bundle) as z:
    corrupt = z.testzip()
    if corrupt:
        raise ValueError(corrupt)
print(bundle, total('frames'), '帧')
