extends LineEdit
## 原生文字输入。只在用户改词后重建一次匹配集合，滚动不查询核心。
var board
var matches={}
var flag=""
var by_level=false

func mount(b):
    board=b
    placeholder_text=b.txt.l.searchHint
    add_theme_font_override("font",b.Pixels.FONTS[12])
    add_theme_font_size_override("font_size",12)
    add_theme_color_override("font_color",b.WHITE)
    add_theme_color_override("caret_color",b.GOLD)
    clear_button_enabled=true
    text_changed.connect(query)
    text_submitted.connect(func(_s):release_focus())
    b.add_child(self)
    hide()

func reset():
    text=""
    flag=""
    matches={}
    by_level=false

func query(_s):
    refresh()
    board.scroll=0
    board.rebuild()

func refresh():
    matches={}
    var q=text.strip_edges()
    if q!="":
        for k in JSON.parse_string(board.host.search(q)):matches[k]=true

func accepts(k,r):
    if text.strip_edges()!="" and not matches.has(k):return false
    return flag=="" or r.get(flag,false)

func render(b,top):
    visible=b.filter_open and not b.focus.size() and not b.pile.size() and not b.menu.key and not b.drag and b.flow.states.loot=="idle"
    if not b.filter_open:return
    var w=b.size.x
    b.panel(Rect2(0,top,w,78),"#292032")
    position=Vector2(6,top+3)
    size=Vector2(w*.5-12,32)
    b.button("grid",b.txt.l.grid,Rect2(w*.5,top,w*.25,39),b.GOLD if b.grid else b.DIM)
    b.button("stacks",b.txt.l.stacks,Rect2(w*.75,top,w*.25,39),b.DIM if b.grid else b.GOLD)
    var keys=["locked","junk","starred","level","clear"]
    for i in keys.size():
        var k=keys[i]
        var label=b.txt.l.actions.star if k=="starred" else b.txt.l[k]
        var active=by_level if k=="level" else k==flag
        b.button("search/"+k,label,Rect2(w*i/5,top+39,w/5,39),b.GOLD if active else b.DIM)
    b.body.position.y+=78
    b.body.size.y-=78

func toggle(k):
    if k=="clear":reset()
    elif k=="level":by_level=not by_level
    else:flag="" if flag==k else k
    board.scroll=0
    board.rebuild()
