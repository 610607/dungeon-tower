extends "res://table/ink.gd"
## 地下城控制台样机（#343）。功能都是机台上的实物：拉杆换层，抽屉是仓库，炉子分解，压机合成。
const Plan=preload("res://machine/plan.gd")
const Card=preload("res://machine/card.gd")
const KINDS=["mob","item","boss","glyph"]
const EMBER=Color("#ff8a3a")
var host
var txt
var say
var art={}
var plates={}
var model
var live={}
var details={}
var fi=0
var k=1.0
var at=Vector2.ZERO
var plan
var room=Vector2.ZERO
var seat_cards={}
var tray_cards={}
var drawer_cards={}
var shelf_cards={}
var press_cards=[]
var prizes=[]
var inspect
var inspect_key=""
var page=0
var scene=0.0
var in_forge=false
var out=0.0
var opened=false
var peek=false
var kind="mob"
var group=[]
var cells=[]
var scroll=0.0
var limit=0.0
var slide=0.0
var shelf_x=0.0
var shelf_keys=[]
var shelf_limit=0.0
var drag=""
var drag_card
var drag_from=""
var down_at=Vector2.ZERO
var down_zone={}
var moved=false
var touching=false
var down_time=0.0
var pointer=Vector2.ZERO
var elapsed=0.0
var last_source={}
var last_gold=-1.0
var shown_gold=0.0
var dust=0.0
var coins=[]
var lever_angle=0.0
var lever_grab=false
var pull=0.0
var pull_grab=false
var chest_open=0.0
var jar=0.0
var burning=[]
var pending=""
var hot=0.0
var reporting=0.0
var report_open=false
var note=""
var note_time=0.0
var merge_plan={}
var clock=0.0
var layers={}
var window_view=preload("res://machine/window.gd").new()
var wires=preload("res://machine/wires.gd").new()
var glow_tex

class Sheet extends "res://table/ink.gd":
    var paint
    func _init():mouse_filter=MOUSE_FILTER_IGNORE
    func _draw():paint.call(self)

func sheet(id,parent,call):
    var s=Sheet.new()
    s.ink=self
    s.paint=call
    s.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
    parent.add_child(s)
    layers[id]=s
    return s

func _ready():
    Input.use_accumulated_input=true
    set_anchors_preset(PRESET_FULL_RECT)
    host=JavaScriptBridge.get_interface("TowerNative")
    txt=JSON.parse_string(host.labels())
    say=load("res://machine/text.json").data
    prepare(host,txt)
    var store=JavaScriptBridge.get_interface("TowerMachineArt")
    for id in ["table_phone","table_desk","forge_phone","forge_desk","drawer","shelf","lever","open","chest","coins"]:
        var img=Image.new()
        img.load_webp_from_buffer(Marshalls.base64_to_raw(store[id]))
        if id.begins_with("table") or id.begins_with("forge"):plates[id]=img
        elif id in ["drawer","shelf"]:img.generate_mipmaps()
        art[id]=ImageTexture.create_from_image(img)
    var g=GradientTexture2D.new()
    g.fill=GradientTexture2D.FILL_RADIAL
    g.fill_from=Vector2(.5,.5)
    g.fill_to=Vector2(1,.5)
    g.gradient=Gradient.new()
    g.gradient.colors=PackedColorArray([Color.WHITE,Color(1,1,1,0)])
    glow_tex=g
    sheet("table",self,draw_table)
    var t=layers.table
    window_view.board=self
    window_view.ink=self
    t.add_child(window_view)
    sheet("parts",t,draw_parts)
    wires.board=self
    t.add_child(wires)
    sheet("seats",t,func(_s):pass)
    sheet("fx",t,draw_fx)
    sheet("forge",self,draw_forge)
    sheet("fire",layers.forge,draw_fire)
    sheet("burn",layers.forge,func(_s):pass)
    layers.burn.clip_contents=true
    sheet("press",layers.forge,func(_s):pass)
    sheet("shelf",layers.forge,func(_s):pass)
    layers.shelf.clip_contents=true
    sheet("veil",self,func(s):s.draw_rect(Rect2(Vector2.ZERO,room),Color("#07050ccc")))
    sheet("drawer",self,draw_drawer)
    sheet("velvet",layers.drawer,func(_s):pass)
    layers.velvet.clip_contents=true
    sheet("paper",self,draw_report)
    sheet("loot",self,func(_s):pass)
    sheet("dim",self,func(s):s.draw_rect(Rect2(Vector2.ZERO,room),Color("#07050cd0")))
    sheet("air",self,func(_s):pass)
    sheet("text",self,draw_details)
    sheet("note",self,draw_note)
    layers.parts.texture_filter=TEXTURE_FILTER_LINEAR
    layers.forge.texture_filter=TEXTURE_FILTER_LINEAR
    layers.drawer.texture_filter=TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
    layers.fire.texture_filter=TEXTURE_FILTER_LINEAR
    for id in ["fx","fire"]:
        layers[id].material=CanvasItemMaterial.new()
        layers[id].material.blend_mode=CanvasItemMaterial.BLEND_MODE_ADD
    model=JSON.parse_string(host.snapshot())
    live=JSON.parse_string(host.tick(0,fi))
    fit()

func R(r):return Rect2(at+Vector2(r[0],r[1])*k,Vector2(r[2],r[3])*k)
func P(p):return at+Vector2(p[0],p[1])*k
func info(key):
    if not details.has(key):details[key]=JSON.parse_string(host.details(key))
    return details[key]

func fit():
    room=get_viewport_rect().size
    plan=Plan.PHONE if room.x<room.y*.85 else Plan.DESK
    var s=Vector2(plan.size[0],plan.size[1])
    k=minf(room.x/s.x,room.y/s.y)
    at=((room-s*k)*.5).round()
    for id in layers:layers[id].size=room
    # 底图先缩到屏幕大小，绘制时一比一，省掉每帧的缩放采样。
    for id in ["table","forge"]:
        var img=plates[id+("_phone" if plan==Plan.PHONE else "_desk")].duplicate()
        img.resize(roundi(s.x*k),roundi(s.y*k),Image.INTERPOLATE_LANCZOS)
        art[id]=ImageTexture.create_from_image(img)
    var w=R(plan.window)
    window_view.position=w.position
    window_view.size=w.size
    var m=R(plan.mouth)
    layers.burn.position=m.position
    layers.burn.size=m.size
    for c in seat_cards.values()+tray_cards.values()+drawer_cards.values()+shelf_cards.values()+press_cards+burning:c.queue_free()
    seat_cards.clear()
    tray_cards.clear()
    drawer_cards.clear()
    shelf_cards.clear()
    press_cards.clear()
    burning.clear()
    close_inspect()
    refresh()
    for id in layers:layers[id].queue_redraw()

