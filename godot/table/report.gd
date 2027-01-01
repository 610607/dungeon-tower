extends RefCounted
## Floor reports use one scroll coordinate. Only visible cards own a tile.
const CREAM=Color("#fff2d8")
const MUTED=Color("#c9bed1")
const COLORS={"burn":"#ff9563","fear":"#ca99ff","ice":"#81dfff","poison":"#88df90","laden":"#ffd285","hurt":"#ff9599"}
var backdrop
var origin={}

func draw(b,page):
    if not backdrop:
        backdrop=GradientTexture2D.new()
        backdrop.width=256
        backdrop.height=256
        backdrop.fill=GradientTexture2D.FILL_RADIAL
        backdrop.fill_from=Vector2(.5,.18)
        backdrop.fill_to=Vector2(.5,.84)
        backdrop.gradient=Gradient.new()
        backdrop.gradient.colors=PackedColorArray([Color("#382739"),Color("#161423")])
    b.layer.commands.append(["draw_texture_rect",backdrop,Rect2(Vector2.ZERO,b.body.size),false])
    var width=minf(b.size.x-10,432)
    var left=(b.size.x-10-width)*.5+width*.04
    var line=width*.92
    var w=floorf((line-21)*16)/64
    var h=floorf(w*195/144*64)/64
    var pitch=h+49.59375
    var y=16.0
    b.limit=maxf(0,pitch*page.groups.size()+55-b.body.size.y)
    b.scroll=clampf(b.scroll,0,b.limit)
    y-=b.scroll
    var index=0
    for group in page.groups:
        var first=b.art_font.get_string_size(group.title,0,-1,14).x+4
        var last=b.art_font.get_string_size(group.tip,0,-1,12).x+4
        b.button("",group.title,Rect2(left,y,first,20),Color("#edbb78"),14)
        b.button("",group.tip,Rect2(left+line-last,y,last,20),Color("#beadbb"),12)
        b.panel(Rect2(left+first+8,y+10,maxf(0,line-first-last-16),1),"#79503c")
        for j in int(group.count):
            var row=page.cards[index]
            index+=1
            var k="city:"+row.id
            b.model.cards[k]=row
            var r=Rect2(left+j*(w+7),y+29.59375,w,h)
            if r.end.y<0 or r.position.y>b.body.size.y:continue
            r.position+=b.body.position
            b.tile(k,r,"town")
        if group.count==1:
            b.button("",b.txt.l.courtText.awaitEntry,Rect2(left+w+7,y+29.6,line-w-7,h),MUTED,14)
        y+=pitch
    b.button("",b.txt.l.courtText.reportNote,Rect2(left,y,line,20),MUTED,13)

static func label(node,text,x,y,px,color,room=266,right=false):
    var u=node.size.x/320
    var font_size=roundi(px*u)
    var width=room*u
    if right:width=minf(width,node.ink.art_font.get_string_size(str(text),0,-1,font_size).x)
    node.word(text,x*u-(width if right else 0),y*u-font_size*.5,font_size,color,width)

static func bar(node,x,y,w,t,edge):
    var u=node.size.x/320
    node.draw_rect(Rect2(x*u,y*u,w*u,4*u),Color(edge,.188))
    node.draw_rect(Rect2(x*u,y*u,roundf(w*t)*u,4*u),edge)

static func coins(value):
    var s=str(roundi(value))
    var at=s.length()-3
    while at>0:
        s=s.insert(at,",")
        at-=3
    return s

static func tags(values):
    var keys=values.keys().filter(func(k):return values[k]>=.1)
    keys.sort_custom(func(a,b):return values[a]>values[b])
    return keys.slice(0,5)

static func union(a,b):
    var result=a.duplicate()
    for k in b:
        if k not in result:result.append(k)
    return result

