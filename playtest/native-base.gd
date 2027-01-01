extends SceneTree
## 布局底座和场景切换：三档排布、换档不丢控件、推近和返回、焦点和滚动位置。
##   godot --headless --path godot -s ../playtest/native-base.gd
const Page=preload("res://table/base/page.gd")
const Stage=preload("res://table/base/stage.gd")
const Cells=preload("res://table/base/cells.gd")
const Pixels=preload("res://table/pixel_type.gd")
var failures=0
var stage
func check(value,label):
    if not value:
        failures+=1
        push_error(label)

func make(name,count=40):
    var page=Page.new(name,"返回")
    var cells=Cells.new(100)
    page.body.add_child(cells)
    for i in count:page.press("火盆",null,cells)
    for i in 3:page.link("道具",null,i==0)
    for i in 30:page.line("每次攻击给目标燃烧","",page.side)
    return page

func settle(n=3):
    for i in n:await process_frame

func rect(node):
    return stage.get_global_transform().affine_inverse()*node.get_global_transform()*Rect2(Vector2.ZERO,node.size)

func run(pixels,density,tier):
    stage.resize(pixels,density)
    await settle()
    var page=stage.page()
    var full=Rect2(Vector2.ZERO,stage.size)
    check(page.tier==tier,"%s 的档位"%pixels)
    check(stage.size.x>=Stage.SHORTEST,"%s 逻辑宽度够用"%pixels)
    var slots=[page.header,page.scroll,page.rail]
    if tier!=Page.Tier.PHONE:slots.append(page.aside)
    for a in slots:
        check(full.encloses(rect(a)),"%s 出界 %s"%[pixels,a.get_class()])
        for b in slots:
            if a!=b:check(not rect(a).intersects(rect(b)),"%s 两块重叠"%pixels)
    check(page.side.get_parent()==(page.column if tier==Page.Tier.PHONE else page.aside.get_child(0)),"侧栏的位置")
    check(page.nav.vertical==(tier!=Page.Tier.PHONE),"导航的方向")
    for b in page.body.get_child(0).get_children():
        check(b.size.y>=(44 if tier==Page.Tier.PHONE else 32),"按钮够高")
        check(rect(b).end.x<=rect(page.scroll).end.x+.01,"格子不出正文")
        var at=b.get_global_transform().origin
        check(at==at.round(),"按钮落在整像素")

func _initialize():
    Pixels.link()
    stage=Stage.new()
    root.add_child(stage)
    await settle()
    check([Stage.dots_for(1,390),Stage.dots_for(1.25,1200),Stage.dots_for(1.5,585),Stage.dots_for(2.625,1081),Stage.dots_for(3,1170)]==[1,1,2,3,3],"一个字点占几个像素")
    check(Stage.dots_for(2,400)==1,"太窄时不放大")
    var first=make("一")
    stage.resize(Vector2(390,844),1)
    stage.open(first)
    stage.finish()
    await settle()
    for spec in [[390,844,1,0],[780,1688,2,0],[1170,2532,3,0],[955,624,1,1],[1910,1248,2,1],[1280,800,1,2],[2560,1440,1,2],[844,390,1,1]]:
        await run(Vector2(spec[0],spec[1]),spec[2],spec[3])
    stage.resize(Vector2(390,844),1)
    await settle()
    # 推近：进去再回来，滚动和焦点都在。
    var cells=first.body.get_child(0)
    var button=cells.get_child(20)
    first.scroll.scroll_vertical=180
    button.grab_focus()
    await settle()
    var place=rect(button)
    first.scroll.scroll_vertical=180
    var second=make("二")
    stage.open(second,button)
    check(stage.move.upper==second and second.scale.x<.5,"从来源开始推近")
    check(rect(second).get_center().distance_to(rect(button).get_center())<1,"推近从来源中心起步")
    stage.move.t=.5
    stage.pose()
    check(rect(second).get_center().distance_to(rect(button).get_center())<1,"推近途中两页的中心重合")
    var before=second.scale.x
    stage.back()
    stage.pose()
    check(second.scale.x==before and stage.move.way<0,"途中返回掉头不跳位")
    stage.finish()
    await settle()
    check(stage.page()==first and first.scale==Vector2.ONE and first.visible,"掉头后回到原页")
    check(not is_instance_valid(second),"退出的页面释放")
    check(first.scroll.scroll_vertical==180 and button.has_focus(),"滚动和焦点还原")
    stage.open(make("三"),button)
    stage.finish()
    await settle()
    check(not first.visible and not button.has_focus(),"底下的页不响应")
    stage.resize(Vector2(1280,800),1)
    await settle()
    stage.back()
    check(stage.origin(button,first).has_area(),"窗口变过，来源按新排版取")
    stage.finish()
    await settle()
    check(button.has_focus() and first.tier==Page.Tier.DESKTOP,"换档后焦点还在")
    # 平级换页：各页留着自己的位置。
    stage.resize(Vector2(390,844),1)
    await settle()
    first.scroll.scroll_vertical=120
    stage.tab("b",func():return make("四"))
    stage.finish()
    await settle()
    var other=stage.page()
    other.scroll.scroll_vertical=60
    stage.tab("",Callable())
    stage.finish()
    await settle()
    check(stage.page()==first and first.scroll.scroll_vertical==120,"换回来滚动还在")
    stage.tab("b",Callable())
    check(stage.page()==other,"同一页不重造")
    stage.back()
    stage.finish()
    await settle()
    check(not stage.active() and not stage.visible and not is_instance_valid(other) and not is_instance_valid(first),"退到底关掉，页面都释放")
    print("native-base failures: ",failures)
    quit(1 if failures else 0)
