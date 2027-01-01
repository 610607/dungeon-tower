extends RefCounted
## 状态边来自 interaction-graph.js。指针取消、退层、提交各走一个入口。
var board
var states={}
var input_table=preload("res://card/input.gd").new()
var rules
var clock
var down=0
var finger=-1
var releasing=false
var release_at=Vector2.ZERO
var lower_in=0.0
var rune_time=0.0
var reward_time=0.0

# Web 端键盘与指针分队列派发。只在本拍所有输入处理后提交。
func release(p):
    if states.input=="held":
        releasing=true
        release_at=p
    else:finish(p)

func update(dt):
    rune_time=maxf(0,rune_time-dt)
    reward_time=maxf(0,reward_time-dt)
    if states.loot=="idle" and states.selection=="idle" and states.input=="pressed" and states.actions=="closed" and Time.get_ticks_msec()-down>=clock.menu:
        if board.menu.open(board,board.press,true):send("input","arm")
    # 暂停时只收集输入，提交与落定计时必须共用有效的模拟拍。
    if releasing and dt>0:
        releasing=false
        finish(release_at)
    if lower_in>0:
        lower_in-=dt
        if lower_in<=0:dock(false)


func start():
    rules=board.txt.graph.machines
    if input_table.tables.is_empty():
        for name in board.txt.graph.tables:
            input_table.bind_table(name,board.txt.graph.tables[name])
    clock=board.txt.graph.timing
    states={"selection":"idle","page":"store","cityBrowse":"idle","actions":"closed","battle":"running","gauges":"hidden","input":"idle","browse":"idle","pile":"closed","pileMotion":"closed","dock":"low","trade":"idle","carry":"idle",
        "face":"front","fold":"closed","loot":"idle","runeMotion":"idle","tableFlight":"idle","rail":"idle"}

func send(machine,event):
    var next=rules["browse" if machine=="cityBrowse" else machine][states[machine]].get(event)
    if next==null:
        push_error(machine+" "+states[machine]+" "+event)
        return false
    if machine=="runeMotion" and event in ["commit","cancel"]:
        # 提交在 update 内发生，取消在输入回调发生（本拍还会扣除 dt）。
        rune_time=.43 if event=="cancel" else .416
    if machine=="loot" and event=="collect":reward_time=board.prizes.DURATION
    if machine=="loot" and event=="land":board.dirty=true
    states[machine]=next
    return true

func reset():
    var b=board
    start()
    releasing=false
    lower_in=0
    b.court.reset_reader()
    b.guests.reset()
    b.court.bounty.reset()
    b.court.report.reset()
    b.court.shelf=0
    b.court.talents.memory.clear()
    b.branch="legion"
    b.grip.reset()
    b.hand_drop.reset()
    b.candidates.reset()
    b.organizer.reset()
    b.flights.clear(b)
    b.stack=b.PileMotion.new()
    b.stock_cache.reset_dim()
    b.hand_offset=0
    b.collapsed=false
    b.search.reset()
    b.menu.key=""
    b.refinery.clear()
    b.court.pending=-1
    b.focus=[]
    b.pile=[]
    b.expanded=false
    b.raised=false
    b.reverse=false
    b.lift=b.DockMotion.new()
    b.press={}
    b.drag=""
    b.speed=0
    b.anchor=0
    reward_time=0
    rune_time=0
    b.prizes.release(b)
    b.prizes.from_pack=false
    b.loot=[]
    b.reward=""
    b.fi=0
    b.kind="all"
    b.grid=false
    b.tab="store"
    b.filter_open=false
    b.scroll=0
    b.tray_offset=0
    b.saved_order={}
    b.undo_rune={}
    b.echo.clear(b)
    b.set_preview({})
    b.chosen=-1
    b.last_rune=""
    b.plan={}
    b.selected=[]
    for node in b.actors.values():node.queue_free()
    b.actors.clear()

