extends RefCounted
## 容器只传入测量值。目标几何保持双精度，最后才写入显示坐标。
static func hand(a: PackedFloat64Array):
    var left := maxf(0,a[2])
    var right := minf(a[0],a[-1])
    var mid := (left+right)/2.0
    var half := maxf(1,(right-left)/2.0)
    var drop := minf(a[1]*0.14,half*0.063)
    var out := PackedFloat64Array()
    for i in range(2,a.size()):
        var x := clampf((a[i]-mid)/half,-1,1)
        out.append(drop*(x*x-0.38))
        out.append(atan(2*drop*x/half))
    return out

static func focus(width: float, height: float):
    var w := minf(304,minf(width*0.72,(height-110)*320/426))
    return PackedFloat64Array([width/2,height/2,w,w*426/320])

static func socket(x: float, y: float, width: float, rim: bool, allowed: bool):
    var size := (26.0 if allowed else 38.0) if rim else width*1.12
    return PackedFloat64Array([x,y+(size*0.65+4 if rim else 0.0),size])

static func pair(a: PackedFloat64Array):
    var side := a[0]>=560 and a[1]<=510
    var room := maxf(110,a[2]-6)
    var min_top := 3.0 if side else 42.0
    var stats := 0.0 if a[3]>0 or side else maxf(56 if a[0]<530 else 42,a[4])
    var w := maxf(36,minf(a[0]/2-142 if side else a[0]*0.46,minf(298,(room-min_top-stats-38)/a[5])))
    var top := maxf(min_top,(room-stats-38-w*a[5])/2)
    return PackedFloat64Array([float(side),room,stats,w,top])

# 槽位与展开行复用同一坐标。边缘精调保留原来 0.62 格的迟滞。
static func hit(a: PackedFloat64Array):
    var dx := a[2]
    var bottom := a[3]-a[1]
    var count := int(a[4])
    var touch := a[5]>0
    var index := -1
    if a[8]>0 and absf(bottom)<32:
        var left := a[0]<a[9]
        var last := count*3-1
        var room := a[9]-6 if left else a[12]-6-a[9]
        var steps := a[10] if left else last-a[10]
        var pitch := clampf(room/maxf(1,steps),11,25)
        var cursor := a[10]+(a[0]-a[9])/pitch
        index = clampi(floori(cursor+0.5),0,last) if absf(cursor-a[11])>0.62 else int(a[11])
    elif a.size()>14:
        for j in range(14,a.size()):
            if absf(a[6]-a[j])<a[7]:
                index = j-14
                break
    elif bottom<=(21.0 if touch else maxf(13,a[13]/13)):
        for i in count:
            var delta := dx-(i-(count-1)*0.5)*36
            if absf(delta)<=(18.0 if touch else 14.5):
                index = i*3+clampi(1+floori(delta/9+0.5),0,2)
                break
    return PackedFloat64Array([index])

static func spread(a: PackedFloat64Array):
    var width := a[0]
    var count := int(a[4])
    var hand_row := a[5]>0
    var low := maxf(100,a[6]-18) if hand_row else a[1]-12
    var high := 36.0 if hand_row else 0.0
    var w := minf(minf(110,width*0.233),minf(a[7]*0.21,maxf(45,(low-high)/1.48)))
    var h := w*152/112
    var step := minf(w*0.97,(width-w-38)/maxi(1,count-1))
    var multi := step<w*0.5
    var cols := maxi(2,floori((width-12)/(w+9))) if multi else count
    var pitch := w+9 if multi else step
    var stride := h+9
    var span := w+pitch*(cols-1)
    var x := maxf(4,minf(width-span-4,(width/2 if multi else a[2])-span/2))
    var y := maxf(high,low-a[7]*0.48 if multi else minf(low-w*1.4,low-w*1.42 if hand_row else a[3]-w*0.68))
    var total := ceili(float(count)/cols)*stride+3
    var visible := minf(total,low-y+12)
    var out := PackedFloat64Array([x-4,y-6,span+8,visible,w,h,pitch,stride,float(visible<total)])
    var half := (count-1)*0.5
    for i in count:
        var t := (i-half)/maxf(1,half)
        out.append(i%cols*pitch+4)
        out.append(floorf(float(i)/cols)*stride+6)
        out.append(0.0 if multi else t*(7 if hand_row else 4)*PI/180)
    return out

