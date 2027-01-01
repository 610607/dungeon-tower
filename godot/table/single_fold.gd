extends "res://table/fold_clock.gd"
const Fold=preload("res://table/pair_fold.gd")
var key=""
var fold=Fold.new()
var editing=false
var flow=1.0
var mix=1.0
var blending=false
var slots={}
var phrases=[]
var content=[]

func step(b,dt):
    blending=false
    var owner=b.focus[0] if b.focus.size()==1 else ""
    if owner!=key:
        key=owner
        flow=1
        mix=1
        fold=Fold.new()
        phase=0
        speed=0
        progress=0
        rest_time=0
        editing=false
        slots.clear()
        content=[]
    if key=="":return
    interval=dt
    tick(b,dt)
    if not b.expanded:editing=false
    var reading=not editing and b.chosen<0 and b.drag=="" and b.echo.key=="" and b.flow.states.runeMotion=="idle"
    flow=move_toward(flow,float(reading),dt*5)
    var next=roundf(flow*40)/40
    if progress==0:
        if fold.last>0:fold=Fold.new()
        return
    var pages=b.info(key).pages
    var refresh=content!=pages
    if refresh:
        content=pages.duplicate(true)
        phrases=pages.map(func(page):return phrase(b,page))
    if not refresh and next==mix and not fold.changing and fold.last==progress:return
    var lines=range(pages.size()).map(func(j):return [j])
    if fold.advance(lines,pages.size(),progress,interval,false) or mix!=next or refresh:
        blending=next!=mix
        mix=next
        slots.clear()
        for j in pages.size():
            var pose=fold.poses[j]
            for i in 3:
                var q=pages[j][i]
                var seal=phrases[j].layout
                var p=Fold.Rune.flight([progress,j,i,pages.size(),448,41,pose[2],pose[1],pose[0],seal[i*8+2],seal[i*8+3],seal[i*8+4],mix if q.rune!=null else 0])
                # The original socket drop lands 14% across the face. Keep
                # the printed marker at 43 while the moving tile docks at 44.8.
                var dock=smoothstep(.56,.94,progress)*(1-smoothstep(0,1,mix) if q.rune!=null else 1.0)
                p[0]+=(320*.14-43)*dock
                slots[int(q.pos)]=p
        b.dirty=true
        if b.actors.has(key):b.actors[key].queue_redraw()

func phrase(b,page):
    var words=[]
    for i in 3:words.append(Fold.part(b,page[i],i))
    var n=22
    var measures=[]
    while true:
        measures=[0,0,0,0,0,n,0,0,0]
        for i in 3:
            var gap=n+8 if page[i].rune!=null else 0
            measures[6+i]=gap
            measures[2+i]=ceilf(b.detail_type().get_string_size(words[i],0,-1,n).x)+gap
        if n<=19 or measures[2]+measures[3]<=276:break
        n-=1
    return {"words":words,"px":n,"layout":Fold.Type.phrase(measures)}

func draw(b,node,row):
    var u=node.size.x/320
    var edge=Color(b.RARE[clampi(int(row.rarity),0,5)])
    for j in range(content.size()-1,-1,-1):
        var pose=fold.poses[j]
        if pose[0]+82<fold.cover:continue
        var rect=Rect2(8*u,(pose[0]-70)*u,304*u,140*u)
        Fold.Leaves.panel(node,rect,edge.lerp(Color("#655167"),.38),Color("#141323"),u,1,pose[1])
        if pose[6]>0:Fold.Leaves.terms(b,node,content[j],j,pose,phrases[j],mix,edge,u)
    fold.draw_cover(b,node,row,edge,u,false)
    if fold.icon<1 and row.has("rim"):b.trim.paint(node,row.rim,edge,true,1-fold.icon,448*u)
