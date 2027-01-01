extends "res://table/ink.gd"
const Paper = preload("res://paper.gd")
const Folio=preload("res://table/folio.gd")
var overlay
var closing_back=false
var reader_wake=false
var reader_amount=0.0
var reader_velocity=0.0
var glint
var key
func foil_at(p):
    var on=role=="focus" and row.has("location") and not ink.expanded and not reverse and box.has_point(p) and ink.focus.size()==1
    if not on:
        if not glint or not glint.visible:return false
        glint.hide()
        return true
    if not glint:
        glint=ColorRect.new()
        glint.mouse_filter=Control.MOUSE_FILTER_IGNORE
        glint.material=ShaderMaterial.new()
        glint.material.shader=preload("res://foil.gdshader")
        add_child(glint)
        glint.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    glint.show()
    glint.material.set_shader_parameter("phase",.2+.6*(p.x-box.position.x)/box.size.x)
    return true

var row
var count = 1
var under=[]
var role
var box = Rect2()
var goal = Rect2()
var velocity = Vector4.ZERO
var tilt = 0.0
var angle = 0.0
var angular_speed=0.0
var rail_cell=Rect2()

func on_rail():
    return role=="source" or (role=="tray" and rail_cell.has_area())

var reverse = false
var turn = 0.0
var spin = 0.0
var red = 0.0
var dealing=false
var source=Vector2.ZERO
var lead=0.0
var flip_at=0.0
var reveal=0.0
var big_prize=false
var clip = Rect2()
var held = false
var tracking_seat=false
var free_lift=false
var first_lift=false
var rune_return
var rune_flight
var rune_sheet
const Transit=preload("res://card/transport.gd")

func return_glyph(to_slot):
    rune_flight=null
    rune_return={"start":box,"age":0.0,"zone":"slot" if to_slot else "tray","duration":.31 if to_slot else .37}
    velocity=Vector4.ZERO

func step_return(dt):
    var record=rune_return
    record.age+=dt
    var t=clampf(record.age/record.duration,0,1)
    var center=Transit.return_path(record.start.get_center(),goal.get_center(),t)
    var extent=record.start.size.lerp(goal.size,smoothstep(0,1,t))
    box=Rect2(center-extent*.5,extent)
    moving=t<1
    if not moving:
        box=goal
        rune_return=null

var moving = true
var was_active = true
var learned=0.0
var flash = 0.0
var kick=0.0
var heal=0.0

func strike(direction):
    if role=="seat":kick=direction*.23

func impact(direction):
    if role=="seat":
        kick=direction*.14
        flash=.17

const Rune = preload("res://card/rune.gd")
const PROFILES = {"ice":[0,.74,.8,.275,"#8fe3ff"],"burn":[1,1.33,1.34,.2,"#ff5a36"],
    "poison":[2,.82,.88,.325,"#57d06a"],"fear":[3,1.12,1.15,.25,"#ad77f3"]}
var cue=[]
var inward=false
var age=0.0

func burst(enter):
    cue=PROFILES.get(row.get("effect"),[])
    inward=enter
    age=0.0

func particles():
    var u=clampf(age/cue[3],0,1)
    var data=Rune.particles(cue[0],inward,u)
    var palette=[Color(cue[4]),WHITE,GOLD,Color.ORANGE,Color("#b7a0ff")]
    for i in range(0,data.size(),5):
        var color=palette[int(data[i+4])]
        color.a=minf(1,(1-u)*2.2)
        draw_rect(Rect2(size/2+Vector2(data[i],data[i+1]),Vector2(data[i+2],data[i+3])),color)


func station_face():
    return role=="seat" or (held and tracking_seat and ink.press.get("zone")=="seat")