func make(key,parent,zone):
    var c=Card.new()
    c.ink=self
    c.key=key
    c.zone=zone
    c.row=model.cards[key]
    parent.add_child(c)
    return c

func seat_rect(kind_,i):
    return R(plan.boss if kind_=="boss" else plan[kind_][i])

func inner(r):
    return r.grow(-3*k)

func hand():
    var keys=[]
    for e in model.hand:
        if e is String and model.cards.has(e) and model.cards[e].location=="bag":keys.append(e)
    return keys

func tray_rect(i,n):
    var slots=plan.tray
    if n<=slots.size():return inner(R(slots[i]))
    var a=inner(R(slots[0]))
    var b=inner(R(slots[-1]))
    return Rect2(a.position.lerp(b.position,float(i)/maxi(1,n-1)),a.size)

func reload():
    model=JSON.parse_string(host.snapshot())
    details.clear()
    refresh()

func refresh():
    var keep={}
    var f=model.floors[fi]
    for kind_ in ["mob","item","boss"]:
        for i in f[kind_].size():
            var uid=f[kind_][i]
            if uid==null:continue
            var key=kind_+":"+str(int(uid))
            if not model.cards.has(key):continue
            keep[key]=true
            var fresh=not seat_cards.has(key)
            if fresh:seat_cards[key]=make(key,layers.seats,"seat")
            var c=seat_cards[key]
            c.row=model.cards[key]
            if key!=drag:c.put(inner(seat_rect(kind_,i)),fresh)
            c.queue_redraw()
    drop_missing(seat_cards,keep)
    keep={}
    var keys=hand()
    for i in keys.size():
        keep[keys[i]]=true
        var fresh=not tray_cards.has(keys[i])
        if fresh:tray_cards[keys[i]]=make(keys[i],layers.seats,"tray")
        var c=tray_cards[keys[i]]
        c.row=model.cards[keys[i]]
        if keys[i]!=drag:c.put(tray_rect(i,keys.size()),fresh)
        c.queue_redraw()
    drop_missing(tray_cards,keep)
    fill_cells()
    fill_shelf()
    sync_live()

func drop_missing(set_,keep):
    for key in set_.keys():
        if not keep.has(key):
            set_[key].queue_free()
            set_.erase(key)

# ---- 仓库抽屉
func drawer_rect():
    var r=R(plan.drawer)
    var rise=1-pow(1-clampf(out,0,1),3)
    r.position.y=lerpf(room.y+40*k,r.position.y,rise)
    return r
func velvet_rect():
    var r=drawer_rect()
    return Rect2(r.position+Vector2(50,118)*k,Vector2(r.size.x-100*k,r.size.y-118*k-120*k))

func fill_cells():
    cells=[]
    var held={}
    for key in hand():held[key]=true
    var list=[group] if group.size() else model.groups
    for g in list:
        var keys=[]
        for key in g:
            var row=model.cards.get(key)
            if row and row.kind==kind and row.location=="bag" and not held.has(key):keys.append(key)
        if group.size():
            for key in keys:cells.append([key])
        elif keys.size():cells.append(keys)
    place_cells(true)

func cell_size():
    var v=velvet_rect()
    var cols=5 if plan==Plan.PHONE else 7
    var gap=14*k
    var w=(v.size.x-gap*(cols+1))/cols
    return [cols,gap,w,w*1.34]

func place_cells(jump=false):
    var v=velvet_rect()
    layers.velvet.position=v.position
    layers.velvet.size=v.size
    var s=cell_size()
    var step=s[3]+s[1]
    limit=maxf(0,ceilf(cells.size()/float(s[0]))*step+s[1]-v.size.y)
    scroll=clampf(scroll,0,limit)
    var keep={}
    if out>.01:
        for i in cells.size():
            var y=s[1]+floori(i/float(s[0]))*step-scroll
            if y>v.size.y or y+s[3]<0:continue
            var key=cells[i][0]
            keep[key]=true
            var fresh=not drawer_cards.has(key)
            if fresh:drawer_cards[key]=make(key,layers.velvet,"drawer")
            var c=drawer_cards[key]
            if c.count!=cells[i].size():
                c.count=cells[i].size()
                c.queue_redraw()
            c.put(Rect2(s[1]+(i%int(s[0]))*(s[2]+s[1]),y,s[2],s[3]),fresh or jump or slide!=0 or moved)
    drop_missing(drawer_cards,keep)
    layers.drawer.queue_redraw()

# ---- 工坊
func shelf_rect():
    var r=R(plan.shelf)
    return Rect2(r.position+r.size*Vector2(.055,.13),r.size*Vector2(.89,.55))

func fill_shelf():
    shelf_keys=[]
    var used=press_cards.map(func(c):return c.key)
    for key in model.order:
        var row=model.cards.get(key)
        if row and row.kind in ["mob","item"] and row.location=="bag" and not key in used and not row.get("locked",false):shelf_keys.append(key)
    shelf_keys.sort_custom(func(a,b):
        var p=model.cards[a]
        var q=model.cards[b]
        return p.rarity<q.rarity if p.rarity!=q.rarity else p.uid<q.uid)
    place_shelf(true)

func place_shelf(jump=false):
    var s=shelf_rect()
    layers.shelf.position=s.position
    layers.shelf.size=s.size
    var w=s.size.y/1.34
    var step=w+10*k
    shelf_limit=maxf(0,shelf_keys.size()*step-s.size.x)
    shelf_x=clampf(shelf_x,0,shelf_limit)
    var keep={}
    if scene>.01:
        for i in range(maxi(0,int(shelf_x/step)),mini(shelf_keys.size(),int((shelf_x+s.size.x)/step)+1)):
            var key=shelf_keys[i]
            keep[key]=true
            var fresh=not shelf_cards.has(key)
            if fresh:shelf_cards[key]=make(key,layers.shelf,"shelf")
            shelf_cards[key].put(Rect2(i*step-shelf_x,0,w,s.size.y),fresh or jump or moved)
    drop_missing(shelf_cards,keep)

func protected():
    return hand()

func burn(key,from):
    var req={"op":"scrap","keys":[key],"protected":protected(),"preview":true}
    var r=command(["work",req],false)
    if not r.get("ok",false):return false
    req.erase("preview")
    req.plan=r
    var row=model.cards[key]
    r=command(["work",req],false)
    if not r.get("ok",false):return false
    var c=make(key,layers.burn,"burn")
    var m=R(plan.mouth)
    c.center=from.get_center()-m.position
    c.extent=from.size
    c.put(Rect2(Vector2(m.size.x*.5-from.size.x*.45,m.size.y*.35),from.size*.9))
    c.tilt=.35
    c.set_meta("t",0.0)
    burning.append(c)
    hot=1.0
    jar=1.0
    dust=maxf(dust,0)+float(r.get("dust",0))
    toast(say.yield+" +"+str(int(r.get("dust",0)))+"   "+say.gold+" +"+short_num(float(r.get("magic",0))))
    c.row=row
    reload()
    return true

