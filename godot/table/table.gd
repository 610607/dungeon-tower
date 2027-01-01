extends "res://table/ink.gd"
const Layout = preload("res://card/layout.gd")
const Tile = preload("res://table/tile.gd")
const Layer = preload("res://table/layer.gd")
const Flow = preload("res://table/flow.gd")
const Battle=preload("res://table/battle.gd")
var sky=preload("res://table/field.gd").new()
var words=preload("res://table/card_words.gd").new()
var flow = Flow.new()
var refinery=preload("res://table/refine.gd").new()
var search=preload("res://table/search.gd").new()
var menu=preload("res://table/actions.gd").new()
var prizes=preload("res://table/rewards.gd").new()
var solo=preload("res://table/single_fold.gd").new()
var candidates=preload("res://table/candidate_strip.gd").new()
var duo=preload("res://table/comparison.gd").new()
var court=preload("res://table/city.gd").new()
var host
var txt
var model
var live
var details={}
var layers={}
var actors={}
var hits=[]
var used={}
var groups={}
var stock=[]
var hands=[]
var tab="store"
var kind="all"
var grid=false
var fi=0
var collapsed=false
var branch="legion"
var scroll=0.0
var limit=0.0
const Carry=preload("res://table/carry.gd")
const PileMotion=preload("res://table/pile_motion.gd")
var stack=PileMotion.new()
var flights=preload("res://table/flights.gd").new()
var pile=[]
var pile_scroll=0.0
var pile_limit=0.0
var pile_origin
var focus=[]
var expanded=false
var anchor=0
var reverse=false
var loot=[]
var reward=""
var raised=false
const DockMotion=preload("res://table/dock_motion.gd")
var lift=DockMotion.new()
var drag=""
var press={}
var origin=Vector2.ZERO
var pointer=Vector2.ZERO
var scrolling=false
var speed=0.0
var elapsed=0.0
var view=Rect2()
var body=Rect2()
var dock=0.0
var layer
var selected=[]
var plan={}
var filter_open=false
var failed=false
var review=false
var dirty=true
var hand_offset=0.0
var tray_offset=0.0
var undo_rune={}
var last_rune=""
var pin_index=0
var saved_order={}
var inventory=""
var pending_plan={}
var chosen=-1
var previews={}
var grip=preload("res://table/rune_grip.gd").new()
var callback
var combat_probe=false
var fixed=false
var steps=0
var guests=preload("res://table/encounters.gd").new()
var bars=preload("res://table/live_bars.gd").new()
var backdrop=preload("res://table/cache.gd").new()
var field_cache=preload("res://table/cache.gd").new()
var trim=preload("res://table/trim.gd").new()
var hand_drop=preload("res://table/hand_drop.gd").new()
var organizer=preload("res://table/organizer.gd").new()
var hand_limit=0.0
var stock_cache=preload("res://table/cache.gd").new()
var stock_return=preload("res://table/stock_return.gd").new()
var stock_layout=preload("res://table/stock_layout.gd").new()
var generation=0
var pointer_dirty=false
var yielded={}
var echo=preload("res://table/rune_echo.gd").new()
var profiling=false
var refresh=preload("res://table/refresh.gd").new()
var notice=preload("res://table/notice.gd").new()
# 底座页面都开在这上面，见 table/base/stage.gd。
var stage=preload("res://table/base/stage.gd").new()


func _ready():
    Input.use_accumulated_input=false
    host=JavaScriptBridge.get_interface("TowerNative")
    txt=JSON.parse_string(host.labels())
    words.bind(txt)
    prepare(host,txt)
    flow.board=self
    flow.start()
    for id in ["base","combat","visitors","shift","badges","stock","dock","notice","pile","spread","flight","focus","sources","comparison","air"]:
        var node=Layer.new()
        node.ink=self
        node.clip_contents=true
        if id=="notice":node.mouse_filter=Control.MOUSE_FILTER_IGNORE
        if id=="base":
            add_child(field_cache)
            field_cache.mount(null)
        elif id=="combat":
            field_cache.surface.add_child(backdrop)
            backdrop.mount(layers.base)
            field_cache.surface.add_child(node)
            field_cache.surface.add_child(bars)
        elif id=="visitors":
            field_cache.surface.add_child(node)
        elif id=="stock":
            add_child(stock_cache)
            stock_cache.mount(node)
        else:add_child(node)
        layers[id]=node
    search.mount(self)
    add_child(stage)
    review=host.review
    if review:
        profiling=bool(host.profile)
        host.draws=0
        callback=JavaScriptBridge.create_callback(probe)
        host.probe=callback
    reload()

func probe(args):
    match args[0]:
        "reset":
            flow.reset()
            notice.reset(int(args[1]) if args.size()>1 else -1)
            reload()
        "freeze":
            fixed=bool(args[1])
            stock_layout.force=false
        "combat":
            if fixed:
                combat_probe=true
                stock_layout.force=bool(args[1])
                if bool(args[1]):dirty=true
        "step": steps+=1
        "stage":
            match args[1]:
                "open":preload("res://table/base/sample.gd").open(self,stage.board_rect(actors,args[2] if args.size()>2 else ""))
                "state":host.stage=JSON.stringify(stage.describe())
        "state": publish()
        # 先记录并重画，推进一拍后再读。
        "text":
            lettering=[]
            var waiting=[self]
            while waiting:
                var node=waiting.pop_back()
                if node is CanvasItem:node.queue_redraw()
                waiting.append_array(node.get_children())
            for cache in [stock_cache,field_cache,backdrop]:cache.signature=[]
            dirty=true
        "lettering":
            host.lettering=JSON.stringify(lettering)
            lettering=null

func reload():
    model=words.cards(JSON.parse_string(host.snapshot()))
    search.refresh()
    live=words.live(JSON.parse_string(host.tick(0,fi)))
    inventory=live.inventory
    details.clear()
    for node in actors.values():
        node.queue_redraw()
    rebuild()