static func loot(a: PackedFloat64Array):
    var y := minf(a[2],maxf(0,a[1]-236))
    var width := minf(550,a[0]-8)
    var room := a[1]-y
    var count := int(a[3])
    var fan := count<=3 and not a[4]>0
    var limit := minf(126,(width-48)/maxi(count,1)) if fan else minf(88,(width-60)/maxi(1,mini(count,4)))
    var card := floorf(maxf(64,minf(limit,(room-224)*0.68)))
    var out := PackedFloat64Array([y,width,maxf(180,room-36),(a[0]-width)/2,card,float(fan)])
    for i in count:
        var offset := i-(count-1)*0.5 if fan else 0.0
        out.append(offset*7)
        out.append(absf(offset)*9)
    return out

static func carry(a: PackedFloat64Array):
    var w := a[2]
    var x := a[0]+(0.5-a[3])*w
    var y := a[1]+((0.5-a[4])*w*1.36 if a[5]>0 else 0.0)-(18 if a[6]>0 else 0)
    if a[7]>0:
        x = a[8] if a[9]>0 else maxf(a[10]+w/2,minf(a[11]-w/2,x))
        y = minf(a[13]-w*0.68-6,a[12]+w*0.68+10)
    return PackedFloat64Array([x,y,w])

static func fold(a: PackedFloat64Array):
    var count := int(a[0])
    var reading := a[1]>0
    var t := a[2]
    var base := 704 if reading else 448
    var leaf := 248 if reading else 140
    var step := 76 if reading else 41
    var height := base+((276 if count==1 else 84)+count*(leaf+10)-base)*t if reading else base+maxi(0,count*150+94-base)*t
    var cover := base+((262 if count==1 else 74)-base)*t
    var out := PackedFloat64Array([leaf,step,base,height,cover])
    for i in range(3,a.size()):
        var row := a[i]
        var end := (268 if count==1 else 80)+124+258*row if reading else (352.0 if count==1 else 150+150*row)
        out.append(232+(end-232)*t)
        out.append((1 if (i-3)%2 else -1)*0.042*4*t*(1-t))
    return out

# 静态容器裁切先于动画，不能用运动时的位置来决定挂载或卸载。
static func shelf(a: PackedFloat64Array):
    var out := PackedFloat64Array()
    for i in range(4,a.size(),6):
        var visible := a[i+3]>a[1] and a[i+1]<a[3] and a[i+2]>a[0] and a[i]<a[2]
        out.append(float(visible))
        out.append(a[i+4]-a[i])
        out.append(a[i+5]-a[i+1])
    return out

static func aside(a: PackedFloat64Array):
    var scale := a[2]/320
    var t := a[5]*a[5]*(3-2*a[5])
    return PackedFloat64Array([a[0]+(a[3]-39*t)*scale,a[1]+(a[4]-7*t)*scale,(34-7*t)*scale,-0.16*t])

static func preview(a: PackedFloat64Array):
    var x := a[0]
    var y := a[1]
    var w := a[2]
    var h := a[3]
    var touch := a[4]>0
    var left := x>326 and (a[5]>0 or a[6]+331>=w)
    var px := x+a[7]/2-100 if touch else (x-324 if left else a[6]+10)
    var py := y-277 if touch else y
    return PackedFloat64Array([maxf(4,minf(w-(204 if touch else 318),px)),
        maxf(5,minf(h-285 if touch else h-minf(548,h*0.72)-6,py))])

# 详情与战位共享锚点。双牌不抬升，避免比较时标题随内容漂移。
static func lift(a: PackedFloat64Array):
    var w := a[0]
    var h := a[1]-(48 if a[1]<=510 else 120)
    var scale := minf(1.14,minf((h-104)/(694 if w<690 else 722),w/(360 if w<690 else 760)))
    var cy := maxf(54,(h-54-700*scale)/2)+272*scale
    var target := cy+a[2]+(a[3]-448*scale)*0.41
    return PackedFloat64Array([clampf(a[4]+a[5]/2-target,0,maxf(0,(a[5]-a[3])/2-10))])

# 状态牌优先在主体旁边展开。上下空间不足时与动作栏遵循同一安全边距。
static func status(a: PackedFloat64Array):
    var side := 1 if a[2]+10+a[4]<a[6]-6 else (-1 if a[0]-10-a[4]>6 else 0)
    var x := a[2]+10 if side>0 else (a[0]-10-a[4] if side<0 else maxf(8,minf(a[0]+(a[2]-a[0])/2-a[4]/2,a[6]-a[4]-8)))
    var y := maxf(6,minf(a[1]+(a[3]-a[1])*0.7-a[5]/2,a[7]-a[5]-8)) if side!=0 else (a[3]+10 if a[3]+10+a[5]<a[7]-8 else a[1]-10-a[5])
    return PackedFloat64Array([side,x,y])

