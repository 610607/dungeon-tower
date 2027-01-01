extends Control
## 底座页面的切换都走这里：推近、返回、平级换页。页面留着不拆，滚动位置和输入内容原样保留，焦点记下来再还。
##   open(页, 来源控件或矩形)   从来源推近进去
##   tab(键, 造页函数)          平级换页，同一个键只造一次
##   back()                    退一层，推近到一半也能原路退回
signal closed
const Page=preload("res://table/base/page.gd")
const PUSH=.24
const SHORTEST=280.0
var dots=1
var extent=Vector2.ZERO
# 每层：pages 平级页，key 当前页，source 来源，focus 各页焦点。
var levels=[]
# 正在进行的切换：upper、lower、source、t、way。
var move={}
var shield=Control.new()
var wake_for=0.0
var marks=[]

func _init():
    top_level=true
    texture_filter=TEXTURE_FILTER_NEAREST
    mouse_filter=MOUSE_FILTER_IGNORE
    shield.mouse_filter=MOUSE_FILTER_STOP
    shield.set_anchors_preset(PRESET_FULL_RECT)
    add_child(shield)
    hide()

static func dots_for(density,width):
    var k=maxi(1,roundi(density))
    while k>1 and width/k<SHORTEST:k-=1
    return k

func resize(pixels,density):
    extent=pixels
    dots=dots_for(density,pixels.x)
    scale=Vector2.ONE*dots
    size=(pixels/dots).floor()
    for level in levels:
        for page in level.pages.values():page.size=size
    wake()

# 牌桌上一张牌的位置，换成这里的坐标。
func board_rect(actors,key):
    if not actors.has(key):return null
    var card=actors[key]
    return get_global_transform().affine_inverse()*card.get_global_transform()*Rect2(Vector2.ZERO,card.size)

func active():
    return not levels.is_empty() or not move.is_empty()

func page():
    return levels[-1].pages[levels[-1].key] if levels else null

func wake(seconds=.6):
    wake_for=maxf(wake_for,seconds)

func host(node):
    add_child(node)
    node.size=size
    node.leave.connect(back)
    return node

func keep_focus():
    if levels.is_empty():return
    var held=get_viewport().gui_get_focus_owner()
    levels[-1].focus[levels[-1].key]=held if held and page().is_ancestor_of(held) else null

func give_focus():
    if levels.is_empty():return
    var held=levels[-1].focus.get(levels[-1].key)
    if not is_instance_valid(held):held=page().find_next_valid_focus()
    # 第二个参数：不画焦点框，按了方向键才显示。
    if held and page().is_ancestor_of(held):held.grab_focus(true)

func open(next,source=null):
    finish()
    keep_focus()
    var lower=page()
    levels.append({"pages":{"":host(next)},"key":"","source":source,"focus":{}})
    start(next,lower,source,1)

func tab(key,make):
    if levels.is_empty() or levels[-1].key==key:return
    finish()
    keep_focus()
    var level=levels[-1]
    var old=page()
    if not level.pages.has(key):level.pages[key]=host(make.call())
    level.key=key
    start(page(),old,null,1)
    move.level=true

func back():
    wake()
    if move and not move.get("level",false):
        # 推近途中再按返回：掉头，不跳位。
        if move.way>0:
            move.way=-1
            levels.pop_back()
            return
    finish()
    if levels.is_empty():return
    keep_focus()
    var top=levels.pop_back()
    for node in top.pages.values():
        if node!=top.pages[top.key]:node.queue_free()
    start(top.pages[top.key],page(),top.source,-1)

func start(upper,lower,source,way):
    move={"upper":upper,"lower":lower,"source":source,"way":way,"t":0.0 if way>0 else 1.0}
    show()
    for node in [lower,upper]:
        if node:
            node.show()
            move_child(node,-1)
    move_child(shield,-1)
    shield.show()
    shield.size=size
    pose()
    wake()

func finish():
    if move.is_empty():return
    var m=move
    move={}
    for node in [m.upper,m.lower]:
        if node:rest(node)
    shield.hide()
    if m.way>0:
        if m.lower:m.lower.hide()
    else:m.upper.queue_free()
    if levels.is_empty():
        hide()
        closed.emit()
    else:give_focus()
    wake()

