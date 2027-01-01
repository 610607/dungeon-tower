extends RefCounted
## The visual centre includes the original top-left transform, but the
## spring always advances from its untransformed position.
const Paper=preload("res://paper.gd")
const Transit=preload("res://card/transport.gd")
var body=Paper.new()
var center:Vector2
var width:float
var grab:Vector2
var velocity=Vector3.ZERO
var blend:float
var rate=0.0
var cold=false
var landing=0.0
var zoom=1.0

func _init(b,node):
    var pull=b.press.get("zone")=="slot"
    cold=not pull
    grab=b.grip.grab
    center=b.origin if pull else node.box.get_center()
    width=36 if pull else node.box.size.x
    blend=1 if pull else 0

func step(node,dt):
    var held=node.held
    var icon=node.ink.grip.icon if held else float(node.role=="slot")
    var target=node.goal.get_center()
    var style=node.PROFILES.get(node.row.get("effect"),[])
    var weight=style[1 if icon==1 else 2] if style.size() else 1.0
    var frame=.038 if cold else minf(.038,dt)
    var delta=.035 if cold else minf(.035,dt)
    cold=false
    var pose=Paper.resize([frame*(1.48 if held else 1),1,1,
        center.x,velocity.x,target.x,1,center.y,velocity.y,target.y,1,width,velocity.z,node.goal.size.x,weight])
    var next=Vector2(pose[0],pose[2])
    var shift=next-center
    center=next
    velocity=Vector3(pose[1],pose[3],pose[5])
    width=pose[4]
    var sheet=Transit.project([frame*weight,blend,rate,icon,0,0,0,0,0,0,220,1,0,0,0,width,0,-1,0,0,0,0,0,0],
        1,1,center.x,center.y,width)
    blend=sheet[0]
    rate=sheet[1]
    body.advance([0,delta,float(held),grab.x,grab.y,shift.x,shift.y,0,float(held),.5,.5,
        1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0],[])
    zoom=1+.08*body.lift*(1-sheet[10])
    var extent=Vector2(sheet[13],sheet[14])
    var pivot=extent*.5+Vector2.ONE*10
    node.angle=node.tilt+.16*tanh(body.angle/.16)
    var visual=center+pivot.rotated(node.angle)*zoom-pivot
    node.box=Rect2(visual-extent*zoom*.5,extent*zoom)
    node.velocity=Vector4.ZERO
    node.moving=true
    if not held:
        landing+=frame
        if landing>=.195:
            node.box=node.goal
            node.angle=node.tilt
            node.moving=false
            node.rune_flight=null