func target(rect,zone,n,a,bounds,dragging):
    if glint and (zone!="focus" or ink.expanded or ink.focus.size()!=1):glint.hide()
    if zone=="hand" and role=="hand":
        box.position.y+=rect.position.y-goal.position.y
    rail_cell=Rect2()
    goal = rect
    tilt = a
    clip = bounds
    if rune_return and zone!=rune_return.zone:rune_return=null
    if rune_flight and (not ink.expanded or zone not in ["drag","slot","tray"] or (dragging and not held)):
        rune_flight=null
    if dragging and role=="slot":
        box=Rect2(box.get_center()-Vector2.ONE*18,Vector2.ONE*36)
        velocity=Vector4.ZERO
    var old_station=station_face()
    if not dragging:first_lift=false
    elif not held:first_lift=not moving
    held = dragging
    var station=ink.Carry.seat(ink,row.kind,ink.pointer) if held and ink.focus.is_empty() else null
    tracking_seat=station!=null
    free_lift=ink.Carry.own_seat(ink,station)
    if role!=zone or n!=count or old_station!=station_face():
        closing_back=row.get("kind")=="report" and role=="focus" and zone=="town" and turn>=.5
        reader_wake=row.get("sheet")=="court" and (role=="focus" or zone=="focus")
        role = zone
        count = n
        queue_redraw()
    if not box.has_area() or ((zone in ["grid","spread"] or (zone=="town" and ink.tab!="hunt")) and box.size==rect.size and velocity==Vector4.ZERO and not moving):
        box = rect
        velocity = Vector4.ZERO
    if held and not tracking_seat and not ink.focus.size():
        # The pointer controls translation. Only the change of footprint has inertia.
        box.position=rect.get_center()-box.size*.5
        velocity.x=0
        velocity.y=0
    moving = box!=goal or rune_return!=null

