extends RefCounted
const Layout=preload("res://card/layout.gd")

static func columns(width):
    return 4 if width<=480 else maxi(1,floori((width-12)/100))

static func shelf_width(width):
    return minf(92,(width-24)/columns(width)-8)

static func hand_width(width):
    return clampf(width*.17,62,86)

static func seat(b,kind,p):
    for h in b.hits:
        if h.has("pos") and h.kind==kind and h.rect.has_point(p):return h
    return null

static func own_seat(b,slot):
    return slot!=null and b.press.get("zone")=="seat" and slot.rect==b.press.rect

static func pose(b):
    var p=b.pointer
    var row=b.model.cards[b.drag]
    if b.focus.size():
        if b.grip.pose.has_area():return b.grip.pose
        var extent=Vector2(32,32)
        return Rect2(p-extent/2,extent)
    var slot=seat(b,row.kind,p)
    if slot!=null:
        if b.press.get("zone")!="seat":return slot.rect
        var w=roundf(slot.rect.size.x)
        var center=slot.rect.get_center()
        if own_seat(b,slot):
            var grab=(b.origin-b.press.rect.position)/b.press.rect.size
            center=p+(Vector2(.5,.5)-grab)*Vector2(w,w*152/112)
            center.y-=6+(37 if b.flow.finger>=0 else 0)
        var size=Vector2(w,w*196/144)
        return Rect2(center-size*.5,size)
    var hand=p.y>=b.hand_drop.top(b)
    var width=hand_width(b.size.x) if hand else shelf_width(b.size.x)
    var src=b.press.rect
    var grip=(b.origin-src.position)/src.size
    var peer=b.flow.hit(p,b.drag) if hand or row.location=="field" else {}
    var paired=hand and peer.get("zone")=="hand"
    var pin=paired or (hand and b.hands.is_empty())
    var cx=peer.rect.get_center().x if paired else b.size.x*.5
    var q=Layout.carry([p.x,p.y,width,grip.x,grip.y,float(peer.get("zone")=="grid" and row.location=="field"),
        float(b.flow.finger>=0),float(hand),cx,float(pin),0,b.size.x,b.hand_drop.top(b) if b.hand_drop.floating(b) else b.dock+39,b.size.y])
    var extent=Vector2(width,width*1.36)
    return Rect2(Vector2(q[0],q[1])-extent*.5,extent)

# A slot is hit at its resting rectangle. The peer may already have moved.
static func give_way(b):
    if b.focus.size() or b.drag=="":return
    var kind=b.model.cards[b.drag].kind
    var target=seat(b,kind,b.pointer)
    var peer=""
    if target:
        var uid=b.model.floors[b.fi][kind][target.pos]
        if uid!=null:peer=kind+":"+str(int(uid))
    elif b.press.get("zone")=="seat" and b.body.has_point(b.pointer) and b.pointer.y<minf(b.dock,b.hand_drop.top(b)):
        var hit=b.flow.hit(b.pointer,b.drag)
        if hit.get("zone")=="grid" and b.model.cards[hit.card].kind==kind and b.groups.get(hit.card,[]).size()==1:
            peer=hit.card
    if not peer or peer==b.drag or not b.actors.has(peer) or b.flights.states.has(peer):return
    var node=b.actors[peer]
    var delta=b.press.rect.get_center()-node.goal.get_center()
    var pose=Layout.yield_pose([delta.x,delta.y])
    b.yielded[peer]=node.goal
    if target:node.get_parent().move_child(node,-1)
    node.goal.position+=Vector2(pose[0],pose[1])
    node.tilt=pose[2]
    node.moving=node.box!=node.goal

static func land_peer(b,key):
    if b.yielded.has(key) and b.actors.has(key):
        var node=b.actors[key]
        var delta=b.press.rect.get_center()-node.box.get_center()
        node.velocity.x-=4*delta.y
        node.velocity.y+=4*delta.x
    b.flights.start(b,key,true)
