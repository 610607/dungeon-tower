"""核对同一标签、同一 16ms 拍的原始 RGB、状态和实例。视频仅供观看。"""
import argparse
import csv
import gzip
import json
import subprocess
from collections import Counter
from pathlib import Path
from PIL import Image, ImageChops
from record_frame import frame_rgb
from field_motion import centers
from rune_motion import compare_runes

BANDS = [('顶栏',0,40),('战场',40,200),('仓库标题',200,239),('中段',239,743),('底部',743,844)]
SCENES = ['hand','pile','field','store','court','pair','bounty','loot','runes','exchange']

def differences(a, b):
    state = b['states']
    values = {k:state[k] for k in ('input','carry','trade','browse','dock','pile','loot')}
    values.update(rune=state['runeMotion'], hand=sum(b['hand'],[]), top=b.get('shelf',b['scroll']),
                  seats=['mob:'+str(n) if n else None for n in b['seats']],
                  slots=[slot.get('rune') for page in b['slots'] for slot in page],
                  page='store' if b['tab']=='store' else 'city')
    for k in ('first','anchor','maps','packs','chosen','intent'):
        if k in a:values[k]=b[k]
    changed = [k for k,value in values.items() if k in a and a[k]!=value]
    if abs(a['battleTime']-b['battleTime'])>1e-4:
        changed.append('battleTime')
    left=[x[0] for x in a['focus']]
    if a.get('city') and a['city'][1]:
        left.append('city:'+a['city'][1])
    if a.get('city') is not None:
        phase,selected=a['city']
        if b.get('reader')!={'浏览':'list','提牌':'lift','详情':'detail','归位':'return','翻面':'flip'}[phase]:
            changed.append('reader')
        if state.get('cityBrowse')!=('single' if selected else 'idle'):
            changed.append('cityBrowse')
    if 'flights' in a and 'flights' in b and dict(a['flights'])!=b['flights']:
        changed.append('flights')
    if left!=b['focus']:
        changed.append('focus')
    return changed

def seat_endpoints(a,b,path):
    """原版 boxes 是布局槽位，只核对未提牌时的首尾静止位置。"""
    if not a[0].get('boxes'):
        return
    with path.open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['帧','角色','横向差','纵向差','宽差','高差','最大绝对差'])
        for i in (0,len(a)-1):
            slots={k:rect for k,*rect in a[i]['boxes']}
            for name,rect in b[i]['boxes'].items():
                zone,_,key=name.partition('/')
                if zone!='seat' or key not in slots:
                    continue
                offset=[round(x-y,3) for x,y in zip(rect,slots[key],strict=True)]
                writer.writerow([i,key,*offset,max(map(abs,offset))])


def meter_counts(original, native, out):
    """The source can omit a newly deployed unit until its next simulation tick."""
    flags=Counter()
    with out.open("w",encoding="utf-8-sig",newline="") as f:
        writer=csv.writer(f)
        writer.writerow(["帧","动作","站位","结果","原版","整桌"])
        for i,(left,right) in enumerate(zip(original,native,strict=True)):
            ref=dict(left.get("meters",[]))
            live=right.get("meters",{})
            for key in sorted(ref.keys()|live.keys()):
                a,b=ref.get(key),live.get(key)
                if a is None:label="原版缺值"
                elif b is None:label="整桌缺值"
                elif any(a.get(k)!=b.get(k) for k in ("p","ink","fall","revive")):label="读条差异"
                else:label="一致"
                flags[label]+=1
                if label!="一致":writer.writerow([i,left["label"],key,label,a,b])
    return flags