func need_cards():
    return 3 if press_cards.is_empty() or press_cards[0].row.kind=="mob" else 5

func load_press(key,from):
    var row=model.cards[key]
    if press_cards.size() and (press_cards[0].row.kind!=row.kind or press_cards[0].row.rarity!=row.rarity):clear_press()
    if press_cards.size()>=need_cards():return false
    var c=make(key,layers.press,"press")
    c.center=from.get_center()
    c.extent=from.size
    press_cards.append(c)
    var i=press_cards.size()-1
    var r=inner(R(plan.press[i%3]))
    r.position+=Vector2(8,10)*k*floorf(i/3.0)
    c.put(r)
    merge_plan={}
    if press_cards.size()==need_cards():
        var r2=command(["work",{"op":"merge","keys":press_cards.map(func(x):return x.key),"protected":protected(),"preview":true}],false)
        if r2.get("ok",false):
            merge_plan=r2
            toast(say.pull)
        else:
            for x in press_cards:x.shake=.3
            clear_press()
            return false
    fill_shelf()
    layers.forge.queue_redraw()
    return true

func clear_press():
    for c in press_cards:c.queue_free()
    press_cards.clear()
    merge_plan={}
    fill_shelf()

func auto_press():
    var keys=shelf_keys.duplicate()
    if press_cards.size():
        var first=press_cards[0].row
        keys=keys.filter(func(x):return model.cards[x].kind==first.kind and model.cards[x].rarity==first.rarity)
        keys.push_front(press_cards[0].key)
    clear_press()
    var found=JSON.parse_string(host.fill("merge",JSON.stringify(keys)))
    for key in found:load_press(key,shelf_rect())

func do_merge():
    if merge_plan.is_empty():
        for c in press_cards:c.shake=.25
        return
    var r=command(["work",{"op":"merge","keys":press_cards.map(func(x):return x.key),"protected":protected(),"plan":merge_plan}],false)
    if not r.get("ok",false):return
    for c in press_cards:c.queue_free()
    press_cards.clear()
    merge_plan={}
    hot=1.0
    note_time=0
    layers.note.queue_redraw()
    reload()
    var keys=[]
    for item in r.get("results",[]):keys.append(item.kind+":"+str(int(item.uid)))
    reveal(keys,R(plan.anvil))

# ---- 开箱与获得
func reveal(keys,from):
    keys=keys.filter(func(x):return model.cards.has(x))
    if keys.is_empty():return
    var w=minf(150*k,room.x/(minf(keys.size(),5)+.6))
    var cols=mini(keys.size(),5)
    for i in keys.size():
        var c=make(keys[i],layers.loot,"prize")
        c.center=from.get_center()
        c.extent=from.size*.4
        c.back=true
        c.flip=1
        c.delay=.12+i*.09
        c.set_meta("turn",.45+i*.12)
        c.back=false
        c.set_meta("hidden",true)
        var row_=floorf(i/5.0)
        var x=room.x*.5+(i%5-(cols-1)*.5)*w*1.12
        var y=room.y*.5+(row_-.5*floorf((keys.size()-1)/5.0))*w*1.5
        c.tilt=(i%5-(cols-1)*.5)*.03
        c.center=from.get_center()
        c.put(Rect2(x-w*.5,y-w*.67,w,w*1.34))
        c.set_meta("burst",model.cards[keys[i]].rarity)
        prizes.append(c)

func stow():
    for c in prizes:c.queue_free()
    prizes.clear()
    layers.veil.queue_redraw()

func open_chest():
    if int(live.packs)<=0:
        toast(say.empty)
        return
    var r=command(["pack"],false)
    if not r.get("ok",false):return
    chest_open=1.6
    reload()
    var keys=[]
    for prize in r.got:
        if prize.has("uid"):keys.append(prize.kind+":"+str(int(prize.uid)))
    live.packs-=1
    layers.parts.queue_redraw()
    reveal(keys,R(plan.chest))

func command(args,load_=true):
    var r=JSON.parse_string(host.command(JSON.stringify(args)))
    if r.get("ok",false) and load_:reload()
    return r

func toast(s):
    note=s
    note_time=1.8
    layers.note.queue_redraw()

# ---- 战斗
func sync_live():
    for key in seat_cards:
        var c=seat_cards[key]
        var u=live.units.get(key)
        var m=live.meters.get(key,{})
        var hp=u[0]/maxf(1,c.row.stats.hp) if u and c.row.get("stats") else -1.0
        var fall=m.get("fall",false)
        var p=m.get("p",0.0)
        if absf(hp-c.health)>.01 or absf(p-c.charge)>.02 or fall!=c.down or (fall and m.get("revive",0)!=c.revive):
            c.health=hp
            c.charge=p
            c.down=fall
            c.revive=m.get("revive",0)
            c.queue_redraw()
    window_view.sync(live)

func anchor(key):
    var c=seat_cards.get(key)
    return c.goal if c else null

func bus():return at.y+plan.bus[0]*k

func lane(x):
    var best=plan.gaps[0]
    for g in plan.gaps:
        if absf(at.x+g*k-x)<absf(at.x+best*k-x):best=g
    return at.x+best*k

# 牌到干线：道具向上，部下向下，层主先上到第二条干线。
func lead(key):
    var c=seat_cards.get(key)
    if not c:return []
    var p=c.goal
    var half=c.want.y*.5
    match c.row.kind:
        "item":return [p-Vector2(0,half),Vector2(p.x,bus())]
        "mob":return [p+Vector2(0,half),Vector2(p.x,bus())]
    var t=P(plan.throne)
    if plan.deep.is_empty():return [t]
    var y=at.y+plan.bus[1]*k
    var x=at.x+plan.deep[1]*k
    return [t,Vector2(t.x,y),Vector2(x,y),Vector2(x,bus())]

func to_window(key):
    var a=lead(key)
    if a.is_empty():return []
    var x=lane(a[-1].x)
    a.append(Vector2(x,bus()))
    a.append(Vector2(x,at.y+plan.out*k))
    return a

func link(a,b):
    var p=lead(a)
    var q=lead(b)
    if p.is_empty() or q.is_empty():return []
    q.reverse()
    return p+q

