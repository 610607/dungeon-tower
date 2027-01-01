extends RefCounted

# Use the existing pile reader so a guest can occupy only one layer.
var browsing=false
var keys=[]
var last={}

func sync(b):
    var next=[]
    for row in b.live.visitors:
        if row.key in next:continue
        next.append(row.key)
        b.model.cards[row.key]=row
        if row.key in b.focus:last=row
    if not last.is_empty() and not last.key in next:
        if last.key in b.focus:
            last=last.duplicate()
            last.expired=true
            b.model.cards[last.key]=last
        else:
            b.model.cards.erase(last.key)
            last={}
    for k in keys:
        if k in next:continue
        if k in b.focus and b.model.cards.has(k):
            last=b.model.cards[k].duplicate()
            last.expired=true
            b.model.cards[k]=last
        else:b.model.cards.erase(k)
    keys=next
    if browsing:
        if not b.pile.size():browsing=false
        elif keys.size():b.pile=keys.duplicate()
        elif b.focus.is_empty():b.flow.close_pile()

func open(b):
    if keys.is_empty() or not b.pile.is_empty():return
    if not b.flow.send("pile","open"):return
    browsing=true
    b.pile=keys.duplicate()
    b.pile_scroll=0
    b.pile_origin=Vector2(b.size.x*.5,b.body.position.y)
    b.dirty=true

# Horizontal coordinates use the same 390-wide table space as the defenders.
const WIDTH=237.484375
const CARD=46.796875
const GAP=2.921875
const STEP=CARD+GAP
var floor_index=-1
var offset=0.0
var limit=0.0
var scale_x=1.0
var area=Rect2()
const TAIL_SHADOW=7.0
var slide={}

func forward(b):
    if offset>=limit:return
    slide={"from":offset,"to":minf(limit,offset+.8*WIDTH),"age":0.0}
    b.speed=0

func step(b,dt):
    if slide.is_empty():return
    if b.collapsed or b.fi!=floor_index or b.focus.size() or b.pile.size() or b.flow.states.input!="idle":
        slide.clear()
        return
    slide.age+=dt
    var phase=clampf(slide.age/(b.flow.clock.settle*.001),0,1)
    move_to(b,lerpf(slide.from,slide.to,smoothstep(0,1,phase)))
    if phase>=1:slide.clear()

func remaining(first,count):
    var visible=floori((WIDTH-first-CARD*.5)/STEP)+1
    return maxi(0,count-visible)


func pan(b,amount):
    b.speed=0
    slide.clear()
    move_to(b,offset+amount/scale_x)

func move_to(b,value):
    var next=clampf(value,0,limit)
    if next==offset:return
    # Only scrolling is immediate. Arrivals and returns keep their springs.
    for node in b.layers.visitors.get_children():
        node.box.position.x+=(offset-next)*scale_x
    offset=next
    b.dirty=true

func measure(fi,count):
    if fi!=floor_index:
        floor_index=fi
        offset=0
    var extra=count*STEP-GAP+3-WIDTH
    limit=maxf(0,roundf(extra+TAIL_SHADOW))
    offset=clampf(offset,0,limit)
    return maxf(0,-extra*.5)-offset

func draw(b,x,ratio):
    sync(b)
    scale_x=ratio
    area=Rect2(Vector2(x,40)+Vector2(107.375,8)*ratio,Vector2(WIDTH,66.453125)*ratio)
    b.use_layer("visitors",area)
    b.hits.append({"id":"","rect":area,"lane":true})
    var first=measure(b.fi,keys.size())
    for i in keys.size():
        var left=first+i*STEP
        if left+CARD<=0 or left>=WIDTH:continue
        var rect=Rect2(area.position+Vector2(left,1.46875)*ratio,Vector2(CARD,63.5)*ratio)
        var n=b.hits.size()
        b.tile(keys[i],rect,"seat")
        if b.hits.size()>n:b.hits[-1].lane=true
    var more=remaining(first,keys.size())
    if more>0 and not browsing:
        b.layer=b.layers.badges
        var extent=Vector2(28+maxi(0,str(more).length()-1)*7,35)*ratio
        var rect=Rect2(area.end.x-extent.x,area.get_center().y-.5*extent.y,extent.x,extent.y)
        b.panel(rect,"#19152de6")
        b.layer.commands.append(["draw_rect",rect,b.GOLD.darkened(.55),false,1])
        b.button("visitors","+"+str(more),rect,b.GOLD,12)
        b.hits[-1].lane=true
        b.hits[-1].rect=rect.grow_individual(maxf(0,36-extent.x),maxf(0,18-extent.y*.5),0,maxf(0,18-extent.y*.5))

func describe(b,node,r,w,h,y):
    var t=b.txt.l.encounter
    var rows=[[t.job,b.txt.people.get(r.id,r.id)+(" · "+t.captain if r.leader else "")],[t.nature,r.persona]]
    if r.captive:
        rows.append([t.ability,r.ability])
        rows.append([t.reward,t.magic+" +"+b.short_num(r.ransom)])
    else:
        rows.append([t.hp,b.short_num(ceili(r.hp))+" / "+b.short_num(r.max)])
        rows.append([t.sp,b.short_num(ceili(r.sp))+" / "+b.short_num(r.limit)])
    var pitch=(h-y-44)/rows.size()
    var px=clampi(int(pitch*.7),10,17)
    for i in rows.size():
        var top=y+pitch*(i+.5)-px*.5
        node.word(rows[i][0],12,top,px,b.DIM,w*.22)
        node.word(rows[i][1],w*.29,top,px,b.WHITE,w*.66)
    var action=t.jail if r.captive else t.unmark if b.live.watch==r.uid else t.mark
    if r.get("expired",false):action=t.expired
    elif not r.captive and not b.live.capture:action=b.txt.l.play.locked
    elif not r.captive and b.live.watch!=r.uid:
        if r.leader and not b.live.leader:action=t.closed
        elif b.live.full:action=t.full
    node.draw_line(Vector2(12,h-42),Vector2(w-12,h-42),b.GOLD.darkened(.55))
    node.word(action,8,h-32,16,b.DIM if r.get("expired",false) else b.GOLD,w-16,true)

func reset():
    slide.clear()
    floor_index=-1
    offset=0
    limit=0
    area=Rect2()
    browsing=false
    keys=[]
    last={}

func act(b):
    if b.focus.size()!=1:return
    var k=b.focus.front()
    var r=b.model.cards[k]
    var actor=b.actors[k]
    if r.get("expired",false) or not k in keys:
        b.flow.close_focus()
        return
    if r.captive:
        b.flow.close_focus()
        b.flow.close_pile()
        b.court.open(b,"jail")
        var wanted="jail:"+str(int(r.prisonId))
        for row in b.court.refresh(b).cards:
            if row.id==wanted:
                b.model.cards["city:"+wanted]=row
                b.flow.card_tap({"card":"city:"+wanted,"zone":"town"})
                break
        return
    var marked=b.live.watch==r.uid
    if not marked and (not b.live.capture or b.live.full or (r.leader and not b.live.leader)):
        actor.red=.24
        return
    if b.flow.command(["watch",0 if marked else r.uid]).ok:b.flow.close_focus()
    else:actor.red=.24
