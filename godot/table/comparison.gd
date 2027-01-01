extends "res://table/fold_clock.gd"
const Fold=preload("res://table/pair_fold.gd")
var folds={}
const Colors=preload("res://card/theme.gd").DATA.comparison
var revision=[]
var data={}
var rows=[[],[]]
var count=0

const ARRIVE=.270
var entering={}
var columns=[]

func step(b,dt):
    interval=dt
    if b.focus.size()!=2:
        progress=0
        phase=0
        speed=0
        rest_time=0
        revision=[]
        entering.clear()
        folds.clear()
        return
    for k in entering.keys():
        if k not in b.focus:entering.erase(k)
    for k in b.focus:
        if not entering.has(k):
            var start=b.actors[k].box if b.actors.has(k) else Rect2()
            # Match the resting edge when only subpixel spring travel remains.
            if b.actors.has(k) and b.actors[k].role=="tray" and start.position.distance_to(b.actors[k].goal.position)<1:
                var cell=b.actors[k].rail_cell
                start=cell if cell.has_area() else b.actors[k].goal
            entering[k]={"start":start,"time":0.0}
        entering[k].time=minf(ARRIVE,entering[k].time+dt)
    tick(b,dt)

func place(tile):
    var motion=entering[tile.key]
    var remaining=pow(1.0-motion.time/ARRIVE,3) if motion.start.has_area() else 0.0
    tile.box=Rect2(tile.goal.position.lerp(motion.start.position,remaining),
        tile.goal.size.lerp(motion.start.size,remaining))
    tile.velocity=Vector4.ZERO
    tile.angle=0.0
    tile.moving=remaining>0.0

func layout(b):
    var size=b.size
    var bottom=size.y-38-clampf(size.y*.16,96,142)
    var ratio=maxf(1.4,(count*150+94)/320.0)
    var metrics=b.Layout.pair([size.x,size.y,bottom,0,56,ratio])
    var w=metrics[3]
    var top=metrics[4]+metrics[2]+38
    var logical=roundf(b.Layout.fold([count,0,progress])[3])
    var h=w*logical/320
    columns=[Rect2(size.x*.5-w-4,top,w,h),Rect2(size.x*.5+4,top,w,h)]

func controls(b):
    var top=columns[0].position.y
    var t=b.txt.l
    summary(b,top,b.flow.can_swap())
    for i in 2:
        var x=columns[i].position.x
        var w=columns[i].size.x
        var menu_width=minf(36,w*.23)
        var label_width=w-menu_width
        b.button("base/"+str(i),"◆  "+t.baseCard if i==b.anchor else t.makeBase,Rect2(x,top-38,label_width,36),b.GOLD if i==b.anchor else b.DIM,14)
        b.button("more/"+str(i),t.actions.more,Rect2(x+label_width,top-38,menu_width,36),b.GOLD,12)
        if i==b.anchor:b.panel(Rect2(x+label_width*.5-w*.24,top-3,w*.48,2),b.GOLD)

func sync(b):
    var key=[b.generation,b.focus[0],b.focus[1],b.anchor]
    if revision==key:return
    revision=key
    var first=b.anchor
    var order=[b.focus[first],b.focus[1-first]]
    data=JSON.parse_string(b.host.compare(order[0],order[1]))
    var pages=[b.info(order[0]).get("pages",[]),b.info(order[1]).get("pages",[])]
    count=maxi(pages[0].size(),pages[1].size())
    var fixed=int(pages[1].size()>pages[0].size())
    var free=range(count)
    for link in data.pairs:free.erase(int(link[fixed]))
    rows=[[],[]]
    for side in 2:
        for j in pages[side].size():
            var matches=data.pairs.filter(func(a):return int(a[side])==j)
            var line=j
            if side!=fixed:line=int(matches[0][fixed]) if matches.size() else free.pop_front()
            var tag=""
            var sign_value=0
            var changed=[]
            if not matches.size():
                tag=b.txt.l.termAdded if side else b.txt.l.termLost
                sign_value=1 if side else -1
            else:
                var before=pages[0][int(matches[0][0])]
                var after=pages[1][int(matches[0][1])]
                for i in 3:
                    if before[i].text!=after[i].text:changed.append(i)
                var a=before[2].amount
                var c=after[2].amount
                if 2 in changed and a!=null and c!=null and a!=c:
                    var value=snappedf(c-a,.1) if side else a
                    tag=("+" if side and value>0 else "")+str(value)
                    if "×" in before[2].text:tag+="×"
                    if side:sign_value=signf(value)
            rows[b.focus.find(order[side])].append([line,tag,sign_value,changed])