func advance(dt,layout_changed):
    if dealing and ink.prizes.from_pack:
        age+=dt
        preload("res://table/chest.gd").advance(self)
        queue_redraw()
        if age<flip_at+.105+reveal:return true
        finish_deal()
        layout_changed=true
    if dealing:
        age+=dt
        var f=clampf((age-lead)/.365,0,1)
        var v=1-pow(1-f,3)
        var center=source.lerp(goal.get_center(),v)-Vector2(0,32*sin(v*PI))
        var amount=lerpf(.22,1,v)
        var half=flip_at+.105
        var front=age>=half
        if front:
            var t=clampf((age-half)/reveal,0,1)
            amount+=sin(t*PI)*(.14 if big_prize else .065)
            center.y-=9*sin(t*PI)
        turn=1-.5*clampf((age-flip_at)/.105,0,1) if not front else .5*(1-clampf((age-half)/(.58*reveal),0,1))
        if front:turn=minf(turn,.499)
        visible=age>=lead
        modulate.a=minf(1,f*4)
        size=goal.size
        pivot_offset=size/2
        position=center-pivot_offset-get_parent().position
        rotation=lerpf(deg_to_rad(-14),tilt,v)
        scale=Vector2(maxf(.015,abs(cos(turn*PI))),1)*amount
        box=Rect2(center-size*amount/2,size*amount)
        queue_redraw()
        if age<half+reveal:return true
        finish_deal()
        layout_changed=true
    if role!="seat" or ink.flow.states.gauges!="live":
        kick=0
        heal=0
    var active = absf(kick)>0 or heal>0 or moving or red>0 or flash>0 or learned>0 or abs(tilt-angle)>0.001 or abs(turn-float(reverse))>0.001 or abs(spin)>0.01
    var arc=ink.flights.offset(key,goal.size.x)
    active=active or arc!=0
    # A still card on a cached layer needs no transform writes on pointer-only frames.
    if not layout_changed and not was_active and not active and cue.is_empty() and not held and turn==float(reverse) and spin==0 and angle==tilt:
        return false
    if cue.size():
        age+=dt
        if age>cue[3]:cue=[]
        active=true
        queue_redraw()
    if held and row.kind=="glyph" and ink.focus.size()==1 and not rune_flight:
        rune_flight=preload("res://table/rune_flight.gd").new(ink,self)
    if rune_flight:rune_flight.step(self,dt)
    elif role=="focus" and ink.duo.entering.has(key):ink.duo.place(self)
    elif rune_return:step_return(dt)
    elif (role=="focus" and ink.solo.progress>0) or (role=="slot" and ink.solo.progress>0 and (ink.solo.progress<1 or ink.solo.mix>0 or ink.solo.blending)):
        box=goal
        moving=false
        velocity=Vector4.ZERO
    elif moving and row.get("sheet")=="court":
        if dt>0:
            if reader_wake:
                var first=ink.court.bounty.first if ink.tab=="hunt" else {}
                read_folio(first.get(key,goal),.002)
                first.erase(key)
                reader_wake=false
                dt=maxf(.002,dt-.001)
            read_folio(goal,minf(dt,.04))
            if moving:queue_redraw()
    elif moving:
        var glyph=row.kind=="glyph" and role in ["drag","slot","tray"]
        var a=box.get_center() if glyph else box.position
        var b=box.size
        var v=velocity
        var m=1.32 if row.get("effect")=="ice" else 1.0
        var loss=1.0
        var unit=ink.live.units.get(key)
        if unit and unit.size()>4:
            var ice=maxf(0,unit[4])
            m=1+1.8*ice/(ice+2)
            loss=sqrt(m)
        if free_lift:dt=(.038 if first_lift else minf(.038,dt))*1.48
        if on_rail():dt*=.71
        var rate=1.0
        if row.kind=="glyph" and (role in ["drag","slot","tray"]):
            var style=PROFILES.get(row.get("effect"),[])
            if style.size():rate=style[1] if goal.size.x<40 else style[2]
        var dest=goal.get_center() if glyph else goal.position
        if glyph and held:dt=(.038 if first_lift and ink.press.get("zone")=="tray" else minf(.038,dt))*1.48
        first_lift=false
        var s=Paper.resize([dt,m,loss,a.x,v.x,dest.x,1,a.y,v.y,dest.y,1,b.x,v.z,goal.size.x,rate,b.y,v.w,goal.size.y,rate])
        box=Rect2(s[0],s[2],s[4],s[6])
        if glyph:box.position-=box.size*.5
        velocity=Vector4(s[1],s[3],s[5],s[7])
        if held and not tracking_seat and ink.focus.is_empty():
            box.position=goal.get_center()-box.size*.5
            velocity.x=0
            velocity.y=0
        var dist=Vector4(box.get_center().x-goal.get_center().x,box.get_center().y-goal.get_center().y,box.size.x-goal.size.x,box.size.y-goal.size.y)
        if dist.length()<.15 and velocity.length()<5:
            moving=false
            box=goal
            velocity=Vector4.ZERO
    if rune_flight:
        if not rune_sheet:rune_sheet=preload("res://table/rune_sheet.gd").mount_on(self)
        rune_sheet.display.material.set_shader_parameter("icon",clampf(rune_flight.blend,0,1))
        angular_speed=0
    elif on_rail():
        if moving and (angle!=tilt or angular_speed!=0):
            var turn_step=Paper.resize([dt,1,1,angle,angular_speed,tilt,1])
            angle=turn_step[0]
            angular_speed=turn_step[1]
        else:
            angle=tilt
            angular_speed=0
    else:
        angular_speed=0
        angle=lerpf(angle,tilt,1-exp(-22*dt))
    if rune_sheet and not rune_flight:
        rune_sheet.dispose()
        rune_sheet=null
        queue_redraw()
    if row.get("sheet")=="court":Folio.update(self)
    var old=turn
    if row.kind=="report" and role=="town":
        turn=0
        spin=0
    if row.kind=="report" and role=="focus" and spin==0 and turn!=float(reverse) and dt>0:
        var wake=Paper.turn(turn,0,float(reverse),.002)
        turn=wake[0]
        spin=wake[1]
    var flip=Paper.turn(turn,spin,float(reverse),minf(dt,.04) if row.kind=="report" else dt)
    turn=flip[0]
    spin=flip[1]
    if row.kind=="report" and absf(turn-float(reverse))<.008:
        turn=float(reverse)
        spin=0
    if (old<0.5)!=(turn<0.5) or red>0 or flash>0 or (row.kind=="report" and old!=turn and minf(absf(cos(old*PI)),absf(cos(turn*PI)))<.68):
        queue_redraw()
    if heal>0:
        heal=maxf(0,heal-dt)
        queue_redraw()
    kick=move_toward(kick,0,dt)
    red=maxf(0,red-dt)
    flash=maxf(0,flash-dt)
    var morph=row.kind=="glyph" and role in ["drag","slot","tray"]
    var extent=box.size if morph else goal.size
    size=extent
    # All seats must use the same pivot after a full layout and a pointer-only update.
    # Control.size is reconstructed from offsets and can differ by one float step.
    var shifting=role=="seat"
    pivot_offset=(extent if shifting else size)/2
    position=box.get_center()-pivot_offset-get_parent().position+Vector2(sin(red*92)*red*26,arc+kick*32*sin(absf(kick)*PI/.23))
    scale=box.size/(extent if shifting else size)
    scale.x*=maxf(.001 if row.kind=="report" else .025,abs(cos(turn*PI)))
    rotation=angle
    if role=="town" and ink.tab=="hunt":
        var shade=.8 if ink.court.bounty.leader>=0 and int(row.at) in [0,12,24] and int(row.at)!=ink.court.bounty.leader*12 else 1.0
        if int(row.at)%12==6:shade+=.8*ink.court.bounty.shine(int(row.at)/12)
        modulate=Color(shade,shade,shade,ink.court.bounty.weights.get(key,1.0))
    elif learned>0:
        learned=maxf(0,learned-dt)
        var t=preload("res://card/timeline.gd").curve_at([0,0,.58,1],0,1-learned/.4)
        var light=1+.7*minf(t/.3,(1-t)/.7)
        modulate=Color(light,light,light)
    elif role=="focus" and row.kind=="report":
        var brightness=.65+.35*scale.x
        modulate=Color(brightness,brightness,brightness)
    elif role!="returning" and modulate!=Color.WHITE:modulate=Color.WHITE
    was_active=active
    return active

