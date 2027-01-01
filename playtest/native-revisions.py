"""Locate visible changes between two native recordings, independent of Pixi comparison."""
import argparse
import csv
import json
from pathlib import Path
from PIL import ImageChops
from record_frame import frame_rgb


def region_error(ref,image):
    r,g,b=ImageChops.difference(ref,image).split()
    hist=ImageChops.lighter(ImageChops.lighter(r,g),b).histogram()
    return sum(hist[17:]),sum(i*n for i,n in enumerate(hist))


def compare(before,after,scene,writer,original=None):
    left,right=before/scene,after/scene
    frames=[json.loads((root/'frames.json').read_text()) for root in (left,right)]
    changes=states=0
    if original:
        reference=original/scene/'before' if scene in ('runes','exchange') else original/'base'/scene/'pixi'
        source=json.loads((reference/'frames.json').read_text())
        if [s['label'] for s in source]!=[f['label'] for f in frames[0]]:
            raise ValueError(f'{scene} 原版动作或帧数不同')
    for i,(a,b) in enumerate(zip(*frames,strict=True)):
        if a['label']!=b['label'] or abs(a['battleTime']-b['battleTime'])>.0001:
            raise ValueError(f'{scene} {i} 输入或战斗时钟不一致')
        fields=sorted(k for k in a.keys()|b.keys() if k not in a or k not in b or a[k]!=b[k])
        images=[frame_rgb(root/f'{i:04d}.png') for root in (left,right)]
        if images[0].size!=images[1].size:
            raise ValueError('画布尺寸不同')
        delta=ImageChops.difference(*images)
        rect=delta.getbbox()
        changes+=bool(rect)
        states+=bool(fields)
        if rect or fields:
            r,g,b=delta.split()
            hist=ImageChops.lighter(r,ImageChops.lighter(g,b)).histogram()
            metrics=[]
            if original and rect:
                ref=frame_rgb(reference/f'{i:04d}.png').crop(rect)
                counts,errors=zip(*(region_error(ref,image.crop(rect)) for image in images))
                metrics=[ref.width*ref.height,*counts,*errors]
            writer.writerow([scene,i,a['label'],' '.join(fields),sum(hist[1:]),*(rect or ['']*4),*metrics])
    print(scene,len(frames[0]),changes,states,flush=True)
    return changes,states


if __name__=='__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('before',type=Path)
    args.add_argument('after',type=Path)
    args.add_argument('csv',type=Path)
    args.add_argument('scenes',nargs='+')
    args.add_argument('--original',type=Path,help='在两版变化的外接矩形内额外对照原版')
    args.add_argument('--allow-visual',nargs='*',default=[])
    cfg=args.parse_args()
    failures=[]
    with cfg.csv.open('w',encoding='utf-8-sig',newline='') as stream:
        out=csv.writer(stream)
        stats=['区域像素数','上版超差','本版超差','上版误差和','本版误差和'] if cfg.original else []
        out.writerow(['场景','帧','动作','字段差异','变化像素','左','上','右','下',*stats])
        for scene in cfg.scenes:
            changes,states=compare(cfg.before,cfg.after,scene,out,cfg.original)
            if states or (changes and scene not in cfg.allow_visual):
                failures.append(scene)
    if failures:
        raise SystemExit(f'需要复查 {failures}')
