extends RefCounted
## 右键、长按、详情更多共用同一入口。触发时记住实例，松手不向下穿透。
const Layout=preload("res://card/layout.gd")
var key=""
var bounds
var options=[]

func open(b,h,hold=false):
    if b.organizer.picking(b):return false
    if not h.has("card") or b.flow.states.actions!="closed":return false
    var k=h.card
    if not b.actors.has(k) or not b.model.cards.has(k) or h.zone in ["town","loot","slot"]:return false
    var r=b.model.cards[k]
    if not r.has("location"):return false
    key=k
    bounds=b.actors[k].box
    var a=b.txt.l.actions
    var p=b.txt.l.play
    options=[["star",a.unstar if r.starred else a.star]]
    if r.kind!="boss":
        options.append(["unlock" if r.locked else "lock",a.unlock if r.locked else a.lock])
        options.append(["clean" if r.junk else "junk",a.clean if r.junk else a.junk])
    if r.location=="socket":
        options.append(["owner",a.owner])
        options.append(["free",a.free])
    if r.location=="bag" or (r.location=="socket" and k in b.flatten(b.model.hand)):
        var held=k in b.flatten(b.model.hand)
        options.append(["drop" if held else "take",a.drop if held else a.take])
    if r.get("place")!=null:options.append(["withdraw",a.withdraw])
    var extra=JSON.parse_string(b.host.growth(k))
    if extra.has("raise"):options.append(["raise",p.raise+" "+b.short_num(extra.raise)])
    if extra.has("awake"):options.append(["awake",p.awaken+" "+str(int(extra.awake))])
    if r.kind=="boss":options.append(["spec",p.spec])
    if extra.refine:options.append(["refine",p.refine])
    if extra.dress:options.append(["dress",p.dress])
    if options.is_empty():
        key=""
        return false
    b.flow.send("actions","hold" if hold else "open")
    b.dirty=true
    return true

func draw(b):
    b.hits.clear()
    var n=options.size()
    var cols=ceili(n*.5)
    var width=minf(100,(b.size.x-16)/cols)
    var args=PackedFloat64Array([bounds.position.x,bounds.position.y,bounds.end.x,bounds.end.y,b.size.x,b.size.y,40,width*cols,42])
    if n>1:args.append_array([width*(n-cols),42])
    var places=Layout.menu(args)
    for i in n:
        var j=2+2*int(i>=cols)
        var box=Rect2(places[j]+(i%cols)*width,places[j+1],width,42)
        b.panel(box,"#161124")
        b.panel(Rect2(box.position,Vector2(width,1)),"#9e784a")
        b.button("op/"+options[i][0],options[i][1],box)

func close(b,run=false):
    b.flow.send("actions","run" if run else "close")
    key=""
    b.dirty=true

func choose(b,id):
    if not id.begins_with("op/") or not b.model.cards.has(key):
        close(b)
        return
    var op=id.trim_prefix("op/")
    var k=key
    var r=b.model.cards[k]
    close(b,true)
    var req=[]
    match op:
        "owner","free":
            var source=b.info(k).get("owner")
            if source==null:
                b.actors[k].red=.24
                return
            if op=="owner":
                if not b.flow.locate_owner(source):b.actors[k].red=.24
                return
            req=["glyph",{"uid":r.uid,"from":source,"to":null,"other":null}]
        "lock","unlock","junk","clean":
            var owners={}
            owners[str(int(r.uid))]=b.info(k).get("owner")
            req=["work",{"op":"lock" if op in ["lock","unlock"] else "junk","keys":[k],"set":op in ["lock","junk"],"owners":owners}]
        "take","drop":
            var entries=b.model.hand.duplicate(true)
            if op=="drop":entries=b.flow.remove_entry(entries,k)
            else:entries.append(k)
            req=["hand",entries]
        "refine":
            if b.focus.is_empty():
                b.flow.card_tap({"card":k,"zone":"focusTarget"})
            if b.focus.size()==2:
                if not b.flow.send("browse","drop"):return
                b.focus=[k]
                b.anchor=0
            if b.expanded:b.flow.fold()
            b.refinery.open(b,k)
            return
        "star":req=["star",k]
        "withdraw":req=["withdraw",r.kind,r.uid]
        "raise","awake":req=[op,r.uid]
        "spec","dress":
            b.flow.close_focus()
            b.flow.close_pile()
            b.court.open(b,op+"/"+str(int(r.uid)))
            return
    if not req.size():return
    if b.flow.command(req).ok:
        if op in ["take","drop","withdraw"]:
            b.flow.close_focus()
            b.flow.close_pile()
        b.actors[k].flash=.2
    else:b.actors[k].red=.24