# A stored reference does not change the glyph's installation.
func collectible(key):
    var row=model.cards.get(key,{})
    return row.get("location")=="bag" or (row.get("location")=="socket" and row.get("kind")=="glyph")

func flatten(entries):
    var keys=[]
    for entry in entries:
        if entry is String:
            if collectible(entry):
                keys.append(entry)
        elif entry is Dictionary:
            keys.append_array(flatten(entry.get("entries",[])))
    return keys

func rebuild():
    generation+=1
    var held={}
    hands=[]
    stock=[]
    for entry in model.hand:
        var keys=flatten([entry]).filter(func(k):return not held.has(k))
        if keys.size():
            hands.append(keys)
            for k in keys:
                held[k]=true
    if hands.is_empty() and drag=="" and flow.states.dock!="away":
        flow.send("dock","hide")
        raised=false
    elif hands.size() and flow.states.dock=="away":flow.send("dock","lower")
    var available=func(k):
        var row=model.cards[k]
        if row.location=="socket" and tab in ["merge","scrap"]:return false
        return (collectible(k) or (row.location=="field" and row.place!=null and (collapsed or row.place[0]!=fi))) and not held.has(k) and not k in loot and (kind=="all" or row.kind==kind) and search.accepts(k,row)
    if grid or organizer.picking(self) or tab in ["merge","scrap"]:
        for k in model.order:
            if available.call(k): stock.append([k])
    else:
        for g in model.groups:
            var keys=g.filter(available)
            if keys.size(): stock.append(keys)
    if search.by_level:
        stock.sort_custom(func(a,b):return model.cards[a[0]].get("level",0)>model.cards[b[0]].get("level",0))
    elif grid:
        for k in saved_order:
            var index=stock.find([k])
            if index>=0:
                var card=stock.pop_at(index)
                stock.insert(mini(saved_order[k],stock.size()),card)
    dirty=true

func info(k):
    if not details.has(k):
        details[k]=words.detail(JSON.parse_string(host.details(k)))
    return details[k]

func _process(dt):
    var ratio=maxf(1,host.ratio())
    var vp=get_viewport_rect().size
    ratio*=minf(1,minf(vp.x/ratio/340,vp.y/ratio/530))
    if ratio<=0:return
    if stage.extent!=vp:stage.resize(vp,host.ratio())
    if view.size!=vp/ratio:
        scale=Vector2.ONE*ratio
        density=ratio
        for node in actors.values():node.queue_redraw()
        size=vp/ratio
        view=Rect2(Vector2.ZERO,size)
        dirty=true
    flow.update(.016 if fixed and steps>0 else 0.0 if fixed else dt)
    if fixed and steps==0:
        RenderingServer.render_loop_enabled=false
        return
    if fixed:
        dt=.016
        steps-=1
    Battle.sync(self)
    elapsed+=dt if flow.states.battle=="running" else 0
    var start=Time.get_ticks_usec() if profiling else 0
    var stepped=(elapsed>=.2 and not fixed) or combat_probe
    if combat_probe:
        elapsed=.2
        combat_probe=false
    if stepped:
        var old_live=live
        live=words.live(JSON.parse_string(host.tick(elapsed,fi)))
        for winner in live.wins:court.bounty.award(self,winner)
        Battle.play(self,live.events)
        elapsed=0
        if live.inventory!=inventory and focus.is_empty() and pile.is_empty() and press.is_empty() and loot.is_empty() and menu.key=="":reload()
        refresh.update(self,old_live)
        if dirty:
            for node in actors.values():
                if node.role=="seat":node.queue_redraw()
    var after_step=Time.get_ticks_usec() if profiling else 0
    if absf(speed)>1 and press.is_empty():
        flow.scroll_by(speed*dt)
        speed*=exp(-7*dt)
    if drag!="" and focus.is_empty() and pointer.y>=dock+39 and hand_limit>0:
        var direction=-1 if pointer.x<24 else 1 if pointer.x>size.x-24 else 0
        var next=clampf(hand_offset+direction*420*dt,0,hand_limit)
        if next!=hand_offset:
            hand_offset=next
            dirty=true
    if lift.step(raised,dt):dirty=true
    hand_drop.step(self,dt)
    grip.step(self,dt)
    stack.step(self,dt)
    flights.step(self,dt)
    guests.step(self,dt)
    court.bounty.step(self,dt)
    var table_changed=dirty
    duo.step(self,dt)
    solo.step(self,dt)
    if flow.states.loot=="stowing":dirty=true
    var before_layout=Time.get_ticks_usec() if profiling else 0
    var reader_only=dirty and not table_changed and not stepped and focus.size()>0 and drag=="" and menu.key=="" and pile.is_empty() and flights.states.is_empty() and flow.states.loot=="idle" and not failed and not host.failed
    var dirty_frame=dirty and not reader_only
    var changed=dirty or pointer_dirty
    if reader_only:
        refresh_reader()
    elif dirty:
        layout()
    elif pointer_dirty and drag!="":
        move_flight()
    var after_layout=Time.get_ticks_usec() if profiling else 0
    pointer_dirty=false
    var settled=true
    var combat_motion=false
    var field_motion=false
    var stock_motion=court.stage.step(self,dt) or (tab=="hunt" and court.bounty.busy)
    var dim_grid=tab in ["store","merge","scrap","sort"] and (focus.size()>0 or (pile.size()>0 and not stack.hand and flow.states.pileMotion!="closing"))
    var rewards=prizes.from_pack and focus.is_empty() and flow.states.loot in ["revealing","shown"] and tab in ["store","merge","scrap","sort"]
    var active=stock_cache.dim(dim_grid,dt,dim_grid and not focus.is_empty(),body,size,rewards) or stock_motion
    active=duo.advance_pages(self) or active
    active=candidates.advance(self,minf(dt,.06),changed) or active
    for node in actors.values():
        var relayout=dirty_frame and not (stock_layout.reused and node.get_parent()==layers.stock)
        if node.advance(minf(dt,.06),relayout or node.get_parent()==layers.shift or (reader_only and node.get_parent()==layers.focus)):
            active=true
            if node.role!="seat" or node.moving:settled=false
            if node.get_parent()==layers.stock:stock_motion=true
            if node.get_parent()==layers.base:field_motion=true
            if node.get_parent()==layers.combat or node.get_parent()==layers.visitors:combat_motion=true
    var after_actors=Time.get_ticks_usec() if profiling else 0
    var field_update=false
    var stock_update=false
    var repaint=dirty_frame or (stepped and refresh.art_changed)
    # A pointer-only step can displace a seat before the next combat tick.
    var detach=bars.visible and (field_motion or combat_motion)
    if stepped or dirty_frame or detach:
        if bars.sync(self,(stepped or bars.visible) and not field_motion and not combat_motion):repaint=true
        refresh.partition(self)
    var field_rect=Rect2(0,0,size.x,body.position.y)
    if backdrop.visible and (repaint or field_motion or backdrop.was_moving):
        backdrop.sync(field_rect,scale.x,[],field_motion,repaint)
    if stepped or field_motion or combat_motion or dirty_frame or field_cache.was_moving:
        field_update=field_cache.sync(field_rect,scale.x,[],field_motion or combat_motion,dirty_frame or stepped)
    if dirty_frame and stock_motion:stock_return.partition(self)
    if changed or stock_motion or stock_cache.was_moving:
        # A current seat never owns a stock cell, including when there are
        # already cards in hand. Layout bounds still invalidate the cache.
        var stock_drag="" if press.get("zone")=="seat" and tab=="store" and not collapsed else drag
        stock_update=stock_cache.sync(body,scale.x,[generation,tab,fi,flights.stock_keys(self),branch,scroll,selected.duplicate(),pending_plan.get("id"),focus.duplicate(),pile.front() if pile.size() else "",prizes.origins.size(),stock_drag,court.returning,live.crew,live.contract,[live.log,int(live.time)] if tab=="report" else [],live.maps,live.magic if tab=="tree" else 0],stock_motion)
    if profiling:
        host.measure(stepped,dirty_frame,after_step-start,after_layout-before_layout,after_actors-after_layout,
            Time.get_ticks_usec()-after_actors,field_update,stock_update,dirty_frame and stock_layout.reused)
    var fading=notice.step(int(live.chainCut),dt,txt.chainFull.length())
    if fading or dirty_frame:notice.draw(self)
    active=echo.step(self,dt) or active or fading
    active=court.shade(self,dt) or active
    court.watch(self)
    flow.rest(settled)
    RenderingServer.render_loop_enabled=active or changed or stepped
    if review and RenderingServer.render_loop_enabled:host.draws=int(host.draws)+1
    if review:
        if fixed or changed or stepped:publish()
        host.frame=int(host.frame)+1

