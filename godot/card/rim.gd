extends RefCounted
## 同一组槽在小牌、手牌、详情共用一份像素指令。颜色用 24 位 RGB，
## 只在合成时应用宿主透明度，避免收起时先后两次衰减。
const DARK := 0x100e20
const WHITE := 0xffffff
const ACTIVE := 0xfff7cf

static func blend(a: int,b: int,t: float) -> int:
    var result := 0
    for shift in [16,8,0]:
        var part: float = ((a>>shift)&255)*(1-t)+((b>>shift)&255)*t
        result |= floori(part+0.5)<<shift
    return result

# 一条指令为 x, y, w, h, 色值, 阴影色, 模糊半径, 透明度覆盖值。
static func stripe(out: PackedFloat64Array,x: int,y: int,w: int,h: int,color: int,
        shadow: int=0,blur: int=0,alpha: float=-1):
    out.append_array(PackedFloat64Array([x,y,w,h,color,shadow,blur,alpha]))

static func marks(a: PackedFloat64Array):
    var out := PackedFloat64Array()
    var ink := int(a[0])
    var light := blend(ink,0xfff6d8,0.55)
    for i in range(a.size()-6):
        var x := (i-1)*9-3
        var gem := int(a[i+6])
        if gem==-2:
            stripe(out,x,-4,7,2,blend(ink,0x281b31,0.64))
            stripe(out,x+1,-3,5,1,ink)
            continue
        if gem>=0:
            var shade := blend(gem,DARK,0.55)
            var glint := blend(gem,WHITE,0.58)
            stripe(out,x,-7,7,5,shade,gem,5)
            stripe(out,x+1,-7,5,4,gem,gem,5)
            stripe(out,x+1,-8,5,1,shade)
            stripe(out,x+2,-8,3,1,glint)
            stripe(out,x,-6,1,2,gem)
            stripe(out,x+1,-7,2,2,glint)
            stripe(out,x+2,-7,1,1,WHITE)
            stripe(out,x+5,-6,1,2,shade)
            stripe(out,x+4,-4,1,1,shade)
            stripe(out,x+2,-3,3,1,glint)
        else:
            stripe(out,x,-5,7,3,ink)
            stripe(out,x+1,-6,5,1,light)
            stripe(out,x,-3,7,1,light)
            stripe(out,x+1,-5,5,2,DARK)
        var wave := clampf(1-absf(a[4]-absf(i-a[3])*3-5)/5,0,1) if a[3]>=0 else 0.0
        var lit := a[1]==i
        if a[2]>0 or lit or wave>0:
            var shine := int(a[5]) if wave>0 else (gem if gem>=0 else ink)
            var alpha := 0.9 if lit else maxf(wave,0.7 if a[2]>0 else 0)
            var blur := 8 if lit or wave>0 else 4
            stripe(out,x,-6,7,1,shine,shine,blur,alpha)
            stripe(out,x+2,-8,3,1,shine,shine,blur,alpha)
            stripe(out,x+1,-7,5,1,light,shine,blur,alpha)
            if wave>0:
                stripe(out,x+2,-7-roundi(4*wave),3,1,ACTIVE,shine,blur,alpha)
                stripe(out,x,-5,7,3,blend(shine,WHITE,wave),shine,blur,alpha)
        if lit:
            stripe(out,x,-7,7,5,ACTIVE)
            stripe(out,x+1,-10,5,1,light)
            stripe(out,x+2,-9,3,1,light)
            stripe(out,x+3,-8,1,1,light)
    return out

# 0 底边、1 交接、2 折页。折页尚未落稳时显示图标，但不能接收输入。
static func reveal(t: float, landed: bool):
    var phase := 0 if t<=0.018 else (1 if t<0.94 else 2)
    var icon := clampf((t-0.018)/0.095,0,1)
    return PackedFloat64Array([phase,icon,float(phase==2 and landed)])
