extends RefCounted
## A hover only changes the open pile. It never edits the collection.
var candidate=""
var rest=Vector2.ZERO
var elapsed=0.0
var revealed=false
var marker=Rect2()

func reset():
    candidate=""
    elapsed=0
    revealed=false
    marker=Rect2()

func cancel(b):
    if revealed:b.flow.close_pile()
    reset()

func step(b,dt):
    if b.drag=="" or not b.focus.is_empty() or b.pile.size() or b.flow.states.input!="held":return
    var hit=b.flow.hit(b.pointer,b.drag)
    var key=hit.get("card","")
    if hit.get("zone")!="hand" or b.groups.get(key,[]).size()<2 or b.drag in b.groups[key]:
        candidate=""
        return
    var r=hit.rect
    if absf(b.pointer.x-r.get_center().x)>r.size.x*.26:
        candidate=""
        return
    if candidate!=key or b.pointer.distance_to(rest)>6:
        candidate=key
        rest=b.pointer
        elapsed=0
        return
    elapsed+=dt
    if elapsed*1000>b.flow.clock.reveal:
        b.stack.open(b,hit)
        revealed=b.pile.size()>0
        b.dirty=true

# input ends before drop() runs. The carry still owns the dock until clear_pointer().
func floating(b):
    return b.drag!="" and b.tab=="store" and b.focus.is_empty() and b.hands.is_empty() and b.flow.states.dock=="low"

func card_width(view):
    if view.x<=720:return clampf(view.x*.17,56,76)
    return maxf(72,clampf(minf(view.x*.08,view.y*.108),56,128)*.8)

func top(b):
    if not floating(b):return b.dock+34
    return b.size.y-(card_width(b.size)*.514+9)

func draw_empty(b):
    var y=top(b)
    var w=b.size.x
    var width=w if w<=720 else minf(maxf(980,card_width(b.size)*11+144),w*.94)
    var x=maxf(12,(w-width)*.5)
    b.layer.commands.append(["wash",Rect2(0,y-34,w,34),Color("#0f0b1b00"),Color("#0f0b1be8")])
    b.layer.commands.append(["hand_target",Rect2(0,y,w,b.size.y-y),x,b.txt.l.handHint])

func locate(b,p,hit):
    var zone=hit.get("zone")
    if zone=="spread" and revealed:
        return {"kind":"member","key":hit.card,"right":p.x>hit.rect.get_center().x}
    if p.y<top(b):return {}
    if zone=="hand":
        var dx=p.x-hit.rect.get_center().x
        if absf(dx)<hit.rect.size.x*.26:
            return {"kind":"group","key":hit.card}
        return {"kind":"edge","key":hit.card,"right":dx>0}
    return {"kind":"tail"}

func preview(b):
    if b.pointer.y<top(b) and not revealed and not marker.has_area():return
    var hit=b.flow.hit(b.pointer,b.drag)
    var target=locate(b,b.pointer,hit)
    var line=Rect2()
    if target.get("kind") in ["member","edge"]:
        var r=hit.rect
        line=Rect2(r.end.x if target.right else r.position.x,r.position.y,2,r.size.y)
    if marker!=line:
        marker=line
        b.layers.air.commands.clear()
        if line.has_area():b.layers.air.commands.append(["draw_rect",line,b.GOLD])
        b.layers.air.queue_redraw()

func insert(b,entries,key,target):
    if target.kind=="tail":
        entries.append(key)
        return true
    for i in entries.size():
        var entry=entries[i]
        if not target.key in b.flatten([entry]):continue
        match target.kind:
            "member":
                if not entry is Dictionary:return false
                for j in entry.entries.size():
                    if target.key in b.flatten([entry.entries[j]]):
                        entry.entries.insert(j+int(target.right),key)
                        return true
                return false
            "edge":entries.insert(i+int(target.right),key)
            "group":
                if entry is Dictionary:entry.entries.append(key)
                else:entries[i]={"name":b.txt.t.deck,"entries":[entry,key]}
        return true
    return false