func read_folio(to,dt):
    var p=box.get_center()
    var d=to.get_center()
    var v=velocity
    var f=float(role=="focus")
    var a=Paper.resize([dt,1,1,p.x,v.x,d.x,1,p.y,v.y,d.y,1,box.size.x,v.z,to.size.x,1,
        box.size.y,v.w,to.size.y,1,reader_amount,reader_velocity,f,1])
    box.size=Vector2(a[4],a[6])
    box.position=Vector2(a[0],a[2])-box.size*.5
    velocity=Vector4(a[1],a[3],a[5],a[7])
    reader_amount=a[8]
    reader_velocity=a[9]
    if box.get_center().distance_squared_to(d)+box.size.distance_squared_to(to.size)+pow(reader_amount-f,2)<.0225 and velocity.length_squared()+reader_velocity*reader_velocity<25:
        box=to
        velocity=Vector4.ZERO
        reader_amount=f
        reader_velocity=0
        moving=false

func deal(start,index,order):
    source=start
    dealing=true
    age=0
    big_prize=row.rarity>=3
    lead=.08+mini(index,5)*.056
    flip_at=lead+.365+maxf(0,.075+order*.145-mini(index,5)*.056+(.13 if big_prize else 0))
    reveal=.36 if big_prize else .25
    ink.flow.reward_time=maxf(ink.flow.reward_time,flip_at+.105+reveal+.064)

func finish_deal():
    dealing=false
    visible=true
    turn=0
    angle=tilt
    modulate=Color.WHITE
    box=goal
    moving=false
    queue_redraw()

var bars_separate=false