func publish():
    var boxes={}
    var poses={}
    for h in hits:
        var r=h.rect
        if h.has("card"):
            var node=actors[h.card]
            r=node.box.intersection(node.clip)
            if node.rune_flight:
                var flight=node.rune_flight
                poses[node.key]=[flight.width,flight.blend,flight.zoom,node.angle]
            if node.on_rail():
                var rect=node.box
                boxes["rail/"+h.card]=[rect.position.x,rect.position.y,rect.size.x,rect.size.y,node.angle]
        if h.has("source"):r=candidates.views[h.source].box
        boxes[h.id]=[r.position.x,r.position.y,r.size.x,r.size.y]
    var state=dict_state(boxes)
    if court.active(tab):state.shelf=court.shelf
    if tab=="hunt":
        var board=court.bounty
        state.bounty={"current":board.current,"planned":board.planned,"message":board.stamp,"description":board.description,"members":{}}
        for k in board.weights:
            var a=actors.get(k)
            if a and a.role=="town":
                state.bounty.members[k]=[a.box.position.x,a.box.position.y,a.box.size.x,a.box.size.y,board.weights[k]]
    if tab in ["report","tree"]:
        var key=focus[0] if focus.size() else court.returning
        if actors.has(key):
            var actor=actors[key]
            var r=actor.box
            state.folio={"card":key,"back":actor.turn>=.5 or actor.closing_back,"turn":actor.turn,"blend":Tile.Folio.blend(actor.reader_amount,actor.row.kind),
                "width":actor.scale.x*actor.size.x,"bounds":[r.position.x,r.position.y,r.size.x,r.size.y]}
    if poses:state.runePoses=poses
    host.state=JSON.stringify(state)

func dict_state(boxes):
    var state={"intent":grip.intent,"notice":notice.phase,"previews":previews,"flights":flights.states,"meters":live.meters,"picked":selected,"undoCount":organizer.history.size(),"guests":guests.keys,"marked":live.watch,"handOffset":hand_offset,"handLimit":hand_limit,"states":flow.states,"returningRewards":prizes.origins.keys(),"foldProgress":duo.progress if focus.size()==2 else solo.progress,"reader":court.phase,"chosen":chosen,"battleTime":live.time,"slots":info(focus[0]).get("pages",[]) if focus.size() else [],"tab":tab,"boxes":boxes,"scroll":scroll,"focus":focus,"pile":pile.size(),"raised":raised,"drag":drag,
        "seats":model.floors[fi].mob,"packs":live.packs,"maps":live.maps,"crew":live.crew,"anchor":anchor,"hand":hands,
        "expanded":expanded,"back":reverse,"loot":loot,"nodes":actors.size(),"first":stock[0][0] if stock.size() else ""}

    if solo.progress>0:
        state.phraseMix=solo.mix
        state.editing=solo.editing
    return state

func use_layer(id,r):
    layer=layers[id]
    layer.position=r.position
    layer.size=r.size
    layer.visible=true
    layer.commands.clear()
    layer.queue_redraw()