const TINT={"fire":"#ff8a3a","ice":"#7fd8ff","poison":"#6fdc6a","dark":"#b584ff","gold":"#ffd35a","oil":"#c98f4a","blade":"#ffe2c0","phys":"#ffe2c0","holy":"#fff0a0"}

func key_of(uid):
    for kind_ in ["item","mob","boss"]:
        var key=kind_+":"+str(int(uid))
        if seat_cards.has(key):return key
    return ""

func play(events):
    var damage={}
    var sent={}
    var chained=0
    for i in events.size():
        var e=events[i]
        match e.type:
            "pulse","mob_atk","boss_atk","cast":
                var key=key_of(e.uid) if e.has("uid") else ("boss:"+str(int(model.floors[fi].boss[0])) if model.floors[fi].boss[0]!=null else "")
                if seat_cards.has(key):
                    seat_cards[key].flash=1.0
                    window_view.lunge[key]=1.0
                    if not sent.has(key):
                        sent[key]=true
                        wires.send(to_window(key),EMBER if e.type=="pulse" else Color("#ffe2c0"))
            "hit":
                var id=int(e.vid)
                if e.n>0:damage[id]=damage.get(id,0)+e.n
                if window_view.guests.has(id):window_view.guests[id].hurt=1.0
                if e.get("uid"):
                    var key=key_of(e.uid)
                    if key!="":last_source[id]=key
            "react":
                var id=int(e.vid)
                var by=""
                for j in range(i+1,mini(events.size(),i+8)):
                    if events[j].type=="hit" and int(events[j].vid)==id and events[j].get("uid"):
                        by=key_of(events[j].uid)
                        break
                var fuel=last_source.get(id,"")
                window_view.say(id,txt.acts.get(e.rid,e.rid),Color("#ffb35c"),true)
                if e.n>0:damage[id]=damage.get(id,0)+e.n
                if by!="" and fuel!="" and fuel!=by and seat_cards.has(fuel) and chained<3:
                    chained+=1
                    var a=seat_cards[fuel]
                    var b=seat_cards[by]
                    a.flash=1.0
                    wires.send(link(fuel,by),Color("#ff6a2a"),.05,func():
                        if is_instance_valid(b):b.flash=1.0
                        wires.send(to_window(by),Color("#ff6a2a")))
            "v_atk":
                window_view.lunge["v"+str(int(e.vid))]=1.0
                if e.get("uid"):
                    var key=key_of(e.uid)
                    if key!="" and seat_cards[key].flash<=0:seat_cards[key].shake=.18
            "settle":
                if e.get("gained",0)>0:
                    for n in 5:coins.append({"t":-n*.06,"x":randf()})
    for id in damage:window_view.say(id,short_num(damage[id]),WHITE)

func switch_floor(n):
    n=clampi(n,0,model.floors.size()-1)
    if n==fi:return
    fi=n
    last_source.clear()
    wires.pulses.clear()
    window_view.guests.clear()
    window_view.floats.clear()
    live=JSON.parse_string(host.tick(0,fi))
    elapsed=0
    refresh()
    var i=0
    for c in seat_cards.values():
        c.center.y+=60*k
        c.flip=.05
        c.resting=false
        c.delay=i*.03
        i+=1
    layers.parts.queue_redraw()

# ---- 每帧
func _process(dt):
    dt=minf(dt,.05)
    if get_viewport_rect().size!=room:fit()
    clock+=dt
    elapsed+=dt
    if down_zone.get("id","") in ["velvet","shelf"] and not moved and drag=="" and down_zone.card and clock-down_time>.28:
        moved=true
        lift(down_zone.card,"drawer" if down_zone.id=="velvet" else "shelf")
    if elapsed>=.2:
        live=JSON.parse_string(host.tick(elapsed,fi))
        elapsed=0
        if scene<.5:play(live.events)
        sync_live()
        if last_gold<0:
            last_gold=live.magic
            shown_gold=live.magic
            dust=live.dust
        layers.parts.queue_redraw()
        layers.note.queue_redraw()
    shown_gold=lerpf(shown_gold,live.magic,1-exp(-5*dt))
    var old=scene
    scene=move_toward(scene,1.0 if in_forge else 0.0,dt*3.2)
    if old!=scene:
        var e=smoothstep(0,1,scene)
        layers.table.position.x=-room.x*e
        layers.forge.position.x=room.x*(1-e)
        layers.table.visible=scene<1
        layers.forge.visible=scene>0
        if old==0 or scene==1:place_shelf(true)
    elif clock<.2:
        layers.forge.position.x=room.x
        layers.forge.visible=false
    var goal=0.0
    if opened:goal=.0 if peek else 1.0
    var was=out
    out=move_toward(out,goal,dt*(3.4 if goal>out else 4.4))
    if was!=out:place_cells(true)
    layers.drawer.visible=out>0
    layers.veil.visible=prizes.size()>0
    layers.dim.visible=inspect!=null
    layers.text.visible=inspect!=null
    if slide!=0 and down_zone.is_empty():
        if absf(slide)<12:slide=0
        if in_forge and out<=0:
            shelf_x-=slide*dt
            place_shelf(true)
        else:
            scroll-=slide*dt
            place_cells(true)
        slide*=exp(-5*dt)
    var aim=1.25-fi*.4
    if not lever_grab:
        var la=lever_angle
        lever_angle=lerpf(lever_angle,aim,1-exp(-16*dt))
        if absf(la-lever_angle)>.001:layers.parts.queue_redraw()
    if not pull_grab and pull>0:
        pull=maxf(0,pull-dt*5)
        layers.forge.queue_redraw()
    if chest_open>0:
        chest_open=maxf(0,chest_open-dt)
        layers.parts.queue_redraw()
    hot=maxf(0,hot-dt*1.3)
    if jar>0:
        jar=maxf(0,jar-dt)
        layers.forge.queue_redraw()
    for c in coins:c.t+=dt*1.7
    if coins.size():coins=coins.filter(func(c):return c.t<1)
    for c in burning.duplicate():
        var t=c.get_meta("t")+dt
        c.set_meta("t",t)
        c.modulate=Color(1,1-.7*t,1-t,clampf(1.6-t*1.6,0,1))
        c.goal.y+=dt*60*k
        c.resting=false
        if t>1:
            burning.erase(c)
            c.queue_free()
    reporting=move_toward(reporting,1.0 if report_open else 0.0,dt*4)
    layers.paper.visible=reporting>0
    if reporting>0 and (reporting<1 or elapsed==0):layers.paper.queue_redraw()
    if note_time>0:
        note_time-=dt
        layers.note.queue_redraw()
    if scene<1:
        window_view.step(dt)
        wires.step(dt)
        layers.fx.queue_redraw()
        for c in seat_cards.values()+tray_cards.values():c.advance(dt)
    if scene>0:
        layers.fire.queue_redraw()
        for c in shelf_cards.values()+press_cards+burning:c.advance(dt)
    if out>0:
        for c in drawer_cards.values():c.advance(dt)
    for c in prizes:
        c.advance(dt)
    if inspect:inspect.advance(dt)
    if drag_card:drag_card.advance(dt)

