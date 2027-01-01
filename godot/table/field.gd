extends RefCounted
## 光池共用白色透明纹理，颜色、位置和裁切由本次牌面决定。
const Art=preload("res://card/art.gd")
const Type=preload("res://card/typography.gd")
const ThemeData=preload("res://card/theme.gd").DATA
var shapes={}
var pool=radial(false)
var ellipse=radial(true)

static func radial(solid):
    var tex=GradientTexture2D.new()
    tex.width=256
    tex.height=256
    tex.fill=GradientTexture2D.FILL_RADIAL
    tex.fill_from=Vector2(.5,.5)
    tex.fill_to=Vector2(1,.5)
    tex.gradient=Gradient.new()
    tex.gradient.offsets=PackedFloat32Array([.986 if solid else 0.,1.])
    tex.gradient.colors=PackedColorArray([Color.WHITE,Color(1,1,1,0)])
    return tex

static func light(node,texture,clip,center,radius,color):
    var area=Rect2(center-radius,2*radius)
    var to=area.intersection(clip)
    if not to.has_area():return
    var ratio=texture.get_size()/area.size
    var source=Rect2((to.position-area.position)*ratio,to.size*ratio)
    node.draw_texture_rect_region(texture,to,source,color)

static func glow(row,edge):
    if row.get("light"):return Color(row.light)
    if row.kind=="glyph" and row.get("glow")!=null:return Color.hex((int(row.glow)<<8)|255)
    return edge

func grounded(node,clip,center,span,color):
    var style=ThemeData.ground
    var floor_point=center+Vector2.DOWN*span*style.height
    var unit=Vector2(1,style.scale)*span
    light(node,pool,clip,floor_point,unit*style.halo,Color(color,style.haloAlpha.hex_to_int()/255.))
    light(node,pool,clip,floor_point,unit*style.cast,Color(style.castInk))
    light(node,ellipse,clip,floor_point,unit*Vector2(style.rx,style.ry),Color(style.ink))
    light(node,pool,clip,center-Vector2.DOWN*span*style.rise,Vector2.ONE*span*style.radius,Color(color,style.backAlpha.hex_to_int()/255.))

static func tone_color(row,edge):
    var hot=row.id in ["fox","brazier"] or row.get("effect")=="burn"
    return Color(ThemeData.hot) if hot else Color(ThemeData.lord) if row.kind=="boss" else glow(row,edge)

static func night_color(row,edge):
    return tone_color(row,edge).lerp(Color(ThemeData.night),ThemeData.nightMix)

func paint(node,row,edge,big,inset,pose=null,cap=0.0):
    var extent=node.goal.size if node.role=="seat" else node.size
    var w=extent.x
    if cap>0:extent.y=cap
    var h=extent.y
    var rune=row.kind=="glyph"
    var tone=tone_color(row,edge)
    var night=night_color(row,edge)
    var width=320 if big else 112 if rune else 144
    var key=[width,rune]
    if not shapes.has(key):
        shapes[key]=Art.field([width,195 if not big and not rune else -1,float(rune)])
    var point=shapes[key]
    var field=Rect2(Vector2.ZERO,extent).grow(-w*(6 if big else 3)/width if node.role=="seat" else -inset)
    node.draw_rect(field,night)
    var step=w/width
    var clip=field.intersection(Rect2(0,0,w,point[1]*step))
    var focus=Vector2(point[2],point[3])*step
    for j in 2:
        light(node,pool,clip,focus,Vector2.ONE*point[4+j]*step,Color(tone,ThemeData.halo[j].hex_to_int()/255.))
    for i in range(6,point.size(),4):
        if cap>0 and (point[i+1]+point[i+2])*step>field.end.y:continue
        node.draw_rect(Rect2(point[i]*step,point[i+1]*step,point[i+2]*step,point[i+2]*step),Color(tone,point[i+3]/255))
    var scene=node.ink.txt.scenes
    if row.kind=="city" and scene.tiles.has(row.id):
        var tile=scene.tiles[row.id]
        var area=Art.region([w,h,scene.size[0],scene.size[1],scene.cols,tile.at,tile.focus,1])
        node.draw_texture_rect_region(node.ink.images.scenes,field,Rect2(area[0],area[1],area[2],area[3]))
        node.wash(Rect2(1,1,w-2,h*.5),Color("#0d0a1beb"),Color(night,0))
        node.wash(Rect2(1,h*.5,w-2,h*.5),Color(night,0),Color("#0f0c20fa"))
        if big:node.draw_rect(Rect2(1,h*.49,w-2,h*.51),Color("#100e20dc"))
        return Rect2()
    var size
    var center
    if pose!=null:
        size=pose[4]*w/320
        center=Vector2(pose[2],pose[3])*w/320
    elif big:
        size=169*w/320
        center=Vector2(199,134)*w/320
    elif node.role=="tool" or row.get("sheet")=="court":
        var tool=Type.tool_art(0,false,row.sheet=="portraits")
        size=tool.z*step
        center=Vector2(tool.x,tool.y)*step
    elif row.kind=="link":
        size=w*.74
        center=Vector2(w*.5,h*.61)
    elif rune:
        size=w*62/112
        center=Vector2(60,94)*w/112
    else:
        var station=node.station_face() and row.kind!="visitor"
        var face=Type.portrait([float(row.kind=="visitor" and not row.captive),float(station),0,float(row.id=="snow_wolf"),195])
        size=w*face[1]/144
        center=Vector2(face[2],face[3])*w/144
    if row.kind=="item":grounded(node,field,center,size,glow(row,edge))
    return Rect2(center-Vector2.ONE*size*.5,Vector2.ONE*size)