func command(args,remember=true):
    if not send("trade","submit"):return {}
    if args[0]=="place":
        var key=args[1]+":"+str(int(args[2]))
        args.append(remove_entry(board.model.hand.duplicate(true),key))
    var before=board.model.hand if args[0]=="hand" and board.tab=="sort" and remember else null
    var r=JSON.parse_string(board.host.command(JSON.stringify(args)))
    send("trade","finish" if r.ok else "fail")
    send("trade","ack")
    if r.ok and not (args[-1] is Dictionary and args[-1].get("preview",false)):
        board.failed=not r.get("saved",true)
        board.reload()
        if before!=null:board.organizer.remember(before,board.model.hand)
        elif args[0] in ["place","withdraw"]:board.organizer.reset()
    return r

func dock(up):
    lower_in=0
    if not board.hands.size() or board.raised==up:return
    if send("dock","raise" if up else "lower"):
        board.raised=up

func hit(p,skip=""):
    var b=board
    if b.hand_drop.floating(b) and p.y>=b.hand_drop.top(b):return {"id":""}
    for i in range(b.hits.size()-1,-1,-1):
        var h=b.hits[i]
        if h.has("card"):
            if skip!="" and skip==h.card:continue
            var a=b.actors[h.card]
            if not a.visible or not a.clip.has_point(p):continue
            var rect=h.rect if skip!="" and h.zone in ["grid","seat"] else a.box
            if rect.has_point(p):return h
        elif h.has("source"):
            if b.candidates.views[h.source].box.has_point(p):return h
        elif h.rect.has_point(p):return h
    return {"id":""}

func input(e):
    var b=board
    # 归位期间锁输入，保留布局命中表，落定同拍即恢复点击。
    if states.loot=="stowing":return
    if b.court.phase=="return" and states.input=="idle":
        if e is InputEventScreenTouch and not e.pressed and finger==e.index:finger=-1
        return
    if e is InputEventKey and b.search.has_focus():
        b.dirty=true
        if e.keycode==KEY_ESCAPE:b.search.release_focus()
        return
    if e is InputEventKey and e.pressed and not e.echo and e.keycode in [KEY_LEFT,KEY_RIGHT] and b.tab in ["report","tree"]:
        b.court.cycle(b,1 if e.keycode==KEY_RIGHT else -1)
        return
    if e is InputEventKey and e.pressed and not e.echo and e.keycode==KEY_ESCAPE:
        back()
        return
    if e is InputEventScreenTouch or e is InputEventScreenDrag:
        if finger!=-1 and e.index!=finger:return
        if e is InputEventScreenTouch:
            finger=e.index if e.pressed else -1
            if e.canceled:cancel()
            elif e.pressed:begin(e.position/b.scale)
            else:release(e.position/b.scale)
        else:motion(e.position/b.scale)
    if finger!=-1 or e.device==-1:return
    if e is InputEventMouseButton:
        if e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_DOWN,MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_LEFT,MOUSE_BUTTON_WHEEL_RIGHT]:
            if b.menu.key!="":return
            b.pointer=e.position/b.scale
            var amount=(1 if e.button_index in [MOUSE_BUTTON_WHEEL_DOWN,MOUSE_BUTTON_WHEEL_RIGHT] else -1)*(100.0/3)*e.factor
            if b.press.get("lane",false):return
            if states.input=="idle" and hit(b.pointer).get("lane",false):b.guests.pan(b,amount)
            elif e.button_index in [MOUSE_BUTTON_WHEEL_DOWN,MOUSE_BUTTON_WHEEL_UP]:scroll_by(amount)
        elif e.button_index==MOUSE_BUTTON_RIGHT and e.pressed:
            if states.input!="idle" or not b.menu.open(b,hit(e.position/b.scale)):back()
        elif e.button_index==MOUSE_BUTTON_LEFT:
            if e.pressed:begin(e.position/b.scale)
            else:release(e.position/b.scale)
    elif e is InputEventMouseMotion:motion(e.position/b.scale)