func panel(r,c):
    layer.commands.append(["draw_rect",r,Color(c)])

func button(id,s,r,c=GOLD,px=14):
    layer.commands.append(["word",s,r.position.x+2,r.get_center().y-px*.5,px,c,r.size.x-4,true])
    if id!="":
        hits.append({"id":id,"rect":r})

# The stack still owns its order. While its top is in the reader, display
# the first remaining member without moving or re-counting the collection.
func stack_front(key,group):
    if focus.size()!=1 or not model.cards[key].has("socketHost"):return key
    var host=model.cards[focus[0]].get("uid")
    if model.cards[key].socketHost!=host:return key
    for other in group:
        if model.cards[other].get("socketHost")!=host:return other
    return ""

func tile(k,r,role,n=1,a=0.0,members=[]):
    if not model.cards.has(k):return
    if k in focus and role!="focus":return
    # 停稳的牌落在整屏幕像素上，字和图才不掉笔画。跟手和折叠途中保持连续。
    if not role in ["drag","slot"] and (role!="focus" or solo.progress in [0.0,1.0]):r=snap_rect(r)
    if k in prizes.origins and role!="returning":return
    if k in loot and role!="loot":return
    if k==drag and role!="drag" and actors.has(k):
        if role=="slot":return
        if role in ["seat","grid","hand","spread","tray"]:return
    if k in pile and role in ["grid","hand","seat"]:return
    if role in ["grid","hand"] and focus.size()==1 and model.cards[k].has("socketHost"):
        members=groups.get(k,[])
        k=stack_front(k,members)
        if not k:return
    var previous_layer=layer
    if flights.states.has(k) and role in ["grid","hand","seat","homing","spread"]:
        if not layers.flight.visible:use_layer("flight",view)
        layer=layers.flight
    var node=actors.get(k)
    if not node:
        node=Tile.new()
        node.ink=self
        node.key=k
        layer.add_child(node)
        actors[k]=node
    elif node.get_parent()!=layer:
        node.reparent(layer,false)
    if role!="town" and node.z_index:node.z_index=0
    if used.has(k):
        hits=hits.filter(func(h):return h.get("card")!=k)
    used[k]=true
    if node.row!=model.cards[k]:node.queue_redraw()
    node.row=model.cards[k]
    if n>1 or node.under.size():
        var under=trim.undercards(k,members if members.size() else groups.get(k,[]),model.cards) if n>1 else []
        if under!=node.under:
            node.under=under
            node.queue_redraw()
    node.target(r,role,n,a,Rect2(layer.position,layer.size),role=="drag")
    layer.move_child(node,-1)
    layer=previous_layer
    hits.append({"id":role+"/"+k,"card":k,"rect":r,"zone":role})

# A fold changes neither the shelf nor the battle. Rebuild only its input
# surface and the actors previously owned by the reader. No duplicate tiles.
func refresh_reader():
    dirty=false
    var previous=[]
    for node in layers.focus.get_children():
        previous.append(node.key)
        used.erase(node.key)
    hits.clear()
    use_layer("focus",view)
    var veil=view
    if tab in ["store","merge","scrap","sort"]:veil.size.y=body.position.y
    panel(veil,court.veil(self))
    reader_content()
    for k in previous:
        if not used.has(k):
            actors[k].queue_free()
            actors.erase(k)

func reader_content():
    layers.sources.hide()
    layers.sources.size=size
    if not court.uses_folio(self):panel(Rect2(0,0,size.x,40),"#101321")
    reading()
    if focus.size()==2:
        use_layer("comparison",view)
        duo.controls(self)

func layout():
    stock_return.reset()
    stock_layout.reused=false
    dirty=false
    used.clear()
    hits.clear()
    groups.clear()
    for node in layers.values():node.hide()
    use_layer("badges",view)
    use_layer("combat",view)
    use_layer("shift",view)
    use_layer("base",view)
    var top=40.0 if collapsed else snap(minf(200,size.y*.32))
    var reserve=hands.size()>0 or (drag!="" and focus.is_empty() and not hand_drop.floating(self)) or tab in ["sort","merge","scrap"]
    dock=size.y-101-lift.pose.y*62.6 if reserve else size.y-38
    if court.uses_folio(self):dock=size.y
    dock=snap(dock)
    body=Rect2(0,top+39,size.x,dock-top-39)
    if tab in ["hunt","report"]:body=Rect2(0,top+38,size.x,dock-top-38)
    if tab=="tree":body=Rect2(0,top+74,size.x,dock-top-74)
    panel(view,"#181725")
    battle(top)
    # The visitor lane is clipped, including when its overflow chip vanishes.
    layer=layers.badges
    tabs(top)
    use_layer("stock",body)
    var woven=tab in ["store","merge","scrap","sort"]
    layer.material=stock_cache.felt(body,size) if woven else null
    panel(Rect2(Vector2.ZERO,body.size),"#ffffff" if woven else "#181725")
    prizes.destinations.clear()
    if tab in ["store","merge","scrap","sort"]:
        stock_layout.arrange(self)
    elif tab=="plans":
        plans_view()
    else:
        town()
    use_layer("dock",view)
    if tab in ["store","merge","scrap","sort"] and scroll<limit:
        layer.commands.append(["wash",Rect2(0,dock-52,size.x,52),Color("#11102000"),Color("#111020d9")])
    if not court.uses_folio(self):hand_view()
    var veil=view
    if focus.size() and tab in ["store","merge","scrap","sort"]:
        # The shelf blends into the table independently of the field veil.
        veil.size.y=body.position.y
        if hands.size():panel(Rect2(0,dock,size.x,size.y-dock),"#101522df")
    var borrowed=stack.borrowed(self)
    if pile.size() and (not focus.size() or borrowed):
        if drag=="":hits.clear()
        use_layer("pile",view)
        if borrowed:panel(veil,"#08071b99")
        elif guests.browsing:panel(body,"#09071a66")
        stack.draw(self)
    if court.uses_folio(self) and court.phase=="return" and focus.is_empty():
        use_layer("focus",view)
        panel(veil,court.veil(self))
        panel(Rect2(0,0,142,40),"#0d0d17")
        button("",reader_back(),Rect2(0,0,100,40))
    elif focus.size() or loot.size() or reward!="":
        use_layer("focus",view)
        if not borrowed:
            hits.clear()
            if not prizes.from_pack or focus.size():panel(veil,court.veil(self) if focus.size() else "#08071b99")
        if focus.size():
            reader_content()
        else:
            prizes.draw(self)
    if flow.states.loot=="stowing":prizes.fly(self)
    court.restore(self)
    yielded.clear()
    if drag!="" and model.cards.has(drag):
        use_layer("air",view)
        hand_drop.marker=Rect2()
        tile(drag,drag_rect(),"drag")
        move_flight()
    flights.retain(self)
    for k in actors.keys():
        if not used.has(k):
            actors[k].queue_free()
            actors.erase(k)
    if menu.key!="":
        use_layer("air",view)
        menu.draw(self)
    if failed or host.failed:
        use_layer("air",view)
        button("",txt.t.fail,Rect2(0,0,size.x,36),Color.RED)

