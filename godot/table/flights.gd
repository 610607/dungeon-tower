extends RefCounted
## Each retained card owns its own tableFlight machine. The state exposed on
## the desk is only a summary, never a lock on input or a commit callback.
var pending={}
var states={}

func end(b,key,event):
    if not states.has(key):return
    if b.flow.rules.tableFlight[states[key]][event]!="idle":
        push_error("tableFlight "+states[key]+" "+event)
        return
    states.erase(key)
    pending.erase(key)
    b.flow.states.tableFlight="idle" if not states.size() else states.values().back()
    b.dirty=true

func clear(b):
    for k in states.keys():end(b,k,"interrupt")

func start(b,key,committed,side=0):
    if not b.actors.has(key) or not b.model.cards.has(key):return
    end(b,key,"interrupt")
    var row=b.model.cards[key]
    if not row.has("location"):return
    var absorb=b.collectible(key)
    if absorb:
        for groups in [b.hands,b.stock]:
            if groups.has([key]):
                absorb=false
                break
    var state=b.flow.rules.tableFlight.idle["commit" if committed else "cancel"]
    pending[key]={"age":0.0,"duration":(.265 if side else .195) if absorb else .315,"side":side,"absorb":absorb}
    states[key]=state
    b.flow.states.tableFlight=state
    b.dirty=true

func step(b,dt):
    if dt<=0:return
    for key in pending.keys():
        if key==b.drag or key in b.focus or not b.model.cards.has(key):
            end(b,key,"interrupt")
            continue
        var current=pending[key]
        current.age+=dt
        if current.age>current.duration:
            # The source stops drawing the flying paper on this very frame.
            if b.actors.has(key) and b.actors[key].role=="seat":
                var card=b.actors[key]
                card.box=card.goal
                card.velocity=Vector4.ZERO
                card.moving=false
            end(b,key,"settle")

func offset(key,width):
    var record=pending.get(key)
    if not record or not record.side:return 0.0
    return -record.side*sin(PI*record.age/record.duration)*minf(21,width*.22)

func retain(b):
    # An outgoing card can belong to a pile below the viewport. Keep its actor
    # until the shelf absorbs it, with no second hit region or collection entry.
    for key in pending:
        if b.used.has(key) or not b.actors.has(key) or not b.model.cards.has(key):continue
        var dest=Rect2(10,b.body.position.y-43,46,62)
        for hit in b.hits:
            if hit.has("card") and key in b.groups.get(hit.card,[]):
                dest=hit.rect
                break
        var count=b.hits.size()
        b.tile(key,dest,"homing")
        if b.hits.size()>count:b.hits.pop_back()

# Only current visible seats are guaranteed to be absent from the store.
# The same card on a different floor may be a visible warehouse resident.
func stock_keys(b):
    var keys=states.keys()
    if b.tab!="store" or b.collapsed:return keys
    for i in range(keys.size()-1,-1,-1):
        var actor=b.actors.get(keys[i])
        if actor and actor.role=="seat":keys.remove_at(i)
    return keys
