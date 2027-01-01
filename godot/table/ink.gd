extends Control
const ThemeData = preload("res://card/theme.gd").DATA
const GOLD = Color("#ffd18a")
const DIM = Color("#b7adbf")
const WHITE = Color("#fff1d8")
const NIGHT = Color("#100e1f")
const RARE = ["#c0bdcb","#6bd9a2","#72bcff","#c096ff","#ffc162","#ff8567"]
var ink
var images = {}
const Pixels=preload("res://table/pixel_type.gd")
# 屏幕像素与逻辑像素之比，由牌桌根节点更新。
var density=1.0

func span(text,px):
    return Pixels.width(text,px,ink.density)

# 只在牌桌根节点上调用，密度记在根节点。
func snap(value):
    return (value*density).round()/density if value is Vector2 else round(value*density)/density

# The rim and text follow the element. Only a card frame follows rarity.
static func rune_color(glyph):
    var value=glyph.get("glow")
    return Color.hex((int(value)<<8)|255) if value!=null else GOLD

func prepare(host,labels):
    ink = self
    texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
    Pixels.link()
    for id in ["portraits","treasury","faces48","hall","battle","scenes","court"] + labels.signs:
        var img = Image.new()
        if id in labels.signs:
            img.load_svg_from_string(host.asset(id),4)
        else:
            img.load_png_from_buffer(Marshalls.base64_to_raw(host.asset(id)))
        images[id] = ImageTexture.create_from_image(img)
        if id in ["portraits","faces48","court"]:
            fade_shoulders(img)
            images[id+"_fade"]=ImageTexture.create_from_image(img)
    var mask=preload("res://card/skin.gd").SKULL
    var skull=Image.create(11,8,false,Image.FORMAT_RGBA8)
    for j in mask.size():
        for x in mask[j].length():
            if mask[j][x]=="#":skull.set_pixel(x,j,Color("#cfc6e6"))
    images.skull=ImageTexture.create_from_image(skull)
    for i in labels.statPixels.size():
        var icon=Image.create(11,11,false,Image.FORMAT_RGBA8)
        for pixel in labels.statPixels[i]:
            icon.set_pixel(int(pixel[0]*.5),int(pixel[1]*.5),Color(pixel[2]))
        images["stat"+str(i)]=ImageTexture.create_from_image(icon)

func snap_rect(r):
    return Rect2(snap(r.position),snap(r.size))

# Only modify decoded source pixels, before uploading the full-size variant.
# One ramp per atlas. Miniatures continue to use the untouched source.
static func fade_shoulders(img):
    var pose=preload("res://card/art.gd").shoulder([128])
    var ramp=Gradient.new()
    ramp.offsets=PackedFloat32Array([pose[2],pose[4],pose[6],pose[8]])
    ramp.colors=PackedColorArray([Color.WHITE,Color(Color.WHITE,pose[5]/255),Color(Color.WHITE,pose[7]/255),Color.TRANSPARENT])
    for y in img.get_height():
        var distance=(47.5-y%48)/48
        if distance>=pose[0]/128:continue
        var alpha=ramp.sample(1-distance*128/pose[0]).a
        for x in img.get_width():
            var pixel=img.get_pixel(x,y)
            if pixel.a:
                pixel.a*=alpha
                img.set_pixel(x,y,pixel)

# 巡检用。记下本次重画里每一行字的位置、字号和压窄程度，平时为空。
var lettering=null

func note(line,at,room):
    var place=get_global_transform()
    if get_viewport()==ink.get_viewport():place=ink.get_global_transform().affine_inverse()*place
    var box=place*Rect2(at-Vector2(0,line.rise/ink.density),Vector2(line.width,line.size/ink.density))
    var origin=place*at*ink.density
    ink.lettering.append({"item":get_instance_id(),"text":line.text,"box":[box.position.x,box.position.y,box.size.x,box.size.y],
        "squeeze":line.squeeze,"size":line.size,"off":origin.distance_to(origin.round()),
        "flat":absf(place.get_rotation())<.0001 and place.get_scale().is_equal_approx(Vector2.ONE),"owner":str(get("key")) if get("key") else str(get_path()).get_file()})

func word(s,x,y,px=14,color=WHITE,room=-1,center=false):
    var d=ink.density
    var line=Pixels.fit(str(s).replace("‹","<").replace("›",">"),px,d,room)
    if center and room>0:x+=(room-line.width)*.5
    var at=Vector2(x,y+(px-line.size/d)*.5)
    at=(at*d).round()/d+Vector2(0,line.rise/d)
    if ink.lettering!=null:note(line,at,room)
    draw_set_transform(at,0,Vector2(line.squeeze,1)/d)
    if color!=NIGHT:draw_string(line.font,Vector2.ONE*line.dot,line.text,0,-1,line.size,Color(NIGHT,color.a))
    draw_string(line.font,Vector2.ZERO,line.text,0,-1,line.size,color)
    draw_set_transform(Vector2.ZERO)

func wash(r,a,b):
    var p = r.position
    var q = r.end
    draw_polygon([p,Vector2(q.x,p.y),q,Vector2(p.x,q.y)],[a,a,b,b])

func sprite(sheet,index,r,flip=false,alpha=1.0):
    if not ink.images.has(sheet) or index<0:
        return
    var tex = ink.images[sheet]
    if sheet in ["portraits","treasury","faces48","battle","court","portraits_fade","faces48_fade","court_fade"]:
        var cols = int(tex.get_width()/48)
        if flip:
            r.size.x *= -1
        draw_texture_rect_region(tex,r,Rect2(int(index)%cols*48,floor(index/cols)*48,48,48),Color(Color.WHITE,alpha))
    else:
        draw_texture_rect(tex,r,false,Color(Color.WHITE,alpha))

func short_num(n):
    for p in [[1e9,"B"],[1e6,"M"],[1e3,"k"]]:
        if n>=p[0]:
            return str(snappedf(n/p[0],0.01))+p[1]
    return str(int(n))

func paragraph(s,x,y,px,color,room,lines):
    var line=""
    for c in s:
        if span(line+c,px)>room:
            word(line,x,y,px,color,room)
            line=""
            y+=px+4
            lines-=1
            if not lines:return
        line+=c
    word(line,x,y,px,color,room)

func glyph_title(card,edge):
    var pad=size.x*.077
    var px=clampi(roundi(size.x*.18),8,30)
    word(card.name,pad,pad,px,WHITE,size.x-2*pad)
    var grade=ink.txt.rar[clampi(int(card.rarity),0,5)]
    word(card.get("badge",grade),pad,pad+px+2,maxi(8,roundi(px*.7)),edge,size.x-2*pad)
