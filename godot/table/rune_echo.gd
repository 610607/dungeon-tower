extends RefCounted
## Keep the destination tint separate from selection, previews and the travelling tile.
var key=""
var pos=-1
var age=0.0
var duration=0.0
var level=0.0
var color=Color.WHITE

func clear(b):
    if key!="" and b.actors.has(key):b.actors[key].queue_redraw()
    key=""
    pos=-1
    level=0.0

func pulse(b,index,glyph,seconds):
    clear(b)
    if b.focus.size()!=1 or not b.expanded:return
    key=b.focus[0]
    pos=int(index)
    color=b.rune_color(glyph)
    duration=seconds
    age=0.0
    level=1.0
    if b.actors.has(key):b.actors[key].queue_redraw()

func step(b,dt):
    if key=="":return false
    if b.focus.size()!=1 or b.focus[0]!=key or not b.expanded or not b.actors.has(key):
        clear(b)
        return true
    age+=minf(.05,dt)
    var value=1-floorf(age*40+.00001)*.025/duration
    if value<=0:
        clear(b)
        return true
    if value==level:return false
    level=value
    b.actors[key].queue_redraw()
    return true
