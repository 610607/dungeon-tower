extends RefCounted
## 所有槽位使用和命中测试相同的折页坐标。外框只画在标题和各词条上。
const CardSkin=preload("res://card/skin.gd")

static func panel(node,r,color,background,scale=1.0,stroke=1,rotation=0.0):
    var corner=r.get_center()-(r.size*.5).rotated(rotation) if rotation else r.position
    node.draw_set_transform(corner,rotation)
    node.draw_rect(Rect2(Vector2(0,4),r.size),Color("#080614cc"))
    node.draw_set_transform(corner,rotation,Vector2.ONE*scale)
    var w=roundi(r.size.x/scale)
    var h=roundi(r.size.y/scale)
    CardSkin.frame(node.get_canvas_item(),w,h,stroke,color,color.lerp(Color("#262639"),.44),8*stroke)
    CardSkin.panel(node.get_canvas_item(),3*stroke,3*stroke,w-6*stroke,h-7*stroke,background,4*stroke)
    node.draw_set_transform(Vector2.ZERO)

static func terms(b,node,page,j,pose,phrase,mix,edge,u):
    var ink=pose[6]/16.0
    var read=clampf((mix-.38)/.62,0,1)
    var edit=1-minf(1,mix*1.65)
    for i in 3:
        var q=page[i]
        var sy=(pose[0]+(i-1)*41)*u
        var m=int(q.pos)%3
        var selected=b.chosen==j*3+2-m
        var glyph=b.model.cards.get("glyph:"+str(int(q.rune))) if q.rune!=null else null
        var color=b.rune_color(glyph) if glyph else edge if m==0 else Color("#f6ead7")
        if read>0:
            var xs=phrase.layout
            var px=roundi(phrase.px*u)
            var tx=xs[8*i]+10*(1-read)
            var ty=lerpf(xs[8*i+1]-70,(i-1)*41,(1-read)*.36)
            node.word(phrase.words[i],tx*u,(pose[0]+ty)*u-px*.5,px,Color(color,ink*read),xs[8*i+7]*u)
        if edit<=0:continue
        var label=Color(b.DIM,edit*ink)
        color.a*=edit*ink
        var incoming=b.previews.get(int(q.pos),"")
        var preview=incoming!=""
        if not preview and b.echo.key==node.key and b.echo.pos==int(q.pos):
            var glow=b.echo.color
            var amount=b.echo.level
            node.draw_rect(Rect2(18*u,sy-19*u,284*u,38*u),Color(glow,.22*amount))
            node.draw_rect(Rect2(296*u,sy-12*u,3*u,24*u),Color(glow,amount))
            node.draw_rect(Rect2(12*u,sy-(2-m)*41*u-14*u,3*u,110*u),Color(glow,amount))
        if preview or (selected and b.previews.is_empty() and b.drag==""):
            var tone=b.rune_color(b.model.cards[incoming]) if preview else edge
            if preview:
                label=tone
                color=tone
            node.draw_rect(Rect2(18*u,sy-19*u,284*u,38*u),Color(tone,.22))
            node.draw_rect(Rect2(296*u,sy-12*u,3*u,24*u),tone)
        var at=Vector2(43*u,sy)
        if q.open and mix<.5:
            var rim=Color("#fff1ae") if preview else b.rune_color(glyph) if glyph else b.GOLD
            node.draw_circle(at,15*u,rim)
            node.draw_circle(at,13*u,b.NIGHT)
            if preview and glyph and "glyph:"+str(int(q.rune))==b.drag:
                node.draw_polyline([at+Vector2(-2,-5)*u,at-Vector2(7,0)*u,at+Vector2(-2,5)*u],color,2*u)
                node.draw_polyline([at-Vector2(6,0)*u,at+Vector2(5,0)*u,at+Vector2(5,-6)*u],color,2*u)
            elif not glyph and not preview:
                node.draw_rect(Rect2(at-Vector2(5,1)*u,Vector2(11,2)*u),b.GOLD)
                node.draw_rect(Rect2(at-Vector2(1,5)*u,Vector2(2,10)*u),b.GOLD)
        elif not q.open and mix<.5:
            node.draw_polyline([at+Vector2.UP*5*u,at+Vector2.RIGHT*5*u,at+Vector2.DOWN*5*u,at+Vector2.LEFT*5*u,at+Vector2.UP*5*u],b.DIM,2*u)
        node.word([b.txt.t.effect,b.txt.t.target,b.txt.t.time][m],68*u,sy-9*u,16*u,label)
        if preview:
            node.word(q.text,109*u,sy-17*u,maxi(8,roundi(12*u)),b.DIM,184*u)
            node.word(b.info(incoming).effects[2-m],109*u,sy-3*u,maxi(10,roundi(17*u)),color,184*u)
        else:node.word(q.text,(92+18*edit)*u,sy-9*u,18*u,color,(202-18*edit)*u)
