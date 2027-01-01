extends "res://table/ink.gd"
## 冒险者的牌和牌上飘的字。冒险者和守方用同一种牌，站在牌桌上方。
var board
var cards={}
var leaving=[]
var ends={}
var floats=[]
var faces={}

func _init():
    mouse_filter=MOUSE_FILTER_IGNORE

func face(v):
    if v.get("portrait")==null:return null
    var look=JSON.stringify(v.portrait)
    if not faces.has(look):
        var raw=JavaScriptBridge.js_buffer_to_packed_byte_array(board.host.portrait(look))
        if faces.size()>90:faces.clear()
        faces[look]=ImageTexture.create_from_image(Image.create_from_data(48,int(raw.size()/192),false,Image.FORMAT_RGBA8,raw))
    return faces[look]

func sync(live):
    var list=live.visitors.filter(func(v):return not v.captive)
    var area=board.R(board.plan.window)
    var n=list.size()
    var w=minf(minf(area.size.y-6*board.k,146*board.k)/1.34,area.size.x/maxf(1,n*.9+.1))
    var h=w*1.34
    var step=minf(w+10*board.k,(area.size.x-w)/maxf(1,n-1))
    var left=area.get_center().x-(step*(n-1)+w)*.5
    var seen={}
    for i in n:
        var v=list[i]
        seen[v.key]=true
        var fresh=not cards.has(v.key)
        if fresh:
            cards[v.key]=board.Card.new()
            var c=cards[v.key]
            c.ink=board
            c.key=v.key
            c.zone="guest"
            board.layers.seats.add_child(c)
        var c=cards[v.key]
        var r=Rect2(left+i*step,area.end.y-h-2*board.k,w,h)
        if fresh:
            c.put(r,true)
            c.center=Vector2(area.position.x-w*.2,r.get_center().y)
            c.extent=r.size*.6
            c.flip=.05
            c.delay=i*.04
        var hp=clampf(v.hp/maxf(1,v.max),0,1)
        var changed=fresh or c.row.st!=v.st or absf(c.health-hp)>.01 or absf(c.charge-v.charge.p)>.02
        v.face=face(v)
        c.row=v
        c.health=hp
        c.charge=v.charge.p
        c.put(r)
        if changed:c.queue_redraw()
    for key in cards.keys():
        if seen.has(key):continue
        var c=cards[key]
        cards.erase(key)
        var end=ends.get(key,"")
        ends.erase(key)
        c.set_meta("t",0.0)
        c.down=end=="dead"
        c.goal+=Vector2(0,40*board.k) if end=="dead" else Vector2(90*board.k,-30*board.k)
        c.resting=false
        c.queue_redraw()
        leaving.append(c)

func clear():
    for c in cards.values()+leaving:c.queue_free()
    cards.clear()
    leaving.clear()
    floats.clear()
    ends.clear()
    queue_redraw()

func say(key,text,color,wait=0.0,big=false):
    if floats.size()>26:return
    floats.append({"k":key,"t":-wait,"s":text,"c":color,"big":big,"x":randf()-.5})

func step(dt):
    for c in cards.values():c.advance(dt)
    for c in leaving.duplicate():
        var t=c.get_meta("t")+dt*2
        c.set_meta("t",t)
        c.modulate.a=1-t
        c.advance(dt)
        if t>=1:
            leaving.erase(c)
            c.queue_free()
    if floats.is_empty():return
    for f in floats:f.t+=dt
    floats=floats.filter(func(f):return f.t<.95)
    queue_redraw()

func _draw():
    for f in floats:
        var c=board.card_of(f.k)
        if not c or f.t<0:continue
        var px=board.f(38 if f.big else 27)
        var pop=1-pow(1-minf(1,f.t*6),3)
        var wide=ink.art_font.get_string_size(f.s,0,-1,px).x
        var x=clampf(c.center.x-wide*.5+f.x*c.extent.x*.3,2,size.x-wide-2)
        var y=c.center.y-c.extent.y*(.62 if f.big else .1)-(pop*16+f.t*18)*board.k
        word(f.s,x,y,px,Color(f.c,minf(1,(.95-f.t)*4)))
