extends Control
const ThemeData = preload("res://card/theme.gd").DATA
const GOLD = Color("#ffd18a")
const DIM = Color("#b7adbf")
const WHITE = Color("#fff1d8")
const NIGHT = Color("#100e1f")
const RARE = ["#c0bdcb","#6bd9a2","#72bcff","#c096ff","#ffc162","#ff8567"]
var ink
var images = {}
var art_font = FontFile.new()
var small_type=false
var reading_font

func detail_type():
    if not reading_font:
        reading_font=FontFile.new()
        reading_font.data=art_font.data
        reading_font.fallbacks=art_font.fallbacks
        reading_font.antialiasing=TextServer.FONT_ANTIALIASING_GRAY
        reading_font.hinting=TextServer.HINTING_NONE
        reading_font.subpixel_positioning=TextServer.SUBPIXEL_POSITIONING_DISABLED
    return reading_font

# The rim and text follow the element. Only a card frame follows rarity.
static func rune_color(glyph):
    var value=glyph.get("glow")
    return Color.hex((int(value)<<8)|255) if value!=null else GOLD

func prepare(host,labels):
    ink = self
    texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
    var extra=FontFile.new()
    extra.data=Marshalls.base64_to_raw(host.asset("extra"))
    extra.antialiasing=TextServer.FONT_ANTIALIASING_NONE
    extra.hinting=TextServer.HINTING_NONE
    art_font.fallbacks=[extra]
    art_font.data = Marshalls.base64_to_raw(host.asset("font"))
    art_font.antialiasing = TextServer.FONT_ANTIALIASING_NONE
    art_font.hinting = TextServer.HINTING_NONE
    art_font.subpixel_positioning = TextServer.SUBPIXEL_POSITIONING_DISABLED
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

func word(s,x,y,px=14,color=WHITE,room=-1,center=false):
    var f=ink.detail_type() if small_type else ink.art_font
    var txt = str(s).replace("‹","<").replace("›",">")
    var scale_x = 1.0
    if room>0:
        var w = f.get_string_size(txt,0,-1,px).x
        scale_x = minf(1,room/maxf(w,1))
        if center:
            x += (room-w*scale_x)/2
    draw_set_transform(Vector2(round(x),round(y+px*0.85)),0,Vector2(scale_x,1))
    if color!=NIGHT:draw_string(f,Vector2(1,1),txt,0,-1,px,Color(NIGHT,color.a))
    draw_string(f,Vector2.ZERO,txt,0,-1,px,color)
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
        if ink.art_font.get_string_size(line+c,0,-1,px).x>room:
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