func battle(top):
    var w=size.x
    var f=model.floors[fi]
    var ratio=minf(w/390,(top-40)/160)
    var x=(w-390*ratio)/2
    layer.commands.append(["draw_texture_rect_region",images.hall,Rect2(0,40,w,top-40),Rect2(0,0,432,144),Color("#9993b5")])
    layer.commands.append(["wash",Rect2(0,40,w,top-40),Color("#14102033"),Color("#181725")])
    button("collapse",txt.t.field+(" ▸" if collapsed else " ▾"),Rect2(2,0,52,40))
    button("floor",live.region+"  B"+str(fi+1),Rect2(54,0,84,40))
    button("",txt.l.resources.magic+" "+short_num(live.magic),Rect2(142,0,78,20),GOLD,11)
    refresh.resources=[layer.commands[-1]]
    button("",txt.l.resources.dust+" "+short_num(live.dust),Rect2(142,18,78,20),GOLD,11)
    refresh.resources.append(layer.commands[-1])
    button("court",txt.t.court,Rect2(w-114,0,40,40))
    button("guide",txt.l.play.guide,Rect2(w-74,0,36,40),DIM,12)
    button("report",txt.t.report,Rect2(w-38,0,38,40))
    if collapsed:return
    button("floor","B"+str(fi+1)+" ›",Rect2(x,40,36,top-40),GOLD,12)
    for typ in ["item","mob","boss"]:
        for i in f[typ].size():
            var id=f[typ][i]
            var pos=Vector2(35.39+i%2*35.53,29.3+floori(i/2)*47.62) if typ=="item" else Vector2(109.38+i*46.17,81.22) if typ=="mob" else Vector2(294.06,77.45)
            var width=33.53 if typ=="item" else 43.25 if typ=="mob" else 48.8
            var r=snap_rect(Rect2(Vector2(x,40)+pos*ratio,Vector2(width,width*196/144)*ratio))
            hits.append({"id":"place/"+typ+"/"+str(i),"rect":r,"kind":typ,"pos":i})
            if id!=null:
                # Let the draggable row move without re-rendering the rest of the field.
                if drag!="" and press.get("zone")=="seat" and model.cards[drag].kind==typ:layer=layers.shift
                tile(typ+":"+str(int(id)),r,"seat")
                layer=layers.base
            else:
                panel(r,"#141220aa")
    panel(Rect2(0,top-5,w,2),"#a98354")
    Battle.tools(self,x,ratio)
    guests.draw(self,x,ratio)

func tabs(top):
    var w=size.x
    var stock_tab=tab in ["store","merge","scrap","sort","plans"]
    layer.commands.append(["wash",Rect2(0,top,w,39),Color("#302535"),Color("#191928")])
    button("store",txt.t.store+" ▲" if stock_tab else ("< "+txt.t.store if tab=="court" else txt.l.courtText.town),Rect2(2,top,69,39))
    if tab=="plans":
        button("store",txt.l.rail.plans,Rect2(w/2-48,top,96,39))
    elif stock_tab:
        var keys=["all","mob","boss","item","glyph","filter"]
        var pitch=minf(41,(w-72)/keys.size())
        for i in keys.size():
            var k=keys[i]
            var title=txt.l.rail.types.get({"mob":"unit","glyph":"rune"}.get(k,k),txt.l.get(k,txt.t.filter))
            button(k,title,Rect2(w-pitch*(6-i),top,pitch,39),GOLD if kind==k or k=="filter" else DIM)
    elif tab=="tree":court.talents.tabs(self,top,court.refresh(self))
    elif tab=="report":
        var words=txt.l.courtText
        button("toGoals",words.goal,Rect2(w*.27,top,w*.21,38),DIM)
        button("",words.report,Rect2(w*.51,top,w*.22,38))
        panel(Rect2(w*.51,top+36,w*.22,2),"#dc984e")
        button("",live.region,Rect2(w*.78,top,w*.22,38))
    elif tab=="court":
        button("",txt.t.court,Rect2(w*.32,top,w*.36,39))
        button("",live.region,Rect2(w-92,top,90,39),DIM,13)
    else:
        button("court",txt.t.get(tab,court.refresh(self).title),Rect2(w*.32,top,w*.36,39))
    if tab=="hunt":button("",txt.l.courtText.tokens+str(int(live.maps)),Rect2(w-118,top,116,38),GOLD,14)
    search.render(self,top+39)