func begin(p):
    var b=board
    if states.input!="idle":return
    if states.pileMotion=="closing":
        b.stack.finish(b)
        b.layout()
        b.dirty=true
    if b.search.visible and b.search.get_rect().has_point(p):return
    if b.search.has_focus():b.search.release_focus()
    send("input","press")
    down=Time.get_ticks_msec()
    b.speed=0
    # Browser mouse buttons truncate subpixel coordinates. Preserve the last
    # motion sample for the grab only. The press itself still decides the hit.
    b.origin=b.pointer if finger<0 and (b.pointer*b.scale).floor()==p*b.scale else p
    b.pointer=p
    b.guests.slide.clear()
    b.press=hit(p)

func motion(p):
    var b=board
    var prev=b.pointer
    b.pointer=p
    var diff=p-b.origin
    if b.menu.key!="":return
    if states.input=="idle":
        if b.focus.size()==1 and b.actors.has(b.focus[0]):
            var node=b.actors[b.focus[0]]
            if node.foil_at(p):b.pointer_dirty=true
        if not b.focus.size() and not b.pile.size() and states.loot=="idle":
            if p.y>b.dock+39:dock(true)
            elif p.y<b.dock+18 and b.raised and lower_in<=0:lower_in=clock.settle*.001
        return
    if states.input=="pressed" and diff.length()>=clock.slop:
        var h=b.press
        if h.has("card") and not b.model.cards.has(h.card):
            cancel()
            return
        var pan=not h.has("card") or h.get("zone") in ["town","focus","loot"]
        if not pan:
            pan=b.organizer.picking(b) or (h.zone=="spread" and not b.focus.is_empty())
            pan=pan or b.model.cards[h.card].kind=="visitor" or not b.refinery.recipe.is_empty()
        if finger>=0 and Time.get_ticks_msec()-down<clock.arm:
            if h.get("zone") in ["grid","spread"] and abs(diff.y)>abs(diff.x):pan=true
            if h.get("zone") in ["tray","hand"] and abs(diff.x)>abs(diff.y):pan=true
        if pan:
            send("input","pan")
        else:
            send("input","lift")
            send("carry","open" if b.pile.size() else "take")
            b.drag=h.card
            b.dirty=true
            if states.dock=="away":send("dock","lower")
            if b.model.cards[h.card].kind=="glyph":
                b.echo.clear(b)
                b.grip.prior_choice=b.chosen
                choose_slot(-1)
                send("runeMotion","lift")
    if states.input=="pan":
        if states.loot!="idle" and b.focus.is_empty():return
        var delta=prev-p
        if b.press.get("lane",false):
            b.guests.pan(b,delta.x)
        elif b.press.get("zone") in ["hand","tray"]:
            var rtl=b.press.zone=="tray" and b.refinery.recipe.is_empty() and (not b.expanded or b.focus.size()==2)
            scroll_by(-delta.x if rtl else delta.x)
        else:
            scroll_by(delta.y)
            b.speed=clampf(delta.y*40,-1500,1500)
    if states.input=="held":
        b.pointer_dirty=true

func scroll_by(amount):
    var b=board
    if states.loot!="idle" and b.focus.is_empty():
        b.speed=0
        return
    if b.focus.size() and not b.stack.borrowed(b):
        b.tray_offset+=amount
    elif b.pile.size():
        b.pile_scroll=clampf(b.pile_scroll+amount,0,b.pile_limit)
    elif b.press.get("zone")=="hand" or (b.press.is_empty() and b.pointer.y>b.dock+35):
        b.hand_offset=clampf(b.hand_offset+amount,0,b.hand_limit)
    else:
        b.scroll=clampf(b.scroll+amount,0,b.limit)
    b.dirty=true

func finish(p):
    var b=board
    if states.input=="idle":return
    var state=states.input
    send("input","end")
    if state=="armed":send("actions","release")
    if state=="pressed":tap(b.press)
    if state=="pan" and b.tab in ["report","tree"] and b.focus.size():
        var delta=p-b.origin
        if absf(delta.x)>maxf(40,absf(delta.y)*1.3):b.court.cycle(b,1 if delta.x<0 else -1)
    if state=="held":
        var ok=drop(p)
        settle(ok)
    clear_pointer()

func choose_slot(index):
    var b=board
    if b.chosen==index:return
    b.chosen=index
    if b.focus.size() and b.actors.has(b.focus[0]):b.actors[b.focus[0]].queue_redraw()

