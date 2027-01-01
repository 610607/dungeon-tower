"""Compare settled visitor positions. The two clients use different input devices."""
import csv
import json
import argparse
from pathlib import Path


def last(frames, label):
    return next((i,row) for i,row in reversed(list(enumerate(frames))) if row['label']==label)


def compare(reference, current, output):
    pixi, native = [json.loads(path.read_text()) for path in (reference,current)]
    rows=[]
    # Compare clipping as well as card position. Include the partially visible edge cards.
    for src,dst in [('初始','初始'),('行尾','行尾'),('返回行首','取消'),('行尾','自动滚动落定')]:
        i,a=last(pixi,src)
        j,b=last(native,dst)
        x,y,w,h=a['lane']
        expected={}
        for key,left,top,width,height in a['visitors']:
            l,t=max(left,x),max(top,y)
            right,bottom=min(left+width,x+w),min(top+height,y+h)
            if l<right and t<bottom:
                expected[key]=(l,t,right-l,bottom-t)
        actual={k:v for k,v in b['boxes'].items() if k.startswith('seat/visitor:')}
        if not expected or actual.keys()!=expected.keys():
            raise ValueError(f'{dst} 可见来客不同 {actual.keys() ^ expected.keys()}')
        if bool(a['more'])!=b['hasMore'] or a['top']!=b['scroll'] or b['focus'] or b['pile']:
            raise ValueError(f'{dst} 行尾角标、仓库位置或焦点不同')
        for key,rect in expected.items():
            delta=max(abs(l-r) for l,r in zip(rect,actual[key],strict=True))
            rows.append([dst,i,j,key,*rect,*actual[key],round(delta,6)])
    with output.open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['操作','原版帧','整桌帧','来客','原左','原上','原宽','原高','左','上','宽','高','最大差'])
        writer.writerows(rows)
    error=max(row[-1] for row in rows)
    print(len(rows),error)
    if error>.05:
        raise ValueError('来客行落点偏差超过 0.05 像素')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('reference','current','output'):
        parser.add_argument(arg,type=Path)
    options=parser.parse_args()
    compare(options.reference,options.current,options.output)