# ---- 画机台
func picture(s,id):
    if at.x>0 or at.y>0:s.draw_rect(Rect2(Vector2.ZERO,room),Color("#0c0912"))
    s.draw_texture(art[id],at)

func draw_table(s):
    picture(s,"table")

func lit(s,p,r,c):
    s.draw_texture_rect(glow_tex,Rect2(p-Vector2(r,r),Vector2(r,r)*2),false,c)

func center_word(s,text,r,px,c):
    s.word(text,r.position.x,r.position.y+(r.size.y-px)*.5,px,c,r.size.x,true)

func f(n):return Card.px(n*k)

func draw_parts(s):
    center_word(s,"B"+str(fi+1),R(plan.title),f(34),GOLD)
    for i in 3:
        var p=P(plan.lamps[2-i])
        if i==fi:
            s.draw_circle(p,9*k,Color("#ffcf55"))
            s.draw_circle(p,5*k,Color("#fff6cf"))
        elif i>=model.floors.size():s.draw_circle(p,8*k,Color.BLACK)
    lever(s,plan.lever,lever_angle)
    var t=R(plan.tank)
    var fill=clampf(log(maxf(1,shown_gold))/log(10)/12,0,1)
    var w=t.size.x*.92
    var h=w*213/401
    s.draw_texture_rect(art.coins,Rect2(t.position.x+t.size.x*.04,t.end.y-h*(.7+.3*fill),w,h*(.7+.3*fill)),false)
    var num=short_num(shown_gold)
    var px=f(28)
    s.draw_rect(Rect2(t.position.x+4*k,t.position.y+10*k,t.size.x-8*k,px+10*k),Color(NIGHT,.55))
    center_word(s,num,Rect2(t.position.x,t.position.y+12*k,t.size.x,px+6*k),px,Color("#ffe08a"))
    var c=R(plan.chest)
    if chest_open>0:
        var r=Rect2(c.position.x,c.end.y-c.size.x*287/283,c.size.x,c.size.x*287/283)
        s.draw_texture_rect(art.open,r,false)
    elif int(live.get("packs",0))>0:
        var r=Rect2(c.position.x,c.end.y-c.size.x*205/284,c.size.x,c.size.x*205/284)
        s.draw_texture_rect(art.chest,r,false)
        var n="×"+str(int(live.packs))
        var wide=ink.art_font.get_string_size(n,0,-1,f(26)).x
        s.draw_rect(Rect2(c.end.x-wide-4*k,c.position.y-10*k,wide+12*k,f(26)+8*k),NIGHT)
        s.word(n,c.end.x-wide+2*k,c.position.y-7*k,f(26),GOLD)

func lever(s,at_,angle):
    var p=P(at_)
    var z=at_[2]*k
    s.draw_set_transform(p,angle,Vector2(z,z))
    s.draw_texture(art.lever,Vector2(-45,-300))
    s.draw_set_transform(Vector2.ZERO)

func draw_fx(s):
    var b=.85+.15*sin(clock*7)+.05*sin(clock*17)
    lit(s,P(plan.lamps[2-fi]),38*k,Color(1,.7,.25,.55*b))
    var f_=R(plan.forge)
    lit(s,Vector2(f_.get_center().x,f_.position.y+f_.size.y*.6),100*k,Color(1,.4,.1,.5*b))
    if int(live.get("packs",0))>0 or chest_open>0:
        lit(s,R(plan.chest).get_center(),(90+chest_open*120)*k,Color(1,.75,.3,(.22+.5*minf(1,chest_open))*b))
    var w=R(plan.window)
    lit(s,Vector2(w.get_center().x,w.end.y),w.size.x*.5,Color(.35,.3,1,.10))
    if drag!="" and drag_card:
        var kind_=model.cards[drag].kind
        if kind_ in ["mob","item","boss"]:
            for i in (1 if kind_=="boss" else 4):
                var r=seat_rect(kind_,i)
                var on=r.grow(10*k).has_point(pointer)
                s.draw_rect(r,Color(1,.75,.35,(.9 if on else .35+.15*sin(clock*6))),false,4*k)
                lit(s,r.get_center(),r.size.y*.8,Color(1,.6,.2,.4 if on else .14))
    for c in coins:
        if c.t<0:continue
        var a=Vector2(w.end.x,w.get_center().y)
        var t=R(plan.tank)
        var z=Vector2(t.position.x+t.size.x*(.2+.6*c.x),t.end.y-20*k)
        var p=a.lerp(z,c.t)-Vector2(0,sin(c.t*PI)*110*k)
        s.draw_rect(Rect2(p-Vector2(5,5)*k,Vector2(10,10)*k),Color("#ffcf55"))
        lit(s,p,18*k,Color(1,.7,.2,.5))

func plate(s,r,text,on=true):
    s.draw_rect(r,Color("#2a1a12"))
    s.wash(r.grow(-2*k),Color("#d79a3e") if on else Color("#5b4630"),Color("#8d5a20") if on else Color("#3a2c20"))
    s.draw_rect(r.grow(-4*k),Color("#ffdf96") if on else Color("#7b6142"),false,maxf(1,roundf(1.5*k)))
    var px=f(28)
    var x=r.position.x+(r.size.x-ink.art_font.get_string_size(text,0,-1,px).x)*.5
    s.draw_string(ink.art_font,Vector2(round(x),round(r.position.y+r.size.y*.5+px*.36)),text,0,-1,px,Color("#24140a") if on else Color("#d8c4a0"))

