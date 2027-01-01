extends RefCounted
## 原画按卡面坐标取样。底色、光池和点阵共用剪裁边界。
## 输出前六项是边距、图窗、光心与两层半径，其后每四项为一个方形亮点。
static func field(a: PackedFloat64Array):
    var w := a[0]
    var big := w>200
    var u := 2.0 if big else 1.0
    var edge := a[1] if a[1]>=0 else (218.0 if big else (145.0 if w==112 else 150.0))
    var focus := 134.0 if big else (92.0 if w==112 else 104.0)
    var out := PackedFloat64Array([3*u,edge,w*0.64,focus,w*0.82,w*0.44])
    for j in 24:
        var x := fmod(j*73+53,w)
        var y := fmod(j*41+55,edge)
        if y<(84 if big else 58) or x<w*0.09 or x>w*0.92:
            continue
        out.append_array(PackedFloat64Array([x,y,u,0x88]))
    if a[2]>0:
        var center := w*(0.62 if big else 0.55)
        var radius := w*0.241
        for i in 56:
            var angle := i*PI/28
            out.append_array(PackedFloat64Array([center+radius*cos(angle),focus+radius*sin(angle),
                u if i%7 else 2*u,0x60 if i%7 else 0xbb]))
    return out

# 图集的 focus 是源图的横向锚点。地区封面铺满，营地与其他局部窗口按原图取景。
static func region(a: PackedFloat64Array):
    var w := a[0]
    var h := a[1]
    var tw := a[2]
    var th := a[3]
    var cols := int(a[4])
    var at := int(a[5])
    var full := a[7]>0
    var sw := minf(tw,roundf(th*w/h)) if full else w
    var left := minf(tw-sw,maxf(0,a[6]-floorf(sw/2)))
    return PackedFloat64Array([at%cols*tw+left,floorf(float(at)/cols)*th,sw,th if full else h])

# 头像缩到槽位大小时恢复完整轮廓，道具不使用肩部遮罩。
static func shoulder(a: PackedFloat64Array):
    var size := a[0]
    return PackedFloat64Array([minf(size*0.32,maxf(0,size-48)*0.65),ceilf(size)+2,0,255,0.25,238,0.75,34,1,0])

# 储存的楼层和整塔预设以同一比例表示，行数不会改变卡牌尺寸。
static func preset(a: PackedFloat64Array):
    var n := a.size()
    var step := minf(10,30.0/maxi(1,n))
    var out := PackedFloat64Array()
    for i in n:
        var dx := minf(17,118/maxf(1,a[i]))
        out.append_array(PackedFloat64Array([169+(i-(n-1)*0.5)*step-step/2,dx,12.0 if n==1 else maxf(2,step-2)]))
    return out

## 返回图集源框和翻转方向。自定义头像与独立像素图沿用整张原图。
static func sprite(a: PackedFloat64Array):
    var index := int(a[1])
    var cols := int(a[2])
    var pitch := a[3]
    match int(a[0]):
        1: return PackedFloat64Array([index%cols*pitch,floorf(float(index)/cols)*pitch,pitch,pitch,1])
        2: return PackedFloat64Array([index*48,0,48,48,0])
        3: return PackedFloat64Array([index%12*48,floorf(float(index)/12)*48,48,48,0])
    return PackedFloat64Array()
