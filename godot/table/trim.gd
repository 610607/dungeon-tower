extends RefCounted
## Static rim textures are keyed by socket occupancy and edge colour, never by card ID.
const Rim=preload("res://card/rim.gd")
const CardSkin=preload("res://card/skin.gd")
const ThemeData=preload("res://card/theme.gd").DATA
var textures={}

static func frame(node,edge,big):
    var width=320 if big else 112 if node.row.kind=="glyph" else 144
    var step=node.size.x/width
    var height=roundi(node.size.y/step)
    node.draw_set_transform(Vector2.ZERO,0,Vector2(step,node.size.y/height))
    var stroke=2 if big else 1
    var inset=8*stroke if node.role in ["tray","source","focus","grid"] else 0
    CardSkin.frame(node.get_canvas_item(),width,height,stroke,edge,edge.lerp(Color("#262639"),.44),inset)
    node.draw_set_transform(Vector2.ZERO)
    return step*(6 if big else 3)

static func crest(node,edge,big):
    var stamp=ThemeData.stamp
    var scale=node.size.x/(160 if big else 144)
    var light=edge.lerp(Color(stamp.light),stamp.mix)
    var rid=node.get_canvas_item()
    node.draw_set_transform(Vector2(node.size.x*.5,0),0,Vector2.ONE*scale)
    CardSkin.panel(rid,stamp.left,stamp.y,stamp.w,stamp.h,Color(stamp.shadow),stamp.cut)
    for tooth in stamp.teeth:CardSkin.stripe(rid,tooth[0],tooth[1],tooth[2],tooth[3],light)
    var bar=stamp.bar
    CardSkin.stripe(rid,bar[0],bar[1],bar[2],bar[3],edge)
    for i in range(-stamp.gem[1],stamp.gem[1]+1):
        var radius=stamp.gem[1]-absi(i)
        CardSkin.stripe(rid,-radius,stamp.gem[0]+i,2*radius+1,1,light)
    node.draw_set_transform(Vector2.ZERO)


func paint(node,pages,edge,big,alpha=1.0,bottom=-1):
    if pages.is_empty():return
    var unit=node.size.x/(160 if big else 144)
    for index in pages.size():
        var values=PackedFloat64Array([edge.to_rgba32()>>8,-1,0,-1,0,0])
        for slot in pages[index]:values.append(slot)
        var key=Array(values)
        if not textures.has(key):
            var pixels=Image.create(26,8,false,Image.FORMAT_RGBA8)
            var strokes=Rim.marks(values)
            for j in range(0,strokes.size(),8):
                var rect=Rect2i(int(strokes[j])+13,int(strokes[j+1])+8,int(strokes[j+2]),int(strokes[j+3]))
                pixels.fill_rect(rect,Color.hex((int(strokes[j+4])<<8)|255))
            if textures.size()>=256:textures.erase(textures.keys()[0])
            textures[key]=ImageTexture.create_from_image(pixels)
        var x=node.size.x*.5+((index-(pages.size()-1)*.5)*36-13)*unit
        node.draw_texture_rect(textures[key],Rect2(x,(node.size.y if bottom<0 else bottom)-8*unit,26*unit,8*unit),false,Color(Color.WHITE,alpha))

static func label(node,text,edge,expandable):
    var u=node.size.x/320
    var y=node.size.x*.685
    var bg=Color("#1e1525")
    var tag=Rect2(26*u,y-13*u,62*u,26*u)
    node.draw_rect(tag,bg)
    node.draw_rect(tag,edge.darkened(.37),false,u)
    node.word(text,tag.position.x,y-10*u,maxi(9,roundi(18*u)),node.WHITE,tag.size.x,true)
    if not expandable:return
    var center=Vector2(node.size.x*.5,node.size.y-27*u)
    for sign_value in [-1,1]:
        var d=Vector2(u*sign_value,0)
        node.draw_line(center+22*d,center+132*d,edge.darkened(.36),u)
        node.draw_rect(Rect2(center+27*d-Vector2.ONE*2*u,Vector2.ONE*4*u),edge)
        for i in 5:
            node.draw_rect(Rect2(center+2*i*d+Vector2(-1,4-2*i)*u,Vector2(3,3)*u),edge)

static func stats(node,live,delta={},alpha=1.0):
    var s=node.row.stats
    var life=str(int(s.hp))
    if live and (live[0]<s.hp or live[3].size()):life=str(maxi(0,ceili(live[0])))+"/"+life
    var values=[life,str(int(s.atk)),str(s.delay)+node.ink.txt.l.sec]
    var u=node.size.x/320
    var center=257*u
    var px=maxi(10,roundi(21*u))
    for i in 3:
        var x=[28,136,226][i]*u
        var change=delta.get(["hp","atk","delay"][i],0)
        var color=Color("#fff0d5")
        if change!=0:color=Color(ThemeData.comparison.positive if change>0 else ThemeData.comparison.negative)
        node.sprite("stat"+str(i),0,Rect2(x,center-11*u,22*u,22*u),false,alpha)
        node.word(values[i],x+29*u,center-px*.5,px,Color(color,alpha),[74,55,48][i]*u)