func draw_forge(s):
    picture(s,"forge")
    plate(s,R(plan.gate),say.back)
    lever(s,plan.pull,.35+pull*1.1)
    var j=R(plan.jar)
    var n=int(j.size.x/(9*k))
    for y in 5:
        for x in n:
            if (x*7+y*3)%5==0 and y>2:continue
            var c=Color("#b36bff").lightened(.35*float((x*5+y*11)%4)/4)
            s.draw_rect(Rect2(j.position.x+x*9*k,j.end.y-(y+1)*9*k-absf(sin(x*1.7))*6*k,8*k,8*k),c)
    if jar>0:
        for i in 14:
            var t=fmod(jar*2+i*.07,1)
            s.draw_rect(Rect2(j.get_center().x+sin(i*9.0)*16*k,lerpf(j.end.y-30*k,j.position.y-90*k,t),7*k,7*k),Color("#d9a8ff"))
    var r=Rect2(j.position.x-60*k,j.position.y-4*k,j.size.x+120*k,f(28))
    center_word(s,short_num(dust),r,f(28),Color("#f0dcff"))
    if plan==Plan.DESK:s.draw_texture_rect(art.shelf,R(plan.shelf),false)
    var tip=say.pull if merge_plan.size() else say.need if press_cards.is_empty() else str(press_cards.size())+" / "+str(need_cards())
    var a=R(plan.anvil)
    if press_cards.is_empty():tip=say.auto
    if plan==Plan.DESK:center_word(s,tip,a.grow_individual(70*k,-50*k,70*k,-20*k),f(24),GOLD if merge_plan.size() else DIM)
    else:s.paragraph(tip,a.position.x+10*k,a.position.y+a.size.y*.3,f(24),GOLD if merge_plan.size() else DIM,a.size.x-16*k,4)

func draw_fire(s):
    var m=R(plan.mouth)
    var b=.8+.2*sin(clock*9)+.1*sin(clock*23)
    lit(s,m.get_center(),m.size.x*(.75+hot*.5),Color(1,.45,.12,(.32+hot*.5)*b))
    for i in 16:
        var t=fmod(clock*(.5+.03*(i%5))+i*.137,1)
        var p=Vector2(m.position.x+m.size.x*(.1+.8*fmod(i*.618,1))+sin(clock*3+i)*8*k,m.end.y-m.size.y*t)
        var z=(7 if i%3 else 11)*k*(1-t*.6)
        s.draw_rect(Rect2(p,Vector2(z,z)),Color(1,.6-.3*t,.15,(1-t)*.9))
    if drag!="" and drag_card:
        var on=m.has_point(pointer)
        s.draw_rect(m,Color(1,.7,.3,.9 if on else .3),false,4*k)
        for q in plan.press:s.draw_rect(R(q),Color(1,.8,.4,.35+.2*sin(clock*6)),false,4*k)
    if merge_plan.size():
        lit(s,R(plan.anvil).get_center(),170*k,Color(1,.6,.2,.4*b))
        lit(s,P(plan.pull)-Vector2(0,120*k),80*k,Color(1,.3,.1,.5*b))

func nine(s,tex,r,m):
    var z=Vector2(tex.get_width(),tex.get_height())
    var sx=[0,m[0],z.x-m[2],z.x]
    var sy=[0,m[1],z.y-m[3],z.y]
    var dx=[0,m[0]*k,r.size.x-m[2]*k,r.size.x]
    var dy=[0,m[1]*k,r.size.y-m[3]*k,r.size.y]
    for i in 3:
        for j in 3:
            s.draw_texture_rect_region(tex,Rect2(r.position+Vector2(dx[i],dy[j]),Vector2(dx[i+1]-dx[i],dy[j+1]-dy[j])),Rect2(sx[i],sy[j],sx[i+1]-sx[i],sy[j+1]-sy[j]))

func tab_rect(i):
    var r=drawer_rect()
    var w=(r.size.x-120*k)/4
    return Rect2(r.position.x+60*k+i*w,r.position.y+26*k,w-12*k,76*k)

func draw_drawer(s):
    if out<=0:return
    var r=drawer_rect()
    s.draw_rect(Rect2(0,0,room.x,room.y),Color("#07050c",.45*out))
    var full=Rect2(r.position,r.size+Vector2(0,120*k))
    nine(s,art.drawer,full,[50,82,50,230])
    for i in 4:plate(s,tab_rect(i),say[KINDS[i]],KINDS[i]==kind)
    if group.size():plate(s,Rect2(r.end.x-190*k,r.end.y-112*k,140*k,64*k),say.all)

func draw_report(s):
    var w=minf(room.x*.92,760*k)
    var h=minf(room.y*.62,1000*k)
    var e=1-pow(1-reporting,3)
    var r=Rect2((room.x-w)*.5,(room.y-h)*.5,w,h*e)
    s.draw_rect(Rect2(Vector2.ZERO,room),Color("#07050c",.65*reporting))
    s.wash(r,Color("#e6c795"),Color("#c69a63"))
    for y in [r.position.y,r.end.y]:
        s.draw_rect(Rect2(r.position.x-22*k,y-16*k,w+44*k,32*k),Color("#5a3315"))
        s.draw_rect(Rect2(r.position.x-22*k,y-10*k,w+44*k,8*k),GOLD.darkened(.2))
    if reporting<.9:return
    var ink_=Color("#3a2110")
    var px=f(28)
    var y=r.position.y+36*k
    plain(s,say.report,r.position.x+30*k,y,f(40),ink_)
    y+=f(40)+26*k
    var logs=live.log.filter(func(q):return q.get("end")!=null).slice(0,12)
    if logs.is_empty():plain(s,say.nolog,r.position.x+30*k,y,px,ink_)
    for q in logs:
        if y>r.end.y-px-30*k:break
        plain(s,say.ends.get(q.end,q.end),r.position.x+30*k,y,px,ink_)
        plain(s,"+"+short_num(q.gain),r.position.x+w*.2,y,px,Color("#8a4a08"))
        var x=r.position.x+w*.42
        var list=q.rx.keys()
        list.sort_custom(func(a,b):return q.rx[a]>q.rx[b])
        for id in list.slice(0,3):
            var t=txt.acts.get(id,id)+"×"+str(int(q.rx[id]))
            plain(s,t,x,y,px,Color("#7a1f12"))
            x+=w*.19
        y+=px+20*k
        s.draw_rect(Rect2(r.position.x+30*k,y-11*k,w-60*k,maxf(1,k)),Color("#3a2110",.25))

func plain(s,text,x,y,px,c):
    s.draw_string(ink.art_font,Vector2(round(x),round(y+px*.85)),text,0,-1,px,c)

func draw_note(s):
    plain(s,str(int(Engine.get_frames_per_second()))+" fps",6*k,room.y-f(22)-6*k,f(22),Color(DIM,.8))
    if note_time<=0:return
    var px=f(30)
    var w=ink.art_font.get_string_size(note,0,-1,px).x+50*k
    var r=Rect2((room.x-w)*.5,at.y+plan.size[1]*k*(.8 if plan==Plan.PHONE else .7)-px,w,px+34*k)
    var a=minf(1,note_time*3)
    s.draw_rect(r,Color("#140e1c",.92*a))
    s.draw_rect(r,Color(GOLD,a),false,maxf(1,2*k))
    s.word(note,r.position.x+25*k,r.position.y+17*k,px,Color(WHITE,a))

