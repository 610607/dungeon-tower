extends RefCounted
# 坐标使用 CSS 像素，输入时间戳是毫秒。每张纸独立保留抓点、受击和弯曲速度。
const N = 18
var x := PackedFloat64Array()
var y := PackedFloat64Array()
var vx := PackedFloat64Array()
var vy := PackedFloat64Array()
var angle := 0.0
var spin := 0.0
var lift := 0.0
var speed := 0.0
var curl := 0.0
var curl_speed := 0.0
var grip := 0.0
var grip_speed := 0.0
var bent := false
var grab_x := INF
var stiffness := PackedFloat64Array()
var last_x := 0.0
var last_y := 0.0

func _init():
    for a in [x,y,vx,vy,stiffness]:
        a.resize(N+1)

# 位置、速度、目标、时间倍率按轴排列。只有牌宽可以使用独立倍率。
static func resize(a: PackedFloat64Array):
    var out := PackedFloat64Array()
    var dt := a[0]
    var mass := a[1]
    var loss := a[2]
    for i in range(3,a.size(),4):
        var p := a[i]
        var v := a[i+1]
        var goal := a[i+2]
        var duration := dt*a[i+3]
        var steps := ceili(duration*180)
        if steps > 0:
            var h := duration/steps
            for j in steps:
                v += ((goal-p)*720-v*43*loss)*h/mass
                p += v*h
        out.append(p)
        out.append(v)
    return out

# 普通牌与城务战报共用同一翻面轨迹，侧边交接由状态机触发。
static func turn(pos: float, velocity: float, goal: float, dt: float):
    for i in 6:
        velocity += ((goal-pos)*180-21*velocity)*dt/6
        pos += velocity*dt/6
    return PackedFloat64Array([pos,velocity])

func advance(a: PackedFloat64Array, kinds: Array):
    var events := []
    for i in kinds.size():
        var k = 28+i*4
        events.append({at=a[k],x=a[k+1],y=a[k+2],spin=a[k+3],kind=kinds[i]})
    var m = {mass=a[11],loss=a[12],rigidity=a[13],damping=a[14]}
    var q = {x=a[17],y=a[18],vx=a[19],vy=a[20],rest=a[21],sink=a[22],
        sinkV=a[23],drive=a[24],shock=a[25],wake=a[26],free=a[27]>0}
    return step(a[0],a[1],a[2],a[3],a[4],a[5],a[6],a[7],a[8],a[9],a[10],
        m,q,events,a[15],a[16])

func inertia(ax: float, ay: float, u: float, v: float):
    if ax==0 and ay==0:
        return
    bent = true
    spin += ((0.5-v)*ax-(0.5-u)*ay)*0.013
    for j in N+1:
        var arm := float(j)/N-u
        var free_arm := minf(1,arm*arm*3.5)
        vx[j] -= free_arm*ax*0.19
        vy[j] -= free_arm*ay*0.34

func integrate(q, m, fx, fy, events, at, h):
    var old_x = q.vx
    var old_y = q.vy
    while not events.is_empty() and events[0].at <= at:
        var e = events.pop_front()
        match e.kind:
            "down": q.rest = 1.
            "fall":
                q.rest = 1.
                q.free = true
            "rise": q.rest = 0.
        if at-e.at > 600:
            continue
        q.vx += e.x/m.mass
        q.vy += e.y/m.mass
        spin += e.spin/m.mass
        match e.kind:
            "attack": q.drive = 1.
            "hit": q.shock = 1.
            "rise": q.wake = 1.
    var c = 25*m.loss
    q.vx = clampf(q.vx,-1350,1350)
    q.vy = clampf(q.vy,-1350,1350)
    q.vx += (fx-340*q.x-c*q.vx)*h/m.mass
    q.vy += (290-7*q.vy/m.mass if q.free else (fy+340*(q.rest*3-q.y)-c*q.vy)/m.mass)*h
    q.x += q.vx*h
    q.y += q.vy*h
    q.sinkV += (360*(q.rest-q.sink)-28*m.loss*q.sinkV)*h/m.mass
    q.sink += q.sinkV*h
    q.shock *= exp(-14*h/m.loss)
    q.drive *= exp(-10*h/m.loss)
    q.wake *= exp(-6*h/m.loss)
    inertia(q.vx-old_x,q.vy-old_y,0.5,0.5)

