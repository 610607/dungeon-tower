extends RefCounted
## During single-card inspection a candidate can travel back into the shelf.
## Only cache the opaque prefix. A stationary card above it still occludes it.
const Cache=preload("res://table/cache.gd")
const Layer=preload("res://table/layer.gd")
var cache
var base

func reset():
    # A full layout reparents every retained actor in tile(), including those
    # in the prefix. Hidden or discarded actors cannot survive in its texture.
    if cache:cache.hide()

func partition(b):
    if b.focus.size()!=1 or (not b.expanded and b.solo.progress==0) or b.drag!="" or b.tab!="store":return
    var shelf=b.layers.stock
    var still=[]
    for tile in shelf.get_children():
        if tile.is_queued_for_deletion():continue
        if tile.was_active or tile.moving:break
        still.append(tile)
    if still.size()<4 or still.size()==shelf.get_child_count():return
    if not cache:
        cache=Cache.new()
        # Child sorting may not have run when the first texture is drawn.
        cache.z_index=-1
        var parent=b.stock_cache.surface
        parent.add_child(cache)
        parent.move_child(cache,0)
        base=Layer.new()
        base.ink=b
        base.clip_contents=true
        cache.mount(base)
    base.position=shelf.position
    base.size=shelf.size
    base.material=shelf.material
    base.commands.assign(shelf.commands)
    base.queue_redraw()
    shelf.commands.clear()
    shelf.queue_redraw()
    for tile in still:tile.reparent(base,false)
    cache.show()
    # Match the outer SubViewport pixel grid even for fractional DPR.
    var area=b.body
    cache.sync(area,b.scale.x,[],false,true)
    cache.size=Vector2(cache.surface.size)/b.scale.x