# ---- 看牌
func detail_box():
    var w=minf(room.x-40*k,(780 if plan==Plan.PHONE else 1060)*k)
    var h=(1180 if plan==Plan.PHONE else 620)*k
    return Rect2((room.x-w)*.5,(room.y-h)*.5,w,h)
func inspect_card_rect():
    var b=detail_box()
    var h=(430 if plan==Plan.PHONE else 480)*k
    var w=h/1.34
    return Rect2(b.position.x+(b.size.x-w)*.5,b.position.y,w,h) if plan==Plan.PHONE else Rect2(b.position.x,b.position.y+20*k,w,h)
func detail_rect():
    var b=detail_box()
    return Rect2(b.position.x,b.position.y+460*k,b.size.x,b.size.y-560*k) if plan==Plan.PHONE else Rect2(b.position.x+400*k,b.position.y+20*k,b.size.x-400*k,480*k)
func detail_button():
    var b=detail_box()
    return Rect2(b.get_center().x-130*k,b.end.y-84*k,260*k,76*k)

func open_inspect(key,from):
    close_inspect()
    inspect_key=key
    inspect=make(key,layers.air,"inspect")
    inspect.center=from.get_center()
    inspect.extent=from.size
    inspect.put(inspect_card_rect())
    layers.text.queue_redraw()

func close_inspect():
    if inspect:inspect.queue_free()
    inspect=null
    inspect_key=""

func action():
    var row=model.cards.get(inspect_key,{})
    if row.get("location")=="field":return "off"
    if row.get("kind")=="glyph" or row.get("location")!="bag" or inspect_key in hand():return ""
    return "hand"

func draw_details(s):
    if inspect_key=="" or not model.cards.has(inspect_key):return
    var row=model.cards[inspect_key]
    var d=info(inspect_key)
    var r=detail_rect()
    var x=r.position.x
    var y=r.position.y
    var px=f(28)
    var edge=Color(RARE[clampi(int(row.rarity),0,5)])
    s.word(txt.rar[clampi(int(row.rarity),0,5)],x,y,px,edge)
    if row.get("stats"):
        var t="%s %s   %s %s   %s %s"%[txt.t.hp,short_num(row.stats.hp),txt.t.atk,short_num(row.stats.atk),txt.t.delay,str(row.stats.delay)]
        s.word(t,x+110*k,y,px,WHITE,r.size.x-110*k)
    y+=px+18*k
    if row.get("base"):
        for line in row.base:
            s.word(line,x,y,px,WHITE,r.size.x)
            y+=px+10*k
        y+=10*k
    var lines=[]
    if d.has("pages"):
        for p in d.pages:
            lines.append(p.map(func(q):return [q.text if q.text!="" else "—",q.open,q.rune]))
    elif d.has("effects"):lines.append(d.effects.map(func(q):return [q,true,1]))
    var sockets=["time","target","effect"]
    var tall=(px+34*k)
    for line in lines:
        var w=(r.size.x-2*26*k)/3
        for i in line.size():
            var q=line[i]
            var box=Rect2(x+i*(w+26*k),y,w,tall*1.25)
            var c=Color("#ff9a4a") if q[2]!=null else Color("#8d7a68")
            if not q[1]:c=Color("#574c60")
            s.draw_rect(box,Color("#171021"))
            s.draw_rect(box,c,false,maxf(1,2.5*k))
            if i<2:
                for n in 3:s.draw_rect(Rect2(box.end.x+(4+n*8)*k,box.get_center().y-3*k,5*k,6*k),c)
            s.word(txt.t[sockets[i]],box.position.x+8*k,box.position.y+5*k,f(20),c)
            s.word(q[0],box.position.x+8*k,box.position.y+f(20)+14*k,px,WHITE if q[1] else DIM,w-16*k)
        y+=tall*1.25+16*k
    var act=action()
    if act!="":plate(s,detail_button(),say[act])

func act_inspect():
    var key=inspect_key
    var row=model.cards[key]
    match action():
        "off":
            if command(["withdraw",row.kind,row.uid]).get("ok",false):close_inspect()
        "hand":
            if add_hand(key):close_inspect()

func add_hand(key):
    var list=hand()
    if list.size()>=9:
        toast(say.full)
        return false
    list.append(key)
    return command(["hand",list]).get("ok",false)

# ---- 输入
func _input(e):
    if e is InputEventScreenTouch and e.pressed:touching=true
    if e is InputEventMouseButton:
        if e.button_index==MOUSE_BUTTON_LEFT:
            pointer=e.position
            if e.pressed:press(pointer)
            else:release(pointer)
        elif e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
            var n=-1 if e.button_index==MOUSE_BUTTON_WHEEL_UP else 1
            if out>0:
                scroll+=n*90*k
                place_cells(true)
            elif in_forge:
                shelf_x+=n*120*k
                place_shelf(true)
    elif e is InputEventMouseMotion:
        pointer=e.position
        if down_zone.is_empty():touching=false
        if not down_zone.is_empty():move(e)
    elif e is InputEventKey and e.pressed and e.keycode==KEY_ESCAPE:back_out()

func back_out():
    if inspect:close_inspect()
    elif prizes.size():stow()
    elif report_open:report_open=false
    elif opened:close_drawer()
    elif in_forge:in_forge=false

func card_at(set_,p,offset=Vector2.ZERO):
    var found=null
    for c in set_:
        if Rect2(c.goal-c.want*.5+offset,c.want).has_point(p):found=c
    return found

func press(p):
    moved=false
    slide=0
    down_at=p
    down_time=clock
    down_zone={"id":"none"}
    if inspect:
        down_zone={"id":"inspect"}
        return
    if prizes.size():
        down_zone={"id":"prize"}
        return
    if report_open:
        down_zone={"id":"paper"}
        return
    if out>.5:
        for i in 4:
            if tab_rect(i).has_point(p):
                down_zone={"id":"tab","i":i}
                return
        var v=velvet_rect()
        if v.has_point(p):
            down_zone={"id":"velvet","card":card_at(drawer_cards.values(),p,v.position),"scroll":scroll}
            return
        down_zone={"id":"rim" if drawer_rect().has_point(p) else "outside"}
        return
    if in_forge:
        var lv=P(plan.pull)
        if Rect2(lv.x-80*k,lv.y-230*k,210*k,270*k).has_point(p):
            pull_grab=true
            down_zone={"id":"pull"}
        elif R(plan.gate).has_point(p):down_zone={"id":"gate"}
        elif shelf_rect().has_point(p):down_zone={"id":"shelf","card":card_at(shelf_cards.values(),p,shelf_rect().position),"scroll":shelf_x}
        elif R(plan.anvil).grow(20*k).has_point(p):down_zone={"id":"anvil"}
        elif card_at(press_cards,p):down_zone={"id":"pressed"}
        elif plan.press.any(func(q):return R(q).has_point(p)):down_zone={"id":"anvil"}
        elif R(plan.mouth).has_point(p):down_zone={"id":"mouth"}
        return
    var c=card_at(tray_cards.values(),p)
    if not c:c=card_at(seat_cards.values(),p)
    if c:
        down_zone={"id":"card","card":c}
        return
    var l=P(plan.lever)
    if Rect2(l.x-70*k,l.y-150*k,200*k,190*k).has_point(p):
        lever_grab=true
        down_zone={"id":"lever","angle":lever_angle}
        return
    for i in 3:
        if P(plan.lamps[2-i]).distance_to(p)<34*k:
            down_zone={"id":"lamp","i":i}
            return
    for id in ["chest","store","forge","expedition","report"]:
        var r=R(plan[id])
        if r.grow(8*k).has_point(p):
            down_zone={"id":id}
            return