func rune_intent(slot,owner,uid,p):
    var release=owner!=null and slot==null and p.y>=board.grip.tray(board.size).position.y
    return input_table.decide("runeDrop",{
        "invalid":not release and (slot==null or not slot.open or slot.rune==uid),
        "pull":owner!=null,"release":release,"occupied":slot!=null and slot.rune!=null})

func settle(ok,rejected=true):
    var b=board
    var action="commit" if ok else "cancel"
    send("carry",action)
    if states.runeMotion in ["held","preview"]:
        if not ok:choose_slot(b.grip.prior_choice)
        send("runeMotion",action)
    if b.focus.is_empty():b.flights.start(b,b.drag,ok)
    if b.actors.has(b.drag):
        var a=b.actors[b.drag]
        if ok:a.flash=.22
        elif rejected:a.red=.24

func clear_pointer():
    board.grip.reset()
    board.set_preview({})
    board.hand_drop.cancel(board)
    board.drag=""
    if board.hands.is_empty() and states.dock!="away":send("dock","hide")
    board.press={}
    send("input","release")
    board.dirty=true

func cancel():
    releasing=false
    if board.menu.key!="":board.menu.close(board)
    if states.input=="idle":return
    if states.input=="held":settle(false,false)
    send("input","end")
    clear_pointer()

func rest(settled):
    # 余辉、牌堆回弹和战场动画不阻塞符文状态机。
    if rune_time<=0 and states.runeMotion in ["landing","returning"]:send("runeMotion","settle")
    if not settled:return
    if reward_time>0:return
    if states.loot=="revealing":send("loot","land")
    elif states.loot=="stowing":
        board.prizes.release(board)
        send("loot","settle")

func close_focus(exchange=false):
    var b=board
    if not b.focus.size():return
    var city=b.focus[0].begins_with("city:")
    if city and b.court.phase=="flip":
        b.court.close_after_flip=true
        return
    if city:
        b.court.phase="return"
        b.court.returning=b.focus[0]
    if b.reverse:send("face","flip")
    if b.expanded:send("fold","close")
    send("cityBrowse" if city else "browse","clear")
    if states.pile in ["borrowed","projected"]:send("pile","release")
    for k in b.focus:
        if b.actors.has(k):b.actors[k].reverse=false
        if not city and b.drag=="":
            var incoming=exchange and k!=b.focus[b.anchor]
            b.flights.start(b,k,exchange,(1 if incoming else -1) if exchange else 0)
    b.candidates.reset()
    b.refinery.clear()
    b.court.pending=-1
    b.focus=[]
    b.undo_rune={}
    b.echo.clear(b)
    b.set_preview({})
    b.chosen=-1
    b.last_rune=""
    b.anchor=0
    b.expanded=false
    b.reverse=false
    b.tray_offset=0
    b.dirty=true

func close_pile(immediate=false):
    if board.pile.size():
        board.speed=0
        if states.pile!="closed":send("pile","close")
        board.stack.close(board,immediate)
        board.guests.browsing=false
        board.dirty=true

func back():
    var b=board
    b.guests.slide.clear()
    b.dirty=true
    if states.input!="idle":cancel()
    elif b.menu.key!="":b.menu.close(b)
    elif b.tab=="report" and b.focus.size():close_focus()
    elif b.reverse:flip()
    elif b.expanded:fold()
    elif b.focus.size():close_focus()
    elif states.loot!="idle":take()
    elif b.pile.size():close_pile()
    elif b.filter_open:b.filter_open=false
    elif b.organizer.picking(b):b.organizer.clear(b)
    elif b.court.active(b.tab):b.court.leave(b)
    elif b.tab!="store":switch("store")
    elif b.raised:dock(false)