func stock_view():
    var cols=Carry.columns(size.x)
    var w=Carry.shelf_width(size.x)
    var stride=w*152/112+17
    var left=(size.x-cols*(w+8)+8)/2
    var rows=ceili(float(stock.size())/cols)
    limit=maxf(0,rows*stride+12-body.size.y)
    scroll=clampf(scroll,0,limit)
    var start=maxi(0,floori(scroll/stride)-1)*cols
    var end=mini(stock.size(),(ceili((scroll+body.size.y)/stride)+1)*cols)
    for i in range(start,end):
        var g=stock[i]
        groups[g[0]]=g
        var r=Rect2(left+i%cols*(w+8),body.position.y+17+floori(i/cols)*stride-scroll,w,w*152/112)
        if g[0] in selected:r.position.y-=10
        if prizes.origins and r.intersects(body):prizes.destination(g,r)
        tile(g[0],r,"grid",g.size())

func rail_actions(w,work):
    var options=["merge","scrap","plans","sort"] if not work else ["auto","clear","confirm"]
    var pitch=minf(72 if work else 46,(w-86)/options.size())
    if not work:panel(Rect2(w-2*pitch,dock+6,1,27),"#765145")
    for i in options.size():
        var k=options[i]
        var title=txt.l.rail.get(k,txt.l.actions.get(k,txt.l.clear))
        if k=="auto" and tab=="scrap":title=txt.l.rail.autoJunk
        if k=="confirm":title=(txt.l.apply if plan.size() else txt.l.actions[tab])+" ×"+str(selected.size())
        button(k,title,Rect2(w-(options.size()-i)*pitch,dock,pitch,39),GOLD if work else DIM)

func workshop_bar(w):
    layer.commands.append(["wash",Rect2(0,dock,w,size.y-dock),Color("#211723"),Color("#121322")])
    layer.commands.append(["wash",Rect2(0,dock,w,39),Color("#322332"),Color("#201925")])
    panel(Rect2(0,dock,w,2),"#94684a")
    var work=tab in ["merge","scrap"]
    var y=dock+13
    for band in [[0,0,19,4],[3,4,12,3],[7,7,7,4],[4,11,13,3]]:
        panel(Rect2(8+band[0],y+band[1],band[2],band[3]),"#e2ae71")
    button("work",txt.l.rail.title,Rect2(28,dock,43,39),GOLD,16)
    for i in 4:
        panel(Rect2(74-i,dock+17+(3-i if work else i),1+2*i,1),GOLD)
    hits[-1].rect=Rect2(0,dock,87,39)
    if tab=="sort":organizer.controls(self)
    else:rail_actions(w,work)

func hand_view():
    if hand_drop.floating(self):
        hand_drop.draw_empty(self)
        return
    var w=size.x
    if focus.size() and tab in ["store","merge","scrap","sort"]:
        layer.commands.append(["desk_edge",Rect2(0,dock,w,size.y-dock)])
    else:workshop_bar(w)
    var n=hands.size()
    if tab in ["merge","scrap"] and plan.size():
        button("",txt.l.resources.dust+" +"+str(int(plan.get("dust",0)))+"    "+txt.l.resources.magic+" +"+str(int(plan.get("magic",0))) if tab=="scrap" else txt.l.work.random+" ×"+str(int(plan.get("batches",0))),Rect2(0,dock+41,w,32))
        return
    if n==0:
        hand_limit=0
        hand_offset=0
        return
    var cw=Carry.hand_width(w)
    var step=maxf(maxf(32,cw*.4),minf(cw*.943,(w-cw-26)/maxi(1,n-1)))
    hand_limit=maxf(0,cw+20+step*(n-1)-w)
    hand_offset=clampf(hand_offset,0,hand_limit)
    var offset=maxf(cw*.5+10,(w-step*(n-1))*.5)-hand_offset
    var input=PackedFloat64Array([w,cw*1.36])
    for i in n:input.append(offset+i*step)
    var arc=Layout.hand(input)
    var top=size.y-55.29-lift.pose.x*62.59
    for i in n:
        var g=hands[i]
        groups[g[0]]=g
        if absf(input[i+2]-w*.5)>w*.5+cw:continue
        tile(g[0],Rect2(input[i+2]-cw*.5,top+arc[2*i]-(10 if g[0] in selected else 0),cw,cw*1.36),"hand",g.size(),arc[2*i+1])

func town():
    if tab=="court":
        court.overview(self,court.refresh(self).cards)
        return
    var w=size.x
    var c=txt.l.courtText
    var entries=[]
    if tab=="tree":
        court.talents.draw(self,court.refresh(self))
        return
    elif tab=="report":
        court.report.draw(self,court.refresh(self))
        return
    elif tab=="hunt":
        court.bounty.draw(self,court.refresh(self))
        return
    else:
        entries=court.refresh(self).cards
    var columns=clampi(floori(w/107),3,7)
    var cw=minf(96,w/columns-14)
    var stage=tab=="crew" or tab.begins_with("dress/")
    if stage:
        var n=0
        for id in txt.clips:
            button("clip/"+id,txt.clipNames[id],Rect2(w*n/6,0,w/6,34),GOLD if court.stage.clip==id else DIM)
            hits[-1].rect.position+=body.position
            n+=1
    var points={}
    limit=0
    for i in entries.size():
        var e=entries[i]
        var p=Vector2(w*.5+(i%columns-(columns-1)*.5)*(cw+12),(44 if stage else 14)+floori(i/columns)*(cw*1.36+14))
        if e.has("depth"):
            var peers=entries.filter(func(item):return item.get("depth")==e.depth)
            p=Vector2(w*.5+(peers.find(e)-(peers.size()-1)*.5)*(cw+10),14+e.depth*(cw*1.36+18))
        elif tab.begins_with("spec/"):p.x=w*.5
        points[e.id]=p
        limit=maxf(limit,p.y+cw*1.36+18-body.size.y)
    scroll=clampf(scroll,0,limit)
    for e in entries:
        var p=points[e.id]-Vector2(0,scroll)
        for id in e.get("req",{}):
            if points.has(id):
                layer.commands.append(["draw_line",p,points[id]+Vector2(0,cw*1.36-scroll),GOLD,1])
        var k="city:"+e.id
        model.cards[k]=e
        if p.y+cw*1.36>0 and p.y<body.size.y:
            tile(k,Rect2(body.position+p-Vector2(cw*.5,0),Vector2(cw,cw*1.36)),"town")
    if entries.is_empty():button("",c.emptyFlip,Rect2(0,56,w,40),DIM)

