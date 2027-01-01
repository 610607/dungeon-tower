extends RefCounted
## 城务复用牌桌的实体、焦点和交易。只在换页或核心投影变化时申请操作。
const Court=preload("res://card/court.gd")
var history=[]
var shelf=0.0
var dim=0.0
var target=0.0
var start=0.0
var elapsed=.17

func uses_folio(b):
    return b.tab in ["hunt","report","tree"] or b.tab.begins_with("goal/")

func shade(b,dt):
    var layer=b.layers.focus
    if not uses_folio(b):
        if target!=0 or elapsed<.17:
            target=0.0
            dim=0.0
            elapsed=.17
        if layer.self_modulate.a!=1:layer.self_modulate=Color.WHITE
        return false
    var next=float(not b.focus.is_empty())
    if target!=next:
        start=dim
        target=next
        elapsed=0
    elif elapsed<.17:
        elapsed=minf(.17,elapsed+dt)
        var t=preload("res://card/timeline.gd").curve_at([.25,.1,.25,1],0,elapsed/.17)
        dim=lerpf(start,target,t)
    # Only the background and back button fade. The paper is a child.
    if layer.self_modulate.a!=dim:layer.self_modulate=Color(Color.WHITE,dim)
    return elapsed<.17

func veil(b):
    return "#090818a8" if b.tab=="hunt" else "#0b0918b3" if uses_folio(b) else "#08071b99"

var stage=preload("res://table/stage.gd").new()
var words=preload("res://table/court_words.gd").new()
var pending=-1
var projection={}
var revision=[]

func active(tab):
    return tab not in ["store","merge","scrap","sort","plans"]

func open(b,route):
    if route=="tree" and b.tab in ["hunt","jail"]:b.branch="legion"
    history.append([b.tab,b.scroll])
    b.flow.switch(route)

func leave(b):
    if history.size():
        var last=history.pop_back()
        b.flow.switch(last[0])
        b.scroll=last[1]
    else:
        b.flow.switch("store")

func read(b):
    if words.loc.is_empty():words.bind(b.txt)
    words.looks=b.model.cards
    if b.tab=="team":words.wearers=JSON.parse_string(b.host.wearers())
    var dress=JSON.parse_string(b.host.wardrobe(b.tab.get_slice("/",1),JSON.stringify(stage.draft))) if b.tab.begins_with("dress/") else null
    return words.page(b.tab,JSON.parse_string(b.host.court(b.tab,b.fi)),b.fi,dress)

func refresh(b):
    var key=[b.tab,b.generation,b.fi]
    if b.tab=="tree":key.append(b.live.magic)
    elif b.tab=="hunt":key.append([b.live.crew,b.live.contract,b.live.maps])
    elif b.focus.is_empty():
        if b.tab=="report":key.append([b.live.log,int(b.live.time)])
    elif revision.slice(0,3)==key:return projection
    if key!=revision:
        pending=-1
        projection=read(b)
        revision=key
    return projection

func rects(size,n):
    var result=[]
    var columns=1 if n<=1 else mini(3,n)
    var pitch=size.x/columns
    for i in n:
        result.append(Rect2((i%columns)*pitch,size.y-42*ceilf(float(n)/columns)+floori(i/columns)*42,pitch,42))
    return result

func footer(b,node,row,w,h,y,back):
    var actions=row.buttons
    var boxes=rects(Vector2(w,h),actions.size())
    var end=boxes[0].position.y if boxes.size() else h
    var px=clampi(int(w/16),12,16)
    node.paragraph(row.get("other","") if back else row.desc,12,y+4,px,b.WHITE,w-24,maxi(1,int((end-y-6)/(px+4))))
    for i in actions.size():
        var r=boxes[i]
        var check=pending==i
        var color=Color("#ff946e") if check else b.GOLD
        node.draw_line(r.position+Vector2(5,0),r.position+Vector2(r.size.x-5,0),Color(color,.5))
        node.word(b.txt.l.decks.confirm if check else actions[i].label,r.position.x+4,r.position.y+11,px,color,r.size.x-8,true)

