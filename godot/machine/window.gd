extends "res://table/ink.gd"
## 观察窗。冒险者在左，本层单位在右，伤害和反应名在这里出现。
var board
var guests={}
var lunge={}
var floats=[]
var faces={}
var dirty=0.0

func _init():
    mouse_filter=MOUSE_FILTER_IGNORE
    clip_contents=true

func face(v):
    var look=JSON.stringify(v.portrait)
    if not faces.has(look):
        var raw=JavaScriptBridge.js_buffer_to_packed_byte_array(board.host.portrait(look))
        if faces.size()>90:faces.clear()
        faces[look]=ImageTexture.create_from_image(Image.create_from_data(48,int(raw.size()/192),false,Image.FORMAT_RGBA8,raw))
    return faces[look]

func sync(live):
    var n=0
    var seen={}
    for v in live.visitors:
        if v.captive:continue
        seen[v.uid]=true
        if not guests.has(v.uid):guests[v.uid]={"x":-.15,"a":0.0,"out":false,"hurt":0.0}
        var g=guests[v.uid]
        g.v=v
        var walk=v.charge!=null and v.charge.ink=="#a8dbfa"
        g.to=.47-n*.095-(.06*(1-v.charge.p) if walk else 0.0)
        n+=1
    for id in guests:
        if not seen.has(id):guests[id].out=true

func say(uid,text,color,big=false):
    var g=guests.get(uid)
    if not g or floats.size()>14:return
    floats.append({"x":g.x,"t":0.0,"s":text,"c":color,"big":big,"y":randf()*.1+(.14 if big else 0.0)})

func step(dt):
    for id in guests.keys():
        var g=guests[id]
        g.x=lerpf(g.x,g.to if not g.out else g.x,1-exp(-4*dt))
        g.a=move_toward(g.a,0.0 if g.out else 1.0,dt*3)
        g.hurt=maxf(0,g.hurt-dt*4)
        if g.out and g.a<=0:guests.erase(id)
    for id in lunge.keys():
        lunge[id]-=dt*4
        if lunge[id]<=0:lunge.erase(id)
    for f in floats:f.t+=dt
    floats=floats.filter(func(f):return f.t<.9)
    dirty+=dt
    if dirty>=.033:
        dirty=0
        queue_redraw()

func _draw():
    var w=size.x
    var h=size.y
    var line=h*.93
    var s=minf(h*.68,w*.15)
    var floor_=board.model.floors[board.fi]
    var i=0
    for spec in [["boss",floor_.boss],["mob",floor_.mob]]:
        for uid in spec[1]:
            if uid==null:continue
            var key=spec[0]+":"+str(int(uid))
            var row=board.model.cards.get(key)
            var c=board.seat_cards.get(key)
            if not row:continue
            var boss=spec[0]=="boss"
            var e=s*(1.3 if boss else .82)
            var x=w*.86 if boss else w*(.72-.075*i)
            if not boss:i+=1
            x-=sin(clampf(lunge.get(key,0),0,1)*PI)*w*.05
            var dead=c and c.down
            if dead:draw_texture_rect(ink.images.skull,Rect2(x-s*.16,line-s*.26,s*.32,s*.23),false,Color(1,1,1,.7))
            else:sprite("portraits",row.art,Rect2(x-e*.5,line-e,e,e),true)
    var ids=guests.keys()
    for id in ids:
        var g=guests[id]
        if not g.has("v"):continue
        var v=g.v
        var x=g.x*w+sin(clampf(lunge.get("v"+str(id),0),0,1)*PI)*w*.04
        var bob=absf(sin(Time.get_ticks_msec()*.008+id))*s*.05 if absf(g.to-g.x)>.01 else 0.0
        if v.portrait==null:
            sprite("faces48",v.art,Rect2(x-s*.5,line-s-bob,s,s),false,g.a)
        var tex=face(v) if v.portrait!=null else null
        var tint=Color(1,1-g.hurt*.6,1-g.hurt*.6,g.a)
        var tall=s*(tex.get_height()/48.0 if tex else 1.0)
        if tex:draw_texture_rect(tex,Rect2(x-s*.5,line-tall-bob,s,tall),false,tint)
        var b=Rect2(x-s*.3,line+h*.015,s*.6,maxf(3,h*.022))
        draw_rect(b.grow(1),NIGHT)
        draw_rect(Rect2(b.position,Vector2(b.size.x*clampf(v.hp/maxf(1,v.max),0,1),b.size.y)),Color("#76d78e",g.a))
        var at=x-v.st.size()*s*.09
        for id2 in v.st:
            sprite(id2,0,Rect2(at,line-tall-s*.2,s*.18,s*.18),false,g.a)
            at+=s*.18
    for f in floats:
        var px=maxi(12,roundi(h*(.17 if f.big else .11)/12)*12)
        var pop=1-pow(1-minf(1,f.t*6),3)
        var y=h*(.42-f.y)-pop*h*.12-f.t*h*.05
        var wide=ink.art_font.get_string_size(f.s,0,-1,px).x
        word(f.s,clampf(f.x*w-wide*.5,2,w-wide-2),y,px,Color(f.c,minf(1,(.9-f.t)*4)))