static func menu(a: PackedFloat64Array):
    var cx := a[0]+(a[2]-a[0])/2
    var above := a[1]-8
    var below := a[5]-a[3]-8
    var height := 0.0
    for i in range(8,a.size(),2):
        height+=a[i]+6
    var split := a.size()>=9 and above>a[8]+6 and below>(a[10] if a.size()>10 else 0.0)+6
    var tight := not split and maxf(above,below)<height
    var top := above-height if above>=height else a[3]+8
    if tight:
        top=maxf(6,minf((a[5]-height)/2,a[5]-height-6))
    var out := PackedFloat64Array([maxf(5,minf(cx-32,a[4]-69)),maxf(5,minf(a[1]+(a[3]-a[1]-a[6])/2,a[5]-a[6]-5))])
    for i in range(7,a.size(),2):
        var w := a[i]
        var h := a[i+1]
        var x := maxf(6,minf(cx-w/2,a[4]-w-6))
        var y := (a[3]+9 if i>7 else a[1]-h-9) if split else top
        if tight:
            if a[0]>w+16:
                x=a[0]-w-9
            elif a[4]-a[2]>w+16:
                x=a[2]+9
            else:
                y=a[5]-h-7 if i>7 else 7.0
        out.append(x)
        out.append(y)
        top+=h+6
    return out

# 让位只给目标，不创建第二条飞行。双方的速度由原实体保留。
static func yield_pose(a: PackedFloat64Array):
    return PackedFloat64Array([0.23*a[0]-0.12*a[1],0.23*a[1]+0.12*a[0],signf(a[1] if a[1]!=0 else a[0])*0.055])

static func status_cell(a: PackedFloat64Array):
    var size := minf(24,floorf(124/maxf(1,a[0]))-3)
    var top := (132 if a[2]>0 else 136) if a[3]>0 else (107 if a[2]>0 else 135)
    return PackedFloat64Array([10+a[1]*(size+3),top+roundf((24-size)/2),size])

# 同一战位的所有挂件同拍排版。按状态总数缓存，血量、层数及弹跳不触发重新排版。
static func station(a: PackedFloat64Array):
    var h := a[0]
    var person := a[1]>0
    var formation := a[2]>0
    var count := int(a[3])
    var out := PackedFloat64Array([h-29,h-(29 if formation else 20),h-(38 if person else 20),132 if person else 136])
    for i in count:
        var cell: PackedFloat64Array = status_cell(PackedFloat64Array([count,i,a[1],1]))
        out.append_array(cell)
        for grow in [0,3]:
            var top: float = cell[1]-grow
            out.append(minf(top,h-39-cell[2]-2*grow) if person else top)
    return out

# 输入按目标顺序排列的旧序号。负数表示新节点。保留最长递增子序列，
# 同一组前移或移除时，避免对其余可见实体逐个重新挂载。
static func retain_order(previous: PackedFloat64Array) -> PackedFloat64Array:
    var keep := PackedFloat64Array()
    keep.resize(previous.size())
    var tails := PackedInt32Array()
    var parent := PackedInt32Array()
    parent.resize(previous.size())
    for i in previous.size():
        if previous[i] < 0:
            continue
        var lo := 0
        var hi := tails.size()
        while lo < hi:
            var mid := (lo + hi) >> 1
            if previous[tails[mid]] < previous[i]:
                lo = mid + 1
            else:
                hi = mid
        parent[i] = tails[lo - 1] if lo else -1
        if lo == tails.size():
            tails.append(i)
        else:
            tails[lo] = i
    var cursor := tails[-1] if not tails.is_empty() else -1
    while cursor >= 0:
        keep[cursor] = 1
        cursor = parent[cursor]
    return keep

# Single-row branch of spreadGeometry. Top card is on the right and painted last.
static func candidates(view: Vector2,count: int):
    var available=maxf(1,view.x-24)
    var reserved=mini(2,maxi(0,count-1))
    var fit=available/(1+reserved*1.05+(count-1-reserved)*.52)
    var w=minf((153.0-30)*112/152,clampf(fit,58,122))
    var step=clampf((available-w)/maxi(1,count-1),w*.55,w*.94)
    var span=w+step*(count-1)
    var x=(view.x+minf(span,available))*.5-w
    return PackedFloat64Array([x,w,step,maxf(0,span-available),view.y-112-w*76/112])