def compare(args,scene):
    original = args.original/scene/'before' if scene in ['exchange','runes'] else args.original/'base'/scene/'pixi'
    native = args.record/scene
    a,b=[json.loads((p/'frames.json').read_text()) for p in (original,native)]
    if not a or [q['label'] for q in a]!=[q['label'] for q in b]:
        raise ValueError(f'{scene} 帧数或动作顺序不符 {len(a)} / {len(b)}')
    seat_endpoints(a,b,args.out/(scene+'-seats.csv'))
    if args.video:
        # Keep inspectable timing and entity IDs alongside the video.
        with gzip.open(args.out/(scene+'-frames.json.gz'),'wt',encoding='utf-8') as f:
            json.dump(b,f,ensure_ascii=False,separators=(',',':'))
    counts=Counter()
    if scene=='pair' and 'sources' in b[0]:
        from candidate_motion import compare as compare_sources, compare_rail
        from pair_motion import compare as compare_pair
        compare_sources(a,b,args.out/'candidate-motion.csv')
        compare_pair(a,b,args.out/'pair-motion.csv')
        if 'rail' in b[0]:compare_rail(a,b,args.out/'rail-motion.csv')
    if scene=='field' and 'papers' in a[0]:
        centers(a,b,args.out/'field-motion.csv')
    if scene in ('exchange','runes') and 'flying' in a[0]:
        metrics=compare_runes(scene,a,b,args.out/(scene+'-motion.csv'))
        (args.out/(scene+'-motion.json')).write_text(json.dumps(metrics,ensure_ascii=False,indent=2))
    if any("meters" in row for row in b):
        flags=meter_counts(a,b,args.out/(scene+'-meters.csv'))
        counts.update(meters_equal=flags["一致"],meters_changed=flags["读条差异"],
                      meters_missing=flags["整桌缺值"],meters_unavailable=flags["原版缺值"])
    video=None
    if args.video:
        video=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24',
                '-s','780x844','-r','125/2','-i','-','-an','-c:v','libx264','-preset','veryfast','-threads','2',
                '-crf','15','-pix_fmt','yuv420p','-movflags','faststart',str(args.out/(scene+'.mp4'))],stdin=subprocess.PIPE)
    try:
        with (args.out/(scene+'.csv')).open('w',encoding='utf-8-sig') as f:
            writer=csv.writer(f)
            writer.writerow(['帧','动作','不一致的字段','变化像素','最大通道差大于16的像素','最大通道差','战场变化','中段变化','底部变化',*[name+'超阈值' for name,_,_ in BANDS]])
            for i,(left,right) in enumerate(zip(a,b)):
                x,y=[frame_rgb(p/f'{i:04d}.png') for p in (original,native)]
                if x.size!=y.size or y.size!=(390,844): raise ValueError((scene,i,x.size,y.size))
                c,d,e=ImageChops.difference(x,y).split()
                delta=ImageChops.lighter(c,ImageChops.lighter(d,e))
                hist=delta.histogram()
                n=sum(hist[1:])
                large=sum(hist[17:])
                changed=differences(left,right)
                counts.update(changed)
                counts.update(frames=1,pixels=n,large=large,identical=int(not n),fields_equal=int(not changed))
                bands=[delta.crop((0,t,390,u)).histogram() for _,t,u in BANDS]
                large_by_band=[sum(h[17:]) for h in bands]
                if sum(large_by_band)!=large:
                    raise ValueError(f'{scene} 第 {i} 帧分区之和错误')
                changed_by_band=[sum(h[1:]) for h in bands]
                cuts=[sum(changed_by_band[:2]),sum(changed_by_band[2:4]),changed_by_band[4]]
                writer.writerow([i,left['label'],' '.join(changed),n,large,delta.getextrema()[1],*cuts,*large_by_band])
                if video:
                    pair=Image.new('RGB',(780,844))
                    pair.paste(x)
                    pair.paste(y,(390,0))
                    video.stdin.write(pair.tobytes())
    finally:
        if video:
            video.stdin.close()
            if video.wait(): raise RuntimeError(scene)
    return counts

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for p in ['original','record','out']: parser.add_argument(p,type=Path)
    parser.add_argument('--video',action='store_true')
    parser.add_argument('--strict',action='store_true')
    parser.add_argument('--only',nargs='+',choices=SCENES)
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    total={}
    for scene in args.only or SCENES:
        total[scene]=compare(args,scene)
        print(scene,dict(total[scene]),flush=True)
    (args.out/'summary.json').write_text(json.dumps(total,indent=2))
    if args.strict and any(s['frames']!=s['identical'] or s['frames']!=s['fields_equal'] or
                           any(s.get('meters_'+key,0) for key in ('missing','unavailable','changed')) for s in total.values()):
        raise SystemExit('逐帧验收未通过')