# Original card uses a narrow gold glow over a broader amber falloff.
var halos=[]

func outline(node,rect):
    if halos.is_empty():
        for spec in [[12,"#ffc76266"],[4,"#ffde92dd"]]:
            var box=StyleBoxFlat.new()
            box.draw_center=false
            box.shadow_size=spec[0]
            box.shadow_color=Color(spec[1])
            box.set_corner_radius_all(3)
            halos.append(box)
    for box in halos:node.draw_style_box(box,rect.grow(-1))

func advance_pages(b):
    if b.focus.size()!=2:return false
    for k in folds.keys():
        if k not in b.focus:folds.erase(k)
    if progress==0:
        if phase==0:folds.clear()
        return false
    var changed=false
    for i in 2:
        var key=b.focus[i]
        if not folds.has(key):folds[key]=Fold.new()
        if folds[key].advance(rows[i],count,progress,interval,i==b.anchor):
            b.actors[key].queue_redraw()
            changed=true
    return changed

func terms(b,node,page,line,pose,j,runes,fold):
    var w=node.size.x
    var u=w/320
    var y=pose[0]*u
    var alpha=pose[6]/16.0
    var tone=Color(Colors.positive if line[2]>0 else Colors.negative) if line[2] else b.DIM
    var px=maxi(8,roundi(19*u))
    var pad=w*90/320 if line[1]!="" else 12
    if line[1]!="" and alpha>0:
        var settle=(1-fold.mark)**2
        node.word(line[1],7,y-px*.5+5*settle*u,px,Color(tone,alpha),pad-12,true)
        node.draw_line(Vector2(pad-6,y-40*u),Vector2(pad-6,y+40*u),Color(tone,alpha*(.5+.42*settle)))
    for i in 3:
        var q=page[i]
        var color=b.sky.glow(node.row,Color(b.RARE[int(node.row.rarity)])) if i==2 else Color("#f6ead7")
        var cy=y+(i-1)*37*u
        var text=Fold.part(b,q,i)
        var glyph=b.model.cards.get("glyph:"+str(int(q.rune))) if q.rune!=null else null
        var room=w-pad-10
        var gap=27*u if glyph else 0.0
        var length=minf(room,b.detail_type().get_string_size(text,0,-1,px).x+gap)
        var start=pad+(room-length)*.5
        if glyph:
            color=b.rune_color(glyph)
            var flight=Fold.Rune.flight([progress,j,i,fold.poses.size(),448,41,pose[2],pose[1],pose[0],start/u+11,(i-1)*37,24,1])
            runes.append([flight,glyph])
        if alpha<=0:continue
        if i in line[3] and not (i==2 and line[1]!=""):
            node.draw_rect(Rect2(pad-2,cy-9*u,3*u,18*u),Color(b.GOLD,alpha))
        node.word(text,start+gap,cy-px*.5,px,Color(color,alpha),room-gap)

func summary(b,top,can_swap):
    var width=minf(294,b.size.x-16)
    var x=(b.size.x-width)*.5
    var y=top-92
    var pitch=(width-(61 if can_swap else 0))*.5
    b.panel(Rect2(0,top-38,b.size.x,38),"#0d0c19eb")
    b.panel(Rect2(x,y,width,50),"#131124f0")
    var labels=[b.txt.l.power,b.txt.l.diffHp,b.txt.l.diffAtk,b.txt.l.diffTime]
    var values=[data.power[1]-data.power[0],data.deltas.get("hp",0),data.deltas.get("atk",0),snappedf(data.deltas.get("delay",0),.01)]
    for i in 4:
        if i>0 and not data.deltas.has(["","hp","atk","delay"][i]):continue
        var n=values[i]
        if i>0 and n==0:continue
        var tint=b.DIM if n==0 else Color(Colors.positive if (n>0)!=(i==3) else Colors.negative)
        b.button("",labels[i]+" "+("+" if n>0 else "")+str(int(n) if n==int(n) else n)+(b.txt.l.sec if i==3 else ""),Rect2(x+i%2*pitch,y+floori(i/2)*23+1,pitch,23),tint,13)
    if can_swap:
        var button=Rect2(x+width-60,y+4,52,42)
        b.panel(button,b.GOLD)
        b.button("swap",b.txt.l.swapIn,button,b.NIGHT)

func stats(b,node,alpha=1.0):
    var side=int(node.key!=b.focus[b.anchor])
    b.trim.stats(node,b.live.units.get(node.key),data.cards[side].stats,alpha)
