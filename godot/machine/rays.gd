extends Control
## 反应的光线。每条连着两张牌，按事实记录里的先后点亮，牌动了光线跟着动。
var board
var rays=[]
var marks=[]
var clock=0.0
const TRAVEL=.15
const HOLD=.22
const FADE=.38

func _init():
    mouse_filter=MOUSE_FILTER_IGNORE

func send(from,to,color,wait,width=1.0,arrive=null):
    if rays.size()>=40:return
    rays.append({"a":from,"b":to,"c":color,"t":-wait,"w":width,"end":arrive,"bend":(.10+.05*(hash(from+to)%4))*(1 if hash(to+from)%2 else -1)})

func mark(key,color,size_=1.0):
    marks.append({"k":key,"c":color,"t":0.0,"s":size_})

func clear():
    rays.clear()
    marks.clear()
    queue_redraw()

func step(dt):
    clock+=dt
    if rays.is_empty() and marks.is_empty():return
    for q in rays:
        var old=q.t
        q.t+=dt
        if old<TRAVEL and q.t>=TRAVEL and q.end:q.end.call()
    for m in marks:m.t+=dt*2.4
    rays=rays.filter(func(q):return q.t<TRAVEL+HOLD+FADE and board.card_of(q.a) and board.card_of(q.b))
    marks=marks.filter(func(m):return m.t<1 and board.card_of(m.k))
    queue_redraw()

# 从牌边出发，不从牌心出发，牌面不被光线盖住。
static func rim(c,toward):
    var d=toward-c.center
    if d.length()<1:return c.center
    var h=c.extent*.5
    return c.center+d*minf(1,minf(h.x/maxf(absf(d.x),.01),h.y/maxf(absf(d.y),.01)))

func _draw():
    var s=maxf(1,roundf(board.k*5))
    for q in rays:
        if q.t<0:continue
        var ca=board.card_of(q.a)
        var cb=board.card_of(q.b)
        var a=rim(ca,cb.center)
        var b=rim(cb,ca.center)
        var d=b-a
        var m=(a+b)*.5+d.orthogonal()*q.bend
        var head=clampf(q.t/TRAVEL,0,1)
        var fade=clampf((TRAVEL+HOLD+FADE-q.t)/FADE,0,1)
        var n=clampi(int(d.length()/s),6,130)
        var soft=PackedVector2Array()
        var last=a
        var z=Vector2(s,s)*(1 if q.w<1 else 2 if q.w>1.2 else 1.5)
        for i in int(n*head)+1:
            var t=float(i)/n
            var p=a.lerp(m,t).lerp(m.lerp(b,t),t)
            if i%8==0:soft.append(p)
            last=(p/s).round()*s
            # 光线由像素块排成，亮点沿线往前走。
            var hot=fposmod(t*n*.12-clock*9,1)
            draw_rect(Rect2(last-z*.5,z),Color(q.c.lightened(.55 if hot<.25 else .1),fade*(1.0 if hot<.25 else .8)*(.6 if q.w<1 else 1.0)))
        soft.append(last)
        if soft.size()>1:draw_polyline(soft,Color(q.c,.22*fade*minf(1,q.w)),s*5*q.w)
        if q.t<TRAVEL:
            draw_rect(Rect2(last-Vector2(s,s)*2.5*q.w,Vector2(s,s)*5*q.w),Color(q.c,.6))
            draw_rect(Rect2(last-Vector2(s,s)*1.2,Vector2(s,s)*2.4),Color.WHITE)
        else:
            draw_rect(Rect2(b-Vector2(s,s)*2*fade,Vector2(s,s)*4*fade),Color(q.c.lightened(.5),fade))
    for m in marks:
        var c=board.card_of(m.k)
        var z=c.extent*(1+.28*m.t*m.s)
        draw_rect(Rect2(c.center-z*.5,z),Color(m.c,(1-m.t)*.9),false,s*2)
        draw_rect(Rect2(c.center-c.extent*.5,c.extent),Color(m.c,(1-m.t)*.22))
