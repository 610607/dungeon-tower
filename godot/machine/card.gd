extends "res://table/ink.gd"
## 机台上的一张牌。位置、大小、倾斜走弹簧，画面只在内容变了时重画。
var key=""
var row={}
var zone=""
var count=1
var center=Vector2.ZERO
var extent=Vector2(10,10)
var goal=Vector2.ZERO
var want=Vector2(10,10)
var speed=Vector2.ZERO
var grow=Vector2.ZERO
var tilt=0.0
var lean=0.0
var held=false
var resting=false
var health=-1.0
var charge=0.0
var down=false
var revive=0.0
var flash=0.0
var glow=Color.TRANSPARENT
var back=false
var flip=1.0
var delay=0.0
var shake=0.0
var hurt=0.0
var kick=Vector2.ZERO

func _init():
    mouse_filter=MOUSE_FILTER_IGNORE

func put(rect,jump=false):
    goal=rect.get_center()
    want=rect.size
    resting=false
    if jump:
        center=goal
        extent=want
        speed=Vector2.ZERO
        grow=Vector2.ZERO
        pose()

func pose():
    var s=extent.round()
    if size!=s:
        size=s
        queue_redraw()
    pivot_offset=s*.5
    position=(center-s*.5).round() if resting else center-s*.5
    rotation=lean
    scale=Vector2(maxf(.02,absf(flip)),1)*(1.0+flash*.06)
    if shake>0:position.x+=sin(shake*80)*shake*18
    if kick!=Vector2.ZERO:position+=kick
    if hurt>0:position.x+=sin(hurt*40)*hurt*size.x*.05

func advance(dt):
    if delay>0:
        delay-=dt
        return
    if flash>0:
        flash=maxf(0,flash-dt*2.6)
        queue_redraw()
    if hurt>0:
        hurt=maxf(0,hurt-dt*4)
        resting=false
        queue_redraw()
    if kick!=Vector2.ZERO:
        kick=kick*exp(-9*dt)
        if kick.length()<.5:kick=Vector2.ZERO
        resting=false
    if shake>0:
        shake=maxf(0,shake-dt)
        resting=false
    if back:
        flip-=dt*7
        resting=false
        if flip<=0:
            back=false
            queue_redraw()
    elif flip<1:
        flip=minf(1,flip+dt*6)
        resting=false
    if resting:
        if flash>0:pose()
        return
    dt=minf(dt,.033)
    var stiff=900.0 if held else 260.0
    var drag=44.0 if held else 23.0
    for i in 2:
        speed+=((goal-center)*stiff-speed*drag)*dt*.5
        center+=speed*dt*.5
        grow+=((want-extent)*320-grow*27)*dt*.5
        extent+=grow*dt*.5
    var aim=clampf(speed.x*.00022,-.28,.28) if held else tilt
    lean=lerpf(lean,aim,1-exp(-14*dt))
    if not held and flip>=1 and shake<=0 and hurt<=0 and kick==Vector2.ZERO and center.distance_to(goal)<.4 and speed.length()<6 and extent.distance_to(want)<.5 and absf(lean-tilt)<.003:
        center=goal
        extent=want
        lean=tilt
        speed=Vector2.ZERO
        grow=Vector2.ZERO
        resting=true
    pose()

# 像素字只用 12 的整数倍，避免缺笔画。
static func px(n):
    return maxi(12,roundi(n/12.0)*12)