func switch(tab):
    var b=board
    b.flights.clear(b)
    b.organizer.clear(b)
    b.organizer.reset()
    send("rail",tab if tab in ["merge","scrap","sort"] else "idle")
    if tab=="court" or not b.court.active(tab):b.court.history.clear()
    var page="city" if b.court.active(tab) else "plans" if tab=="plans" else "store"
    if states.page!=page:send("page",page)
    b.court.reset_reader()
    b.court.stage.reset()
    if tab!="report" and not tab.begins_with("goal/"):b.court.report.reset()
    if b.tab=="hunt" or tab=="hunt":b.court.bounty.clear_motion()
    if b.tab=="tree":b.court.talents.memory[b.branch]=b.scroll
    if b.tab=="store" and b.court.active(tab):b.court.shelf=b.scroll
    b.scroll=b.court.shelf if b.court.active(b.tab) and tab=="store" else 0
    if tab=="tree":b.scroll=b.court.talents.memory.get(b.branch,-1)
    if b.court.active(tab) or b.court.active(b.tab):b.speed=0
    b.tab=tab
    b.pending_plan={}
    b.filter_open=false
    b.selected=[]
    b.plan={}
    b.rebuild()

func fold():
    var b=board
    send("fold","close" if b.expanded else "open")
    b.echo.clear(b)
    choose_slot(-1)
    b.expanded=not b.expanded
    b.last_rune=""
    b.tray_offset=0
    for k in b.focus:
        if b.actors.has(k):b.actors[k].queue_redraw()

func flip():
    send("face","flip")
    if states.cityBrowse=="single":board.court.phase="flip"
    board.reverse=not board.reverse

func take():
    if states.loot=="revealing":
        for k in board.loot:
            if board.actors.has(k):board.actors[k].finish_deal()
        send("loot","land")
        return
    if states.loot!="shown":return
    send("loot","collect")
    if states.rail=="result":send("rail","merge")
    board.prizes.collect(board)
    board.loot=[]
    board.reward=""
    board.rebuild()

func can_swap():
    var b=board
    if b.focus.size()!=2:return false
    var first=b.model.cards[b.focus[b.anchor]]
    var second=b.model.cards[b.focus[1-b.anchor]]
    return input_table.decide("exchange",{
        "pair":true,"placed":first.get("place")!=null,
        "stored":second.get("place")==null and second.location=="bag" and b.focus[1-b.anchor] not in b.loot,
        "kind":first.kind==second.kind and first.kind in ["mob","boss","item"]})=="deploy"

func anchor_at(index):
    var b=board
    if b.focus.size()!=2 or index==b.anchor:return
    if not send("browse","anchor"):return
    b.anchor=index
    for k in b.focus:
        if b.actors.has(k):b.actors[k].queue_redraw()

func tap_detail(key,rect):
    var b=board
    var row=b.model.cards[key]
    var pages=row.kind in ["item","mob"] and b.info(key).get("pages",[]).size()>0
    var at=(b.origin.y-rect.position.y)/maxf(1,rect.size.y)
    var title=at*rect.size.y*320/maxf(1,rect.size.x)<82
    if b.focus.size()==1:
        if pages and (not b.expanded or title or at>.95):fold()
        return
    var side=b.focus.find(key)
    if side<0:return
    var intent=input_table.decide("pairTap",{"pages":pages,"expanded":b.expanded,
        "base":side==b.anchor,"portrait":at>.19 and at<.58,"title":title,"bottom":at>.935})
    if intent=="anchor":anchor_at(side)
    if intent in ["expand","collapse"]:fold()

func dismiss_source(key):
    var b=board
    if key not in b.focus:return
    if b.focus.size()==1:
        close_focus()
        return
    if not send("browse","drop"):return
    if b.expanded:fold()
    b.focus.erase(key)
    b.anchor=0
    b.tray_offset=0
    b.dirty=true

