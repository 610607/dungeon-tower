"""Turn native-delta.py --video output into a portable, offline review page."""
import argparse
import base64
import csv
import json
import gzip
from pathlib import Path
import subprocess

LABELS = dict(hand='手牌收放', pile='牌堆与详情', field='战场换位', store='滚动与上阵',
              court='天赋与战报', pair='双牌对比', bounty='悬赏接取', loot='开箱',
              runes='符文拆装', exchange='符文互换')


TRACKS = {
    'hand': ('dock',), 'pile': ('pile', 'pileMotion', 'browse'),
    'store': ('input', 'carry', 'tableFlight'), 'field': ('input', 'carry', 'tableFlight'),
    'pair': ('browse', 'fold'), 'court': ('cityBrowse', 'face'), 'bounty': ('cityBrowse',),
    'runes': ('browse', 'fold', 'runeMotion'), 'exchange': ('input', 'runeMotion'),
    'loot': ('loot',),
}


def traces(scene, frames):
    if scene=='field':
        keys=['mob:'+str(frames[0]['seats'][i]) for i in (0,3)]
    elif scene=='exchange':
        target=next((frame for frame in frames if frame['drag']),None)
        if not target:
            return {}
        keys=[target['drag'],'glyph:'+str(frames[0]['slots'][1][1]['rune'])]
    else:
        return {}
    out={k:[] for k in keys}
    for f in frames:
        for k in keys:
            rect=next((f['boxes'][zone+'/'+k] for zone in ('drag','seat','slot') if zone+'/'+k in f['boxes']),None)
            out[k].append([round(rect[i]+rect[2+i]*.5,2) for i in [0,1]] if rect and min(rect[2:])>0 else None)
    return out


def details(folder, scene, rows):
    path = folder / (scene + '-frames.json.gz')
    if not path.exists():
        return [],{}
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        frames = json.load(f)
    # State matches and absent meter samples are distinct. Never turn a missing
    # reference into a match or a zero-length bar.
    meters = folder / (scene + '-meters.csv')
    notes = {}
    if meters.exists():
        with meters.open(encoding='utf-8-sig',newline='') as f:
            for index, label, key, flag, _, _ in list(csv.reader(f))[1:]:
                if rows[int(index)][1] != label:
                    raise ValueError(f'{scene} 读条记录不属于该动作')
                notes.setdefault(index, []).append(f'{key} {flag}')
    result = []
    for row, frame in zip(rows, frames, strict=True):
        if row[1] != frame['label']:
            raise ValueError(f'{scene} 动作序列不符')
        facts = [f"{k}={frame['states'][k]}" for k in TRACKS[scene] if k in frame['states']]
        if scene in ('court', 'bounty'):
            facts.append("reader=" + frame['reader'])
        if scene=="exchange":
            facts.append("chosen="+str(frame["chosen"]))
            if "intent" in frame:
                facts.append("intent="+(frame["intent"] or "—"))
        if frame.get("notice","idle")!="idle":
            facts.append("notice="+frame["notice"])
        if frame.get('flights'):
            facts.extend(f'{k}={state}' for k,state in frame['flights'].items())
        if frame['drag']:
            facts.append("drag=" + frame['drag'])
        if frame['focus']:
            facts.append("focus=" + ', '.join(frame['focus']))
        if row[0] in notes:
            facts.extend(notes[row[0]])
        result.append(' · '.join(facts))
    return result,traces(scene,frames)


def movie(folder, scene, summary):
    with (folder / (scene + '.csv')).open(encoding='utf-8-sig') as f:
        rows = list(csv.reader(f))[1:]
    video = folder / (scene + '.mp4')
    count = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=nb_frames',
                                     '-of', 'csv=p=0', video], text=True)
    if int(count) != len(rows) or len(rows) != summary['frames']:
        raise ValueError(f'{scene} 视频与逐帧记录不匹配')
    facts,paths=details(folder, scene, rows)
    original={}
    motion=folder/(scene+'-motion.csv')
    if scene in ('field','exchange') and motion.exists():
        original={key:[None]*len(rows) for key in paths}
        with motion.open(encoding='utf-8-sig',newline='') as f:
            for row in list(csv.reader(f))[1:]:
                frame=int(row[0])
                key=row[2]
                if original[key][frame] is not None or rows[frame][1]!=row[1]:
                    raise ValueError("轨迹与动作不匹配")
                center=paths[key][frame]
                if not center or any(abs(float(v)-a)>.0051 for v,a in zip(row[5:7],center,strict=True)):
                    raise ValueError("轨迹与原生实例不匹配")
                original[key][frame]=[float(row[3]),float(row[4]),float(row[7])]
        if scene=='field' and any(None in path for path in original.values()):
            raise ValueError("战场轨迹缺帧")
    return dict(title=LABELS[scene], rows=rows, stats=summary, details=facts,paths=paths,original=original,
                video=base64.b64encode(video.read_bytes()).decode('ascii'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    totals = json.loads((args.folder / 'summary.json').read_text())
    movies = [movie(args.folder, key, val) for key, val in totals.items()]
    template = Path(__file__).with_suffix('.html').read_text()
    payload = json.dumps(movies, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    args.output.write_text(template.replace('/*MOVIES*/', payload), encoding='utf-8')