func bend(u: float, h: float, spring: float, damping: float):
    if not bent:
        return
    # 一次抓取通常持续数十拍，子步之间同一抓点的刚度不变。
    if grab_x!=u:
        grab_x=u
        for j in N+1:
            stiffness[j] = 440+950*exp(-90*(float(j)/N-u)**2)
    for j in N+1:
        var a := maxi(0,j-1)
        var b := mini(N,j+1)
        vx[j] += (spring*(1100*(x[a]+x[b]-2*x[j])-stiffness[j]*x[j])-damping*vx[j])*h
        vy[j] += (spring*(1100*(y[a]+y[b]-2*y[j])-stiffness[j]*y[j])-damping*vy[j])*h
    for j in N+1:
        x[j] += vx[j]*h
        y[j] += vy[j]*h

func step(now, dt, up, u, v, dx, dy, fold, held, pu, pv, m, q, events, fx, fy):
    var sx := clampf(dx/dt,-1500,1500)
    var sy := clampf(dy/dt,-1500,1500)
    inertia(sx-last_x,sy-last_y,u,v)
    last_x = sx
    last_y = sy
    var steps := ceili(dt*240)
    var h: float = dt/steps
    # 没有受击、落地、倒下或残余速度的纸张不需要每个子步重复积分零向量。
    var live: bool = not events.is_empty() or fx!=0 or fy!=0 or q.free or q.x!=0 or q.y!=0 or q.vx!=0 or q.vy!=0 or q.rest!=0 or q.sink!=0 or q.sinkV!=0 or q.shock!=0 or q.drive!=0 or q.wake!=0
    var spring: float = m.rigidity/m.mass
    var damping: float = 24*m.damping/m.mass
    for i in steps:
        if live:
            integrate(q,m,fx,fy,events,now-(steps-1-i)*h*1000,h)
        spin -= (350*angle+26*m.loss*spin)*h/m.mass
        angle += spin*h
        speed += ((up-lift)*630-39*m.loss*speed)*h/m.mass
        lift += speed*h
        curl_speed += (520*(fold-m.rigidity*curl)-38*m.damping*curl_speed)*h/m.mass
        curl += curl_speed*h
        grip_speed += ((held-grip)*1500-65*grip_speed)*h
        grip += grip_speed*h
        pu += (u-pu)*h*21
        pv += (v-pv)*h*21
        bend(u,h,spring,damping)
    var out := PackedFloat64Array([pu,pv,angle,lift,curl,grip,events.size(),
        q.x,q.y,q.vx,q.vy,q.rest,q.sink,q.sinkV,q.drive,q.shock,q.wake,int(q.free)])
    out.append_array(x)
    out.append_array(y)
    return out

# 仓库整体平移。保持每个实体的质量和阻尼，不改变求解步长。
static func arrange(a: PackedFloat64Array):
    var result := PackedFloat64Array()
    for i in range(0,a.size(),19):
        result.append_array(resize(a.slice(i,i+19)))
    return result

# 每条轨迹依次提供当前值、速度和目标，同一批次共享质量、步长与阻尼。
static func tracks(a: PackedFloat64Array):
    var values := a.slice(0,3)
    for i in range(3,a.size(),3):
        values.append(a[i])
        values.append(a[i+1])
        values.append(a[i+2])
        values.append(1)
    return resize(values)

# WebGL 顶点和大图回退共用同一轮廓，始终读取实体本拍的弹性位移。
func profile(width: float,anchor: float) -> PackedFloat64Array:
    var vertices := PackedFloat64Array()
    vertices.resize(2*(N+1))
    var last := -INF
    for i in N+1:
        var u := float(i)/N
        var lag := 5*tanh(x[i]/5.0)
        var bend := 9*tanh(y[i]/9.0)
        last=maxf(last+width/N*0.35,u*width+lag)
        vertices[2*i]=last
        vertices[2*i+1]=bend+lag*(u-anchor)*1.45
    return vertices
