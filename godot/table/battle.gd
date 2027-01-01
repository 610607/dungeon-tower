extends RefCounted
## 同步战场时钟和挂件，不让战斗反馈覆盖焦点卡的形变。
static func sync(b):
    var f=b.flow
    var hidden=b.focus.size() or f.states.loot!="idle"
    if hidden:
        if f.states.gauges!="hidden":f.send("gauges","hide")
        return
    if f.states.gauges=="hidden":f.send("gauges","show")
    if f.states.battle=="running" and f.states.gauges=="frozen":f.send("gauges","resume")
    if f.states.battle=="paused" and f.states.gauges=="live":f.send("gauges","freeze")

static func play(b,events):
    if b.flow.states.gauges!="live" or b.drag!="":return
    for e in events:
        var visitor=b.actors.get("visitor:"+str(int(e.get("vid",0))))
        var station
        if e.has("uid"):
            for kind in ["mob","boss","item"]:
                station=b.actors.get(kind+":"+str(int(e.uid)))
                if station:break
        match e.type:
            "mob_atk","boss_atk","boss_skill","pulse":
                if station:station.strike(-1)
            "v_atk":
                if visitor:visitor.strike(1)
                if station:station.impact(1)
            "hit":
                if visitor:visitor.impact(-1)
                if station and e.get("src")=="item":station.strike(-1)
            "vskill":
                if visitor and e.id=="heal":visitor.heal=.5

static func meter(canvas,u,y,value,c):
    canvas.draw_rect(Rect2(10*u,y*u,124*u,7*u),preload("res://table/ink.gd").NIGHT)
    canvas.draw_rect(Rect2(11*u,(y+1)*u,roundf(122*clampf(value,0,1))*u,5*u),c)

static func gauges(tile,canvas):
    var b=tile.ink
    var row=tile.row
    var w=tile.size.x
    var h=tile.size.y
    var key=tile.key
    var health=b.live.units.get(key)
    var person=row.kind=="visitor" and not row.captive
    var bar=row.charge if person else b.live.meters.get(key)
    var tags=row.st if person else health[3] if health else []
    var pose=b.Layout.station([195,float(person),float(not person),tags.size()])
    var u=w/144
    if person:meter(canvas,u,pose[0],row.sp/maxf(1,row.limit),Color("#91b4ff"))
    if bar and bar.get("fall",false):
        meter(canvas,u,pose[1],bar.revive,Color("#aba0cc"))
        canvas.draw_rect(Rect2(8*u,8*u,128*u,(pose[3]-10)*u),Color("#0f0d1c99"))
        # 图标也按整数倍放大。
        var dots=maxf(1,roundf(22*u*b.density/11))/b.density
        canvas.draw_texture_rect(b.images.skull,Rect2(b.snap(Vector2(12,pose[3]+4)*u),Vector2(11,8)*dots),false)
        return
    if health and row.get("stats"):
        meter(canvas,u,pose[1],health[0]/maxf(1,row.stats.hp),Color("#76d78e"))
    elif person:meter(canvas,u,pose[1],row.hp/maxf(1,row.max),Color("#76d78e"))
    if bar and bar.p>0:meter(canvas,u,pose[2],bar.p,Color(bar.ink))
    for i in tags.size():
        var at=4+5*i
        canvas.sprite(tags[i],0,Rect2(pose[at]*u,pose[at+3]*u,pose[at+2]*u,pose[at+2]*u))
    if tile.heal>0:
        var a=tile.heal*2
        for i in 3:
            var p=Vector2(w*(.25+i*.25),h*(.1+.64*a)+sin(8*a+i)*6)
            var tint=Color(.5,1,.72,sin(a*PI))
            canvas.draw_rect(Rect2(p-Vector2(1,4),Vector2(2,8)),tint)
            canvas.draw_rect(Rect2(p-Vector2(4,1),Vector2(8,2)),tint)

# 战位上只放得下三四个字。
static func short_count(n):
    return str(n) if n<1000 else str(n/1000)+"k" if n<1000000 else str(n/1000000)+"M"

# Ordinary card visuals, dedicated actions. Keep these out of the drag and collection routes.
static func tool_rows(b):
    var running=b.flow.states.battle=="running"
    return [
        {"id":"pause","kind":"reference","name":b.txt.l.encounter.pause if running else b.txt.l.fight,
            "badge":short_count(int(b.live.kills)) if running else "▶","edge":"#ff9274" if running else "#83c9fa",
            "art":int(b.host.skeleton),"sheet":"portraits"},
        {"id":"pack","kind":"reference","name":b.txt.l.box,"badge":"","amount":b.live.packs,
            "edge":"#ffd078" if b.live.packs>0 else "#b5a3ce","art":int(b.host.boxIndex),"sheet":"treasury"}]

static func tools(b,x,ratio):
    var cards=tool_rows(b)
    for i in cards.size():
        var row=cards[i]
        var key="tool:"+row.id
        b.model.cards[key]=row
        var rect=Rect2(x+347.78125*ratio,40+(18.59375+i*61.328125)*ratio,39.296875*ratio,53.328125*ratio)
        b.tile(key,rect,"tool")
        b.hits[-1]={"id":row.id,"rect":rect}
