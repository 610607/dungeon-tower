extends "res://table/ink.gd"
## Shared court face. Only a partial blend needs a second draw surface.
const Court=preload("res://card/court.gd")
const Report=preload("res://table/report.gd")
var row
var role
var turn
var closing_back
var surface:SubViewport
var display:TextureRect

static func choices(size,n):
    var boxes=[]
    for i in n:
        boxes.append(Rect2(size.x*(.03+.94*i/n),size.y*.82,size.x*.94/n,size.y*.16))
    return boxes

static func blend(amount,kind=""):
    if kind=="tree":return clampf(amount,0,1)
    return clampf((amount-.45)*10,0,1)

static func update(node):
    var weight=blend(node.reader_amount,node.row.kind)
    if weight<=0 or weight>=1:
        if node.overlay:
            node.overlay.display.hide()
            node.overlay.display.queue_free()
            node.overlay.surface.queue_free()
            node.overlay=null
            node.queue_redraw()
        return
    if not node.overlay:
        var viewport=SubViewport.new()
        viewport.size=Vector2i(320,426)
        viewport.transparent_bg=true
        viewport.disable_3d=true
        viewport.canvas_item_default_texture_filter=Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
        node.add_child(viewport)
        var face=new()
        face.ink=node.ink
        face.mouse_filter=Control.MOUSE_FILTER_IGNORE
        face.surface=viewport
        face.size=viewport.size
        viewport.add_child(face)
        var texture=TextureRect.new()
        texture.mouse_filter=Control.MOUSE_FILTER_IGNORE
        texture.texture=viewport.get_texture()
        texture.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
        node.add_child(texture)
        texture.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
        face.display=texture
        node.overlay=face
    var face=node.overlay
    face.display.modulate.a=weight
    if is_same(face.row,node.row) and face.role==node.role and face.turn==node.turn and face.closing_back==node.closing_back:return
    face.row=node.row
    face.role=node.role
    face.turn=node.turn
    face.closing_back=node.closing_back
    face.surface.render_target_update_mode=SubViewport.UPDATE_ONCE
    face.queue_redraw()

func _draw():
    var edge=Color(row.edge)
    paint(self,edge,ink.trim.frame(self,edge,true))

static func paint(node,edge,inset):
    var b=node.ink
    var row=node.row
    var u=node.size.x/320
    var art=b.sky.paint(node,row,edge,true,inset,[0,0,199,128,120],198*u)
    var night=Color("#141323")
    # The upper field ends at y=198. The wash still has transparency here.
    node.draw_rect(Rect2(6*u,197*u,308*u,19*u),night)
    node.sprite("court_fade",row.art,art)
    node.wash(Rect2(6*u,146*u,308*u,69*u),Color(night,0),night)
    node.draw_rect(Rect2(6*u,215*u,308*u,205*u),night)
    node.draw_line(Vector2(8,188)*u,Vector2(312,188)*u,edge.darkened(.35),2*u)
    for x in [10,310]:node.draw_circle(Vector2(x,188)*u,3*u,edge)
    var talent=row.kind=="tree"
    var report=row.kind in ["report","floorGoal"]
    var previous=node.turn>=.5 or node.closing_back
    var side=(row.back if previous else row.front) if report else talent_side(node) if talent else b.court.bounty.content(node)
    var lines=side.lines
    var actions=row.buttons if report or talent else side.actions
    var style=Court.Folio.TALENT if talent else Court.Folio.STANDARD if report else Court.Folio.CONTRACT
    var plan=Court.folio([style,lines.size(),actions.size()])
    node.word(row.name,32*u,21*u,roundi(30*u),b.WHITE,222*u)
    node.word(side.badge,32*u,(plan[0]-9)*u,roundi(18*u),edge,139*u)
    for i in lines.size():
        node.word(lines[i],plan[1]*u,(plan[2]+i*plan[3]-plan[4]*.5)*u,roundi(plan[4]*u),edge if not i and not talent else Color("#f5e6ce"),266*u)
    if side.has("data"):Report.body(node,side,edge)
    var rule=plan[5]*u
    for direction in [-1,1]:
        var x=160*u
        var end=x+direction*140*u
        node.draw_polygon([Vector2(x,rule),Vector2(end,rule),Vector2(end,rule+1),Vector2(x,rule+1)],[edge,Color(edge,0),Color(edge,0),edge])
    if talent:
        var center=Vector2(160,plan[5])*u
        node.draw_colored_polygon([center+Vector2.UP*4*u,center+Vector2.RIGHT*4*u,center+Vector2.DOWN*4*u,center+Vector2.LEFT*4*u],edge)
        var note=actions[0].label
        if actions[0].disabled:
            node.word(note,25*u,(plan[6]-9.5)*u,roundi(19*u),edge,270*u,true)
        else:
            var width=minf(b.art_font.get_string_size(note,0,-1,roundi(23*u)).x,80*u)
            node.word(note,130*u-width,(plan[6]-11.5)*u,roundi(23*u),edge,80*u)
            preload("res://table/talents.gd").coin(node,Vector2(153,376)*u,u)
            node.word(row.cost,177*u,(plan[6]-11)*u,roundi(22*u),Color("#ffd37e"),113*u)
        return
    for i in actions.size():
        var offset=7+i*3
        var color=Color("#afa3b5") if actions[i].get("disabled",false) else Color("#ffcf81")
        var text=actions[i].get("back",actions[i].label) if previous else actions[i].label
        node.word(text,(plan[offset]-plan[offset+1]*.5)*u,(plan[6]-11)*u,roundi(22*u),color,plan[offset+1]*u,true)
        if plan[offset+2]:node.draw_rect(Rect2(plan[offset+2]*u,374*u,1,22*u),Color("#806149"))

    if row.kind=="report" and node.role=="focus":
        var width=absf(cos(node.turn*PI))
        if width<.68:
            var flash=pow(1-width/.68,1.5)
            var x=node.size.x if node.turn<.5 else 0.0
            var stripe=Rect2(x,node.size.y*.02,2/maxf(.001,width),node.size.y*.96)
            var light=Color("#fff7dd",flash)
            var tint=Color(edge,flash)
            var cap=stripe.size.y*.24
            node.wash(Rect2(stripe.position,Vector2(stripe.size.x,cap)),tint,light)
            node.draw_rect(Rect2(x,stripe.position.y+cap,stripe.size.x,stripe.size.y-2*cap),light)
            node.wash(Rect2(x,stripe.end.y-cap,stripe.size.x,cap),light,tint)

static func talent_side(node):
    var lines=[]
    var line=""
    for c in node.row.desc:
        if node.ink.art_font.get_string_size(line+c,0,-1,20).x>265 and not c in "。，、；":
            lines.append(line)
            line=""
        line+=c
    lines.append(line)
    return {"badge":node.ink.txt.l.courtText[node.row.branch]+" · "+node.row.badge,"lines":lines}