func tray_y():
    return size.y-153

func reader_back():
    if tab=="tree":return txt.l.courtText.toTree
    if tab=="hunt":return txt.l.courtText.toHunt
    if tab=="report" or tab.begins_with("goal/"):return txt.l.courtText.back+txt.l.courtText.report
    return "< "+txt.l.rail.back

func reading():
    var w=size.x
    var t=txt.l
    var pair=focus.size()==2
    var row=model.cards[focus[0]]
    var city=focus[0].begins_with("city:")
    var gear=row.kind in ["item","mob","boss"]
    if court.uses_folio(self):panel(Rect2(0,0,142,40),"#0d0d17")
    button("back",reader_back(),Rect2(0,0,100 if court.uses_folio(self) else 92,40))
    if row.has("location") and not pair:
        button("more",t.actions.more,Rect2(w-55,0,55,40))
    if gear:
        if expanded and not pair:
            button("phrase",t.rail.readPhrase if solo.editing else t.rail.editPhrase,Rect2(92,0,69,40))
        elif row.kind!="boss":button("expand",t.rail.close if expanded else t.rail.expand,Rect2(92,0,52,40))
        if pair or not expanded:button("compare",t.endCompare if pair else t.compareCards,Rect2(144,0,62,40))
        if pair:duo.sync(self)
    if undo_rune.size():button("undo",t.rail.undoShort,Rect2(w-125,0,66,40))
    var cw=minf(Layout.focus(w,size.y)[2],(tray_y()-52)/1.36)
    var top=minf(84,size.y*.1)
    if gear and not pair:top=minf(81.4,size.y*.1)
    if expanded:
        top=44
    if refinery.recipe.size():cw=minf(cw,(tray_y()-top-62)/1.38)
    var ch=tray_y()-top-14 if expanded else cw*(1.4 if gear else 1.38)
    if city:
        var pose=Layout.focus(w,size.y)
        ch=pose[3]
        cw=pose[2]
        top=pose[1]-ch*.5
    if pair:
        duo.layout(self)
    elif solo.progress>0:
        var count=info(focus[0]).pages.size()
        var logical=Layout.fold([count,0,1])[3]
        var travel=smoothstep(.16,.84,solo.progress)
        cw=lerpf(cw,minf(cw,(tray_y()-58)*320/logical),travel)
        ch=roundf(Layout.fold([count,0,solo.progress])[3])*cw/320
        top=lerpf(minf(81.4,size.y*.1),(tray_y()+27-logical*cw/320)*.5,travel)
    for i in focus.size():
        var k=focus[i]
        var x=(w-cw)*.5
        var r=duo.columns[i] if pair else Rect2(x,top,cw,ch)
        tile(k,r,"focus")
        actors[k].reverse=reverse
        if refinery.recipe.size():
            refinery.draw(self,r)
            return
        if city:
            var boxes=Tile.Folio.choices(r.size,row.buttons.size()) if row.get("sheet")=="court" else court.rects(r.size,row.buttons.size())
            for j in boxes.size():
                var hit=boxes[j]
                hit.position+=r.position
                hits.append({"id":"action" if j==0 else "action/"+str(j),"rect":hit})
        elif row.kind=="visitor":
            hits.append({"id":"guest","rect":Rect2(x,r.end.y-46,cw,46)})
        elif gear and solo.progress>0:
            var unit=cw/320
            for page in solo.content:
                for q in page:
                    if not q.open:continue
                    var pos=solo.slots[int(q.pos)]
                    var center=Vector2(x,top)+Vector2(pos[0],pos[1])*unit
                    var sr=Rect2(center-Vector2.ONE*pos[2]*unit*.5,Vector2.ONE*pos[2]*unit)
                    var band=Rect2(x,center.y-19.27*unit,cw,38.54*unit)
                    var ready=solo.fold.ready and expanded
                    if ready:hits.append({"id":"socket/"+str(int(q.pos)),"rect":sr,"band":band,"socket":q})
                    if q.rune!=null:
                        var g="glyph:"+str(int(q.rune))
                        if g==drag:continue
                        tile(g,sr,"slot",1,pos[3])
                        if ready:hits[-1].socket=q
                        else:hits.pop_back()
    if city or row.kind=="visitor" or stack.borrowed(self):return
    if expanded and not pair:
        rune_fan()
        return
    var list=choices()
    if pair or (gear and (row.get("place")!=null or candidates.order.has(focus[0]))):
        if pair or list.size() or candidates.order.size():candidates.draw(self,list)
        return
    if list.is_empty():return
    var strip=Layout.candidates(size,list.size())
    tray_offset=clampf(tray_offset,0,strip[3])
    for i in range(list.size()-1,-1,-1):
        var x=strip[0]-strip[2]*i+tray_offset
        if x<=-strip[1] or x>=w:continue
        var tilt_fraction=1.0-2.0*i/maxi(1,list.size()-1) if list.size()>1 else 0.0
        var top_y=strip[4]+(tilt_fraction*tilt_fraction-.5)*strip[1]*.06
        tile(list[i],Rect2(x,top_y,strip[1],strip[1]*152/112),"tray",1,tilt_fraction*.047)

