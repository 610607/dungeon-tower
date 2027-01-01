extends RefCounted
## 城务场景仅决定容器目标，焦点与还牌始终由公共卡牌驱动。
static func tree(a: PackedFloat64Array):
    var w := minf(80,(a[0]-46)/4)
    var h := w*195/144
    var out := PackedFloat64Array([w,h,(a.size()-1)*(h+30)+6])
    for i in range(1,a.size()):
        for j in int(a[i]):
            out.append(a[0]/2+(j-(a[i]-1)/2)*(w+9))
            out.append(18+(i-1)*(h+30))
    return out

static func bounty(a: PackedFloat64Array):
    var w := a[0]
    var h := 195.0/144
    var primary := int(a[1])
    var active := primary>=0
    var offset := 115 if a[2]>0 else 0
    var base := 47
    var row := w*0.283
    var leader := w*0.365
    var wing := w*0.255
    var lower := base+leader*h+89
    var resting := base+row*h*1.78
    var out := PackedFloat64Array([base+leader*h+13 if active else resting+57,
        lower+w*0.305*h+22 if active else resting+129])
    for i in 3:
        var front := i==primary
        var x := float([0.188,0.5,0.812][i])
        if active:
            x = 0.5 if front else (0.157 if i==0 or (i==1 and primary==0) else 0.843)
        var size := row if not active else (leader if front else w*0.176)
        var top := float(base) if not active or front else lower
        var prize := row*0.78 if not active else (w*0.278 if front else w*0.12)
        var py := top+size*h+37 if not active else (lower+7 if front else lower+size*h+11)
        out.append_array(PackedFloat64Array([x,top,size,3 if front else 2,1,offset,x,py,prize,1,1,offset]))
    for i in int(a[3]):
        out.append_array(PackedFloat64Array([(0.83 if i else 0.17) if active else 0.5,
            base+leader*h*0.5-wing*h*0.5,wing,1,float(active),92+i*35 if active else 0]))
    return out

# 详情共用 320px 卡面。局部坐标不参与焦点动画，切换时只变换整张牌。
enum Folio { STANDARD, CONTRACT, TALENT }
static func folio(a: PackedFloat64Array) -> PackedFloat64Array:
    var talent := a[0]==Folio.TALENT
    var n := int(a[2])
    var step := minf(32,137/maxf(1,a[1]))
    # 徽章 y、正文 x/y、行距、字号、分割线 y、操作 y。每项操作附中心、限宽、分隔线。
    var out := PackedFloat64Array([74,28,223,29,20,352,385] if talent else [73,27,217,step,minf(20,step-3),352,385])
    for i in n:
        if a[0]==Folio.CONTRACT:
            out.append_array(PackedFloat64Array([10+300*(i+0.5)/n,285.0/n,10+300.0*i/n if i else 0]))
        elif n==1:
            out.append_array(PackedFloat64Array([160,270,0]))
        else:
            out.append_array(PackedFloat64Array([232 if i else 88,130,0]))
    return out
