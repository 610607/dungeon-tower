extends RefCounted
## A sheet has no input, ownership or clock of its own. Its index survives row changes.
const Solver=preload("res://card/leaves.gd")
const Rune=preload("res://card/rune.gd")
const Type=preload("res://card/typography.gd")
const Leaves=preload("res://table/leaves.gd")

class Sheet:
    var body=preload("res://paper.gd").new()
    var leaf=preload("res://card/leaves.gd").new()
    var anchor=.5
    func leaf_state():return leaf

var sheets=[]
var order=[]
var targets=[]
var poses=[]
var cover=448.0
var ready=false
var icon=0.0
var time=0.0
var changing=true
var last=-1.0
var mark=1.0
var base=false

func sheet(index):return sheets[index]

func advance(lines,count,t,dt,pinned):
    var rows=lines.map(func(line):return line[0])
    if not changing and t==last and targets==rows and base==pinned:return false
    targets=rows
    var sorted=range(lines.size())
    sorted.sort_custom(func(a,b):return lines[a][0]<lines[b][0])
    if base!=pinned and last>0:mark=0
    base=pinned
    mark=minf(1,mark+dt/.165)
    last=t
    order=sorted
    time+=dt
    var input=PackedFloat64Array([count,0,t,dt,time*1000,0,1,1,1,1])
    while sheets.size()<lines.size():sheets.append(Sheet.new())
    poses.resize(lines.size())
    for j in order:
        input.append_array([j,j,lines[j][0],-1,minf(dt,.035),sheets[j].leaf.y])
    var result=Solver.project(input,sheet)
    cover=result[4]
    ready=result[-1]>0
    icon=result[-2]
    changing=mark<1
    var offset=5
    for j in order:
        poses[j]=result.slice(offset,offset+11)
        if result[offset+3]>0:changing=true
        offset+=11
    return true

func draw(b,node,row,lines):
    var edge=Color(b.RARE[clampi(int(row.rarity),0,5)])
    var pages=b.info(node.key).get("pages",[])
    var u=node.size.x/320
    var runes=[]
    # destination-over in the reference renderer, back to front here.
    for k in range(order.size()-1,-1,-1):
        var j=order[k]
        var pose=poses[j]
        var rect=Rect2(8*u,(pose[0]-70)*u,304*u,140*u)
        if pose[0]+82>=cover:
            if base:b.duo.outline(node,rect)
            Leaves.panel(node,rect,edge.lerp(Color("#655167"),.38),Color("#141323"),u,1,pose[1])
        b.duo.terms(b,node,pages[j],lines[j],pose,j,runes,self)
    draw_cover(b,node,row,edge,u)
    if icon<1 and row.has("rim"):b.trim.paint(node,row.rim,edge,true,1-icon,448*u)
    for entry in runes:
        var at=entry[0]
        var glyph=entry[1]
        var center=Vector2(at[0],at[1])*u
        var diameter=at[2]*u
        node.draw_set_transform(center,at[3])
        var rim=Color(b.RARE[clampi(int(glyph.rarity),0,5)])
        b.trim.miniature(node,rim,glyph.effect,diameter,icon)
        node.draw_set_transform(Vector2.ZERO)

func draw_cover(b,node,row,edge,u,pair=true):
    var single=poses.size()==1 and (not pair or b.duo.count==1)
    var head=Rect2(0,0,node.size.x,cover*u)
    if base:b.duo.outline(node,head)
    var pose=Type.cover([last,float(not single),1,cover,1])
    Leaves.panel(node,head,edge,b.sky.night_color(row,edge),u,2)
    var art=b.sky.paint(node,row,edge,true,6*u,pose,cover*u)
    node.sprite("treasury" if row.kind=="item" else "portraits_fade",row.art,art,row.kind!="item")
    var size=maxi(9,roundi(pose[7]*u))
    node.word(row.name,pose[5]*u,pose[6]*u-size*.5,size,b.WHITE,158*u)
    if pose[0]>0:
        var a=pose[0]
        node.word(b.txt.rar[int(row.rarity)],32*u,63*u,maxi(8,roundi(18*u)),Color(edge,a),42*u)
        node.word(b.txt.l.rail.grade.replace("{n}",str(int(row.level))),77*u,63*u,maxi(8,roundi(17*u)),Color(b.WHITE,a),91*u)
        if row.get("stats"):
            if pair:b.duo.stats(b,node,a)
            else:b.trim.stats(node,b.live.units.get(node.key),{},a)
    var hint=clampf((last-.78)/.22,0,1)
    if hint>0:
        node.word(b.txt.l.rail.close,237*u,15*u,15*u,Color(b.DIM,hint),31*u)
        for i in 5:
            for d in [-1,1]:node.draw_rect(Rect2((282+d*i*2)*u,(18+i*2)*u,3*u,2*u),Color(edge,hint))
    if row.get("base",[]).size():b.trim.sentence(node,row,single,true,last,cover)

static func part(b,q,i):
    var text=q.get("phrase",q.text)
    var fmt=b.txt.l.rail
    if text!=b.txt.emptyTerm:
        match i:
            0:text=fmt.eventPart.replace("{when}",text.trim_suffix("，"))
            1:text=fmt.targetPart.replace("{who}",text.trim_prefix("对"))
            2:text=fmt.resultPart.replace("{value}",text.trim_suffix("。"))
    return text
