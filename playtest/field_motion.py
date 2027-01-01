"""Match the two physical papers on the matrix's field drag, cancel and swap."""
import csv
import json
import math
from pathlib import Path


def centers(original, native, path):
    if len(original)!=120 or len(native)!=len(original):
        raise ValueError("战场换位应有 120 帧")
    keys=[original[0]['seats'][i] for i in (0,3)]
    distances={k:[] for k in keys}
    with path.open("w",encoding="utf-8-sig",newline="") as file:
        out=csv.writer(file)
        out.writerow(["帧","动作","实例","原版横","原版纵","原生横","原生纵","中心误差","原版坐标系"])
        for t,(old,new) in enumerate(zip(original,native,strict=True)):
            if old['label']!=new['label'] or old['carry']!=new['states']['carry']:
                raise ValueError(f"战场第 {t} 帧的输入不同步")
            seats={k:box for k,*box in old['boxes'] if k in keys}
            for key in keys:
                x,y,w,h=seats[key]
                x+=w/2
                y+=h/2
                # Stationary stacks use local displacements. Detached stacks
                # keep absolute positions across release and landing.
                absolute=key in dict(old['flights']) or (key==keys[0] and old['carry']!='idle')
                paper=old['papers'][key]
                if absolute:
                    if paper is None:
                        raise ValueError(f"原版第 {t} 帧缺少 {key} 飞行实例")
                    x,y=paper[:2]
                elif paper:
                    x+=paper[0]
                    y+=paper[1]
                boxes=[r for name,r in new['boxes'].items() if name.endswith('/'+key)]
                if len(boxes)!=1 or min(boxes[0][2:])<=0:
                    raise ValueError(f"原生第 {t} 帧 {key} 缺失或重复")
                a,b,w,h=boxes[0]
                a+=w/2
                b+=h/2
                d=math.hypot(a-x,b-y)
                distances[key].append(d)
                out.writerow([t,old['label'],key,*[round(v,5) for v in (x,y,a,b,d)],
                              '屏幕' if absolute else '战位偏移' if paper else '静止'])
    return {k:dict(mean=sum(v)/len(v),peak=max(v),frame=v.index(max(v))) for k,v in distances.items()}


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original',type=Path)
    parser.add_argument('native',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--limit',type=float)
    args=parser.parse_args()
    result=centers(json.loads(args.original.read_text()),json.loads(args.native.read_text()),args.out)
    print(json.dumps(result,indent=2))
    if args.limit is not None and any(x['peak']>args.limit for x in result.values()):
        raise SystemExit("战场换位轨迹超差")
