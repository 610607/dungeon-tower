extends Node
const Art = preload("res://card/art.gd")
const Typography = preload("res://card/typography.gd")
const Court = preload("res://card/court.gd")
const Layout = preload("res://card/layout.gd")
const Paper = preload("res://paper.gd")
const Transport = preload("res://card/transport.gd")
const Card = preload("res://card/card.tscn")
var cards := {}
var input_policy = preload("res://card/input.gd").new()

func actor(key):
    if not cards.has(key):
        var node = Card.instantiate()
        node.name = "Card_%d" % key
        node.hide()
        surface.add_child(node)
        cards[key] = node
    return cards[key]

func release(key):
    if cards.has(key):
        cards[key].queue_free()
        cards.erase(key)

var surface = preload("res://surface.gd").new()
var host
var callback

func _ready():
    if OS.has_feature("web") and JavaScriptBridge.get_interface("window").TowerNative != null:
        var table="res://machine/machine.gd" if JavaScriptBridge.get_interface("window").TowerMachineArt != null else "res://table/table.gd"
        add_child(load(table).new())
        set_process(false)
        return
    add_child(surface)
    if not OS.has_feature("web"):
        return
    # 宿主只在需要可见内容时调用 force_draw，避免额外绘制空白视口。
    RenderingServer.render_loop_enabled = false
    host = JavaScriptBridge.get_interface("TowerStage")
    callback = JavaScriptBridge.create_callback(receive)
    host.connectStage(callback,JSON.stringify(preload("res://card/theme.gd").DATA))

# 数值用 Float64 传递。事件只在发生时传递，未到期的事件仍由原队列保管。
func receive(args):
    var key = int(args[0])
    var method = args[1]
    if method == "decide":
        host.result = input_policy.choose(key,int(args[2]),int(args[3]))
        return
    if method == "evict":
        surface.textures.erase(key)
        return
    if method == "drop":
        release(key)
        return
    var a = JavaScriptBridge.js_buffer_to_packed_byte_array(args[2]).to_float64_array()
    var result: PackedFloat64Array
    match method:
        "profile":
            var card = actor(key)
            result = card.body.profile(a[0],card.anchor)
        "policy":
            input_policy.register(key,a)
            host.result = true
            return
        "tracks":
            result = Paper.tracks(a)
        "plate":
            result = preload("res://card/plate.gd").compose(a)
        "field":
            result = Art.field(a)
        "sprite":
            result = Art.sprite(a)
        "region":
            result = Art.region(a)
        "shoulder":
            result = Art.shoulder(a)
        "preset":
            result = Art.preset(a)
        "phrase":
            result = Typography.phrase(a)
        "cover":
            result = Typography.cover(a)
        "travel":
            result = Typography.travel(a)
        "summary":
            result = Typography.summary(a)
        "station":
            result = Layout.station(a)
        "portrait":
            result = Typography.portrait(a)
        "courtFace":
            result = Court.folio(a)
        "tree":
            result = Court.tree(a)
        "bounty":
            result = Court.bounty(a)
        "yield":
            result = Layout.yield_pose(a)
        "statusCell":
            result = Layout.status_cell(a)
        "menu":
            result = Layout.menu(a)
        "status":
            result = Layout.status(a)
        "lift":
            result = Layout.lift(a)
        "carry":
            result = Layout.carry(a)
        "leaves":
            result = preload("res://card/leaves.gd").project(a,actor)
        "fold":
            result = Layout.fold(a)
        "retain_order":
            result = Layout.retain_order(a)
        "shelf":
            result = Layout.shelf(a)
        "aside":
            result = Layout.aside(a)
        "preview":
            result = Layout.preview(a)
        "spread":
            result = Layout.spread(a)
        "loot":
            result = Layout.loot(a)
        "skin":
            surface.skin(a)
            host.result = true
            return
        "hit":
            result = Layout.hit(a)
        "arrange":
            result = Paper.arrange(a)
        "rim":
            result = preload("res://card/rim.gd").marks(a)
        "gem":
            result = preload("res://card/rune.gd").flights(a)
        "rune":
            host.marks = surface.rune(a)
            host.result = true
            return
        "tween":
            result = preload("res://card/timeline.gd").project(a)
        "timeline":
            result = preload("res://card/timeline.gd").sample(a)
        "particles":
            surface.particles(a)
            host.result = true
            return
        "flush":
            surface.flush()
            host.result = true
            return
        "mesh", "queue":
            surface.enqueue(actor(int(a[9])),key,a,args[3] if args.size()>3 else null)
            if method == "mesh":
                surface.flush()
            host.result = true
            return
        "hand":
            result = Layout.hand(a)
        "focus":
            result = Layout.focus(a[0],a[1])
        "socket":
            result = Layout.socket(a[0],a[1],a[2],a[3]>0,a[4]>0)
        "pair":
            result = Layout.pair(a)
        "transport":
            var kinds = JSON.parse_string(args[3]) if args.size()>3 else []
            result = Transport.advance(actor(key),a,kinds)
        "shape":
            result = Transport.project(a,a[24],a[25],a[26],a[27],a[28])
        "resize":
            result = Paper.resize(a)
        "turn":
            var view = actor(key)
            view.turn_position = a[0]
            view.turn_velocity = a[1]
            view.turn_to(a[2]>0,a[3])
            result = PackedFloat64Array([view.turn_position,view.turn_velocity])
        "step", "stride", "inertia":
            var card = actor(key)
            if method == "inertia":
                card.body.inertia(a[0],a[1],a[2],a[3])
                return
            var kinds = JSON.parse_string(args[3]) if args.size()>3 else []
            if method == "stride":
                result = card.stride(a,kinds)
            else:
                result = card.advance(a,kinds)
        _:
            return
    host.result = Marshalls.raw_to_base64(result.to_byte_array())

func _process(_dt):
    if host != null and host.waiting:
        host.frame()