func act(b,i):
    if not b.focus.size():return
    var k=b.focus[0]
    var row=b.model.cards[k]
    var action=row.buttons[i]
    if action.get("flip",false):
        b.flow.flip()
        return
    if action.has("goal"):
        report.link(b,k,int(action.goal))
        return
    if action.get("disabled",false):return
    if action.get("close",false):
        b.flow.close_focus()
        return
    if b.tab=="hunt" and pending==1 and i==0:
        pending=-1
        b.actors[k].queue_redraw()
        return
    if action.has("focus"):
        if b.tab=="hunt":returning=k
        phase="lift"
        b.focus=["city:"+action.focus]
        pending=-1
        return
    if action.has("category"):
        stage.draft[action.category]=action.value
        stage.play("attack" if action.category=="gear" else "cheer")
        b.flow.close_focus()
        b.scroll=0
        b.rebuild()
        for node in b.actors.values():node.queue_redraw()
        return
    if action.has("to"):
        b.flow.close_focus()
        open(b,action.to)
        return
    if action.get("confirm",false) and pending!=i:
        pending=i
        b.actors[k].queue_redraw()
        return
    pending=-1
    var request=["dress",b.tab.get_slice("/",1),stage.draft,action.get("wear")]
    if action.has("op"):request=["court",{"page":b.tab.get_slice("/",0),"key":b.tab.get_slice("/",1) if "/" in b.tab else "","fi":b.fi,"op":action.op,"args":action.args}]
    if b.flow.command(request).ok:
        if b.tab=="tree":
            revision=[]
            b.actors[k].learned=.4
            b.dirty=true
            return
        if b.tab=="hunt":
            var order=action.args[0]
            bounty.action(order)
            if order in ["cancel","stop"]:
                revision=[]
                b.dirty=true
                return
        b.flow.close_focus()
        if b.tab.begins_with("dress/"):leave(b)
    else:
        revision=[]
        b.actors[k].red=.24
        b.actors[k].queue_redraw()


func cycle(b,direction):
    if b.tab=="tree":talents.cycle(b,direction)
    else:report.cycle(b,direction)

var talents=preload("res://table/talents.gd").new()
var report=preload("res://table/report.gd").new()
var bounty=preload("res://table/bounty.gd").new()

## 内页不占用牌桌浏览实例，两者使用相同的 browse 边和提牌入口。
var phase="list"
var returning=""
var close_after_flip=false

func reset_reader():
    returning=""
    phase="list"
    close_after_flip=false

func watch(b):
    if report.arrive(b):return
    if returning!="" and phase!="return":
        var previous=b.actors.get(returning)
        if not previous or not previous.moving:
            returning=""
            b.dirty=true
    if phase=="list" or phase=="detail":return
    if phase=="return":
        var source=b.actors.get(returning)
        if not source or not source.moving:
            reset_reader()
            report.settled(b)
            b.dirty=true
        return
    var actor=b.actors.get(b.focus.front()) if b.focus.size() else null
    if not actor:return
    if phase=="flip":
        if absf(actor.turn-float(b.reverse))>=.008:return
        phase="detail"
        if close_after_flip:b.flow.close_focus()
        elif report.direction:report.cycle(b,report.direction)
    elif not actor.moving:
        phase="detail"

func restore(b):
    if returning=="" or not b.actors.has(returning):return
    var actor=b.actors[returning]
    if actor.get_parent()!=b.layers.stock:return
    if b.focus.size():
        actor.reparent(b.layers.focus,false)
        actor.z_index=0
        b.layers.focus.move_child(actor,0)
    else:
        b.use_layer("air",b.view)
        actor.reparent(b.layers.air,false)
    actor.clip=b.view

# Same section order and five-column grid as plans.js / rail.css.
func overview(b,entries):
    var sections=[["region","hunt","goal","report"],["expand","tree","skills","team","jail"],["chain","codex","guide","set"]]
    var by_id={}
    for e in entries:by_id[e.id]=e
    var width=minf(410,b.size.x)-30
    var left=(b.size.x-width)*.5
    var cw=(width-20)/5
    var h=cw*1.36
    var pitch=39+h
    b.limit=maxf(0,sections.size()*pitch+19-b.body.size.y)
    b.scroll=clampf(b.scroll,0,b.limit)
    for i in sections.size():
        var y=i*pitch-b.scroll
        b.layer.commands.append(["word",b.txt.l.courtGroups[i],left,y+15,14,b.GOLD])
        b.panel(Rect2(left+39,y+23,width-39,1),"#77503888")
        for j in sections[i].size():
            var e=by_id[sections[i][j]]
            var k="city:"+e.id
            b.model.cards[k]=e
            var r=Rect2(left+j*(cw+5),b.body.position.y+y+40,cw,h)
            if r.intersects(b.body):b.tile(k,r,"town")