func tap(h):
    var b=board
    b.dirty=true
    if h.has("card") and not b.model.cards.has(h.card):return
    var id=h.id
    if b.court.phase=="return":return
    if b.court.phase in ["lift","flip"] and id.begins_with("action"):return
    if b.menu.key!="":
        b.menu.choose(b,id)
        return
    if states.loot!="idle":
        if id=="again" and states.loot=="shown" and b.prizes.from_pack:
            take()
            b.prizes.release(b)
            send("loot","settle")
            reward_time=0
            tap({"id":"pack"})
        elif id=="take" or states.loot=="revealing":take()
        return
    if h.has("source"):
        dismiss_source(h.source)
        return
    if id=="":
        if b.tab.begins_with("goal/"):b.court.report.reopen=false
        if b.focus.size():close_focus()
        elif b.pile.size():close_pile()
        elif b.organizer.picking(b):b.organizer.clear(b)
        elif b.raised:dock(false)
        return
    if id.begins_with("clip/"):
        b.court.stage.play(id.split("/")[1])
        b.rebuild()
        for node in b.actors.values():node.queue_redraw()
        return
    if id.begins_with("pick/"):
        b.refinery.pick(b,id.trim_prefix("pick/"))
        return
    if id.begins_with("search/"):
        b.search.toggle(id.trim_prefix("search/"))
        return
    if id.begins_with("action/"):
        b.court.act(b,int(id.split("/")[1]))
        return
    if id.begins_with("snapshot/"):
        b.pending_plan={}
        var whole=id!="snapshot/0"
        var floors=range(b.model.floors.size()) if whole else [b.fi]
        command(["snapshot",-1 if whole else b.fi,b.words.plan_names(floors,b.model.plans.size(),whole)])
        return
    if id.begins_with("plan/"):
        var plan=b.model.plans[int(id.split("/")[1])]
        if b.pending_plan.get("id")==plan.id:
            if command(["work",b.pending_plan.req]).ok:switch("store")
            b.pending_plan={}
            return
        var groups=[plan.entries]
        var start_floor=b.fi
        if plan.entries.size() and plan.entries[0].begins_with("ref:"):
            start_floor=0
            groups=[]
            for ref in plan.entries:
                var found=b.model.plans.filter(func(p):return "ref:"+p.id==ref)
                if not found.size():return
                groups.append(found[0].entries)
        var req={"op":"lineup","groups":groups,"fi":start_floor,"preview":true}
        var r=command(["work",req])
        if r.ok:
            req.erase("preview")
            req.plan=r.plan
            b.pending_plan={"id":plan.id,"req":req}
        return
    if id.begins_with("branch/"):
        b.court.talents.branch(b,id.split("/")[1])
        return
    if id.begins_with("more/") and b.focus.size()==2:
        b.menu.open(b,{"card":b.focus[int(id.split("/")[1])],"zone":"focus"})
        return
    if id.begins_with("base/"):
        anchor_at(int(id.split("/")[1]))
        return
    match id:
        "sortUndo":b.organizer.undo(b)
        "bundle":b.organizer.begin(b)
        "unpick":b.organizer.clear(b)
        "bind":b.organizer.bundle(b)
        "undo":
            if b.undo_rune.size() and command(["glyph",b.undo_rune]).ok:
                for node in b.actors.values():
                    if node.rune_return:node.rune_return=null
                    if node.rune_flight:node.rune_flight=null
                b.undo_rune={}
                b.echo.clear(b)
        "more":b.menu.open(b,{"card":b.focus[0],"zone":"focus"})
        "back":close_focus()
        "phrase":
            choose_slot(-1)
            b.solo.editing=not b.solo.editing
            b.dirty=true
        "expand":fold()
        "compare":
            if b.focus.size()==2:
                dismiss_source(b.focus[1])
            else:
                if b.expanded:fold()
                var choices=b.choices(true)
                if choices.size():
                    send("browse","compare")
                    b.focus.append(choices[0])
                    b.anchor=int(b.info(choices[0]).get("place")!=null)
        "swap":
            var a=b.info(b.focus[b.anchor])
            var c=b.info(b.focus[1-b.anchor])
            if can_swap() and command(["place",c.kind,c.uid,a.place[1],a.place[0]]).ok:close_focus(true)
            else:b.actors[b.focus[1]].red=.24
        "toGoals":b.court.open(b,"goal")
        "action":b.court.act(b,0)
        "pause":
            send("battle","stop" if states.battle=="running" else "start")
        "guide":switch("guide")
        "visitors":
            if Time.get_ticks_msec()-down>=clock.menu:b.guests.open(b)
            else:b.guests.forward(b)
        "guest":
            b.guests.act(b)
        "collapse":
            b.collapsed=not b.collapsed
            b.rebuild()
        "floor":
            b.fi=(b.fi+1)%b.model.floors.size()
            b.pending_plan={}
            b.live=b.words.live(JSON.parse_string(b.host.tick(0,b.fi)))
            b.rebuild()
        "pack":
            var result=command(["pack"])
            if not result.ok:return
            send("loot","open")
            b.prizes.from_pack=true
            for prize in result.got:
                if prize.has("uid"):
                    var k=prize.kind+":"+str(int(prize.uid))
                    if b.model.cards.has(k):b.loot.append(k)
                else:b.reward+=b.txt.l.resources.get(prize.kind,prize.kind)+" +"+str(int(prize.n))+" "
            b.rebuild()
        "all","mob","item","boss","glyph":
            b.kind=id
            b.scroll=0
            b.rebuild()
        "filter":b.filter_open=not b.filter_open
        "stacks","grid":
            b.grid=id=="grid"
            b.filter_open=false
            b.scroll=0
            b.rebuild()
        "court","report","merge","scrap","plans","sort":switch("store" if b.tab==id else id)
        "work":switch("store" if b.tab in ["merge","scrap"] else "merge")
        "store":b.court.leave(b)
        "refine","keepAim","takeAim":b.refinery.commit(b,id)
        "auto":
            var list=JSON.parse_string(b.host.fill(b.tab,JSON.stringify(b.flatten(b.stock.map(func(g):return g.front())))))
            b.selected=list
            b.plan={}
        "clear":
            b.selected=[]
            b.plan={}
        "confirm":work()
        _:
            if h.has("card"):card_tap(h)

