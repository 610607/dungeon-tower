extends RefCounted
## Session history belongs to the sort tool. Never restore items or deployment.
var history=[]
var top=0.0

func reset():
    history.clear()
    top=0

func picking(b):
    return b.flow.states.selection=="picking"

func begin(b):
    if b.tab!="sort" or picking(b):return
    if not b.flow.send("selection","select"):return
    top=b.scroll
    b.speed=0
    b.scroll=0
    b.selected=[]
    b.rebuild()

func clear(b):
    if not picking(b):return
    b.flow.send("selection","clear")
    b.selected=[]
    b.speed=0
    b.scroll=top
    b.rebuild()

func valid(b,entries):
    var keys=b.flatten(entries)
    var unique={}
    for k in keys:unique[k]=true
    return keys.size()==unique.size() and complete(b,entries)

func complete(b,entries):
    for entry in entries:
        if entry is String:
            if not b.collectible(entry):return false
        elif entry is Dictionary and entry.has("entries"):
            if not complete(b,entry.entries):return false
        else:return false
    return true

func remember(before,after):
    if before==after:return
    history.append([before,after])
    if history.size()>32:history.pop_front()

func undo(b):
    if not history.size() or picking(b):return
    var change=history.back()
    if change[1]!=b.model.hand or not valid(b,change[0]):
        history.clear()
        return
    if b.flow.command(["hand",change[0]],false).ok:history.pop_back()

func choose(b,h):
    var k=h.card
    var entries=b.model.hand.duplicate(true)
    if h.zone=="hand" and b.groups.get(k,[]).size()>1:
        if picking(b):
            b.actors[k].red=.24
            return
        for i in entries.size():
            var entry=entries[i]
            if entry is Dictionary and k in b.flatten([entry]):
                entries.remove_at(i)
                for j in entry.entries.size():entries.insert(i+j,entry.entries[j])
                b.flow.command(["hand",entries])
                return
        return
    if not b.collectible(k):
        b.actors[k].red=.24
        return
    if picking(b):
        b.flow.send("selection","edit")
        if k in b.selected:b.selected.erase(k)
        else:b.selected.append(k)
        b.dirty=true
        return
    if h.zone=="hand":entries=b.flow.remove_entry(entries,k)
    else:entries.append(k)
    b.flow.command(["hand",entries])

func bundle(b):
    if not picking(b) or b.selected.size()<2:return
    var entries=b.model.hand.duplicate(true)
    var index=entries.size()
    for k in b.selected:
        var at=entries.find(k)
        if at>=0:
            index=mini(index,at)
            entries.remove_at(at)
    entries.insert(index,{"name":b.txt.t.deck,"entries":b.selected.duplicate()})
    if not valid(b,entries):
        for k in b.selected:
            if b.actors.has(k):b.actors[k].red=.24
        return
    if b.flow.command(["hand",entries]).ok:clear(b)

func controls(b):
    var t=b.txt.l
    var x=90
    var w=(b.size.x-x)/3
    var buttons=[["sortUndo",t.rail.undoShort,history.size()>0],["bundle",t.bundle,true],["sort",t.rail.sort+" ×",true]]
    if picking(b):
        buttons=[["",t.rail.selected.replace("{n}",str(b.selected.size())),false],["unpick",t.clear,true],["bind",t.bundle,b.selected.size()>=2]]
    for i in buttons.size():
        var button=buttons[i]
        b.button(button[0] if button[2] else "disabled",button[1],Rect2(x+w*i,b.dock,w,39),b.GOLD if button[2] else b.DIM)
