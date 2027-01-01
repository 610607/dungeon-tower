extends Control
## 石槽里的亮光。每条脉冲沿折线跑一遍，跑到头时通知终点。
var board
var pulses=[]
const SPAN=.34

func _init():
    mouse_filter=MOUSE_FILTER_IGNORE
    material=CanvasItemMaterial.new()
    material.blend_mode=CanvasItemMaterial.BLEND_MODE_ADD

func send(points,color,wait=0.0,arrive=null):
    if pulses.size()>=10 or points.size()<2:return
    var total=0.0
    for i in points.size()-1:total+=points[i].distance_to(points[i+1])
    pulses.append({"p":points,"c":color,"t":-wait,"n":total,"end":arrive})

func step(dt):
    if pulses.is_empty():return
    for q in pulses:
        var old=q.t
        q.t+=dt
        if old<SPAN and q.t>=SPAN and q.end:q.end.call()
    pulses=pulses.filter(func(q):return q.t<SPAN+.75)
    queue_redraw()

func _draw():
    var s=maxf(2,roundf(board.k*7))
    for q in pulses:
        if q.t<0:continue
        var head=q.n*minf(1,q.t/SPAN)
        var fade=clampf((SPAN+.75-q.t)/.6,0,1)
        var run=0.0
        var gap=s*2.0
        var next=0.0
        for i in q.p.size()-1:
            var a=q.p[i]
            var b=q.p[i+1]
            var n=a.distance_to(b)
            var dir=(b-a)/maxf(n,1)
            while next<run+n and next<head:
                var c=(a+dir*(next-run)).round()
                var hot=clampf(1-(head-next)/(s*26),.3,1)
                draw_rect(Rect2(c-Vector2(s,s)*1.5,Vector2(s,s)*3),Color(q.c,.16*hot*fade))
                draw_rect(Rect2(c-Vector2(s,s)*.5,Vector2(s,s)),Color(q.c.lightened(.35*hot),hot*fade))
                next+=gap
            run+=n
        if q.t<SPAN:
            var left=head
            for i in q.p.size()-1:
                var n=q.p[i].distance_to(q.p[i+1])
                if left<=n:
                    var c=q.p[i].lerp(q.p[i+1],left/maxf(n,1))
                    draw_circle(c,s*3,Color(q.c,.35))
                    draw_circle(c,s*1.3,Color.WHITE)
                    break
                left-=n
