extends RefCounted
## 每张折页属于一个卡牌实体。换基准只改变目标行，保留纸张、惯性和抓点。
const Layout = preload("res://card/layout.gd")
const Paper = preload("res://paper.gd")
var y := 232.0
var angle := 0.0
var vy := 0.0
var spin := 0.0
var u := 0.5
var v := 0.5
var material := PackedFloat64Array([1,1,1,1])
var motion := {x=0.0,y=0.0,vx=0.0,vy=0.0,rest=0.0,sink=0.0,sinkV=0.0,drive=0.0,shock=0.0,wake=0.0,free=false}

func advance(card, a: PackedFloat64Array, i: int, ty: float, ta: float):
    y=a[i+5]
    var row := a[i+2]
    var slot := a[i+3]
    if a[5]>0:
        y=ty
        angle=ta
        return
    if slot>=0:
        card.body.inertia(0,-95,0.12,(slot+1)/4)
    var old := y
    var pos: PackedFloat64Array = Paper.tracks(PackedFloat64Array([a[3]*(0.95-row*0.14),material[0],material[1],y,vy,ty,angle,spin,ta]))
    y=pos[0]
    vy=pos[1]
    angle=pos[2]
    spin=pos[3]
    var dt := a[i+4]
    var mix := 1-exp(-dt*14)
    for k in 4:
        material[k]+=(a[6+k]-material[k])*mix
    var m := {mass=material[0],loss=material[1],rigidity=material[2],damping=material[3]}
    var result = card.body.step(a[4],dt,0.0,0.66 if int(a[i+1])%2 else 0.34,0.3,0.0,y-old,0.0,0.0,u,v,m,motion,[],0.0,0.0)
    u=result[0]
    v=result[1]
    card.anchor=u

func curve(body, j: int):
    return 9*tanh(body.y[j]/9.0)+5*tanh(body.x[j]/5.0)*(float(j)/Paper.N-u)*1.45

# 输入先给行数、阅读模式、展开量、时步、时刻、减弱动效、材质。
# 每叶按展示顺序传实体编号、原下标、行、冲量槽、纸张时步、上次位置。
static func project(a: PackedFloat64Array, actor: Callable):
    var rows := a.slice(0,3)
    rows.resize(3+int((a.size()-10)/6.0))
    for i in range(10,a.size(),6):
        rows[3+int(a[i+1])]=a[i+2]
    var goals: PackedFloat64Array = Layout.fold(rows)
    rows[2]=1
    var rest: PackedFloat64Array = Layout.fold(rows) if a[2]!=1 else goals
    var landed := true
    var out := goals.slice(0,5)
    var edge := out[4]
    for i in range(10,a.size(),6):
        var card = actor.call(int(a[i]))
        var leaf = card.leaf_state()
        var body = card.body
        var at := 5+2*int(a[i+1])
        var ty := goals[at]
        var ta := goals[at+1]
        leaf.advance(card,a,i,ty,ta)
        if absf(leaf.y-rest[at])>=41.0/4:
            landed=false
        var bent := false
        for j in Paper.N+1:
            if absf(body.x[j])+absf(body.y[j])>0.12:
                bent=true
                break
        var active: bool = absf(leaf.vy)>0.1 or absf(leaf.y-ty)>0.01 or absf(leaf.spin)>0.001 or absf(leaf.angle-ta)>0.0002 or bent or absf(body.angle)>0.001
        var py: float = leaf.y if active else ty
        var rotation: float = leaf.angle+0.16*tanh(body.angle/0.16) if active else 0.0
        var k := 35.0/304*Paper.N
        var bend: float = lerpf(leaf.curve(body,floori(k)),leaf.curve(body,ceili(k)),k-floorf(k)) if active else 0.0
        var room := py+out[0]*0.5-edge
        var reveal := clampf(minf((room-85)/42,(a[2]-0.56)/0.30),0,1)
        out.append_array(PackedFloat64Array([py,rotation,bend,float(active),edge,float(bent),roundf(16*reveal*reveal*(3-2*reveal)),py-out[1],py,py+out[1],leaf.y]))
        edge=maxf(out[4],py+out[0]*0.5-117*sin(rotation)+bend)
    out.append_array(preload("res://card/rim.gd").reveal(a[2],landed))
    return out
