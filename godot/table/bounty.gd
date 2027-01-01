extends RefCounted
## CardKit's bounty board. Only the homes move here. A reader or returning
## card continues to be owned by the ordinary table animation.
const Court=preload("res://card/court.gd")
const Paper=preload("res://paper.gd")
const LEADERS=["knight","priest","mage"]
const ASPECT=195.0/144
var leader=-1
var planned=0
var current=0
var stopping=false
var positions={}
var previous={}
var first={}
var speed={}
var elapsed=1.0
var delta=0.0
var busy=false
var backdrop
var stamp=""
var description=""
var weights={}
var won={}
var report=""
var winner=-1
var jail_full=false
var award_time=0.0
const Timeline=preload("res://card/timeline.gd")

func award(b,id):
    var index=LEADERS.find(id)
    if index<0:return
    won[index]=won.get(index,0)+1
    report=id
    jail_full=not b.live.crew.size() and current<planned and b.live.full
    if b.tab=="hunt":
        winner=index
        award_time=.49
        b.dirty=true

func shine(index):
    if winner!=index or award_time<=.01:return 0.0
    var t=(.49-award_time)/.48
    var rising=t<.35
    var amount=Timeline.curve_at([0,0,.58,1],0,t/.35 if rising else (t-.35)/.65)
    return amount if rising else 1-amount

func reset():
    won.clear()
    jail_full=false
    report=""
    leader=-1
    planned=0
    current=0
    stopping=false
    clear_motion()

func clear_motion():
    award_time=0.0
    winner=-1
    previous.clear()
    first.clear()
    positions.clear()
    speed.clear()
    weights.clear()
    busy=false
    elapsed=1.0

func step(b,dt):
    if b.tab!="hunt":return
    delta=minf(dt,.04)
    if award_time>0 and dt>0:
        award_time=maxf(0,award_time-delta)
        b.dirty=true
    if busy and dt>0:
        elapsed+=delta
        b.dirty=true

func set_team(next,remaining):
    if next!=leader:
        planned=remaining
        current=1 if next>=0 else 0
        stopping=false
        leader=next
    elif leader>=0:
        planned=maxi(planned,remaining)
        current=maxi(1,planned-remaining+1)

func action(op):
    if op=="abandon":report=op
    elif op in LEADERS or op=="retry":report=""
    if op=="stop":
        planned=current
        stopping=true
    elif op=="retry":
        planned=1
        current=1
        stopping=false

func advance(key,to,dt):
    var p=positions[key]
    var v=speed[key]
    var a=Paper.resize([dt,1,1,p.x,v.x,to.x,1,p.y,v.y,to.y,1,p.z,v.z,to.z,1,p.w,v.w,to.w,1])
    positions[key]=Vector4(a[0],a[2],a[4],a[6])
    speed[key]=Vector4(a[1],a[3],a[5],a[7])

func sample(key,to,delay,rate,start):
    if not positions.has(key):
        positions[key]=to
        speed[key]=Vector4.ZERO
    elif elapsed>=delay:
        # The original wakes a settled spring with one capped interval, then
        # advances the first animation frame. Delayed companions skip the wake.
        if start and delay==0:advance(key,to,.04*rate)
        previous[key]=positions[key]
        advance(key,to,delta*rate)
    for axis in 4:
        if absf(positions[key][axis]-to[axis])>.06 or absf(speed[key][axis])>1:
            busy=true
            return positions[key]
    positions[key]=to
    speed[key]=Vector4.ZERO
    return to

func background():
    if not backdrop:
        backdrop=GradientTexture2D.new()
        backdrop.width=256
        backdrop.height=256
        backdrop.fill=GradientTexture2D.FILL_RADIAL
        backdrop.fill_from=Vector2(.48,.24)
        backdrop.fill_to=Vector2(1,1)
        backdrop.gradient=Gradient.new()
        backdrop.gradient.offsets=PackedFloat32Array([0,.58,1])
        backdrop.gradient.colors=PackedColorArray([Color("#442435"),Color("#191425"),Color("#11101d")])
    return backdrop

func message(b,page,width,left,y):
    var t=b.txt.l.courtText
    var state=b.live.contract
    var opacity=clampf((elapsed-.155)/.145,0,1)
    if elapsed<.305:busy=true
    stamp=t.victoryPrize
    if report=="abandon":stamp=t.abandoned
    elif report in LEADERS:
        var at=LEADERS.find(report)*2
        stamp=page.cards[at].name+t.gain+page.cards[at+1].name+t.chest
        if jail_full:stamp+=t.jailFull
    description=t.cost
    if leader>=0 and b.live.crew.size():
        var chief=page.cards[leader*2]
        stamp=chief.name+" · "+chief.badge
        if state[0]:
            stamp+="　"+str(current)+" / "+str(planned)+t.rounds
            description=t.waitVisitors
            if state[1]:
                description=t.final if stopping else t.jail+str(int(state[4]))+" / "+str(int(page.capacity))+t.left+str(int(state[2]))+t.including
        else:
            description=t.retryFree if state[3] else t.keep
    b.button("",stamp,Rect2(left,y,width,20),Color(Color("#ffdb9b"),opacity),16)
    b.button("",description,Rect2(left,y+24,width,21),Color(Color("#c3b4c9"),opacity),13)
    if not b.live.crew.size():return
    for i in planned:
        var tint="#b68952" if i+1<current else "#584760"
        if i+1==current:tint="#ff8b72" if not state[0] and state[3] else "#ffcb79"
        b.panel(Rect2(left+(width-26*planned)/2+3+i*26,y+54,20,3),Color(Color(tint),opacity))