static func rail_heading(node):
    # Station face at 144 logical pixels. Scale the outline with the face.
    var scale=node.size.x/144
    var font=node.ink.detail_type()
    var badge=str(node.row.get("badge",int(node.row.get("level",0))))
    rail_text(node,font,node.row.name,Vector2(11,25),26,121,scale,Color("#fff1d8"),false)
    rail_text(node,font,badge,Vector2(25,54),18,45,scale,Color("#ffe2a0"),true)

static func rail_text(node,font,text,pos,logical_size,limit,scale,color,centered):
    # Rasterise close to the display size to keep thin pixel strokes legible.
    var px=maxi(1,roundi(logical_size*scale))
    var width=font.get_string_size(text,0,-1,px).x
    var sx=minf(1,limit*scale/maxf(width,1))
    var base=pos*scale+Vector2(-width*sx*.5 if centered else 0,px*.35)
    node.draw_set_transform(base,0,Vector2(sx,1))
    node.draw_string_outline(font,Vector2.ZERO,text,0,-1,px,maxi(1,roundi(2*scale)),Color("#100e1fd9"))
    node.draw_string(font,Vector2.ZERO,text,0,-1,px,color)
    node.draw_set_transform(Vector2.ZERO)

static func heading(node,edge):
    var u=node.size.x/320
    var row=node.row
    var grade=node.ink.txt.l.rail.grade.replace("{n}",str(int(row.level)))
    var title=maxi(10,roundi(30*u))
    node.word(row.name,32*u,36*u-title*.5,title,node.WHITE,158*u)
    node.word(node.ink.txt.rar[clampi(int(row.rarity),0,5)],32*u,63*u,maxi(8,roundi(18*u)),edge,42*u)
    node.word(grade,77*u,63*u,maxi(8,roundi(17*u)),Color("#eee3d5"),91*u)
    var live=node.ink.live.units.get(node.key)
    if live and row.get("stats") and (live[0]<row.stats.hp or live[3].size()):
        var text=node.ink.txt
        var labels=[]
        for tag in live[3]:
            var name=text.elements.get(tag,text.names.get(tag,tag))
            labels.append(name+" "+str(live[5][tag]).trim_suffix(".0"))
        var status="  ".join(labels)
        if status.is_empty() and live[2]!=null and live[2]>0:status=text.l.benchDown
        if not status.is_empty():
            var px=maxi(8,roundi(15*u))
            node.word(status,32*u,101*u-px*.5,px,Color("#f9ce8c"),78*u)
        node.draw_rect(Rect2(96*u,214*u,200*u,10*u),Color("#100b1d"))
        node.draw_rect(Rect2(98*u,216*u,196*u*clampf(live[0]/maxf(1,row.stats.hp),0,1),6*u),Color("#77de99"))

static func clauses(text):
    if text.length()<=13:return [text]
    var parts=text.split(" · ")
    if parts.size()==2:return Array(parts)
    if text.length()<=26:return [text.left(13),text.substr(13)]
    return [text]

static func sentence(node,row,single,folded=false,progress=1.0,height=0.0):
    var u=node.size.x/320
    var parts=row.base
    var cap=(262 if single else 74) if folded else node.size.y/u
    if height>0:cap=height
    var pose=preload("res://card/typography.gd").summary([progress if folded else 0.0,float(single),parts[0].length(),0,cap,float(row.get("stats")!=null)])
    var px=maxi(10,roundi(pose[2]*u))
    node.word(parts[0],pose[0]*u,pose[1]*u-px*.5,px,Color("#fff0dc" if single else "#f4e9d8"),pose[3]*u)
    if parts.size()<2:return
    var lines=[parts[1]] if single or (folded and progress>=.4) else clauses(parts[1])
    var accent=Color(node.RARE[clampi(int(row.rarity),0,5)])
    if row.id=="fox":accent=Color("#ffad7c")
    if row.id=="wolf":accent=Color("#99d6ff")
    for i in lines.size():
        node.word(lines[i],pose[4]*u,(pose[5]+i*29)*u-px*.5,px,accent,pose[6]*u)

const Plate=preload("res://card/plate.gd")
var rings={}

