extends RefCounted

const Court=preload("res://card/court.gd")
const HOME={"loot":"pack_luck_1","legion":"capture","greed":"greed_magic_1","expand":"dig_b3"}
var memory={}
var visible_keys=[]
var levels={}
var backdrop

func branch(b,id):
    memory[b.branch]=b.scroll
    b.branch=id
    b.scroll=memory.get(id,-1)
    b.speed=0

func cycle(b,step):
    if b.court.phase!="detail" or b.focus.size()!=1:return
    var i=visible_keys.find(b.focus[0])
    if i<0 or i+step<0 or i+step>=visible_keys.size():return
    b.court.returning=b.focus[0]
    b.focus=[visible_keys[i+step]]
    b.court.phase="lift"
    b.dirty=true

func depth(id,by,depths):
    if not depths.has(id):
        var level=0
        for parent in by[id].req:level=maxi(level,depth(parent,by,depths)+1)
        depths[id]=level
    return depths[id]

# A lone root follows its only child up to the preceding tier. Preserve
# declaration order among siblings, even when the parent is in another tier.
func tiers(cards,group):
    var by={}
    var children={}
    var depths={}
    var rows=[]
    for card in cards:
        by[card.id]=card
        for parent in card.req:
            if not children.has(parent):children[parent]=[]
            children[parent].append(card.id)
    for card in cards:
        if card.branch!=group:continue
        var i=depth(card.id,by,depths)
        if i==0 and children.get(card.id,[]).size()==1:
            i=depth(children[card.id][0],by,depths)-1
        while rows.size()<=i:rows.append([])
        rows[i].append(card.id)
    for i in range(1,rows.size()):
        var rank={}
        for id in rows[i]:
            var index=rows[i-1].size()
            for parent in by[id].req:index=mini(index,rows[i-1].find(parent))
            rank[id]=index*(cards.size()+1)+rank.size()
        rows[i].sort_custom(func(a,b):return rank[a]<rank[b])
    return rows

func tabs(b,top,page):
    var w=b.size.x
    b.button("",page.title,Rect2(w*.32,top,w*.36,38))
    var x=w-14-b.art_font.get_string_size(page.money,0,-1,14).x
    b.layer.commands.append(["word",page.money,x,top+12,14,b.GOLD])
    b.layer.commands.append(["money_icon",Vector2(x-16,top+12)])
    b.panel(Rect2(0,top+38,w,36),"#201a29")
    var i=0
    for id in HOME:
        var r=Rect2(w*i/4,top+38,w/4,36)
        if b.branch==id:
            b.layer.commands.append(["wash",r,Color("#c0843800"),Color("#c0843824")])
            b.panel(Rect2(r.position.x,r.end.y-2,r.size.x,2),"#f6b453")
        b.button("branch/"+id,b.txt.l.courtText[id],r,b.GOLD if b.branch==id else b.DIM)
        i+=1

func draw(b,page):
    if not backdrop:
        backdrop=GradientTexture2D.new()
        backdrop.width=256
        backdrop.height=256
        backdrop.fill=GradientTexture2D.FILL_RADIAL
        backdrop.fill_from=Vector2(.45,.44)
        backdrop.fill_to=Vector2(.96,.44)
        backdrop.gradient=Gradient.new()
        backdrop.gradient.colors=PackedColorArray([Color("#302139"),Color("#151222")])
    b.layer.commands.append(["draw_texture_rect",backdrop,Rect2(Vector2.ZERO,b.body.size),false])
    if not levels.has(b.branch):levels[b.branch]=tiers(page.cards,b.branch)
    var rows=levels[b.branch]
    var args=[b.body.size.x-10]
    for row in rows:args.append(row.size())
    var plan=Court.tree(args)
    var extent=Vector2(plan[0],floorf(plan[1]*64)/64)
    var points={}
    for row in rows:
        for id in row:
            var i=points.size()*2+3
            points[id]=Vector2(plan[i],floorf(plan[i+1]*64)/64)
    for card in page.cards:
        if points.has(card.id):b.model.cards["city:"+card.id]=card
    b.limit=maxf(0,roundf(plan[2])-roundf(b.body.size.y))
    if b.scroll<0:b.scroll=roundf(points[HOME[b.branch]].y-roundf(b.body.size.y)*.38)
    b.scroll=clampf(b.scroll,0,b.limit)
    visible_keys.clear()
    for id in points:
        var key="city:"+id
        var p=points[id]-Vector2(0,b.scroll)
        var card=b.model.cards[key]
        for parent in card.req:
            if not points.has(parent):continue
            var a=points[parent]+Vector2(0,extent.y-b.scroll)
            if a.y>b.body.size.y or p.y<0:continue
            var ready=b.model.cards["city:"+parent].lv>=card.req[parent]
            b.layer.commands.append(["twig",a,p,ready])
        if p.y+extent.y>0 and p.y<b.body.size.y:
            visible_keys.append(key)
            b.tile(key,Rect2(b.body.position+p-Vector2(extent.x*.5,0),extent),"town")

static func coin(node,p,u):
    node.draw_rect(Rect2(p+Vector2(0,2)*u,Vector2(14,15)*u),Color("#b37633"))
    node.draw_rect(Rect2(p+Vector2(2,0)*u,Vector2(10,16)*u),Color("#ffd56d"))
    node.draw_rect(Rect2(p+Vector2(2,3)*u,Vector2(3,8)*u),Color("#fff4ac"))
