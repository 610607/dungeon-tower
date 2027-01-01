"""Compare the two detail rectangles throughout arrival, folding and anchor changes."""
import argparse
import csv
import json
import math
from pathlib import Path


def compare(original, current, output):
    if len(original) != 220 or len(current) != len(original):
        raise ValueError("双牌路径应有 220 帧")
    distances = {}
    with output.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["帧", "操作", "实体", "中心距离", "宽度差", "高度差"])
        for i, (ref, state) in enumerate(zip(original, current, strict=True)):
            if ref["label"] != state["label"]:
                raise ValueError(f"第 {i} 帧操作不一致")
            if len(ref["focus"]) != 2:
                if len(state["focus"]) == 2:
                    raise ValueError(f"第 {i} 帧多出双牌")
                continue
            keys = [k for k, *_ in ref["focus"]]
            if keys != state["focus"] or ref["anchor"] != state["anchor"]:
                raise ValueError(f"第 {i} 帧焦点或基准不符")
            # Original renderer records the detail after the seat and candidate strip.
            for key in keys:
                x,y,w,h = next(row[1:] for row in reversed(ref["boxes"]) if row[0] == key)
                boxes = [k for k in state["boxes"] if k.endswith("/" + key)]
                if boxes != ["focus/" + key]:
                    raise ValueError(f"第 {i} 帧实体重复或缺失 {key}")
                a,b,c,d = state["boxes"][boxes[0]]
                gap = math.hypot(a+c/2-x-w/2, b+d/2-y-h/2)
                if not math.isfinite(gap) or min(w,h,c,d) <= 0:
                    raise ValueError(f"第 {i} 帧矩形无效")
                writer.writerow([i, ref["label"], key, round(gap,4),round(c-w,4),round(d-h,4)])
                distances.setdefault(key, []).append((i, gap))
    if len(distances)!=2 or any(len(rows)!=146 for rows in distances.values()):
        raise ValueError("双牌应同时出现 146 帧")
    return {k:dict(mean=sum(x for _,x in v)/len(v), peak=max(x for _,x in v),
                   frame=max(v,key=lambda row:row[1])[0]) for k,v in distances.items()}


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("current", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--limit", type=float, help="两张牌各自允许的最大中心偏差（像素）")
    args=parser.parse_args()
    result=compare(json.loads(args.original.read_text()),json.loads(args.current.read_text()),args.output)
    print(json.dumps(result,indent=2))
    if args.limit is not None and any(r["peak"]>args.limit for r in result.values()):
        raise SystemExit("双牌运动超出容差")