func miniature(node,edge,sign,diameter=0.0,alpha=1.0):
    if not rings.has(edge):
        var pixels=Image.create(40,40,false,Image.FORMAT_RGBA8)
        var inner=Color("#16122a")
        var palette={Plate.Paint.INK:edge,Plate.Paint.HOLE_INNER:inner,Plate.Paint.HOLE_MIDDLE:edge.lerp(inner,.72)}
        var ops=Plate.compose([Plate.Mode.MINI])
        var art=Rect2()
        for i in range(0,ops.size(),7):
            var at=Vector2(ops[i+1],ops[i+2])
            var radius=int(ops[i+3])
            if ops[i]==Plate.Op.ART:
                art=Rect2(at-Vector2.ONE*radius*.5,Vector2.ONE*radius)
            elif ops[i]==Plate.Op.HOLE:
                for j in range(-radius,radius+1,2):
                    var dx=2*roundi(sqrt(radius*radius-j*j)*.5)
                    pixels.fill_rect(Rect2i(int(at.x)-dx,int(at.y)+j,2*dx+2,2),palette[int(ops[i+4])])
        rings[edge]=[ImageTexture.create_from_image(pixels),art]
    var cached=rings[edge]
    var width=node.size.x if diameter==0 else diameter
    var scale=width/40
    var origin=((node.size if diameter==0 else Vector2.ZERO)-Vector2.ONE*width)*.5
    node.draw_texture_rect(cached[0],Rect2(origin,Vector2.ONE*width),false,Color(Color.WHITE,alpha))
    node.sprite(sign,0,Rect2(origin+cached[1].position*scale,cached[1].size*scale),false,alpha)

# Decoration is local to the existing tile. Neither shadows nor badges get
# their own Control, hit region or animation clock.
var shadows={}
var counters={}

func shadow(node,r):
    var mode="shelf"
    if node.role=="source":mode="source"
    elif node.role=="hand":mode="hand"
    elif node.role in ["drag","focus","loot","tray","returning"]:mode="lift"
    if not shadows.has(mode):
        var style=StyleBoxFlat.new()
        style.draw_center=false
        style.set_corner_radius_all(4)
        style.shadow_color=Color("#060413ae" if mode=="lift" else "#080615a0")
        style.shadow_size=9 if mode=="lift" else 4 if mode=="hand" else 5
        style.shadow_offset=Vector2(0,7 if mode=="lift" else 4 if mode=="hand" else 3)
        style.corner_detail=3
        if mode=="source":
            style.shadow_size=8
            style.shadow_offset=Vector2(0,5)
            style.shadow_color=Color("#100518cc")
            var glow=style.duplicate()
            glow.shadow_offset=Vector2.ZERO
            glow.shadow_color=Color("#ffd58455")
            shadows.glow=glow
        shadows[mode]=style
    node.draw_style_box(shadows[mode],r)
    if mode=="source":node.draw_style_box(shadows.glow,r)

static func undercards(top,members,cards):
    var edges=[]
    for key in members:
        if key==top or not cards.has(key):continue
        var row=cards[key]
        edges.append(Color(row.get("edge",preload("res://table/ink.gd").RARE[clampi(int(row.get("rarity",0)),0,5)])))
        if edges.size()==3:break
    return edges

# Each lower card is covered by the one immediately above, one step
# (2,-3) and .022 rad away. Include the stepped corners and raster margin.
static func stack_inset(extent:Vector2,width:int,height:int):
    var unit=minf(extent.x/width,extent.y/height)
    if unit<=0:return 0
    return 7+ceili((5+extent.length()*.011)/unit)

static func stack(node):
    var center=node.size*.5
    for i in range(node.under.size(),0,-1):
        var angle=.022*i
        var origin=center+Vector2(2*i,-3*i)-center.rotated(angle)
        var edge=node.under[i-1].darkened(.18)
        # Match the front plate's stepped corners. No secondary face or hit region.
        var width=112 if node.row.kind=="glyph" else 144
        var height=roundi(node.size.y*width/node.size.x)
        node.draw_set_transform(origin,angle,node.size/Vector2(width,height))
        var inset=stack_inset(node.size,width,height) if node.role in ["tray","grid"] else 0
        CardSkin.frame(node.get_canvas_item(),width,height,1,edge,edge.lerp(Color("#262639"),.44),inset)
    node.draw_set_transform(Vector2.ZERO)

func counter(node,amount,tool=false):
    var rune=node.role=="tray"
    var bg=Color("#191624" if rune or tool else "#271e2a")
    var line=Color("#dbaf69" if rune else "#ffd18a" if tool else "#ebb45f")
    if not counters.has(line):
        var style=StyleBoxFlat.new()
        style.bg_color=bg
        style.border_color=line
        style.set_border_width_all(1)
        style.set_corner_radius_all(11)
        style.corner_detail=6
        counters[line]=style
    var px=14 if tool else 13 if rune else 12
    var label=("×" if tool else "")+str(amount)
    var h=21 if rune or tool else 18
    var w=maxf(h+1,ceilf(node.ink.art_font.get_string_size(label,0,-1,px).x)+4)
    var x=node.size.x-w+(3 if tool else 4 if rune else 5)
    var y=-6 if tool else -9 if rune else -11
    node.draw_style_box(counters[line],Rect2(x,y,w,h))
    node.word(label,x,y+(h-px)*.5,px,Color("#ffe6aa" if rune else "#ffda94"),w,true)
