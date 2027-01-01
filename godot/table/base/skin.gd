extends RefCounted
## 底座页面共用的 Theme。颜色和框都在这里，换视觉方向时只改这一份。
## 一个逻辑像素就是一个字点，字号只用点阵的整数倍。
const Pixels=preload("res://table/pixel_type.gd")
const BODY=12
const TITLE=24
const NOTE=10
# 下面两行按手机、窄窗、电脑三档排（page.gd 的 Tier）。手机按钮高 44，其余 32。
const TARGET=[44,32,32]
const GAP=[8,8,12]
const TINT={"back":"#14111f","panel":"#1f1a2c","raised":"#2b2338","press":"#3c2f43","line":"#5c4a58",
    "text":"#f4ecd8","dim":"#a79db4","gold":"#ffd27a"}
static var made={}

static func color(key):
    return Color(TINT[key])

static func box(fill,line="",across=8,down=0.0):
    var s=StyleBoxFlat.new()
    s.bg_color=color(fill)
    s.anti_aliasing=false
    if line!="":
        s.border_color=color(line)
        s.set_border_width_all(1)
    s.content_margin_left=across
    s.content_margin_right=across
    s.content_margin_top=down
    s.content_margin_bottom=down
    return s

static func build(tier):
    if made.has(tier):return made[tier]
    var t=Theme.new()
    t.default_font=Pixels.FONTS[12]
    t.default_font_size=BODY
    var line=int(t.default_font.get_height(BODY))
    var down=ceili((TARGET[tier]-line)*.5)
    for kind in ["Button","LineEdit"]:
        t.set_stylebox("normal",kind,box("raised","line",10,down))
        t.set_color("font_color",kind,color("text"))
    t.set_stylebox("hover","Button",box("press","line",10,down))
    t.set_stylebox("pressed","Button",box("press","gold",10,down))
    t.set_stylebox("hover_pressed","Button",box("press","gold",10,down))
    t.set_stylebox("disabled","Button",box("panel","",10,down))
    for state in ["hover","pressed","hover_pressed","focus"]:t.set_color("font_%s_color"%state,"Button",color("gold"))
    t.set_color("font_disabled_color","Button",color("dim"))
    t.set_type_variation("Here","Button")
    t.set_stylebox("normal","Here",box("press","gold",10,down))
    t.set_color("font_color","Here",color("gold"))
    var ring=box("raised","gold")
    ring.draw_center=false
    t.set_stylebox("focus","Button",ring)
    t.set_stylebox("focus","LineEdit",ring)
    t.set_color("font_placeholder_color","LineEdit",color("dim"))
    t.set_color("caret_color","LineEdit",color("gold"))
    t.set_color("font_color","Label",color("text"))
    t.set_color("font_shadow_color","Label",Color(0,0,0,.65))
    t.set_constant("shadow_offset_x","Label",1)
    t.set_constant("shadow_offset_y","Label",1)
    t.set_constant("line_spacing","Label",4)
    t.set_type_variation("Title","Label")
    t.set_font_size("font_size","Title",TITLE)
    t.set_color("font_color","Title",color("gold"))
    t.set_type_variation("Note","Label")
    t.set_font("font","Note",Pixels.FONTS[10])
    t.set_font_size("font_size","Note",NOTE)
    t.set_color("font_color","Note",color("dim"))
    t.set_stylebox("panel","PanelContainer",box("panel","line",10,10))
    for kind in ["BoxContainer","HBoxContainer","VBoxContainer"]:t.set_constant("separation",kind,GAP[tier])
    for kind in ["VScrollBar","HScrollBar"]:
        t.set_stylebox("scroll",kind,box("back","",2,2))
        for state in ["grabber","grabber_highlight","grabber_pressed"]:
            t.set_stylebox(state,kind,box("line" if state=="grabber" else "gold","",2,2))
    made[tier]=t
    return t