func _draw():
    var w=size.x
    var h=size.y
    if w<8:return
    var u=w/112.0
    var t=maxf(1,roundf(1.6*u))
    var edge=Color(RARE[clampi(int(row.get("rarity",0)),0,5)])
    if held or zone=="prize" or zone=="inspect":draw_rect(Rect2(t*3,t*5,w,h),Color(0,0,0,.45))
    draw_rect(Rect2(0,t*2,w,h-t*4),NIGHT)
    draw_rect(Rect2(t*2,0,w-t*4,h),NIGHT)
    if back:
        wash(Rect2(t*2,t*2,w-t*4,h-t*4),Color("#4a2340"),Color("#1f1228"))
        draw_rect(Rect2(t*3,t*3,w-t*6,h-t*6),GOLD.darkened(.25),false,t)
        draw_set_transform(Vector2(w,h)*.5,PI/4)
        draw_rect(Rect2(-w*.16,-w*.16,w*.32,w*.32),GOLD,false,t*2)
        draw_rect(Rect2(-w*.07,-w*.07,w*.14,w*.14),edge)
        draw_set_transform(Vector2.ZERO)
        return
    var ground=Color(row.get("light","")) if str(row.get("light","")).begins_with("#") else edge
    if row.kind=="visitor":ground=Color("#5a86c8")
    if row.get("glow")!=null and row.kind=="glyph":ground=rune_color(row)
    wash(Rect2(t*2,t*2,w-t*4,h*.72),Color("#1b1730"),ground.darkened(.55))
    wash(Rect2(t*2,h*.72,w-t*4,h*.28-t*2),ground.darkened(.72),Color("#100d1c"))
    var side=minf(w-t*6,h*.66)
    var place=Rect2((w-side)*.5,h*.3,side,side)
    var dim=.38 if down else 1.0
    match row.kind:
        "mob","boss":sprite("portraits",row.get("art",0),place,true,dim)
        "visitor":
            if row.get("face"):
                var tall=side*row.face.get_height()/48.0
                draw_texture_rect(row.face,Rect2(place.position.x,place.end.y-tall,side,tall),false,Color(1,1,1,dim))
            else:sprite("faces48",row.get("art",0),place,false,dim)
        "item":sprite("treasury",row.get("art",0),Rect2(w*.5-side*.44,h*.3,side*.88,side*.88),false,dim)
        "glyph":sprite(row.effect,0,Rect2(w*.5-side*.3,h*.38,side*.6,side*.6))
    wash(Rect2(t*2,t*2,w-t*4,h*.3),Color("#100d1cee"),Color("#100d1c00"))
    draw_rect(Rect2(t,t,w-t*2,h-t*2),edge.darkened(.25),false,t)
    for p in [Vector2(0,0),Vector2(1,0),Vector2(0,1),Vector2(1,1)]:
        var c=Vector2(p.x*(w-t*7),p.y*(h-t*7))
        draw_rect(Rect2(c,Vector2(t*7,t*7)),Color(NIGHT,0))
        draw_rect(Rect2(c.x,p.y*(h-t*2),t*7,t*2),GOLD)
        draw_rect(Rect2(p.x*(w-t*2),c.y,t*2,t*7),GOLD)
    var f=px(25*u)
    word(row.name,t*5,t*4,f,WHITE,w-t*10)
    var low=ink.txt.rar[clampi(int(row.get("rarity",0)),0,5)] if row.kind=="glyph" else str(int(row.get("level",0)))
    if w>=60:word(low,t*5,t*4+f+t*2,px(25*u) if w<150 else px(18*u),edge if row.kind=="glyph" else GOLD,w*.5)
    var y=h-t*5
    if health>=0 or charge>0:
        y-=t*4
        if row.kind!="item":
            draw_rect(Rect2(t*5,y-t*5,w-t*10,t*4),NIGHT)
            draw_rect(Rect2(t*6,y-t*4,(w-t*12)*clampf(revive if down else health,0,1),t*2),Color("#aba0cc") if down else Color("#76d78e"))
        draw_rect(Rect2(t*5,y,w-t*10,t*3),NIGHT)
        draw_rect(Rect2(t*6,y+t*.5,(w-t*12)*clampf(charge,0,1),t*2),Color("#ffd376"))
        if row.has("st"):
            var z=minf(20*u,(w-t*10)/maxi(1,row.st.size()))
            for i in row.st.size():sprite(row.st[i],0,Rect2(t*5+i*z,y-t*7-z,z,z))
    elif row.has("rim"):
        var at=t*6
        for line in row.rim:
            for c in line:
                if c==-2:continue
                draw_rect(Rect2(at,y-t*3,t*4,t*4),NIGHT)
                draw_rect(Rect2(at+t*.5,y-t*2.5,t*3,t*3),Color("#584c66") if c==-1 else Color.hex((int(c)<<8)|255))
                at+=t*5
            at+=t*3
    if down:sprite_skull(u)
    if count>1:
        var n="×"+str(count)
        var b=px(15*u)
        var wide=ink.art_font.get_string_size(n,0,-1,b).x+t*6
        draw_rect(Rect2(w-wide-t*3,h-b-t*8,wide,b+t*4),GOLD)
        draw_rect(Rect2(w-wide-t*2,h-b-t*7,wide-t*2,b+t*2),NIGHT)
        word(n,w-wide,h-b-t*6,b,GOLD)
    if row.get("locked",false):word("◆",w-t*12,t*4,px(14*u),GOLD)
    if flash>0:draw_rect(Rect2(0,0,w,h),Color(1,.72,.3,flash*.34))
    if hurt>0:draw_rect(Rect2(0,0,w,h),Color(1,.25,.2,hurt*.4))
    if held:draw_rect(Rect2(0,0,w,h),GOLD,false,t*2)
    elif glow.a>0:draw_rect(Rect2(0,0,w,h),glow,false,t*3)

func sprite_skull(u):
    draw_texture_rect(ink.images.skull,Rect2(size.x*.5-18*u,size.y*.48,36*u,26*u),false)
