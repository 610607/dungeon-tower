extends Node2D
## 顶点、UV 和扫光属于牌面，纹理可跨卡共享。切换牌面不更换纸张。
const SHADER = preload("res://foil.gdshader")
const N = preload("res://paper.gd").N
var foil := ShaderMaterial.new()
var item: RID
var indices := PackedInt32Array()
var points := PackedVector2Array()
var uv := PackedVector2Array()
var base_color := PackedColorArray([Color.WHITE])
var last_phase := -2.0
var last_grip := -1.0
var texture: Texture2D

func _ready():
    item = get_canvas_item()
    foil.shader = SHADER
    material = foil
    points.resize(4*N)
    for i in N:
        var u := float(i)/N
        var v := float(i+1)/N
        uv.append_array([Vector2(u,0),Vector2(u,1),Vector2(v,0),Vector2(v,1)])
        var n := i*4
        indices.append_array([n,n+1,n+2,n+2,n+1,n+3])

func clear():
    RenderingServer.canvas_item_clear(item)
    texture = null

# WebGL 原版按左下原点插值。先写入单精度裁剪坐标，再映射到像素。
# 若先翻转 Y，最近邻在字形和边界上可能选到相邻的纹素。
var projection := Vector2.ZERO

func point(x: float,y: float) -> Vector2:
    if projection.y == 0:
        return Vector2(x,y)
    return Vector2(x/projection.x-1.0,1.0-y/projection.y)*projection+projection

func paint(tex: Texture2D, body, anchor: float, w: float, h: float, pad: float,
        density: float, bent: bool, phase: float, grip: float, view := Vector2.ZERO):
    projection = view*0.5
    clear()
    texture = tex
    if phase != last_phase:
        foil.set_shader_parameter("phase",phase)
        last_phase = phase
    if grip != last_grip:
        foil.set_shader_parameter("grip",grip)
        last_grip = grip
    var down := h*density
    var depth := roundf(grip*density*minf(3.0,h*0.032))
    var factor := minf(1,w/152.0)
    var base_width := w/factor if factor > 0 else 152.0
    var profile: PackedFloat64Array = body.profile(base_width,anchor) if bent else PackedFloat64Array()
    var x0 := 0.0
    var y0 := 0.0
    # 保持双精度直到写入顶点。共享 UV，但右边多画 0.4 像素避免弯折漏底。
    for i in N+1:
        var u := float(i)/N
        var x1 := u*w
        var y1 := 0.0
        if bent:
            x1 = profile[2*i]*factor
            y1 = profile[2*i+1]*factor-body.curl*19*factor*(u-anchor)**2
        if i>0:
            var span := x1-x0
            var overlap := 0.4 if bent else 0.0
            var slope := (y1-y0)/span if span>0 else 0.0
            var left := point((pad+x0)*density,(pad+y0)*density)
            var right := point((pad+x1+overlap)*density,(pad+y1+slope*overlap)*density)
            var n := (i-1)*4
            points[n] = left
            points[n+1] = point((pad+x0)*density,(pad+y0)*density+down)
            points[n+2] = right
            points[n+3] = point((pad+x1+overlap)*density,(pad+y1+slope*overlap)*density+down)
            if depth > 0:
                var inset := Vector2(0,-depth if projection.y else depth)
                var edge := PackedVector2Array([points[n+1],points[n+3],points[n+3]+inset,points[n+1]+inset])
                var top := Color("c9ac80").lerp(Color("655167"),float(i-1)/N)
                var bottom := Color("312439")
                RenderingServer.canvas_item_add_polygon(item,edge,PackedColorArray([top,top,bottom,bottom]))
        x0 = x1
        y0 = y1
    RenderingServer.canvas_item_add_triangle_array(item,indices,points,base_color,uv,
        PackedInt32Array(),PackedFloat32Array(),texture.get_rid())
