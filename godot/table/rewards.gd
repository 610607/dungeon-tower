extends RefCounted

const DURATION=.34
var origins={}
var destinations={}
var from_pack=false

func collect(b):
    origins.clear()
    destinations.clear()
    for k in b.loot:
        if b.actors.has(k):origins[k]=b.actors[k].box
    from_pack=false

func release(b):
    origins.clear()
    destinations.clear()
    b.dirty=true

func destination(keys,r):
    for k in origins:
        if k in keys:destinations[k]=r

func fly(b):
    b.use_layer("air",b.view)
    b.hits.clear()
    var t=1-clampf(b.flow.reward_time/DURATION,0,1)
    var f=1-pow(1-t,5)
    var edge=Rect2(b.body.get_center().x-32,b.body.end.y-60,64,87)
    for k in origins:
        if not b.model.cards.has(k):continue
        var end=destinations.get(k,edge)
        var r=Rect2(origins[k].position.lerp(end.position,f),origins[k].size.lerp(end.size,f))
        r.position.y-=sin(f*PI)*6
        b.tile(k,r,"returning")
        var actor=b.actors[k]
        actor.box=r
        actor.moving=false
        actor.velocity=Vector4.ZERO
        actor.modulate.a=1-smoothstep(.63,1,t) if not destinations.has(k) else 1.0
    b.hits.clear()

func draw(b):
    if from_pack:
        preload("res://table/chest.gd").draw(b)
        return
    var config=b.Layout.loot([b.size.x,b.size.y,b.body.position.y,b.loot.size(),0])
    var count=b.loot.size()
    var cols=clampi(count,1,4)
    var lines=maxi(1,ceili(float(count)/cols))
    var cw=minf(config[4],minf((b.size.x-36)/cols-10,(b.size.y-164)/lines/1.36))
    var gap=12
    var height=(cw*1.36+gap)*lines
    var top=clampf(config[0]+14,60,b.size.y-height-101)
    var center=b.size.x*.5
    var gold=b.GOLD
    b.panel(b.view,"#0c0917e6")
    # Warm rays radiate behind the cards and disappear with the tray.
    var hub=Vector2(center,top+height*.48)
    var strength=smoothstep(0,.45,1.0-b.flow.reward_time)
    for i in 16:
        var a=i*TAU/16
        var radius=minf(218,b.size.x*.56)
        var points=PackedVector2Array([hub,hub+Vector2.from_angle(a)*radius,hub+Vector2.from_angle(a+.15)*radius])
        var clear=Color(gold,0)
        b.layer.commands.append(["draw_polygon",points,PackedColorArray([Color(gold,.105*strength),clear,clear])])
    for side in [-1,1]:
        b.panel(Rect2(center+(53 if side>0 else -119),top-31,66,2),"#c78c4b")
    b.button("","◆  "+b.txt.l.chest.reward+"  ◆",Rect2(center-65,top-52,130,42),gold,20)
    var order=b.loot.duplicate()
    order.sort_custom(func(a,c):return int(b.model.cards[a].rarity>=3)<int(b.model.cards[c].rarity>=3))
    for i in count:
        var k=b.loot[i]
        var line=floori(float(i)/cols)
        var x=center+(i%cols-(mini(cols,count-line*cols)-1)*.5)*(cw+gap)-cw*.5
        var y=top+line*(cw*1.36+gap)+config[7+i*2]
        var fresh=not b.actors.has(k) or b.actors[k].role!="loot"
        b.tile(k,Rect2(x,y,cw,cw*1.36),"loot",1,deg_to_rad(config[6+i*2]))
        if fresh:b.actors[k].deal(Vector2(center+minf(172,center-22),143),i,order.find(k))
    var bottom=top+height+12
    if b.reward!="":b.button("","◆ "+b.reward,Rect2(0,bottom,b.size.x,32),gold,16)
    var rect=Rect2(center-44,bottom+36,88,38)
    b.panel(rect,"#854916")
    b.panel(Rect2(rect.position,Vector2(88,34)),"#eeb866")
    b.panel(Rect2(rect.position+Vector2(3,0),Vector2(82,3)),gold)
    b.button("take",b.txt.t.take,rect,b.NIGHT,16)
