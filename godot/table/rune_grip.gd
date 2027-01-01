extends RefCounted
## Screen-space tracking is separate from the real drop target in Flow.drop.
const Layout=preload("res://card/layout.gd")
var elapsed=0.0
var slip=0.0
var speed=0.0
var previous=Vector2.ZERO
var index=-1
var entered=0.0
var crossing=false
var pose=Rect2()
var angle=0.0
var delta=0.0
var grab=Vector2.ZERO
var icon=0.0

# Same dimensions for layout, hit testing, release and drag.
static func width_for(view):
    return clampf(minf(view.x*.23,view.y*.13),57,104)

static func tray(view):
    var w=minf(view.x,720)
    var h=maxf(110,width_for(view)*152/112+41)
    return Rect2((view.x-w)*.5,view.y-h,w,h)

static func pin(view,offset,x):
    var bounds=tray(view)
    var pitch=roundf(width_for(view))+7
    var pad=minf(bounds.size.x*.5,16+pitch*.5)
    var at=clampf(x-bounds.position.x,pad,bounds.size.x-pad)
    return maxi(0,floori((offset+at-16)/pitch))

var prior_choice=-1
var intent=null

func reset():
    prior_choice=-1
    intent=null
    elapsed=0
    index=-1
    entered=0
    slip=0
    crossing=false
    angle=0
    pose=Rect2()
    icon=0

func step(b,dt):
    if b.drag=="" or b.focus.is_empty() or b.model.cards[b.drag].kind!="glyph":return
    if elapsed==0:previous=b.origin
    delta=dt
    speed=previous.distance_to(b.pointer)/maxf(.001,dt)
    previous=b.pointer
    elapsed+=dt
    b.pointer_dirty=true

func aim(b,target,other):
    var next=int(target.socket.pos) if target.has("socket") else -1
    if next!=index:
        slip=0
        if index<0:entered=elapsed
        index=next
    var card=b.actors[b.focus[0]].goal
    if next>=0 and other!="" and other!=b.drag and not b.previews.is_empty():
        slip=minf(1,slip+delta*8)
        var peer=b.actors[other]
        b.yielded[other]=peer.goal
        var point=(peer.goal.get_center()-card.position)*320/card.size.x
        point.x=43
        var aside=Layout.aside([card.position.x,card.position.y,card.size.x,point.x,point.y,slip])
        var size=Vector2.ONE*aside[2]
        peer.goal=Rect2(Vector2(aside[0],aside[1])-size*.5,size)
        # Layout.aside already eases the displacement. A second spring delays
        # the small icon and produces the wrong origin on quick releases.
        peer.tilt=aside[3]
        peer.angle=peer.tilt
        peer.box=peer.goal
        peer.velocity=Vector4.ZERO
        peer.moving=false
        peer.was_active=true
    angle=0
    var pull=b.press.get("zone")=="slot"
    grab=Vector2(.5,.68*112/152) if pull else (b.origin-b.press.rect.position)/b.press.rect.size
    crossing=not pull and b.pointer.y<tray(b.size).position.y-(0 if crossing else 12)
    if next>=0 and not (speed>480 and elapsed-entered<.1):
        var snap=38*card.size.x/320
        icon=1
        pose=Rect2(target.rect.get_center()-Vector2.ONE*snap*.5,Vector2.ONE*snap)
        return
    icon=.34 if crossing else 0
    var full=62 if pull else roundf(width_for(b.size))
    var width=55 if crossing else full
    var center=b.pointer+(Vector2(.5,.5)-grab)*Vector2(full,full*152/112)
    center.y-=6+(37 if b.flow.finger>=0 else 0)
    var pulse=sin(PI*minf(1,elapsed/.185))
    match b.model.cards[b.drag].get("effect"):
        "burn":center.y-=pulse*6
        "poison":width+=pulse*4
        "fear":angle=.075*sin(elapsed/.024)*pulse
    var extent=Vector2(width,width*1.36)
    pose=Rect2(center-extent*.5,extent)
