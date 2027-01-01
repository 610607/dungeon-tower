extends "res://table/ink.gd"
## One offscreen draw for both ends of the morph. The tile is still the
## sole actor and input target. No pixels cross the GPU / CPU boundary.
var row
var role="drag"
var surface:SubViewport
var display:TextureRect

static func mount_on(tile):
    var surface_node=SubViewport.new()
    surface_node.size=Vector2i(152,152)
    surface_node.disable_3d=true
    surface_node.transparent_bg=true
    surface_node.render_target_update_mode=SubViewport.UPDATE_ONCE
    surface_node.canvas_item_default_texture_filter=Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
    tile.add_child(surface_node)
    var painter=new()
    painter.surface=surface_node
    painter.ink=tile.ink
    painter.row=tile.row
    painter.size=Vector2(112,152)
    painter.mouse_filter=Control.MOUSE_FILTER_IGNORE
    surface_node.add_child(painter)
    var layer=TextureRect.new()
    layer.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
    layer.mouse_filter=Control.MOUSE_FILTER_IGNORE
    layer.texture=surface_node.get_texture()
    layer.material=ShaderMaterial.new()
    layer.material.shader=preload("res://table/rune_sheet.gdshader")
    layer.show_behind_parent=true
    tile.add_child(layer)
    layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    painter.display=layer
    return painter

func dispose():
    display.hide()
    display.queue_free()
    surface.queue_free()

func _draw():
    var edge=Color(row.get("edge",RARE[clampi(int(row.rarity),0,5)]))
    var inset=ink.trim.frame(self,edge,false)
    var art=ink.sky.paint(self,row,edge,false,inset)
    var sign=row.get("effect","")
    sprite(sign,0,art)
    glyph_title(row,edge)
    draw_set_transform(Vector2(132,20))
    ink.trim.miniature(self,edge,sign,40,1)
    draw_set_transform(Vector2.ZERO)
