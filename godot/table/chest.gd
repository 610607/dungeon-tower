extends RefCounted
## One clock per existing card. No timers here can grant, collect or open a pack.
const Timing=preload("res://table/dock_motion.gd")
const Layout=preload("res://card/layout.gd")

static func eased_time(t):
    return Timing.sample_curve(t,.22,.72,.26,1)

static func pose(age,lead,flip,reveal,big):
    var flight=eased_time((age-lead)/.365)
    var offset=Vector2.ZERO
    var lift=0.
    var width=1.
    var zoom=1.
    var angle=0.
    var light=1.
    var front=age>=flip+.105
    if flight<.27:
        var u=flight/.27
        offset=Vector2.ONE.lerp(Vector2(.73,.79),u)
        lift=-32*u
        zoom=lerpf(.22,.64,u)
        angle=lerpf(-14,-7,u)
    elif flight<.8:
        var u=(flight-.27)/.53
        offset=Vector2(.73,.79)*(1-u)
        lift=lerpf(-32,-7,u)
        zoom=lerpf(.64,1.04,u)
        angle=-7*(1-u)
    elif flight<1:
        var u=(flight-.8)/.2
        lift=-7*(1-u)
        zoom=lerpf(1.04,1,u)
    elif not front:
        var u=eased_time((age-flip)/.105)
        width=lerpf(1,.015,u)
        lift=-7*u
    else:
        var u=eased_time((age-flip-.105)/reveal)
        var up=minf(1,u/.58)
        var down=maxf(0,(u-.58)/.42)
        zoom=1+(.14 if big else .065)*(up-down)
        width=lerpf(.015,1,up)
        lift=-7-2*up+9*down
        light=1.9-.72*up-.18*down
    return [offset,lift,Vector2(width*zoom,zoom),deg_to_rad(angle),minf(1,flight/.27),front,light]

static func advance(tile):
    var state=pose(tile.age,tile.lead,tile.flip_at,tile.reveal,tile.big_prize)
    var goal=tile.goal
    var center=goal.get_center()
    center+=(tile.source-center)*state[0]+Vector2.DOWN*state[1]
    tile.turn=0 if state[5] else 1
    tile.visible=tile.age>=tile.lead
    tile.modulate=Color(state[6],state[6],state[6],state[4])
    tile.size=goal.size
    tile.pivot_offset=goal.size*.5
    tile.position=center-tile.pivot_offset-tile.get_parent().position
    tile.rotation=tile.tilt+state[3]
    tile.scale=state[2]
    tile.box=Rect2(center-goal.size*tile.scale*.5,goal.size*tile.scale)

static func geometry(view,field,count,tally):
    var cfg=Layout.loot([view.x,view.y,field,count,0])
    var cols=clampi(count,1,4)
    var lines=ceili(float(count)/cols)
    var fan=cfg[5]>0
    var gap=13 if fan else 10
    var pad=21 if fan else 18
    var base=cfg[0]+15+19*1.35
    var room=cfg[2]-15-19*1.35-38-12-(31.6 if tally else 0)
    var ratio=195./144
    var fixed=pad+(27 if fan else 21)+gap*maxi(0,lines-1)
    var w=minf(cfg[4],maxf(1,(room-fixed)/maxi(1,lines)/ratio))
    var cards=[]
    for i in count:
        var line=floori(float(i)/cols)
        var x=view.x*.5+(i%cols-(mini(cols,count-line*cols)-1)*.5)*(w+gap)-w*.5
        var y=base+pad+line*(w*ratio+gap)+cfg[7+i*2]
        cards.append([Rect2(x,y,w,w*ratio),deg_to_rad(cfg[6+i*2])])
    var bottom=base+(fixed+lines*w*ratio if count else 0)
    var nav=bottom+((31.6 if count else 97) if tally else 0)
    return {"top":cfg[0],"width":cfg[1],"cards":cards,"bottom":bottom,"nav":nav}

static func polygon(b,points,color):
    b.layer.commands.append(["draw_polygon",PackedVector2Array(points),PackedColorArray([Color(color)])])

static func backdrop(b,layout):
    var height=layout.nav+50-layout.top
    var start=layout.top
    var stops=[[0,"#100e1af5"],[.68,"#110e1bf7"],[.84,"#110e1be6"],[1,"#110e1b00"]]
    for i in 3:
        var low=stops[i]
        var high=stops[i+1]
        var strip=Rect2(0,start+low[0]*(height+48),b.size.x,(high[0]-low[0])*(height+48))
        b.layer.commands.append(["wash",strip,Color(low[1]),Color(high[1])])
    var center=Vector2(b.size.x*.5,start+height*.5)
    var radius=Vector2(layout.width,height)*.5
    b.layer.commands.append(["draw_texture_rect",b.sky.pool,Rect2(center-radius,2*radius),false,Color("#da773946")])
    for i in 19:
        var angle=deg_to_rad(8+i*19-90)
        var points=PackedVector2Array([center,center+Vector2.from_angle(angle)*radius,center+Vector2.from_angle(angle+.076)*radius])
        b.layer.commands.append(["draw_polygon",points,PackedColorArray([Color("#ffbf4822"),Color("#ffbf4800"),Color("#ffbf4800")])])
    var title=Vector2(center.x,start+28)
    b.button("",b.txt.l.chest.reward,Rect2(title-Vector2(40,14),Vector2(80,28)),Color("#ffe4a5"),19)
    for side in [-1,1]:
        var p=title+Vector2(52*side,0)
        var q=p+Vector2(64*side,0)
        var d=Vector2.DOWN
        b.layer.commands.append(["draw_polygon",PackedVector2Array([p-d,p+d,q+d,q-d]),PackedColorArray([Color("#fff6b8"),Color("#fff6b8"),Color("#f9b95400"),Color("#f9b95400")])])
        polygon(b,[p+Vector2.UP*5,p+Vector2.RIGHT*6,p+d*5,p+Vector2.LEFT*6],"#ffda84")

