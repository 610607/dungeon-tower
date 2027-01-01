"""Compare only original flying canvases with unambiguous owners.

The original canvas includes transparent padding and CSS rotation. The centre
is a visual measurement; width and height are not the physical paper size.
"""
import csv
import math
from collections import defaultdict


def compare_runes(scene, original, native, path):
    samples=defaultdict(list)
    exchange=scene=='exchange'
    labels={'互换预览','再次提牌','取消互换','双符文让位落定'} if exchange else {'lift','remove','aim','insert'}
    held=next(f['drag'] for f in native if f['drag'].startswith('glyph:'))
    if exchange:
        source=original[0]['slots']
        displaced='glyph:'+str(source[4])
        if held!='glyph:'+str(source[2]):
            raise ValueError('交换实例不一致')
    with path.open('w',encoding='utf-8-sig',newline='') as file:
        out=csv.writer(file)
        out.writerow(['帧','动作','实例','原版横','原版纵','原生横','原生纵','中心误差','角色','原版外宽','原版外高','原生外宽','原生外高','最大边长差'])
        for i,(a,b) in enumerate(zip(original,native,strict=True)):
            if a['label']!=b['label']:
                raise ValueError(f'符文第 {i} 帧动作不同')
            label=a['label']
            if label not in labels or not a['flying']:
                continue
            keys=[held]
            if label=='双符文让位落定':
                # The dragged sheet is mounted first. Its handoff ends before
                # the 310 ms return. Only the returning sheet remains after it.
                if a['slots'][2]!=source[4] or a['slots'][4]!=source[2]:
                    raise ValueError('原版未完成互换')
                keys=[held,displaced] if len(a['flying'])==2 else [displaced]
            for key,(x,y,w,h) in zip(keys,a['flying'],strict=True):
                rects=[r for name,r in b['boxes'].items() if name.endswith('/'+key)]
                if len(rects)!=1 or min(rects[0][2:])<=0:
                    raise ValueError(f'符文第 {i} 帧 {key} 缺失或重复')
                u,v,r,s=rects[0]
                pos=[x+w/2,y+h/2,u+r/2,v+s/2]
                dist=math.dist(pos[:2],pos[2:])
                role=label if key==held else '回填'
                samples[role].append((dist,i))
                shape = []
                if key in b.get('runePoses',{}):
                    # Outer canvas has 10 logical pixels of transparent padding
                    # on each side, scaled and rotated around its top left.
                    width,blend,zoom,angle = b['runePoses'][key]
                    co,si = abs(math.cos(angle)),abs(math.sin(angle))
                    rw,rh = r+20*zoom,s+20*zoom
                    ow,oh = rw*co+rh*si,rh*co+rw*si
                    shape = [w,h,ow,oh,max(abs(ow-w),abs(oh-h))]
                out.writerow([i,label,key,*[round(n,5) for n in pos+[dist]],role,*shape])
    if set(samples)!=labels|({'回填'} if exchange else set()):
        raise ValueError('缺少原版符文飞行记录')
    return {k:dict(count=len(v),mean=sum(d for d,_ in v)/len(v),peak=max(v)[0],frame=max(v)[1])
            for k,v in samples.items()}


def audit_roles(scene, rows):
    """A duplicated successful frame must not replace a missed handoff."""
    spans = {
        'runes': [('lift',256,30), ('remove',286,12), ('aim',334,30), ('insert',364,12)],
        'exchange': [('互换预览',16,30), ('取消互换',46,12), ('再次提牌',110,30),
                     ('双符文让位落定',140,12), ('回填',140,19)],
    }
    expected = sorted((i, role, 'glyph:580' if role=='回填' else 'glyph:163')
                      for role,start,count in spans[scene] for i in range(start,start+count))
    if sorted((int(row[0]),row[8],row[2]) for row in rows) != expected:
        raise ValueError(f'{scene} 符文轨迹缺帧或归属有误')
    for row in rows:
        # A displaced peer returns along an independent arc and doesn't use
        # the held sheet's projection. Its centre is checked independently.
        if row[8]=='回填':
            continue
        if len(row)!=14 or not all(math.isfinite(float(v)) for v in row[9:]):
            raise ValueError(f'{scene} 第 {row[0]} 帧缺少符文形变外框')
        w,h,ow,oh,error=map(float,row[9:])
        if min(w,h,ow,oh)<=0 or error!=max(abs(ow-w),abs(oh-h)) or not 0<=error<=.25:
            raise ValueError(f'{scene} 第 {row[0]} 帧符文外框误差超过 0.25 像素')
