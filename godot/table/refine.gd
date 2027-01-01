extends RefCounted
## 材料选择只属于当前焦点，换牌和返回不写档。
var recipe={}
var chosen=[]
var points=0

func clear():
    recipe={}
    points=0
    chosen=[]

func open(b,k):
    clear()
    recipe=JSON.parse_string(b.host.recipe(k))
    b.tray_offset=0
    b.dirty=true

func pick(b,k):
    var i=recipe.picks.find_custom(func(x):return x.key==k)
    if i<0:return
    if k in chosen:
        chosen.erase(k)
        points-=recipe.picks[i].points
    elif points<recipe.need:
        chosen.append(k)
        points+=recipe.picks[i].points
    else:b.actors[k].red=.24

func draw(b,r):
    var key=b.focus[0]
    var w=b.size.x
    var y=r.end.y+8
    if recipe.has("offer"):
        var a=b.txt.l.aim
        b.button("",a.old+b.words.aim(recipe.old.id,recipe.old.n,true),Rect2(0,y,w,28))
        b.button("",a.new+b.words.aim(recipe.offer.id,recipe.offer.n,true),Rect2(0,y+28,w,28))
        b.button("keepAim",a.keep,Rect2(0,y+62,w*.5,42))
        b.button("takeAim",a.take,Rect2(w*.5,y+62,w*.5,42))
        return
    if not recipe.has("picks"):return
    var label=b.txt.l.play.dust+" "+str(int(recipe.cost))+"    "+str(int(points))+" / "+str(int(recipe.need))
    b.button("",label,Rect2(0,b.tray_y()-50,w*.64,38))
    b.button("refine",b.txt.l.play.refine,Rect2(w*.64,b.tray_y()-50,w*.36,38),b.GOLD if points>=recipe.need else b.DIM)
    b.tray_offset=clampf(b.tray_offset,0,maxf(0,recipe.picks.size()*80+12-w))
    var i=0
    for item in recipe.picks:
        var x=8+i*80-b.tray_offset
        if x>w:break
        if x>=-72:
            var top=b.tray_y()+(0 if item.key in chosen else 12)
            b.tile(item.key,Rect2(x,top,72,98),"tray")
            b.button("pick/"+item.key,"+"+str(int(item.points)),Rect2(x,top+98,72,30))
        i+=1

func commit(b,action):
    var key=b.focus[0]
    var uid=b.model.cards[key].uid
    var req=["aim",uid,action=="takeAim"]
    if action=="refine":
        if points<recipe.need:
            b.actors[key].red=.24
            return
        req=["refine",uid,chosen.map(func(k):return b.model.cards[k].uid)]
    if b.flow.command(req).ok:
        b.actors[key].flash=.25
        open(b,key)
        if not recipe.has("offer"):clear()
    else:b.actors[key].red=.24
