extends RefCounted
## Replay only the grid's contribution to the current input list. The table
## owns every actor, and rebuild() changes generation for every new stock order.
var signature=[]
var cells=[]
var stacks={}
var reused=false
var force=false

func eligible(b):
    return (not force and b.tab=="store" and not b.collapsed
        and b.focus.is_empty() and b.pile.is_empty() and b.selected.is_empty()
        and b.loot.is_empty() and b.reward=="" and b.prizes.origins.is_empty()
        and b.menu.key=="" and (b.drag=="" or b.press.get("zone")=="seat")
        and b.flights.stock_keys(b).is_empty())

func stable(b):
    if cells.is_empty() or b.layer.get_child_count()!=cells.size():return false
    for h in cells:
        var card=b.actors.get(h.card)
        if not card or b.used.has(h.card) or card.get_parent()!=b.layer:return false
        if card.role!="grid" or card.moving or card.goal!=h.rect or card.box!=h.rect or card.tilt!=0:return false
    return true

func arrange(b):
    reused=false
    var record=eligible(b)
    var bounds=[b.generation,b.body,b.fi,b.kind,b.scroll,b.limit]
    if record and signature==bounds and stable(b):
        b.hits.append_array(cells)
        b.groups.merge(stacks,true)
        for key in stacks:b.used[key]=true
        reused=true
        return
    signature=[]
    cells=[]
    stacks={}
    var start=b.hits.size()
    b.stock_view()
    if record and b.hits.size()>start:
        cells=b.hits.slice(start)
        for h in cells:
            stacks[h.card]=b.groups[h.card]
        signature=[b.generation,b.body,b.fi,b.kind,b.scroll,b.limit]