func rest(node):
    node.position=Vector2.ZERO
    node.scale=Vector2.ONE
    node.modulate=Color.WHITE

# 来源按当下的排版取，窗口变过也对得上。
func origin(source,lower):
    if source is Rect2:return source
    if not is_instance_valid(source) or not source is Control or not source.is_inside_tree():return Rect2()
    var root=lower if lower and lower.is_ancestor_of(source) else self
    return root.get_global_transform().affine_inverse()*source.get_global_transform()*Rect2(Vector2.ZERO,source.size)

func pose():
    var e=smoothstep(0,1,move.t)
    var from=origin(move.source,move.lower)
    var upper=move.upper
    upper.modulate.a=smoothstep(0,.6,e)
    if not from.has_area():
        upper.position=Vector2(0,0 if move.get("level",false) else roundf((1-e)*12))
        return
    var full=Rect2(Vector2.ZERO,size)
    var center=from.get_center().lerp(full.get_center(),e)
    upper.scale=Vector2.ONE*lerpf(maxf(.1,from.size.x/size.x),1,e)
    upper.position=center-size*upper.scale*.5
    if move.lower:
        # 镜头推向来源：下面一页以来源为中心放大。
        move.lower.scale=Vector2.ONE*lerpf(1,clampf(size.x/from.size.x,1,3),e)
        move.lower.position=center-from.get_center()*move.lower.scale

func _process(dt):
    if move:
        move.t=clampf(move.t+move.way*minf(dt,.05)/PUSH,0,1)
        pose()
        if move.t>=1 and move.way>0 or move.t<=0 and move.way<0:finish()
    if not active() and wake_for<=0:return
    # 惯性滚动时也要继续画。
    if levels:
        var now=[page().scroll.scroll_vertical,page().aside.scroll_vertical]
        if now!=marks:wake(.3)
        marks=now
    wake_for-=dt
    RenderingServer.render_loop_enabled=RenderingServer.render_loop_enabled or not move.is_empty() or wake_for>0

func _input(event):
    if not active():return
    wake()
    var leave=event is InputEventKey and event.pressed and not event.echo and event.keycode==KEY_ESCAPE
    leave=leave or (event is InputEventMouseButton and event.pressed and event.button_index==MOUSE_BUTTON_RIGHT)
    if not leave:return
    get_viewport().set_input_as_handled()
    var held=get_viewport().gui_get_focus_owner()
    if held is LineEdit and event is InputEventKey and move.is_empty():held.release_focus()
    else:back()

# 回归和巡检用：当前页每个控件的位置和文字。
func describe():
    var list=[]
    var state={"list":list,"busy":not move.is_empty(),"depth":levels.size(),"dots":dots,"awake":wake_for>0}
    if levels.is_empty():return state
    state.merge({"key":levels[-1].key,"tier":page().tier,"scroll":page().scroll.scroll_vertical,"title":page().title.text})
    var waiting=[page()]
    while waiting:
        var node=waiting.pop_back()
        for c in node.get_children():
            if c is Control and c.visible:waiting.append(c)
        if not (node is Button or node is Label or node is LineEdit):continue
        var box=node.get_global_transform()*Rect2(Vector2.ZERO,node.size)
        var view=node.get_parent()
        var clip=Rect2(Vector2.ZERO,size*scale)
        while view and view!=self:
            if view is ScrollContainer:clip=clip.intersection(view.get_global_transform()*Rect2(Vector2.ZERO,view.size))
            view=view.get_parent()
        var cut=node is Label and node.autowrap_mode==TextServer.AUTOWRAP_OFF and node.get_theme_font("font").get_string_size(node.text,0,-1,node.get_theme_font_size("font_size")).x>node.size.x+.5
        list.append({"kind":node.get_class(),"text":node.text,"box":[box.position.x,box.position.y,box.size.x,box.size.y],
            "clip":[clip.position.x,clip.position.y,clip.size.x,clip.size.y],"cut":cut,"nav":page().nav.is_ancestor_of(node),"focus":node.has_focus()})
    return state
