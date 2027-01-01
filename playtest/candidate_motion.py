"""Track read-only candidate positions independently of the two detail actors."""
import csv
import math


def compare(original, current, output):
    with output.open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.writer(stream)
        writer.writerow(['帧', '操作', '来源', '原版中心 X', '原版中心 Y', '本版中心 X', '本版中心 Y', '中心距离'])
        for i, (ref, frame) in enumerate(zip(original, current, strict=True)):
            keys = [item[0] for item in ref['focus']]
            sources = frame['sources']
            if set(sources) != {'source/'+k for k in keys}:
                raise ValueError(f'第 {i} 帧来源位置与原版详情不符')
            for key in keys:
                # The last occurrence is the detail; the preceding one is the rail.
                boxes = [row[1:] for row in ref['boxes'] if row[0] == key]
                if len(boxes) < 2 or 'tray/'+key in frame['boxes']:
                    raise ValueError(f'第 {i} 帧 {key} 缺来源或重复实体')
                x, y, w, h = boxes[-2]
                a, b, c, d = sources['source/'+key]
                if not all(math.isfinite(v) for v in (x,y,w,h,a,b,c,d)):
                    raise ValueError(f'第 {i} 帧来源坐标无效')
                src = (x+w/2, y+h/2)
                # Clipped rectangles cannot stand in for the full moving card.
                if c <= 0 or d <= 0:
                    writer.writerow([i, ref['label'], key, *src, '', '', ''])
                    continue
                pos = (a+c/2, b+d/2)
                writer.writerow([i, ref['label'], key, *src, *pos, round(math.dist(src,pos), 4)])


def audit(folder):
    """Require both projections and both detail actors on the late-save path."""
    metrics = {}
    for name, column, start in [('candidate',7,2), ('pair',3,32)]:
        with (folder/(name+'-motion.csv')).open(encoding='utf-8-sig', newline='') as f:
            rows = list(csv.reader(f))[1:]
        expected = [(i,k) for i in range(start,178)
                    for k in (['mob:4366'] if i<32 else ['mob:4366','mob:5354'])]
        if [(int(row[0]),row[2]) for row in rows] != expected:
            raise ValueError(f'{name} 单牌或双牌轨迹缺样')
        errors = [float(row[column]) for row in rows]
        if any(not math.isfinite(v) or not 0 <= v <= .25 for v in errors):
            raise ValueError(f'{name} 中心误差超出 0.25 像素')
        metrics[name] = (len(rows),max(errors))
    with (folder/'rail-motion.csv').open(encoding='utf-8-sig', newline='') as f:
        rows = list(csv.reader(f))[1:]
    if [(int(row[0]), row[2]) for row in rows] != [(i,k) for i in range(2,178) for k in rail_keys(i)]:
        raise ValueError('普通候选轨迹缺样')
    # These cards are on the right half of the fan. A mirrored rotation has
    # identical bounds, so check the direction separately.
    if any(not 0 <= float(row[8]) < math.pi/2 for row in rows):
        raise ValueError('普通候选倾斜方向异常')
    for name, column in [('rail',7), ('extent',13)]:
        errors = [float(row[column]) for row in rows]
        if any(not 0 <= v <= .25 for v in errors):
            raise ValueError(f'{name} 候选误差超出 0.25 像素')
        metrics[name] = (len(rows),max(errors))
    return metrics


# First twelve cells intersect the viewport at rest in both late-save layouts.
CELLS = ('mob:4366','mob:5354','mob:4268','mob:4476','mob:2725','mob:2863',
         'mob:4956','mob:4197','mob:2325','mob:4279','mob:2605','mob:5275')


def rail_keys(i):
    return CELLS[1 if i < 32 else 2:]


def compare_rail(original, current, output):
    """Pixi records post-transform bounding boxes. Project the Godot pose too."""
    with output.open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.writer(stream)
        writer.writerow(['帧','操作','候选','原版中心 X','原版中心 Y','本版中心 X','本版中心 Y',
                         '中心距离','弧度','原版外框宽','原版外框高','本版外框宽','本版外框高','最大边长差'])
        for i, (ref, frame) in enumerate(zip(original, current, strict=True)):
            if not 2 <= i < 178:
                continue
            rail = frame['rail']
            if set(rail) != {'rail/'+k for k in rail_keys(i)}:
                raise ValueError(f'第 {i} 帧普通候选数量或身份有误')
            for key in rail_keys(i):
                x,y,w,h = [row[1:] for row in ref['boxes'] if row[0] == key][-1]
                a,b,c,d,angle = rail['rail/'+key]
                if not all(math.isfinite(v) for v in (x,y,w,h,a,b,c,d,angle)) or min(c,d) <= 0:
                    raise ValueError(f'第 {i} 帧 {key} 候选形变无效')
                src = (x+w/2,y+h/2)
                dst = (a+c/2,b+d/2)
                co,si = abs(math.cos(angle)),abs(math.sin(angle))
                width,height = c*co+d*si,d*co+c*si
                writer.writerow([i,ref['label'],key,*src,*dst,round(math.dist(src,dst),4),
                                 angle,w,h,width,height,round(max(abs(w-width),abs(h-height)),4)])