static func status(node,t,names,now,prev,v):
    var visible=[]
    for side in [now,prev]:
        for k in ["out","in"]:visible=union(visible,tags(side.get(k,{})))
    if visible.size()>5:visible=union(tags(v.out),tags(v["in"]))
    if visible.size()<=5:
        label(node,t.average,28,239,15,MUTED)
        label(node,t.incoming,180,239,16,MUTED,72,true)
        label(node,t.out,292,239,16,MUTED,72,true)
        if visible.is_empty():label(node,t.noStatus,28,275,18,MUTED)
        for i in visible.size():
            var id=visible[i]
            var y=260+i*19
            label(node,names.get(id,id),28,y,16,Color(COLORS.get(id,CREAM)),95)
            for k in ["in","out"]:
                var n=v[k].get(id,0)
                label(node,"%.1f"%n if n>=.1 else "—",180 if k=="in" else 292,y,16,CREAM if n>=.1 else Color("#827992"),64,true)
        return
    for k in ["in","out"]:
        var x=28 if k=="in" else 172
        label(node,t.averageIn if k=="in" else t.averageOut,x,239,15,MUTED,120)
        var items=tags(v[k])
        if items.is_empty():label(node,t.settling if k=="out" and v.n==v.here else "—",x,260,16,MUTED)
        var i=0
        for id in union(tags(now.get(k,{})),tags(prev.get(k,{}))):
            if id not in items:continue
            label(node,names.get(id,id),x,260+i*19,16,Color(COLORS.get(id,CREAM)),76)
            label(node,"%.1f"%v[k][id],x+120,260+i*19,16,CREAM,42,true)
            i+=1

static func body(node,side,edge):
    var t=node.ink.txt.l.courtText
    var page=node.ink.court.projection
    var v=side.data
    var now=node.row.front.get("data",{})
    var prev=node.row.back.get("data",{})
    label(node,side.head,28,216,18,edge)
    label(node,str(int(v.n))+t.visitors,292,216,16,MUTED,164,true)
    match int(node.row.column):
        1:
            label(node,t.bountySum,28,249,17,MUTED)
            label(node,coins(v.gain),292,249,23,Color("#ffd285"),186,true)
            label(node,t.stayed,28,280,17,MUTED)
            label(node,str(int(v.held))+t.people,292,280,19,CREAM,164,true)
            label(node,t.perPerson,28,313,17,CREAM)
            label(node,coins(v.gainAvg) if v.held else "—",292,313,22,edge,164,true)
            if now.get("held",0) and prev.get("held",0):
                bar(node,28,334,264,v.gainAvg/maxf(1,maxf(now.gainAvg,prev.gainAvg)),edge)
        2:
            var order=[]
            var peak=1.0
            for a in now.get("rx",[])+prev.get("rx",[]):
                if a.id not in order:order.append(a.id)
                peak=maxf(peak,a.n)
            var rows=v.rx.duplicate()
            rows.sort_custom(func(a,b):return order.find(a.id)<order.find(b.id))
            if rows.is_empty():label(node,t.noReaction,28,277,19,MUTED)
            for i in rows.size():
                var a=rows[i]
                var y=248+30*i
                label(node,page.reactions.get(a.id,a.id),28,y,18,CREAM,78)
                bar(node,109,y-2,100,a.n/peak,edge)
                label(node,str(int(a.n))+t.times,292,y,18,edge,76,true)
            label(node,t.free+str(int(v.free))+t.times,292,337,15,MUTED,164,true)
        3:status(node,t,page.status,now,prev,v)

# A linked goal opens only after the source card is back in its own row.
var destination=""
var queued={}
var reopen=true
var direction=0

func reset():
    origin={}
    queued={}
    destination=""
    reopen=true
    direction=0

func link(b,key,floor):
    origin={"key":key,"back":b.reverse}
    destination="goal/"+str(floor)
    reopen=true
    b.flow.close_focus()

func settled(b):
    direction=0
    if destination!="":
        var route=destination
        destination=""
        b.court.open(b,route)
        queued={"key":"city:goal0","back":false}
    elif b.tab.begins_with("goal/") and origin:
        b.court.leave(b)
        if reopen:queued=origin
        origin={}

func arrive(b):
    if queued.is_empty() or b.court.phase!="list":return false
    var key=queued.key
    var back=queued.back
    queued={}
    if not b.actors.has(key):return false
    b.flow.card_tap({"card":key,"zone":"town"})
    if back and b.model.cards[key].buttons.any(func(item):return item.get("flip",false)):
        b.flow.send("face","flip")
        b.reverse=true
        b.actors[key].turn=1.0
    b.dirty=true
    return true

func cycle(b,step):
    if b.tab!="report" or b.focus.size()!=1:return
    if b.court.phase=="flip":
        if not b.court.close_after_flip:direction=step
        return
    direction=0
    if b.court.phase!="detail":return
    var key=b.focus[0]
    var row=b.model.cards[key]
    var index=int(row.column)+step
    if index<0 or index>=4:return
    var id="city:"+["summary","gold","rx","tag"][index]+str(int(row.floor))
    if not b.actors.has(id):return
    b.court.returning=key
    b.court.phase="lift"
    b.actors[key].reverse=false
    b.focus=[id]
    b.actors[id].turn=float(b.reverse)
    b.dirty=true
