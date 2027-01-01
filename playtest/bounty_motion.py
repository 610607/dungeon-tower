"""Compare bounty card bounds against the original measured motion."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path


def compare(reference,current,output):
    source,native=(json.loads(p.read_text()) for p in (reference,current))
    if len(source)!=181:
        raise ValueError("需要完整的悬赏序列")
    checks=defaultdict(list)
    with output.open("w",encoding="utf-8-sig") as f:
        writer=csv.writer(f)
        writer.writerow(["帧","动作","实体","原左","原上","原宽","原高","左","上","宽","高","最大差"])
        for i,(a,b) in enumerate(zip(source,native,strict=True)):
            if a["label"]!=b["label"]:
                raise ValueError(f"输入不同 {i}")
            keys=[e[0] for e in a["layout"] if e and e[0]=="knight"]
            if bool(keys)!=("bounty" in b):
                raise ValueError(f"悬赏开合帧不同 {i}")
            if "bounty" not in b:
                continue
            members=b["bounty"]["members"]
            for key,x,y,w,h,*attrs in a["layout"]:
                if key in ("hunter","novice") and (attrs[2]=="hidden")==("city:"+key in members):
                    raise ValueError(f"随从显隐不同 {i} {key}")
                if not key or key in ("shade","message") or attrs[2]=="hidden":
                    continue
                rect=(members.get("city:"+key) or b["boxes"]["focus/city:"+key])[:4]
                expected=(x,y,w,h)
                error=max(abs(u-v) for u,v in zip(expected,rect,strict=True))
                checks[key].append((error,i))
                writer.writerow([i,a["label"],key,*expected,*rect,round(error,5)])
    if len(checks)!=8:
        raise ValueError(f"随从、其他首领或装备缺失 {checks.keys()}")
    for key,values in checks.items():
        error,i=max(values)
        print(key,len(values),round(error,4),i)
    return max(max(v)[0] for v in checks.values())


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ("reference","current","output"):
        parser.add_argument(arg,type=Path)
    parser.add_argument("--limit",type=float)
    opts=parser.parse_args()
    peak=compare(opts.reference,opts.current,opts.output)
    if opts.limit is not None and peak>opts.limit:
        raise SystemExit("让位轨迹超出上限")
