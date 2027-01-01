extends RefCounted
## 同一时钟采样所有有限时长的样式动画。时间使用牌桌单调时钟，不随战斗倍率变化。
## 正在显示的动画才参加本拍，消失或取消的条目从下一拍的输入自然移除。
static func sample(a: PackedFloat64Array):
    var out := PackedFloat64Array()
    for i in range(1,a.size(),3):
        var now := a[0]
        var start := a[i]
        var duration := a[i+1]
        var offset := a[i+2]
        out.append(clampf(now-start+offset,0,duration))
    return out

# 三次曲线先按时间反求参数，输出可越过终点（牌桌弹入和让位）。
static func cubic(t: float, p: float, q: float) -> float:
    var s := 1-t
    return 3*s*s*t*p+3*s*t*t*q+t*t*t

static func curve_at(a: PackedFloat64Array, i: int, x: float) -> float:
    var p := a[i]
    var q := a[i+2]
    if x<=0 or x>=1 or (p==a[i+1] and q==a[i+3]):
        return x
    var lo := 0.0
    var hi := 1.0
    # 与牌桌原有的 CSS 曲线相同，先取十分段邻点，避免从 x 直接迭代产生舍入偏差。
    var left := 0.0
    var right := 0.0
    for k in range(1,11):
        hi=k*0.1
        right=cubic(hi,p,q)
        if right>=x:
            break
        lo=hi
        left=right
    var t := lo+(x-left)*0.1/(right-left)
    for k in 32:
        var error := cubic(t,p,q)-x
        if absf(error)<1e-7:
            break
        if error<0:
            lo=t
        else:
            hi=t
        var slope := 3*((1-t)*(1-t)*p+2*(1-t)*t*(q-p)+t*t*(1-q))
        var next := t-error/slope if slope>1e-8 else -1.0
        t=next if next>0 and next<1 and k<4 else (lo+hi)*0.5
    return cubic(t,a[i+1],a[i+3])

# 每个通道独立查找区间。中间某一帧只改透明度时，不截断位移轨道。
# 包头为起点、总时长、初始偏移、延迟、轨道数和整体曲线。
# 每条轨道先给维数和帧数，随后是各帧的时间比例、段曲线和各维数值。
static func project(a: PackedFloat64Array):
    var result := PackedFloat64Array()
    var i := 1
    while i<a.size():
        var elapsed := clampf(a[0]-a[i]+a[i+2],0,a[i+1])
        result.append(elapsed)
        var fraction := clampf((elapsed-a[i+3])/maxf(0.000001,a[i+1]-a[i+3]),0,1)
        var progress := curve_at(a,i+5,fraction)
        var channels := int(a[i+4])
        i+=9
        for channel in channels:
            var width := int(a[i])
            var count := int(a[i+1])
            var stride := width+5
            var at := i+2
            i=at+stride*count
            while at+2*stride<i and progress>=a[at+stride]:
                at+=stride
            var local := (progress-a[at])/(a[at+stride]-a[at])
            var mix := curve_at(a,at+1,local)
            for j in range(at+5,at+stride):
                result.append(lerpf(a[j],a[j+stride],mix))
    return result