static func actions(b,layout,again):
    var center=b.size.x*.5
    if b.reward!="":
        var opacity=.4 if b.flow.states.loot=="revealing" else 1.0
        var width=minf(layout.width-28,b.art_font.get_string_size(b.reward.strip_edges(),0,-1,16).x)
        var y=(layout.nav+layout.bottom-10)*.5
        var gem=Vector2(center-width*.5-8,y)
        polygon(b,[gem+Vector2.UP*6,gem+Vector2.RIGHT*6,gem+Vector2.DOWN*6,gem+Vector2.LEFT*6],Color(Color("#ffd47e"),opacity))
        b.button("",b.reward.strip_edges(),Rect2(center-width*.5+5,y-11,width+6,22),Color(Color("#ffdf91"),opacity),16)
    var x=center+(-1 if again else -44)
    var y=layout.nav
    if again:b.button("again",b.txt.l.chest.again,Rect2(x-86,y,80,38),Color("#efcb91"),15)
    var p=Vector2(x,y)
    var corners=[]
    for v in [Vector2(5,0),Vector2(83,0),Vector2(88,5),Vector2(88,33),Vector2(83,38),Vector2(5,38),Vector2(0,33),Vector2(0,5)]:corners.append(p+v)
    polygon(b,corners,"#ecb868")
    b.panel(Rect2(x+5,y,78,3),"#ffe5a0")
    b.panel(Rect2(x+5,y+34,78,4),"#a56939")
    b.button("take",b.txt.t.take,Rect2(x,y,88,38),Color("#301d26"),15)

static func draw(b):
    var source=b.actors.get("tool:pack")
    var field=b.body.position.y-(0 if b.collapsed else 45)
    var layout=geometry(b.size,field,b.loot.size(),b.reward!="")
    backdrop(b,layout)
    var order=[]
    for bright in [false,true]:
        for k in b.loot:
            if (b.model.cards[k].rarity>=3)==bright:order.append(k)
    for i in b.loot.size():
        var k=b.loot[i]
        var card=layout.cards[i]
        var fresh=not b.actors.has(k) or b.actors[k].role!="loot"
        b.tile(k,card[0],"loot",1,card[1])
        if fresh:
            var origin=source.box.get_center() if source and not b.collapsed else card[0].get_center()+Vector2.UP*75
            b.actors[k].deal(origin,i,order.find(k))
    actions(b,layout,b.live.packs>0)

# Opaque backs conceal the art and rarity until the narrowest point of the flip.
static func back(tile,r):
    var gold=Color("#d9a55b")
    tile.draw_rect(r,gold)
    tile.draw_rect(r.grow(-2),Color("#171527"))
    tile.draw_rect(r.grow(-5),Color("#946239"))
    var inner=r.grow(-6)
    tile.draw_rect(inner,Color("#281f36"))
    var step=8*sqrt(2.)
    var offset=-inner.size.y
    while offset<inner.size.x:
        var start=Vector2(maxf(offset,0),maxf(-offset,0))
        var span=minf(inner.size.x-start.x,inner.size.y-start.y)
        if span>2:
            tile.draw_line(inner.position+start+Vector2.ONE,inner.position+start+Vector2.ONE*(span-1),Color("#312842"),4)
        offset+=step
    var p=r.get_center()
    var radius=r.size.x*.35/sqrt(2.)
    for ring in [radius+5,radius]:
        tile.draw_polyline([p+Vector2.UP*ring,p+Vector2.RIGHT*ring,p+Vector2.DOWN*ring,p+Vector2.LEFT*ring,p+Vector2.UP*ring],
            gold if ring==radius else Color("#976946"),1,true)
    var star=PackedVector2Array()
    for i in 4:
        var a=Vector2.from_angle(i*PI*.5)*minf(16,radius*.6)
        var b=a.rotated(PI*.5)
        for j in 6:
            star.append(p+a.bezier_interpolate(a*.38,b*.38,b,j/6.))
    tile.draw_colored_polygon(star,Color("#ffe3a0"))

static func flash(tile):
    var t=eased_time((tile.age-tile.flip_at-.105)/(.505 if tile.big_prize else .32))
    if t<=0 or t>=1:return
    var side=105*lerpf(.45,1.6,t)
    var center=tile.size*.5
    var radius=Vector2.ONE*side*.5
    tile.draw_texture_rect(tile.ink.sky.pool,Rect2(center-radius,radius*2),false,Color(1,.976,.82,.94*(1-t)))