func work():
    var b=board
    if b.selected.is_empty():return
    var req={"op":b.tab,"keys":b.selected,"protected":b.flatten(b.model.hand)}
    if b.plan.is_empty():
        req.preview=true
        var p=command(["work",req])
        if p.ok:b.plan=p
        else:
            for k in b.selected:
                if b.actors.has(k):b.actors[k].red=.24
    else:
        req.plan=b.plan
        var result=command(["work",req])
        if result.ok:
            b.selected=[]
            if result.get("results",[]).size():
                send("rail","made")
                send("loot","open")
                for item in result.results:
                    b.loot.append(item.kind+":"+str(int(item.uid)))
                b.rebuild()
        b.plan={}

func locate_owner(source):
    var b=board
    var uid=str(int(source[0]))
    for kind in ["mob","item"]:
        var host=kind+":"+uid
        if not b.model.cards.has(host):continue
        close_focus()
        card_tap({"card":host,"zone":"focusTarget"})
        fold()
        choose_slot(slot_index(source[1]))
        return true
    return false

func slot_index(pos):
    return int(pos/3)*3+2-int(pos)%3

func card_tap(h):
    var b=board
    var k=h.card
    var r=b.model.cards[k]
    if b.organizer.picking(b) and h.zone not in ["grid","hand"]:
        if b.actors.has(k):b.actors[k].red=.24
        return
    if b.tab=="sort" and h.zone in ["grid","hand"]:
        b.organizer.choose(b,h)
    elif r.kind=="link":
        b.court.open(b,r.id)
    elif h.zone=="grid" and b.tab in ["merge","scrap"]:
        if k in b.selected:b.selected.erase(k)
        else:b.selected.append(k)
        b.plan={}
    elif h.zone=="focus":
        tap_detail(k,b.actors[k].box)
    elif h.zone=="spread" and b.stack.borrowed(b):
        b.focus=[k]
        b.undo_rune={}
        b.set_preview({})
        b.chosen=-1
        if b.reverse:flip()
    elif h.zone=="tray":
        if b.refinery.recipe.has("picks"):
            b.refinery.pick(b,k)
            return
        if b.expanded and b.focus.size()==1:return
        if b.focus.size()==2:send("browse","replace")
        b.focus[1-b.anchor if b.focus.size()==2 else 0]=k
    elif h.zone=="slot":
        var index=slot_index(h.socket.pos)
        choose_slot(-1 if b.chosen==index else index)
        b.actors[k].flash=.26
    elif h.zone in ["grid","hand"] and b.groups.has(k) and b.groups[k].size()>1:
        b.stack.open(b,h)
    else:
        if b.pile.size():send("pile","borrow")
        elif r.kind in ["mob","boss","item"]:send("pile","project")
        if k.begins_with("city:"):
            send("cityBrowse","pin")
            b.court.phase="lift"
        else:send("browse","pin")
        b.focus=[k]

