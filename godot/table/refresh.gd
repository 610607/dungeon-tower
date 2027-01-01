extends RefCounted
## A combat tick can change a card without changing its seat or any hit rectangle.
var resources=[]

func stable(b):
    if b.dirty or b.tab!="store" or b.collapsed or b.failed or b.host.failed:return false
    if b.menu.key!="" or b.focus.size() or b.pile.size() or b.loot.size() or b.reward!="":return false
    if b.flow.states.loot!="idle" or resources.size()!=2:return false
    var visitors=b.live.visitors
    if b.guests.keys.size()!=visitors.size():return false
    for i in visitors.size():
        if visitors[i].key!=b.guests.keys[i]:return false
    return true

var art_changed=true

func update(b,old):
    art_changed=not b.bars.visible
    if not stable(b):
        b.dirty=true
        return
    for i in 2:
        var key=["magic","dust"][i]
        if b.live[key]==old[key]:continue
        var text=b.txt.l.resources[key]+" "+b.short_num(b.live[key])
        if resources[i][1]!=text:
            resources[i][1]=text
            art_changed=true
            b.layers.base.queue_redraw()
    if old.kills!=b.live.kills or old.packs!=b.live.packs:
        for row in b.Battle.tool_rows(b):
            var key="tool:"+row.id
            b.model.cards[key]=row
            var tool=b.actors.get(key)
            if tool and tool.row!=row:
                art_changed=true
                tool.row=row
                tool.queue_redraw()
    for visitor in b.live.visitors:
        var tile=b.actors.get(visitor.key)
        b.model.cards[visitor.key]=visitor
        if tile and tile.row!=visitor:
            if not tile.bars_separate or tile.row.badge!=visitor.badge or tile.row.leader!=visitor.leader or tile.row.portrait!=visitor.portrait:
                # The clipped visitor row is already on the live surface.
                if tile.get_parent()!=b.layers.visitors:art_changed=true
                tile.queue_redraw()
            tile.row=visitor
    for key in b.live.meters:
        var node=b.actors.get(key)
        if not node:continue
        if b.live.meters[key]!=old.meters.get(key) or b.live.units.get(key)!=old.units.get(key):
            if not node.bars_separate:
                if node.get_parent()==b.layers.base:art_changed=true
                node.queue_redraw()

# The cached prefix is opaque. Keep every later sibling above it, including
# stationary neighbours whose shadows overlap a moving card.
func partition(b):
    var base=b.layers.base
    var combat=b.layers.combat
    var direct=false
    var index=0
    for tile in base.get_children()+combat.get_children():
        if tile.is_queued_for_deletion():continue
        if tile.role=="seat" and (tile.kick!=0 or tile.flash>0 or tile.heal>0):
            direct=true
        if direct:
            if tile.get_parent()!=combat:
                tile.reparent(combat,false)
                combat.move_child(tile,index)
            index+=1
        elif tile.get_parent()!=base:
            tile.reparent(base,false)
    # The clipped row stays above the static field, even on its first and last
    # frame. A visitor strike must not redraw every stationary defender.
    if not direct and not b.bars.visible:
        for tile in b.layers.visitors.get_children():
            if tile.kick!=0 or tile.flash>0 or tile.heal>0:
                direct=true
                break
    b.backdrop.visible=direct or b.bars.visible
    var target=b.backdrop.surface if b.backdrop.visible else b.field_cache.surface
    if base.get_parent()!=target:
        base.reparent(target,false)
        target.move_child(base,0)
