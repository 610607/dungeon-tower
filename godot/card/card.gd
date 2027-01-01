extends Node2D
## 容器给出目标，卡牌保有纸张和材质。归属及交易由调用方的状态机决定。
const Paper = preload("res://paper.gd")
var body = Paper.new()
var leaf

@onready var face = $Face
var anchor := 0.5
var held := false
var turning := false
var back := false
var turn_position := 0.0
var turn_velocity := 0.0
var bounds := Rect2()
var front_texture: Texture2D
var back_texture: Texture2D

func leaf_state():
    if leaf == null:
        leaf=preload("res://card/leaves.gd").new()
    return leaf

func advance(a: PackedFloat64Array, kinds: Array):
    held = a[8] > 0
    var result = body.advance(a,kinds)
    anchor = result[0]
    return result

# 四轴刚体位移与纸张在同一拍求解，规则冲量仍按原来的时间边界消费。
func stride(a: PackedFloat64Array, kinds: Array):
    var pose: PackedFloat64Array = Paper.resize(a.slice(0,19))
    var paper := a.slice(19)
    paper[5]=pose[0]-a[3]
    paper[6]=pose[2]-a[7]
    var result: PackedFloat64Array = advance(paper,kinds)
    result.append_array(pose)
    return result

func bind_faces(front: Texture2D, reverse: Texture2D = null):
    front_texture = front
    back_texture = reverse

# 翻面可反转。正反面不共用新计时器，保留上一拍角速度。
func turn_to(reverse: bool, dt: float, reduced := false):
    var target := float(reverse)
    if reduced:
        turn_position = target
        turn_velocity = 0.0
    else:
        var result = Paper.turn(turn_position,turn_velocity,target,dt)
        turn_position = result[0]
        turn_velocity = result[1]
    turning = absf(target-turn_position) >= 0.008 or absf(turn_velocity) > 0.05
    var side := cos(PI*turn_position)
    back = side < 0
    return side

func contains_point(world: Vector2) -> bool:
    return visible and bounds.has_point(to_local(world))

# 直接场景绘制以卡牌中心为原点，桥接模式以画布左上为原点。
func present(size: Vector2, phase := -1.0, tactile := false):
    var tex = back_texture if back else front_texture
    if tex == null:
        face.hide()
        bounds = Rect2()
        return
    face.show()
    var ratio := maxf(0.008,absf(cos(PI*turn_position)))
    face.scale = Vector2(ratio,1)
    face.position = -size*face.scale*0.5
    bounds = Rect2(face.position,size*face.scale)
    var foil = phase if not (back or turning or held) else -1.0
    face.paint(tex,body,anchor,size.x,size.y,0,1,true,foil,body.grip if tactile else 0.0)

func submit(tex: Texture2D, a: PackedFloat64Array):
    face.paint(tex,body,anchor,a[3],a[4],a[5],a[6],a[7]>0,a[2],a[8],
        Vector2(a[10],a[11]) if a.size()>=14 else Vector2.ZERO)
