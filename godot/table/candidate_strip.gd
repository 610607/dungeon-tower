extends RefCounted
## Mirrors spreadGeometry's single rail. Collection order survives replacing
## either detail. The two source views have no card hit, drag or inventory ID.
const Layout=preload("res://card/layout.gd")
const Tile=preload("res://table/tile.gd")
var order=[]
var views={}
var foremost=""
var paired=false
var origin=Rect2()

func reset():
    order.clear()
    foremost=""
    paired=false
    origin=Rect2()
    for node in views.values():node.queue_free()
    views.clear()

# Before markFocus the row has no selection. When opening a seat the
# reader inset is still zero, so spreadGeometry initially uses two rows.
static func opening_scroll(view,count,base_width,pair):
    if pair:return roundf(Layout.candidates(view,count)[3])
    var cols=count if count<=5 else ceili(count*.5)
    var width=clampf(base_width*.91,88,138)
    return roundf(maxf(0,width*(1+.55*(cols-1))-(view.x-24)))

static func geometry(view,count,selected):
    var base=Layout.candidates(view,count)
    var w=base[1]
    var wide=w*1.05
    var gaps=selected.size()-int(0 in selected)
    var ordinary=count-1-gaps
    var room=view.x-24
    var pitch=base[2]
    if gaps: pitch=clampf((room-w-wide*gaps)/maxi(ordinary,1),w*.52,pitch)
    var span=w+pitch*ordinary+wide*gaps
    var x=(view.x+minf(span,room))*.5-w
    var left=[]
    for i in count:
        if i:x-=wide if i in selected else pitch
        left.append(x)
    return {"width":w,"y":base[4],"left":left,"limit":maxf(0,span-room)}

func source(b,key,rect):
    var node=views.get(key)
    if not node:
        node=Tile.new()
        node.mouse_filter=Control.MOUSE_FILTER_IGNORE
        node.ink=b
        node.key="source/"+key
        b.layers.sources.add_child(node)
        views[key]=node
        # When a candidate becomes the new detail, keep its source in place.
        if b.actors.has(key) and b.actors[key].box.size.x<=rect.size.x*1.1:
            node.box=b.actors[key].box
            node.angle=b.actors[key].angle
    node.show()
    if node.row!=b.model.cards[key]:
        node.row=b.model.cards[key]
        node.queue_redraw()
    node.target(rect,"source",1,0,b.view,false)
    b.hits.append({"id":node.key,"source":key,"zone":"tray","rect":rect})
    return node

func draw(b,list):
    var pair=b.focus.size()==2
    var first=order.is_empty() or (pair and not paired) or b.focus.any(func(k):return not order.has(k))
    if first:
        if not origin.has_area():origin=b.actors[b.focus[0]].box
        order=b.focus+list
        foremost=""
        b.tray_offset=0
    paired=pair
    for k in views.keys():
        if k not in b.focus:
            views[k].queue_free()
            views.erase(k)
        else:views[k].hide()
    var current=b.focus[1-b.anchor] if pair else b.focus[0]
    var shape=geometry(b.size,order.size(),b.focus.map(func(k):return order.find(k)))
    var w=shape.width
    if current!=foremost:
        if not first:b.tray_offset=b.size.x*.5-shape.left[order.find(current)]-w*.5
        foremost=current
    b.tray_offset=clampf(b.tray_offset,0,shape.limit)
    var scroll=opening_scroll(b.size,order.size(),origin.size.x,pair) if first else 0.0
    var extent=Vector2(w,w*152/112)
    b.layers.sources.show()
    for i in range(order.size()-1,-1,-1):
        var key=order[i]
        var x=shape.left[i]+shape.limit-roundf(shape.limit-b.tray_offset)
        if x<=-w or x>=b.size.x or not b.model.cards.has(key):continue
        var u=1.0-2.0*i/maxi(1,order.size()-1)
        var lift=7 if key==current else 4 if key in b.focus else 0
        var curve=(u*u-.5)*w*.06
        var top=roundf(shape.y+2)+curve-lift
        var rect=Rect2(Vector2(x,top),extent)
        var node
        if lift:
            node=source(b,key,rect)
        else:
            b.tile(key,rect,"tray",1,u*.047)
            node=b.actors.get(key)
            if node:
                # offsetLeft/Top in the reference exclude the visual arc.
                node.rail_cell=Rect2(Vector2(roundf(x),roundf(shape.y+2)),extent)
        if first and node and origin.has_area():
            var start=origin.get_center()-Vector2(scroll,0)
            var initial=extent*minf(1,origin.size.x/w)
            node.box=Rect2(start-initial*.5,initial)
            node.velocity=Vector4.ZERO
            node.angle=0
            node.angular_speed=0
            node.moving=true
    if views.has(current):b.layers.sources.move_child(views[current],-1)

func advance(b,dt,changed):
    if not b.layers.sources.visible:return false
    var active=false
    for node in views.values():
        if node.visible and node.advance(dt,changed):active=true
    return active