func drop(p):
    var b=board
    var k=b.drag
    var r=b.model.cards[k]
    var h=hit(p,k)
    if b.focus.size():
        if r.kind!="glyph" or b.focus.size()!=1:return false
        var src=b.info(k).owner
        var slot=null
        for entry in b.hits:
            if entry.has("band") and entry.band.has_point(p):
                slot=entry.socket
                break
        if rune_intent(slot,src,r.uid,p)=="cancel":return false
        var dst=[b.model.cards[b.focus[0]].uid,slot.pos] if slot else null
        if dst==src:return false
        var other=slot.rune if slot else null
        if not command(["glyph",{"uid":r.uid,"from":src,"to":dst,"other":other}]).ok:return false
        b.undo_rune={"uid":r.uid,"from":dst,"to":src,"other":other if src!=null else null}
        b.last_rune=k if dst==null else ""
        if other!=null:
            var peer="glyph:"+str(int(other))
            if b.actors.has(peer):b.actors[peer].return_glyph(src!=null)
            if src==null:b.last_rune=peer
        if b.last_rune!="":b.pin_index=b.grip.pin(b.size,b.tray_offset,p.x)
        var tile=b.actors[k]
        tile.burst(dst!=null)
        b.echo.pulse(b,slot.pos if slot else src[1],r,tile.cue[3] if tile.cue.size() else .6)
        return true
    var ok=false
    var entries=b.model.hand.duplicate(true)
    var held=k in b.flatten(entries)
    var destination=b.hand_drop.locate(b,p,h)
    var seat=b.Carry.seat(b,r.kind,p)
    if seat:
        var previous=b.model.floors[b.fi][r.kind][seat.pos]
        var index=b.stock.find([k])
        ok=command(["place",r.kind,r.uid,seat.pos,b.fi]).ok
        if ok and previous!=null and int(previous)!=int(r.uid):
            b.Carry.land_peer(b,r.kind+":"+str(int(previous)))
        if ok and b.grid and previous!=null and index>=0:
            b.saved_order[r.kind+":"+str(int(previous))]=index
            b.rebuild()
    elif destination.size() or b.body.has_point(p):
        var to_hand=not destination.is_empty()
        # Resolve a hand target before touching the floor. A stale member must
        # reject the whole move, without first withdrawing the card.
        if to_hand or held:
            entries=remove_entry(entries,k)
            if to_hand and not b.hand_drop.insert(b,entries,k,destination):return false
        if r.location=="field":
            if to_hand:
                ok=command(["withdraw",r.kind,r.uid,entries]).ok
            elif h.get("zone")=="grid" and b.model.cards[h.card].kind==r.kind:
                var target=b.model.cards[h.card]
                var index=b.stock.find([h.card])
                ok=command(["place",target.kind,target.uid,b.info(k).place[1],b.fi]).ok
                if ok:b.Carry.land_peer(b,h.card)
                if ok and b.grid and index>=0:
                    b.saved_order[k]=index
                    b.rebuild()
            else:ok=command(["withdraw",r.kind,r.uid]).ok
        elif held or to_hand:
            ok=command(["hand",entries]).ok
    if ok:close_pile(true)
    return ok

func remove_entry(entries,k):
    var result=[]
    for e in entries:
        if e is Dictionary and e.has("entries"):
            var rest=remove_entry(e.entries,k)
            if rest.size()<2:result.append_array(rest)
            else:
                e.entries=rest
                result.append(e)
        elif e!=k:result.append(e)
    return result
