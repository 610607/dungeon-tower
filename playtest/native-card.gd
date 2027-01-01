extends SceneTree
const Card = preload("res://card/card.tscn")
var failures := 0

func _initialize():
    run.call_deferred()

func check(ok: bool, label: String):
    if not ok:
        push_error(label)
        failures += 1

func run():
    var a = Card.instantiate()
    var b = Card.instantiate()
    root.add_child(a)
    root.add_child(b)
    var image = Image.create(2,2,false,Image.FORMAT_RGBA8)
    image.fill(Color.RED)
    var front := ImageTexture.create_from_image(image)
    image.fill(Color.BLUE)
    var reverse := ImageTexture.create_from_image(image)
    var size := Vector2(88,128)
    for card in [a,b]:
        card.bind_faces(front,reverse)
        card.present(size,0.35)
    check(a.body != b.body and a.face.material != b.face.material,"共享了牌身或材质")
    check(a.face.texture == b.face.texture,"未复用同一张贴图")
    a.body.y[0] = 4
    a.held = true
    a.present(size,0.35)
    check(a.face.points[0].y > 0 and b.face.points[0].y == 0,"形变串到邻牌")
    check(a.face.last_phase < 0 and b.face.last_phase > 0,"抓取扫光冲突")
    a.position = Vector2(128,180)
    a.rotation = 0.42
    a.held = false
    check(a.contains_point(a.to_global(Vector2(42,60))),"旋转后命中失败")
    check(not a.contains_point(a.to_global(Vector2(46,0))),"边界外命中")
    for i in 6:
        a.turn_to(true,0.016)
    a.present(size)
    check(a.turning and not a.contains_point(a.to_global(Vector2(42,0))),"翻面命中区未收窄")
    var speed = a.turn_velocity
    a.turn_to(false,0.001)
    check(speed>0 and a.turn_velocity>0,"反向丢速度")
    for i in 90:
        a.turn_to(false,0.016)
    a.present(size)
    check(not a.back and not a.turning and a.face.texture == front,"中断后未归位")
    a.turn_to(true,0,true)
    a.present(size,0.35)
    check(a.back and not a.turning and a.face.texture == reverse and a.face.last_phase < 0,"减弱动效未直接换背面")
    check(b.face.texture == front and b.face.last_phase > 0,"同图牌一起翻面")
    a.bind_faces(front)
    a.present(size)
    check(not a.face.visible and not a.contains_point(a.position),"缺面时仍可命中")
    a.body.y[0]=0
    var leaves=preload("res://card/leaves.gd")
    var get_actor=func(id):return a if id==1 else b
    var packed=PackedFloat64Array([3,0,1,0.016,10,1,1,1,1,1, 2,1,0,-1,0.016,232, 1,0,2,-1,0.016,232])
    var rows=leaves.project(packed,get_actor)
    check(rows.size()==30 and rows[29]==1 and rows[5]==150 and rows[16]==450,"对比缺行或重排错位")
    check(rows.slice(12,15)==PackedFloat64Array([109,150,191]),"符文槽中心错位")
    var state=b.leaf_state()
    packed[5]=0
    packed[12]=1
    packed[15]=150
    packed[21]=450
    rows=leaves.project(packed,get_actor)
    check(rows[8]==1 and rows[19]==0 and b.leaf_state()==state,"换行丢失速度或影响邻牌")
    # 投影仅用于 Web 画布。卡牌跨过分块边缘也使用同一套全图 UV。
    b.present(size)
    var before_projection = b.face.points.duplicate()
    var packet := PackedFloat64Array([144,196,-1,43.1,58.7,10,2,0,0,1,320,448,0,0])
    b.submit(front,packet)
    check(b.face.points[0].is_equal_approx(Vector2(20,428)),"Web 顶边采样方向")
    check(b.face.points[-1].is_equal_approx(Vector2(106.2,310.6)),"Web 底边或密度")
    var last_uv = b.face.uv.duplicate()
    packet[10]=704
    packet[11]=576
    packet[12]=-384
    packet[13]=-64
    b.submit(front,packet)
    check(b.face.points[0].is_equal_approx(Vector2(20,556)) and b.face.uv==last_uv,"分块修改了局部坐标或 UV")
    b.present(size)
    check(b.face.points==before_projection and b.face.projection==Vector2.ZERO,"Web 投影污染原生场景")
    a.free()
    check(is_instance_valid(b.face.texture),"释放误删共用贴图")
    b.free()
    print("native-card failures: ",failures)
    quit(int(failures>0))