func draw(b,page):
    var width=minf(432,b.size.x-10)
    var left=maxf(0,(b.size.x-10-width)*.5)
    var next=LEADERS.find(b.live.crew.front()) if b.live.crew.size() else -1
    if next<0 and leader>=0 and (award_time>0 or b.focus.size() or b.court.returning!=""):
        next=leader
    var start=next!=leader and not positions.is_empty()
    if start:elapsed=delta
    if next<0 or b.live.crew.size():set_team(next,int(b.live.contract[2]) if next>=0 else 0)
    var spec=Court.bounty([width,leader,float(leader<0),2])
    b.limit=maxf(0,spec[1]-b.body.size.y)
    b.scroll=clampf(b.scroll,0,b.limit)
    b.layer.commands.append(["draw_texture_rect",background(),Rect2(Vector2.ZERO,b.body.size),false])
    var title=b.txt.l.courtText.chiefName+b.live.region
    var span=minf(width*.78,b.art_font.get_string_size(title,0,-1,14).x+6)
    b.button("",title,Rect2(left+width*.04,10-b.scroll,span,19),Color("#ebc083"),14)
    b.panel(Rect2(left+width*.04+span+8,19-b.scroll,width*.92-span-8,1),"#78452e")
    busy=award_time>0
    var msg=sample(-1,Vector4(0,spec[0],0,0),0,.76,start)
    message(b,page,width,left,msg.y-b.scroll)
    var homes={}
    var old=positions.duplicate() if start else {}
    for index in 8:
        var at=2+index*6
        var size=spec[at+2]
        var dest=Vector4(spec[at]*width,spec[at+1]+size*ASPECT*.5,size,spec[at+4])
        var pose=sample(index,dest,spec[at+5]*.001,.84,start)
        homes[index]=home(pose,left,-b.scroll)
    for i in 3:
        var a=homes[i*2]
        var z=homes[i*2+1]
        var gap=z.position.y-a.end.y
        if i==leader or gap<6 or absf(a.get_center().x-z.get_center().x)>2:continue
        var x=a.get_center().x
        b.panel(Rect2(x,a.end.y,1,gap),"#99613f")
        var center=Vector2(x,a.end.y+gap*.5)
        b.layer.commands.append(["draw_colored_polygon",PackedVector2Array([center+Vector2.UP*3,center+Vector2.RIGHT*3,center+Vector2.DOWN*3,center+Vector2.LEFT*3]),Color("#e8b477")])
    weights.clear()
    for e in page.cards:
        var index=int(e.at)/6
        var k="city:"+e.id
        var prize=index/2 if index<6 and index%2 else -1
        if won.has(prize):
            e=e.duplicate()
            e.badge=b.txt.l.courtText.earned+str(won[prize])
        if leader>=0 and b.live.crew.is_empty() and index in [0,2,4]:
            e=e.duplicate()
            e.buttons=[{"label":b.txt.l.courtText.collapse,"close":true}]
            e.lines=[stamp,b.txt.l.courtText.afterReturn]
        b.model.cards[k]=e
        var alpha=clampf(positions[index].w,0,1)
        if alpha<.001 and k!=b.court.returning:continue
        if leader>=0 and prize>=0 and prize!=leader:alpha*=.75
        weights[k]=alpha
        var r=homes[index]
        r.position+=b.body.position
        if prize>=0:r.position.y-=5*shine(prize)
        if k==b.court.returning and previous.has(index):
            # reader() ticks before board() on the next frame. Follow the
            # previous home, including the synchronous wake on commitment.
            r=home(previous[index],left,b.body.position.y-b.scroll)
            if start and old.has(index):first[k]=home(old[index],left,b.body.position.y-b.scroll)
        var n=b.hits.size()
        b.tile(k,r,"town")
        if n==b.hits.size():continue
        var node=b.actors[k]
        if k!=b.court.returning:
            node.box=r
            node.velocity=Vector4.ZERO
            node.moving=false
        if alpha<.65:b.hits.pop_back()
        node.z_index=int(spec[2+index*6+3])
    delta=0


func home(p,left,top):
    return Rect2(left+p.x-p.z*.5,top+p.y-p.z*ASPECT*.5,p.z,p.z*ASPECT)

func content(node):
    var b=node.ink
    var row=node.row
    var t=b.txt.l.courtText
    var lines=row.lines.duplicate()
    var actions=row.buttons
    var ask=b.court.pending==1 and node.role=="focus"
    var index=int(row.at)/12
    if int(row.at)%12==6:
        lines.append(t.stocked+str(won.get(index,0))+t.lockedItem)
    elif ask:
        var attempted=b.live.contract[3]
        lines=[t.abandonAsk,t.abandonWarn if attempted else t.repay]
        actions=[{"label":t.cancel},{"label":t.abandonYes if attempted else t.abandonCost}]
    elif index==leader and b.live.contract[0]:
        lines.append(t.round+str(current)+" / "+str(planned)+t.remaining+str(int(b.live.maps)))
        if stopping:actions=[{"label":t.stop,"disabled":true}]
    return {"lines":lines,"actions":actions,"badge":row.badge}
