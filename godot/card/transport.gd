extends RefCounted
## 牌桌之间移动的同一张纸。位置弹簧与形态弹簧的目标独立，按同一帧输出。
const Paper = preload("res://paper.gd")
const HEADER = 24

# Both renderers use the same path. The offset is visual and is not integrated
# into spring velocity if the player interrupts and picks the card up again.
static func return_path(start: Vector2,finish: Vector2,progress: float) -> Vector2:
    var t := clampf(progress,0,1)
    return start.lerp(finish,t*t*(3-2*t))-Vector2.RIGHT*clampf(start.x-21,0,32)*sin(PI*t)


# 0..9 为形态时步、各轴当前位置、速度与目标。10..16 为尺寸、交接时刻及让位。
# 17..23 为归还进度与两端中心。负进度表示不处在弧线归还中。
static func project(a: PackedFloat64Array, mass: float, loss: float, x: float,y: float,w: float):
    var out := PackedFloat64Array()
    var tracks := PackedFloat64Array([a[0],mass,loss])
    var moving := false
    for i in range(1,10,3):
        moving=moving or a[i]!=a[i+2] or a[i+1]!=0
        tracks.append_array(PackedFloat64Array([a[i],a[i+1],a[i+2],1]))
    if a[0]<0 or not moving:
        for i in range(3,10,3):
            out.append_array(PackedFloat64Array([a[i],0]))
    else:
        out=Paper.resize(tracks)
        for j in 3:
            var goal := a[3+3*j]
            if absf(out[j*2]-goal)<(0.004 if j==2 else 0.002) and absf(out[j*2+1])<(0.1 if j==2 else 0.08):
                out[2*j]=goal
                out[2*j+1]=0
    if a[17]>=0:
        var t := minf(a[17],1)
        var s := t*t*(3-2*t)
        var center := return_path(Vector2(a[18],a[19]),Vector2(a[21],a[22]),t)
        x=center.x
        y=center.y
        w=lerpf(a[20],a[23],s)
    var exchange := a[13]*sin(PI*clampf(a[12]/(265 if a[14]>0 else 315),0,1))*minf(21,a[15]*0.22)
    var icon := clampf(out[0],0,1)
    var extended := clampf(out[2],0,1)
    var tab := clampf(out[4],0,1)*(1-icon)
    var width := maxf(1,w)
    var ratio := 1+(1-icon)*(40.0/112+extended*(a[10]/144-152.0/112))
    var unfold := clampf(1-a[12]/120,0,1) if a[16]>0 else 0.0
    var whole := width*lerpf(ratio,a[16],unfold)
    out.append_array(PackedFloat64Array([x,y,w,exchange,icon,extended,tab,width,whole,lerpf(whole,width*a[11],tab)]))
    return out

# 先用上一拍材质推进位置，再使用牌身更新后的材质推进形态。
static func advance(card,a: PackedFloat64Array,kinds: Array):
    var result: PackedFloat64Array = card.stride(a.slice(HEADER),kinds)
    var offset := HEADER+19
    result.append_array(project(a,a[offset+11],a[offset+12],result[-8],result[-6],result[-4]))
    return result
