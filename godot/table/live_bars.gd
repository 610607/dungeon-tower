extends Control
## Draw stationary meters, status badges and rim marks in the same field viewport. Seats own all transforms and data.
var seats=[]

func _init():
    mouse_filter=Control.MOUSE_FILTER_IGNORE
    hide()

func sync(board,still):
    var next=[]
    if still and board.drag!="" and board.refresh.stable(board):
        for tile in board.layers.base.get_children()+board.layers.combat.get_children():
            if tile.is_queued_for_deletion() or tile.role!="seat":continue
            if tile.kick!=0 or tile.flash>0 or tile.heal>0 or tile.cue.size():
                next.clear()
                break
            next.append(tile)
    var changed=seats!=next
    if changed:
        for tile in seats:
            if is_instance_valid(tile):
                tile.bars_separate=false
                tile.queue_redraw()
        for tile in next:
            tile.bars_separate=true
            tile.queue_redraw()
        seats=next
        visible=not seats.is_empty()
    for i in maxi(seats.size(),get_child_count()):
        if i==get_child_count():add_child(Band.new())
        var band=get_child(i)
        band.visible=i<seats.size()
        if band.visible:band.follow(seats[i])
    return changed

class Band extends "res://table/ink.gd":
    var source

    func follow(tile):
        mouse_filter=Control.MOUSE_FILTER_IGNORE
        ink=tile.ink
        source=tile
        size=tile.size
        pivot_offset=tile.pivot_offset
        position=tile.position
        scale=tile.scale
        rotation=tile.rotation
        queue_redraw()

    func _draw():
        ink.Battle.gauges(source,self)
        var row=source.row
        source.markings(self,Color(row.get("edge",RARE[clampi(int(row.get("rarity",0)),0,5)])),false)
