"""Compare talent and report readers against the recorded 390 × 844 court."""
import argparse
import csv
import json
from pathlib import Path


def compare(reference,current,output,card="gold0"):
    source,native=(json.loads(p.read_text()) for p in (reference,current))
    if len(source)!=323:
        raise ValueError("需要完整城务录制")
    errors=[]
    faces=[]
    with output.open('w',encoding='utf-8-sig') as f:
        writer=csv.writer(f)
        writer.writerow(['帧','动作','实体','原左','原上','原宽','原高','左','上','宽','高','最大差','原版操作','背面','翻面宽度','详情权重'])
        for i,(a,b) in enumerate(zip(source,native,strict=True)):
            if a['label']!=b['label']:
                raise ValueError(f'输入不同 {i}')
            boxes=[entry for entry in a.get('courtBoxes',[]) if entry[0]==card]
            if not boxes:continue
            row=b['folio']
            key,*expected=boxes[0]
            if row['card']!='city:'+key:
                raise ValueError(f'实体不同 {i}')
            error=max(abs(x-y) for x,y in zip(expected,row['bounds'],strict=True))
            errors.append((error,i))
            if card=='capture':
                # f drives both the spring width and the talent cross-fade.
                weight=min(1,max(0,(expected[2]-80)/(390*.72-80)))
                if row['back'] or abs(weight-row['blend'])>.001:
                    raise ValueError(f'天赋牌淡入权重不同 {i}')
            if a['city'][0]=='翻面':
                if not faces or faces[-1][1]!=a['report']:
                    faces.append((i,a['report']))
                if (len(faces)==2)!=row['back']:
                    raise ValueError(f'翻面文字切换不同 {i}')
            if card=='gold0' and a['city'][0]=='归位' and row['blend']>0 and not row['back']:
                raise ValueError(f'收起时提前丢失背面 {i}')
            writer.writerow([i,a['label'],key,*expected,*row['bounds'],round(error,5),a.get('report'),int(row['back']),row['width'],row['blend']])
    if card=="capture":
        if len(errors)!=63 or faces:
            raise ValueError(f'降服提牌与归位不完整 {len(errors)}')
        print(card,len(errors),max(errors))
        return max(errors)[0]
    if len(faces)!=2 or len(errors)!=100:
        raise ValueError(f'战报正反面或运动帧不完整 {faces} {len(errors)}')
    print('gold0',len(errors),max(errors),faces)
    return max(errors)[0]


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('reference','current','output'):
        parser.add_argument(arg,type=Path)
    parser.add_argument('--limit',type=float,default=.25)
    parser.add_argument('--card',choices=('gold0','capture'),default='gold0')
    opts=parser.parse_args()
    if compare(opts.reference,opts.current,opts.output,opts.card)>opts.limit:
        raise SystemExit('城务轨迹超出上限')
