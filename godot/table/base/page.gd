extends Container
## 一页的外壳：页头、正文、侧栏、导航。三档尺寸只挪位置，不重建控件，输入到一半也不丢。
##   手机：页头、正文，侧栏接在正文下面，导航在底部。
##   窄窗、电脑：导航竖排在左，正文居中，侧栏在右，各滚各的。
signal leave
const Look=preload("res://table/base/skin.gd")
enum Tier{PHONE,NARROW,DESKTOP}
const RAIL=[0,88,144]
const SIDE=[0,232,320]
const WIDEST=1440
var tier=-1
var title=Label.new()
var exit=Button.new()
var header=HBoxContainer.new()
var scroll=ScrollContainer.new()
var column=VBoxContainer.new()
var body=VBoxContainer.new()
var aside=ScrollContainer.new()
var side=VBoxContainer.new()
var rail=ScrollContainer.new()
var nav=BoxContainer.new()

static func tier_of(width):
    return Tier.PHONE if width<600 else Tier.NARROW if width<1100 else Tier.DESKTOP

func _init(text="",exit_text=""):
    clip_contents=true
    mouse_filter=MOUSE_FILTER_STOP
    title.text=text
    title.theme_type_variation="Title"
    title.size_flags_horizontal=SIZE_EXPAND_FILL
    title.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
    title.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
    title.size_flags_vertical=SIZE_FILL
    exit.text=exit_text
    exit.pressed.connect(leave.emit)
    header.add_child(exit)
    header.add_child(title)
    for box in [scroll,aside]:box.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
    for box in [scroll,aside,rail]:box.follow_focus=true
    for box in [column,body,side]:box.size_flags_horizontal=SIZE_EXPAND_FILL
    nav.size_flags_horizontal=SIZE_EXPAND_FILL
    column.add_child(body)
    for pair in [[scroll,column],[aside,side]]:
        # 正文和滚动条之间留一道缝。
        var edge=MarginContainer.new()
        edge.add_theme_constant_override("margin_right",4)
        edge.size_flags_horizontal=SIZE_EXPAND_FILL
        edge.mouse_filter=MOUSE_FILTER_PASS
        edge.add_child(pair[1])
        pair[0].add_child(edge)
    rail.add_child(nav)
    for node in [header,rail,scroll,aside]:add_child(node)

# 点按和拖动共用：在滚动区里的按钮要把拖动让给滚动区。
func press(text,action,parent=body):
    var b=Button.new()
    b.text=text
    if action:b.pressed.connect(action)
    b.mouse_filter=MOUSE_FILTER_PASS
    parent.add_child(b)
    return b

# 导航按钮。here 是当前页。
func link(text,action,here):
    var b=press(text,action,nav)
    if here:b.theme_type_variation="Here"
    return b

func line(text,style="",parent=body):
    var label=Label.new()
    label.text=text
    label.theme_type_variation=style
    label.autowrap_mode=TextServer.AUTOWRAP_ARBITRARY
    label.mouse_filter=MOUSE_FILTER_IGNORE
    parent.add_child(label)
    return label

func arrange():
    var next=tier_of(size.x)
    if next==tier:return
    tier=next
    theme=Look.build(tier)
    var held=get_viewport().gui_get_focus_owner() if is_inside_tree() else null
    var home=column if tier==Tier.PHONE else aside.get_child(0)
    if side.get_parent()!=home:side.reparent(home,false)
    if held and side.is_ancestor_of(held):held.grab_focus(true)
    nav.vertical=tier!=Tier.PHONE
    rail.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_SHOW_NEVER if tier==Tier.PHONE else ScrollContainer.SCROLL_MODE_DISABLED
    rail.vertical_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED if tier==Tier.PHONE else ScrollContainer.SCROLL_MODE_AUTO
    for b in nav.get_children():b.size_flags_horizontal=SIZE_EXPAND_FILL

func _notification(what):
    if what==NOTIFICATION_RESIZED:arrange()
    elif what==NOTIFICATION_DRAW:draw_rect(Rect2(Vector2.ZERO,size),Look.color("back"))
    elif what==NOTIFICATION_SORT_CHILDREN:place()

func place():
    if tier<0:return
    var gap=Look.GAP[tier]
    var wide=minf(size.x,WIDEST)
    var area=Rect2(floorf((size.x-wide)*.5),0,wide,size.y).grow(-gap)
    var top=maxf(Look.TARGET[tier],header.get_combined_minimum_size().y)
    fit_child_in_rect(header,Rect2(area.position,Vector2(area.size.x,top)))
    area.position.y+=top+gap
    area.size.y-=top+gap
    rail.visible=nav.get_child_count()>0
    aside.visible=tier!=Tier.PHONE and side.get_child_count()>0
    if rail.visible:
        if tier==Tier.PHONE:
            var low=nav.get_combined_minimum_size().y
            fit_child_in_rect(rail,Rect2(area.position.x,area.end.y-low,area.size.x,low))
            area.size.y-=low+gap
        else:
            fit_child_in_rect(rail,Rect2(area.position,Vector2(RAIL[tier],area.size.y)))
            area.position.x+=RAIL[tier]+gap
            area.size.x-=RAIL[tier]+gap
    if aside.visible:
        area.size.x-=SIDE[tier]+gap
        fit_child_in_rect(aside,Rect2(area.end.x+gap,area.position.y,SIDE[tier],area.size.y))
    fit_child_in_rect(scroll,area)
