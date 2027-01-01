extends Node2D
## 仅管理纹理版本和画布交接。实例、折痕与扫光由 card.tscn 保有。
var textures := {}
var dots: RID

func _ready():
    get_viewport().transparent_bg = true
    dots = get_canvas_item()

func upload(key, a, pixels):
    var image = Image.create_from_data(int(a[0]),int(a[1]),false,Image.FORMAT_RGBA8,
        JavaScriptBridge.js_buffer_to_packed_byte_array(pixels))
    if textures.has(key) and textures[key].get_size() == Vector2(a[0],a[1]):
        textures[key].update(image)
    else:
        textures[key] = ImageTexture.create_from_image(image)

func particles(a):
    RenderingServer.canvas_item_clear(dots)
    for i in range(0,a.size(),6):
        var col = Color.hex((int(a[i+4])<<8)|255)
        # 精灵批次把透明度截到八位，重叠区域仍按实际颜色逐层混合。
        col.a = floorf(a[i+5]*255)/255
        RenderingServer.canvas_item_add_rect(dots,Rect2(a[i],a[i+1],a[i+2],a[i+3]),col)
    RenderingServer.force_draw()
    RenderingServer.canvas_item_clear(dots)

var batch: Array = []

func enqueue(card, key, a, pixels):
    if pixels != null:
        upload(key,a,pixels)
    card.submit(textures[key],a)
    card.position = Vector2(a[-2],a[-1]) if a.size()>=12 else Vector2.ZERO
    card.show()
    batch.append(card)

func flush():
    if batch.is_empty():
        return
    RenderingServer.force_draw()
    for card in batch:
        card.hide()
        card.face.clear()
    batch.clear()

func skin(a):
    RenderingServer.canvas_item_clear(dots)
    preload("res://card/skin.gd").atlas(dots,a)
    RenderingServer.force_draw()
    RenderingServer.canvas_item_clear(dots)

func rune(a: PackedFloat64Array):
    var marks = preload("res://card/rune.gd").particles(int(a[0]),a[1]>0,a[2])
    var data := PackedFloat64Array()
    var palette := [a[3],0xfff6d8,0xff773b,0xffc657,0xbd90ff]
    for i in range(0,marks.size(),5):
        data.append_array(PackedFloat64Array([marks[i]+24,marks[i+1]+24,marks[i+2],marks[i+3],palette[int(marks[i+4])],a[4]]))
    particles(data)
    return data.size()/6