func rune_fan():
    var cards=model.fan.duplicate()
    var bounds=grip.tray(size)
    var w=grip.width_for(size)
    var pitch=w+7
    if last_rune!="":
        for i in cards.size():
            if last_rune in cards[i]:
                var group=cards.pop_at(i)
                cards.insert(mini(pin_index,cards.size()),group)
                break
    tray_offset=clampf(tray_offset,0,maxf(0,cards.size()*pitch+25-bounds.size.x))
    var first=maxi(0,floori(tray_offset/pitch)-1)
    for i in range(first,mini(cards.size(),first+ceili(bounds.size.x/pitch)+2)):
        var x=bounds.position.x+16+pitch*i-tray_offset
        if x+w<=bounds.position.x or x>=bounds.end.x:continue
        var g=cards[i]
        var k=last_rune if last_rune in g else g.front()
        var t=-1 if i%4==0 else 1 if i%4==3 else 0
        var home=Rect2(x,size.y-20-w*152/112,w,w*152/112)
        if k==drag:
            for edge in [home.position.y,home.end.y]:
                layer.commands.append(["draw_dashed_line",Vector2(x,edge),Vector2(x+w,edge),Color(GOLD,.45),1,4])
            for side in [x,x+w]:
                layer.commands.append(["draw_dashed_line",Vector2(side,home.position.y),Vector2(side,home.end.y),Color(GOLD,.45),1,4])
        tile(k,home,"tray",g.size(),t*PI/60,g)

func choices(comparing=false):
    var r=model.cards[focus[0]]
    var type="glyph" if expanded and focus.size()==1 else r.kind
    var list=[]
    if type in ["mob","boss","item"]:
        return JSON.parse_string(host.candidates(focus[0])).filter(func(k):
            if k in focus or k in loot or not model.cards.has(k):return false
            var place=model.cards[k].get("place")
            return place==null or (int(place[0])==fi and (comparing or focus.size()==2 or r.get("place")==null)))
    for k in model.order:
        var c=model.cards[k]
        if c.kind==type and c.location=="bag" and not k in focus:
            list.append(k)
    if last_rune in list:
        list.erase(last_rune)
        list.push_front(last_rune)
    return list

func describe(node,r,w,h,back):
    var k=node.key
    var pair=focus.size()==2
    var px=14 if pair else 18
    var y=minf(w*.7,h*.55)
    if k.begins_with("city:"):
        court.footer(self,node,r,w,h,y,back)
        return
    if r.kind=="visitor":
        guests.describe(self,node,r,w,h,y)
        return
    if r.kind=="glyph":
        var g=info(k)
        for i in g.effects.size():
            node.word(g.effects[i],12,y+12+i*36,px,GOLD if i==2 else WHITE,w-24)
        return
    if r.kind not in ["item","mob","boss"]:return
    var data=info(k)
    if pair and r.get("stats"):
        duo.stats(self,node)
    elif r.get("stats"):
        trim.stats(node,live.units.get(k))
    var pages=data.get("pages",[])
    if r.get("base",[]).size():
        trim.sentence(node,r,pages.size()==1)
        return
    if pages.size():
        for q in pages[0]:
            var m=int(q.pos)%3
            node.word(q.text,12,y+38+(2-m)*(px+4),px,GOLD if m==0 else WHITE,w-24)

func _input(event):
    if not stage.active():flow.input(event)

func _notification(what):
    if what==NOTIFICATION_APPLICATION_FOCUS_OUT and flow.board:
        flow.cancel()
        flow.finger=-1

func plans_view():
    var w=size.x
    var rail=txt.l.rail
    for i in 2:
        button("snapshot/"+str(i),txt.l.save+" "+[rail.scopeFloor,rail.scopeTower][i],Rect2(i*w/2,4,w/2,38))
        hits[-1].rect.position+=body.position
    limit=maxf(0,model.plans.size()*52+50-body.size.y)
    scroll=clampf(scroll,0,limit)
    for i in model.plans.size():
        var p=model.plans[i]
        var y=48+i*52-scroll
        if y<42 or y>body.size.y:continue
        var preview=pending_plan.get("id")==p.id
        panel(Rect2(12,y,w-24,46),"#352837" if preview else "#241d30")
        var line=p.name+"  ·  "+str(p.entries.size())
        if preview:line+="  "+txt.l.work.apply+"  B"+str(1+int(pending_plan.req.fi))
        button("plan/"+str(i),line,Rect2(12,y,w-24,46),GOLD if preview else WHITE)
        hits[-1].rect.position+=body.position

func drag_rect():
    return Carry.pose(self)

func set_preview(next):
    if next==previews:return
    previews=next
    if focus.size() and actors.has(focus[0]):actors[focus[0]].queue_redraw()

func move_flight():
    # 按原位命中，让位中的卡牌不能把指针带出目标。
    for k in yielded:
        actors[k].goal=yielded[k]
        actors[k].tilt=0
        actors[k].moving=actors[k].box!=yielded[k]
    yielded.clear()
    var target={}
    for h in hits:
        if h.get("zone")!="seat" and not h.has("band"):continue
        if h.get("band",h.rect.grow(3)).has_point(pointer) and h.get("card")!=drag:
            target=h
    if target.has("band") and target.socket.rune!=null:
        target=target.duplicate()
        target.card="glyph:"+str(int(target.socket.rune))
    var other=target.get("card","")
    if focus.size()==1 and model.cards[drag].kind=="glyph":
        var next={}
        var owner=info(drag).owner
        grip.intent=flow.rune_intent(target.get("socket"),owner,model.cards[drag].uid,pointer)
        if grip.intent not in ["cancel","remove"]:
            next[int(target.socket.pos)]=drag
            if owner!=null and other!="":next[int(owner[1])]=other
        set_preview(next)
        grip.aim(self,target,other)
    if grip.intent=="remove" or not previews.is_empty():
        if flow.states.runeMotion=="held":flow.send("runeMotion","aim")
    elif flow.states.runeMotion=="preview":flow.send("runeMotion","leave")
    Carry.give_way(self)
    if focus.is_empty():hand_drop.preview(self)
    var tilt=0.0 if target.has("pos") or other!="" else clampf((pointer.x-origin.x)*.001,-.12,.12)
    actors[drag].target(drag_rect(),"drag",1,grip.angle if focus.size() else tilt,view,true)
