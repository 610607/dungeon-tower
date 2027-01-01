extends RefCounted
## Translate the shared pileMotion states into one pose per entity.
const Layout=preload("res://card/layout.gd")
const CurveClock=preload("res://table/dock_motion.gd")
const OPEN=.235
const CLOSE=.2
var home=Rect2()
var hand=false
var elapsed=0.0
var amount=0.0
var start=0.0
var angle=0.0
var clip=Rect2()

func open(b,h):
    if not b.flow.send("pile","open"):return
    b.flow.send("pileMotion","open")
    b.pile=b.groups[h.card].duplicate()
    b.pile_scroll=0
    home=h.rect
    hand=h.zone=="hand"
    angle=b.actors[h.card].angle
    elapsed=0
    amount=0

func close(b,immediate):
    if b.flow.states.pileMotion=="closed":
        b.pile=[]
        return
    if b.flow.states.pileMotion!="closing":
        b.flow.send("pileMotion","close")
        start=amount
        elapsed=0
    if immediate:finish(b)

func finish(b):
    b.flow.send("pileMotion","settle")
    b.pile=[]
    b.dirty=true

func step(b,dt):
    var phase=b.flow.states.pileMotion
    if phase not in ["opening","closing"]:return
    var opening=phase=="opening"
    var duration=OPEN if opening else CLOSE
    elapsed+=dt
    var t=CurveClock.sample_curve(elapsed/duration,.22,.69,.31,1)
    amount=t if opening else start*(1-t)
    b.dirty=true
    if elapsed>=duration:
        if opening:b.flow.send("pileMotion","arrive")
        else:finish(b)

func borrowed(b):
    return not b.guests.browsing and b.flow.states.pile=="borrowed" and b.focus.size()==1 and not b.expanded and b.refinery.recipe.is_empty()

func draw(b):
    var guests=b.guests.browsing
    var from_hand=hand and not guests
    var origin=b.pile_origin if guests else home.get_center()
    var base=b.dock if not from_hand else home.position.y
    var rail=b.size.y-38 if b.drag!="" and b.hands.is_empty() and b.tab=="store" else b.dock
    var bottom=rail-(0 if borrowed(b) else 54)
    var height=b.size.y if from_hand else bottom
    var s=Layout.spread([b.size.x,height,origin.x,origin.y,b.pile.size(),float(from_hand),base,b.size.y])
    clip=Rect2(s[0],s[1],s[2],s[3])
    var closing=b.flow.states.pileMotion=="closing"
    var animating=closing or b.flow.states.pileMotion=="opening"
    var bounds=clip if s[8] else b.view
    if animating and s[8]:
        var start_clip=home.grow(14)
        bounds=Rect2(start_clip.position.lerp(clip.position,amount),start_clip.size.lerp(clip.size,amount))
    b.use_layer("spread",bounds)
    b.pile_limit=maxf(0,s[10+(b.pile.size()-1)*3]+s[5]+6-s[3])
    b.pile_scroll=clampf(b.pile_scroll,0,b.pile_limit)
    for i in range(b.pile.size()-1,-1,-1):
        var k=b.pile[i]
        if k in b.focus or k==b.drag:continue
        var r=Rect2(s[0]+s[9+3*i],s[1]+s[10+3*i]-b.pile_scroll,s[4],s[5])
        if not clip.intersects(r):continue
        var tilt=s[11+3*i]
        if animating:
            var depth=mini(i,4)
            r=Rect2((home.position+Vector2(2,-3)*depth).lerp(r.position,amount),home.size.lerp(r.size,amount))
            tilt=lerpf(angle+depth*.022,tilt,amount)
        b.tile(k,r,"spread",1,tilt)
        if not b.actors.has(k):continue
        var node=b.actors[k]
        if animating:
            node.box=r
            node.angle=tilt
            node.velocity=Vector4.ZERO
            node.moving=false
        if closing:b.hits.pop_back()