func _draw():
    var w=size.x
    var h=size.y
    var t=ink.txt
    var rarity=clampi(int(row.get("rarity",0)),0,5)
    var edge=Color(row.get("edge",RARE[rarity]))
    var r=Rect2(Vector2.ZERO,size)
    var pad=w*(.1 if role=="focus" else .077)
    var big=Folio.blend(reader_amount,row.kind)>=1 if row.get("sheet")=="court" else role=="focus"
    var px=clampi(roundi(w*(.094 if big else .18)),8,30)
    var kind=row.kind
    var sign=row.get("effect","")
    if rune_sheet:
        if cue.size():particles()
        if red>0:
            draw_rect(r,Color(1,.13,.1,red*2))
            draw_rect(r,Color.RED,false,2)
        return
    if kind=="glyph" and role in ["slot","drag","tray"] and w<40:
        ink.trim.miniature(self,edge,sign,0,ink.solo.fold.icon if role=="slot" else 1)
        if cue.size():particles()
        return
    if big and ink.focus.size()==2 and ink.duo.progress==0 and ink.focus[ink.anchor]==key:
        ink.duo.outline(self,r)
    if big and ink.focus.size()==2 and ink.duo.progress>0:
        ink.duo.folds[key].draw(ink,self,row,ink.duo.rows[ink.focus.find(key)])
        return
    if big and ink.solo.progress>0:
        ink.solo.draw(ink,self,row)
        return
    ink.trim.shadow(self,r)
    if count>1:ink.trim.stack(self)
    if role=="loot" and ink.prizes.from_pack:
        if turn>=.5:
            preload("res://table/chest.gd").back(self,r)
            return
        if dealing:preload("res://table/chest.gd").flash(self)
    if role=="loot" and turn>=.5:
        draw_rect(r,edge,false,2)
        draw_rect(r.grow(-6),edge.darkened(.3),false,1)
        var d=w*.24
        var mid=size*.5
        draw_polyline([mid+Vector2(0,-d),mid+Vector2(d*.77,0),mid+Vector2(0,d),mid-Vector2(d*.77,0),mid+Vector2(0,-d)],GOLD,2)
        draw_circle(mid,d*.33,edge)
        return
    var inset=ink.trim.frame(self,edge,big)
    if big and row.get("sheet")=="court":
        Folio.paint(self,edge,inset)
        if red>0:draw_rect(r,Color(1,.13,.1,red*2))
        return
    var art=ink.sky.paint(self,row,edge,big,inset)
    var sheet={"mob":"portraits","boss":"portraits","visitor":"faces48","item":"treasury","glyph":sign}.get(kind,"treasury")
    sheet=row.get("sheet",sheet)
    if turn<.5 and art.has_area() and not (big and ink.expanded and ink.focus.size()==1):
        if row.has("look") or row.has("portrait"):
            var tex=ink.court.stage.texture(ink,self)
            var height=art.size.x*tex.get_height()/48
            draw_texture_rect(tex,Rect2(art.position.x,art.end.y-height,art.size.x,height),false)
        else:
            var faded=sheet in ["portraits","faces48","court"]
            sprite(sheet+"_fade" if faded else sheet,0 if kind=="glyph" else row.get("art",0),art,kind in ["mob","boss"] or sheet=="portraits")
        if big:
            var split=w*218/320
            draw_rect(Rect2(inset,split,w-inset*2,h-split-inset),ink.sky.night_color(row,edge))
            draw_line(Vector2(inset,split),Vector2(w-inset,split),edge.darkened(.35),1)
    if station_face() or not big and kind!="glyph" and role!="tool" and sheet!="court":
        var low=h-(h*.37 if station_face() else h*.16)
        wash(Rect2(inset,low,w-inset*2,h-low-inset),Color("#100d2000"),Color("#100d20ed"))
    if role=="town" and ink.tab=="hunt" and sheet=="court" and ink.court.bounty.leader*12==row.at:
        draw_rect(Rect2(w*.435,0,w*.13,2),edge)
        draw_circle(Vector2(w*.5,1),3,edge.lightened(.45))
    if kind=="boss" or row.get("leader",false):ink.trim.crest(self,edge,big)
    if kind=="link":px=maxi(9,roundi(w*.155))
    if big and kind in ["item","mob","boss"]:
        ink.trim.heading(self,edge)
    elif on_rail() and kind in ["item","mob","boss"]:
        ink.trim.rail_heading(self)
    elif role=="tool" or not big and sheet=="court":
        tool_label(row.name,ink.sky.Type.TOOL_TITLE,WHITE)
        if row.badge!="":tool_label(row.badge,ink.sky.Type.TOOL_BADGE,edge,1)
    elif kind=="glyph" and not big:
        glyph_title(row,edge)
    else:
        var room=w-2*pad
        if station_face():
            # 战位窄。名字整行放不下时先占满牌宽，再换小号字。
            px=12 if w>=28 else 8
            if ink.span(row.name,px)>room:
                pad=1.5
                room=w-2
        word(row.name,pad,pad,px,WHITE,room)
        var grade=str(int(row.get("level",0)))
        if kind=="glyph":
            grade=t.rar[rarity]
        elif big:
            grade=t.rar[rarity]+" "+t.l.rail.grade.replace("{n}",grade)
        word(row.get("badge",grade),pad,pad+px+2,maxi(8,roundi(px*.7)),edge if big or kind=="glyph" else GOLD,room)
    if big:
        if kind in ["mob","boss","item"] and turn<.5:
            ink.trim.label(self,t.l.rail.types["unit" if kind=="mob" else kind],edge,kind!="boss")
        ink.describe(self,row,w,h,turn>=.5)
    elif station_face():
        if bars_separate:return
        ink.Battle.gauges(self,self)
    markings(self,edge,big)
    if role=="tool" and row.get("amount",0)>0:
        ink.trim.counter(self,int(row.amount),true)
    if count>1:ink.trim.counter(self,count)
    if cue.size():particles()
    if red>0:
        draw_rect(r,Color(1,.13,.1,red*2))
        draw_rect(r,Color.RED,false,2)
    if flash>0 or held:
        draw_rect(r,Color(GOLD,.86 if held else flash*3),false,2)

func markings(canvas,edge,big):
    if row.has("rim") and turn<.5 and not (big and ink.expanded and ink.focus.size()==1):
        ink.trim.paint(canvas,row.rim,edge,big)
    if row.get("starred",false):canvas.word("★",size.x-18,size.y-19,13,GOLD)
    if row.get("locked",false) or row.get("junk",false):
        canvas.word("◆" if row.locked else "×",4,size.y-19,13,GOLD)

func tool_label(text,layout,color,line=0):
    var u=size.x/144
    var px=maxi(8,roundi(layout.z*u))
    # 牌缩到最小字号时按行高往下排，两行不能叠。
    var y=maxf(layout.y*u-px*.5,3+line*(px+2))
    var x=minf(layout.x*u,3) if px==8 else layout.x*u
    word(text,x,y,px,color,size.x-x-2 if px==8 else layout.w*u)