func move(e):
    var p=e.position
    if not moved and p.distance_to(down_at)<9*maxf(1,k):return
    var first=not moved
    moved=true
    match down_zone.id:
        "lever":
            lever_angle=clampf(down_zone.angle+((p.x-down_at.x)+(p.y-down_at.y))/(190*k),.3,1.35)
            layers.parts.queue_redraw()
        "pull":
            pull=clampf((p.y-down_at.y)/(190*k),0,1)
            layers.forge.queue_redraw()
        "velvet":
            if first and down_zone.card and (not touching or limit<=0 or absf(p.x-down_at.x)>absf(p.y-down_at.y)*.8):lift(down_zone.card,"drawer")
            if drag=="":
                scroll=down_zone.scroll-(p.y-down_at.y)
                slide=e.velocity.y
                place_cells(true)
        "shelf":
            if first and down_zone.card and (not touching or shelf_limit<=0 or absf(p.y-down_at.y)>absf(p.x-down_at.x)*.8):lift(down_zone.card,"shelf")
            if drag=="":
                shelf_x=down_zone.scroll-(p.x-down_at.x)
                slide=e.velocity.x
                place_shelf(true)
        "card":
            if first:lift(down_zone.card,down_zone.card.zone)
    if drag_card:
        var s=drag_card.want
        drag_card.goal=p-Vector2(0,s.y*.22)
        drag_card.resting=false

func lift(c,zone):
    var key=c.key
    drag=key
    drag_from=zone
    drag_card=make(key,layers.air,"air")
    var origin=c.get_parent().get_global_rect().position
    drag_card.center=c.center+origin
    drag_card.extent=c.extent
    drag_card.health=c.health
    drag_card.charge=c.charge
    drag_card.held=true
    var w=128*k
    drag_card.put(Rect2(pointer-Vector2(w*.5,w*.9),Vector2(w,w*1.34)))
    c.hide()
    if zone=="drawer":
        peek=true

func release(p):
    var z=down_zone
    down_zone={}
    lever_grab=false
    if z.is_empty():return
    if z.id=="lever":
        if moved:switch_floor(roundi((1.25-lever_angle)/.4))
        else:switch_floor((fi+1)%model.floors.size())
        return
    if z.id=="pull":
        pull_grab=false
        if pull>.6 or not moved:
            pull=1.0
            do_merge()
        return
    if drag!="":
        drop(p)
        return
    if moved:return
    match z.id:
        "inspect":
            if action()!="" and detail_button().has_point(p):act_inspect()
            else:close_inspect()
        "prize":stow()
        "paper":report_open=false
        "tab":
            kind=KINDS[z.i]
            group=[]
            scroll=0
            fill_cells()
        "velvet":
            if not z.card:return
            if z.card.count>1:
                for g in cells:
                    if g[0]==z.card.key:group=g.duplicate()
                scroll=0
                fill_cells()
            else:open_inspect(z.card.key,z.card.get_global_rect())
        "rim":
            if group.size():
                group=[]
                scroll=0
                fill_cells()
            else:close_drawer()
        "outside":close_drawer()
        "gate":in_forge=false
        "shelf":
            if z.card:open_inspect(z.card.key,z.card.get_global_rect())
        "anvil":auto_press()
        "pressed":clear_press()
        "mouth":
            if pending!="":
                var key=pending
                pending=""
                burn(key,Rect2(R(plan.mouth).get_center()-Vector2(50,67)*k,Vector2(100,134)*k))
        "card":open_inspect(z.card.key,z.card.get_global_rect())
        "lamp":switch_floor(z.i)
        "chest":open_chest()
        "store":
            opened=true
            scroll=0
            fill_cells()
        "forge":
            in_forge=true
            clear_press()
        "report":report_open=true
        "expedition":toast(say.later)

func close_drawer():
    opened=false
    group=[]

func drop(p):
    var key=drag
    var row=model.cards[key]
    var from=drag_card.get_global_rect()
    var c=drag_card
    drag=""
    drag_card=null
    var ok=false
    if in_forge:
        if R(plan.mouth).grow(20*k).has_point(p):
            if row.rarity>=3 and pending!=key:
                pending=key
                toast(say.confirm)
            else:
                ok=burn(key,from)
                if not ok:toast(say.keep)
        elif R(plan.press[0]).merge(R(plan.press[2])).grow(40*k).has_point(p) or R(plan.anvil).has_point(p):
            ok=load_press(key,from)
    else:
        if row.kind in ["mob","item","boss"]:
            for i in (1 if row.kind=="boss" else 4):
                if seat_rect(row.kind,i).grow(14*k).has_point(p):
                    var rest=hand().filter(func(x):return x!=key)
                    ok=command(["place",row.kind,row.uid,i,fi,rest]).get("ok",false)
                    if ok and seat_cards.has(key):
                        seat_cards[key].flash=1.0
        if not ok and R(plan.trayzone).has_point(p) and drag_from!="tray":
            if row.location=="field":
                var list=hand()
                list.append(key)
                ok=command(["withdraw",row.kind,row.uid,list]).get("ok",false)
            else:ok=add_hand(key)
        elif not ok and drag_from=="tray" and p.y>R(plan.trayzone).end.y:
            ok=command(["hand",hand().filter(func(x):return x!=key)]).get("ok",false)
    # 落点的牌从手里的位置接着走，不从原位重新出现。
    for set_ in [seat_cards,tray_cards,shelf_cards,drawer_cards]:
        if set_.has(key):
            var q=set_[key]
            q.show()
            var origin=q.get_parent().get_global_rect().position
            q.center=from.get_center()-origin
            q.extent=from.size
            q.lean=c.lean
            q.resting=false
            if not ok:q.shake=.2
    c.queue_free()
    peek=false
    refresh()
