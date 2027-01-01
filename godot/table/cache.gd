extends TextureRect
## 只保存视口可见范围。纹理直接交给 Godot 合成，不下载像素。
var surface=SubViewport.new()
var signature=[]
var was_moving=false

func mount(node):
    expand_mode=TextureRect.EXPAND_IGNORE_SIZE
    mouse_filter=Control.MOUSE_FILTER_IGNORE
    surface.disable_3d=true
    surface.transparent_bg=true
    surface.render_target_update_mode=SubViewport.UPDATE_DISABLED
    surface.canvas_item_default_texture_filter=Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
    add_child(surface)
    if node:surface.add_child(node)
    texture=surface.get_texture()

func sync(area,density,key,moving,refresh=false):
    var pixels=Vector2i((area.size*density).ceil())
    if pixels.x<1 or pixels.y<1:return false
    var request=refresh or moving or was_moving or signature!=key or position!=area.position or size!=area.size or surface.size!=pixels
    if request:
        position=area.position
        size=area.size
        surface.size=pixels
        surface.canvas_transform=Transform2D(0,Vector2.ONE*density,0,-position*density)
        surface.render_target_update_mode=SubViewport.UPDATE_ONCE
        signature=key
    was_moving=moving
    return request

# Dim the already composited shelf. The reader, hand and floating pile stay independent.
var dim_amount=0.0
var dim_target=0.0
var dim_start=0.0
var dim_time=0.18
var read_start=0.0
var read_amount=0.0
var read_target=false
var range_uv=Vector4.ZERO
var shade

func reset_dim():
    dim_amount=0
    dim_target=0.0
    dim_time=.18
    read_target=false
    read_amount=0
    material=null

func dim(enabled,dt,reading=false,area=Rect2(),desk=Vector2.ONE,rewards=false):
    var target=1.0 if enabled else .55/.65 if rewards else 0.0
    if target!=dim_target or reading!=read_target:
        read_start=read_amount
        read_target=reading
        dim_start=dim_amount
        dim_target=target
        dim_time=0
    var next=Vector4(area.size.x,area.size.y,area.position.y,maxf(1,desk.y))
    if dim_time>=.18 and (not reading or range_uv==next):return false
    if not shade:
        shade=ShaderMaterial.new()
        shade.shader=preload("res://table/store_dim.gdshader")
    dim_time=minf(.18,dim_time+dt)
    var t=preload("res://table/dock_motion.gd").sample_curve(dim_time/.18,.25,.1,.25,1)
    dim_amount=lerpf(dim_start,target,t)
    read_amount=lerpf(read_start,float(read_target),t)
    material=shade if dim_amount>0 or read_amount>0 else null
    if range_uv!=next:
        range_uv=next
        shade.set_shader_parameter("shelf",next)
    shade.set_shader_parameter("reader",read_amount)
    shade.set_shader_parameter("amount",dim_amount)
    return true

# Only the shelf background uses this material. Tile Controls draw normally.
var fabric
var cloth_area=Vector4.ZERO

func felt(area,desk):
    var next=Vector4(area.size.x,area.size.y,area.position.y,maxf(1,desk.y))
    if not fabric:
        fabric=ShaderMaterial.new()
        fabric.shader=preload("res://table/store_dim.gdshader")
        fabric.set_shader_parameter("background",true)
    if cloth_area!=next:
        cloth_area=next
        fabric.set_shader_parameter("shelf",next)
    return fabric
