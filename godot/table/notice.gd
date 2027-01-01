extends RefCounted
## 整塔计数只消费新增部分。冷却期间的事件不排队，也不抢卡牌焦点。
const FADE=0.18
var seen=-1
var since=INF
var duration=0.0
var phase="idle"
var alpha=0.0

func reset(count=-1):
    seen=count
    since=INF
    phase="idle"
    alpha=0.0

func step(count,dt,characters):
    var previous=alpha
    since+=dt
    if count>seen and seen>=0 and since>60:
        since=0.0
        duration=minf(5.0,2.2+maxi(0,characters-10)*.12)
    seen=count
    if since<FADE:
        phase="enter"
        alpha=since/FADE
    elif since<duration:
        phase="hold"
        alpha=1.0
    elif since<duration+FADE:
        phase="exit"
        alpha=1.0-(since-duration)/FADE
    else:
        phase="idle"
        alpha=0.0
    return alpha!=previous

func draw(b):
    var layer=b.layers.notice
    layer.modulate.a=alpha
    layer.visible=alpha>0 and b.focus.is_empty() and b.tab not in ["hunt","report","tree"]
    if not layer.visible:return
    var width=minf(480,b.size.x-24)
    var box=Rect2((b.size.x-width)*.5,b.size.y-148,width,28)
    if b.size.x>980:box.position.y=8
    if layer.position==box.position and layer.size==box.size+Vector2(0,4) and layer.commands.size():return
    b.use_layer("notice",Rect2(box.position,box.size+Vector2(0,4)))
    b.panel(Rect2(Vector2(0,4),box.size),"#00000073")
    b.panel(Rect2(Vector2.ZERO,box.size),"#0b141d")
    layer.commands.append(["word",b.txt.chainFull,12,7,12,b.WHITE,width-24,true])
