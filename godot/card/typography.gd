extends RefCounted
## 字宽来自像素字体的实际测量。换行、对比列、符文留白及槽位共用此结果。
static func phrase(a: PackedFloat64Array):
    var gutter := a[0]
    var limit := 276.0-gutter
    var widths := PackedFloat64Array()
    var xs := PackedFloat64Array()
    var ys := PackedFloat64Array([33,70,107])
    for i in 3:
        widths.append(minf(limit,a[i+2]))
        xs.append(floorf(160+(gutter-widths[i])*0.5+0.5))
    if a[1]==0:
        for k in 2:
            var size := widths[k]+widths[k+1]
            if size>limit:
                continue
            xs[k] = floorf(160+(gutter-size)*0.5+0.5)
            xs[k+1] = xs[k]+widths[k]
            ys = PackedFloat64Array([50,50,90] if k==0 else [50,90,90])
            break
    var out := PackedFloat64Array()
    for i in 3:
        var gap := a[6+i]
        var n := a[5]
        out.append_array(PackedFloat64Array([xs[i]+gap,ys[i],xs[i]+(n+3)/2,ys[i]-70,n+5,xs[i],widths[i],widths[i]-gap]))
    return out

static func cover(a: PackedFloat64Array):
    var t := a[0]
    var tuck := t if a[1]>0 else 0.0
    var single := a[2]>0 and a[1]==0
    var fade := maxf(0,1-5*tuck)
    var edge := 218.0
    if single:
        edge -= 43*t
    elif a[2]>0:
        edge += maxf(0,a[3]-218)*clampf(t*4,0,1)
    var x := 199.0 if single else 32+167*(1-tuck)**2
    var y := 130-43*t if single else 134-112*tuck*tuck
    var size := 169-37*t if single else (169 if a[4]>0 else 122)-138*tuck
    return PackedFloat64Array([fade,edge,x,y,size,32+31*minf(1,tuck*1.8),36-13*tuck,30-8*tuck])

static func portrait(a: PackedFloat64Array):
    var person := a[0]>0
    var formation := a[1]>0
    var battle := a[2]>0
    var wolf := a[3]>0
    var edge := (128.0 if person else 132.0) if person or formation else a[4]-6
    var size := 87 if person else (94 if formation else (111 if battle else 128))
    var x := 85 if person else (81 if formation and wolf else 80)
    var y := 84 if person else (85 if formation else (98 if battle else 118))
    var fade := edge-13 if person or formation else a[4]-(54 if battle else 33)
    return PackedFloat64Array([edge,size,x,y,fade])

# 小牌到详情只有一套前景，头像、标题、裁切和分界线使用同一时刻。
static func travel(a: PackedFloat64Array):
    var t := a[0]
    var full := a[1]
    var short := a[2]
    var battle := a[3]>0
    var pages := a[4]>0
    var tuck := a[5] if pages else 0.0
    var label := lerpf(198,37 if pages else 205,a[5])
    var height := floorf(lerpf(short*320/144,full,t)+0.5)
    var size := 169-121*tuck
    var clip := lerpf((short-20-(36 if battle else 0))/short,(label+22)/full,t)*height-12
    var x := lerpf(182,199*(1-tuck)+41*tuck,t)
    var y := lerpf(90/short if battle else 110.0/195,(label-size/2+21)/full,t)*height
    var width := lerpf((100 if battle else 118)*320.0/144,size,t)
    var rule := lerpf((139 if battle else 168)/short,(label+21)/full,t)*height
    return PackedFloat64Array([height,clip,x,y,width,rule,lerpf(29,32+42*tuck,t),
        lerpf(26/short,36/full,t)*height,floorf(lerpf(50,30,t)+0.5),lerpf(257,178,t)])

# 单组词条向上收束，多组让出横牌空间。语言内容与着色不参与位置计算。
static func summary(a: PackedFloat64Array):
    var t := a[0]
    if a[1]>0:
        var progress := t*t*(3-2*t)
        return PackedFloat64Array([30-2*progress,299-90*progress,21-2*progress,262,
            30-2*progress,338-99*progress,262,0])
    var q := minf(1,t*1.6)
    var width := clampf(a[2]*16,105,157)
    var y := 294.0 if a[3]>0 else a[4]-134+114*t-(0 if a[5]>0 else 15)*(1-t)
    var sx := 30+(width-10)*q
    return PackedFloat64Array([30-10*q,y,floorf(22-5*t+0.5),260-(260-width)*q,
        sx,y+39*clampf((1-t)*2.5,0,1),minf(251,300-sx),float(t<0.4)])

# Artwork center and side length in the reference face's 144 × 195 space.
static func tool_art(rows:int,footer:bool,portrait:bool):
    var side=100 if rows else 79 if footer else 104
    return Vector3(83 if rows else 74,(150-side*.5 if portrait else 104) if footer else 121,side)

const TOOL_TITLE=Vector4(13,24,22,119)
const TOOL_BADGE=Vector4(13,50,15,117)
